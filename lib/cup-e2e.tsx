/** 212.196 (owner, Dec 27: "why not do all of the work?") — EVERY RYDER CUP FORMAT, END TO END, ON THE REAL DATABASE.
 *
 * The real screens (components/*) talk through PostgREST — the same program Supabase runs — to a real PostgreSQL holding
 * the whole migration chain. Nothing is stubbed between a tap and the database: row rules, triggers, RPCs, scoring-device
 * claims. Each person has their own "phone" (own storage, own sign-in). ONE RULE, as in screen-workflow-uneven: a step may
 * only do what a person can see and tap.
 *
 *   tee time sign-ups → each captain fills and confirms their side → Create from the tee time → every step of Create →
 *   each group's scorer keeps the card on their own phone, every score tapped in → the scores read back from the database →
 *   the organizer ends the game → Results → the tee time closed → the Cup session FINAL → the points
 *
 * The points are checked against `expected` below, worked out here from the scores by hand-written rules, never by the
 * app's own scoring code. Run: ci/test_cup_e2e.sh (needs PostgreSQL + PostgREST, so it is not part of `npm test`). */
import { teeField } from "@/lib/tee-field";
import { renderScreen, ok, report } from "./screen-harness";
class InertSocket { readyState = 3; onopen: unknown = null; onclose: unknown = null; onerror: unknown = null; onmessage: unknown = null; send() {} close() {} addEventListener() {} removeEventListener() {} }
(globalThis as { WebSocket: unknown }).WebSocket = InertSocket;
if (typeof (window as { matchMedia?: unknown }).matchMedia !== "function") (window as unknown as { matchMedia: unknown }).matchMedia = (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } });
(window as unknown as { Element: { prototype: Record<string, unknown> } }).Element.prototype.scrollIntoView = () => {};   // jsdom has none
import * as React from "react";
import { act } from "react";
import { createHmac } from "crypto";
import Tournaments, { CreateGame } from "@/components/tournaments";
import { TeeTimes } from "@/components/tee-times";
import { Competitions } from "@/components/competitions";
import { ConfirmHost } from "@/components/confirm";
import { createClient } from "@/lib/supabase";
import { checkScoringDevice, scoringDeviceState } from "@/lib/scoring-device";
import type { GameSeed } from "@/lib/game-types";
import { createClient as createServer } from "@supabase/supabase-js";
import { announceCupFinal } from "@/lib/cup-announce";
import { liveResults } from "@/lib/live-results";
import type { LiveFeed } from "@/lib/live-game";
import { liveCupStandings, type LiveCupSession } from "@/lib/live-competition";

const REST = process.env.E2E_REST_URL!, SECRET = process.env.E2E_JWT_SECRET!, ONLY = process.env.E2E_ONLY || "";
const NAMES = ["Amit Sud", "Raj Mehta", "Nihar Shah", "Karan Patel", "Sam Lee", "Vikram Rao", "Bo Li", "Lex Rivera", "Dev Kapoor", "Arjun Nair", "Mo Khan", "Arun Rao"];
const uid = (i: number) => `e2e00000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`;
const nameOf = (id: string) => NAMES[Number(id.slice(-2)) - 1];
const CLUB = "e2e00000-0000-0000-0000-00000000c1b0";

