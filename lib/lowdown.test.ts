/**
 * The Lowdown engine (212.141): the USGA allowance table (and the owner's for threes), the sit-out rotation, best N of
 * the nets that count, the stroke leaderboard, team v team, the round robin, the Ryder Cup session, setup problems and
 * the result in words. Hand-worked examples — every number below is worked out in the comment beside it.
 */
import {
  lowdownDefaultAllowance, lowdownSubtitle, sittersFor, lowdownCards, lowdownLeaderboard, lowdownMatches, lowdownStandings,
  lowdownSidePoints, lowdownSitOuts, lowdownSetupProblem, lowdownResults, lowdownOutcome, rotationApplies, lowdownTeamsOf,
  lowdownCountOf, lowdownModeOf, isCupLowdown, lowdownCredits, lowdownCreditLine,
} from "./lowdown";
import { colosseumStandings } from "./colosseum";

let pass = 0, fail = 0;
const ok = (c: boolean, n: string) => { if (c) pass++; else { fail++; console.log("FAIL " + n); } };
const eq = (a: unknown, b: unknown, n: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${n}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

// ── the allowance table (USGA Appendix C; the owner's BNN defaults for teams of three, Dec 1 2026) ──
eq(lowdownDefaultAllowance(1, 2, "stroke"), { pct: 85, source: "usga" }, "best 1 of 2 stroke = four-ball 85%");
eq(lowdownDefaultAllowance(1, 2, "match"), { pct: 90, source: "usga" }, "best 1 of 2 match = four-ball match 90%");
eq(lowdownDefaultAllowance(2, 2, "stroke"), { pct: 100, source: "usga" }, "all 2 count = 100%");
eq(lowdownDefaultAllowance(1, 4, "stroke"), { pct: 75, source: "usga" }, "best 1 of 4 = 75%");
eq(lowdownDefaultAllowance(2, 4, "stroke"), { pct: 85, source: "usga" }, "best 2 of 4 = 85%");
eq(lowdownDefaultAllowance(3, 4, "stroke"), { pct: 100, source: "usga" }, "best 3 of 4 = 100%");
eq(lowdownDefaultAllowance(4, 4, "stroke"), { pct: 100, source: "usga" }, "all 4 = 100%");
eq(lowdownDefaultAllowance(1, 3, "stroke"), { pct: 80, source: "bnn" }, "best 1 of 3 = 80% (owner)");
eq(lowdownDefaultAllowance(2, 3, "stroke"), { pct: 90, source: "bnn" }, "best 2 of 3 = 90% (owner)");
eq(lowdownDefaultAllowance(3, 3, "stroke"), { pct: 100, source: "bnn" }, "all 3 = 100% (owner)");
eq(lowdownDefaultAllowance(2, 3, "match"), { pct: 90, source: "bnn" }, "best 2 of 3 match = the stroke figure");
eq(lowdownDefaultAllowance(1, 3, "match"), { pct: 90, source: "usga" }, "best 1 of anything in match play = 90%");
eq([lowdownSubtitle(2, 3), lowdownSubtitle(3, 3), lowdownSubtitle(1, null)], ["Best 2 of 3", "All 3 count", "Best 1"], "subtitles");

// ── the rotation: line-up order; k extra players sit (i·k + j) mod size ──
eq([0, 1, 2, 3].map((i) => sittersFor(["a", "b", "c"], 2, i)), [["a"], ["b"], ["c"], ["a"]], "3 into 2: one sits, in turn");
eq([0, 1, 2].map((i) => sittersFor(["a", "b", "c", "d"], 2, i)), [["a", "b"], ["c", "d"], ["a", "b"]], "4 into 2: two sit, in turn");
eq(sittersFor(["a", "b"], 2, 5), [], "a team at the pool size never sits");
{
  // over 18 holes a 3-into-2 rotation sits each player out exactly 6 times
  const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 18; i++) for (const k of sittersFor(["a", "b", "c"], 2, i)) counts[k]++;
  eq(counts, { a: 6, b: 6, c: 6 }, "the rotation is fair over 18");
}

