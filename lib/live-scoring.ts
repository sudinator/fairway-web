/**
 * The public pages' matches, in the vocabulary the Ryder Cup page adds up (LiveLeg).
 *
 * 212.205: nothing is worked out here any more. The feed becomes the app's own game and players (lib/live-game) and the
 * matches come from lib/game-matches — the list the game room, the recap and the Cup's records read. Until then this file
 * called the engines itself, format by format, and drifted: a nine-hole scramble's team handicap was built from 18-hole
 * figures. lib/live-parity.diff.test.ts still holds the answers against the engines, and lib/live-page.test.tsx what the
 * page shows.
 */
import { appGame, type FeedFoursome, type FeedPairing, type FeedPlayer } from "./live-game";
import { gameMatches, type GameMatch } from "./game-matches";
import { chBasis, strokeSets } from "./game-shape";
import type { Game, Player } from "./game-types";

export type LiveScoringMeta = { n: number; par: number; si: number | null };
export type LiveScoringPlayer = {
  id: string;
  ch: number;
  course_handicap_source?: string | null;
  team: string | null;
  no_show: boolean;
  plays_along?: boolean;   // 0261
  scores: (number | null)[];
  /** 212.149: the group's start hole (game_players.start_hole on the feed) */
  start_hole?: number | null;
  /** 212.198: a match between two groups counts the holes both played (lib/golf resultHoles) */
  tee_group?: number | null;
};
export type LiveScoringGame = {
  game_type: string;
  /** 212.143: once "ended", a hole with a missing score is decided (lib/golf holeOutcome) */
  status?: string | null;
  allowance_pct: number | null;
  team_score_mode: "best_ball" | "aggregate" | null;
  course_par?: number | null;
  /** 212.136: a Cup / team Colosseum's two sides — with them only cross-side pairs are matches */
  teams?: unknown;
  /** 212.141 (0244): a Lowdown's scores that count, mode and sit-out rotation */
  lowdown_count?: number | null;
  lowdown_mode?: string | null;
  lowdown_rotation?: boolean | null;
  /** 212.3: a scramble's method, percentages and team size */
  scramble_mode?: string | null; scramble_handicap?: string | null; scramble_team_size?: number | null; scramble_allowance?: unknown;
};

/**
 * One row of game_alt_shot_scores as get_live_scorecard returns it (0151). The RPC omits game_id —
 * the token already scopes the payload to one game — so it is optional here; canonicalAltShotGross
 * only ever reads foursome_id / side / hole_index / strokes.
 */
export type LiveAltShotScore = {
  game_id?: string;
  foursome_id: string;
  side: "a" | "b";
  hole_index: number;
  /** NULL is a deliberate clear tombstone (0141), not "no score". */
  strokes: number | null;
};

/** One matchup leg, in the same vocabulary computeTrifecta uses, so the two paths are comparable. */
export type LiveLeg = {
  noResult?: boolean; holesPlayed?: number;   // 212.198: see lib/golf MatchCloseoutStatus
  kind: "single" | "fourball" | "team";
  aIds: string[];
  bIds: string[];
  thru: number;
  lead: number;
  settled: boolean;
  result: string;
};

/** The course handicap a feed player is scored off: halved on nine holes only when it was calculated (lib/game-shape chBasis). */
export function liveCh(ch: number | null, holes: number, source?: string | null): number | null {
  return ch == null ? null : chBasis({ course_handicap: ch, course_handicap_source: source === "manual" ? "manual" : "derived" }, null, holes);
}

/** The app's matches as legs. */
export const legsOf = (game: Game, matches: GameMatch[]): LiveLeg[] => matches.map((m) => ({
  kind: m.kind === "singles" ? "single" : game.game_type === "fourball" ? "fourball" : "team", aIds: m.a, bIds: m.b,
  thru: m.status.thru, lead: m.status.lead, settled: m.status.decided, result: m.status.result, noResult: m.status.noResult, holesPlayed: m.status.holesPlayed,
}));

/** Every match in a game from the public feed. */
export function liveLegs(
  game: LiveScoringGame, byId: Record<string, LiveScoringPlayer>, pairings: FeedPairing[], foursomes: FeedFoursome[],
  meta: LiveScoringMeta[], allowance: number, altShotScores: LiveAltShotScore[] = [],
): LiveLeg[] {
  const a = appGame({ game: { ...game, holes_meta: meta, allowance_pct: allowance }, players: Object.values(byId) as FeedPlayer[], pairings, foursomes, alt_shot_scores: altShotScores });
  return legsOf(a.game, gameMatches(a.game, a.players, a.sideScores));
}

/** The strokes drawn on one player's card, from the SAME source as the app's cards (lib/game-shape strokeSets, 185.0). */
export function liveStrokeSets(
  game: LiveScoringGame & { course_par: number | null }, byId: Record<string, LiveScoringPlayer & { display_name?: string | null }>, pairings: FeedPairing[], foursomes: FeedFoursome[],
  meta: LiveScoringMeta[], playerId: string, si: number | null,
) {
  const a = appGame({ game: { ...game, holes_meta: meta }, players: Object.values(byId) as FeedPlayer[], pairings, foursomes });
  const me = a.players.find((p) => p.id === playerId);
  return me ? strokeSets(a.game as never, me as never, si, a.players as Player[] as never) : [];
}