// ── who is holding which phone ─────────────────────────────────────────────────────────────────────────────────────────
let current = uid(1);
const b64 = (x: object | Buffer) => Buffer.from(x instanceof Buffer ? x : JSON.stringify(x)).toString("base64url");
const jwt = (sub: string, role = "authenticated") => { const h = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, role, exp: Math.floor(Date.now() / 1000) + 7200 })}`; return `${h}.${b64(createHmac("sha256", SECRET).update(h).digest())}`; };
const realFetch = globalThis.fetch;
const refused: string[] = [];
let inflight = 0;
(globalThis as { fetch: unknown }).fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes("/auth/v1/")) return new Response(JSON.stringify({ id: current }), { status: 200, headers: { "content-type": "application/json" } });
  // the server's own route, run here with the service role on the same database: the Cup part of /api/games/[id]/completed
  const ended = url.match(/\/api\/games\/([0-9a-f-]{36})\/completed/);
  if (ended) { inflight++; try { const { data } = await service.from("competition_sessions").select("competition_id").eq("game_id", ended[1]).maybeSingle(); if (data) announced.push(await announceCupFinal(service as never, data.competition_id)); } finally { inflight--; } }   // bounded: one session
  if (!url.includes("/rest/v1/")) return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });   // the app's own /api routes: announcements
  const headers = new Headers(init?.headers); headers.set("authorization", `Bearer ${jwt(current)}`); headers.delete("apikey");
  inflight++;
  try {
    const r = await realFetch(REST + url.split("/rest/v1")[1], { ...init, headers });
    if (!r.ok) { const t = await r.clone().text(); refused.push(`${nameOf(current)}: ${(init?.method || "GET")} ${url.split("/rest/v1")[1].slice(0, 90)} → ${r.status} ${t.slice(0, 220)}`); }
    return r;
  } finally { inflight--; }
};
const db = createClient();
const service = createServer("http://e2e.local", "service", { auth: { persistSession: false }, global: { fetch: async (u: RequestInfo | URL, init?: RequestInit) => { const h = new Headers(init?.headers); h.set("authorization", `Bearer ${jwt(uid(1), "service_role")}`); h.delete("apikey"); return realFetch(REST + String(u instanceof Request ? u.url : u).split("/rest/v1")[1], { ...init, headers: h }); } } });
const announced: string[] = [];
const settle = async () => { for (let quiet = 0, i = 0; quiet < 3 && i < 400; i++) { await act(async () => { await new Promise((r) => setTimeout(r, inflight ? 4 : 1)); }); quiet = inflight ? 0 : quiet + 1; } };
const phones = new Map<string, { l: [string, string][]; s: [string, string][] }>();
const dump = (st: Storage) => Array.from({ length: st.length }, (_, i) => [st.key(i)!, st.getItem(st.key(i)!)!] as [string, string]);
/** pick up someone's phone: its own storage, its own sign-in, its own claim as that person's scoring device */
const pickUp = async (who: string) => {
  phones.set(current, { l: dump(window.localStorage), s: dump(window.sessionStorage) });
  window.localStorage.clear(); window.sessionStorage.clear();
  const p = phones.get(who); p?.l.forEach(([k, v]) => window.localStorage.setItem(k, v)); p?.s.forEach(([k, v]) => window.sessionStorage.setItem(k, v));
  current = who; await checkScoringDevice(db as never, who); await settle();
};
const must = async <T,>(what: string, p: PromiseLike<{ data: T; error: { message: string } | null }>) => { const r = await p; if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

// ── hands ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
type El = HTMLElement;
const txt = (e: Element | null | undefined) => (e?.textContent || "").trim();
const buttons = (el: ParentNode) => [...el.querySelectorAll("button")] as HTMLButtonElement[];
const press = async (el: ParentNode, what: string | RegExp) => {
  const all = buttons(el); const hit = (b: Element) => (typeof what === "string" ? txt(b) === what : what.test(txt(b)));
  const b = all.find(hit) ?? (typeof what === "string" ? all.find((x) => txt(x).includes(what)) : undefined);
  if (!b) throw new Error(`no button ${what} — screen says: ${txt(el as Element).slice(0, 500)}`);
  if (b.disabled) throw new Error(`button "${txt(b)}" is disabled — screen says: ${txt(el as Element).slice(-700)}`);
  await act(async () => { b.click(); }); await settle();
};
const tap = async (e: Element) => { await act(async () => { (e as El).click(); }); };
const choose = async (s: HTMLSelectElement, value: string) => { await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!.call(s, value); s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); };
const options = (s: HTMLSelectElement) => [...s.options].filter((o) => o.value).map((o) => ({ value: o.value, label: txt(o) }));
const screen = async (node: React.ReactElement) => { const s = renderScreen(<><ConfirmHost />{node}</>); await settle(); return s; };

// ── the cases ───────────────────────────────────────────────────────────────────────────────────────────────────────────
type F = "match" | "fourball" | "trifecta" | "alt_shot" | "scramble" | "lowdown" | "colosseum";
type Case = { f: F; a: number; b: number; along?: boolean; size?: number; count?: number; planned: number; points?: number; tag?: string; /** 212.210: the hole index each tee group starts on (a shotgun) */ starts?: number[]; live?: "split" | "takeover" | "along before" | "along during" | "refresh" | "replace"; /** 212.198: the game is ended with group 1 through this many holes and the others through that many */ stops?: [number, number] };
const CASES: Case[] = [
  { f: "match", a: 3, b: 3, planned: 3 }, { f: "match", a: 3, b: 2, planned: 3, tag: "one Blue player plays two" }, { f: "match", a: 3, b: 2, along: true, planned: 3, tag: "one Red plays along" },
  { f: "fourball", a: 4, b: 4, planned: 2 }, { f: "fourball", a: 4, b: 3, planned: 2, tag: "one 2 v 1" }, { f: "fourball", a: 5, b: 4, along: true, planned: 2, tag: "one Red plays along" },
  { f: "trifecta", a: 4, b: 4, planned: 6 }, { f: "trifecta", a: 4, b: 3, planned: 6, tag: "one 2 v 1" }, { f: "trifecta", a: 5, b: 4, along: true, planned: 6, tag: "one Red plays along" },
  { f: "alt_shot", a: 4, b: 4, planned: 2 }, { f: "alt_shot", a: 5, b: 4, along: true, planned: 2, tag: "one Red plays along" },
  { f: "scramble", a: 4, b: 4, size: 2, planned: 2 }, { f: "scramble", a: 5, b: 4, size: 2, along: true, planned: 2, tag: "one Red plays along" },
  { f: "lowdown", a: 3, b: 3, size: 3, count: 2, planned: 1, tag: "best 2 of 3" }, { f: "lowdown", a: 5, b: 4, size: 2, count: 1, along: true, planned: 2, tag: "one Red plays along" },
  { f: "scramble", a: 3, b: 3, size: 3, planned: 1 }, { f: "lowdown", a: 4, b: 4, size: 2, count: 2, planned: 2, tag: "both count" },
  { f: "colosseum", a: 3, b: 3, planned: 9, points: 0.25 }, { f: "colosseum", a: 5, b: 4, planned: 16, points: 0.25, tag: "planned as 4 a side" }, { f: "colosseum", a: 3, b: 2, along: true, planned: 6, points: 0.25, tag: "one Red plays along" },
  { f: "fourball", a: 4, b: 4, planned: 2, live: "takeover", tag: "the organizer takes over group 2's card mid-round" },
  { f: "match", a: 3, b: 3, planned: 3, live: "along before", tag: "a Blue player marked Plays along in Manage Game before play" },
  { f: "match", a: 3, b: 3, planned: 3, live: "along during", tag: "Plays along is refused once a singles match has scores" },
  { f: "match", a: 3, b: 3, planned: 3, live: "refresh", tag: "handicaps refreshed from the club before play" },
  { f: "match", a: 3, b: 3, planned: 3, live: "replace", tag: "a Red player replaced before play" }, { f: "trifecta", a: 4, b: 4, planned: 6, live: "replace", tag: "a Red player replaced before play" },
  { f: "colosseum", a: 3, b: 3, planned: 9, points: 0.25, live: "along during", tag: "a Blue player marked Plays along after 3 holes" },
  // 212.210: a scramble's teams in their own tee groups — four a side, a shotgun, stopped early, and split by hand in Manage Game
  { f: "scramble", a: 4, b: 4, size: 4, planned: 1, tag: "each team its own group" }, { f: "scramble", a: 3, b: 3, size: 3, planned: 1, starts: [0, 9], tag: "a shotgun: Red starts on 1, Blue on 10" },
  { f: "scramble", a: 3, b: 3, size: 3, planned: 1, stops: [12, 9], tag: "stopped early, each team its own group" }, { f: "scramble", a: 4, b: 4, size: 2, planned: 2, live: "split", tag: "match 1's Blue team moved to its own group in Manage Game" },
];
// 212.198 (owner, Dec 27): rained off — group 1 has played nine holes (its matches count as they stand), the others eight (no
// result, out of the Cup total). In a Colosseum a match between the groups has eight holes in common.
for (const c of [{ f: "match", a: 3, b: 3, planned: 3 }, { f: "fourball", a: 4, b: 4, planned: 2 }, { f: "trifecta", a: 4, b: 4, planned: 6 }, { f: "alt_shot", a: 4, b: 4, planned: 2 },
  { f: "scramble", a: 4, b: 4, size: 2, planned: 2 }, { f: "lowdown", a: 4, b: 4, size: 2, count: 2, planned: 2 }, { f: "colosseum", a: 3, b: 3, planned: 9, points: 0.25 }] as Case[]) CASES.push({ ...c, stops: [9, 8], tag: "stopped early" });
// every hole the same score, so a result can be worked out on paper. The player who plays along makes 3s all day: were
// they counted anywhere, Red's points would change.
const RED = [4, 5, 3, 4, 3], BLUE = [5, 4, 4, 3];
type Row = { id: string; user_id: string; team: string | null; tee_group: number | null; plays_along: boolean; scores: (number | null)[] };
type Foursome = { id: string; a: string[]; b: string[]; swap?: boolean };

/** The points by hand: each contest is one number a side per hole; every hole the same, so the lower side wins its match. */
function expected(c: Case, S: (k: string) => number, g: { pairings: { a: string; b: string }[] | null; foursomes: Foursome[] | null }, field: { A: string[]; B: string[] }, counts: (ks: string[]) => boolean = () => true) {
  const vs = (x: number, y: number): [number, number] => (x < y ? [1, 0] : x > y ? [0, 1] : [0.5, 0.5]);
  const best = (ks: string[]) => Math.min(...ks.map(S)); const all: { r: [number, number]; ks: string[] }[] = []; let ks: string[] = []; const m = { push: (r: [number, number]) => all.push({ r, ks }) };
  if (c.f === "match") for (const p of g.pairings ?? []) { ks = [p.a, p.b]; m.push(vs(S(p.a), S(p.b))); }
  if (c.f === "colosseum") for (const x of field.A) for (const y of field.B) { ks = [x, y]; m.push(vs(S(x), S(y))); }
  for (const q of ["match", "colosseum"].includes(c.f) ? [] : g.foursomes ?? []) {
    ks = [...q.a, ...q.b];
    if (c.f === "fourball" || c.f === "trifecta") m.push(vs(best(q.a), best(q.b)));
    if (c.f === "trifecta") for (let i = 0; i < 2; i++) { const j = q.swap ? 1 - i : i; m.push(vs(S(q.a[i] ?? q.a[0]), S(q.b[j] ?? q.b[0]))); }
    if (c.f === "alt_shot" || c.f === "scramble") m.push(vs(S(q.a[0]), S(q.b[0])));   // one ball: the side's score is keyed as its first player's number
    if (c.f === "lowdown") { const sum = (ks: string[]) => ks.map(S).sort().slice(0, c.count).reduce((t, x) => t + x, 0); m.push(vs(sum(q.a), sum(q.b))); }
  }
  const p = c.points ?? 1; const inPlay = all.filter((x) => counts(x.ks));
  return { matches: all.length, noResult: all.length - inPlay.length, A: inPlay.reduce((t, x) => t + x.r[0], 0) * p, B: inPlay.reduce((t, x) => t + x.r[1], 0) * p };
}
const pt = (n: number) => { const w = Math.floor(n), f = n - w; const g = ({ 0: "", 0.125: "⅛", 0.25: "¼", 0.375: "⅜", 0.5: "½", 0.625: "⅝", 0.75: "¾", 0.875: "⅞" } as Record<number, string>)[f]; return g == null ? String(n) : `${w || !g ? w : ""}${g}`; };

const done: string[] = [];
async function run(c: Case, n: number) {
  const L = `${c.f} ${c.a} v ${c.b}${c.tag ? ` (${c.tag})` : ""}`;
  const A = Array.from({ length: c.a }, (_, i) => uid(i + 1)), B = Array.from({ length: c.b }, (_, i) => uid(c.a + i + 1)), org = uid(1), spare = uid(10);
  const S = (k: string) => (A.includes(k) ? RED[A.indexOf(k)] : BLUE[B.indexOf(k)]);
  refused.length = 0; const day = new Date(Date.UTC(2027, 1, 1 + n)).toISOString().slice(0, 10); let stage = "the Cup";
  const check = (cond: unknown, what: string) => ok(cond, `${L}: ${what}`);
  try {
    // 1. the Cup, its tee time and session (as the organizer), everyone signs up on their own
    await pickUp(org);
    const cup = await must("create the Cup", db.rpc("create_team_competition", { p_group: CLUB, p_name: `Cup ${n}`, p_location: "Oak Hollow", p_start_date: day, p_team_a_name: "Red", p_team_b_name: "Blue", p_roster: [...A, ...B, ...(c.live === "replace" ? [spare] : [])].map((id) => ({ user_id: id, team_key: A.includes(id) || id === spare ? "A" : "B", display_name: nameOf(id) })) })) as unknown as string;
    for (const id of [A[0], B[0]]) await must("captain", db.from("competition_players").update({ is_captain: true }).eq("competition_id", cup).eq("user_id", id).select());
    const tt = (await must("tee time", db.from("tee_times").insert({ group_id: CLUB, created_by: org, title: `Day ${n}`, course: "Oak Hollow", play_date: day, tee_off_times: ["08:00", "08:10"], competition_id: cup }).select("id").single()) as { id: string }).id;
    const ses = (await must("session", db.from("competition_sessions").insert({ competition_id: cup, name: "Day 1", format: c.f, session_order: 1, play_date: day, points_per_match: c.points ?? 1, planned_match_count: c.planned, scramble_team_size: c.size ?? null, lowdown_count: c.count ?? null, tee_time_id: tt }).select("id").single()) as { id: string }).id;
    for (const id of [...A, ...B]) { await pickUp(id); await must(`sign-up ${nameOf(id)}`, db.rpc("upsert_tee_time_rsvp", { p_tee_time: tt, p_user: id, p_choice: "in", p_guest_names: [] })); }
    const cupPage = () => screen(<Competitions user={{ id: current }} activeGroupId={CLUB} canManage={current === org} isSystemAdmin={false} selectedId={cup} onSelected={() => {}} onOpenGame={() => {}} onCreateGame={() => {}} />);

    // 2. the captains, each on their own phone
    if (c.f !== "colosseum") for (const side of ["A", "B"] as const) {
      stage = `the ${side === "A" ? "Red" : "Blue"} captain's pairings`; await pickUp(side === "A" ? A[0] : B[0]);
      const s = await cupPage(); const el = s.el; const mine = side === "A" ? A : B;
      if (side === "A" && c.along) { await tap(el.querySelector(`[data-play-along="${A[c.a - 1]}"]`)!); await settle(); }
      const sels = () => [...el.querySelectorAll<HTMLSelectElement>(`[data-pairing-side="${side}"] select`)];
      for (let i = 0; i < sels().length; i++) { const o = options(sels()[i]); const once = o.filter((x) => !x.label.includes("(2nd match)")), pick = (c.f === "scramble" || c.f === "lowdown" ? once.at(-1) : once[0]) ?? o[0]; if (pick) await choose(sels()[i], pick.value); }
      const placed = new Set(sels().map((x) => x.value).filter(Boolean));
      check(mine.filter((id) => !(c.along && id === A[c.a - 1])).every((id) => placed.has(id)), `${side === "A" ? "Red" : "Blue"}'s captain places everyone from the dropdowns (${placed.size})`);
      await press(el, `Confirm ${side === "A" ? "Red" : "Blue"}'s side`); s.unmount();
    }

    // 3. Create from the tee time, then every step of Create
    stage = "the tee time's Create button"; await pickUp(org);
    const seeds: GameSeed[] = []; const t1 = await screen(<TeeTimes user={{ id: org }} activeGroupId={CLUB} activeGroupName="E2E Club" canManage initialTeeId={tt} onConsumedDeepLink={() => {}} onSpawnGame={(x) => { seeds.push(x as GameSeed); }} onOpenGame={() => {}} onOpenCup={() => {}} />);
    await press(t1.el, /^Create the Cup session.s game/); t1.unmount();
    if (!seeds[0]) throw new Error("the tee time handed nothing over");
    stage = "Create Game"; let gid = "";
    const cg = await screen(<CreateGame user={{ id: org }} displayName={nameOf(org)} activeGroupId={CLUB} seed={seeds[0] as never} onCancel={() => {}} onCreated={((id: string) => { gid = id; }) as never} />);
    if (!txt(cg.el).includes("tees")) await press(cg.el, /Oak Hollow/);
    await press(cg.el, "Continue"); await press(cg.el, "Continue"); await press(cg.el, "Continue");
    if (c.f === "match" && (!c.tag || c.stops)) await press(cg.el, /Build groups — two matches each/);
    if (c.f === "colosseum") {
      if (c.along) { await tap(cg.el.querySelector(`[data-plays-along="${nameOf(A[c.a - 1])}"]`)!); await settle(); }
      await press(cg.el, /Randomize groups|Build even groups/);
    }
    for (const x of [...cg.el.querySelectorAll<HTMLSelectElement>("select")]) if (txt(x.parentElement).includes("tees off first") && !x.value) await choose(x, options(x)[0].value);
    await press(cg.el, "Continue"); const review = txt(cg.el.querySelector("[data-one-step-review]"));
    await press(cg.el, "Create game"); await settle(); cg.unmount();
    const row = (await must("session link", db.from("competition_sessions").select("game_id, planned_match_count").eq("id", ses).single())) as { game_id: string | null; planned_match_count: number };
    gid = row.game_id ?? gid; if (!row.game_id) throw new Error(`no game on the session — Review said: ${review.slice(-400)}; refused: ${refused.join(" | ")}`);
    // bounded: one test game
    const readRows = async () => (await must("cards", db.from("game_players").select("id,user_id,team,tee_group,plays_along,scores").eq("game_id", gid))) as unknown as Row[];
    let game = (await must("game", db.from("games").select("pairings,foursomes,game_type").eq("id", gid).single())) as unknown as { pairings: { a: string; b: string }[]; foursomes: Foursome[]; game_type: string };
    let cards = await readRows();
    const along = cards.filter((x) => x.plays_along).map((x) => x.user_id);
    let want = expected(c, S, game, { A: A.filter((x) => !along.includes(x)), B });
    check(game.game_type === c.f && cards.length === c.a + c.b && cards.every((x) => x.team === (A.includes(x.user_id) ? "A" : "B") && x.tee_group != null), `the game is saved: ${cards.length} players, each on their side with a group`);
    // 212.211: who meets whom is what the two captains confirmed, in every format (a scramble and a Lowdown were given balanced teams instead)
    if (c.f !== "colosseum") {
      const plan = (await must("the captains' plan", db.from("competition_session_pairings").select("matches").eq("session_id", ses).single())) as unknown as { matches: { a: string[]; b: string[] }[] };
      const say = (ms: { a: string[]; b: string[] }[]) => ms.filter((x) => x.a.length && x.b.length).map((x) => `${[...x.a].sort().map(nameOf).join("+")} v ${[...x.b].sort().map(nameOf).join("+")}`).sort().join(" | ");
      const made = c.f === "match" ? (game.pairings ?? []).map((x) => ({ a: [x.a], b: [x.b] })) : game.foursomes ?? [];
      check(say(made) === say(plan.matches), `the matches are the captains' own: ${say(made)}${say(made) === say(plan.matches) ? "" : ` — they set ${say(plan.matches)}`}`);
    }
    check(along.join() === (c.along ? A[c.a - 1] : ""), `plays along: ${along.map(nameOf).join() || "nobody"}`);
    check(row.planned_match_count === want.matches, `the session has ${want.matches} matches (got ${row.planned_match_count})`);

    // 4. each group's card, kept on one member's own phone — every score tapped in
    const room = async () => { const r = await screen(<Tournaments session={{ user: { id: current, user_metadata: { full_name: nameOf(current) } } } as never} activeGroupId={CLUB} openGameId={gid} />); if (!buttons(r.el).some((b) => txt(b) === "Results")) await press(r.el, "⛳ Scorecard"); return r; };   // it reopens where it was left
    const oneBall = c.f === "alt_shot" || c.f === "scramble"; let taps = 0;
    const scoreHoles = async (el: El, g: number, from: number, to: number) => {
      const inG = cards.filter((x) => x.tee_group === g), rider = inG.every((x) => x.plays_along);
      for (let h = from; h < to; h++) {
        const cells = () => { const hole = el.querySelector(`#grphole-${h}`); return hole ? [...hole.querySelectorAll("[data-hole-cell], [data-scramble-cell]")] : []; };
        const count = cells().length; if (!count) throw new Error(`hole ${h + 1}: no cells — ${txt(el).slice(0, 600)}`);
        for (let k = 0; k < count; k++) {
          await tap(cells()[k]);
          const ed = document.querySelector("[data-hole-editor]"); if (!ed) throw new Error(`hole ${h + 1}, cell ${k + 1}: no editor (${txt(document.body).slice(-300)})`);
          const q = oneBall && !rider ? game.foursomes.find((x) => [...x.a, ...x.b].some((u) => inG.some((p) => p.user_id === u)))! : null;
          const title = txt(ed); const who = q ? (title.startsWith("Red") ? q.a[0] : q.b[0]) : inG.map((x) => x.user_id).find((u) => title.startsWith(nameOf(u)));
          if (!who) throw new Error(`hole ${h + 1}: whose card is "${title.slice(0, 60)}"?`);
          const v = buttons(ed).find((x) => txt(x) === String(S(who))); if (!v) throw new Error(`hole ${h + 1}: no ${S(who)} to tap`);
          await tap(v); taps++;
          await tap(buttons(document.querySelector("[data-hole-editor]") ?? ed).find((x) => txt(x) === "Done")!);
          await settle();
        }
      }
    };
    const keeping = new Map<number, string>();   // whoever starts a group's card keeps it: nobody else in the group can edit it
    const scorerOf = (g: number) => { const inG = cards.filter((x) => x.tee_group === g); if (!keeping.has(g)) keeping.set(g, inG.find((x) => x.user_id === org)?.user_id ?? inG[0].user_id); return keeping.get(g)!; };
    /** the group's own scorer, on their phone, from the Group Card */
    const keepCard = async (g: number, from: number, to: number) => {
      const scorer = scorerOf(g); stage = `group ${g}'s card on ${nameOf(scorer)}'s phone`;
      await pickUp(scorer); if (scoringDeviceState() !== "primary") throw new Error(`the phone is ${scoringDeviceState()}, not the scoring device`);
      const r = await room(); await press(r.el, "Group Card");
      if (buttons(r.el).some((b) => txt(b) === "I'll keep score")) await press(r.el, "I'll keep score");
      await scoreHoles(r.el, g, from, to); r.unmount();
    };
    const groups = [...new Set(cards.map((x) => x.tee_group!))].sort();
    /** Manage Game → Players → "Plays along" on Blue's second player, on the organizer's phone */
    const markAlong = async () => {
      const who = B[1]; stage = `Manage Game → ${nameOf(who)} plays along`; await pickUp(org);
      const opp = c.f === "match" ? game.pairings.filter((x) => x.b === who).map((x) => x.a) : [];
      const r = await room(); await press(r.el, "⚙ Manage game");
      if (!r.el.querySelector(`[data-plays-along="${nameOf(who)}"]`)) await press(r.el, /^(\d+|✓)?\s*Players/);
      const b = r.el.querySelector<HTMLButtonElement>(`[data-plays-along="${nameOf(who)}"]`); if (!b) throw new Error(`no Plays along button — ${txt(r.el).slice(0, 700)}`);
      if (c.f === "match" && c.live === "along during") {   // by design: a match with scores stands — the button is off and says what to do instead
        check(b.disabled && /No-show instead/.test(b.title), `Plays along is off once the match has scores, and says to use No-show (disabled ${b.disabled}, "${b.title}")`); r.unmount(); return;
      }
      if (b.disabled) throw new Error(`Plays along is disabled: ${b.title}`);
      await act(async () => { b.click(); }); await settle();
      for (let k = 0; k < 4 && document.querySelector("[data-confirm-ok]"); k++) { await tap(document.querySelector("[data-confirm-ok]")!); await settle(); }
      r.unmount(); const again = await screen(<Tournaments session={{ user: { id: org, user_metadata: { full_name: nameOf(org) } } } as never} activeGroupId={CLUB} openGameId={gid} />); await press(again.el, "⚙ Manage game");
      // bounded: one test game
      check(!txt(again.el).includes("Setup items remain"), "Manage Game doesn't ask for more setup because someone plays along"); again.unmount(); cards = await readRows(); game = (await must("game", db.from("games").select("pairings,foursomes,game_type").eq("id", gid).single())) as unknown as typeof game;
      const now = cards.filter((x) => x.plays_along).map((x) => x.user_id);
      check(JSON.stringify([...now].sort()) === JSON.stringify([who, ...opp].sort()), `${[who, ...opp].map(nameOf).join(" and ")} now play${opp.length ? "" : "s"} along (database: ${now.map(nameOf).join(", ") || "nobody"}; refused: ${refused.slice(-2).join(" | ") || "none"})`);
      want = expected(c, S, game, { A: A.filter((x) => !now.includes(x)), B: B.filter((x) => !now.includes(x)) });
      const n2 = (await must("session", db.from("competition_sessions").select("planned_match_count").eq("id", ses).single())) as { planned_match_count: number };
      check(want.matches < c.planned && n2.planned_match_count === want.matches, `the Cup session follows: ${c.planned} → ${want.matches} matches (database: ${n2.planned_match_count})`);
      // bounded: one test game
      const log = (await must("log", db.from("competition_schedule_events").select("action,old_count,new_count,reason").eq("session_id", ses))) as unknown as { old_count: number; new_count: number; reason: string }[];
      check(log.some((x) => x.old_count === c.planned && x.new_count === want.matches && x.reason.includes(nameOf(who))), "the change is in the schedule log with the reason");
    };
    /** 212.197: two players change the handicap in their own profiles; the organizer refreshes, ticks one, then puts it back */
    const refresh = async () => {
      const [x, y] = [A[1], B[0]]; const club = async (who: string, n: number) => { await pickUp(who); await must("profile", db.from("profiles").update({ handicap_index: n }).eq("id", who).select("id")); };
      // bounded: one test game — the stored figure itself, as saved
      const idx = async () => Object.fromEntries((await must("handicaps", db.from("game_players").select("user_id,handicap_index,ch:course_handicap").eq("game_id", gid)) as unknown as { user_id: string; handicap_index: number; ch: number }[]).map((p) => [p.user_id, `${Number(p.handicap_index)}/${p.ch}`]));
      const matchesBefore = JSON.stringify(game.pairings);
      stage = "refresh handicaps"; await club(x, 12.8); await club(y, 5.2); await pickUp(org);
      const r = await room(); await press(r.el, "⚙ Manage game"); if (!r.el.querySelector("[data-refresh-handicaps]")) await press(r.el, /^(\d+|✓)?\s*Players/);
      check(txt(r.el.querySelector("[data-refresh-status]")) === "2 handicaps are out of date", `Players says two have changed ("${txt(r.el.querySelector("[data-refresh-status]"))}")`);
      await press(r.el, "↻ Refresh handicaps from the club");
      const line = (who: string) => document.querySelector(`[data-handicap-change="${nameOf(who)}"]`);
      check(txt(line(x)).includes("Course handicap 0 → 13") && txt(line(x)).includes("0.0 → 12.8") && !!line(y) && document.querySelectorAll("[data-handicap-change]").length === 2, `the summary lists the two, old → new (${txt(document.querySelector("[data-refresh-summary]"))})`);
      check((await idx())[x] === "0/0", "nothing is saved by looking");
      await tap(line(y)!.querySelector("input")!); await settle(); await press(document.body, "Update 1 handicap");
      const after = await idx(); check(after[x] === "12.8/13" && after[y] === "0/0", `only the ticked one is saved (database: ${after[x]}, ${after[y]}; refused: ${refused.slice(-2).join(" | ") || "none"})`);
      check(!document.querySelector("[data-refresh-summary]"), "the summary closes");
      await press(r.el, /Review/); check(txt(r.el.querySelector("[data-handicaps-moved]")).includes("1 handicap is out of date"), "Review reminds the organizer about the one left"); r.unmount();
      await pickUp(x); // bounded: one test member
      const notes = await must("notices", db.from("notifications").select("message").eq("user_id", x)) as unknown as { message: string }[];
      check(notes.some((m) => /set your handicap for .* to 12\.8 \(course handicap 13, was 0\)/.test(m.message)), `the player is told (${notes.map((m) => m.message).slice(-2).join(" | ")})`);
      // 212.209: a handicap the organizer types is for this game: the member's own profile doesn't move, and a refresh leaves it alone
      { await pickUp(org); const t = await room(); await press(t.el, "⚙ Manage game"); if (!t.el.querySelector("[data-refresh-handicaps]")) await press(t.el, /^(\d+|✓)?\s*Players/);
        let card = t.el.querySelector(`[data-replace="${nameOf(x)}"]`)! as HTMLElement; while (!card.querySelector('input[inputmode="decimal"]')) card = card.parentElement!; const box = card.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
        await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(box, "14"); box.dispatchEvent(new window.Event("input", { bubbles: true })); }); await press(card, "Set"); await settle();
        const own = (await must("own handicap", db.from("profiles").select("handicap_index").eq("id", x).single())) as unknown as { handicap_index: number }; check((await idx())[x].startsWith("14/") && Number(own.handicap_index) === 12.8, `typed for this game; the profile stays 12.8 (${(await idx())[x]}, ${own.handicap_index})`);
        await press(t.el, "↻ Refresh handicaps from the club"); const apart = document.querySelector("[data-set-for-game]"); check(!!apart && !!apart.querySelector(`[data-handicap-change="${nameOf(x)}"]`) && !(line(x)!.querySelector("input") as HTMLInputElement).checked && (line(y)!.querySelector("input") as HTMLInputElement).checked, `set for this game: listed apart, unticked (${txt(apart)})`);
        await tap(line(x)!.querySelector("input")!); await tap(line(y)!.querySelector("input")!); await settle(); await press(document.body, "Update 1 handicap"); check((await idx())[x] === "12.8/13", "ticked, it goes back to the club's"); t.unmount(); }
      await club(x, 0); await club(y, 0); await pickUp(org); const again = await room(); await press(again.el, "⚙ Manage game"); if (!again.el.querySelector("[data-refresh-handicaps]")) await press(again.el, /^(\d+|✓)?\s*Players/);
      await press(again.el, "↻ Refresh handicaps from the club"); await press(document.body, "Update 1 handicap"); again.unmount();
      check((await idx())[x] === "0/0", "and a second refresh follows the club back down");
      const g2 = (await must("game", db.from("games").select("pairings").eq("id", gid).single())) as { pairings: unknown }; check(JSON.stringify(g2.pairings) === matchesBefore, "the matchups didn't move");
    };
    const refreshOff = async () => { await pickUp(org); const r = await room(); await press(r.el, "⚙ Manage game"); if (!r.el.querySelector("[data-refresh-handicaps]")) await press(r.el, /^(\d+|✓)?\s*Players/);
      check(!!r.el.querySelector("[data-refresh-off]") && !r.el.querySelector("[data-refresh-handicaps-button]"), "once there are scores the refresh is off and says why"); r.unmount(); };
    /** 212.210: Manage Game → Groups: match 1's Blue team goes out in its own group; who plays whom doesn't move */
    const splitTeam = async () => {
      stage = "Manage Game → Groups"; await pickUp(org); const before = JSON.stringify(game.foursomes.map((q) => [q.id, q.a, q.b])), blue = game.foursomes[0].b;
      const r = await room(); await press(r.el, "⚙ Manage game"); if (!r.el.querySelector("[data-scramble-matches]")) { await press(r.el, /Teams/); await press(r.el, "Groups"); }
      const sel = r.el.querySelector<HTMLSelectElement>('[aria-label="Tee group for Blue, Match 1"]'); if (!sel) throw new Error(`no tee group to pick — ${txt(r.el).slice(0, 700)}`);
      await choose(sel, options(sel).find((o) => o.label === "Its own group (last)")!.value); await settle();
      check(!!r.el.querySelector("[data-split-teams]") && txt(r.el.querySelector('[data-goes-out="3"]')).includes(nameOf(blue[0])), `the screen shows them going out third (${txt(r.el.querySelector("[data-who-goes-out]"))})`); r.unmount();
      cards = await readRows(); game = (await must("game", db.from("games").select("pairings,foursomes,game_type").eq("id", gid).single())) as unknown as typeof game;   // bounded: one test game
      check(JSON.stringify(game.foursomes.map((q) => [q.id, q.a, q.b])) === before, "who plays whom didn't change in the database");
      check(cards.every((x) => x.tee_group === (blue.includes(x.user_id) ? 3 : game.foursomes[0].a.includes(x.user_id) ? 1 : 2)), `and only the Blue team moved: ${cards.map((x) => `${nameOf(x.user_id)} ${x.tee_group}`).join(", ")} (refused: ${refused.slice(-2).join(" | ") || "none"})`);
      groups.splice(0, groups.length, ...[...new Set(cards.map((x) => x.tee_group!))].sort());
    };
    const holesOf = (g: number) => (c.stops ? c.stops[g === groups[0] ? 0 : 1] : 18), groupOf = (k: string) => cards.find((x) => x.user_id === k)!.tee_group!;
    stage = "locking the schedule"; await pickUp(org); await must("lock the schedule", db.rpc("lock_competition_schedule", { p_competition: cup }) as never);   // as a real Cup before play: totals, and an ending
    if (c.stops) {   // 212.198: group n plays the nth time, said to its players before they start
      stage = "the group's tee time"; const g2 = groups.at(-1)!, who = cards.find((x) => x.tee_group === g2)!.user_id; await pickUp(who); const r = await room();
      check(txt(r.el.querySelector("[data-my-tee-off]")) === `You tee off at ${["08:00", "08:10"][g2 - 1]} in Group ${g2}`, `group ${g2} is told its own time ("${txt(r.el.querySelector("[data-my-tee-off]"))}")`); r.unmount();
    }
    /** 212.199: Manage Game → Players → Replace, by hand; the new player has the old one's scores to make, so the points don't move */
    if (c.live === "replace") {
      const old = A[1], row = cards.find((x) => x.user_id === old)!; stage = `replacing ${nameOf(old)}`; await pickUp(org);
      const r = await room(); await press(r.el, "⚙ Manage game"); if (!r.el.querySelector(`[data-replace="${nameOf(old)}"]`)) await press(r.el, /^(\d+|✓)?\s*Players/);
      check(!!r.el.querySelector(`[data-replace="${nameOf(org)}"]`), "the organizer can be replaced in a Cup game too");
      await tap(r.el.querySelector(`[data-replace="${nameOf(old)}"]`)!); await settle();
      const names = [...document.querySelectorAll("[data-replace-with]")].map((x) => x.getAttribute("data-replace-with"));
      check(names.join() === nameOf(spare), `only Red players who aren't in the round are offered (${names.join()})`);
      await tap(document.querySelector("[data-replace-with] input")!); await settle(); const pre = txt(document.querySelector("[data-replace-preview]"));
      check(pre.includes(`Red · Group ${row.tee_group}${row.tee_group! <= 2 ? `, ${["08:00", "08:10"][row.tee_group! - 1]}` : ""}`) && B.some((b) => pre.includes(nameOf(b))) && pre.includes("Blue tees"), `it says the place being taken ("${pre}")`);
      await tap(document.querySelector("[data-replace-save]")!); await settle(); check(!document.querySelector("[data-replace-player]"), "saved, and closed"); r.unmount();
      A[1] = spare; cards = await readRows(); game = (await must("game", db.from("games").select("pairings,foursomes,game_type").eq("id", gid).single())) as unknown as typeof game;   // bounded: one game
      const x = cards.find((p) => p.user_id === spare); check(x?.id === row.id && x.team === "A" && x.tee_group === row.tee_group && !cards.some((p) => p.user_id === old) && !JSON.stringify([game.pairings, game.foursomes]).includes(old), "in the database: same row, team and group, and no matchup names the old player");
      want = expected(c, S, game, { A, B });
      await pickUp(spare); // bounded: one test member
      const mine = (await must("notices", db.from("notifications").select("message, detail").eq("user_id", spare)) as unknown as { message: string; detail: string }[]); check(mine.some((m) => m.message.includes(`taking ${nameOf(old)}'s place`) && m.detail.includes(`Group ${row.tee_group}`)), `the new player is told (${mine.map((m) => m.message).join(" | ")})`);
    }
    if (c.live === "along before") await markAlong();
    if (c.live === "split") await splitTeam();
    if (c.live === "refresh") { await refresh(); for (const g of groups) await keepCard(g, 0, 1); await refreshOff(); for (const g of groups) await keepCard(g, 1, 18); } else
    if (c.live === "along during") { for (const g of groups) await keepCard(g, 0, 3); await markAlong(); for (const g of groups) await keepCard(g, 3, 18); }
    else if (c.live === "takeover") {
      const g2 = groups.find((g) => !cards.some((x) => x.tee_group === g && x.user_id === org))!, other = scorerOf(g2);
      for (const g of groups) if (g !== g2) await keepCard(g, 0, 18);
      await keepCard(g2, 0, 3); stage = "the organizer takes over"; await pickUp(org);
      const r = await room(); await press(r.el, "Group Card"); await press(r.el, new RegExp(`^(Group ${g2}|Match(es)? ${g2})\\b`));
      check([1, 2, 3].every((h) => txt(r.el.querySelector(`#grphole-${h - 1}`)).includes(String(S(other)))), `the organizer's phone shows the 3 holes ${nameOf(other)} entered on theirs`);
      await act(async () => { (r.el.querySelector("[data-organizer-take-over]") as El).click(); }); await settle(); await tap(document.querySelector("[data-confirm-ok]")!); await settle();
      check(!!r.el.querySelector("[data-organizer-holds]"), "the organizer now keeps group 2's card"); await scoreHoles(r.el, g2, 3, 18); r.unmount();
      stage = "the first scorer's phone after the takeover"; await pickUp(other); const o = await room(); await press(o.el, "Group Card");
      check(!!o.el.querySelector("[data-organizer-holds-notice]"), `${nameOf(other)}'s phone says the organizer is keeping score`);
      const mate = cards.find((x) => x.tee_group === g2 && x.user_id !== other)!; const cell = [...o.el.querySelectorAll("#grphole-5 [data-hole-cell]")].find((x) => (x.getAttribute("data-hole-cell") || "").endsWith(nameOf(mate.user_id)))!; await tap(cell); await settle();
      check(!document.querySelector("[data-hole-editor]"), `${nameOf(other)} can no longer change ${nameOf(mate.user_id)}'s score on screen`); o.unmount();
      const sneak = await db.rpc("save_game_score_bundle", { p_player: mate.id, p_version: 0, p_patch: { scores: Array(18).fill(1) }, p_stats_only: false });
      check(!!sneak.error, `and the database refuses it too (${sneak.error?.message ?? "it was accepted"})`);
    } else if (c.starts) {   // 212.210: each group from its own hole, taking turns: six holes each, then the rest
      for (const [from, to] of [[0, 6], [6, 9], [9, 18]]) for (const [i, g] of groups.entries()) for (let h = from; h < to; h += 9 - (h % 9)) await keepCard(g, (h + c.starts[i]) % 18, ((h + c.starts[i]) % 18) + Math.min(to - h, 9 - (h % 9)));
      const at = (await must("start holes", db.from("game_players").select("user_id,start_hole,ch:course_handicap").eq("game_id", gid))) as unknown as { user_id: string; start_hole: number | null }[];   // bounded: one test game
      check(at.every((x) => x.start_hole === c.starts![groupOf(x.user_id) - 1] + 1), `each team has the hole it teed off on (${at.map((x) => `${nameOf(x.user_id)} ${x.start_hole}`).join(", ")})`);
    } else for (const g of groups) await keepCard(g, 0, holesOf(g));
    if (c.f === "scramble" && new Set(cards.filter((x) => !x.plays_along).map((x) => x.tee_group)).size > game.foursomes.length) {
      stage = "the other team's scores on this team's card"; await pickUp(scorerOf(groups[0])); const r = await room(); await press(r.el, "Group Card"); const theirs = r.el.querySelector("[data-scramble-theirs]");
      check(!!theirs && txt(theirs).includes(String(S(game.foursomes[0].b[0]))) && txt(r.el).includes("view only") && !r.el.querySelector("[data-missing-scores]"), `Blue's scores show on Red's card, view only, nothing "missing" (${txt(theirs)})`);
      await tap(theirs!); await settle(); check(!document.querySelector("[data-hole-editor]"), "and tapping them opens nothing"); r.unmount();
    }
    if (c.stops) want = expected(c, S, game, { A, B }, (ks) => ks.every((k) => holesOf(groupOf(k)) >= 9));
    // the database holds exactly what was tapped
    stage = "the scores in the database"; await pickUp(org); cards = await readRows();
    const riders = cards.filter((x) => x.plays_along); check(riders.every((x) => x.scores.length === 18 && x.scores.every((v) => v === S(x.user_id))), `the player playing along has their 18 scores in the database (${riders.map((x) => x.scores.filter((v) => v != null).length).join() || "no rider"})`);
    if (oneBall) {
      // bounded: one test game
      const sides = (await must("side scores", db.from("game_alt_shot_scores").select("foursome_id,side,hole_index,strokes").eq("game_id", gid))) as unknown as { foursome_id: string; side: "a" | "b"; strokes: number }[];
      check(sides.length === game.foursomes.reduce((t, q) => t + holesOf(groupOf(q.a[0])) + holesOf(groupOf(q.b[0])), 0) && sides.every((x) => x.strokes === S(game.foursomes.find((q) => q.id === x.foursome_id)![x.side][0])), `every side's 18 scores are in the database (${sides.length})`);
    } else { const bad = cards.filter((x) => Array.from({ length: 18 }, (_, h) => x.scores[h] ?? null).some((v, h) => v !== (h < holesOf(x.tee_group!) ? S(x.user_id) : null))); check(!bad.length, `all ${cards.reduce((t, x) => t + holesOf(x.tee_group!), 0)} scores are in the database (wrong: ${bad.map((x) => `${nameOf(x.user_id)} ${JSON.stringify(x.scores)}`).join("; ") || "none"})`); }

    // 5. Results, End game, Results again — on the organizer's phone
    stage = "Results"; const rr = await room(); await press(rr.el, "Results");
    const line = `Red${pt(want.A / (c.points ?? 1))}–Blue${pt(want.B / (c.points ?? 1))}`; const live = txt(rr.el);
    if (process.env.E2E_SHOW) console.log(`    [${L}] want ${JSON.stringify(want)} ${line}\n    ${live.slice(0, 1500)}`);
    const seen = live.replace(/\s+/g, ""); const wins = (t: string) => (live.match(new RegExp(`MATCH \\d${t}`, "g")) || []).length;   // a scramble says who won each match, with no total
    if (!c.stops) check(c.f === "scramble" ? wins("Red won") + wins("Halved") / 2 === want.A && wins("Blue won") + wins("Halved") / 2 === want.B : seen.includes(line), `Results reads ${line} (screen: ${(live.match(/Red[^A-Za-z]{0,12}Blue[^A-Za-z]{0,8}/) || [live.slice(300, 700)])[0]})`);
    check(!/not yet in a matchup|aren't set/i.test(live), "the room asks for no more setup");
    stage = "End game"; await press(rr.el, /End game for everyone/);
    if (c.stops) {
      const rows = [...document.querySelectorAll("[data-early-match]")].map(txt), sheet = txt(document.querySelector("[data-early-end]"));
      check(rows.length === Math.min(8, want.matches) && rows.filter((x) => x.includes("No result")).length === Math.min(8, want.noResult) && (want.noResult === want.matches || rows.length === 8 || rows.some((x) => /(up|Halved)$/.test(x))), `the sheet says how each match would count: ${want.matches - want.noResult} as they stand, ${want.noResult} with no result (${sheet.slice(0, 600)})`);
    }
    await press(rr.el, /^(End game|Finish anyway)$/); await settle();
    const st = (await must("status", db.from("games").select("status").eq("id", gid).single())) as { status: string }; check(st.status === "ended", `the game is ended in the database (${st.status}; refused: ${refused.slice(-2).join(" | ") || "none"})`);
    const after = txt(rr.el); check(/final|ended/i.test(after), "the room says the game is final");
    if (c.stops) check(c.f === "scramble" ? after.replace(/\s+/g, "").includes(want.A > want.B ? `Red${pt(want.A)}–${pt(want.B)}Blue` : `Blue${pt(want.B)}–${pt(want.A)}Red`) : after.replace(/\s+/g, "").includes(line) && !/If every match ended now/.test(after), `once ended, Results reads ${line} with nothing still out (screen: ${(after.match(/Red[^A-Za-z]{0,12}Blue[^A-Za-z]{0,8}/) || [after.slice(300, 900)])[0]})`); rr.unmount();

    // 5b. what a spectator is sent (212.205): the REAL public feed, through the public page's own results, against the hand-worked points
    stage = "the public links"; const tok = (await must("share the game", db.rpc("set_game_share", { p_game: gid, p_on: true }))) as unknown as string;
    const feed = (await must("the public feed", db.rpc("get_live_scorecard", { p_token: tok }))) as unknown as LiveFeed, pub = liveResults(feed), pubPts = (k: string) => pub.teams?.rows.find((r) => r.key === k)?.score;
    check(pubPts("A") === want.A / (c.points ?? 1) && pubPts("B") === want.B / (c.points ?? 1) && pub.matches.filter((m) => !m.status.noResult).length === want.matches - want.noResult, `the public scorecard has Red ${want.A / (c.points ?? 1)}, Blue ${want.B / (c.points ?? 1)} (it says ${pubPts("A")}, ${pubPts("B")} over ${pub.matches.length} matches)`);
    check(riders.every((x) => pub.status[x.id] === "plays along" && !pub.matches.some((m) => [...m.a, ...m.b].includes(x.id))), "whoever plays along is in no match on it");
    // every column the feed promises is really there: a field missing from the database function fails here, not on a phone
    const lacks = (["plays_along", "start_hole", "tee_group", "ch", "course_handicap_source", "no_show", "team", "scores"] as const).filter((k) => feed.players.some((x) => !(k in x))), lacksG = (["team_score_mode", "skins_mode", "status", "allowance_pct", "course_par", "scramble_mode", "scramble_handicap", "scramble_allowance", "lowdown_count", "lowdown_mode", "lowdown_rotation"] as const).filter((k) => !(k in feed.game));
    check(!lacks.length && !lacksG.length, `the feed carries every field the page needs (missing: ${[...lacks, ...lacksG].join(", ") || "none"})`);
    const cupTok = (await must("share the Cup", db.rpc("set_competition_share", { p_competition: cup, p_on: true }))) as unknown as string;
    const cf = (await must("the public Cup feed", db.rpc("get_live_competition", { p_token: cupTok }))) as unknown as { sessions: LiveCupSession[] }, ctot = liveCupStandings(cf.sessions).total;
    check(ctot.decidedA === want.A && ctot.decidedB === want.B, `the public Ryder Cup page has Red ${want.A}, Blue ${want.B} (it says ${ctot.decidedA}, ${ctot.decidedB})`);

    // 6. the tee time is closed, for the organizer and for a player — on screen and in the database
    stage = "the closed tee time"; for (const who of [org, B[0]]) {
      await pickUp(who); const s = await screen(<TeeTimes user={{ id: who }} activeGroupId={CLUB} activeGroupName="E2E Club" canManage={who === org} initialTeeId={tt} onConsumedDeepLink={() => {}} onSpawnGame={() => {}} onOpenGame={() => {}} onOpenCup={() => {}} />);
      check(txt(s.el).includes("GAME COMPLETE") && !buttons(s.el).some((b) => /^(RSVP|Change)$/.test(txt(b)) && txt(b.parentElement).includes("response")), `${nameOf(who)} sees GAME COMPLETE and can't change a response`); s.unmount();
    }
    const late = await db.rpc("upsert_tee_time_rsvp", { p_tee_time: tt, p_user: B[0], p_choice: "out", p_guest_names: [] }); check(!!late.error, `the database refuses a late response too (${late.error?.message ?? "it was accepted"})`);

    // 7. the Cup: FINAL, and the points
    stage = "the Cup page"; await pickUp(org); const cp = await cupPage(); const ct = txt(cp.el);
    check(ct.includes("FINAL") && !/needs attention/i.test(ct) && !buttons(cp.el).some((b) => txt(b) === "Edit schedule"), "the Cup session is FINAL and can't be edited");
    if (want.noResult) { const out = pt(want.noResult * (c.points ?? 1)), left = pt((want.matches - want.noResult) * (c.points ?? 1));
      check(ct.includes(`${want.noResult} match${want.noResult === 1 ? "" : "es"} had no result`) && ct.includes(`${out} point${want.noResult * (c.points ?? 1) === 1 ? "" : "s"} out of the Cup total`) && ct.includes(`${want.matches - want.noResult} match${want.matches - want.noResult === 1 ? "" : "es"} over 1 session`), `the Cup takes ${out} out of its total, leaving ${left} (screen: ${(ct.match(/.{0,30}scheduled points/) || ["no total"])[0]}; ${(ct.match(/\d+ match(es)? had no result.{0,80}/) || ["no line"])[0]})`); }
    const sum = `${pt(want.A)}–${pt(want.B)}`; check(ct.replace(/\s+/g, "").includes(sum), `the Cup page gives Red ${pt(want.A)}, Blue ${pt(want.B)} (screen: ${(ct.match(/SESSIONS.*/) || [ct])[0].slice(0, 500)})`); const cp2 = cp.el.cloneNode(true) as El; cp.unmount();
    // 8. the Cup is over: marked, said on its page and in the list, and told once to everyone on the roster (212.199)
    stage = "the finished Cup"; await pickUp(org); const word = want.A === want.B ? `The Cup ${n} is shared` : `${want.A > want.B ? "Red" : "Blue"} won the Cup ${n}`;
    const stat = (await must("Cup", db.from("competitions").select("status").eq("id", cup).single())) as { status: string }; check(stat.status === "complete", `the database marks the Cup complete (${stat.status})`);
    check(ct.includes(word) && !/Live projection|needs \d/.test(ct), `the Cup page is headed "${word}" (screen: ${ct.slice(0, 260)})`);
    const lp = await screen(<Competitions user={{ id: org }} activeGroupId={CLUB} canManage isSystemAdmin={false} selectedId={null} onSelected={() => {}} onOpenGame={() => {}} onCreateGame={() => {}} />);
    const cupRow = txt(lp.el.querySelector(`[data-cup-row="Cup ${n}"]`)); check(cupRow.includes("FINAL") && cupRow.includes(want.A === want.B ? `Shared, ${pt(want.A)} all` : `${want.A > want.B ? "Red" : "Blue"} won ${pt(Math.max(want.A, want.B))} to ${pt(Math.min(want.A, want.B))}`), `and FINAL in the list ("${cupRow}")`); lp.unmount();
    // the report adds up: in singles every point belongs to one player
    if (c.f === "match" || c.f === "colosseum") { const rows = [...cp2.querySelectorAll("[data-cup-player]")].map((x) => [x.closest("[data-cup-team-table]")!.getAttribute("data-cup-team-table")!, ...[...x.querySelectorAll("td")].slice(1).map(txt)]);   /* 212.216: a table per team */ const val = (t: string) => Number((t.match(/^\d+/) || ["0"])[0]) + ({ "⅛": .125, "¼": .25, "⅜": .375, "½": .5, "⅝": .625, "¾": .75, "⅞": .875 } as Record<string, number>)[t.slice(-1)]! || Number(t);
      const sumOf = (t: string) => rows.filter((r) => r[0] === (t === "Red" ? "A" : "B")).reduce((k, r) => k + (Number.isNaN(val(r[3])) ? 0 : val(r[3])), 0);
      if (want.matches > want.noResult) check(Math.abs(sumOf("Red") - want.A) < 1e-9 && Math.abs(sumOf("Blue") - want.B) < 1e-9, `the players' points add up to the Cup's (Red ${sumOf("Red")} of ${want.A}, Blue ${sumOf("Blue")} of ${want.B})`); }
    await pickUp(B[0]); // bounded: one test member
    const told = ((await must("notices", db.from("notifications").select("message, link, type").eq("user_id", B[0]).eq("type", "cup_final"))) as unknown as { message: string; link: string }[]).filter((x) => x.link.includes(cup));
    check(told.length === 1 && told[0].message.startsWith(`Cup ${n} is final: `) && announced.at(-1) === "final", `each player is told once (${told.map((x) => x.message).join(" | ") || "nothing"}; server said ${announced.at(-1)})`);
    done.push(`${L}: ${want.matches} matches, ${taps} scores tapped, Red ${sum} Blue`);
  } catch (e) { ok(false, `${L}: stopped at ${stage} — ${(e as Error).message}${refused.length ? ` | refused: ${refused.slice(-4).join(" | ")}` : ""}`); document.body.innerHTML = ""; }
}
/** 212.200 (owner, Dec 28): nobody types a match count. Trifecta 6 v 6 as he played it — add the session on the Cup page, lock the
 *  schedule, pair everyone, take a group away, put it back, make the game while the session says 6, delete the game, and make it
 *  again with one group fewer. */
