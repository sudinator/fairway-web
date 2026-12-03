/**
 * 212.143 (owner, Dec 2): a missing score in match play. While the game is live the hole stays open (flagged on the
 * card); once the organizer ends the game anyway, the side with no score LOSES the hole, and a hole neither side scored
 * is halved — one rule (lib/golf holeOutcome) in every match engine: singles, four-ball (best ball and shootout),
 * Trifecta, alternate shot, match-play skins, the Colosseum, the Lowdown, the scramble and the head-to-head card.
 * The Lowdown's stroke play: the team counts its best N from those who scored once it has moved past the hole.
 */
import { holeOutcome, playedThrough, matchProgress, matchCloseoutStatus, fourballProgress, computeTrifecta, altShotProgress, computeHeadToHeadSkins, computeTeamBestBallSkins, resultHoles } from "./golf";
import { colosseumMatches } from "./colosseum";
import { lowdownResults } from "./lowdown";
import { scrambleMatch } from "./scramble";
import { headToHead } from "./head-to-head";

let pass = 0, fail = 0; const fails: string[] = [];
const ok = (n: string, c: boolean) => { if (c) pass++; else { fail++; fails.push("FAIL " + n); } };
const eq = (n: string, a: unknown, b: unknown) => ok(`${n} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`, JSON.stringify(a) === JSON.stringify(b));

const holes = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const live = holes(3), ended = resultHoles({ status: "ended", holes_meta: holes(3) });
const par = [4, 4, 4];
const gap = [4, null, 4];   // hole 2 never entered

// the rule itself
eq("both in: lower wins", [holeOutcome(3, 4), holeOutcome(5, 4), holeOutcome(4, 4)], [1, -1, 0]);
eq("live: a missing score keeps the hole open", [holeOutcome(null, 4), holeOutcome(4, null)], [null, null]);
eq("ended: the side with no score loses; neither scored → halved", [holeOutcome(null, 4, true), holeOutcome(4, null, true), holeOutcome(null, null, true)], [-1, 1, 0]);
eq("resultHoles marks every hole closed only once ended", [resultHoles({ status: "active", holes_meta: holes(2) }).every((h) => !h.closed), ended.every((h) => h.closed)], [true, true]);

// singles
eq("singles live: hole 2 open, match thru 2", matchCloseoutStatus(matchProgress(live, gap, par, 0, 0), 3).thru, 2);
eq("singles ended: A loses hole 2 → 1 DN after 3", matchCloseoutStatus(matchProgress(ended, gap, par, 0, 0), 3), { thru: 3, lead: -1, result: "1 UP", decided: true });
eq("singles ended: neither scored hole 2 → halved", matchProgress(ended, gap, gap, 0, 0), [0, 0, 0]);

// four-ball
const M = (id: string, gross: (number | null)[]) => ({ id, gross, ch: 0 });
eq("four-ball ended: one partner's blank is fine (best ball)", fourballProgress(ended, [M("a1", gap), M("a2", par), M("b1", [5, 5, 5]), M("b2", [5, 5, 5])], ["a1", "a2"], ["b1", "b2"]), [1, 2, 3]);
eq("four-ball ended: both partners blank → the side loses the hole", fourballProgress(ended, [M("a1", gap), M("a2", gap), M("b1", [5, 5, 5]), M("b2", [5, 5, 5])], ["a1", "a2"], ["b1", "b2"]), [1, 0, 1]);
eq("shootout ended: a partner's blank loses the hole (both nets are needed)", fourballProgress(ended, [M("a1", gap), M("a2", par), M("b1", par), M("b2", par)], ["a1", "a2"], ["b1", "b2"], 100, "aggregate"), [0, -1, -1]);
eq("four-ball live: the hole stays open", fourballProgress(live, [M("a1", gap), M("a2", gap), M("b1", par), M("b2", par)], ["a1", "a2"], ["b1", "b2"]), [0, null, 0]);

// Trifecta: each leg on its own
const tri = computeTrifecta(ended, [M("a1", gap), M("a2", par), M("b1", par), M("b2", par)], ["a1", "a2"], ["b1", "b2"]);
eq("trifecta ended: a1's single loses hole 2; the team leg halves it (a2 scored)", [tri.contests[0].perHole[1].r, tri.contests[2].perHole[1].r], [-1, 0]);

// alternate shot
const side = (gross: (number | null)[]) => ({ ids: ["x", "y"], chs: [0, 0], gross });
eq("alternate shot ended: the side with no score loses", altShotProgress(ended, side(gap), side(par)), [0, -1, -1]);

// match-play skins
const h2h = computeHeadToHeadSkins(ended, { id: "a", name: "A", gross: gap, ch: 0 }, { id: "b", name: "B", gross: par, ch: 0 });
eq("1:1 skins ended: B wins hole 2's skin", [h2h.holes[1].winnerId, h2h.holes[1].decided], ["b", true]);
const team = computeTeamBestBallSkins(ended, [M("a1", gap), M("a2", gap), M("b1", par), M("b2", par)], ["a1", "a2"], ["b1", "b2"]);
eq("2 v 2 skins ended: the side with no ball loses the skin", team.holes[1].winnerId, "b");

