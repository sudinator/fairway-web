/** 212.217 (owner, Dec 31) — a Ryder Cup tee time is for the players only, and a club one becomes one after asking; "Didn't play"; a reset in the score
 * history; a card somebody else has taken over. */
import { db, reset } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { TeeTimes } from "@/components/tee-times"; import { Competitions } from "@/components/competitions";
import { ScoreHistory } from "@/components/game/scoring-views"; import { GameRow } from "@/components/game/game-list"; import { ConfirmHost } from "@/components/confirm";
import { cupTeeTimeQuestion, sessionTeeTimes } from "@/lib/cup-tee-time"; import { gameRowSummary } from "@/lib/game-list-summary"; import { handOverBackup } from "@/lib/draft";
import type { Game, Player } from "@/lib/game-types";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; console.warn = () => {}; console.error = () => {};
const settle = async (n = 10) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), nop = () => {};
const button = (el: ParentNode, re: RegExp) => [...el.querySelectorAll("button")].filter((b) => re.test((b.textContent || "").trim())).pop() as HTMLButtonElement | undefined;
const tap = async (el: ParentNode, re: RegExp) => { const b = button(el, re); if (!b) throw new Error(`no button ${re}`); await act(async () => { b.click(); }); await settle(); };
const course = (id: string, name: string, o: object = {}) => ({ id, name, location: "NJ", deleted: false, group_id: "somebody-else", data: { club: null, tees: [{ name: "Blue", rating: 72, slope: 130, par: 72 }], holes: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })) }, ...o });
const seed = () => {
  reset(); localStorage.clear(); const t = db.tables, P = [["u1", "Amit Sud", 8.4], ["u2", "Vik Rao", 12.1], ["u3", "Raj Mehta", 15], ["u4", "Ken Cole", 20]] as const;
  t.profiles = P.map(([id, display_name, handicap_index]) => ({ id, display_name, handicap_index, account_status: "active", active_group_id: "g", is_admin: false }));
  t.groups = [{ id: "g", name: "LEMG", status: "active", is_test: false, tee_kinds: [{ k: "mm", label: "Major Monday", color: "gold", is_default: true }] }, { id: "far", name: "Far", status: "active", is_test: false }];
  t.group_members = P.map(([id], i) => ({ id: `m${i}`, group_id: "g", user_id: id, role: i ? "member" : "admin", status: "active", groups: t.groups[0], created_at: "2026-01-01" }));
  t.favorite_courses = [course("c1", "Oak Hollow"), course("c2", "Francis Byrne"), course("c3", "Black", { data: { ...course("", "").data, club: "Bethpage" } }), course("c4", "black", { data: { ...course("", "").data, club: "Montclair" } }), course("c5", "Not ours"), course("c6", "Gone", { deleted: true })];
  t.group_courses = ["c1", "c2", "c3", "c4", "c6"].map((c) => ({ id: `gc${c}`, group_id: "g", course_id: c })); t.group_course_overrides = [];
  t.tee_times = [{ id: "tt", group_id: "g", seq: 12, kind: "mm", title: "Saturday", course: "Old Course", play_date: day(3), tee_off_times: ["8:00 AM"], status: "upcoming", max_spots: 2, created_by: "u1", captain_user_id: null, game_id: null, competition_id: "c", invite_only: false }];
  t.tee_time_rsvps = ["u1", "u2", "u3"].map((u, i) => ({ id: `r${i}`, tee_time_id: "tt", user_id: u, choice: "in", guest_names: [], signup_order: i + 1 }));
  t.competitions = [{ id: "c", group_id: "g", name: "Trip Cup", status: "active", created_by: "u1", start_date: day(3), team_a_name: "Red", team_b_name: "Blue", schedule_status: "draft", tie_rule: "shared" }];
  t.competition_players = P.map(([id, n], i) => ({ id: `cp${i}`, competition_id: "c", user_id: id, display_name: n, team_key: i % 2 ? "B" : "A", is_captain: false }));
  t.competition_sessions = [{ id: "s", competition_id: "c", name: "Day 1", session_order: 1, format: "match", play_date: day(3), tee_time_id: "tt", game_id: null, points_per_match: 1, planned_match_count: 2 }];
  const HM = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
  t.games = [{ id: "gm", name: "Friday game", code: "123456", group_id: "g", status: "active", game_type: "stableford", created_by: "u2", played_at: day(0), course: "Oak Hollow", course_par: 72, holes_meta: HM, allowance_pct: 100, scoring_version: 0, players_notified_at: "2026-12-01", created_at: "2026-12-01", flight_mode: "off", teams: [], pairings: [], foursomes: null, organizer_scoring_groups: [], organizer_scoring_holders: {} }];
  t.game_players = P.slice(1).map(([id, n], i) => ({ id: `p${i}`, game_id: "gm", user_id: id, display_name: n, scores: [], putts: [], fairways: [], tee_group: 1, no_show: false, handicap_index: 8 }));
  const roster = () => P.map(([id, display_name, handicap_index]) => ({ id, display_name, handicap_index, avatar_url: null }));
  Object.assign(db.rpcs, { group_roster: roster, claim_scoring_device: () => ({ active: true }) });
  (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
};

(async () => {
  // ── the question, in words ──
  const N: Record<string, string> = { u1: "Amit Sud", u2: "Vik Rao", u3: "Raj Mehta", u4: "Ken Cole", u5: "Bo Li" }, nameOf = (id: string) => N[id];
  const r = (user_id: string, choice = "in", guest_names: string[] = []) => ({ user_id, choice, guest_names, signup_order: Number(user_id[1]) });
  const q = (rs: ReturnType<typeof r>[], ids = ["u1", "u2", "u3"], me = "u1") => cupTeeTimeQuestion(rs, new Set(ids), nameOf, me).message;
  const base = "Only the Cup's players will see it and can sign up.";
  const same = (got: string | undefined, want: string) => ok(got === want, `${want} — got: ${got}`);
  same(q([r("u2", "in", ["Sam Lee"]), r("u4")]), `${base} Ken Cole, and Vik's guest Sam Lee, will be taken off. Vik and Ken will be told.`);
  same(q([r("u1"), r("u4", "out")]), base);
  same(q([r("u2", "in", ["Sam", ""])]), `${base} Vik's guests Sam and a guest will be taken off. Vik will be told.`);
  same(q([r("u4"), r("u5", "maybe")]), `${base} Ken Cole and Bo Li will be taken off. Ken and Bo will be told.`);
  same(q([r("u1")], ["u2"]), `${base} You will be taken off.`);
  const body = () => document.body.textContent || "";
  // ── a Cup tee time: no guest boxes ──
  const openTee = async () => { const s = renderScreen(<><TeeTimes user={{ id: "u1" }} activeGroupId="g" activeGroupName="LEMG" canManage initialTeeId="tt" onConsumedDeepLink={nop} /><ConfirmHost /></>); await settle(16); return s; };
  seed(); let s = await openTee(); let sent: any = null; db.rpcs.upsert_tee_time_rsvp = (a: any) => { sent = a; return null; };
  await tap(document, /^(RSVP|Change)$/);
  ok(body().includes("Ryder Cup tee time: players only.") && !/Guests012/i.test(body()), "one line where the guests were"); await tap(document, /^Confirm$/); ok(JSON.stringify(sent?.p_guest_names) === "[]", "none is sent"); s.unmount();
  seed(); db.tables.tee_times[0].competition_id = null; db.tables.competition_sessions = []; db.tables.competition_players = db.tables.competition_players.filter((p: any) => p.user_id !== "u3"); db.tables.tee_time_rsvps[1].guest_names = ["Sam Lee"];
  s = await openTee(); await tap(document, /^(RSVP|Change)$/);
  ok(!body().includes("players only") && /Guests012/i.test(body()), "a club tee time still has them"); await tap(document, /^Cancel$/);
  // ── edited into a Cup tee time ──
  await tap(document, /^(✎ )?Edit( tee time)?$/); await tap(document, /A Cup$/); await tap(document, /^Save/);
  ok(body().includes("Make this a Ryder Cup tee time?") && body().includes("Raj Mehta, and Vik's guest Sam Lee, will be taken off. Vik and Raj will be told."), `asked first (${body().slice(-500)})`);
  await tap(document, /^Cancel$/); ok(db.tables.tee_times[0].competition_id === null, "No leaves it as it was");
  await tap(document, /^Save/); await tap(document, /^Make it a Ryder Cup tee time$/); ok(db.tables.tee_times[0].competition_id === "c", "Yes makes it the Cup's"); s.unmount();
  // ── a session is made from this Cup's own tee times only (212.221) ──
  const tt0 = (o: object) => ({ ...db.tables.tee_times[0], game_id: null, ...o }), far = "2099-06-01";
  seed(); db.tables.competition_sessions = [];
  db.tables.tee_times = [tt0({ id: "tt", seq: 2704, competition_id: "c", play_date: far }), tt0({ id: "club", seq: 2703, competition_id: null, play_date: far }), tt0({ id: "inv", seq: 2702, competition_id: null, invite_only: true, game_id: "gm", play_date: far }),
    tt0({ id: "done", seq: 2701, competition_id: "c", game_id: "gm", play_date: far }), tt0({ id: "old", seq: 2699, competition_id: "c", play_date: "2020-06-01" }), tt0({ id: "other", seq: 2698, competition_id: "c2", play_date: far })];
  const c = renderScreen(<><Competitions activeGroupId="g" user={{ id: "u1" } as any} canManage isSystemAdmin={false} selectedId="c" onSelected={nop} onOpenGame={nop} onCreateGame={nop} /><ConfirmHost /></>); await settle(14);
  await tap(c.el, /Add session|Add a session|\+ Session/i); const sel = c.el.querySelector("[data-session-tee-time]") as HTMLElement;
  await settle(); same([...sel.querySelectorAll("[data-pick]")].map((o) => o.getAttribute("data-pick")).join(","), "tt,"); ok(/^✓?Mon Jun 1 · /.test(sel.querySelector("[data-pick=tt]")!.textContent!) && / playing/.test(sel.textContent!) && /#2704/.test(sel.textContent!) && /Not from a tee timeThe whole roster plays/.test(sel.textContent!), `the day, the course, how many and the number: ${sel.textContent}`);
  const choose = async (el: HTMLSelectElement, v: string) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, v); el.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); };
  await act(async () => { (sel.querySelector("[data-pick=tt]") as HTMLElement).click(); }); await settle(); ok(sel.querySelector("[aria-checked=true]")?.getAttribute("data-pick") === "tt", "picked"); await choose([...c.el.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.value === "fourball"))!, "match");
  await tap(c.el, /^Add to Ryder Cup schedule$/); ok(!body().includes("Make this a Ryder Cup tee time?") && db.tables.competition_sessions.length === 1 && db.tables.competition_sessions[0].tee_time_id === "tt", "it is the Cup's already: nothing to ask"); c.unmount();
  const T = (id: string, competition_id: string | null, play_date = "2027-01-27", game_id: string | null = null) => ({ id, competition_id, play_date, game_id }), pick = (o: object) => sessionTeeTimes([T("a", "c"), T("b", null), T("d", "c", "2027-01-26"), T("e", "c", "2027-02-20", "g1"), T("f", "c")], { cupId: "c", taken: new Set(["f"]), today: "2027-01-27", ...o }).map((t) => t.id).join("");
  same(pick({}), "a");   // e: its game is finished (or being played), though its date is weeks away (owner, Jan 1)
  same(pick({ keep: "b" }), "ab"); same(pick({ keep: "e" }), "ae");   // editing a session keeps its own, whatever it is
  // ── the Games list, and a reset in the history ──
  const row = (o: object, me: string) => { seed(); const g = { ...db.tables.games[0], ...o } as Game; const x = renderScreen(<GameRow g={g} summary={gameRowSummary(g, db.tables.game_players as Player[], me, null, null)} onOpen={nop} />); const el = x.el.querySelector("[data-not-playing]") as HTMLElement | null, out = el ? [el.textContent, !!el.closest("[data-game-result]"), el.style.fontSize].join("|") : "-"; x.unmount(); return out; };
  same(row({ status: "ended" }, "u1"), "Didn't play|true|14px"); same(row({}, "u1"), "You're not playing|false|12px"); same(row({ status: "ended" }, "u2"), "-"); same(row({ status: "ended", game_type: "scramble" }, "u1"), "Didn't play|true|14px");
  db.rpcs.admin_score_audit = () => [{ id: 2, hole_index: null, field: "reset", old_value: null, new_value: null, player_name: null, changed_by_name: "Amit Sud", changed_at: "2026-12-31T15:00:00Z" }, { id: 1, hole_index: 0, field: "score", old_value: 4, new_value: 5, player_name: "Vik", changed_by_name: "Raj", changed_at: "2026-12-31T14:00:00Z" }];
  const h = renderScreen(<ScoreHistory gameId="gm" />); await tap(h.el, /Score history/); const line = h.el.querySelector("[data-score-reset]")?.textContent || ""; ok(line.startsWith("Scores resetAmit Sud · ") && !/NaN|H1 reset|null/.test(h.el.textContent || "") && (h.el.textContent || "").includes("4 → 5"), `one line, who and when (${h.el.textContent})`); h.unmount();
  // ── somebody else keeps the card now ──
  const col = (scores: (number | null)[], putts: (number | null)[] = []) => ({ scores, putts, fairways: [], penalties: [], sand: [] });
  const other = handOverBackup(col([4, 5, 6], [2, 2]), col([4, 7]), col([4]), false)!; ok(other.holes === 3 && JSON.stringify(other.backup.scores) === "[4,7]" && other.backup.putts.length === 0, `another player's card: the server's (${JSON.stringify(other)})`);
  const own = handOverBackup(col([4, 5], [2, 3]), col([4, 6]), col([4]), true)!; ok(own.holes === 1 && JSON.stringify(own.backup) === JSON.stringify(col([4, 6], [2, 3])), "my own card: the score is theirs, my putts still go");
  ok(handOverBackup(col([4], [2]), col([4]), col([4]), true) === null && handOverBackup(col([4, null]), col([4]), col([4]), false) === null, "nothing was waiting");
  report("the 212.217 screens"); process.exit(process.exitCode ?? 0);
})().catch((e) => { console.log("FAIL", e, (document.body.textContent || "").slice(-600), [...document.querySelectorAll("button")].map((b) => b.textContent).join(",").slice(0, 700)); process.exit(1); });
