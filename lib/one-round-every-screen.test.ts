/** 212.217 (owner, Dec 31: "what else could be out there that causes inconsistencies?") — ONE round must read the same wherever it is shown.
 * The second scorekeeper (lib/scoring-referee) checks who won; this checks the round afterwards: random cards of every shape (18, a nine, 10 to 17
 * from hole 1, from hole 10, with gaps), entered as a solo round (18 rows) and posted from a game (rows only for the holes played), read by the round's page and
 * Rounds list (lib/round-prep), the Games list, the differential, the badges and the round email, against strokes counted here from the rule itself. */
import * as G from "./golf"; import { prepareRound } from "./round-prep"; import { playerHoles } from "./player-scoring"; import { chBasis } from "./game-shape";
import { buildRoundEmail } from "./round-email"; import { myRoundLine } from "./game-list-summary"; import { evaluateRound } from "./badges"; import type { Game, Player } from "./game-types"; import type { Round } from "./golf";
let seed = Number(process.env.ONE_ROUND_SEED || 20261231); const R = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));
const shuffled = (n: number) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = ri(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const run = (n: number, from = 0) => Array.from({ length: n }, (_, i) => (from + i) % 18);
const shapes: Record<string, () => number[]> = { "18 holes": () => run(18), "the front nine": () => run(9), "the back nine": () => run(9, 9), "10 to 17 from hole 1": () => run(ri(10, 17)), "10 to 17 from hole 10": () => run(ri(10, 17), 9), "10 to 17 with gaps": () => shuffled(18).slice(0, ri(10, 17)) };
const N = Number(process.env.ONE_ROUND_N || 400), bad = new Map<string, string>(); let checks = 0;
const same = (what: string, a: unknown, b: unknown, ctx: object) => { checks++; if (JSON.stringify(a) !== JSON.stringify(b) && !bad.has(what)) bad.set(what, `${JSON.stringify(a)} against ${JSON.stringify(b)} ${JSON.stringify(ctx)}`); };
const near = (x: number | null) => (x == null ? null : Math.round(x * 1e6) / 1e6);
for (const [shape, pick] of Object.entries(shapes)) for (let t = 0; t < N; t++) {
  const par = Array.from({ length: 18 }, () => [3, 4, 4, 4, 5][ri(0, 4)]), cp = par.reduce((a, b) => a + b, 0), noSi = R() < 0.05, si = shuffled(18).map((x) => x + 1);
  const meta = par.map((p, i) => ({ n: i + 1, par: p, si: noSi ? null : si[i] })) as unknown as Game["holes_meta"], index = ri(-50, 400) / 10, slope = ri(95, 150), rating = Number((cp + ri(-40, 40) / 10).toFixed(1)), manual = R() < 0.15;
  const ch = manual ? ri(-4, 36) : G.courseHandicap(index, slope, rating, cp)!, source = manual ? "manual" as const : "derived" as const, on = new Set(pick());
  const scores = par.map((p, i) => (on.has(i) ? Math.max(1, p + [-1, 0, 0, 1, 1, 1, 2, 2, 3, 5][ri(0, 9)]) : null)), allowance_pct = [100, 100, 90, 85][ri(0, 3)];
  const me = { id: "p", user_id: "u", display_name: "A", scores, putts: [], fairways: [], handicap_index: index, slope, rating, course_handicap: ch, course_handicap_source: source } as unknown as Player;
  const game = { id: "g", game_type: "stableford", status: "ended", holes_meta: meta, course_par: cp, allowance_pct } as unknown as Game, ctx = { shape, index, slope, rating, cp, ch, manual, noSi, holes: on.size, allowance_pct };
  // the rule itself: hole by hole from the stroke index out of 18; no stroke index at all = in hole order
  const strokes = (h: number, i: number) => { const order = noSi ? i + 1 : si[i], a = Math.abs(h), whole = Math.floor(a / 18), rest = a % 18; return h >= 0 ? whole + (order <= rest ? 1 : 0) : -(whole + (18 - order < rest ? 1 : 0)) || 0; };
  const round = (all: boolean) => ({ id: "r", user_id: "u", course: "X", tee_name: "Blue", status: "final", rating, slope, course_par: cp, handicap_index: index, course_handicap: ch, course_handicap_source: source, gross_score: null, played_at: "2026-12-01",
    holes: par.map((p, i) => ({ hole_number: i + 1, par: p, stroke_index: noSi ? null : si[i], strokes: scores[i], putts: null, fairway: null, penalties: null, sand: null })).filter((h) => all || h.strokes) }) as unknown as Round;
  const solo = prepareRound(round(true)), posted = prepareRound(round(false)), cards = { solo, posted }, nine = on.size === 9;
  const played = (r: Round) => r.holes.filter((h) => (h.strokes ?? 0) > 0), pts = (hs: { strokes: number | null; par: number; recv?: number }[]) => hs.reduce((s, h) => s + (G.stablefordPts(h.strokes, h.par, h.recv || 0) || 0), 0);
  same("the game's own strokes", playerHoles(me, { ...game, allowance_pct: 100 } as Game).filter((h) => h.strokes).map((h) => h.recv), [...on].sort((a, b) => a - b).map((i) => strokes(ch, i)), ctx);
  for (const [how, r] of Object.entries(cards)) {
    if (!nine) same(`${how}: strokes on each hole`, played(r).map((h) => h.recv), [...on].sort((a, b) => a - b).map((i) => strokes(ch, i)), ctx);
    same(`${how}: points shown`, G.stablefordDisplay(r), `${pts(played(r))} pts`, ctx);
    same(`${how}: holes of`, G.holesOf(r), 18, ctx);
    const line = myRoundLine(r) || "", nb = Number(/(\d+) net birdie/.exec(line)?.[1] ?? 0);
    same(`${how}: net birdies in the Games list`, nb, played(r).filter((h) => h.strokes! - (h.recv || 0) - h.par <= -1).length, ctx);
    same(`${how}: "thru" in the Games list`, / thru (\d+)/.exec(line)?.[1] ?? null, on.size < 18 ? String(on.size) : null, ctx);
  }
  same("solo and posted: strokes", played(solo).map((h) => h.recv), played(posted).map((h) => h.recv), ctx); same("solo and posted: points", G.stablefordDisplay(solo), G.stablefordDisplay(posted), ctx);
  same("solo and posted: differential", near(G.roundDifferential(solo)), near(G.roundDifferential(posted)), ctx);
  const prior = () => ({ priorRounds: 0, earned: new Set<string>(), bests: {} }); same("solo and posted: badges", evaluateRound(solo, prior()), evaluateRound(posted, prior()), ctx);
  const email = (r: Round, g: object | null) => Number(/net (-?\d+)/.exec(buildRoundEmail({ round: r as never, holes: r.holes, appUrl: "x", recapUrl: "x", unsubscribeUrl: "x", game: g as never }).subject)?.[1]);
  const net = (r: Round) => played(r).reduce((s, h) => s + h.strokes! - (h.recv || 0), 0);
  same("the email of a solo round: net", email(solo, null), net(solo), ctx);
  same("the email of a game: net", email(posted, { name: "g", courseHandicapExact: Number(chBasis(me, cp)), allowancePct: allowance_pct, strokeHoles: meta.map((h) => ({ hole_number: h.n, stroke_index: h.si })) }), playerHoles(me, game).filter((h) => h.strokes).reduce((s, h) => s + h.strokes! - (h.recv || 0), 0), ctx);
}
// the owner's own example (Dec 31): course handicap 15, twelve holes, a bogey on each
{
  const par = [4, 5, 4, 3, 4, 4, 3, 4, 5, 4, 4, 3], si = [7, 3, 11, 17, 1, 9, 15, 5, 13, 8, 2, 18];
  const r = prepareRound({ course_handicap: 15, course_par: 72, rating: 71.8, slope: 128, handicap_index: 13, status: "final", holes: par.map((p, i) => ({ hole_number: i + 1, par: p, stroke_index: si[i], strokes: p + 1 })) } as unknown as Round);
  same("15 on twelve holes: 10 strokes", r.holes.reduce((s, h) => s + (h.recv || 0), 0), 10, {}); same("and 22 points", G.stablefordDisplay(r), "22 pts", {});
}
console.log(`one round, every screen: ${checks} comparisons, ${bad.size} different`);
if (bad.size) { for (const [k, v] of bad) console.error(`  - ${k}: ${v}`); process.exit(1); }