// Colosseum
const P = (id: string, scores: (number | null)[]) => ({ id, user_id: id, display_name: id, course_handicap: 0, course_handicap_source: "manual", scores, no_show: false, team: null, tee_group: 1 });
const cg = (status: string) => ({ game_type: "colosseum", status, course_par: 12, allowance_pct: 100, pairings: [], holes_meta: holes(3), teams: null, foursomes: null });
eq("Colosseum live: thru 2, not decided", colosseumMatches(cg("active") as never, [P("a", gap), P("b", par)] as never)[0].status.decided, false);
eq("Colosseum ended: a loses hole 2 → b wins 1 UP", colosseumMatches(cg("ended") as never, [P("a", gap), P("b", par)] as never)[0].status, { thru: 3, lead: -1, result: "1 UP", decided: true });

// scramble (team scores)
eq("scramble match ended: a blank team score loses", scrambleMatch(ended as never, { scores: gap, handicap: 0 }, { scores: par, handicap: 0 }).lead, -1);

// the head-to-head card
const h = headToHead(ended, { name: "A", gross: gap, strokes: [0, 0, 0] }, { name: "B", gross: par, strokes: [0, 0, 0] });
eq("head-to-head card ended: hole 2 is L for A, the state reads 1 down", [h.rows[1].result, h.rows[2].lead], ["b", -1]);

// the Lowdown
const LG = (o: Record<string, unknown>) => ({ game_type: "lowdown", course_par: 12, allowance_pct: 100, pairings: [], holes_meta: holes(3), teams: null, lowdown_count: 2, lowdown_mode: "stroke", lowdown_rotation: false, status: "active", ...o }) as never;
const three = [{ id: "t1", name: "Team 1", a: ["a", "b", "c"], b: [] }, { id: "t2", name: "Team 2", a: ["d", "e", "f"], b: [] }];
const field = [P("a", gap), P("b", par), P("c", par), P("d", par), P("e", par), P("f", par)];
const r = lowdownResults(LG({ foursomes: three }), field as never);
const t1 = r.cards.find((c) => c.key === "t1:a")!;
eq("Lowdown: best 2 of 3 — 2 of 3 scored hole 2 and the team has moved on → it counts, and the blank is flagged", [t1.holes[1].complete, t1.holes[1].counted.length, t1.holes[1].missing, t1.thru], [true, 2, ["a"], 3]);
const r1 = lowdownResults(LG({ foursomes: three }), [P("a", [4, null, null]), P("b", [4, 4, null]), P("c", [4, null, null]), P("d", par), P("e", par), P("f", par)] as never);
eq("Lowdown live: the last hole they're on stays open (they may still be entering it)", r1.cards.find((c) => c.key === "t1:a")!.holes[1].complete, false);
const two = [{ id: "t1", name: "Team 1", a: ["a", "b"], b: [] }, { id: "t2", name: "Team 2", a: ["d", "e"], b: [] }];
const rm = lowdownResults(LG({ foursomes: two, lowdown_mode: "match", status: "ended" }), [P("a", gap), P("b", gap), P("d", par), P("e", par)] as never);
eq("Lowdown team v team ended: a team with too few scores on a hole loses it", rm.matches[0].progress, [0, -1, -1]);

// ── 212.143 cold review ──
const h18 = holes(18), e18 = resultHoles({ status: "ended", holes_meta: holes(18) });
const front9 = Array.from({ length: 18 }, (_, i) => (i < 9 ? 4 : null));
eq("ended early after 9: the back nine stays unplayed (not halved into a result)", matchCloseoutStatus(matchProgress(e18, front9.map((x, i) => (i === 0 ? 3 : x)), front9, 0, 0), 18), { thru: 9, lead: 1, result: "", decided: false });
eq("a no-show who never scored: the match never happened (no 10&8)", matchCloseoutStatus(matchProgress(e18, Array(18).fill(null), Array(18).fill(4), 0, 0), 18).thru, 0);
const shotgun = Array.from({ length: 18 }, (_, i) => (i >= 9 && i <= 13 ? 4 : null));   // started on 10, through 14
eq("shotgun on 10: holes 10–14 played through, 1–9 still to play", [playedThrough([shotgun], 18).through.filter(Boolean).length, playedThrough([shotgun], 18).last], [5, 13]);
const wrap = Array.from({ length: 18 }, (_, i) => (i >= 9 || i <= 1 ? 4 : null));       // 10..18 then 1, 2
eq("shotgun wrapped: 10..18 then 1–2, last = hole 2", [playedThrough([wrap], 18).through.filter(Boolean).length, playedThrough([wrap], 18).last], [11, 1]);
eq("ended, hole 1 + last scored, one hole skipped: read from hole 1, the gap is played through", [playedThrough([Array.from({ length: 18 }, (_, i) => (i === 1 ? null : 4))], 18, true).through.filter(Boolean).length], [18]);
const sg15 = Array.from({ length: 18 }, (_, i) => (i >= 14 || i <= 2 ? 4 : null));   // shotgun on 15, ended after hole 3
eq("ended shotgun on 15 (15–18, 1–3): still read as a shotgun, holes 4–14 not decided", [playedThrough([sg15], 18, true).through.filter(Boolean).length, playedThrough([sg15], 18, true).last], [7, 2]);
void h18;

console.log(`missing holes: PASS ${pass}  FAIL ${fail}`);
if (fail) { console.log(fails.join("\n")); process.exit(1); }
