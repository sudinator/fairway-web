import type { SetupDraft } from "./setup-draft";
import type { MatchLength } from "./match-length";
import type { GameTypeOpt } from "./game-create";

export type DraftGuest = {
  id: string;
  display_name: string;
  handicap_index: number | null;
  guest_of: string;
};

export type GameSetupDraft = {
  version: 1;
  game: {
    name: string;
    matchDate: string;
    favoriteCourseName: string | null;
    defaultTeeIdx: number;
    creatorHandicapText: string;
  };
  players: {
    selectedPlayers: Record<string, boolean>;
    guestPlayers: DraftGuest[];
    // Current CreateGame keeps these in live state but the legacy device draft does
    // not persist them. Stage 1 records that contract explicitly without changing it.
    handicapOverrides: Record<string, number>;
  };
  format: {
    gameType: GameTypeOpt;
    allowancePct: number;
    /** 18 / front9 / back9. Optional so drafts saved before this existed restore as 18. */
    matchLength?: MatchLength;
    teamScoreMode: "best_ball" | "aggregate";
    strokeBasis: "gross" | "net";
    fmtFamily: "stroke" | "match";
    matchKind: "ind" | "team";
    teamMode: boolean;
    skinsTeamStyle: "head_to_head" | "best_ball";
    skinsMode: "carryover" | "split";
  };
  structure: {
    team1: string;
    team2: string;
    /** 209.4: colours chosen with the names (optional — drafts saved earlier have none). */
    teamColors?: [string | null, string | null];
    scrambleTeamSize?: 1 | 2 | 3 | 4;
    scrambleHandicap?: "usga" | "gross" | "agreed";
    scrambleMinDrives?: number | null;
    scrambleAllowance?: Record<string, number[]> | null;
    lowdownTeamSize?: 2 | 3 | 4; lowdownCount?: 1 | 2 | 3 | 4; lowdownRotation?: boolean;   // 212.141
    teamVersus?: boolean; scrambleSize?: 2 | 3 | 4 | null;   // 212.142
  };
  flights: {
    mode: "off" | "oneoff";
    count: number;
    teeIdxByFlight: Record<string, number>;
  };
  tees: {
    playerOverrides: Record<string, number>;
  };
};

export type GameSetupDraftInput = {
  name: string;
  matchDate: string;
  favName: string | null;
  teeIdx: number;
  idxStr: string;
  selectedPlayers: Record<string, boolean>;
  guestPlayers: DraftGuest[];
  hcpOverrides: Record<string, number>;
  gameType: GameTypeOpt;
  allowancePct: number;
  matchLength?: MatchLength;
  teamScoreMode: "best_ball" | "aggregate";
  strokeBasis: "gross" | "net";
  fmtFamily: "stroke" | "match";
  matchKind: "ind" | "team";
  teamMode: boolean;
  skinsTeamStyle: "head_to_head" | "best_ball";
  skinsMode: "carryover" | "split";
  team1: string;
  team2: string;
  teamColors?: [string | null, string | null];
  scrambleTeamSize?: 1 | 2 | 3 | 4;
  scrambleHandicap?: "usga" | "gross" | "agreed";
  scrambleMinDrives?: number | null;
  scrambleAllowance?: Record<string, number[]> | null;
  lowdownTeamSize?: 2 | 3 | 4; lowdownCount?: 1 | 2 | 3 | 4; lowdownRotation?: boolean;   // 212.141
  teamVersus?: boolean; scrambleSize?: 2 | 3 | 4 | null;   // 212.142
  flightMode: "off" | "oneoff";
  flightCount: number;
  flightTeeIdx: Record<string, number>;
  playerTeeOverrides: Record<string, number>;
};

export function buildGameSetupDraft(i: GameSetupDraftInput): GameSetupDraft {
  return {
    version: 1,
    game: {
      name: i.name,
      matchDate: i.matchDate,
      favoriteCourseName: i.favName,
      defaultTeeIdx: i.teeIdx,
      creatorHandicapText: i.idxStr,
    },
    players: {
      selectedPlayers: i.selectedPlayers,
      guestPlayers: i.guestPlayers,
      handicapOverrides: i.hcpOverrides,
    },
    format: {
      gameType: i.gameType,
      matchLength: i.matchLength,
      allowancePct: i.allowancePct,
      teamScoreMode: i.teamScoreMode,
      strokeBasis: i.strokeBasis,
      fmtFamily: i.fmtFamily,
      matchKind: i.matchKind,
      teamMode: i.teamMode,
      skinsTeamStyle: i.skinsTeamStyle,
      skinsMode: i.skinsMode,
    },
    structure: { team1: i.team1, team2: i.team2, teamColors: i.teamColors ?? [null, null], scrambleTeamSize: i.scrambleTeamSize, scrambleHandicap: i.scrambleHandicap, scrambleMinDrives: i.scrambleMinDrives ?? null, scrambleAllowance: i.scrambleAllowance ?? null, lowdownTeamSize: i.lowdownTeamSize, lowdownCount: i.lowdownCount, lowdownRotation: i.lowdownRotation, teamVersus: i.teamVersus, scrambleSize: i.scrambleSize ?? null },
    flights: { mode: i.flightMode, count: i.flightCount, teeIdxByFlight: i.flightTeeIdx },
    tees: { playerOverrides: i.playerTeeOverrides },
  };
}

