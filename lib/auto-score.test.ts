function eq(a: unknown, b: unknown, m: string) { if (a !== b) throw new Error(`${m}: expected ${String(b)}, got ${String(a)}`); }
function assert(v: unknown, m: string): asserts v { if (!v) throw new Error(m); }
import { autoScoreAllowed, autoScores, playerStrokes, randomHoleScore, sideStrokes } from "./auto-score";
import { APP_TESTING_GROUP_ID, TGC_GROUP_ID } from "./golf";
const holes = Array.from({ length: 18 }, (_, i) => ({ par: [4,4,3,5,4,3,4,5,4,4,3,5,4,4,3,4,5,4][i] }));
let seed = 11; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
// fills 1..9, leaves 10..18 null, keeps an existing score
{
  const s = autoScores([null, 6, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], holes, 9, [], rnd);
  eq(s.length, 18, "18 slots"); eq(s[1], 6, "existing score kept"); assert(s.slice(0, 9).every((x) => x != null && x > 0), "1..9 filled"); assert(s.slice(9).every((x) => x == null), "10..18 untouched");
}
// 212.203: every hole is 2 under to 2 over NET par, whatever the strokes; all five results come up; never an ace, never past the cap
for (const strokes of [0, 1, 2]) {
  const seen = new Set<number>(); for (let i = 0; i < 2000; i++) seen.add(randomHoleScore(5, strokes, rnd) - strokes - 5);
  eq([...seen].sort((a, b) => a - b).join(), "-2,-1,0,1,2", `net results with ${strokes} strokes`);
}
eq(randomHoleScore(3, 0, () => 0), 2, "a par 3 off scratch is never a hole-in-one"); eq(randomHoleScore(4, 1, () => 0.9999), 7, "top of the range: par 4, one stroke, 2 over net"); eq(randomHoleScore(4, -1, () => 0.5), 3, "a plus player gives his stroke back");
const meta = holes.map((h, i) => ({ n: i + 1, par: h.par, si: i + 1 }));
const P = (id: string, ch: number | null) => ({ id, user_id: id, course_handicap: ch, course_handicap_source: "manual" }) as never;
const G = (x: object) => ({ game_type: "match", holes_meta: meta, course_par: 72, allowance_pct: 100, pairings: [], teams: [], foursomes: [], ...x }) as never;
const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
{ // each player's own strokes, at the game's allowance
  eq(playerStrokes(G({}), P("a", 25)).join(""), "222222211111111111", "a 25 gets two on the seven hardest"); eq(total(playerStrokes(G({}), P("a", 5))), 5, "a 5 gets five");
  eq(total(playerStrokes(G({ allowance_pct: 80 }), P("a", 10))), 8, "at the game's allowance"); eq(total(playerStrokes(G({}), P("a", null))), 0, "no handicap: scratch");
  const card = autoScores(null, holes, 18, playerStrokes(G({}), P("a", 25)), rnd) as number[];
  assert(card.every((g, i) => Math.abs(g - (i < 7 ? 2 : 1) - holes[i].par) <= 2), "every hole of a 25's card is within 2 of net par");
}
{ // one ball: the side's strokes, not the first player's
  const f = { id: "f", name: "F", a: ["a", "b"], b: ["c", "d"] }, ps = [P("a", 4), P("b", 20), P("c", 10), P("d", 10)];
  eq(total(sideStrokes(G({ game_type: "alt_shot", allowance_pct: 50, foursomes: [f] }), ps, f, "a")), 12, "alternate shot: half the pair's combined handicap");
  eq(total(sideStrokes(G({ game_type: "scramble", scramble_handicap: "agreed", foursomes: [{ ...f, b_hcp: 6 }] }), ps, f, "b")), 6, "scramble: the team's agreed handicap");
}
// staging, or the App Testing club — that one club and no other
eq(APP_TESTING_GROUP_ID, "41935c40-282b-4c61-8887-5d4554b764f7", "App Testing's id, as migration 0106 names it");
eq(autoScoreAllowed(APP_TESTING_GROUP_ID), true, "App Testing"); eq(autoScoreAllowed(TGC_GROUP_ID), false, "the club App Testing can mirror"); eq(autoScoreAllowed("e2e"), false, "any other club"); eq(autoScoreAllowed(null), false, "no club");
(globalThis as { document?: unknown }).document = { documentElement: { getAttribute: () => "production" } }; eq(autoScoreAllowed("e2e"), false, "production, another club"); eq(autoScoreAllowed(APP_TESTING_GROUP_ID), true, "production, App Testing");
(globalThis as { document?: unknown }).document = { documentElement: { getAttribute: () => "staging" } }; eq(autoScoreAllowed("e2e"), true, "staging, any club");
console.log("auto-score tests passed");
