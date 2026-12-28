/** 212.198 (owner, Dec 27): "why is it that unfinished rounds wont score the match at the point the game has ended?" — nine holes or
 * more count as they stand, fewer are a wash and leave the Cup total; the same in and out of a Ryder Cup, in every match
 * format, in the app, the recap, the records and the public pages. And group n plays the nth tee time. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { scoreCompetitionGame, competitionSchedule, competitionOutcome } from "./competition";
import { cupStandingAfter } from "./cup-standing";
import { liveCupContext } from "./live-competition";
import { gameMatches, earlyEndMatches } from "./game-matches";
import { matchOutcomes } from "./match-outcomes";
import { buildRecap } from "./game-recap";
import { colosseumStandings } from "./colosseum";
import { headToHead, h2hStateLabel } from "./head-to-head";
import { resultHoles, matchStatus } from "./golf";
import { EarlyEndMatches } from "@/components/game/early-end-matches";
import { GroupTimesProvider, GroupTime, MissingGroupTimes, groupTime } from "@/components/game/group-times";
import type { Game, Player } from "./game-types";

const HOLES = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const sides = [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }];
/** a card through `n` holes: 4s, with 5s on the first `over` holes */
const card = (n: number, over = 0, len = 18) => Array.from({ length: len }, (_, i) => (i < n ? (i < over ? 5 : 4) : null));
const P = (id: string, team: string | null, scores: (number | null)[], g = 1) => ({ id, user_id: id, display_name: id, team, course_handicap: 0, course_handicap_source: "manual", scores, putts: [], fairways: [], tee_group: g, no_show: false, plays_along: false }) as unknown as Player;
const G = (type: string, x: object = {}) => ({ id: "g", status: "ended", game_type: type, teams: sides, holes_meta: HOLES, course_par: 72, allowance_pct: 100, pairings: [], foursomes: null, created_by: "a", name: "G", course: "C", played_at: "2027-01-15", ...x }) as unknown as Game;
const F = [{ id: "f", name: "Match 1", a: ["a", "a2"], b: ["b", "b2"] }];
/** Red 2 up after two holes, then level golf; b's side trails */
const setup = (type: string, n: number, over = 2): [Game, Player[], { foursome_id: string; side: "a" | "b"; hole_index: number; strokes: number }[]] => {
  const A = card(n), B = card(n, over), pairs = ["fourball", "trifecta", "alt_shot", "scramble", "lowdown"].includes(type);
  const ps = pairs ? [P("a", "A", A), P("a2", "A", A), P("b", "B", B), P("b2", "B", B)] : [P("a", "A", A), P("b", "B", B)];
  const alt = (["a", "b"] as const).flatMap((s) => (s === "a" ? A : B).flatMap((v, i) => (v == null ? [] : [{ foursome_id: "f", side: s, hole_index: i, strokes: v }])));
  return [G(type, { pairings: type === "match" ? [{ a: "a", b: "b" }] : [], foursomes: pairs ? F : null, scramble_mode: "match", scramble_team_size: 2, scramble_handicap: "usga", lowdown_mode: "match", lowdown_count: 2, lowdown_team_size: 2 }), ps, alt];
};
const FORMATS = ["match", "fourball", "trifecta", "alt_shot", "scramble", "lowdown", "colosseum"];
const n3 = (t: string) => (t === "trifecta" ? 3 : 1);

for (const t of FORMATS) for (const holes of [8, 9, 14]) {
  const [g, ps, alt] = setup(t, holes), c = scoreCompetitionGame(g, ps, alt as never, 1), k = n3(t), L = `${t}, 2 up after ${holes}`;
  const live = scoreCompetitionGame({ ...g, status: "active" } as Game, ps, alt as never, 1);
  ok(live.decidedCount === 0 && !live.voidCount, `${L}: nothing is settled while the game is on`);
  if (holes < 9) ok(c.decidedA + c.decidedB + c.projectedA + c.projectedB === 0 && c.voidCount === k, `${L}: no result (${c.decidedA}–${c.decidedB}, void ${c.voidCount})`);
  else ok(c.decidedA === k && c.decidedB === 0 && c.voidCount === 0 && /2 UP/i.test(c.matches[0].result), `${L}: Red wins 2 up (${c.decidedA}–${c.decidedB}, "${c.matches[0].result}")`);
  ok(gameMatches(g, ps, alt as never).every((m) => (holes < 9 ? m.status.noResult && m.status.holesPlayed === holes : m.status.decided && m.status.lead === 2)), `${L}: the one list of matches agrees`);
  if (t !== "scramble") ok(matchOutcomes(g, ps, alt as never).length === (holes < 9 ? 0 : k), `${L}: records ${holes < 9 ? "nothing" : "the win"}`);
  const r = buildRecap(g, ps, alt as never);
  ok(r.endedEarly && (holes < 9 ? r.headline.startsWith("No result") : /Red beat Blue|Red 1/.test(r.headline)) && !/tied 0/.test(r.headline), `${L}: the recap says so ("${r.headline}")`);
  // the public Cup page
  const s = { id: "s", name: "Day 1", format: t, session_order: 1, play_date: null, points_per_match: 1, planned_match_count: k, game: g, players: ps.map((p) => ({ ...p, ch: 0 })), pairings: g.pairings, foursomes: (g.foursomes ?? []).map((f) => ({ ...f, swap: false })), alt_shot_scores: alt };
  const lc = liveCupContext([s as never]);
  ok(lc.total.decidedA === c.decidedA && lc.scores[0].voidCount === c.voidCount && lc.schedule.totalPoints === (holes < 9 ? 0 : k) && lc.plannedMatches === (holes < 9 ? 0 : k), `${L}: the public Cup page agrees (${lc.total.decidedA}, total ${lc.schedule.totalPoints})`);
}
for (const t of FORMATS) { const [g, ps, alt] = setup(t, 11, 0), c = scoreCompetitionGame(g, ps, alt as never, 1); ok(c.decidedA === n3(t) / 2 && c.decidedB === n3(t) / 2, `${t}, level after 11: halved`); }

