// 212.169 — the club's year in rounds: buildClubRounds over a small, hand-checked fixture.
import { buildClubRounds, type YearRoundRow, type YearHoleRow } from "./club-year-rounds";

let n = 0;
function eq<T>(got: T, want: T, what: string) { n++; if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }

// an 18-hole card: pars 4 everywhere except holes 3,12 (par 3) and 6,15 (par 5) → par 72; stroke index = hole number
const PAR = [4, 4, 3, 4, 4, 5, 4, 4, 4, 4, 4, 3, 4, 4, 5, 4, 4, 4];
function card(id: string, strokes: number[], extra?: Partial<YearHoleRow>): YearHoleRow[] {
  return strokes.map((s, i) => ({ round_id: id, hole_number: i + 1, par: PAR[i], stroke_index: i + 1, strokes: s, putts: null, penalties: null, sand: null, fairway: null, ...extra }));
}
const even = PAR;                                                     // 72, every hole par
const bogeys = PAR.map((p) => p + 1);                                 // 90
const mixed = PAR.map((p, i) => (i === 0 ? p - 2 : i < 4 ? p - 1 : i < 10 ? p : i < 14 ? p + 1 : i < 16 ? p + 2 : p + 3)); // eagle, 3 birdies, 6 pars, 4 bogeys, 2 doubles, 2 worse
const rounds: YearRoundRow[] = [
  { id: "r1", user_id: "a", display_name: "Ann", played_at: "2026-03-14T13:00:00Z", course: "Pinch Brook", course_handicap: 0 },
  { id: "r2", user_id: "a", display_name: "Ann", played_at: "2026-03-14T18:00:00Z", course: "pinch brook", course_handicap: 0 },   // same member, course, day → dropped
  { id: "r3", user_id: "b", display_name: "Bob", played_at: "2026-07-04T12:00:00Z", course: "Pinch Brook", course_handicap: 18 },
  { id: "r4", user_id: "b", display_name: "Bob", played_at: "2026-07-05T12:00:00Z", course: "Bowling Green", course_handicap: 18 },
  { id: "r5", user_id: "c", display_name: "Cy", played_at: "2026-12-20T12:00:00Z", course: "Bowling Green", course_handicap: 0 },
  { id: "r6", user_id: "c", display_name: "Cy", played_at: "2026-07-04T12:00:00Z", course: "Pinch Brook", course_handicap: 0 },
  { id: "r7", user_id: "c", display_name: "Cy", played_at: "2026-08-01T12:00:00Z", course: null, course_handicap: 0 },           // 9 holes → not counted
];
const holes: YearHoleRow[] = [
  ...card("r1", even, { putts: 2, fairway: "hit" }),
  ...card("r2", bogeys),
  ...card("r3", bogeys, { putts: 2, penalties: 1, sand: true }),
  ...card("r4", even),
  ...card("r5", mixed),
  ...card("r6", PAR.map((p) => p + 2)),                                // 108
  ...card("r7", even).slice(0, 9),
];
rounds[0].game_id = "game-a"; rounds[2].game_id = "game-b";   // two of the counted rounds were club games
const x = buildClubRounds(2026, rounds, holes);

