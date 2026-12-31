import { typedForGame } from "./typed-for-game";
import { courseHandicap } from "./golf";
import { GAME_TYPES, type GameType } from "./game-shape";
import { flightForIndex, type FlightBand } from "./flights";
import { GP_STATE_DEFAULTS } from "./game-utils";
import { resolveCreateGameTee, type TeeOption } from "./game-tee-assignment";

// Pure game-creation logic extracted verbatim from CreateGame (tournaments.tsx). Builds the games
// insert payload, the initial game_players rows, and the split-skins field-size check — all pure
// functions of the setup state, so a future team-formats feature can reuse them.

/**
 * The game types the create flow offers. Derived from GameType rather than restated: it used to be
 * a second copy of the same union, so adding a format meant editing two lists with nothing to
 * catch you if you edited only one.
 */
export type GameTypeOpt = GameType;

export type GamePayloadOpts = {
  code: string;
  activeGroupId: string;
  name: string;                      // raw name field (may be blank -> auto name)
  courseName: string;                // pickedFav.name
  courseHoles: any[];                // pickedFav.holes
  teeYardages: (number | null)[] | null | undefined; // tee?.yardages
  coursePar: number | null;
  matchDate: string;                 // YYYY-MM-DD
  allowancePct: number;
  gameType: GameTypeOpt;
  teamMode: boolean;
  team1: string;
  team2: string;
  /** 209.4: colours chosen with the names (palette keys), saved on the teams. */
  teamColors?: [string | null, string | null];
  skinsTeamStyle: string;            // "head_to_head" | "best_ball"
  teamScoreMode: string;
  strokeBasis: string;
  skinsMode: string;
  flightsSupported: boolean;
  flightMode: string;                // "off" | "oneoff" | ...
  flightBands: FlightBand[] | null;
  // Games launched from a Ryder Cup session start with every optional side
  // contest off. Standalone games omit this flag and keep historical defaults.
  sideContestsEnabled?: boolean;
  /** 211.1: scramble — team size 2–4, handicap USGA allowance or gross, optional drive requirement; the mode
   *  (one leaderboard or team v team) follows the family it was created under. */
  scramble?: { cupTeams?: boolean; teamSize: 1 | 2 | 3 | 4 | null;   // 212.0: 1 = captains only; null = teams made in setup (any mix of 2–4)
 handicap: "usga" | "gross" | "agreed"; minDrives: number | null; mode: "field" | "match"; allowance?: Record<string, number[]> | null };
  /** 212.141: the Lowdown — scores that count, stroke (one leaderboard) or match play, the sit-out rotation, the team
   *  size the builder aims for; cupTeams = a Ryder Cup session (side A's team v side B's in every group). */
  lowdown?: { cupTeams?: boolean; count: number; mode: "stroke" | "match"; rotation: boolean; teamSize: number };
};

// The auto-name label for a game type.
export function gameTypeLabel(gameType: GameTypeOpt): string {
  return gameType === "lowdown" ? "Lowdown" : gameType === "colosseum" ? "Colosseum" : gameType === "scramble" ? "Scramble" : gameType === "alt_shot" ? "Alternate Shot" : gameType === "match" ? "Match Play" : gameType === "fourball" ? "Four-Ball" : gameType === "skins" ? "Skins" : gameType === "trifecta" ? "Trifecta" : gameType === "stroke" ? "Stroke Play" : "Stableford";
}