// a match already won stays won, however early the game ended; a nine-hole game needs its nine
{ const [g, ps] = setup("match", 11, 10); const m = scoreCompetitionGame(g, ps).matches[0]; ok(m.result === "10 & 8", `won 10 & 8 on the 10th stays 10 & 8 (${m.result})`); }
{ const nine = HOLES.slice(0, 9), g = G("match", { holes_meta: nine, course_par: 36, pairings: [{ a: "a", b: "b" }] }); const go = (n: number, over: number) => scoreCompetitionGame(g, [P("a", "A", card(n, 0, 9)), P("b", "B", card(n, over, 9))]);
  ok(go(7, 1).voidCount === 1 && go(6, 5).matches[0].result === "5 & 4" && go(9, 1).decidedA === 1, "nine holes: 1 up after 7 is no result, 5 & 4 stands, all nine counts"); }

// ── groups that stopped at different holes ──
{ const at = (n: number, over: number, g: number, id: string, team: string) => P(id, team, card(n, over), g);
  const ps = [at(18, 0, 1, "a", "A"), at(18, 3, 1, "b", "B"), at(11, 0, 2, "a2", "A"), at(11, 1, 2, "b2", "B"), at(7, 0, 3, "a3", "A"), at(7, 0, 3, "b3", "B")];
  const by = Object.fromEntries(gameMatches(G("colosseum"), ps).map((m) => [`${m.a[0]}-${m.b[0]}`, m.status]));
  ok(by["a-b"].result === "3 & 2", `Colosseum: a finished match is untouched (${by["a-b"].result})`);
  ok(by["a-b2"].thru === 11 && by["a-b2"].lead === 1, `finished v stopped at 11: the 11 holes both played, 1 up — not the seven that followed (thru ${by["a-b2"].thru}, lead ${by["a-b2"].lead})`);
  const ba2 = by["b-a2"] ?? by["a2-b"]; ok(ba2.thru === 11 && Math.abs(ba2.lead) === 3, `and the other way round (thru ${ba2.thru}, ${ba2.lead})`);
  ok([...["a-b3", "a2-b3", "a3-b3"].map((k) => by[k])].every((s) => s.noResult && s.holesPlayed === 7), "anyone v the group that stopped at 7: no result");
  const c = scoreCompetitionGame(G("colosseum"), ps, [], 0.25); ok(c.matchCount === 9 && c.voidCount === 5 && c.decidedCount === 4, `nine matches, five a wash (${c.voidCount})`);
  const st = colosseumStandings(G("colosseum"), ps); ok(st.rows.find((r) => r.key === "a3")!.played === 0 && st.rows.find((r) => r.key === "a")!.played === 2, "the table counts the matches with a result only");
  const h = headToHead(resultHoles(G("colosseum"), [ps[0], ps[5]], ps), { name: "a", gross: ps[0].scores as never, strokes: Array(18).fill(0) }, { name: "b3", gross: ps[5].scores as never, strokes: Array(18).fill(0) });
  ok(h2hStateLabel(h) === "No result · 7 holes", `the head-to-head card says no result (${h2hStateLabel(h)})`);
  const s = matchStatus(resultHoles(G("match"), [ps[0], ps[3]], ps), ps[0].scores as never, ps[3].scores as never, 0, 0); ok(s.thru === 11 && s.lead === 1, "singles across groups: the same"); }
