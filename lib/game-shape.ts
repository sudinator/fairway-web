import { handicapReading } from "./round-rules";
import { shortNamer } from "./short-names";
// Pure game-shape + stroke logic. No React. Single source of truth for "what mode
// is this game", plus the stroke-dot basis that MUST match golf.ts scoring.
// Unit-tested in game-shape.test.ts.
import { applyAllowance, matchAllowance, matchStrokesFor, strokesReceived, allocateStrokes, courseHandicapExact, nineHandicapExact, trifectaSingles } from "./golf";
import { altShotTeamHandicap, altShotMatchStrokes } from "./alt-shot";
import { scrambleMatchStrokes, scrambleTeamHandicap, customAllowanceFor } from "./scramble";

/**
 * `alt_shot` is foursomes: 2v2 match play with ONE ball per side, partners alternating strokes.
 * Distinct from `fourball`, which is also 2v2 but with four balls and the better score counting.
 * The single ball is what drives everything else — a side has one score rather than two, and the
 * handicap allowance is 50% of the partners' combined Course Handicaps.
 */
export type GameType = "stableford" | "stroke" | "match" | "fourball" | "skins" | "trifecta" | "alt_shot" | "scramble" | "colosseum" | "lowdown";

/** Every game type, for exhaustiveness tests and for building pickers without hardcoding a list. */
export const GAME_TYPES: GameType[] = [
  "stableford", "stroke", "match", "fourball", "skins", "trifecta", "alt_shot", "scramble", "colosseum", "lowdown",
];
export type TeamDef = { key: string; name: string };
export type FoursomeDef = { id: string; name: string; a: string[]; b: string[]; swap?: boolean; a_first?: string | null; b_first?: string | null };
export type PairDef = { a: string; b: string };
export type ShapeGame = { game_type: GameType; teams?: TeamDef[] | null; foursomes?: FoursomeDef[] | null };
export type ShapePlayer = { id: string; user_id: string | null; team?: string | null; no_show?: boolean | null; plays_along?: boolean | null; course_handicap: number | null; handicap_index?: number | null; slope?: number | null; rating?: number | null };
export type DotGame = ShapeGame & {
  allowance_pct?: number | null;
  course_par: number | null;
  pairings: PairDef[];
  /** Holes in play. Optional: absent means 18, which is what every pre-nine caller assumes. */
  holes_meta?: { n: number; par: number; si: number | null }[] | null;
};

export const pkey = (p: { user_id: string | null; id: string }) => p.user_id ?? p.id;
/** 212.35: how a tied skins hole is settled — ONE reading of games.skins_mode ("split" = halved) for every team skins
 *  engine call (1:1 and 2 v 2). 1:1 skins used to ignore it and always carry. */
export const skinsTieOf = (game: { skins_mode?: string | null }): "carryover" | "halved" => (game.skins_mode === "split" ? "halved" : "carryover");

