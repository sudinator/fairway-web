/** 212.193–194 — the UNEVEN-SIDES workflow driven THROUGH THE SCREENS (owner, Dec 27: "ensure each screen works step by
 * step from the code" after 212.190's logic-level test missed a dead "+ Add a match" button and a missing row).
 *
 * THE ONE RULE: a step may only do what a person can see on the rendered screen — pick an option that is in the
 * dropdown, click a button that is rendered. No state is built by hand. If the row isn't there, the test can't fill it.
 *
 * Chain, for every Cup format with uneven sides:
 *   1. the captains' PAIRINGS PANEL (components/cup-pairings) against a fake server that applies the SQL's rules
 *      (0259 + 0262 + 0263 set_session_pairings / set_session_play_along / confirm — including "trailing empty matches
 *      are dropped", which is what killed "+ Add a match")
 *   2. CREATE GAME from the session (components/tournaments CreateGame) with the seed the Cup page builds from that
 *      plan — the steps, carry-in, the Review line, the one save it makes
 *   3. the game as SAVED, scored by the Cup engine (lib/competition) — the function layer, from the screen's own save
 * The calls the panel makes are recorded so ci/assert-uneven-cup-workflow.sql can replay them on the real functions. */
import { renderScreen, ok, report } from "./screen-harness";
// realtime: an inert socket, so the game room's channel never reaches the network
class InertSocket { readyState = 3; onopen: unknown = null; onclose: unknown = null; onerror: unknown = null; onmessage: unknown = null; send() {} close() {} addEventListener() {} removeEventListener() {} }
(globalThis as { WebSocket: unknown }).WebSocket = InertSocket;
if (typeof (window as { matchMedia?: unknown }).matchMedia !== "function") (window as unknown as { matchMedia: unknown }).matchMedia = (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } });
import * as React from "react";
import * as fs from "fs";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { PairingsPanel } from "@/components/cup-pairings";
import Tournaments, { CreateGame } from "@/components/tournaments";
import { TeeTimes } from "@/components/tee-times";
import { Competitions } from "@/components/competitions";
import { saveGameSnapshot } from "@/lib/draft";
import { checkScoringDevice } from "@/lib/scoring-device";
import { checkPlan, planToLineup, rosterNames, type PairingsPlan } from "@/lib/cup-pairings";
import type { CompetitionPlayer, CompetitionSession } from "@/lib/competition";

// ── the field ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const uid = (i: number) => `00000000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`;
const NAMES = ["Amit Sud", "Raj Mehta", "Nihar Shah", "Karan Patel", "Sam Lee", "Vikram Rao", "Bo Li", "Lex Rivera", "Dev Kapoor", "Arjun Nair", "Mo Khan", "Arun Rao"];
const ROSTER_ROWS = NAMES.map((display_name, i) => ({ id: uid(i + 1), display_name, handicap_index: [14.7, 4.2, 19.4, 6.4, 22.4, 11.3, 9.1, 16.8, 12.5, 8.8, 10.1, 15.5][i], avatar_url: null }));
const COURSE = { id: "c1", data: { id: "c1", name: "Oak Hollow", location: "Livingston, NJ",
  holes: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: [4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5][i], si: [7, 1, 17, 11, 3, 15, 9, 5, 13, 8, 2, 18, 6, 12, 4, 16, 10, 14][i] })),
  tees: [{ name: "Blue", rating: 72.3, slope: 133, par: 72, yardages: Array(18).fill(380) }] } };
const ME = { id: uid(1) };

// ── the fake Cup server: the SQL's rules, in order, as 0259/0262/0263 state them ───────────────────────────────────────
type Slot = { n: number; ids: string[] };
class CupServer {
  plan: PairingsPlan = { matches: [], play_along: [], absent: [], a_confirmed_at: null, b_confirmed_at: null };
  calls: { fn: string; args: unknown }[] = [];
  constructor(public format: CompetitionSession["format"], public inA: string[], public inB: string[]) {}
  setSide(side: "A" | "B", slots: Slot[]) {
    this.calls.push({ fn: "set_session_pairings", args: { side, slots } });
    const mine = side === "A" ? this.inA : this.inB, other = side === "A" ? this.inB : this.inA;
    const seen: string[] = []; let dbl: string | null = null;
    const ns = slots.map((s) => s.n);
    for (const s of slots) {
      if (!(s.n >= 1 && s.n <= 50)) throw new Error("Match number out of range");
      if (ns.filter((n) => n === s.n).length > 1) throw new Error(`Match ${s.n} is listed twice`);
      if (s.ids.length > 4) throw new Error("At most four a side in one match");
      for (const id of s.ids) {
        if ((this.plan.absent ?? []).includes(id)) throw new Error("That player is not in this round");
        if (!mine.includes(id)) throw new Error("A player in the slots is not on this side of the Cup");
        if (seen.includes(id)) {
          if (this.format !== "match") throw new Error("A player is in two matches");
          if (mine.length >= other.length) throw new Error("Only a player on the smaller side may play two matches");
          if (dbl && dbl !== id) throw new Error("Only one player may play two matches");
          if (seen.filter((x) => x === id).length >= 2) throw new Error("A player may play two matches at most");
          dbl = id;
        }
        if (this.plan.play_along.includes(id)) throw new Error("A player marked as playing along can't be in a match");
        seen.push(id);
      }
    }
    const max = Math.max(0, ...ns, ...this.plan.matches.map((m) => m.n));
    const next = Array.from({ length: max }, (_, i) => {
      const n = i + 1; const cur = this.plan.matches.find((m) => m.n === n); const s = slots.find((x) => x.n === n);
      return { n, a: side === "A" ? (s?.ids ?? []) : (cur?.a ?? []), b: side === "B" ? (s?.ids ?? []) : (cur?.b ?? []) };
    });
    while (next.length && !next[next.length - 1].a.length && !next[next.length - 1].b.length) next.pop();   // trailing empties dropped
    this.plan = { ...this.plan, matches: next, a_confirmed_at: side === "A" ? null : this.plan.a_confirmed_at, b_confirmed_at: side === "B" ? null : this.plan.b_confirmed_at };
  }
  playAlong(ids: string[]) {
    this.calls.push({ fn: "set_session_play_along", args: { ids } });
    for (const id of ids) {
      if (![...this.inA, ...this.inB].includes(id)) throw new Error("Not on the Cup roster");
      if (this.plan.matches.some((m) => m.a.includes(id) || m.b.includes(id))) throw new Error("A player in a match can't also play along");
    }
    this.plan = { ...this.plan, play_along: ids, a_confirmed_at: null, b_confirmed_at: null };
  }
  confirm(side: "A" | "B", on: boolean) {
    this.calls.push({ fn: "confirm_session_pairings", args: { side, on } });
    this.plan = { ...this.plan, [side === "A" ? "a_confirmed_at" : "b_confirmed_at"]: on ? "2026-12-27T20:00:00Z" : null };
  }
}