eq(x.rounds, 5, "complete rounds, one per member/course/day");
eq(x.holes, 90, "holes");
eq(x.members, 3, "members");
eq(x.ladder, { atLeast1: 3, atLeast2: 2, atLeast10: 0, atLeast50: 0 }, "ladder: Ann 1, Bob 2, Cy 2");
eq(x.perMember, 1.7, "rounds per member");
eq(x.rungs, [{ atLeast: 1, members: 3 }, { atLeast: 2, members: 2 }], "rungs: only rungs this club fills, never a zero row");
eq(x.solo, { rounds: 3, members: 2 }, "212.172: rounds outside club games (r4 Bob, r5 and r6 Cy) and who logged them");
eq([x.firstRound, x.lastRound], ["2026-03-14", "2026-12-20"], "first and last");
eq(x.roundsByMonth, [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 0, 1], "rounds by month");
eq(x.busiestMonth, { month: 7, rounds: 3, members: 2 }, "busiest month: July, Bob and Cy");
eq(x.busiestDay, { date: "2026-07-04", rounds: 2 }, "busiest day");
eq(x.winterRounds, 1, "winter: the December round");
eq(x.daysPlayed, 4, "days played");
eq(x.strokes, 72 + 90 + 72 + 81 + 108, "strokes: 72 + 90 + 72 + 81 (mixed) + 108");
eq(x.stats.putts, { total: 72, holes: 36 }, "putts on the two rounds that recorded them");
eq(x.stats.penalties, { total: 18, holes: 36 }, "penalties: r3's 18, over the 36 holes with stats (r1 recorded none → 0)");
eq(x.stats.sand, { total: 18, holes: 36 }, "sand");
eq(x.stats.fairways, { hit: 16, holes: 16 }, "fairways: r1's par 4s and 5s");
eq(x.gross.avg, 84.6, "average gross");
eq(x.gross.avgToPar, 12.6, "average gross to par");
eq(x.gross.median, 81, "median gross");
eq(x.gross.bands, { under80: 2, eighties: 1, nineties: 1, hundredPlus: 1 }, "gross bands");
eq(x.gross.best, { score: 72, name: "Ann", course: "Pinch Brook", date: "2026-03-14" }, "best gross: the earliest 72");
eq(x.net.bands, { underPar: 1, levelTo4: 2, five2nine: 1, tenPlus: 1 }, "net bands: Bob's 72−18 under; Ann and Bob's 90−18 level; Cy's 81 +9; Cy's 108");
eq(x.net.best, { toPar: -18, name: "Bob", course: "Bowling Green", date: "2026-07-05", gross: 72 }, "best net: Bob's 72 off 18 (gross kept for the brackets)");
eq(x.net.avgToPar, 5.4, "average net to par: (0 + 0 + −18 + 9 + 36) / 5");
eq(x.holeResults, { eagle: 1, birdie: 3, par: 36 + 6, bogey: 18 + 4, double: 18 + 2, worse: 2 }, "hole results");
eq(x.parOrBetterPct, Math.round((46 / 90) * 100), "par or better");
eq(x.net.birdies, 18 + 4, "net birdies: Bob's 72 off 18 (every hole) + Cy's eagle and 3 birdies");
eq(x.friendliest, null, "friendliest needs 20 plays of a hole");
eq(x.nemesis, null, "nemesis needs 20 plays of a hole");

// empty year
const e = buildClubRounds(2026, [], []);
eq([e.rounds, e.members, e.gross.avg, e.busiestMonth, e.perMember], [0, 0, null, null, null], "an empty year is all zeros and nulls");

// friendliest / nemesis once a hole has 20 plays
const many: YearRoundRow[] = []; const manyHoles: YearHoleRow[] = [];
for (let i = 0; i < 20; i++) { many.push({ id: `m${i}`, user_id: `u${i}`, display_name: `U${i}`, played_at: `2026-05-${String(1 + (i % 28)).padStart(2, "0")}T12:00:00Z`, course: "Home", course_handicap: 0 }); manyHoles.push(...card(`m${i}`, PAR.map((p, k) => (k === 4 ? p - 1 : k === 9 ? p + 3 : p)))); }
const m = buildClubRounds(2026, many, manyHoles);
eq(m.friendliest, { course: "Home", hole: 5, birdies: 20, plays: 20, pct: 100 }, "friendliest hole");
eq(m.nemesis, { course: "Home", hole: 10, overPar: 60, plays: 20, vsPar: 3 }, "nemesis hole (+3.0 on average)");
eq(m.friendliestHoles.length, 1, "friendliest list holds only holes with a birdie");
eq(m.nemesisHoles.length, 1, "nemesis list holds only holes over par");
eq(m.rungs, [{ atLeast: 1, members: 20 }], "twenty members with one round each: a single rung");
// rungs cap at four rows and keep the top rung
const spread: YearRoundRow[] = []; const spreadHoles: YearHoleRow[] = [];
const per = [1, 1, 1, 2, 2, 3, 5, 5, 10, 12, 20, 25, 30, 55, 60, 101];
per.forEach((cnt, ui) => { for (let k = 0; k < cnt; k++) { const id = `s${ui}-${k}`; spread.push({ id, user_id: `p${ui}`, display_name: `P${ui}`, played_at: `2026-${String(1 + (k % 12)).padStart(2, "0")}-${String(1 + Math.floor(k / 12)).padStart(2, "0")}T12:00:00Z`, course: `C${k % 7}`, course_handicap: 0 }); spreadHoles.push(...card(id, even)); } });
const sp = buildClubRounds(2026, spread, spreadHoles);
eq(sp.rungs.length, 4, "at most four rungs");
eq(sp.rungs[0], { atLeast: 1, members: 16 }, "first rung: everyone");
eq(sp.rungs[3], { atLeast: 100, members: 1 }, "last rung: the top of the club");
eq(sp.rungs.every((r, i) => i === 0 || r.members < sp.rungs[i - 1].members), true, "each rung strictly smaller");
eq(e.year, 2026, "the year travels with the extras");

console.log(`club-year-rounds: ${n} passed`);