// ── Canonical game shape ─────────────────────────────────────────────────────
// shapeOf is the SINGLE place that decides "what mode is this game". Every other
// site reads these fields instead of re-inferring from teams/foursomes/pairings
// presence, so leftover or stashed structure can never change behavior. dotBasis
// is defined to EQUAL the scoring function's basis — keep these in lockstep:
//   absolute          → computeSkins / allocateStrokes  (stableford, stroke, individual skins)
//   relative_pair     → matchAllowance                  (singles & team match; 1:1 team skins / computeHeadToHeadSkins)
//   relative_foursome → fourballNets                    (four-ball, trifecta; 2v2 best-ball skins / computeTeamBestBallSkins)
//   absolute          → lib/colosseum                    (212.136: every pair of players is a match, net vs net off each
//                                                         player's OWN card — the Stableford basis, no pairings, no teams)
//   absolute          → lib/lowdown                      (212.141: own-ball teams, best N nets off each player's OWN card;
//                                                         teams stored as foursomes, like a scramble)
export type GameShape = {
  type: GameType;
  skinsStyle: "individual" | "team_11" | "team_2v2" | null;
  usesTeams: boolean;
  usesMatchups: boolean;
  usesFoursomes: boolean;
  dotBasis: "absolute" | "relative_pair" | "relative_foursome" | "alt_shot_side" | "scramble_team";
  view: "stableford" | "stroke" | "match" | "fourball" | "trifecta" | "alt_shot" | "scramble" | "colosseum" | "lowdown" | "skins_individual" | "skins_team_11" | "skins_team_2v2";
};
export function shapeOf(game: ShapeGame): GameShape {
  const gt = game.game_type;
  const teams2 = Array.isArray(game.teams) && game.teams.length === 2;
  const hasFour = Array.isArray(game.foursomes);
  const skinsStyle: GameShape["skinsStyle"] =
    gt !== "skins" ? null : !teams2 ? "individual" : hasFour ? "team_2v2" : "team_11";
  const usesFoursomes =
    gt === "fourball" || gt === "trifecta" || gt === "alt_shot" || gt === "scramble" || gt === "lowdown" || skinsStyle === "team_2v2";
  // The global Teams step applies when two named teams actually exist. New Four-Ball and
  // Alternate Shot games always have two global teams; legacy games without them retain
  // their historical local-foursome matchup structure for backward compatibility.
  const usesTeams =
    teams2 && (gt === "match" || gt === "fourball" || gt === "trifecta" || gt === "skins" || gt === "alt_shot"
      // 212.136: a Ryder Cup Colosseum has the Cup's two sides; only cross-side pairs are matches
      || gt === "colosseum"
      // 212.5: a Ryder Cup scramble has the Cup's two teams; its matches are built from groups, like four-ball
      || gt === "scramble"
      // 212.141: a Ryder Cup Lowdown — side A's team v side B's in every group, built like a Cup scramble
      || gt === "lowdown");
  const usesMatchups =
    gt === "match" || gt === "trifecta" || ((gt === "fourball" || gt === "alt_shot") && !teams2) || (gt === "skins" && skinsStyle !== "individual" && skinsStyle !== null)
    // 211.1: scramble teams (2–4 players each) are built in setup's Teams editor, which sits in the matchups slot —
    // except a Ryder Cup scramble (two teams), built in Groups like the other Cup team formats (212.5).
    || (gt === "scramble" && !teams2)
    // 212.141: Lowdown teams are built in the same Teams editor (the scramble builder), except a Ryder Cup Lowdown
    || (gt === "lowdown" && !teams2);
  const dotBasis: GameShape["dotBasis"] =
    gt === "match"
      ? "relative_pair"
      // Alternate shot is NOT relative_foursome. That basis gives each player strokes relative to
      // the foursome's lowest INDIVIDUAL handicap, which is four-ball's rule. Here the SIDE has one
      // handicap (50% of the partners combined) and strokes are the difference between SIDES.
      : gt === "alt_shot"
      ? "alt_shot_side"
      // Scramble (211.1): each TEAM has one handicap (USGA scramble allowances, lib/scramble), its strokes
      // allotted hole by hole by stroke index — per team, not relative to another side.
      : gt === "scramble"
      ? "scramble_team"
      : gt === "fourball" || gt === "trifecta"
      ? "relative_foursome"
      : gt === "skins"
      ? (skinsStyle === "team_2v2" ? "relative_foursome" : skinsStyle === "team_11" ? "relative_pair" : "absolute")
      : "absolute";
  const view: GameShape["view"] = gt === "skins" ? (`skins_${skinsStyle}` as GameShape["view"]) : gt;
  return { type: gt, skinsStyle, usesTeams, usesMatchups, usesFoursomes, dotBasis, view };
}

export const chBasis = (
  p: {
    handicap_index?: number | null; slope?: number | null; rating?: number | null; course_handicap: number | null;
    /**
     * "manual" means course_handicap was entered by the organizer as the authoritative COURSE
     * HANDICAP for this game — typically taken from GHIN — rather than derived from index, slope
     * and rating. It is used as given: no re-derivation, and NO nine-hole halving, because on a
     * nine the number entered IS the nine-hole figure. Allowance still applies, since that is a
     * property of the format and not of the player.
     */
    course_handicap_source?: "derived" | "manual" | null;
    /** 212.213: the rating, slope and par of the nine this game is played over (0271); absent = no nine-hole ratings, estimated */
    nine?: { rating: number; slope: number; par: number } | null;
  },
  coursePar: number | null | undefined,
  /**
   * Holes actually being played. Omit for 18 — every existing caller does, and omitting it keeps
   * today's behaviour exactly, which matters because this is the scoring engine.
   */
  holeCount?: number | null,
): number => {
  // A manual figure short-circuits the whole chain: it is already the course handicap for THIS
  // course and THIS number of holes. Halving it on a nine would be an adjustment to a number the
  // organizer entered deliberately, and the error is invisible in the result — the match simply
  // plays a stroke or two light.
  if (p.course_handicap_source === "manual" && p.course_handicap != null) return p.course_handicap;

  const exact =
    p.handicap_index != null && p.slope != null && p.rating != null && coursePar != null
      ? courseHandicapExact(p.handicap_index, p.slope, p.rating, coursePar)
      : null;
  const base = exact ?? p.course_handicap ?? 0;

  // 212.213 (owner, Dec 30: as GHIN does it): a nine is worked out from half the index and the rating, slope and par of the nine being
  // played, or estimated from the 18-hole numbers when the tee has none (lib/golf nineHandicapExact). With no index to work from, half
  // the stored figure. NOT rounded here: rounding belongs at the end of the chain, where a whole number is actually required.
  if (holeCount != null && holeCount > 0 && holeCount <= 9) return exact != null ? nineHandicapExact(p.handicap_index!, p.slope!, p.rating!, coursePar!, p.nine) : base / 2;
  return base;
};

