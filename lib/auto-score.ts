// Random scores through hole N (204.2), so the owner can watch a game progress without entering every card by hand.
// 212.203 (owner, Dec 28: "for APP TESTING only … randomly score between -2 and +2 net relative to the players handicap"):
// offered on staging, and on production ONLY for a game in the App Testing club — see autoScoreAllowed, checked
// again before anything is saved. Writes go through the SAME RPCs a scorecard uses, so every fence and trigger applies.
import { altShotSides, fullStrokes, scrambleTeamHandicapFor, type DotGame, type ShapePlayer } from "./game-shape";
import { APP_TESTING_GROUP_ID, allocateStrokes, maxHoleScore } from "./golf";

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