export type LegacySetupData = Omit<SetupDraft, "v" | "savedAt">;

// Compatibility adapter for the device-local setup draft. Stage 3 extends the saved shape only
// with optional tee-inheritance maps; all pre-177.50 drafts remain valid and resume with empty maps.
export function toLegacySetupData(d: GameSetupDraft): LegacySetupData {
  return {
    name: d.game.name,
    matchDate: d.game.matchDate,
    favName: d.game.favoriteCourseName,
    teeIdx: d.game.defaultTeeIdx,
    idxStr: d.game.creatorHandicapText,
    gameType: d.format.gameType,
    // Older drafts have no length; 18 is the correct restore, not undefined.
    matchLength: d.format.matchLength ?? "18",
    allowancePct: d.format.allowancePct,
    teamScoreMode: d.format.teamScoreMode,
    strokeBasis: d.format.strokeBasis,
    fmtFamily: d.format.fmtFamily,
    matchKind: d.format.matchKind,
    teamMode: d.format.teamMode,
    skinsTeamStyle: d.format.skinsTeamStyle,
    skinsMode: d.format.skinsMode,
    team1: d.structure.team1,
    team2: d.structure.team2,
    // 209.4: only when colours were chosen, so a draft without them is stored exactly as before.
    ...(d.structure.teamColors && (d.structure.teamColors[0] || d.structure.teamColors[1]) ? { teamColors: d.structure.teamColors } : {}),
    ...(d.format.gameType === "scramble" ? { scrambleTeamSize: d.structure.scrambleTeamSize, scrambleHandicap: d.structure.scrambleHandicap, scrambleMinDrives: d.structure.scrambleMinDrives ?? null, scrambleAllowance: d.structure.scrambleAllowance ?? null } : {}),
    ...(d.format.gameType === "lowdown" ? { lowdownTeamSize: d.structure.lowdownTeamSize, lowdownCount: d.structure.lowdownCount, lowdownRotation: d.structure.lowdownRotation } : {}),   // 212.141
    // 212.142: only when set, so every other draft is stored exactly as before
    ...((d.format.gameType === "scramble" || d.format.gameType === "lowdown") && d.structure.teamVersus ? { teamVersus: true } : {}),
    ...(d.format.gameType === "scramble" && d.structure.scrambleSize ? { scrambleSize: d.structure.scrambleSize } : {}),
    flightMode: d.flights.mode,
    flightCount: d.flights.count,
    flightTeeIdx: d.flights.teeIdxByFlight,
    playerTeeOverrides: d.tees.playerOverrides,
    hcpOverrides: d.players.handicapOverrides,
    selectedPlayers: d.players.selectedPlayers,
    guestPlayers: d.players.guestPlayers,
  };
}

export function fromLegacySetupDraft(d: SetupDraft): GameSetupDraft {
  return buildGameSetupDraft({
    name: d.name,
    matchDate: d.matchDate,
    favName: d.favName,
    teeIdx: d.teeIdx,
    idxStr: d.idxStr,
    selectedPlayers: d.selectedPlayers || {},
    guestPlayers: d.guestPlayers || [],
    hcpOverrides: d.hcpOverrides || {},
    gameType: d.gameType as GameTypeOpt,
    allowancePct: d.allowancePct,
    teamScoreMode: d.teamScoreMode as "best_ball" | "aggregate",
    strokeBasis: d.strokeBasis as "gross" | "net",
    fmtFamily: d.fmtFamily as "stroke" | "match",
    matchKind: d.matchKind as "ind" | "team",
    teamMode: d.teamMode,
    skinsTeamStyle: d.skinsTeamStyle as "head_to_head" | "best_ball",
    skinsMode: d.skinsMode as "carryover" | "split",
    team1: d.team1,
    team2: d.team2,
    teamColors: d.teamColors ?? [null, null],
    scrambleTeamSize: d.scrambleTeamSize, scrambleHandicap: d.scrambleHandicap, scrambleMinDrives: d.scrambleMinDrives ?? null, scrambleAllowance: d.scrambleAllowance ?? null,
    lowdownTeamSize: d.lowdownTeamSize, lowdownCount: d.lowdownCount, lowdownRotation: d.lowdownRotation,
    teamVersus: d.teamVersus, scrambleSize: d.scrambleSize ?? null,
    flightMode: d.flightMode === "oneoff" ? "oneoff" : "off",
    flightCount: d.flightCount && d.flightCount >= 2 && d.flightCount <= 4 ? d.flightCount : 3,
    flightTeeIdx: d.flightTeeIdx || {},
    playerTeeOverrides: d.playerTeeOverrides || {},
  });
}
