// Random scores through hole N (204.2), so the owner can watch a game progress without entering every card by hand.
// 212.203 (owner, Dec 28: "for APP TESTING only … randomly score between -2 and +2 net relative to the players handicap"):
// offered on staging, and on production ONLY for a game in the App Testing club — see autoScoreAllowed, checked
// again before anything is saved. Writes go through the SAME RPCs a scorecard uses, so every fence and trigger applies.
import { altShotSides, fullStrokes, scrambleTeamHandicapFor, type DotGame, type ShapePlayer } from "./game-shape";
import { APP_TESTING_GROUP_ID, allocateStrokes, holeStatsRecorded, maxHoleScore } from "./golf";

/** One hole: net par −2 … +2, each equally likely, on the strokes received there. Never a hole-in-one (it would celebrate a fake ace). */
export function randomHoleScore(par: number, strokes = 0, rnd: () => number = Math.random): number {
  const net = Math.min(4, Math.floor(rnd() * 5)) - 2;
  return Math.min(maxHoleScore(par), Math.max(2, par + strokes + net));
}

/** Scores 1..through filled (existing kept where present), the rest untouched. `strokes` = received on each hole. */
export function autoScores(existing: (number | null)[] | null | undefined, holes: { par: number }[], through: number, strokes: number[] = [], rnd: () => number = Math.random): (number | null)[] {
  const n = holes.length;
  const out: (number | null)[] = Array.from({ length: n }, (_, i) => existing?.[i] ?? null);
  for (let i = 0; i < Math.min(through, n); i++) if (out[i] == null || out[i]! <= 0) out[i] = randomHoleScore(holes[i].par, strokes[i] ?? 0, rnd);
  return out;
}

export type AutoStats = { putts: (number | null)[]; fairways: ("hit" | "miss" | "left" | "right" | null)[]; penalties: (number | null)[]; sand: (boolean | null)[] };

/** 212.204 (owner, Dec 28: "believable relative to the score on the hole"): the story behind one gross score. It always adds up —
 *  strokes to the green + putts + penalties = the score — and the worse the hole, the likelier a missed fairway, three putts or a penalty. */
export function randomHoleStats(par: number, gross: number, rnd: () => number = Math.random): { putts: number; fairway: "hit" | "left" | "right" | null; penalties: number; sand: boolean } {
  const over = gross - par, chance = (p: number) => rnd() < p;
  let penalties = over >= 1 && chance(over === 1 ? 0.06 : over === 2 ? 0.2 : 0.4) ? 1 : 0;
  if (penalties && over >= 4 && chance(0.25)) penalties = 2;
  const r = rnd();
  let putts = over <= -2 ? 1                                        // eagle: holes the putt
    : over === -1 ? (par === 5 && r < 0.35 ? 2 : 1)                 // birdie: one putt, or two on a par 5 reached in two
    : over === 0 ? (r < 0.62 ? 2 : 1)                               // par: green and two putts, or up and down
    : over === 1 ? (penalties ? (r < 0.75 ? 2 : 1) : r < 0.62 ? 2 : r < 0.84 ? 3 : 1)
    : r < 0.6 ? 2 : r < 0.85 ? 3 : 1;
  // somebody has to get the ball to the green: one shot on a par 3, two on a par 4 or 5
  const need = par === 3 ? 1 : 2;
  while (gross - putts - penalties < need && penalties > 0) penalties--;
  while (gross - putts - penalties < need && putts > 0) putts--;
  const hit = (over < 0 ? 0.75 : over === 0 ? 0.6 : over === 1 ? 0.45 : over === 2 ? 0.3 : 0.2) * (penalties ? 0.5 : 1);
  const fairway = par < 4 ? null : chance(hit) ? "hit" as const : chance(0.5) ? "left" as const : "right" as const;
  const missedGreen = gross - putts > par - 2;
  return { putts, fairway, penalties, sand: missedGreen && chance(over === 0 ? 0.25 : 0.18) };   // greenside bunker; up and down for par = a sand save
}

/** Stats for holes 1..through that have a score and no stats yet; anything already recorded is kept. */
export function autoStats(p: { putts?: unknown[] | null; fairways?: unknown[] | null; penalties?: unknown[] | null; sand?: unknown[] | null }, scores: (number | null)[], holes: { par: number }[], through: number, rnd: () => number = Math.random): AutoStats {
  const col = <T,>(a: unknown[] | null | undefined) => holes.map((_, i) => (a?.[i] ?? null) as T | null);
  const out: AutoStats = { putts: col<number>(p.putts), fairways: col<"hit">(p.fairways), penalties: col<number>(p.penalties), sand: col<boolean>(p.sand) };
  for (let i = 0; i < Math.min(through, holes.length); i++) {
    const g = scores[i]; if (g == null || g <= 0 || holeStatsRecorded({ putts: out.putts[i], fairway: out.fairways[i], penalties: out.penalties[i], sand: out.sand[i] } as Parameters<typeof holeStatsRecorded>[0])) continue;
    const s = randomHoleStats(holes[i].par, g, rnd); out.putts[i] = s.putts; out.fairways[i] = s.fairway; out.penalties[i] = s.penalties; out.sand[i] = s.sand;
  }
  return out;
}

/** The strokes a player receives on each hole, at the game's allowance (no handicap = none). */
export const playerStrokes = (game: DotGame, p: ShapePlayer): number[] => (game.holes_meta ?? []).map((h) => fullStrokes(game, p, h.si));

/** The strokes one ball receives: the scramble team's handicap, or the alternate-shot side's. */
export function sideStrokes(game: DotGame, players: ShapePlayer[], f: { a: string[]; b: string[] }, side: "a" | "b"): number[] {
  const alt = game.game_type === "alt_shot" ? altShotSides(game as Parameters<typeof altShotSides>[0], players, f) : null;
  const hcp = alt ? (side === "a" ? alt.aCh : alt.bCh) : scrambleTeamHandicapFor(game, players, f[side][0]);
  const by = allocateStrokes((game.holes_meta ?? []).map((h, i) => ({ hole_number: i + 1, stroke_index: h.si })), hcp == null ? null : Math.round(hcp));
  return (game.holes_meta ?? []).map((_, i) => by[i + 1] ?? 0);
}

/** Staging, or a game in the APP TESTING club — that one club by its id, and no other (owner, Dec 28: "ONLY belongs to the App Testing Club"). */
export const autoScoreAllowed = (groupId: string | null | undefined): boolean => isStagingClient() || groupId === APP_TESTING_GROUP_ID;

export function isStagingClient(): boolean {
  try { return typeof document !== "undefined" && document.documentElement.getAttribute("data-env") === "staging"; } catch { return false; }
}