/**
 * 212.76 (owner, Oct 30: "shouldn't the handicap be derived from one place for all calculations and displays?") — the ONE
 * accessor for a live player's course handicap, for every label, summary, line-up and balance, exactly the basis the
 * scoring uses (chBasis: the manual figure when set, else the index on the tee), rounded for display. A player row's
 * stored `course_handicap` is never read for display by anything else (ci/check_course_handicap_reads.py); it remains
 * the figure written as the round's snapshot when the game posts.
 */
export const courseHandicapOf = (p: Parameters<typeof chBasis>[0], coursePar: number | null | undefined, holeCount?: number | null): number | null => {
  const v = chBasisOrNull(p, coursePar, holeCount);
  return v == null ? null : Math.round(v);
};
/** Whether a live player has a course handicap at all (a manual figure, an index on the tee, or a stored figure). */
export const hasCourseHandicap = (p: Parameters<typeof chBasis>[0], coursePar: number | null | undefined): boolean => chBasisOrNull(p, coursePar) != null;

/**
 * 212.18: chBasis for STATISTICS — the same rule, but a player with no handicap at all (no manual figure, no index to
 * derive from, no stored course handicap) is "no handicap" (null), never 0. chBasis returns 0 there because a game
 * needs a figure for everyone; an analysis must not treat a player with no handicap as a scratch golfer.
 */
export const chBasisOrNull = (p: Parameters<typeof chBasis>[0], coursePar: number | null | undefined, holeCount?: number | null): number | null => {
  const has = (p.course_handicap_source === "manual" && p.course_handicap != null)
    || (p.handicap_index != null && p.slope != null && p.rating != null && coursePar != null)
    || p.course_handicap != null;
  return has ? chBasis(p, coursePar, holeCount) : null;
};

// 212.78: comparison-only equivalent index; never changes scoring or stored profiles.
type ComparisonPlayer = {
  handicap_index?: unknown; course_handicap?: unknown; course_handicap_source?: string | null;
  rating?: unknown; slope?: unknown;
};

/** Read numeric database values without turning null, blanks or booleans into scratch. */
export function comparisonNumber(value: unknown): number | null {
  return typeof value === "number" || typeof value === "string" ? handicapReading(value) : null;
}

/**
 * Keep the recap's existing 18-hole-only differential contract. Manual CH is authoritative:
 * invert the shared courseHandicapExact relationship using THIS game's saved tee data.
 * If that cannot be inverted, the comparison is unavailable; never substitute a stale index
 * for a manual override or assume zero. Without a numeric manual override use the recorded index.
 * Do not round the inferred index: the recap rounds the final comparison for display.
 */
export function gameComparisonIndex(player: ComparisonPlayer, coursePar: unknown, holeCount: number): number | null {
  if (holeCount !== 18) return null;
  const manual = comparisonNumber(player.course_handicap);
  if (player.course_handicap_source === "manual" && manual != null) {
    const rating = comparisonNumber(player.rating), slope = comparisonNumber(player.slope), par = comparisonNumber(coursePar);
    if (rating == null || rating <= 0 || slope == null || slope <= 0 || par == null || par <= 0) return null;
    const index = (manual - (rating - par)) * 113 / slope;
    return Number.isFinite(index) ? index : null;
  }
  return comparisonNumber(player.handicap_index);
}

// Orange stroke dots a player RECEIVES on a hole. This MUST match the basis the
// game's net scoring uses, so the dots can never disagree with the result:
//   • match           — relative to the opponent (lower of the pair plays scratch)
//   • fourball / trifecta — relative to the lowest playing handicap in the foursome
//     (fourballNets), i.e. the low player plays off scratch
//   • everything else (stableford, stroke, 1:1 skins) — full playing handicap
// "Playing handicap" = course handicap with the allowance % applied. Posting a
// round to a handicap record still uses the full playing handicap (handled