// ── fixtures: par 4s, stroke index = hole number; manual course handicaps; allowance 100% unless said ──
const holes = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const P = (id: string, ch: number, scores: (number | null)[], extra: Record<string, unknown> = {}) =>
  ({ id, user_id: id, display_name: id.toUpperCase(), course_handicap: ch, course_handicap_source: "manual", scores, ...extra });
const G = (o: Record<string, unknown>) => ({ game_type: "lowdown", course_par: 72, allowance_pct: 100, pairings: [], holes_meta: holes(18), teams: null, lowdown_count: 2, lowdown_mode: "stroke", lowdown_rotation: true, ...o }) as never;
// stored "Team N"-style names read positionally (a game saved before 212.142's legend names)
const T = (id: string, a: string[], b: string[] = []) => ({ id, name: id.startsWith("t") ? `Team ${id.replace(/\D/g, "") || "1"}` : id, a, b });

// Two teams of 2, best 1 (four-ball stroke play), scratch players, two holes played.
{
  const game = G({ lowdown_count: 1, holes_meta: holes(2), foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"])] });
  const ps = [P("a", 0, [4, 5]), P("b", 0, [3, 6]), P("c", 0, [5, 4]), P("d", 0, [5, null])];
  const cards = lowdownCards(game, ps as never);
  // t1: hole 1 best of (4,3) = 3 (b); hole 2 best of (5,6) = 5 (a) → 8 on par 8 = E
  eq([cards[0].holes[0].counted, cards[0].holes[1].counted, cards[0].net, cards[0].toPar, cards[0].thru], [["b"], ["a"], 8, 0, 2], "best 1 of 2, two holes");
  // t2: hole 1 best of (5,5) = 5, ties by line-up → c; hole 2 incomplete (d has no score) → thru 1, +1
  eq([cards[1].holes[0].counted, cards[1].holes[1].complete, cards[1].thru, cards[1].toPar], [["c"], false, 1, 1], "a hole counts only when every playing member has scored");
  const board = lowdownLeaderboard(cards);
  eq(board.map((r) => [r.key, r.pos]), [["t1:a", "1"], ["t2:a", "2"]], "the leaderboard, net to par");
}

// Strokes come off each player's OWN card at the allowance: a 9 at 100% gets a stroke on SI 1–9.
{
  // 18 holes in play (a handicap spreads over the holes in play), two of them scored
  const game = G({ lowdown_count: 2, foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"])] });
  const ps = [P("a", 9, [5, 5]), P("b", 0, [4, 4]), P("c", 18, [6, 6]), P("d", 0, [4, 4])];
  const [t1, t2] = lowdownCards(game, ps as never);
  // t1: a net 4,4 + b 4,4 = 16 on par 16 = E. t2: c (18 → 1 a hole) net 5,5 + d 4,4 = 18 → +2
  eq([t1.net, t1.toPar, t2.net, t2.toPar], [16, 0, 18, 2], "best 2 of 2 nets off each player's own strokes");
  // at 50% the 9 gets 4.5 → strokes on SI 1–4 or 5 (both scored holes): net 4,4 — unchanged; the 18 gets 9 (SI 1–9): unchanged
  const half = lowdownCards(G({ lowdown_count: 2, allowance_pct: 50, foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"])] }), ps as never);
  eq([half[0].net, half[1].net], [16, 18], "the allowance reaches the strokes (both holes are low stroke index)");
  // at 10% the 18 gets 1.8 → 2 (SI 1–2: still both holes), the 9 gets 0.9 → 1 (SI 1 only): a nets 4,5 → 17
  const tenth = lowdownCards(G({ lowdown_count: 2, allowance_pct: 10, foursomes: [T("t1", ["a", "b"])] }), ps as never)[0];
  eq(tenth.net, 17, "a deep allowance cut takes the 9's second stroke away");
}

// Uneven teams: 3 v 2, best 2 — with the rotation the three sit one out each hole; without it they count from all three.
{
  const ps = [P("a", 0, [3, 6, 6]), P("b", 0, [6, 3, 6]), P("c", 0, [6, 6, 3]), P("d", 0, [4, 4, 4]), P("e", 0, [4, 4, 4])];
  const base = { lowdown_count: 2, holes_meta: holes(3), foursomes: [T("t1", ["a", "b", "c"]), T("t2", ["d", "e"])] };
  const on = lowdownCards(G(base), ps as never)[0];
  // hole 1: a sits → b 6 + c 6 = 12; hole 2: b sits → a 6 + c 6 = 12; hole 3: c sits → a 6 + b 6 = 12. Each birdie sat out!
  eq([on.holes.map((h) => h.sitting), on.net], [[["a"], ["b"], ["c"]], 36], "rotation: each sits in turn, the sitter's score doesn't count");
  ok(rotationApplies(G(base), lowdownTeamsOf(G(base) as never)), "the rotation applies when sizes differ");
  const off = lowdownCards(G({ ...base, lowdown_rotation: false }), ps as never)[0];
  // all three play: each hole best 2 = 3 + 6 = 9 → 27
  eq([off.holes[0].sitting, off.net], [[], 27], "rotation off: every player counts");
  eq(Array.from(lowdownSitOuts(G(base)).entries()).map(([k, v]) => [k, [...v]]), [["a", [0]], ["b", [1]], ["c", [2]]], "the scorecard's sit-out map");
  ok(lowdownSitOuts(G({ ...base, lowdown_rotation: false })).size === 0, "no sit-outs with the rotation off");
}

// A no-show who never scored isn't playing: the team counts the rest; a team with fewer playing than N counts all of them.
{
  const ps = [P("a", 0, [4]), P("b", 0, [5]), P("c", 0, [], { no_show: true }), P("d", 0, [4]), P("e", 0, [4]), P("f", 0, [4])];
  const [t1] = lowdownCards(G({ lowdown_count: 3, lowdown_rotation: false, holes_meta: holes(1), foursomes: [T("t1", ["a", "b", "c"]), T("t2", ["d", "e", "f"])] }), ps as never);
  eq([t1.holes[0].playing, t1.holes[0].counted, t1.net, t1.holes[0].par], [["a", "b"], ["a", "b"], 9, 8], "a no-show: the team counts the two playing (par 8)");
}

// Match play: two teams → one match; three → a round robin with the Colosseum's ordering.
{
  const ps = [P("a", 0, [4, 4, 4]), P("b", 0, [5, 5, 5]), P("c", 0, [5, 3, 5]), P("d", 0, [5, 5, 5]), P("e", 0, [3, 6, 6]), P("f", 0, [6, 6, 6])];
  const two = G({ lowdown_count: 1, lowdown_mode: "match", holes_meta: holes(3), foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"])] });
  const r2 = lowdownResults(two, ps as never);
  // t1 best: 4,4,4; t2 best: 5,3,5 → t1 wins 1, loses 2, wins 3 → 1 up after 3 holes (the end)
  eq([r2.matches.length, r2.matches[0].status.lead, r2.matches[0].status.decided, r2.matches[0].status.result, r2.standings.length], [1, 1, true, "1 UP", 0], "two teams: one match");
  const three = G({ lowdown_count: 1, lowdown_mode: "match", holes_meta: holes(3), foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"]), T("t3", ["e", "f"])] });
  const r3 = lowdownResults(three, ps as never);
  // t3 best: 3,6,6. t1 v t3: L W W → 1 up t1. t2 v t3: L W W → 1 up t2. t1 v t2: 1 up t1. t1 2-0, t2 1-1, t3 0-2
  // 212.142: the round robin is retired — three teams saved in match play read as one leaderboard
  // t1 best 4,4,4 = 0; t2 best 5,3,5 = 0... per hole par 4: t1 E, t2 (+1 −1 +1) +1, t3 (−1 +2 +2) +3
  eq([r3.mode, r3.standings.length, r3.matches.length, r3.board.map((x) => x.key)], ["stroke", 0, 0, ["t1:a", "t2:a", "t3:a"]], "three teams in match play: one leaderboard (212.142)");
  // legend names: a stored name is the team's own; "Team N" reads positionally
  const named = lowdownTeamsOf(G({ foursomes: [{ id: "x", name: "Team Hogan", a: ["a", "b"], b: [] }, { id: "y", name: "Team 7", a: ["c", "d"], b: [] }] }) as never);
  eq(named.map((t) => t.name), ["Team 1", "Team 2"], "212.143: a legend name (212.142's default) and \"Team N\" are defaults — no players to hand, so Team N");
}

// 212.142: who counted — the credit line, net birdies among the counted, and the ★ (shared on a tie)
{
  const ps = [P("a", 0, [4, 4, 3]), P("b", 0, [5, 3, 5])];
  const g = G({ lowdown_count: 1, holes_meta: holes(3), foursomes: [T("t1", ["a", "b"])] });
  const card = lowdownCards(g, ps as never)[0];
  const cr = lowdownCredits(card, holes(3));
  // h1 a 4 v b 5 → a; h2 a 4 v b 3 → b (a net birdie); h3 a 3 v b 5 → a (a net birdie)
  eq(cr.map((x) => [x.key, x.counted, x.played, x.netBirdies, x.star]), [["a", 2, 3, 1, true], ["b", 1, 3, 1, false]], "credits: a counted on 2 of 3, b on 1; the ★ to a");
  eq(lowdownCreditLine(cr[0], 3, false), "counted on 2 of 3 holes, 1 net birdie", "the credit line");
  eq(lowdownCreditLine({ ...cr[0], played: 2 }, 3, true), "counted on 2 of 2 holes played, 1 net birdie", "with the rotation: of the holes played");
  const tie = lowdownCredits(lowdownCards(G({ lowdown_count: 1, holes_meta: holes(2), foursomes: [T("t1", ["a", "b"])] }), [P("a", 0, [3, 5]), P("b", 0, [5, 3])] as never)[0], holes(2));
  ok(tie.every((x) => x.star), "a tie shares the ★");
}

// The round-robin ordering is the Colosseum's: the shared helper ranks a Colosseum exactly as before.
{
  const cg = { game_type: "colosseum", course_par: 72, allowance_pct: 100, pairings: [], holes_meta: holes(2), teams: null, foursomes: null } as never;
  const st = colosseumStandings(cg, [P("a", 0, [3, 4]), P("b", 0, [4, 4]), P("c", 0, [5, 5])] as never);
  eq(st.rows.map((r) => [r.key, r.points, r.pos]), [["a", 2, "1"], ["b", 1, "2"], ["c", 0, "3"]], "the Colosseum still ranks through the shared round-robin rule");
}

// Ryder Cup: each group is one match (side A's team in a, side B's in b); the sides' points.
{
  const cup = G({ lowdown_count: 1, lowdown_mode: "stroke", holes_meta: holes(2), teams: [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }],
    foursomes: [T("m1", ["a", "b"], ["c", "d"]), T("m2", ["e", "f"], ["g", "h"])] });
  ok(isCupLowdown(cup as never) && lowdownModeOf(cup as never) === "match", "a Cup Lowdown is match play whatever the column says");
  const ps = [P("a", 0, [3, 4]), P("b", 0, [5, 5]), P("c", 0, [4, 4]), P("d", 0, [5, 5]), P("e", 0, [4, 4]), P("f", 0, [4, 4]), P("g", 0, [4, 4]), P("h", 0, [4, 4])];
  const r = lowdownResults(cup, ps as never);
  eq(r.cards.map((c) => [c.key, c.name, c.cupSide, c.matchName]), [["m1:a", "Reds", "A", "m1"], ["m1:b", "Blues", "B", "m1"], ["m2:a", "Reds", "A", "m2"], ["m2:b", "Blues", "B", "m2"]], "Cup teams carry their side and match");
  // m1: Reds 3,4 v Blues 4,4 → 1 up (decided at the last hole); m2: 4,4 v 4,4 → halved
  eq(r.matches.map((m) => [m.name, m.status.lead, m.status.decided]), [["m1", 1, true], ["m2", 0, true]], "one match per group");
  eq(lowdownSidePoints(r.matches, r.cards), { A: 1.5, B: 0.5, decidedA: 1.5, decidedB: 0.5, open: 0 }, "the sides' points");
}

// Setup problems.
{
  const keys = ["a", "b", "c", "d", "e"];
  eq(lowdownSetupProblem([], keys, { count: 2 }), "Make the teams — Setup → Teams.", "no teams");
  eq(lowdownSetupProblem([T("t1", ["a", "b"]), T("t2", ["c", "d"])], keys, { count: 2 }), "1 player isn't on a team yet.", "someone left out");
  eq(lowdownSetupProblem([T("t1", ["a", "b", "c", "d", "e"])], keys, { count: 2 }), "Team 1 has 5 players — a Lowdown team has 2 to 4.", "a team too big");
  eq(lowdownSetupProblem([T("t1", ["a", "b", "c"]), T("t2", ["d", "e"])], keys, { count: 3 }), "3 scores count, but a team has only 2 players — make the teams bigger or count fewer scores.", "more scores than the smallest team");
  eq(lowdownSetupProblem([T("t1", ["a", "b", "c"]), T("t2", ["d", "e"])], keys, { count: 2 }), null, "3 and 2, best 2: fine (the rotation evens it)");
  eq(lowdownSetupProblem([T("t1", ["a", "b", "c", "d", "e"])].slice(0, 0).concat([T("t1", ["a", "b"]), T("t2", ["c", "d", "e"])]), keys, { count: 1, noShows: [{ key: "e", name: "Eve" }] }), "Eve is marked as a no-show but is on Team 2 — take them off the team, or return them to play.", "a no-show on a team");
  eq(lowdownSetupProblem([T("t1", ["a", "b", "c", "d"])], ["a", "b", "c", "d"], { count: 1 }), "A Lowdown needs at least two teams.", "one team");
  eq(lowdownSetupProblem([T("m1", ["a", "b", "c"], ["d", "e"])], keys, { count: 1, exact: 2, sideNames: ["Reds", "Blues"] }), "m1: Reds have 3 of 2 players.", "a Cup match off the session size");
}

// The result in words.
{
  const ps = [P("a", 0, [4, 4]), P("b", 0, [5, 5]), P("c", 0, [5, 5]), P("d", 0, [5, 5])];
  const game = G({ lowdown_count: 1, holes_meta: holes(2), foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"])] });
  const o = lowdownOutcome(game, lowdownResults(game, ps as never));
  // teams are named "Team 1", "Team 2" in line-up order, as a scramble's (lib/scramble-teams)
  eq([o.headline, o.place["t1:a"], o.teamOf.c, o.teamLine["t2:a"]], ["A/B won the Lowdown at E net (Best 1 of 2)", "1st of 2", "t2:a", "C/D: 2nd of 2 — +2 net"], "stroke play in words (212.143: teams named after their players)");
  const mg = G({ lowdown_count: 1, lowdown_mode: "match", holes_meta: holes(2), foursomes: [T("t1", ["a", "b"]), T("t2", ["c", "d"])] });
  eq(lowdownOutcome(mg, lowdownResults(mg, ps as never)).headline, "A/B beat C/D 2 UP", "one match in words");
}

// 212.141 cold review: a player marked OUT mid-round — the team counts the others on the holes left (it used to freeze)
{
  const holes4 = holes(4);
  const ps = [P("w", 0, [4, 4, null, null], { no_show: true }), P("x", 0, [4, 4, 6, 6]), P("y", 0, [4, 4, 6, 6]), P("d", 0, [4, 4, 4, 4]), P("e", 0, [4, 4, 4, 4]), P("f", 0, [4, 4, 4, 4])];
  const game = G({ lowdown_count: 2, holes_meta: holes4, foursomes: [T("t1", ["w", "x", "y"]), T("t2", ["d", "e", "f"])] });
  const [t1, t2] = lowdownCards(game, ps as never);
  // holes 3–4: x and y count, 6 + 6 on par 8 → +4 each → t1 finishes all 4 holes at +8... w played holes 1–2 (best 2 of 3 = 8)
  eq([t1.thru, t1.toPar, t1.holes[2].playing, t2.thru], [4, 8, ["x", "y"], 4], "Out mid-round: the team plays on with the others");
  const r = lowdownResults(G({ lowdown_count: 2, lowdown_mode: "match", holes_meta: holes4, foursomes: [T("t1", ["w", "x", "y"]), T("t2", ["d", "e", "f"])] }), ps as never);
  eq([r.matches[0].status.thru, r.matches[0].status.decided, r.matches[0].status.lead], [4, true, -2], "Out mid-round: the match is decided");
}
// a no-show who never scored isn't in the field: 3 (one absent) v 2 is 2 v 2 — no rotation, both count two scores
{
  const ps = [P("a", 0, [4, 4, 4]), P("b", 0, [4, 4, 4]), P("c", 0, [], { no_show: true }), P("d", 0, [4, 4, 4]), P("e", 0, [4, 4, 4])];
  const game = G({ lowdown_count: 2, lowdown_mode: "match", holes_meta: holes(3), foursomes: [T("t1", ["a", "b", "c"]), T("t2", ["d", "e"])] });
  const r = lowdownResults(game, ps as never);
  eq([r.rotation, r.pool, r.cards[0].holes.map((h) => h.counted.length), r.matches[0].status.lead], [false, 2, [2, 2, 2], 0], "an absent player shrinks the team; no rotation; the match is level");
}
// two counted v two counted: comparing to par gives the same answer as raw totals
{
  const ps = [P("b", 0, [4]), P("c", 0, [null], { no_show: true }), P("a", 0, [9]), P("d", 0, [4]), P("e", 0, [4])];
  const r = lowdownResults(G({ lowdown_count: 2, lowdown_mode: "match", lowdown_rotation: false, holes_meta: holes(2), foursomes: [T("t1", ["a", "b", "c"]), T("t2", ["d", "e"])] }), ps as never);
  eq([r.cards[0].holes[0].counted, r.matches[0].progress[0]], [["b", "a"], -1], "two counted v two counted: raw and to-par agree");
}
// rotation off with uneven teams: no single pool — the subtitle doesn't claim "All 2 count"
{
  const game = G({ lowdown_count: 2, lowdown_rotation: false, holes_meta: holes(1), foursomes: [T("t1", ["a", "b", "c"]), T("t2", ["d", "e"])] });
  const r = lowdownResults(game, [P("a", 0, [4]), P("b", 0, [4]), P("c", 0, [4]), P("d", 0, [4]), P("e", 0, [4])] as never);
  eq([r.pool, lowdownSubtitle(r.count, r.pool)], [null, "Best 2"], "rotation off: each team its own pool");
}
// one player out mid-round on a 2-man team in match play: one counted score v two, compared to par
{
  const ps = [P("a", 0, [4, null], { no_show: true }), P("b", 0, [4, 4]), P("d", 0, [4, 5]), P("e", 0, [4, 5])];
  const r = lowdownResults(G({ lowdown_count: 2, lowdown_mode: "match", holes_meta: holes(2), foursomes: [T("t1", ["a", "b"]), T("t2", ["d", "e"])] }), ps as never);
  // hole 2: t1 counts b's 4 (E); t2 counts 5 + 5 (+2) → t1 wins the hole on to-par (raw 4 v 10 would say the same; 4 v 8 at E v E would halve)
  eq([r.cards[0].holes[1].counted, r.matches[0].progress], [["b"], [0, 1]], "Out mid-round in match play: compared to par");
}

// defaults for a game missing the settings
eq([lowdownCountOf({}), lowdownCountOf({ lowdown_count: 9 }), lowdownModeOf({ lowdown_mode: null })], [2, 2, "stroke"], "defaults: best 2, stroke play");

console.log(`lowdown engine: PASS ${pass}  FAIL ${fail}`);
if (fail) process.exit(1);