const flush = async (n = 4) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

// ── stage 1: the pairings panel, driven through the DOM ────────────────────────────────────────────────────────────────
function Panel({ server, session, roster }: { server: CupServer; session: CompetitionSession; roster: CompetitionPlayer[] }) {
  const [, bump] = React.useState(0);
  const re = () => bump((x) => x + 1);
  return <PairingsPanel session={session} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={roster} inA={server.inA} inB={server.inB} plan={server.plan}
    canEditA canEditB canPlayAlong onSetSide={async (s, slots) => { server.setSide(s, slots); re(); }} onConfirm={async (s, on) => { server.confirm(s, on); re(); }} onPlayAlong={async (ids) => { server.playAlong(ids); re(); }} />;
}
const selects = (el: HTMLElement, side: "A" | "B", n: number) => [...el.querySelectorAll<HTMLSelectElement>(`[data-pairing-side="${side}"][data-pairing-match="${n}"] select`)];
const options = (s: HTMLSelectElement) => [...s.options].filter((o) => o.value).map((o) => ({ value: o.value, label: o.textContent || "" }));
const choose = async (s: HTMLSelectElement, value: string) => {
  if (!options(s).some((o) => o.value === value)) throw new Error(`"${value}" is not in the dropdown — it offers: ${options(s).map((o) => o.label).join(", ")}`);
  await act(async () => { const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!; setter.call(s, value); s.dispatchEvent(new Event("change", { bubbles: true })); }); await flush();
};
const click = async (el: HTMLElement, text: string) => {
  const b = [...el.querySelectorAll("button")].find((x) => (x.textContent || "").trim().includes(text));
  if (!b) throw new Error(`no button "${text}" — screen says: ${(el.textContent || "").slice(0, 240)}`);
  if (b.disabled) throw new Error(`button "${text}" is disabled`);
  await act(async () => { b.click(); }); await flush();
};
const rows = (el: HTMLElement) => (el.textContent || "").match(/(MATCH|GROUP) \d+/g)?.length ?? 0;

/** fill the panel the way a captain would: row by row, the first name still offered; "second" names who takes a 2nd match */
async function fillSide(el: HTMLElement, side: "A" | "B", perSide: number, nRows: number, second?: string) {
  for (let n = 1; n <= nRows; n++) {
    for (let k = 0; k < perSide; k++) {
      const s = selects(el, side, n)[k];
      if (!s) throw new Error(`no slot ${k + 1} for ${side} in match ${n} (rows on screen: ${rows(el)})`);
      const fresh = options(s).filter((o) => !o.label.includes("(2nd match)"));
      const pick = fresh[0] ?? (second ? options(s).find((o) => o.value === second && o.label.includes("(2nd match)")) : undefined);
      if (!pick && perSide === 2 && n === nRows && k === 1) return;   // the smaller side's last match is 2 v 1: one slot stays empty
      if (!pick) throw new Error(`${side} match ${n} slot ${k + 1}: nothing left to pick (offers ${options(s).map((o) => o.label).join(", ") || "nothing"})`);
      await choose(s, pick.value);
    }
  }
}

