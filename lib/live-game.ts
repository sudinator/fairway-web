/** 212.205: the ONE place the public feed (get_live_scorecard, get_live_competition) becomes the app's own Game and Player
 * rows. Everything a spectator sees is then worked out by the functions the game room uses, so the two can't disagree.
 *
 * The public page used to rebuild its players by hand in four places, each time leaving something out: plays_along (somebody
 * playing along was scored in a Colosseum), start_hole (wrong margins for a group off the 10th), the nine-hole halving of a
 * calculated handicap. The types below name every field, so one that is forgotten — or a new column nobody has decided on —
 * fails the build. */
import type { Game, Player } from "./game-types";
import type { AltShotScoreRow } from "./alt-shot-side-scores";

type Filled<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };
/** What the public must not see, or what plays no part in a result. Anything else in Player / Game has to be filled in below. */
type NotPublicPlayer = "handicap_set_for_game" | "game_id" | "is_guest" | "guest_of" | "bets" | "is_marker" | "group_locked" | "clock_start" | "clock_end";
type NotPublicGame = "id" | "scoring_version" | "code" | "group_id" | "created_by" | "created_at" | "marker_user_id" | "leg_config" | "structure_stash" | "share_token" | "lineup_slug" | "players_notified_at"
  | "scores_corrected_at" | "rounds_reposted_at" | "organizer_scoring_groups" | "organizer_scoring_holders" | "alt_shot_scoring_started_at" | "scramble_min_drives" | "lowdown_team_size" | "scores_reset_at";

export type FeedPlayer = {
  id: string; display_name?: string | null; avatar_url?: string | null;
  /** exact: 18 holes when calculated, the number as entered when manual */
  ch: number | null; course_handicap?: number | null; course_handicap_source?: string | null;
  team: string | null; no_show: boolean; scores: (number | null)[];
  /** absent only on a feed from before 0261 / 0247 */
  plays_along?: boolean; start_hole?: number | null; tee_group?: number | null;
  putts?: (number | null)[]; fairways?: ("hit" | "miss" | "left" | "right" | null)[]; penalties?: (number | null)[]; sand?: (boolean | null)[];
};
export type FeedGame = {
  game_type: string; name?: string | null; course?: string | null; status?: string | null; course_par?: number | null; allowance_pct: number | null;
  team_score_mode: "best_ball" | "aggregate" | null; skins_mode?: string | null; trifecta_scoring?: string | null; stroke_basis?: string | null;
  teams?: unknown; holes_meta?: { n: number; par: number; si: number | null }[] | null; played_at?: string | null; ended_at?: string | null;
  scramble_mode?: string | null; scramble_handicap?: string | null; scramble_team_size?: number | null; scramble_allowance?: unknown;
  lowdown_count?: number | null; lowdown_mode?: string | null; lowdown_rotation?: boolean | null;
};
export type FeedPairing = { a: string | null; b: string | null };
export type FeedFoursome = { id: string; name: string; swap?: boolean; a: (string | null)[]; b: (string | null)[]; a_hcp?: number | null; b_hcp?: number | null };
export type FeedSideScore = { game_id?: string; foursome_id: string; side: "a" | "b"; hole_index: number; strokes: number | null };
export type LiveFeed = { game: FeedGame; players: FeedPlayer[]; pairings: FeedPairing[]; foursomes: FeedFoursome[]; alt_shot_scores?: FeedSideScore[];
  /** 0267: the server's clock, and when each group's last score reached it (null = none yet) */ as_of?: string; groups?: { tee_group: number | null; last_score_at: string | null }[] };
export type AppGame = { game: Game; players: Player[]; sideScores: AltShotScoreRow[] };

export function appPlayer(p: FeedPlayer): Player {
  const row: Filled<Omit<Player, NotPublicPlayer>> = {
    id: p.id, user_id: p.id,   // the feed names everybody, matchups included, by their row in this game
    display_name: p.display_name ?? "", avatar_url: p.avatar_url ?? null,
    // the feed's figure is already worked out from index, slope and rating (or is the organizer's own): lib/game-shape chBasis
    // takes it from there, and halves only a calculated one on nine holes
    handicap_index: null, rating: null, slope: null, nine: null, tee_name: null, course_handicap: p.ch ?? null, course_handicap_source: p.course_handicap_source === "manual" ? "manual" : "derived",
    scores: p.scores || [], putts: p.putts || [], fairways: p.fairways || [], penalties: p.penalties || [], sand: p.sand || [],
    team: p.team ?? null, no_show: !!p.no_show, plays_along: !!p.plays_along, tee_group: p.tee_group ?? null, start_hole: p.start_hole ?? null,
  };
  return { ...row, game_id: "" };
}

export function appGame(feed: LiveFeed): AppGame {
  const g = feed.game, ids = (xs: (string | null)[] | null | undefined) => (xs || []).filter((x): x is string => !!x);
  const teams = (Array.isArray(g.teams) ? g.teams : []).filter((t: { key?: string } | null) => !!t?.key) as { key: string; name: string }[];
  const foursomes = (feed.foursomes || []).map((f) => ({ id: f.id, name: f.name, swap: !!f.swap, a: ids(f.a), b: ids(f.b), a_hcp: f.a_hcp ?? null, b_hcp: f.b_hcp ?? null }));
  const row: Filled<Omit<Game, NotPublicGame>> = {
    name: g.name ?? "", course: g.course ?? "", course_par: g.course_par ?? null, holes_meta: g.holes_meta || [], ended_at: g.ended_at ?? null,
    game_type: g.game_type as Game["game_type"], status: g.status === "ended" ? "ended" : "active", allowance_pct: g.allowance_pct,
    team_score_mode: g.team_score_mode ?? null, skins_mode: (g.skins_mode ?? null) as never, trifecta_scoring: "match", stroke_basis: (g.stroke_basis ?? null) as never,
    // the feed sends [] for "none"; the app tells team from individual play by whether there is a list at all (shapeOf)
    teams: teams.length ? teams : null, foursomes: foursomes.length ? foursomes : null,
    pairings: (feed.pairings || []).filter((x) => x.a && x.b) as { a: string; b: string }[],
    scramble_mode: (g.scramble_mode ?? null) as never, scramble_handicap: (g.scramble_handicap ?? null) as never,
    scramble_team_size: (g.scramble_team_size ?? null) as never, scramble_allowance: (g.scramble_allowance ?? null) as never,
    lowdown_count: g.lowdown_count ?? null, lowdown_mode: (g.lowdown_mode ?? null) as never, lowdown_rotation: g.lowdown_rotation ?? null,
  };
  const { id, code, group_id, created_by, created_at } = { id: "live", code: "", group_id: null, created_by: "", created_at: "" };
  return {
    game: { ...row, id, code, group_id, created_by, created_at } as Game,
    players: (feed.players || []).map(appPlayer),
    sideScores: (feed.alt_shot_scores || []).map((s) => ({ foursome_id: s.foursome_id, side: s.side, hole_index: s.hole_index, strokes: s.strokes, game_id: "live" })) as unknown as AltShotScoreRow[],
  };
}