// within one group the older rule stands: a score left out on a hole the group played loses it
{ const a = P("a", "A", card(18)), b = P("b", "B", card(17)); const s = scoreCompetitionGame(G("match", { pairings: [{ a: "a", b: "b" }] }), [a, b]); ok(s.matches[0].thru === 18 && s.decidedA === 1, "a missing score on the last hole the group played still loses it (212.143)"); }
// a match nobody started, or whose opponent never turned up, is a wash too
{ const s = scoreCompetitionGame(G("match", { pairings: [{ a: "a", b: "b" }] }), [P("a", "A", card(18)), P("b", "B", card(0))]); ok(s.voidCount === 1 && s.decidedCount === 0, "an opponent with no scores: no result"); }

// ── the Cup total ──
{ const S = (id: string, n: number, planned: number, x: object = {}) => ({ id, session_order: n, planned_match_count: planned, points_per_match: 1, format: "match", ...x }) as never;
  const full = competitionSchedule([S("1", 1, 4), S("2", 2, 4)]), less = competitionSchedule([S("1", 1, 4, { void_match_count: 1 }), S("2", 2, 4)]);
  ok(full.totalPoints === 8 && full.teamATarget === 4.5 && less.totalPoints === 7 && less.teamATarget === 4, `one wash of eight: 7 points, 4 to win (${less.totalPoints}, ${less.teamATarget})`);
  ok(competitionOutcome(4, 3, less).teamA.clinched && competitionOutcome(4, 3, less).remainingPoints === 0, "4–3 of 7 wins it, with nothing left to play for");
  const [g, ps] = setup("match", 14), [g6, ps6] = setup("match", 6); const cup = { id: "c", name: "Trip Cup", team_a_name: "Red", team_b_name: "Blue", tie_rule: "shared", schedule_status: "locked" };
  const line = cupStandingAfter(cup as never, [{ id: "1", session_order: 1, planned_match_count: 1, points_per_match: 1, game_id: "g", game: g, players: ps, altScores: [] }, { id: "2", session_order: 2, planned_match_count: 1, points_per_match: 1, game_id: "g6", game: { ...g6, id: "g6" }, players: ps6, altScores: [] }] as never, "g6");
  ok(/Red (have )?won/.test(line!.detail), `the recap's Cup line: Red won 1–0 of 1 (${line!.detail})`); }

// ── the end-game sheet ──
{ const ps = [P("Amit Sud", "A", card(14)), P("Vik Rao", "B", card(14, 2)), P("Karan P", "A", card(7), 2), P("Bo Li", "B", card(7), 2), P("Raj M", "A", card(18), 3), P("Sam Lee", "B", card(18, 1), 3)];
  const g = G("match", { status: "active", pairings: [{ a: "Amit Sud", b: "Vik Rao" }, { a: "Karan P", b: "Bo Li" }, { a: "Raj M", b: "Sam Lee" }] });
  ok(earlyEndMatches(g, ps).length === 2, "only the unfinished matches are listed");
  const s = renderScreen(<EarlyEndMatches game={g} players={ps} altShotScores={[]} />); const rows = [...s.el.querySelectorAll("[data-early-match]")].map((x) => x.textContent);
  ok(rows[0] === "Karan v BoStopped after 7 holes, 9 neededNo result" && rows[1] === "Amit v VikStopped after 14 holesAmit 2 up", `no result first, then as it stands (${JSON.stringify(rows)})`); s.unmount();
  const done = renderScreen(<EarlyEndMatches game={{ ...g, pairings: [{ a: "Raj M", b: "Sam Lee" }] } as Game} players={ps} altShotScores={[]} />); ok(!done.el.querySelector("[data-early-end]"), "nothing to say when every match is over"); done.unmount(); }

// ── group n plays the nth time ──
{ const times = ["12:50", "1:00"]; ok(groupTime(times, 1) === "12:50" && groupTime(times, 2) === "1:00" && groupTime(times, 3) === null && groupTime(null, 1) === null, "in the order entered, not sorted");
  const s = renderScreen(<GroupTimesProvider value={times}>{[1, 2, 3].map((n) => <div key={n}>Group {n}<GroupTime n={n} /></div>)}<MissingGroupTimes groups={3} /></GroupTimesProvider>);
  ok(/Group 1 · 12:50Group 2 · 1:00Group 3 · no tee time yet2 tee times for 3 groups/.test(s.el.textContent || ""), s.el.textContent || ""); s.unmount();
  const none = renderScreen(<div>Group 1<GroupTime n={1} /><MissingGroupTimes groups={3} /></div>); ok(none.el.textContent === "Group 1", "a game from no tee time says nothing"); none.unmount(); }
void act; report("unfinished matches and group tee times (212.198)"); process.exit(process.exitCode ?? 0);