type Case = { label: string; format: CompetitionSession["format"]; nA: number; nB: number; along?: number[]; second?: number; teamSize?: number; rowsExpected: number; matches: number; planned?: number; createSteps: string[]; review: string; noPanel?: boolean; locked?: boolean; setsTo?: number; blocked?: boolean };
const CASES: Case[] = [
  { label: "singles 3 v 2, Blue's odd player doubles up", format: "match", nA: 3, nB: 2, second: 4, rowsExpected: 3, matches: 3, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "3 of 3 planned ✓" },
  { label: "singles 3 v 2, Red's odd player plays along", format: "match", nA: 3, nB: 2, along: [3], rowsExpected: 2, matches: 2, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "2 of 2 planned ✓" },
  // 4 v 3 is the 2 v 1 shape (lib/grouping teamSizesFitGroups: the bigger side even, one short). 5 v 4 is 2 v 2 + 2 v 2 + one playing along.
  { label: "four-ball 4 v 3, one 2 v 1", format: "fourball", nA: 4, nB: 3, rowsExpected: 2, matches: 2, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "2 of 2 planned ✓" },
  { label: "trifecta 4 v 3, one 2 v 1", format: "trifecta", nA: 4, nB: 3, rowsExpected: 2, matches: 2, planned: 6, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "6 of 6 planned ✓" },   // a trifecta foursome = 3 matches on the session
  { label: "four-ball 5 v 4, one plays along", format: "fourball", nA: 5, nB: 4, along: [5], rowsExpected: 2, matches: 2, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "2 of 2 planned ✓" },
  { label: "scramble (pairs) 5 v 4, one plays along", format: "scramble", nA: 5, nB: 4, along: [5], teamSize: 2, rowsExpected: 2, matches: 2, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "2 of 2 planned ✓" },
  { label: "Lowdown (pairs) 5 v 4, one plays along", format: "lowdown", nA: 5, nB: 4, along: [5], teamSize: 2, rowsExpected: 2, matches: 2, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "2 of 2 planned ✓" },
  // 212.195 (owner, Dec 27: "the Colosseum doesn't work when it is uneven teams"): no pairings to plan, matches = A × B
  ...([["3 v 3 as planned", 3, 3, 9, "9 of 9 planned ✓"], ["3 v 2 as planned", 3, 2, 6, "6 of 6 planned ✓"], ["2 v 3 as planned", 2, 3, 6, "6 of 6 planned ✓"], ["5 v 4 planned as 5 a side", 5, 4, 25, "creating the game sets it to 20", 20], ["5 v 4 planned as 4 a side", 5, 4, 16, "creating the game sets it to 20", 20]] as [string, number, number, number, string, number?][])
    .map(([l, nA, nB, matches, review, setsTo]): Case => ({ label: `Colosseum ${l}`, format: "colosseum", nA, nB, rowsExpected: 0, matches, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review, noPanel: true, setsTo })),
  { label: "Colosseum 5 v 4 planned as 4 a side, schedule locked", format: "colosseum", nA: 5, nB: 4, rowsExpected: 0, matches: 16, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "creating the game sets it to 20", noPanel: true, locked: true, setsTo: 20 },
  // 212.200 (owner, Dec 28: "it says the workflow created 9 matches, but expected 6 and it wouldn't let me start the game"): more than the session says is told, never a block
  { label: "trifecta 4 v 4, the session down for 3", format: "trifecta", nA: 4, nB: 4, rowsExpected: 2, matches: 2, planned: 3, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "creating the game sets it to 6", setsTo: 6 },
  { label: "four-ball 4 v 4, the session down for 1", format: "fourball", nA: 4, nB: 4, rowsExpected: 2, matches: 2, planned: 1, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "creating the game sets it to 2", setsTo: 2 },
  { label: "Colosseum 3 v 2, one plays along", format: "colosseum", nA: 3, nB: 2, along: [3], rowsExpected: 0, matches: 4, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "4 of 4 planned ✓", noPanel: true },
  { label: "alternate shot 5 v 4, one plays along", format: "alt_shot", nA: 5, nB: 4, along: [5], rowsExpected: 2, matches: 2, createSteps: ["Course", "Game", "Players", "Teams", "Review"], review: "2 of 2 planned ✓" },
];