/**
 * Strokes a player receives on the hole with stroke index `si`, allocated by RANK across the holes
 * actually in play.
 *
 * Uses allocateStrokes rather than the `si <= ch % 18` form, because that form hardcodes 18 and a
 * nine-hole game holds only half the indexes — it would match si <= ch and hand out roughly half
 * the strokes owed. Ranking is also immune to duplicate, missing or out-of-range indexes.
 */
/** The game's holes in the allocator's shape, or null when it carries none. */
function allocHoles(game: DotGame) {
  const meta = game.holes_meta;
  return Array.isArray(meta) && meta.length
    ? meta.map((m) => ({ hole_number: m.n, stroke_index: m.si }))
    : null;
}

function recvByRank(game: DotGame, si: number | null, ch: number): number {
  if (si == null) return 0;
  const meta = game.holes_meta;
  // No hole list (older callers, hand-built DotGames in tests): fall back to the 18-hole form,
  // which is correct for a full round and is what those callers have always used.
  if (!Array.isArray(meta) || meta.length === 0) return strokesReceived(si, ch);
  const alloc = allocateStrokes(
    meta.map((m) => ({ hole_number: m.n, stroke_index: m.si })),
    ch,
  );
  // Find the hole carrying this stroke index. Duplicate indexes would be a data fault; the first
  // match is taken, matching the ranking order allocateStrokes itself used.
  const hole = meta.find((m) => m.si === si);
  return hole ? alloc[hole.n] ?? 0 : 0;
}

// elsewhere) — that is intentionally different from the live match relativity.

/**
 * THE side handicaps for an alternate shot foursome — the only place they are computed.
 *
 * Each side is its two players' course handicaps COMBINED, with the game's allowance applied to the
 * combined figure exactly once, kept exact. Not per player: applyAllowance rounds, and summing two
 * rounded halves loses a stroke (20 and 8 give 14; 10 and 5 give 8 via JS rounding 2.5 up — a
 * difference of 6 where exact gives 6.5 -> 7).
 *
 * Every consumer — the scorecard dots, the Strokes panel, anything future — must call this. Two
 * screens disagreeing about strokes has caused a wrong hole result once already; two screens cannot
 * disagree about a number only one function produces.
 *
 * Returns null side values when a player is missing or has no handicap: a side difference is not
 * computable from half a pairing, and the CALLER must therefore pass every player in the game, not
 * a display-filtered subset.
 */
export function altShotSides(
  game: ShapeGame & { course_par?: number | null; holes_meta?: { n: number }[] | null; allowance_pct?: number | null },
  allPlayers: ShapePlayer[],
  foursome: { a?: string[] | null; b?: string[] | null },
): { aCh: number | null; bCh: number | null; receiving: "a" | "b" | null; strokes: number } {
  const allowance = game.allowance_pct ?? 100;
  const chOf = (uid: string) => {
    const q = allPlayers.find((x) => pkey(x) === uid);
    return q ? chBasis(q, game.course_par, game.holes_meta?.length) : null;
  };
  const sideCh = (ids: string[] | null | undefined) => {
    if (!Array.isArray(ids) || ids.length !== 2) return null;
    const vals = ids.map(chOf);
    if (vals.some((v) => v == null)) return null;
    const combined = (vals as number[]).reduce((a, b) => a + b, 0);
    return (combined * allowance) / 100;
  };
  const aCh = sideCh(foursome.a);
  const bCh = sideCh(foursome.b);
  if (aCh == null || bCh == null) return { aCh, bCh, receiving: null, strokes: 0 };
  const match = altShotMatchStrokes(aCh, bCh);
  return { aCh, bCh, receiving: match.receiving, strokes: match.strokes };
}