// The automatic game name, "Format / Course / Date", used when the organizer leaves the name blank.
// TZ-safe date label (noon avoids offset rollover).
export function autoGameName(gameType: GameTypeOpt, courseName: string, matchDate: string): string {
  const dateLabel = new Date(String(matchDate).slice(0, 10) + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return `${gameTypeLabel(gameType)} / ${courseName} / ${dateLabel}`;
}

/**
 * 208.5 / 212.23: after the date, course or FORMAT changes, the name a game should now have — or null to leave it alone.
 * Only an AUTOMATIC name is rebuilt: "Format / <current course> / <a date>". The date part is matched by
 * shape, not exact wording, because dates are written differently on differently set-up phones. A name
 * the organizer typed is never touched.
 */
export function refreshedAutoName(game: { name?: string | null; game_type: string; course?: string | null; played_at?: string | null },
                                  change: { date?: string; course?: string; gameType?: string }): string | null {
  const name = (game.name || "").trim();
  // 212.23 (owner): the FORMAT is part of the automatic name too — and a name already left behind by an earlier
  // format change ("Stableford / …" on a stroke play game) is still recognised as automatic, so it's repaired.
  const label = GAME_TYPES.map((t) => gameTypeLabel(t as GameTypeOpt)).find((l) => name.startsWith(`${l} / ${game.course || ""} / `));
  if (!label) return null;
  const datePart = name.slice(`${label} / ${game.course || ""} / `.length);
  if (!datePart || datePart.includes(" / ") || !/\d/.test(datePart)) return null;
  const date = change.date || String(game.played_at || "").slice(0, 10);
  if (!date) return null;
  const next = autoGameName((change.gameType ?? game.game_type) as GameTypeOpt, change.course ?? game.course ?? "", date);
  return next === name ? null : next;
}

// The games-table insert payload (everything except server-side defaults).
export function buildGamePayload(o: GamePayloadOpts) {
  const autoName = autoGameName(o.gameType, o.courseName, o.matchDate);
  const holesMeta = o.courseHoles.map((h: any, i: number) => ({
    n: h.n,
    par: h.par,
    si: h.si,
    yards: o.teeYardages?.[i] ?? null,
  }));
  return {
    code: o.code,
    group_id: o.activeGroupId,
    name: o.name.trim() || autoName,
    course: o.courseName,
    course_par: o.coursePar,
    played_at: o.matchDate,
    allowance_pct: o.allowancePct,
    holes_meta: holesMeta,
    game_type: o.gameType,
    pairings: [],
    teams:
      ((o.gameType === "match" || o.gameType === "skins" || o.gameType === "colosseum") && o.teamMode) || o.gameType === "fourball" || o.gameType === "alt_shot" || o.gameType === "trifecta"
        || (o.gameType === "scramble" && !!o.scramble?.cupTeams)   // 212.3: a Ryder Cup scramble keeps the Cup's two teams
        || (o.gameType === "lowdown" && !!o.lowdown?.cupTeams)     // 212.141: so does a Ryder Cup Lowdown
        ? [
            { key: "A", name: o.team1.trim() || "Team 1", ...(o.teamColors?.[0] ? { color: o.teamColors[0] } : {}) },
            { key: "B", name: o.team2.trim() || "Team 2", ...(o.teamColors?.[1] ? { color: o.teamColors[1] } : {}) },
          ]
        : null,
    foursomes: o.gameType === "fourball" || o.gameType === "trifecta" || o.gameType === "alt_shot" || o.gameType === "scramble" || o.gameType === "lowdown" || (o.gameType === "skins" && o.teamMode && o.skinsTeamStyle === "best_ball") ? [] : null,
    team_score_mode: o.gameType === "trifecta" || o.gameType === "fourball" || (o.gameType === "skins" && o.teamMode && o.skinsTeamStyle === "best_ball") ? o.teamScoreMode : "best_ball",
    trifecta_scoring: o.gameType === "trifecta" ? "match" : null, // one Trifecta rule (183.0)
    stroke_basis: o.gameType === "stroke" ? o.strokeBasis : null,
    skins_mode: o.gameType === "skins" ? o.skinsMode : null,
    // 212.136: a Colosseum has no six-hole segments (every hole is already 28 matches); side contests stay available.
    // 212.141: nor does a Lowdown (the team result is the game; segments are individual sixes).
    leg_config: o.gameType === "alt_shot" || o.gameType === "scramble" || o.gameType === "colosseum" || o.gameType === "lowdown" || o.sideContestsEnabled === false ? { scheme: "none", metric: "net", points: {} } : undefined,
    // 211.1: scramble settings (null for every other format)
    ...(o.gameType === "scramble" ? {
      scramble_team_size: o.scramble?.teamSize ?? null, scramble_handicap: o.scramble?.handicap ?? "usga",
      scramble_min_drives: o.scramble?.minDrives ?? null, scramble_mode: o.scramble?.mode ?? "field", scramble_allowance: o.scramble?.allowance ?? null,
    } : {}),
    // 212.141: the Lowdown's settings (null for every other format)
    ...(o.gameType === "lowdown" ? {
      lowdown_count: o.lowdown?.count ?? 2, lowdown_mode: o.lowdown?.cupTeams ? "match" : (o.lowdown?.mode ?? "stroke"),
      lowdown_rotation: o.lowdown?.rotation ?? true, lowdown_team_size: o.lowdown?.teamSize ?? 3,
    } : {}),
    flight_mode: o.flightsSupported ? o.flightMode : "off",
    flights: o.flightMode === "oneoff" && o.flightsSupported ? o.flightBands : null,
  };
}

/**
 * 212.38 (one-step creation, phase 1) — rules the Create SCREEN used to hold inline, moved here VERBATIM so what Create
 * saves can be pinned by a test (lib/create-behaviour.test) and reused by the one-step flow. No behaviour change.
 *
 * The handicap allowance a format starts at when it is chosen. Alternate shot is 50% of the partners' COMBINED course
 * handicaps — one ball in play, so half the strokes. Four-ball is match play: 90%, USGA Appendix C (212.215, owner,
 * Dec 31; it was 85%, the figure for four-ball STROKE play). A trifecta is that four-ball plus two singles off one card: 90% too (212.216, owner:
 * "yes 90% default works for Trifecta"). Everything else 100%.
 * The one place these figures live: Create, a Ryder Cup session's game and Manage Game's format change all read them here.
 */
export function defaultAllowanceFor(gameType: GameTypeOpt): number {
  // 212.141: a Lowdown's default is set from its scores-that-count and team size (lib/lowdown lowdownDefaultAllowance);
  // 90 here is its starting point — best 2 of 3, the Create screen's default.
  return gameType === "alt_shot" ? 50 : gameType === "fourball" || gameType === "trifecta" || gameType === "lowdown" ? 90 : 100;
}

/** 212.141: the Lowdown settings Create saves (undefined for every other format). */
export function lowdownCreateSettings(i: { gameType: GameTypeOpt; cupSize: number | null; count: number; mode: "stroke" | "match"; rotation: boolean; teamSize: number }): GamePayloadOpts["lowdown"] {
  return i.gameType === "lowdown" ? { cupTeams: !!i.cupSize, count: i.count, mode: i.cupSize ? "match" : i.mode, rotation: i.rotation, teamSize: i.cupSize ?? i.teamSize } : undefined;
}

/** The scramble settings Create saves (null for every other format) — moved verbatim from the Create screen. */
export function scrambleCreateSettings(i: {
  gameType: GameTypeOpt; cupScrambleSize: 2 | 3 | 4 | null; scrambleTeamSize: 1 | 2 | 3 | 4;
  scrambleHandicap: "usga" | "gross" | "agreed"; scrambleMinDrives: number | null;
  scrambleAllowance: NonNullable<GamePayloadOpts["scramble"]>["allowance"];
  /** 212.142: team v team (two teams) — was "under Match play" (fmtFamily) before both formats moved there */
  versus: boolean;
}): GamePayloadOpts["scramble"] {
  return i.gameType === "scramble" ? {
    cupTeams: !!i.cupScrambleSize, teamSize: i.cupScrambleSize ?? (i.scrambleTeamSize === 1 ? 1 : null),
    handicap: i.scrambleTeamSize === 1 && !i.cupScrambleSize ? "agreed" : i.scrambleHandicap, minDrives: i.scrambleMinDrives,
    mode: i.cupScrambleSize || i.versus ? "match" : "field", allowance: i.scrambleHandicap === "usga" ? i.scrambleAllowance : null,
  } : undefined;
}

// Split skins stays simple only in a small field (organizer is steered to teams or 1:1 beyond 4).
export function splitSkinsTooBig(gameType: GameTypeOpt, teamMode: boolean, skinsMode: string, fieldCount: number): boolean {
  return gameType === "skins" && !teamMode && skinsMode === "split" && fieldCount > 4;
}

export type PostCreateDestination = {
  roomTab: "play" | "setup";
  setupTab?: "overview" | "details" | "players" | "format" | "teams" | "matchups" | "groups" | "review";
};

// Lean Create owns only the core game. Formats that need persisted structure hand off
// directly to the relevant Manage Game section after the game/player rows exist.
export function postCreateDestination(gameType: GameTypeOpt, teamMode: boolean): PostCreateDestination {
  if (gameType === "stableford" || gameType === "stroke" || (gameType === "colosseum" && !teamMode)) return { roomTab: "play" };   // 212.136: a Colosseum has no structure to set
  if (gameType === "trifecta" || gameType === "fourball" || gameType === "alt_shot" || ((gameType === "match" || gameType === "skins" || gameType === "colosseum") && teamMode)) {
    return { roomTab: "setup", setupTab: "teams" };
  }
  if (gameType === "match") return { roomTab: "setup", setupTab: "matchups" };
  if (gameType === "lowdown") return { roomTab: "setup", setupTab: "matchups" };   // 212.141: the Teams editor (the matchups slot), as a scramble's
  return { roomTab: "setup", setupTab: "groups" };
}

export function postCreateDestinationLabel(destination: PostCreateDestination): string {
  if (destination.roomTab === "play") return "Play";
  if (destination.setupTab === "teams") return "Manage Game → Teams";
  if (destination.setupTab === "matchups") return "Manage Game → Matchups";
  if (destination.setupTab === "groups") return "Manage Game → Groups";
  if (destination.setupTab === "players") return "Manage Game → Players";
  if (destination.setupTab === "format") return "Manage Game → Format";
  if (destination.setupTab === "review") return "Manage Game → Review";
  return "Manage Game";
}

export type RosterMember = { id: string; display_name: string | null; avatar_url?: string | null; handicap_index: number | null };
export type GuestEntry = { id?: string; display_name: string; handicap_index: number | null; guest_of?: string | null };
export type PlayerRowsOpts = {
  gameId: string;
  userId: string;
  displayName: string;
  idxVal: number | null;             // creator's handicap index
  selectedPlayers: Record<string, boolean>;
  groupRoster: RosterMember[];
  guestPlayers: GuestEntry[];
  hcpOverrides: Record<string, number | null>;
  tee: { name: string; rating: number; slope: number };
  // Optional Stage 3 tee-inheritance inputs. When omitted, buildPlayerRows is byte-compatible
  // with the historical single-field-tee behavior.
  tees?: TeeOption[];
  defaultTeeIdx?: number;
  playerTeeOverrides?: Record<string, number>;
  flightTeeIdx?: Record<string, number>;
  coursePar: number | null;
  holesCount: number;                // holesMeta.length
  flightsSupported: boolean;
  flightMode: string;
  flightBands: FlightBand[] | null;
  // TGC-only money-game semantics. Defaults true for backward-compatible pure callers;
  // CreateGame passes the actual effective-group gate explicitly.
  tgcBettingEnabled?: boolean;
  // Explicit false opts every participant out of optional side contests. This
  // is used by Ryder Cup session games without changing standalone defaults.
  sideContestsEnabled?: boolean;
  // Cup sessions may be organized by a captain who is not playing. Historical Create Game
  // behavior includes the creator by default; only an explicit false opts out.
  includeCreator?: boolean;
};

// The initial game_players rows for creation: creator + selected members + guests, with course
// handicaps from the shared tee, flight assignment, and the small-field tee-group default.
export function buildPlayerRows(o: PlayerRowsOpts) {
  const includeCreator = o.includeCreator !== false;
  const selectedIds = new Set([
    ...(includeCreator ? [o.userId] : []),
    ...Object.keys(o.selectedPlayers).filter((id) => o.selectedPlayers[id]),
  ]);
  const selectedRoster = o.groupRoster.filter((p) => selectedIds.has(p.id));
  if (includeCreator && !selectedRoster.some((p) => p.id === o.userId)) {
    selectedRoster.unshift({
      id: o.userId,
      display_name: o.displayName,
      avatar_url: null,
      handicap_index: o.idxVal,
    });
  }
  const rosterRows = selectedRoster.map((p) => {
    const playerIndex = p.id === o.userId ? o.idxVal : (o.hcpOverrides[p.id] ?? p.handicap_index);
    const resolved = o.tees?.length
      ? resolveCreateGameTee({
          participantKey: p.id, handicapIndex: playerIndex, tees: o.tees, defaultTeeIdx: o.defaultTeeIdx ?? 0,
          playerTeeOverrides: o.playerTeeOverrides, flightMode: o.flightMode, flightBands: o.flightBands, flightTeeIdx: o.flightTeeIdx,
        })
      : null;
    const playerTee = resolved?.tee ?? o.tee;
    const playerCourseHandicap =
      playerIndex != null && o.coursePar != null
        ? courseHandicap(playerIndex, playerTee.slope, playerTee.rating, o.coursePar)
        : null;
    return {
      game_id: o.gameId,
      user_id: p.id,
      is_guest: false,
      bets: o.sideContestsEnabled === false ? false : true, // Ryder Cup sessions start side contests off; standalone members retain the historical default.
      ...GP_STATE_DEFAULTS,
      display_name: p.display_name || "Player",
      avatar_url: (p as any).avatar_url ?? null,
      handicap_index: playerIndex,
      rating: playerTee.rating,
      slope: playerTee.slope,
      tee_name: playerTee.name,
      course_handicap: playerCourseHandicap,
      flight: o.flightMode === "oneoff" && o.flightsSupported && o.flightBands ? flightForIndex(playerIndex, o.flightBands) : null,
      scores: Array(o.holesCount).fill(null),
      putts: Array(o.holesCount).fill(null),
      fairways: Array(o.holesCount).fill(null),
    };
  });
  const guestRows = o.guestPlayers.map((p, guestIndex) => {
    const resolved = o.tees?.length
      ? resolveCreateGameTee({
          participantKey: p.id || `guest:${guestIndex}`, handicapIndex: p.handicap_index, tees: o.tees, defaultTeeIdx: o.defaultTeeIdx ?? 0,
          playerTeeOverrides: o.playerTeeOverrides, flightMode: o.flightMode, flightBands: o.flightBands, flightTeeIdx: o.flightTeeIdx,
        })
      : null;
    const playerTee = resolved?.tee ?? o.tee;
    return ({
    game_id: o.gameId,
    user_id: null,
    is_guest: true,
    guest_of: p.guest_of || null,
    bets: o.sideContestsEnabled === false ? false : (o.tgcBettingEnabled === false ? true : false),
    ...GP_STATE_DEFAULTS,
    display_name: p.display_name,
    handicap_index: p.handicap_index,
    rating: playerTee.rating,
    slope: playerTee.slope,
    tee_name: playerTee.name,
    course_handicap: p.handicap_index != null && o.coursePar != null ? courseHandicap(p.handicap_index, playerTee.slope, playerTee.rating, o.coursePar) : null,
    flight: o.flightMode === "oneoff" && o.flightsSupported && o.flightBands ? flightForIndex(p.handicap_index, o.flightBands) : null,
    scores: Array(o.holesCount).fill(null),
    putts: Array(o.holesCount).fill(null),
    fairways: Array(o.holesCount).fill(null),
  });
  });
  const rows = [...rosterRows, ...guestRows];
  // 0268: an index typed here for another member is for this game. On every row or on none: a list with gaps saves the gaps as null.
  const typed = new Set(o.groupRoster.filter((p) => p.id !== o.userId && typedForGame(o.hcpOverrides[p.id] ?? null, p.handicap_index)).map((p) => p.id));
  if (rows.some((r) => r.user_id && typed.has(r.user_id))) rows.forEach((r) => { (r as any).handicap_set_for_game = !!r.user_id && typed.has(r.user_id); });
  // 4 or fewer players tee off together — default everyone to one group (organizer
  // can still split them manually). Bigger rosters start ungrouped for assignment.
  if (rows.length <= 4) rows.forEach((r) => { (r as any).tee_group = 1; });
  return rows;
}