const results: string[] = [];
type SaveBody = { p_game: Record<string, unknown>; p_players: { id: string; user_id: string; plays_along?: boolean }[]; p_teams?: { player: string; team: string }[]; p_groups?: { player: string; group: number }[]; p_foursomes?: unknown[] | null };
const saved: Record<string, SaveBody> = {};
(async () => {
  // ── "+ Add a match" (the 212.192 bug): the row it adds stays on screen until a player is put in it ──
  {
    const A = [uid(1), uid(2), uid(3)], B = [uid(4), uid(5), uid(6)];
    const roster: CompetitionPlayer[] = [...A, ...B].map((id) => ({ competition_id: "cup-1", user_id: id, team_key: A.includes(id) ? "A" : "B", display_name: NAMES[Number(id.slice(-2)) - 1], is_captain: false }));
    const session = { id: "sess-0", competition_id: "cup-1", name: "Day 0", format: "match", session_order: 1, play_date: "2027-01-15", points_per_match: 1, planned_match_count: 3, game_id: null, tee_time_id: "tt-1", scramble_team_size: null } as unknown as CompetitionSession;
    const server = new CupServer("match", A, B);
    const t = renderScreen(<Panel server={server} session={session} roster={roster} />);
    try {
      ok(rows(t.el) === 3, `add a match: singles 3 v 3 starts with 3 rows (got ${rows(t.el)})`);
      await click(t.el, "Add a match");
      ok(rows(t.el) === 4, `add a match: the button adds a 4th row on screen (got ${rows(t.el)})`);
      ok(server.plan.matches.length === 0, "add a match: nothing is sent to the server for an empty row");
      await fillSide(t.el, "A", 1, 3);
      ok(rows(t.el) === 4 && server.plan.matches.length === 3, `add a match: filling rows 1–3 keeps the 4th on screen (${rows(t.el)} rows, ${server.plan.matches.length} matches on the server)`);
    } catch (e) { ok(false, `add a match: ${(e as Error).message}`); }
    t.unmount?.();
  }
  for (const c of CASES) {
    const A = Array.from({ length: c.nA }, (_, i) => uid(i + 1)), B = Array.from({ length: c.nB }, (_, i) => uid(c.nA + i + 1));
    const roster: CompetitionPlayer[] = [...A, ...B].map((id, i) => ({ competition_id: "cup-1", user_id: id, team_key: A.includes(id) ? "A" : "B", display_name: NAMES[Number(id.slice(-2)) - 1], is_captain: i === 0 || id === B[0] }));
    const names = rosterNames(roster);
    const session = { id: "sess-1", competition_id: "cup-1", name: "Day 1", format: c.format, session_order: 1, play_date: "2027-01-15", points_per_match: 1, planned_match_count: c.planned ?? c.matches, game_id: null, tee_time_id: "tt-1", scramble_team_size: c.teamSize ?? null } as unknown as CompetitionSession;
    const server = new CupServer(c.format, A, B);
    const t = renderScreen(<Panel server={server} session={session} roster={roster} />);
    const el = t.el;
    const perSide = c.format === "match" ? 1 : 2;
    try {
      // who plays along is set first (a chip per player, rendered)
      if (c.noPanel) { ok((el.textContent || "").includes("nothing to pair"), `${c.label}: the panel says there is nothing to pair`); throw new Error("no-panel"); }
      // 212.216: plays along — a column per team under its name, each player in their own
      const inSide = (k: string) => [...el.querySelectorAll(`[data-tick-side="${k}"] [data-play-along]`)].map((x) => x.getAttribute("data-play-along")).sort().join();
      ok(inSide("A") === [...A].sort().join() && inSide("B") === [...B].sort().join() && (el.querySelector('[data-tick-side="A"]')?.textContent || "").startsWith("Red · 0"), `${c.label}: plays along — each player under their own team`);
      for (const i of c.along ?? []) { const b = el.querySelector(`[data-play-along="${uid(i)}"]`) as HTMLButtonElement; await act(async () => { b.click(); }); await flush(); ok(el.querySelector(`[data-play-along="${uid(i)}"]`)?.getAttribute("aria-checked") === "true", `${c.label}: ${names[uid(i)]} is ticked as playing along`); }
      ok(rows(el) === c.rowsExpected, `${c.label}: the panel shows ${c.rowsExpected} match rows (got ${rows(el)})`);
      await fillSide(el, "A", perSide, c.rowsExpected);
      // the 2 v 1 family: the bigger side's odd pair meets one player — the last row's smaller side has one slot filled
      await fillSide(el, "B", perSide, c.rowsExpected, c.second ? uid(c.second) : undefined);
      ok(!!el.querySelector("[data-plan-ok]"), `${c.label}: the plan reads complete on screen (${checkPlan(server.plan, c.format, A, B, names, c.teamSize).problems.join("; ") || "ok"})`);
      await click(el, "Confirm Red"); await click(el, "Confirm Blue");
      ok(!!server.plan.a_confirmed_at && !!server.plan.b_confirmed_at && (el.textContent || "").includes("RED CONFIRMED · BLUE CONFIRMED"), `${c.label}: both captains confirmed on screen`);
      if (c.second) ok(server.plan.matches.filter((m) => m.b.includes(uid(c.second!))).length === 2, `${c.label}: ${names[uid(c.second)]} is in two matches on the server`);
    } catch (e) { if ((e as Error).message !== "no-panel") { ok(false, `${c.label}: panel — ${(e as Error).message}`); t.unmount?.(); continue; } }
    const panelRows = rows(el);
    t.unmount?.();

    // ── stage 2: Create Game from the session, with the seed the Cup page builds (components/competitions createSessionGame)
    const lineup = c.noPanel ? undefined : planToLineup(server.plan, c.format, A, B);
    const seed = { teeTimeId: "tt-1", lineup, playDate: "2027-01-15", course: null, memberIds: [...A, ...B], rosterIds: [...A, ...B], guests: [], name: "Trip Cup · Day 1", gameType: c.format,
      teamNames: { A: "Red", B: "Blue" }, participantTeams: Object.fromEntries([...A.map((id) => [id, "A"]), ...B.map((id) => [id, "B"])]),
      competitionSession: { sessionId: "sess-1", competitionId: "cup-1", name: "Day 1", sessionOrder: 1, format: c.format, scrambleTeamSize: c.teamSize, playDate: "2027-01-15", pointsPerMatch: 1, plannedMatchCount: c.planned ?? c.matches } };
    const bodies: unknown[] = []; const calls: string[] = []; const adjusts: { p_count: number }[] = [];
    (globalThis as { fetch: unknown }).fetch = async (input: string | URL, init?: { body?: string }) => {
      const url = String(input); calls.push(url); const body = init?.body ? JSON.parse(init.body) : null;
      const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json", "content-range": "0-99/*" } });
      if (url.includes("/rpc/set_session_actual_matches")) adjusts.push(body);
      if (url.includes("/rpc/create_game_complete")) { bodies.push(body); return json("11111111-1111-1111-1111-111111111111"); }
      if (url.includes("/rest/v1/competition_sessions")) return new Response(JSON.stringify({ id: "sess-1" }), { status: 200, headers: { "content-type": "application/json" } });
      if (url.includes("/rest/v1/group_courses")) return json([{ course_id: "c1" }]);
      if (url.includes("/rest/v1/favorite_courses")) return json([COURSE]);
      if (url.includes("/rpc/group_roster")) return json(ROSTER_ROWS);
      return json([]);
    };
    window.localStorage.clear();
    const e = document.createElement("div"); document.body.appendChild(e);
    const r = createRoot(e);
    const stepBar = () => [...e.querySelectorAll("button")].map((b) => (b.textContent || "").replace(/^[0-9✓]+/, "").trim()).filter((x) => ["Course", "Game", "Players", "Teams", "Matchups", "Groups", "Review"].includes(x));
    const cont = async () => click(e, "Continue");
    try {
      await act(async () => { r.render(<CreateGame user={ME} displayName="Amit Sud" activeGroupId="00000000-0000-0000-0000-00000000c1b0" seed={seed as never} onCancel={() => {}} onCreated={() => {}} />); });
      await flush(6);
      await click(e, "Oak Hollow"); await cont();
      ok(JSON.stringify(stepBar()) === JSON.stringify(c.createSteps), `${c.label}: Create's steps ${c.createSteps.join(" › ")} (got ${stepBar().join(" › ")})`);
      await cont();   // Players: the field is ticked by the seed
      const hint = e.querySelector("[data-player-count-hint]")?.textContent || "";
      if (c.format === "colosseum") ok(hint.startsWith("✓") && !/same number|untick/.test(hint) && hint.includes(`${c.nA * c.nB} matches`), `${c.label}: the Players step accepts the field as it is (got "${hint}")`);
      {   // 212.216: the two teams one under the other, each under its name with how many are ticked
        const heads = [...e.querySelectorAll("[data-team-head]")], at = (id: string) => [...e.querySelectorAll("label")].find((l) => l.querySelector('input[type="checkbox"]') && (l.textContent || "").includes(names[id]));
        const under = (id: string) => { const l = at(id); return l ? heads.filter((x) => x.compareDocumentPosition(l) & 4).pop()?.getAttribute("data-team-head") : "missing"; };
        const wrong = [...A, ...B].filter((id) => under(id) !== (A.includes(id) ? "Red" : "Blue"));
        ok(!wrong.length && heads.length === 2 && heads[0].textContent === `Red · ${c.nA}` && !e.querySelector("[data-team-tag]"), `${c.label}: Players step — every name under its own team (wrong: ${wrong.map((id) => `${names[id]} ${under(id)}`).join(", ") || "none"}; ${heads.map((x) => x.textContent).join(" | ")})`);
      }
      const alongOnScreen = [...e.querySelectorAll("[data-plays-along]")].filter((b) => (b.textContent || "").includes("✓")).length;
      await cont();   // Teams
      if (c.noPanel) for (const i of c.along ?? []) { await act(async () => { (e.querySelector(`[data-plays-along="${names[uid(i)]}"]`) as HTMLButtonElement).click(); }); await flush(); }
      // 212.195 (owner, Dec 27): wherever players are put into groups or teams, the team follows the name — every format
      {
        const teamName = (id: string) => (A.includes(id) ? "Red" : "Blue"); const inGame = [...A, ...B].filter((id) => !(c.along ?? []).map(uid).includes(id));
        if (c.format === "scramble" || c.format === "lowdown") {
          const teamsBefore = e.querySelectorAll("[data-scramble-team]").length;
          await click(e, "Balanced by handicap"); await click(e, "Rebalance");   // 212.211: a Cup session opens on the captains' teams, and Rebalance asks first
          ok(teamsBefore === 2 * c.matches && e.querySelectorAll("[data-scramble-team]").length === teamsBefore, `${c.label}: Rebalance keeps all ${2 * c.matches} teams (before ${teamsBefore}, after ${e.querySelectorAll("[data-scramble-team]").length})`);
          await click(e, "Pick my own");
          const box = e.querySelector("[data-scramble-players]")!, heads = [...box.querySelectorAll("[data-team-head]")];
          const under = (id: string) => { const out = box.querySelector(`[data-scramble-noshow="${names[id]}"] [data-team-tag]`)?.textContent; if (out) return out; const l = box.querySelector(`[data-scramble-player="${names[id]}"]`); return l ? (heads.filter((x) => x.compareDocumentPosition(l) & 4).pop()?.textContent || "").toUpperCase() : ""; };
          const bad = [...A, ...B].filter((id) => under(id) !== teamName(id).toUpperCase());
          ok(!bad.length, `${c.label}: Teams step — every name is under its Cup team (missing: ${bad.map((id) => names[id]).join(", ") || "none"})`);
        }
        if (c.format === "match") {   // 212.216: the team once over the rows, the first team always on the left; the group cards list each team under its name
          const rowsNow = [...e.querySelectorAll("select")].filter((x) => [...x.options].some((o) => o.textContent === "No group")).map((x) => (x.parentElement!.textContent || ""));
          const wrong = rowsNow.filter((t) => t.includes(" v ") && !(A.some((id) => t.startsWith(names[id])) && B.some((id) => t.split(" v ")[1].startsWith(names[id]))));
          ok(e.querySelector("[data-match-sides]")?.textContent === "RedvBlue" && rowsNow.filter((t) => t.includes(" v ")).length === c.matches && !wrong.length && !rowsNow.some((t) => t.includes(" v ") && /RED|BLUE/.test(t)), `${c.label}: Groups — Red on the left of every match, said once (${rowsNow.join(" | ")})`);
        }
        if (["colosseum", "lowdown"].includes(c.format)) {
          const card = [...e.querySelectorAll("div")].filter((d) => (d.textContent || "").startsWith("GROUPS · WHO TEES OFF TOGETHER")).pop()?.parentElement as HTMLElement | undefined;
          const text = (card?.textContent || ""); const bad = [...A, ...B].filter((id) => !text.includes(names[id] + teamName(id).toUpperCase()));
          ok(!!card && !bad.length, `${c.label}: Groups — every name is followed by its team (missing: ${bad.map((id) => names[id]).join(", ") || "none"})`);
        } else if (!["scramble", "match"].includes(c.format)) {
          const opts = [...e.querySelectorAll<HTMLSelectElement>('select[aria-label^="Group "]')].flatMap((x) => options(x).map((o) => o.label));
          const bad = inGame.filter((id) => !opts.some((o) => o.startsWith(`${names[id]} · PH`)));   // 212.216: each picker is under its team's name
          ok(!bad.length, `${c.label}: Groups — everybody can be picked, under their team's name (missing: ${bad.map((id) => names[id]).join(", ") || "none"})`);
          for (const i of c.along ?? []) ok((e.querySelector("[data-plays-along-riders] [data-team-tag]")?.textContent || "") === teamName(uid(i)).toUpperCase(), `${c.label}: the rider carries their team`);
        }
      }
      if (c.format === "colosseum") {   // 212.196: the button left players without a group (it built 2 v 2 matches), which turned Create off
        for (let k = 0; k < 6; k++) {   // it shuffles: several goes
          await click(e, "Randomize groups"); const sel = [...e.querySelectorAll<HTMLSelectElement>("select")].filter((x) => [...x.options].some((o) => o.textContent === "No group"));
          const size = new Map<string, number>(); sel.forEach((x, i) => { const n = [...e.querySelectorAll("[data-plays-along-tag]")].some((t) => sel[i].parentElement?.contains(t)) ? 0 : 1; size.set(x.value, (size.get(x.value) ?? 0) + n); });
          if (sel.length !== c.nA + c.nB || sel.some((x) => !x.value) || [...size.values()].some((v) => v === 1)) { ok(false, `${c.label}: Randomize groups places everyone, nobody alone (go ${k + 1}: ${sel.map((x) => x.value || "none").join(",")})`); break; }
          if (k === 5) ok(true, `${c.label}: Randomize groups places everyone, nobody alone`);
        }
      }
      const alongTeams = [...e.querySelectorAll("[data-plays-along]")].filter((b) => (b.textContent || "").includes("✓")).length;
      ok((c.along ?? []).length === 0 || alongTeams === (c.along ?? []).length, `${c.label}: who plays along arrives ticked "Along" on the Teams step (${alongTeams} ticked, ${alongOnScreen} on Players)`);
      // alternate shot: each group's "tees off first" is chosen here (a select per side, rendered once the groups exist)
      for (const sel of [...e.querySelectorAll<HTMLSelectElement>("select")]) { if ((sel.parentElement?.textContent || "").includes("tees off first") && !sel.value) { const o = options(sel)[0]; if (o) await choose(sel, o.value); } }
      await cont();   // Review
      const rv = e.querySelector("[data-one-step-review]")?.textContent || "";
      ok(rv.includes(c.review), `${c.label}: Review reads "${c.review}" (got "${rv.slice(0, 200)}")`);
      if (c.blocked) {
        const go = [...e.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === "Create game") as HTMLButtonElement;
        ok(go.disabled && rv.includes("Reopen the schedule"), `${c.label}: Create is off and Review says how to go on`);
        r.unmount(); continue;
      }
      await click(e, "Create game");
      ok(c.setsTo == null ? adjusts.length === 0 : adjusts.length === 1 && adjusts[0].p_count === c.setsTo, `${c.label}: ${c.setsTo == null ? "the session's count is left alone" : `the session is set to ${c.setsTo}`} (got ${JSON.stringify(adjusts)})`);
      const b = bodies[0] as { p_players?: { id: string; user_id: string; plays_along?: boolean }[]; p_game?: { pairings?: { a: string; b: string }[]; teams?: { key: string; name: string }[]; game_type?: string; course_par?: number; holes_meta?: unknown }; p_teams?: unknown[]; p_foursomes?: unknown[] } | undefined;
      ok(!!b, `${c.label}: Create made its one save`);
      if (!b) throw new Error("no save");
      saved[c.label] = b as unknown as SaveBody;
      const ps = b.p_players ?? [];
      const grouped = new Set(((b as { p_groups?: { player: string; group: number }[] }).p_groups ?? []).map((g) => g.player));
      ok(ps.length === A.length + B.length && (c.format === "colosseum" ? true : ps.every((p) => grouped.has(p.id))), `${c.label}: every one of the ${A.length + B.length} players is saved WITH a group/card (${ps.filter((p) => !grouped.has(p.id)).length} without)`);
      ok(ps.filter((p) => p.plays_along).map((p) => p.user_id).sort().join() === (c.along ?? []).map(uid).sort().join(), `${c.label}: plays-along saved for exactly ${(c.along ?? []).map((i) => names[uid(i)]).join(", ") || "nobody"}`);
      if (c.format === "colosseum") ok(((b.p_teams ?? []) as { team: string }[]).filter((x) => x.team === "A").length === c.nA && ((b.p_teams ?? []) as { team: string }[]).filter((x) => x.team === "B").length === c.nB, `${c.label}: saved with ${c.nA} on Red and ${c.nB} on Blue`);
      const made = c.format === "colosseum" ? c.matches : c.format === "match" ? (b.p_game?.pairings ?? []).length : (b.p_foursomes ?? []).length;
      ok(made === c.matches, `${c.label}: ${c.matches} matches saved (got ${made})`);
      // ── stage 3: the GAME ROOM, booted offline from the save (the snapshot the app keeps), as Amit on his primary device.
      // Amit enters his own 18 holes THROUGH THE SCREEN (tap a hole, tap the strokes, Save & next); the other cards are
      // pre-filled in the snapshot — offline, the Group Card can't take over another player's scoring (it says so).
      if (c.format === "match" || c.format === "fourball") {
        const GAME_ID = "11111111-1111-1111-1111-111111111111";
        const p_teams = ((b as { p_teams?: { player: string; team: string }[] }).p_teams ?? []);
        const p_groups = ((b as { p_groups?: { player: string; group: number }[] }).p_groups ?? []);
        const snapPlayers = ps.map((p) => ({ ...p, game_id: GAME_ID, team: p_teams.find((t) => t.player === p.id)?.team ?? (A.includes(p.user_id) ? "A" : "B"), tee_group: p_groups.find((g) => g.player === p.id)?.group ?? null,
          scores: p.user_id === uid(1) ? Array(18).fill(null) : Array.from({ length: 18 }, () => (A.includes(p.user_id) ? 4 : 5)) }));
        const snapGame = { ...(b.p_game as object), foursomes: b.p_foursomes ?? null, status: "active", created_by: uid(1), created_at: "2027-01-15T12:00:00Z" };   // create_game_complete writes p_foursomes onto the game
        window.localStorage.clear(); window.sessionStorage.clear();
        saveGameSnapshot(GAME_ID, { game: snapGame as never, players: snapPlayers as never, altShotScores: [] });
        window.localStorage.setItem("bnn_primary_scoring_owner_v1", JSON.stringify({ user: uid(1), token: "tok-1" }));
        window.sessionStorage.setItem(`bnn_primary_tab_${uid(1)}`, "tok-1");
        Object.defineProperty(window.navigator, "onLine", { value: false, configurable: true });
        await checkScoringDevice({ rpc: async () => ({ data: null, error: null }) }, uid(1));
        const room = renderScreen(<Tournaments session={{ user: { id: uid(1), user_metadata: { full_name: "Amit Sud" } } }} activeGroupId="00000000-0000-0000-0000-00000000c1b0" openGameId={GAME_ID} />);
        await flush(4);
        try {
          const text = () => room.el.textContent || "";
          ok(room.el.querySelectorAll("[id^=sehole-]").length === 18, `${c.label}: the game room opens on Amit's card with 18 holes`);
          ok(!text().includes("not yet in a matchup"), `${c.label}: the room does not nag about a player who plays along by design`);
          if (c.format === "fourball") ok(!text().includes("No foursomes set yet"), `${c.label}: the saved foursomes are on the screen`);
          const alongNames = (c.along ?? []).map((i) => names[uid(i)]);
          for (let h = 0; h < 18; h++) {
            if (!document.querySelector("[data-hole-editor]")) { await act(async () => { (room.el.querySelector(`#sehole-${h}`) as HTMLElement).click(); }); await flush(2); }
            let ed = document.querySelector("[data-hole-editor]") as HTMLElement | null;
            if (!ed) {   // the hole-skip question ("Hole 3? Hole 2 hasn't been scored yet") — answer it like a person: score this hole
              const go = [...room.el.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === `Score hole ${h + 1}`) as HTMLButtonElement | undefined;
              if (go) { await act(async () => { go.click(); }); await flush(2); ed = document.querySelector("[data-hole-editor]") as HTMLElement | null; }
            }
            if (!ed) throw new Error(`hole ${h + 1}: no editor opened (buttons: ${[...room.el.querySelectorAll("button")].map((x) => (x.textContent || "").trim()).filter(Boolean).slice(0, 40).join(" | ")}; body modals: ${(document.body.textContent || "").slice(-300)})`);
            const v = [...ed.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === "3") as HTMLButtonElement | undefined;
            if (!v) throw new Error(`hole ${h + 1}: no "3" in the editor (${[...ed.querySelectorAll("button")].map((x) => x.textContent).join("|")})`);
            await act(async () => { v.click(); }); await flush(2);
            const nx = [...(document.querySelector("[data-hole-editor]")?.querySelectorAll("button") ?? [])].find((x) => /Save & next/.test(x.textContent || "")) as HTMLButtonElement | undefined;
            if (nx) { await act(async () => { nx.click(); }); await flush(2); }
          }
          ok(text().includes("18 holes saved on this phone") || /thru 18/.test(text()), `${c.label}: 18 holes entered through the screen (${(text().match(/\d+ holes? saved on this phone/) || ["no save line"])[0]})`);
          await click(room.el, "Results");
          const t = text();
          const finals = (t.match(/Final/g) || []).length;
          ok(t.includes("All matches in") && finals === c.matches, `${c.label}: Results — all ${c.matches} matches in and Final (got ${finals} Final, "${(t.match(/Red\s*\d+\s*[–-]\s*Blue\s*\d+/) || ["?"])[0]}")`);
          if (alongNames.length) ok(!(t.match(/MATCHES[\s\S]*?ENTER YOUR SCORES/) || [""])[0].includes(alongNames[0]), `${c.label}: ${alongNames[0]} is in no match on Results`);
          results.push(`${c.label}: game room — Amit's 18 holes entered on screen; Results read ${(t.match(/Red\s*\d+\s*[–-]\s*Blue\s*\d+/) || ["?"])[0]}`);
        } catch (err) { ok(false, `${c.label}: game room — ${(err as Error).message}`); }
        room.unmount();
        Object.defineProperty(window.navigator, "onLine", { value: true, configurable: true });
      }
      results.push(`${c.label}: panel ${panelRows} rows → plan complete → Create ${c.review} → saved ${made} matches, ${ps.length} players on cards`);
    } catch (err) { ok(false, `${c.label}: Create — ${(err as Error).message}`); }
    r.unmount();
    // the panel's calls, for the SQL replay
    fs.mkdirSync(".testout-screens/fixtures", { recursive: true });
    fs.writeFileSync(`.testout-screens/fixtures/cup-calls-${c.format}-${c.nA}v${c.nB}${c.second ? "-double" : ""}${c.along ? "-along" : ""}.json`, JSON.stringify(server.calls, null, 1));
  }

  // ── stage 4: AFTER THE GAME ENDS — the tee time (closed) and the Cup page (FINAL), rendered from the ended game ──
  {
    const b = saved["singles 3 v 2, Blue's odd player doubles up"];
    const A = [uid(1), uid(2), uid(3)], B = [uid(4), uid(5)];
    const GAME_ID = "11111111-1111-1111-1111-111111111111", CLUB = "00000000-0000-0000-0000-00000000c1b0";
    const game = { ...b.p_game, id: GAME_ID, status: "ended", created_by: uid(1), created_at: "2027-01-15T12:00:00Z", foursomes: b.p_foursomes ?? null };
    const players = b.p_players.map((p) => ({ ...p, game_id: GAME_ID, team: (b.p_teams ?? []).find((t) => t.player === p.id)?.team ?? (A.includes(p.user_id) ? "A" : "B"), tee_group: (b.p_groups ?? []).find((g) => g.player === p.id)?.group ?? null,
      scores: Array.from({ length: 18 }, () => (A.includes(p.user_id) ? 4 : 5)) }));
    const teeTime = { id: "tt-1", group_id: CLUB, created_by: uid(1), seq: 7, title: "Day 1", kind: "cup", course: "Oak Hollow", play_date: "2027-01-15", tee_off_times: ["8:00"], signup_opens_at: null, signup_deadline: null, max_spots: 12, notes: null, status: "open", captain_user_id: null, game_id: GAME_ID, competition_id: "cup-1", invite_only: false };
    const rsvps = [...A, ...B].map((id, i) => ({ id: `r${i}`, tee_time_id: "tt-1", user_id: id, choice: "in", guest_names: [], signup_order: i + 1 }));
    const session = { id: "sess-1", competition_id: "cup-1", name: "Day 1", format: "match", session_order: 1, play_date: "2027-01-15", points_per_match: 1, planned_match_count: 3, game_id: GAME_ID, tee_time_id: "tt-1", scramble_team_size: null };
    const competition = { id: "cup-1", group_id: CLUB, name: "Trip Cup", team_a_name: "Red", team_b_name: "Blue", status: "active", created_by: uid(1), start_date: "2027-01-15", schedule_status: "locked", schedule_revision: 1, tie_rule: "shared" };
    const roster = [...A, ...B].map((id) => ({ competition_id: "cup-1", user_id: id, team_key: A.includes(id) ? "A" : "B", display_name: NAMES[Number(id.slice(-2)) - 1], is_captain: id === uid(1) || id === uid(4) }));
    const table = (url: string) => (url.match(/\/rest\/v1\/([a-z_]+)/) || [])[1] || (url.match(/\/rpc\/([a-z_]+)/) || [])[1] || "";
    const rows: Record<string, unknown[]> = { tee_times: [teeTime], games: [game], tee_time_rsvps: rsvps, competition_sessions: [session], tee_time_invites: [], groups: [{ id: CLUB, tee_kinds: null }], competitions: [competition], competition_players: roster,
      favorite_courses: [COURSE], group_activity: [], group_roster: ROSTER_ROWS, game_players: players, game_alt_shot_scores: [], rounds: [], competition_session_pairings: [{ session_id: "sess-1", matches: [{ n: 1, a: [uid(1)], b: [uid(4)] }, { n: 2, a: [uid(2)], b: [uid(5)] }, { n: 3, a: [uid(3)], b: [uid(4)] }], play_along: [], absent: [], a_confirmed_at: "2027-01-10T00:00:00Z", b_confirmed_at: "2027-01-10T00:00:00Z" }], competition_schedule_events: [] };
    const writes: string[] = [];
    (globalThis as { fetch: unknown }).fetch = async (input: string | URL, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
      const url = String(input); const t = table(url); const method = (init?.method || "GET").toUpperCase();
      if (method !== "GET" && !url.includes("/rpc/group_roster")) writes.push(`${method} ${t}`);
      const accept = String((init?.headers as Record<string, string> | undefined)?.Accept || (init?.headers as Record<string, string> | undefined)?.accept || "");
      const data = rows[t] ?? [];
      const body = accept.includes("object") ? (data[0] ?? null) : data;
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` } });
    };
    Object.defineProperty(window.navigator, "onLine", { value: true, configurable: true });
    window.localStorage.clear();
    // the tee time, opened on Day 1 as Amit (organizer and a player)
    const tt = renderScreen(<TeeTimes user={{ id: uid(1) }} activeGroupId={CLUB} activeGroupName="Trip Club" canManage initialTeeId="tt-1" onConsumedDeepLink={() => {}} onSpawnGame={() => {}} onOpenGame={() => {}} onOpenCup={() => {}} />);
    await flush(8);
    try {
      const t = tt.el.textContent || "";
      ok(!!tt.el.querySelector("[data-tee-game-complete]") && t.includes("GAME COMPLETE"), `tee time after the game ended: GAME COMPLETE is shown (screen: "${t.slice(0, 160)}")`);
      ok(t.includes("The game is complete, so the sign-ups are closed") && ![...tt.el.querySelectorAll("button")].some((x) => ["RSVP", "Change"].includes((x.textContent || "").trim())), "tee time after the game ended: no RSVP / Change button — the sign-ups are closed");
      ok(![...tt.el.querySelectorAll("button")].some((x) => /Invite|Open to the club|Move up/.test(x.textContent || "") && !(x as HTMLButtonElement).disabled), "tee time after the game ended: the organizer's invite / open / move-up buttons are gone or disabled");
      ok(writes.length === 0, `tee time after the game ended: opening it wrote nothing (${writes.join(", ") || "none"})`);
    } catch (e) { ok(false, `tee time after the game ended — ${(e as Error).message}`); }
    tt.unmount();
    // the Cup page, on the Cup
    const cup = renderScreen(<Competitions user={{ id: uid(1) }} activeGroupId={CLUB} canManage isSystemAdmin={false} selectedId="cup-1" onSelected={() => {}} onOpenGame={() => {}} onCreateGame={() => {}} />);
    await flush(8);
    try {
      const t = cup.el.textContent || "";
      ok(t.includes("FINAL") && !t.includes("final" + "3"), `Cup page after the game ended: the session reads FINAL (screen: "${(t.match(/Day 1.{0,120}/) || [t.slice(0, 160)])[0]}")`);
      ok(![...cup.el.querySelectorAll("button")].some((x) => (x.textContent || "").trim() === "Edit schedule"), "Cup page after the game ended: Edit schedule is hidden for the final session");
      ok(!t.includes("needs attention"), "Cup page after the game ended: no 'setup needs attention' on a final session");
      ok(/Red\s*\d+/.test(t) && /Blue\s*\d+/.test(t), "Cup page after the game ended: the session's points are on the page");
      results.push(`after the game ended: tee time GAME COMPLETE + sign-ups closed; Cup session FINAL, schedule locked`);
    } catch (e) { ok(false, `Cup page after the game ended — ${(e as Error).message}`); }
    cup.unmount();
  }
  for (const line of results) console.log("  · " + line);
  report("uneven Cup workflow — through the screens (212.193–195)");
})();