export function dotStrokes(
  game: DotGame,
  p: ShapePlayer,
  si: number | null,
  allPlayers: ShapePlayer[],
): number {
  const allowance = game.allowance_pct ?? 100;
  const mine = applyAllowance(chBasis(p, game.course_par, game.holes_meta?.length), allowance);
  const key = pkey(p);
  const basis = shapeOf(game).dotBasis;
  // 212.223: whoever plays along is in no match and on no team: his own handicap, never off somebody, never a team's (he had none in a
  // scramble or alternate shot, and a four-ball's colours took strokes off the low player)
  if (p.plays_along) return recvByRank(game, si, mine);

  // Relative to the paired opponent (lower of the pair plays scratch):
  // singles & team match, and 1:1 team skins (matches matchAllowance scoring).
  if (basis === "relative_pair") {
    const pr = (game.pairings || []).find((x) => x.a === key || x.b === key);
    if (pr) {
      const oppId = pr.a === key ? pr.b : pr.a;
      const opp = allPlayers.find((x) => pkey(x) === oppId);
      const { a } = matchAllowance(chBasis(p, game.course_par, game.holes_meta?.length), opp ? chBasis(opp, game.course_par, game.holes_meta?.length) : null, allowance);
      return matchStrokesFor(a, si, allocHoles(game));
    }
    return matchStrokesFor(mine, si, allocHoles(game));
  }

  // SCRAMBLE (211.1). One ball per TEAM, so the team has one handicap (USGA scramble allowances) and its strokes
  // fall on the holes its stroke index gives — every player on the team shows the same dots.
  if (basis === "scramble_team") {
    // 212.6: the engine's own allocation (lib/golf allocateStrokes, as the leaderboard uses) — signed, so a PLUS team
    // gives strokes back on the easiest holes (matchStrokesFor only gives, so a plus team's card showed none).
    const total = scrambleTeamStrokesFor(game, allPlayers, key);   // 212.223: in a match, strokes off the lower team
    if (total == null || si == null) return 0;
    const holes = allocHoles(game);
    if (!holes) return 0;
    const alloc = allocateStrokes(holes as never, total);
    const hole = holes.find((h) => h.stroke_index === si);
    return hole ? alloc[hole.hole_number] || 0 : 0;
  }

  // ALTERNATE SHOT. One ball per side, so the SIDE has one handicap — 50% of the two partners'
  // combined — and strokes are the difference between the two sides, the lower playing scratch.
  // Both partners receive the same dots: the dot means "this SIDE gets a stroke here".
  if (basis === "alt_shot_side") {
    const fs = (game.foursomes || []).find((f) => [...f.a, ...f.b].includes(key));
    if (!fs) return 0;
    // ONE source: altShotSides is the only place side handicaps are computed. The inline version
    // that lived here was one of TWO — the Strokes panel had another — and two implementations of
    // one rule feeding two screens is the exact pattern behind five bugs this week.
    const mineIsA = fs.a.includes(key);
    const { receiving, strokes } = altShotSides(game, allPlayers, fs);
    if (receiving == null || strokes <= 0) return 0;
    const iReceive = (receiving === "a" && mineIsA) || (receiving === "b" && !mineIsA);
    return iReceive ? matchStrokesFor(strokes, si, allocHoles(game)) : 0;
  }

  // Relative to the foursome's lowest playing handicap (low plays scratch):
  // four-ball, trifecta, 2v2 best-ball skins (matches fourballNets scoring).
  if (basis === "relative_foursome") {
    const fs = (game.foursomes || []).find((f) => [...f.a, ...f.b].includes(key));
    let group = allPlayers;
    if (fs) {
      const ids = new Set([...fs.a, ...fs.b]);
      group = allPlayers.filter((x) => ids.has(pkey(x)));
    }
    const active = group.filter((x) => !x.no_show && !x.plays_along);
    const ref = active.length ? active : group;
    const low = Math.min(...ref.map((x) => applyAllowance(chBasis(x, game.course_par, game.holes_meta?.length), allowance)));
    return matchStrokesFor(Math.max(0, mine - low), si, allocHoles(game));
  }

  // Full playing handicap: stableford, stroke, individual skins.
  return recvByRank(game, si, mine);
}

// Full COURSE handicap for an INDIVIDUAL competition (e.g. the Group-results low-net /
// Stableford side game): each player's own strokes vs the course at 100% (no match
// allowance, no relative subtraction), regardless of the game's format. This is the
// "course hcp" / blue-dot basis; the match's own allowance %% lives only in dotStrokes.
/**
 * Strokes on the COURSE-HANDICAP basis: the side games, posting, and Stableford points.
 *
 * The game's allowance applies here. This hardcoded 100%, so on any game with an allowance below
 * full the dots disagreed with the points they were meant to explain: a Stableford at 85% off a
 * course handicap of 12 scored 10 strokes (lib/player-scoring.playerHoles allowances correctly) but
 * drew 12 dots. Reported on staging game 328330. The bug predates manual handicaps and affects
 * every allowanced game; entering a round number simply made the mismatch legible.
 */
export function fullStrokes(game: DotGame, p: ShapePlayer, si: number | null): number {
  return recvByRank(
    game,
    si,
    applyAllowance(chBasis(p, game.course_par, game.holes_meta?.length), game.allowance_pct ?? 100),
  );
}