async function matchups() {
  const L = "matchups decide", org = uid(1), A = [1, 2, 3, 4, 5, 6].map(uid), B = [7, 8, 9, 10, 11, 12].map(uid); let stage = "the Cup"; refused.length = 0;
  const check = (cond: unknown, what: string) => ok(cond, `${L}: ${what}`);
  try {
    await pickUp(org);
    const cup = await must("create the Cup", db.rpc("create_team_competition", { p_group: CLUB, p_name: "Matchup Cup", p_location: "Oak Hollow", p_start_date: "2027-03-20", p_team_a_name: "Red", p_team_b_name: "Blue", p_roster: [...A, ...B].map((id) => ({ user_id: id, team_key: A.includes(id) ? "A" : "B", display_name: nameOf(id) })) })) as unknown as string;
    const seeds: GameSeed[] = [];
    const page = () => screen(<Competitions user={{ id: current }} activeGroupId={CLUB} canManage={current === org} isSystemAdmin={false} selectedId={cup} onSelected={() => {}} onOpenGame={() => {}} onCreateGame={(x) => { seeds.push(x); }} />);
    const read = async () => (await must("session", db.from("competition_sessions").select("id, game_id, planned_match_count, points_per_match").eq("competition_id", cup).single())) as { id: string; game_id: string | null; planned_match_count: number; points_per_match: number };
    const typeIn = async (i: HTMLInputElement, v: string) => { await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); }); await settle(); };
    const nb = (x: string) => x.replace(/\u00a0/g, " ");

    stage = "Add session"; let s = await page(); let el = s.el; await press(el, /Add session/);
    const worth = () => nb(txt(el.querySelector("[data-form-worth]"))), fmt = () => [...el.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.value === "trifecta"))!, each = () => el.querySelector("[data-points-each]") as HTMLInputElement;
    for (const [f, w] of [["match", "6 v 6 · 6 matches"], ["fourball", "3 matches"], ["alt_shot", "3 matches"], ["scramble", "3 matches"], ["lowdown", "3 matches"], ["colosseum", "36 matches × 0.25"], ["trifecta", "3 groups · 9 matches × 1"]]) { await choose(fmt(), f); check(worth().includes(w), `${f}: ${w} (${worth()})`); }
    await typeIn(each(), "0.5"); check(worth().includes("4½ points"), `points for each match are the organizer's: at ½ it is worth 4½ (${worth()})`);
    await typeIn(each(), "1"); check(worth().includes("9 points"), "and 9 at 1"); await press(el, "Add to Ryder Cup schedule");
    let r = await read(); check(r.planned_match_count === 9 && Number(r.points_per_match) === 1, `saved as 9 matches at 1 point (${r.planned_match_count} × ${r.points_per_match})`);
    await must("lock", db.rpc("lock_competition_schedule", { p_competition: cup })); s.unmount();

    stage = "the pairings"; s = await page(); el = s.el;
    const sels = (side: string) => [...el.querySelectorAll<HTMLSelectElement>(`[data-pairing-side="${side}"] select`)], picks = () => ["A", "B"].map((x) => sels(x).map((y) => y.value).join()).join("|"), head = () => nb(txt(el.querySelector("[data-session-worth]")));
    for (const side of ["A", "B"]) for (let i = 0; i < 6; i++) await choose(sels(side)[i], options(sels(side)[i])[0].value);
    check(head() === "3 groups · 9 matches · 9 points", `three groups filled (${head()})`); const full = picks();
    const gone = [...sels("A").slice(2, 4), ...sels("B").slice(2, 4)].map((x) => nameOf(x.value));
    stage = "Remove"; await press(el.querySelector('[data-remove-match="2"]')!.parentElement!, "Remove");
    r = await read(); check(head() === "2 groups · 6 matches · 6 points" && r.planned_match_count === 6, `group 2 removed, with the schedule locked (${head()}; database ${r.planned_match_count})`);
    const card = txt(el.querySelector("[data-not-in-match]")); check(gone.every((x) => card.includes(x)) && sels("A").length === 4, `its four players are listed (${card.slice(0, 90)})`);
    await press(el, "Undo"); r = await read(); check(picks() === full && r.planned_match_count === 9, `Undo puts the group back as it was (${r.planned_match_count})`);

    const create = async (say: RegExp) => {
      seeds.length = 0; await press(el, /Set up this session.s game/); if (document.querySelector("[role=dialog]") && !seeds[0]) await press(document.body, /^(OK|Yes|Continue|Set up)/);
      if (!seeds[0]) throw new Error(`nothing handed over — ${txt(el).slice(-400)}`);
      const cg = await screen(<CreateGame user={{ id: org }} displayName={nameOf(org)} activeGroupId={CLUB} seed={seeds[0] as never} onCancel={() => {}} onCreated={(() => {}) as never} />);
      if (!txt(cg.el).includes("tees")) await press(cg.el, /Oak Hollow/);
      for (let i = 0; i < 4; i++) await press(cg.el, "Continue"); const rv = nb(txt(cg.el.querySelector("[data-one-step-review]"))); check(say.test(rv), `Review: ${(rv.match(/\d+ (matches|of).{0,160}/) || [rv.slice(-200)])[0]}`);
      await press(cg.el, "Create game"); await settle(); cg.unmount(); const x = await read(); if (!x.game_id) throw new Error("no game was made"); return x;
    };
    stage = "Create, the session down for 6"; await must("stale count", db.rpc("set_session_actual_matches", { p_session: r.id, p_count: 6, p_reason: "as it was" })); s.unmount(); s = await page(); el = s.el;
    r = await create(/9 matches — the session was down for 6.*from 6 to 9 points/); check(r.planned_match_count === 9, `the game is made and the session says 9 (${r.planned_match_count})`); s.unmount();
    stage = "the game deleted"; await must("delete the game", db.rpc("delete_competition_session_game", { p_game: r.game_id }));
    r = await read(); check(!r.game_id && r.planned_match_count === 6, `its game deleted, the session has the count it had before (${r.planned_match_count})`);

    stage = "half a matchup"; s = await page(); el = s.el; for (const i of [5, 4]) await choose(sels("A")[i], "");
    seeds.length = 0; await press(el, /Set up this session.s game/); check(!seeds[0] && /group 3 has only one side/.test(txt(el)), "a group with one side stops: finish it or remove it");
    await press(el.querySelector('[data-remove-match="3"]')!.parentElement!, "Remove"); await press(el, "All 4 play along");
    r = await read(); check(r.planned_match_count === 6 && head() === "2 groups · 6 matches · 6 points" && !el.querySelector("[data-not-in-match]"), `removed, the four play along (${head()})`);
    r = await create(/6 of 6 planned ✓/); const cards = (await must("cards", db.from("game_players").select("plays_along").eq("game_id", r.game_id!))) as { plays_along: boolean }[];   // bounded: one test game
    check(r.planned_match_count === 6 && cards.length === 12 && cards.filter((x) => x.plays_along).length === 4, `12 cards, 4 playing along, 6 matches (${cards.length}, ${cards.filter((x) => x.plays_along).length}, ${r.planned_match_count})`); s.unmount();
    // 212.203: random scores — nowhere to be seen in another club (even one marked as a test club), there in App Testing, and what they save
    stage = "random scores"; const manage = async () => { const m = await screen(<Tournaments session={{ user: { id: org, user_metadata: { full_name: nameOf(org) } } } as never} activeGroupId={CLUB} openGameId={r.game_id!} />); await press(m.el, "⚙ Manage game"); if (!m.el.querySelector("[data-plays-along]")) await press(m.el, /^(\d+|✓)?\s*Players/); return m; };
    await must("marked as a test club", service.from("groups").update({ is_test: true }).eq("id", CLUB).select()); let mg = await manage(); check(!!mg.el.querySelector("[data-plays-along]") && !txt(mg.el).includes("AUTO-SCORE"), "another club's game has no random scores button, even one marked as a test club"); mg.unmount();
    await must("unmark", service.from("groups").update({ is_test: false }).eq("id", CLUB).select());
    const APP = "41935c40-282b-4c61-8887-5d4554b764f7"; await must("App Testing", service.from("groups").upsert({ id: APP, name: "App Testing", created_by: org, is_test: true }).select()); await must("its members", service.from("group_members").upsert([...A, ...B].map((u) => ({ group_id: APP, user_id: u, email: `${u}@t.test`, role: u === org ? "admin" : "member", status: "active" }))).select());
    await must("out of the Cup", service.from("competition_sessions").update({ game_id: null }).eq("id", r.id).select()); await must("an App Testing game", service.from("games").update({ group_id: APP }).eq("id", r.game_id!).select()); mg = await manage();
    check(txt(mg.el).includes("APP TESTING · AUTO-SCORE"), "an App Testing game has it"); await press(mg.el, /Random scores for everyone/); await settle();
    const said = txt(mg.el); mg.unmount();
    const auto = (await must("cards", db.from("game_players").select("scores,putts,fairways,penalties,sand").eq("game_id", r.game_id!))) as { scores: (number | null)[]; putts: (number | null)[]; fairways: (string | null)[]; penalties: (number | null)[]; sand: (boolean | null)[] }[];   // bounded: one test game
    check(auto.every((x) => x.scores.slice(0, 9).every((v, i) => x.putts[i] != null && x.penalties[i] != null && x.sand[i] != null && ["hit", "left", "right"].includes(x.fairways[i]!) && v! - x.putts[i]! - x.penalties[i]! >= 2) && x.putts.slice(9).every((v) => v == null)), "every hole has putts, a fairway, penalties and sand that add up to its score");
    check(/Scored 12 players through hole 9/.test(said) && auto.length === 12 && auto.every((x) => x.scores.slice(0, 9).every((v) => v! >= 2 && v! <= 6) && x.scores.slice(9).every((v) => v == null)), `12 cards filled to hole 9, each hole 2 under to 2 over (${(said.match(/Scored[^.]*\.|Couldn't[^.]*\./) || ["nothing said"])[0]})`);
    await must("tidy up", service.from("games").delete().eq("id", r.game_id!).select()); done.push(`${L}: trifecta 6 v 6`);
  } catch (e) { ok(false, `${L}: stopped at ${stage} — ${(e as Error).message}${refused.length ? ` | refused: ${refused.slice(-4).join(" | ")}` : ""}`); document.body.innerHTML = ""; }
}
/** 212.206 (owner, Dec 29): ten In, eight spots. The Cup, the captains, the tee time, Create and the public page all use the same eight. */
async function waitlist() {
  const L = "waitlist", org = uid(1), A = [1, 2, 3, 4, 5, 6].map(uid), B = [7, 8, 9, 10, 11, 12].map(uid); let stage = "the Cup"; refused.length = 0;
  const check = (cond: unknown, what: string) => ok(cond, `${L}: ${what}`), nb = (x: string) => x.replace(/\u00a0/g, " ");
  try {
    await pickUp(org);
    const cup = await must("create the Cup", db.rpc("create_team_competition", { p_group: CLUB, p_name: "Waitlist Cup", p_location: "Oak Hollow", p_start_date: "2027-03-22", p_team_a_name: "Red", p_team_b_name: "Blue", p_roster: [...A, ...B].map((id) => ({ user_id: id, team_key: A.includes(id) ? "A" : "B", display_name: nameOf(id) })) })) as unknown as string;
    for (const id of [A[0], B[0]]) await must("captain", db.from("competition_players").update({ is_captain: true }).eq("competition_id", cup).eq("user_id", id).select());
    const tt = (await must("tee time", db.from("tee_times").insert({ group_id: CLUB, created_by: org, title: "Waitlist day", course: "Oak Hollow", play_date: "2027-03-22", tee_off_times: ["08:00", "08:10"], competition_id: cup, max_spots: 8 }).select("id").single()) as { id: string }).id;
    const ses = (await must("session", db.from("competition_sessions").insert({ competition_id: cup, name: "Day 1", format: "match", session_order: 1, play_date: "2027-03-22", points_per_match: 1, planned_match_count: 4, tee_time_id: tt }).select("id").single()) as { id: string }).id;
    const order = [0, 1, 2, 3, 4].flatMap((i) => [A[i], B[i]]);
    for (const id of order) { await pickUp(id); await must(`sign-up ${nameOf(id)}`, db.rpc("upsert_tee_time_rsvp", { p_tee_time: tt, p_user: id, p_choice: "in", p_guest_names: [] })); }
    const seeds: GameSeed[] = []; let toTee = "";
    const page = () => screen(<Competitions user={{ id: current }} activeGroupId={CLUB} canManage={current === org} isSystemAdmin={false} selectedId={cup} onSelected={() => {}} onOpenGame={() => {}} onCreateGame={(x) => { seeds.push(x); }} onOpenTeeTime={(id) => { toTee = id; }} />);
    // the screens' rule and the database's, on the same rows — with guests and a mover too
    // bounded: one tee time and its answers
    const same = async (what: string) => { const rs = (await must("answers", db.from("tee_time_rsvps").select("id, user_id, choice, guest_names, signup_order").eq("tee_time_id", tt))) as { id: string; user_id: string; choice: string; guest_names: string[]; signup_order: number }[], max = ((await must("spots", db.from("tee_times").select("max_spots").eq("id", tt).single())) as { max_spots: number }).max_spots;
      const f = teeField(rs, max), sv = (await must("the server's", service.rpc("tee_time_field", { p_tee: tt }))) as unknown as { user_id: string; waitlisted: boolean; wait_no: number | null }[]; const x = [f.playing.map((r) => r.user_id), f.waiting.map((r) => `${r.user_id}#${f.place.get(r.user_id)}`)], y = [sv.filter((r) => !r.waitlisted).map((r) => r.user_id), sv.filter((r) => r.waitlisted).map((r) => `${r.user_id}#${r.wait_no}`)];
      check(JSON.stringify(x) === JSON.stringify(y), `the app and the database agree on who plays: ${what} (${x[0].length} + ${x[1].length})`); };
    await pickUp(org); await same("10 in, 8 spots");
    stage = "the Cup's field"; let s = await page(), t = nb(txt(s.el.querySelector("[data-session-field]"))); check(t.includes("8 playing · 2 on the waitlist") && t.includes("Red 4") && t.includes("Blue 4") && t.includes(`#1 ${nameOf(A[4])}`) && t.includes(`#2 ${nameOf(B[4])}`), `the Cup says so, by name (${t.slice(0, 220)})`);
    await press(s.el.querySelector("[data-field-waitlist]")!, /Open tee time/); check(toTee === tt, "and opens the tee time"); s.unmount();
    stage = "the captains"; for (const side of ["A", "B"] as const) { await pickUp(side === "A" ? A[0] : B[0]); s = await page(); const sels = () => [...s.el.querySelectorAll<HTMLSelectElement>(`[data-pairing-side="${side}"] select`)], wl = side === "A" ? A[4] : B[4];
      check(sels().length === 4 && sels().every((x) => !options(x).some((o) => o.value === wl)), `${side === "A" ? "Red" : "Blue"}: four matches, and ${nameOf(wl)} isn't offered (${sels().length})`);
      for (let i = 0; i < 4; i++) await choose(sels()[i], side === "A" ? A[i] : B[(i + 3) % 4]); await press(s.el, `Confirm ${side === "A" ? "Red" : "Blue"}'s side`); s.unmount(); }
    stage = "a spot is lost"; await pickUp(org); await must("seven spots", db.from("tee_times").update({ max_spots: 7 }).eq("id", tt).select()); await same("7 spots"); s = await page(); t = nb(txt(s.el));
    check(t.includes(`${nameOf(B[3])} is on the waitlist but is in match 1.`) && t.includes("Fix match 1 first.") && !!([...s.el.querySelectorAll("button")].find((b) => /Set up this session/.test(txt(b))) as HTMLButtonElement)?.disabled, "the player and the match are named, and the game can't be set up");
    // Undo after a Remove: he can't come back without a spot, but nobody else may end up against somebody new
    const plan = async () => ((await must("the plan", db.from("competition_session_pairings").select("matches").eq("session_id", ses).single())) as { matches: { n: number; a: string[]; b: string[] }[] }).matches.map((m) => `${m.a.map((x) => A.indexOf(x) + 1)}v${m.b.map((x) => B.indexOf(x) + 1)}`).join();
    const before = await plan(); await press(s.el.querySelector('[data-remove-match="1"]')!.parentElement!, "Remove"); await press(s.el.querySelector("[data-match-removed]")!, "Undo"); check(before === "1v4,2v1,3v2,4v3" && (await plan()) === "1v,2v1,3v2,4v3" && nb(txt(s.el)).includes(`is back without ${nameOf(B[3])}`), `Undo puts everybody back against the same player, and says who is missing (${await plan()})`); s.unmount();
    await must("back as it was", db.from("tee_times").update({ max_spots: 8 }).eq("id", tt).select()); await must("Blue again", db.rpc("set_session_pairings", { p_session: ses, p_side: "B", p_slots: [3, 0, 1, 2].map((k, i) => ({ n: i + 1, ids: [B[k]] })) })); await must("seven again", db.from("tee_times").update({ max_spots: 7 }).eq("id", tt).select());
    const tee = async () => screen(<TeeTimes user={{ id: org }} activeGroupId={CLUB} activeGroupName="E2E Club" canManage initialTeeId={tt} onConsumedDeepLink={() => {}} onSpawnGame={(x) => { seeds.push(x as GameSeed); }} onOpenGame={() => {}} onOpenCup={() => {}} />);
    let tm = await tee(); await press(tm.el, /^Create the Cup session.s game/); check(!seeds.length && nb(txt(tm.el)).includes("is on the waitlist but is in match 1"), "nor from the tee time"); tm.unmount();
    stage = "room again"; const guest = await service.from("tee_time_rsvps").update({ guest_names: ["Bob"] }).eq("tee_time_id", tt).eq("user_id", A[1]).select(); check(/players only/.test(guest.error?.message || ""), "a Cup tee time takes no guest (0274)"); await must("eight spots", db.from("tee_times").update({ max_spots: 8 }).eq("id", tt).select()); await same("8 spots");
    const pub = await must("share", service.from("competitions").update({ share_token: "e2e-waitlist-token-0123456789" }).eq("id", cup).select()); check(!!pub, "shared");
    const live = (await must("the public page", db.rpc("get_live_competition", { p_token: "e2e-waitlist-token-0123456789" }))) as { sessions: { field: string[]; waitlisted: number }[] }; check(live.sessions[0].field.length === 8 && live.sessions[0].waitlisted === 2, `the public Cup page has the same eight (${live.sessions[0].field.length}, ${live.sessions[0].waitlisted})`);
    tm = await tee(); await press(tm.el, /^Create the Cup session.s game/); tm.unmount(); check(seeds.length === 1 && seeds[0].memberIds?.length === 8 && !seeds[0].memberIds.includes(A[4]) && !seeds[0].memberIds.includes(B[4]), `the tee time hands over the eight (${seeds[0]?.memberIds?.length})`);
    seeds.length = 0; s = await page(); await press(s.el, /Set up this session.s game/); check((seeds as GameSeed[])[0]?.memberIds?.length === 8, `so does the Cup (${(seeds as GameSeed[])[0]?.memberIds?.length})`); s.unmount();
    await must("tidy up", service.from("competition_sessions").delete().eq("id", ses).select()); done.push("waitlist: 10 in, 8 spots");
  } catch (e) { ok(false, `${L}: stopped at ${stage} — ${(e as Error).message}${refused.length ? ` | refused: ${refused.slice(-4).join(" | ")}` : ""}`); document.body.innerHTML = ""; }
}
(async () => {
  if (!ONLY || ONLY === "matchups") await matchups();
  if (!ONLY || ONLY === "waitlist") await waitlist();
  let n = 0;
  for (const c of CASES) { n++; if (ONLY && !`${c.f} ${c.a}v${c.b}${c.along ? "+" : ""}${c.stops ? " stopped" : ""}${c.live ? ` ${c.live}` : ""}`.includes(ONLY)) continue; const t0 = Date.now(); await run(c, n); console.log(`  … ${c.f} ${c.a} v ${c.b}${c.along ? " + along" : ""}: ${Math.round((Date.now() - t0) / 1000)}s`); }
  for (const l of done) console.log("  · " + l);
  report("every Cup format end to end on the real database (212.196)"); process.exit(process.exitCode ?? 0);
})();