// ---------------------------------------------------------------------------------------------
// STROKE SETS — the single source for every stroke dot the app draws (185.0).
//
// A player can be receiving strokes on more than one basis at once. A Trifecta is the extreme:
// the singles are 1-v-1 (strokes off the OPPONENT), the team leg is four-ball (off the FOURSOME'S
// LOWEST), and the full course handicap still drives side games and posting — three different
// numbers on the same hole for the same player. Before 185.0 the card drew the team-leg basis and
// the course handicap and showed the singles basis NOWHERE, even though two of the three points
// are decided by it.
//
// Every surface renders from this function, so a dot cannot exist without a basis and a label, and
// the same basis is the same colour everywhere. `dotStrokes`/`fullStrokes` remain for callers that
// only need one number; both are expressible through this.
export type StrokeBasisKey = "course" | "opponent" | "group_low" | "alt_side" | "team";
export type StrokeSet = {
  key: StrokeBasisKey;
  /** Strokes this player RECEIVES on this hole under this basis. */
  strokes: number;
  /** Strokes this player GIVES on this hole (pair bases only; the lower handicap plays scratch). */
  gives: number;
  /** Human label naming the basis — "v Michael", "off Karan", "course hcp". Never empty. */
  label: string;
};

// Labels name people by the one shortening rule (lib/short-names): first name unless it collides
// among `all` — three Amits read "Amit S", "Amit B", "Amit Shah", not "Amit" three times.
const nameOf = (p: ShapePlayer | undefined, fallback = "opponent", all: ShapePlayer[] = []): string => {
  const n = (p as { display_name?: string | null } | undefined)?.display_name;
  if (!n) return fallback;
  return shortNamer(all as unknown as { display_name?: string | null }[])(n, fallback);
};

/** Strokes between two players on one hole, pair basis (lower plays scratch). */
function pairStrokes(game: DotGame, me: ShapePlayer, opp: ShapePlayer | undefined, si: number | null) {
  const allowance = game.allowance_pct ?? 100;
  const { a, b } = matchAllowance(
    chBasis(me, game.course_par, game.holes_meta?.length),
    opp ? chBasis(opp, game.course_par, game.holes_meta?.length) : null,
    allowance,
  );
  const holes = allocHoles(game);
  return { strokes: matchStrokesFor(a, si, holes), gives: matchStrokesFor(b, si, holes) };
}

/** Strokes off the foursome's lowest playing handicap on one hole (four-ball rule). */
function groupLowStrokes(game: DotGame, me: ShapePlayer, allPlayers: ShapePlayer[], si: number | null) {
  const allowance = game.allowance_pct ?? 100;
  const key = pkey(me);
  const fs = (game.foursomes || []).find((f) => [...f.a, ...f.b].includes(key));
  let group = allPlayers;
  if (fs) {
    const ids = new Set([...fs.a, ...fs.b]);
    group = allPlayers.filter((x) => ids.has(pkey(x)));
  }
  const active = group.filter((x) => !x.no_show && !x.plays_along);
  const ref = active.length ? active : group;
  const mine = applyAllowance(chBasis(me, game.course_par, game.holes_meta?.length), allowance);
  let lowP = ref[0];
  let low = Infinity;
  for (const x of ref) {
    const v = applyAllowance(chBasis(x, game.course_par, game.holes_meta?.length), allowance);
    if (v < low) { low = v; lowP = x; }
  }
  return {
    strokes: matchStrokesFor(Math.max(0, mine - low), si, allocHoles(game)),
    lowName: nameOf(lowP, "low", group),
  };
}

/** 212.202: the players this player has a 1 v 1 match against, in match order — two for the lone player of a Trifecta 2 v 1
 *  and for a singles player with a second match. Empty in formats without 1 v 1 matches. */
export function opponentsOf(game: DotGame, p: ShapePlayer, allPlayers: ShapePlayer[]): ShapePlayer[] {
  const key = pkey(p);
  const pairs: [string, string][] = game.game_type === "trifecta"
    ? (game.foursomes || []).filter((f) => [...f.a, ...f.b].includes(key)).flatMap((f) => trifectaSingles(f.a, f.b, !!(f as { swap?: boolean }).swap))
    : game.game_type === "match" || shapeOf(game).skinsStyle === "team_11"   // 212.223: 1 v 1 team skins is scored off the opponent too; its card drew only course-handicap dots
      ? (game.pairings || []).map((x) => [x.a, x.b] as [string, string]) : [];
  return pairs.filter(([a, b]) => a === key || b === key).map(([a, b]) => allPlayers.find((x) => pkey(x) === (a === key ? b : a))).filter((x): x is ShapePlayer => !!x);
}

/**
 * 212.223 (owner): what each stroke mark is called in a card's KEY — one wording for the group card, your own card and the live page.
 * `label` is the set's own label ("v Michael", "off Karan"); its name is added where the card is one player's.
 */
export function strokeKeyLabel(key: string, allowancePct: number | null | undefined, label?: string | null): string {
  const name = (label || "").replace(/^(v|off) /, ""), who = name && name !== label && name !== "opponent" ? ` (${name})` : "", pct = allowancePct ?? 100;
  // owner, Jan 1: the triangle is one thing in every match, singles, a Trifecta's 1 v 1, alternate shot and team v team scramble alike.
  // Only a scramble on one leaderboard has no opponent: "team strokes".
  if (key.startsWith("opponent")) return `vs opponent${who}`;
  if (key === "group_low") return `off the low handicap${who}`;
  if (key === "alt_side") return "vs opponent";
  if (key === "team") return label === "vs opponent" ? label : "team strokes";
  return pct === 100 ? "course handicap" : `course handicap (${pct}%)`;
}

/**
 * Every stroke set in play for this player on this hole, match-relevant bases first and the
 * course handicap last. Sets with no strokes are still returned so a surface can render a
 * consistent legend; callers filter on `strokes`/`gives` when drawing.
 */
export function strokeSets(
  game: DotGame,
  p: ShapePlayer,
  si: number | null,
  allPlayers: ShapePlayer[],
  /** 212.202: which opponent the "v opponent" set is for, when a player has two; left out = the first */
  opponentKey?: string,
): StrokeSet[] {
  const basis = shapeOf(game).dotBasis;
  const key = pkey(p);
  const course: StrokeSet = { key: "course", strokes: fullStrokes(game, p, si), gives: 0, label: "course hcp" };
  if (p.plays_along) return [course];   // in every format (212.202, 212.223)

  // Alternate shot: one ball per side, so there is no individual score to give a course-handicap
  // dot any meaning here. The side handicap is a pair basis with SIDES instead of players.
  // 212.1: a scramble's ONLY strokes are the team's (USGA allowance or agreed) — nobody plays their own ball, so a
  // player's own course handicap is meaningless here. Without this case the default below drew the first player's
  // personal strokes on the team's row (a 12 handicap showed a stroke on every hole and two on some).
  if (basis === "scramble_team") {
    const n = dotStrokes(game, p, si, allPlayers);   // signed: negative = a plus team gives a stroke back here
    return [{ key: "team", strokes: Math.max(0, n), gives: Math.max(0, -n), label: (game as { scramble_mode?: string | null }).scramble_mode === "match" ? "vs opponent" : "team strokes" }];
  }
  // 212.202: somebody playing along in a match format has no match, so no strokes "v opponent" or "off the low" — only his own
  if (basis === "alt_shot_side") {
    return [{ key: "alt_side", strokes: dotStrokes(game, p, si, allPlayers), gives: 0, label: "vs opponent" }];
  }

  if (basis === "relative_pair") {
    const opps = opponentsOf(game, p, allPlayers), opp = opps.find((x) => pkey(x) === opponentKey) ?? opps[0];
    // NO OPPONENT, no 1-v-1. A player with no matchup yet — a solo round, or anyone before the
    // pairings are set — was being shown a triangle labelled "v opponent" for a match that does not
    // exist, computed against a null handicap. Their only real basis is their course handicap.
    if (!opp) return [course];
    const { strokes, gives } = pairStrokes(game, p, opp, si);
    return [{ key: "opponent", strokes, gives, label: `v ${nameOf(opp, "opponent", allPlayers)}` }, course];
  }

  if (basis === "relative_foursome") {
    // Same rule for the group bases: with nobody else in the foursome there is no low ball to play
    // off, so the only meaningful basis is the player's own course handicap.
    const fsFor = (game.foursomes || []).find((f) => [...f.a, ...f.b].includes(key));
    const others = fsFor ? [...fsFor.a, ...fsFor.b].filter((x) => x !== key) : allPlayers.filter((x) => pkey(x) !== key).map(pkey);
    if (!others.length) return [course];
    const { strokes, lowName } = groupLowStrokes(game, p, allPlayers, si);
    const teamLeg: StrokeSet = { key: "group_low", strokes, gives: 0, label: `off ${lowName}` };
    // A TRIFECTA also has a 1-v-1 single inside the same foursome, scored off the OPPONENT.
    if (game.game_type === "trifecta") {
      const opps = opponentsOf(game, p, allPlayers), opp = opps.find((x) => pkey(x) === opponentKey) ?? opps[0];
      const { strokes: sStrokes, gives } = pairStrokes(game, p, opp, si);
      return [{ key: "opponent", strokes: sStrokes, gives, label: `v ${nameOf(opp, "opponent", allPlayers)}` }, teamLeg, course];
    }
    return [teamLeg, course];
  }

  // Stableford, stroke play, individual skins: the course handicap IS the scoring basis.
  return [course];
}

/**
 * A scramble team's handicap (211.1) — the team holding `key`, from its players' unrounded course handicaps and the
 * USGA allowances (lib/scramble); 0 for a gross game; null if the player isn't on a team of 2–4. The ONE place a
 * scramble team handicap is worked out from a game, for the scorecard, the leaderboard and the recap.
 */
export function scrambleTeamHandicapFor(game: DotGame & { scramble_handicap?: string | null; scramble_team_size?: number | null; scramble_allowance?: unknown }, allPlayers: ShapePlayer[], key: string): number | null {
  const f = (game.foursomes || []).find((x) => [...x.a, ...x.b].includes(key));
  if (!f) return null;
  const side = f.a.includes(key) ? "a" : "b";
  const method = scrambleMethodOf(game);
  if (method === "gross") return 0;                                   // legacy games created with gross: scratch
  if (method === "agreed") {                                          // 211.9: entered by the organizer; blank = scratch
    const entered = (f as { a_hcp?: unknown; b_hcp?: unknown })[side === "a" ? "a_hcp" : "b_hcp"];
    return typeof entered === "number" && Number.isFinite(entered) ? entered : 0;
  }
  const members = (side === "a" ? f.a : f.b).map((k) => allPlayers.find((x) => pkey(x) === k)).filter((x): x is ShapePlayer => !!x);
  const th = scrambleTeamHandicap(members.map((m) => chBasis(m, game.course_par, game.holes_meta?.length)), false, customAllowanceFor(game.scramble_allowance, members.length));
  return th ? th.total : null;
}

/** 212.223: the strokes a scramble team PLAYS with — its full handicap on a leaderboard, the difference in a match. */
export function scrambleTeamStrokesFor(game: Parameters<typeof scrambleTeamHandicapFor>[0] & { scramble_mode?: string | null }, allPlayers: ShapePlayer[], key: string): number | null {
  const own = scrambleTeamHandicapFor(game, allPlayers, key), f = (game.foursomes || []).find((x) => [...x.a, ...x.b].includes(key));
  if (own == null || !f || game.scramble_mode !== "match" || !f.a.length || !f.b.length) return own;
  const other = scrambleTeamHandicapFor(game, allPlayers, f.a.includes(key) ? f.b[0] : f.a[0]) ?? 0;
  return scrambleMatchStrokes(own, other).a;
}

/** 211.9: the method a scramble game uses — captains only always uses agreed handicaps. */
export function scrambleMethodOf(game: { scramble_handicap?: string | null; scramble_team_size?: number | null }): "usga" | "agreed" | "gross" {
  if (game.scramble_team_size === 1) return "agreed";
  return game.scramble_handicap === "agreed" ? "agreed" : game.scramble_handicap === "gross" ? "gross" : "usga";
}

/** Null-aware, finite statistics input gate; allocation and handicap arithmetic stay in the existing helpers. */
export function statisticalCourseHandicap(p: Parameters<typeof chBasis>[0], par: number | null | undefined, holes?: number): number | null {
  const stored = comparisonNumber(p.course_handicap), index = comparisonNumber(p.handicap_index), slope = comparisonNumber(p.slope), rating = comparisonNumber(p.rating), coursePar = comparisonNumber(par);
  const derived = index != null && slope != null && slope > 0 && rating != null && rating > 0 && coursePar != null && coursePar > 0;
  const value = chBasisOrNull({ ...p, course_handicap: stored, handicap_index: derived ? index : null, slope: derived ? slope : null, rating: derived ? rating : null }, coursePar, holes);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Historical ROUND snapshots already carry their played-hole basis, including nine-hole rounds. */
export function roundHandicapBasis(round: Partial<{ course_handicap: number | null; course_handicap_source: "manual" | "derived" | null; handicap_index: number | null; rating: number | null; slope: number | null; course_par: number | null }>): number | null {
  const stored = comparisonNumber(round.course_handicap);
  if (stored != null) return stored;
  const value = statisticalCourseHandicap({ ...round, course_handicap: null }, round.course_par);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
