"use client";
import { setCorrecting as saysCorrecting, skipSaveNumbersAhead } from "@/lib/save-numbers";
import { hit, must, quiet, readOr } from "@/lib/db-read";
import { write } from "@/lib/db-write";
import { announce } from "@/lib/announce";
import { UnsentNotice } from "@/components/unsent-notice";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { GameIcon } from "@/components/game/game-icon";
import { puttsKeyedAsPenalties, movePenaltiesToPutts } from "@/lib/putts-as-penalties";   // 212.150
import { useKeepAwake } from "@/lib/keep-awake";
import { TeeButtons, TeeOptions } from "@/components/tee-picker";
import { askConfirm } from "@/components/confirm";
import { trace } from "@/lib/save-trace";
import { SaveTraceView, useSaveTraceOn } from "@/components/save-trace-view";
import { scrambleFinishGaps } from "@/lib/scramble-game";
import { SCRAMBLE_METHOD_LABEL, scrambleMethodText, OFFERED_METHODS } from "@/lib/scramble-method";
import { ScrambleAllowanceEditor, type ScrambleAllowance } from "@/components/game/scramble-allowance-editor";
import { ScrambleView } from "@/components/game/scramble-view";
import { LowdownView, LowdownResults } from "@/components/game/lowdown-view";
import { LowdownSettings, type LowdownSettingsPatch } from "@/components/game/lowdown-settings";
import { lowdownDefaultAllowance, lowdownSetupProblem, lowdownResults, lowdownSubtitle } from "@/lib/lowdown";
import { ColosseumResults } from "@/components/game/colosseum-view";
import { IndividualLeaderboard } from "@/components/game/individual-leaderboard";
import { colosseumMatchCountFor, isCupColosseum } from "@/lib/colosseum";
import { cupScrambleMatches, scrambleTeamsOf, cupSideNames, type ScrambleGroup, scrambleTeeGroups, cupLowdownTeeGroups, matchTeeGroups } from "@/lib/scramble-teams";
import type { ScramblePatch } from "@/components/game/scramble-settings";
import { rpcAll } from "@/lib/fetch-all";
import { TeamColourDot } from "@/components/team-colour-dot";
import { shortNamer } from "@/lib/short-names";
import { balanceTeams, balanceSummary } from "@/lib/balance-teams";
import { autoScoreAllowed, autoScores, autoStats, playerStrokes, sideStrokes } from "@/lib/auto-score";
import { useScoringDevice } from "@/components/scoring-device";
import { isPrimaryScoringDevice, isDeviceRejection, markScoringDeviceRevoked, storageWriteFailed, noteStorageWriteFailure, archiveScoringBackups } from "@/lib/scoring-device";
import { createTeamScoreWriter, teamHoleKey, sameTeamScore } from "@/lib/team-score-sync";
import { scoringMemory, clearScoringMemory } from "@/lib/scoring-memory";
import { scoreKeptElsewhere, canSendScore } from "@/lib/score-owner";
import { createGameScoreWriter } from "@/lib/game-score-sync";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { readAltShotSideScores } from "@/lib/alt-shot-scores";
import { canonicalAltShotGross, upsertAltShotScoreLocal, loadAltShotDrafts, saveAltShotDraft, clearAltShotDraft, clearAllAltShotDrafts, type AltShotScoreDraft, type AltShotScoreRow, type AltShotScoreSide } from "@/lib/alt-shot-side-scores";
import { MatchLengthPicker } from "@/components/game/match-length-picker";
import { holesForLength, matchLengthFromHoles, type MatchLength } from "@/lib/match-length";
import { nineFor } from "@/lib/nine-holes";
import { NineHandicapHelp } from "@/components/nine-handicap";
import type { GameType } from "@/lib/game-shape";
import { failureMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase";
import { ContestsSection, ContestHoleChip } from "@/components/contests-view";
import { betResultToPost } from "@/lib/money";
import type { BetNet, BetPost } from "@/lib/money";
import { ShareScorecardModal, ShareGameModal } from "@/components/share-card";
import {
  C,
  Hole,
  courseHandicap,
  strokesReceived,
  allocateStrokes,
  stablefordPts,
  stablefordBySix,
  netBySix,
  matchStatus,
  matchStrokesFor,
  matchProgress,
  matchLeadLabel,
  matchAllowance,
  applyAllowance,
  fourballStatus,
  fourballProgress,
  fourballHoleDetail,
  type ContestHole,
  computeTrifecta,
  clinchState,
  trifectaSingles,
  type FourballMember,
  computeSkins,
  computeHeadToHeadSkins,
  computeTeamBestBallSkins,
  type SkinPlayer,
  computeBetting,
  DEFAULT_BET_SPLIT,
  TGC_GROUP_ID,
  effectiveGroupId,
  type BetPlayer,
  type BetSplit,
  markerOwnsMyRow,
  mergeBackupRow, resultHoles, roundFinished } from "@/lib/golf";
import { pkey, chBasis, shapeOf, dotStrokes, fullStrokes, strokeSets, courseHandicapOf, hasCourseHandicap } from "@/lib/game-shape";
import { decideSetupChange, type SetupAction, type SetupDecision } from "@/lib/game-setup-policy";
import { applyTeamGroupSlotMove, balancedTeamGroups, balancedTeamMatchups, randomTeeGroups, placeRiders, allowsOneShortGroup, teamSizesFitGroups, fieldFitsTeamGroups, type GPlayer } from "@/lib/grouping";
import { notifyError, notifyInfo } from "@/components/toast";
import { buildLegs, legResult, teamTally, fmtPt, legPoints, DEFAULT_LEG_CONFIG } from "@/lib/legs";
import type { LegConfig, Leg } from "@/lib/legs";
import { loadCoursesForGroup, courseLabel, courseOfChoice, type Course, type CourseTee } from "@/lib/courses";
import { loadSetupDraft, saveSetupDraft, clearSetupDraft, draftHasProgress, draftAgeLabel, type SetupDraft } from "@/lib/setup-draft";
import { buildGameSetupDraft, toLegacySetupData } from "@/lib/game-setup-draft";
import { autoSplitFlights, flightForIndex, flightRangeLabel, flightTagColor, type FlightBand } from "@/lib/flights";

// Every game_players INSERT must set these NOT-NULL columns explicitly rather than
// leaning on the DB default. A drifted default (0059's `if not exists` skipped it)
// once caused a NOT-NULL violation on `bets`; these columns carry the same risk.
import { logActivity, recordFeatureUse } from "@/lib/activity";
import { saveActiveGame, loadActiveGame, clearActiveGame, saveGameScores, loadGameScores, clearGameScores, clearAllGameScores, saveGameSnapshot, loadGameSnapshot, saveSyncedWatermark, loadSyncedWatermark, loadUnsure, markUnsure, mergeBase, ownUnsure, handOverBackup, clearSyncedWatermark, rowPendingHoles, backupWriteFailed } from "@/lib/draft";
import {
  btn,
  inputStyle,
  Eyebrow,
  NumPicker,
  ScoreEntryCard,
  HoleScoreModal,
  ShortDateInput,
  Avatar,
  backdropDismiss,
} from "@/components/ui";

const supabase = createClient();

// A 6-digit numeric join code (100000–999999).
import type { Game, Player, GameSeed } from "@/lib/game-types";
export type { GameSeed } from "@/lib/game-types";
import { teamAccent, teamColour, TEAM_COLOR_BY_NAME } from "@/lib/game-colors";
import { FixAScore } from "@/components/game/fix-a-score";
import { TeamHead } from "@/components/game/team-tag";
import type { ReplaceCandidate } from "@/components/game/replace-player";
import { GroupTimesFor, useGroupTimes, groupTime, TeeOutLine } from "@/components/game/group-times";
import { EarlyEndMatches } from "@/components/game/early-end-matches";
import { opponentCards } from "@/lib/two-opponents";
import { refreshBlocked, refreshedRow, type ClubIndexes, typedForGame } from "@/lib/handicap-refresh";
import { useNowTick } from "@/lib/use-now-tick";
import { ScoreHistory, SkinsView, MatchView, MatchSetupBuilder, FourballView, StrokesSummary, SweepBroom, CleanSweepBanner, SweepTrophy, SweepAchievedBanner, TeamClinchLine } from "@/components/game/scoring-views";
import { SegmentBoard, GroupSegmentSummary } from "@/components/game/segment-views";
import { GameList } from "@/components/game/game-list";
import * as PS from "@/lib/player-scoring";
import { GameRecapCard } from "@/components/game/game-recap-card";
import * as FG from "@/lib/finish-gaps";
import * as SEG from "@/lib/segments";
import { LeaderRow } from "@/components/game/leader-row";
import { roundStats } from "@/lib/round-stats";
import * as GU from "@/lib/game-utils";
import { makeCode, defaultTeeIdx, todayLocalStr, normalizeFavoriteCourse, GP_STATE_DEFAULTS } from "@/lib/game-utils";
import * as GC from "@/lib/game-create";
import * as SO from "@/lib/structure-ops";
import { GroupsBuilder } from "@/components/game/scorecard-views";
import { countsForIndividualStats } from "@/lib/round-rules";
import { manualHandicapPatch } from "@/lib/manual-handicap";
import { isDraftGame, isOneStep, createSectionsFor, SECTION_LABEL, teamsStepLabel, cupSessionHint, plannedMatchesLine, groupsProblem, groupsFromMatches, playerCountHint, defaultScrambleSize, isTeamGroupOneStep, teamGroupLineupProblem, isMatchOneStep, matchLineupProblem, matchupsProblem } from "@/lib/one-step-create";
import { PlayerCountHint, OneStepReview } from "@/components/game/setup/one-step";
import { ScrambleTeamsBuilder as DraftTeamsBuilder } from "@/components/game/scramble-teams-builder";
import { balanceScrambleTeams, scrambleSetupProblem, scrambleTeamSizes } from "@/lib/scramble-teams";
import type { FinishGap } from "@/lib/finish-gaps";
import { GroupScorecard } from "@/components/game/scorecard-views";
import { BettingPanel, type OrganizerPanelProps } from "@/components/game/organizer-panel";
import { CompactTeamEditor } from "@/components/game/compact-team-editor";
import { byName } from "@/lib/names";
import { isLateScoreRefusal, lateScoreNotice, lateScoreHold, keepsSideScores } from "@/lib/late-scores";
import { GameSetupWorkspace, type SetupTab } from "@/components/game/setup/game-setup-workspace";
import { CreateGameWorkspace, type CreateGameSection } from "@/components/game/setup/create-game-workspace";
import { buildFormatPatch, buildSkinsStylePatch, buildMatchTeamPatch } from "@/lib/game-structure";
import { gameTeeOptions } from "@/lib/game-tee-options";
import { resolveCreateGameTee, teeSourceLabel } from "@/lib/game-tee-assignment";
import { formatReviewLabel, selectGuidedFamily, selectGuidedMatchKind, selectGuidedIndividualFormat, selectGuidedStrokeFormat, selectGuidedTeamFormat, setGuidedTeamMode, setGuidedTeamVersus, type CreateFormatPatch, type GuidedFormatState } from "@/lib/create-game-format";
import { commitAllowance, editAllowance } from "@/lib/handicap-allowance";
import { FormatFamilySelector } from "@/components/game/setup/format-family-selector";
import { FormatList, WhoIsPlaying, FORMAT_DESC } from "@/components/game/setup/format-list";
import { Competitions } from "@/components/competitions";

// Stable match identity for a player. Real players key on user_id (so nothing
// about existing matches changes); guests have no account, so they key on their
// game_players row id. Used everywhere pairings/foursomes store or look up a
// player, so guests can be assigned to teams and matches like anyone.


// The handicap basis for all stroke math: the UNROUNDED course handicap (WHS
// applies allowances to the unrounded value and rounds once at the end). Falls
// back to the stored rounded course handicap when index/tee data is missing
// (e.g. legacy guests). Display still uses the rounded course_handicap.


// Team accent colour + TEAM_COLOR_BY_NAME now live in lib/game-colors.ts (imported above).


// ---------------- Root tournament tab ----------------
export default function Tournaments({
  session,
  activeGroupId,
  isAdmin,
  isGroupAdmin,
  seed,
  openGameId,
  openGameVisit,
  openCupId,
  onExitOpenGame,
  onOpenTeeTime,
}: {
  session: any;
  activeGroupId: string;
  isAdmin?: boolean;
  isGroupAdmin?: boolean;
  seed?: GameSeed | null;
  openGameId?: string | null;
  /** 212.211: changes with every link or notification tapped */
  openGameVisit?: number;
  /** 212.180: a tee time that feeds a Cup session hands off to the Cup (its pairings and "Set up this session's game") */
  openCupId?: string | null;
  onExitOpenGame?: () => void;
  onOpenTeeTime?: (id: string) => void;
}) {
  const [view, setView] = useState<"list" | "create" | { gameId: string; tab?: "play" | "setup"; setupTab?: SetupTab }>(
    seed ? "create" : openGameId ? { gameId: openGameId } : "list",
  );
  const [listMode, setListMode] = useState<"games" | "cups">(openCupId ? "cups" : "games");
  const [competitionId, setCompetitionId] = useState<string | null>(openCupId ?? null);
  useEffect(() => { if (openCupId) { setListMode("cups"); setCompetitionId(openCupId); setView("list"); } }, [openCupId]);
  // 212.211 (found by the browser run): a link or a notification for another game, tapped while this tab is already open (it reopens on
  // the game being played), opened the game you were in, not the one you tapped
  // One effect with the change of club (cold review): such a link can switch clubs in the same step, and the change of club then closed the game
  // again. `openGameVisit` counts the taps, so the same link opens its game a second time.
  const prevGroupRef = React.useRef(activeGroupId), asked = `${openGameId ?? ""}:${openGameVisit ?? 0}`, prevAskedRef = React.useRef(asked);
  useEffect(() => {
    const clubChanged = prevGroupRef.current !== activeGroupId, newlyAsked = prevAskedRef.current !== asked;
    prevGroupRef.current = activeGroupId; prevAskedRef.current = asked;
    if (clubChanged) clearActiveGame();   // switching club drops any open game or create view back to the club's own list
    if (newlyAsked && openGameId) setView({ gameId: openGameId });
    else if (clubChanged) setView("list");
  }, [asked, activeGroupId]);
  const [competitionSeed, setCompetitionSeed] = useState<GameSeed | null>(null);
  const effectiveSeed = competitionSeed ?? seed ?? null;
  // Resume the game room the user was in (survives lock/refresh) — but ONLY if it
  // belongs to the active group, so switching groups never drops you into (or
  // shows players from) a game in a different group.
  useEffect(() => {
    if (seed || openGameId || openCupId) return; // a tee-time handoff wins over resume
    const g = loadActiveGame();
    if (!g) return;
    const resume = () => setView((v) => (v === "list" ? { gameId: g.gameId } : v));   // 212.211: never over a game opened meanwhile
    let cancelled = false;
    (async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        // Offline: resume from the snapshot's group without a network round-trip.
        const snap = loadGameSnapshot(g.gameId);
        if (snap?.game?.group_id === activeGroupId) resume();
        return;
      }
      // quiet: a failure resumes from this phone's own copy, below
      const { data, error: gErr } = await supabase.from("games").select("group_id").eq("id", g.gameId).maybeSingle();
      if (cancelled) return;
      if (data) {
        if (data.group_id === activeGroupId) resume();
        else clearActiveGame(); // game is in another group (or gone) — show this group's list
      } else if (!gErr) {
        clearActiveGame();   // 212.207: the server answered, and there is no such game for this member any more
      } else {
        // Offline / fetch failed: resume from the local snapshot's group instead of
        // clearing the pointer (a transient offline state must not drop the resume).
        const snap = loadGameSnapshot(g.gameId);
        if (snap?.game?.group_id === activeGroupId) resume();
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const user = session.user;
  const displayName =
    user.user_metadata?.full_name || user.email?.split("@")[0] || "Golfer";

  if (view === "create")
    return (
      <GroupTimesFor teeTimeId={effectiveSeed?.teeTimeId}>
      <CreateGame
        user={user}
        displayName={displayName}
        activeGroupId={activeGroupId}
        seed={effectiveSeed}
        onCancel={() => { setCompetitionSeed(null); setView("list"); }}
        onCreated={(gameId, tab, setupTab) => { setCompetitionSeed(null); setView({ gameId, tab, setupTab }); }}
      />
      </GroupTimesFor>
    );
  if (typeof view === "object")
    return (
      <GroupTimesFor gameId={view.gameId}>
      <GameRoom key={view.gameId}   /* 212.209: another game is another room; nothing held for one can reach the other */
        gameId={view.gameId}
        initialTab={view.tab}
        initialSetupTab={view.setupTab}
        user={user}
        displayName={displayName}
        isAdmin={!!isAdmin}
        adminOfClub={isGroupAdmin ? activeGroupId : null}
        onBack={() => { clearActiveGame(); setView("list"); onExitOpenGame?.(); }}
        onOpenCompetition={(id) => { clearActiveGame(); setView("list"); setListMode("cups"); setCompetitionId(id); }}
      />
      </GroupTimesFor>
    );
  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button onClick={() => { setListMode("games"); setCompetitionId(null); }} style={{ ...btn(listMode === "games"), flex: 1 }}>Games</button>
        <button onClick={() => setListMode("cups")} style={{ ...btn(listMode === "cups"), flex: 1 }}>Ryder Cup</button>
      </div>
      <div style={{ color: C.sage, fontSize: 11.5, lineHeight: 1.45, margin: "0 2px 12px" }}>
        <b style={{ color: C.cream }}>Game:</b> one round, one format and one scorecard. <b style={{ color: C.cream }}>Ryder Cup:</b> several team sessions combined into one overall match score.
      </div>
      {listMode === "games" ? (
        <GameList key={activeGroupId}   /* another club, another list: never this one's years or games under its name */
          displayName={displayName}
          activeGroupId={activeGroupId}
          onOpen={(gameId) => setView({ gameId })}
          onCreate={() => { setCompetitionSeed(null); setView("create"); }}
        />
      ) : (
        <Competitions
          user={user}
          activeGroupId={activeGroupId}
          canManage={!!isAdmin || !!isGroupAdmin}
          isSystemAdmin={!!isAdmin}
          selectedId={competitionId}
          onSelected={setCompetitionId}
          onOpenGame={(gameId) => setView({ gameId })}
          onCreateGame={(cupSeed) => { setCompetitionSeed(cupSeed); setView("create"); }}
          onOpenTeeTime={onOpenTeeTime}
        />
      )}
    </div>
  );
}

// ---------------- List + join ----------------
export function CreateGame({   // 212.41: exported for the one-step walkthrough test
  user,
  displayName,
  activeGroupId,
  seed,
  onCancel,
  onCreated,
}: {
  user: any;
  displayName: string;
  activeGroupId: string;
  seed?: GameSeed | null;
  onCancel: () => void;
  onCreated: (id: string, tab?: "play" | "setup", setupTab?: SetupTab) => void;
}) {
  const [name, setName] = useState(seed?.name || "");
  // Match date — defaults to today (local). Stored structured on the game so we
  // can later summarize by season/month. YYYY-MM-DD to match a Postgres `date`.
  const todayLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const [matchDate, setMatchDate] = useState<string>(seed?.playDate || todayLocal());
  const [favorites, setFavorites] = useState<any[]>([]);
  const [pickedFav, setPickedFav] = useState<any | null>(null);
  const [teeIdx, setTeeIdx] = useState(0);
  const [idxStr, setIdxStr] = useState("");
  const [profileIdx, setProfileIdx] = useState<number | null>(null);
  const [gameType, setGameType] = useState<GameType>(seed?.gameType || "stableford");
  // Handicap allowance % (playing handicap = allowance% of course handicap).
  // Starts at the format's own figure (GC.defaultAllowanceFor). Resets to the standard when the
  // format changes; editable any time.
  const seededAllowance = seed?.gameType && seed.gameType !== "lowdown" ? GC.defaultAllowanceFor(seed.gameType as GC.GameTypeOpt) : 100;   // a Lowdown's follows its team size, set below
  const [allowancePct, setAllowancePct] = useState(seededAllowance);
  // Keep the custom allowance editor as text while the user is typing so deleting
  // the value can leave a genuinely blank field. Blank means no custom override
  // and resolves to the default 100% domain value.
  const [allowanceInput, setAllowanceInput] = useState(String(seededAllowance));
  // Flights (Stage 1: one-off per-event). "off" | "oneoff". Season "league" is Stage 2.
  const [flightMode, setFlightMode] = useState<"off" | "oneoff">("off");
  const [flightCount, setFlightCount] = useState(3);
  // Handicaps the organizer fills in during a flighted setup for members missing one.
  // Saved to their profile on create (Amit's call), so it becomes their handicap going forward.
  const [hcpOverrides, setHcpOverrides] = useState<Record<string, number>>({});
  // In-progress text for each missing-handicap field, so a row stays put while typing and
  // only commits (leaving the "needs" list) when the organizer taps Set.
  const [flightHcpDraft, setFlightHcpDraft] = useState<Record<string, string>>({});
  const selectGameType = (nextType: GameType) => {
    setGameType(nextType);
    setDraftAlong({});   // 212.186: who plays along is a line-up choice, made again for the new format
    // Alternate shot is 50% of the partners' COMBINED course handicaps — one ball in play, so
    // half the strokes. That is the format's definition rather than a preference, unlike
    // four-ball's 90% which an organiser may reasonably vary.
    const nextAllowance = GC.defaultAllowanceFor(nextType as GC.GameTypeOpt);   // 212.38: moved verbatim to lib/game-create
    setAllowancePct(nextAllowance);
    setAllowanceInput(String(nextAllowance));
  };
  // 18 / front nine / back nine. Applies to every format, not just alternate shot.
  const [matchLength, setMatchLength] = useState<MatchLength>("18");
  const [teamScoreMode, setTeamScoreMode] = useState<"best_ball" | "aggregate">("best_ball");
  // 211.1: scramble settings — the mode (one leaderboard / team v team) follows fmtFamily.
  // 212.3: a Ryder Cup scramble session fixes the team size (both teams in every match)
  const cupScrambleSize = seed?.competitionSession?.format === "scramble" ? ((seed.competitionSession.scrambleTeamSize ?? 2) as 2 | 3 | 4) : null;
  const [scrambleTeamSize, setScrambleTeamSize] = useState<1 | 2 | 3 | 4>(cupScrambleSize ?? 4);
  const [scrambleHandicap, setScrambleHandicap] = useState<"usga" | "gross" | "agreed">("usga");
  const [scrambleMinDrives, setScrambleMinDrives] = useState<number | null>(null);
  const [scrambleAllowance, setScrambleAllowance] = useState<ScrambleAllowance | null>(null);   // 211.9: null = USGA's
  // 212.141: the Lowdown — team size (a Ryder Cup session's is fixed), scores that count, the sit-out rotation
  const cupLowdownSize = seed?.competitionSession?.format === "lowdown" ? ((seed.competitionSession.scrambleTeamSize ?? 2) as 2 | 3 | 4) : null;
  const [lowdownTeamSize, setLowdownTeamSize] = useState<2 | 3 | 4>(cupLowdownSize ?? 3);
  const [lowdownCount, setLowdownCount] = useState<1 | 2 | 3 | 4>(((seed?.competitionSession?.lowdownCount ?? 2) as 1 | 2 | 3 | 4));
  const [lowdownRotation, setLowdownRotation] = useState(true);
  // 212.142: Scramble and Lowdown are Match play → Team. Two teams may play team v team instead of one leaderboard
  // (owner: "team v team only really applies to the Ryder Cup … otherwise it would always be one leaderboard");
  // a Ryder Cup session always is. The scramble's team size is picked here on Format (null = suggested for the field).
  const [teamVersus, setTeamVersus] = useState(false);
  const [scrambleSize, setScrambleSize] = useState<2 | 3 | 4 | null>(null);
  const [strokeBasis, setStrokeBasis] = useState<"gross" | "net">("net");
  const [fmtFamily, setFmtFamily] = useState<"stroke" | "match">(seed?.gameType === "match" || seed?.gameType === "colosseum" || seed?.gameType === "fourball" || seed?.gameType === "alt_shot" || seed?.gameType === "trifecta" || seed?.gameType === "scramble" || seed?.gameType === "lowdown" ? "match" : "stroke");
  const [matchKind, setMatchKind] = useState<"ind" | "team">(seed?.gameType ? (seed.gameType === "colosseum" ? "ind" : "team") : "ind");   // 212.136: a Cup Colosseum is Individual → Colosseum with the Cup's sides
  const [teamMode, setTeamMode] = useState(seed?.gameType === "match" || seed?.gameType === "colosseum");
  const [skinsTeamStyle, setSkinsTeamStyle] = useState<"head_to_head" | "best_ball">("head_to_head");
  const [skinsMode, setSkinsMode] = useState<"carryover" | "split">("carryover");
  // 212.41: the one-step draft's teams (and the fixed ids its guests get) — kept in the local draft with everything else
  const [draftGroups, setDraftGroups] = useState<ScrambleGroup[] | null>(null);
  // 212.188: a Lowdown's tee groups, when the organizer sets them apart from the teams (null = follow the teams, as before)
  const [draftTeeGroups, setDraftTeeGroups] = useState<Record<string, number | null> | null>(null);
  const [draftResuggested, setDraftResuggested] = useState(false);
  // 212.211: the captains' matchups this setup was made from, and that a saved setup's teams were put aside for newer ones
  const captainsSet = seed?.lineup?.matches?.length ? JSON.stringify(seed.lineup.matches) : undefined;
  const [captainsReset, setCaptainsReset] = useState(false);
  const draftIds = React.useRef<Record<string, string>>({});
  // 212.43: the four-ball family's draft line-up — each player's team and group (by draft row id) and the 2 v 2 foursomes
  const [draftLineup, setDraftLineup] = useState<{ team: Record<string, string | null>; group: Record<string, number | null>; foursomes: any[] | null; pairings?: { a: string; b: string }[] } | null>(null);
  // 212.186: who PLAYS ALONG in the draft (by row id) — on the course on their own card, in no unit, match or team count
  const [draftAlong, setDraftAlong] = useState<Record<string, boolean>>({});

  const [team1, setTeam1] = useState(seed?.teamNames?.A || "Team 1");
  // 209.4: team colours chosen with the names (owner-approved mock) — saved with the new game.
  const [teamColours, setTeamColours] = useState<[string | null, string | null]>([null, null]);
  const [team2, setTeam2] = useState(seed?.teamNames?.B || "Team 2");

  const guidedFormatState = (): GuidedFormatState => ({
    gameType, teamMode, skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode, fmtFamily, matchKind,
  });
  const applyGuidedFormatPatch = (patch: CreateFormatPatch) => {
    // Calling selectGameType whenever the helper returns gameType deliberately preserves
    // the existing click behavior, including format-default allowance reset on reselect.
    if (patch.gameType) selectGameType(patch.gameType);
    if (patch.fmtFamily) setFmtFamily(patch.fmtFamily);
    if (patch.matchKind) setMatchKind(patch.matchKind);
    if (patch.teamMode !== undefined) setTeamMode(patch.teamMode);
    if (patch.skinsTeamStyle) setSkinsTeamStyle(patch.skinsTeamStyle);
    if (patch.teamScoreMode) setTeamScoreMode(patch.teamScoreMode);
    if (patch.strokeBasis) setStrokeBasis(patch.strokeBasis);
    if (patch.skinsMode) setSkinsMode(patch.skinsMode);
    if (patch.teamVersus !== undefined) setTeamVersus(patch.teamVersus);
  };

  // Draft-time tee inheritance only: player override > flight tee > game default.
  // Creation resolves inheritance into explicit game_players tee/rating/slope snapshots.
  const [teeAssignments, setTeeAssignments] = useState<{ player: Record<string, number>; flight: Record<string, number> }>({ player: {}, flight: {} });
  const [busy, setBusy] = useState(false);
  const [createSection, setCreateSection] = useState<CreateGameSection>("game");
  const [err, setErr] = useState<string | null>(null);
  const [groupRoster, setGroupRoster] = useState<
    { id: string; display_name: string; avatar_url: string | null; handicap_index: number | null }[]
  >([]);
  const [selectedPlayers, setSelectedPlayers] = useState<
    Record<string, boolean>
  >({});
  const [guestName, setGuestName] = useState("");
  const [guestHcp, setGuestHcp] = useState("");
  const [guestSponsor, setGuestSponsor] = useState<string>(""); // sponsor user id; "" resolves to current user
  const [guestPlayers, setGuestPlayers] = useState<
    { id: string; display_name: string; handicap_index: number | null; guest_of: string }[]
  >([]);
  // Raw text for inline handicap entry on guests that came in without one.
  const [guestIdxEdits, setGuestIdxEdits] = useState<Record<string, string>>({});

  // ---- Resume an interrupted setup (device-local draft) ----
  const teeTimeId = seed?.teeTimeId ?? null;
  // 212.177: a Cup session's draft is the Cup's, even when the session came from a tee time (the Tee Times tab's own
  // "make game" draft for that tee time must not resume here and skip the Cup seed)
  const draftSourceId = seed?.competitionSession ? `cup-${seed.competitionSession.competitionId}-${seed.competitionSession.sessionOrder}` : teeTimeId;
  const [draftAvailable, setDraftAvailable] = useState<SetupDraft | null>(null); // an unfinished draft offered on the banner
  const [draftDismissed, setDraftDismissed] = useState(false);
  const [pendingFavName, setPendingFavName] = useState<string | null>(null); // restore the course once favorites load
  const hydratedRef = React.useRef(false); // gates saving until we've decided resume-vs-fresh (don't clobber the draft first)
  // True once the game has been created: setup is over, so the draft must never be written
  // again. A ref, not state: it has to hold for the CURRENT render pass, before any
  // re-render can fire the save effect above.
  const doneRef = React.useRef(false);
  const seededFor = React.useRef<GameSeed | null>(null);   // 212.207: the tee time's players are ticked once
  const [tickedFor, setTickedFor] = useState<GameSeed | null>(null);   // 212.221: the same, as state: set together with the ticks
  const resumedRef = React.useRef(false);  // when true, skip the tee-time seed prefill (the draft already captured it)

  // 212.221: a guest's host is somebody playing in this game (it offered the whole club); unless chosen, whoever is adding them, if they play
  const hosts = groupRoster.filter((m) => (m.id === user.id ? (seed?.competitionSession || seed?.teeTimeId ? selectedPlayers[m.id] && (!seed.competitionSession || seed.memberIds.includes(m.id)) : true) && !(seed?.outIds ?? []).includes(m.id) : selectedPlayers[m.id]));
  const guestHost = hosts.some((m) => m.id === guestSponsor) ? guestSponsor : hosts.some((m) => m.id === user.id) || !hosts.length ? user.id : hosts[0].id;
  const addGuestPlayer = () => {
    const guestIndex = parseFloat(guestHcp);
    if (!guestName.trim() || Number.isNaN(guestIndex)) {
      setErr("Enter a guest name and handicap index.");
      return;
    }
    setGuestPlayers((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        display_name: guestName.trim(),
        handicap_index: guestIndex,
        guest_of: guestHost,
      },
    ]);
    setGuestName("");
    setGuestHcp("");
    setGuestSponsor("");
    setErr(null);
  };

  const coursesLs = useLoad(), runCourses = coursesLs.run, rosterLs = useLoad(), runRoster = rosterLs.run;
  const [again, setAgain] = useState(0), [againCourses, setAgainCourses] = useState(0);
  useEffect(() => {
    void runCourses(activeGroupId, async () => { const data = await loadCoursesForGroup(supabase, (effectiveGroupId(activeGroupId) as string)); return () => setFavorites(data.map((f: any) => normalizeFavoriteCourse(f))); });

  }, [activeGroupId, againCourses, runCourses]);
  useEffect(() => {
    void runRoster(activeGroupId, async () => {
      // Read the roster via a SECURITY DEFINER function so ANY member (not just
      // admins) can see every member's name, avatar and handicap. RLS otherwise
      // hides other members' profiles rows from non-admins, collapsing the picker
      // to just yourself. Fall back to direct reads if the migration isn't applied.
      let rosterRows: any[] = [];
      const rpc = await rpcAll(supabase, "group_roster", { p_group: activeGroupId }, "id");
      if (!rpc.error && Array.isArray(rpc.data)) {
        rosterRows = rpc.data;
      } else {
        // bounded: one club's active members (fallback path)
        const members = await must(supabase
          .from("group_members")
          .select("user_id, avatar_url")
          .eq("group_id", activeGroupId)
          .eq("status", "active"));
        const ids = (members || []).map((m: any) => m.user_id).filter(Boolean);
        const avById: Record<string, string | null> = Object.fromEntries(
          (members || []).map((m: any) => [m.user_id, m.avatar_url ?? null]),
        );
        const profs = ids.length
          // bounded: one club's members
          ? await must(supabase
              .from("profiles")
              .select("id, display_name, handicap_index")
              .in("id", ids))
          : [];
        rosterRows = (profs || []).map((p: any) => ({
          id: p.id,
          display_name: p.display_name,
          avatar_url: avById[p.id] ?? null,
          handicap_index: p.handicap_index,
        }));
      }
      const roster: { id: string; display_name: string; avatar_url: string | null; handicap_index: number | null }[] = (rosterRows || [])
        .map((p: any) => ({
          id: p.id,
          display_name: p.display_name || "Player",
          avatar_url: p.avatar_url ?? null,
          handicap_index: p.handicap_index ?? null,
        }))
        .sort(byName);   // 212.48: the shared name rule (lib/names)
      return () => {
      setGroupRoster(roster);
      const mine = roster.find((p) => p.id === user.id);
      if (mine && mine.handicap_index != null) {
        setProfileIdx(mine.handicap_index);
        setIdxStr((cur) => (cur.trim() === "" ? String(mine.handicap_index) : cur));
      }
      setSelectedPlayers((prev) => {
        const next: Record<string, boolean> = { ...prev };
        roster.forEach((p) => {
          if (p.id === user.id && !(seed?.teeTimeId && !seed.competitionSession)) next[p.id] = true;   // 212.211: from a tee time, only if they signed up
        });
        return next;
      });
      };
    });
  }, [activeGroupId, user.id, again, runRoster]);

  // P4 handoff: once favorites/roster have loaded, prefill the course (with the
  // default tee) and preselect the tee time's IN-list members. Runs once.
  useEffect(() => {
    if (resumedRef.current) return;
    if (!seed?.course || pickedFav || favorites.length === 0) return;
    const f = courseOfChoice(favorites, seed.course);   // 212.216: by the same text the tee time's own list uses
    if (f) { setPickedFav(f); setTeeIdx(defaultTeeIdx(f.tees, effectiveGroupId(activeGroupId) === TGC_GROUP_ID)); }
  }, [seed, favorites, pickedFav, activeGroupId]);
  useEffect(() => {
    if (resumedRef.current) return;
    if (!seed || groupRoster.length === 0 || seededFor.current === seed) return;   // once: a second read of the members keeps the organizer's own ticks
    seededFor.current = seed; setTickedFor(seed);
    if (seed.competitionSession?.format === "trifecta") {
      setTeamScoreMode("best_ball");
    }
    setSelectedPlayers((prev) => {
      if (seed.competitionSession) {
        const allowed = new Set(seed.memberIds);
        return Object.fromEntries(groupRoster.map((p) => [p.id, allowed.has(p.id)]));
      }
      const next = { ...prev };
      seed.memberIds.forEach((id) => { if (groupRoster.some((p) => p.id === id)) next[id] = true; });
      return next;
    });
  }, [seed, groupRoster]);
  // 212.207 (owner, Dec 30: "if a player is marked out from the tee time … they dont appear as a selection in the game"): not in the
  // list, nor kept from an unfinished setup saved before they went Out. The organizer too: they were always ticked.
  const outIds = React.useMemo(() => new Set(seed?.outIds ?? []), [seed]);
  useEffect(() => { if (outIds.size && Object.keys(selectedPlayers).some((id) => selectedPlayers[id] && outIds.has(id))) setSelectedPlayers((m) => Object.fromEntries(Object.entries(m).filter(([id]) => !outIds.has(id)))); }, [outIds, selectedPlayers]);
  const creatorIn = seed?.competitionSession ? !!selectedPlayers[user.id] && seed.memberIds.includes(user.id)
    : seed?.teeTimeId ? !!selectedPlayers[user.id] && !outIds.has(user.id)   // 212.211: the tee time says who plays, the organizer included; they can still tick themselves in
    : !outIds.has(user.id);
  const mayTickSelf = !!seed?.teeTimeId && !seed.competitionSession;
  const picked = (p: { id: string }) => (p.id === user.id ? creatorIn : !!selectedPlayers[p.id]);
  // Carry the tee time's guests into the field with a blank handicap for the
  // organizer to fill in during review (flagged in the guest list). Runs once.
  const guestsSeeded = React.useRef(false);
  useEffect(() => {
    if (resumedRef.current) return;
    if (!seed?.guests?.length || guestsSeeded.current) return;
    guestsSeeded.current = true;
    setGuestPlayers((prev) => [
      ...prev,
      ...seed.guests.map((g) => ({ id: `seed-${Date.now()}-${Math.random().toString(36).slice(2)}`, display_name: g.name, handicap_index: null as number | null, guest_of: g.sponsorUserId })),
    ]);
  }, [seed]);

  // On open, look for an unfinished draft for this group + tee time. If one with
  // real progress exists, offer to resume it; otherwise allow saving right away.
  useEffect(() => {
    const d = loadSetupDraft(activeGroupId, draftSourceId);
    if (d && draftHasProgress(d, user.id)) setDraftAvailable(d);
    else hydratedRef.current = true;
  }, []);

  const applyDraft = (d: SetupDraft) => {
    resumedRef.current = true; let putAside = false;
    guestsSeeded.current = true; // don't re-seed tee-time guests over the restored ones
    // 212.41: the one-step draft's teams come back as you left them (with the same guest ids they point at)
    if (d.oneStepTeams) {
      draftIds.current = { ...d.oneStepTeams.ids };
      // 212.211: teams saved before the captains set (or changed) theirs aren't kept; the organizer's own edits to the captains' teams are
      const old = !!seed?.competitionSession && !!captainsSet && (d.gameType === "scramble" || d.gameType === "lowdown") && d.oneStepTeams.captains !== captainsSet;
      if (old) { alongSeeded.current = false; setCaptainsReset(true); } else setDraftGroups(d.oneStepTeams.groups as ScrambleGroup[]);
      putAside = old;
    }
    if (putAside) setDraftAlong({}); else if (d.oneStepAlong) setDraftAlong(d.oneStepAlong);   // 212.186
    if (d.oneStepLineup) { draftIds.current = { ...draftIds.current, ...d.oneStepLineup.ids }; setDraftLineup({ team: d.oneStepLineup.team, group: d.oneStepLineup.group, foursomes: d.oneStepLineup.foursomes as any[], pairings: d.oneStepLineup.pairings }); }   // 212.43
    setName(d.name); setMatchDate(d.matchDate); setTeeIdx(d.teeIdx); setIdxStr(d.idxStr);
    setGameType(d.gameType as any); setAllowancePct(d.allowancePct); setAllowanceInput(String(d.allowancePct ?? 100)); setMatchLength((d.matchLength ?? "18") as MatchLength); setTeamScoreMode(d.teamScoreMode as any);
    setStrokeBasis(d.strokeBasis as any);
    // 212.142: a Scramble / Lowdown draft saved under Stroke play comes back under Match play → Team, as one leaderboard
    // unless it was saved as team v team (older drafts have no teamVersus — one leaderboard)
    const teamFmt = d.gameType === "scramble" || d.gameType === "lowdown";
    setFmtFamily((teamFmt ? "match" : d.fmtFamily) as any); setTeamVersus(teamFmt && d.teamVersus === true); setScrambleSize(d.scrambleSize ?? null);
    setMatchKind((teamFmt ? "team" : d.matchKind) as any); setTeamMode(d.teamMode); setSkinsTeamStyle(d.skinsTeamStyle as any);
    setSkinsMode(d.skinsMode as any); setTeam1(d.team1); setTeam2(d.team2); setTeamColours(d.teamColors ?? [null, null]);
    // 212.181: a resumed draft never overrides what the Cup session fixes — its teams and that sides are on
    if (seed?.competitionSession) { setTeamMode(true); if (seed.teamNames?.A) setTeam1(seed.teamNames.A); if (seed.teamNames?.B) setTeam2(seed.teamNames.B); }
    if (d.scrambleTeamSize) setScrambleTeamSize(d.scrambleTeamSize); if (d.scrambleHandicap) setScrambleHandicap(d.scrambleHandicap); setScrambleMinDrives(d.scrambleMinDrives ?? null); setScrambleAllowance(d.scrambleAllowance ?? null);
    if (d.lowdownTeamSize) setLowdownTeamSize(d.lowdownTeamSize); if (d.lowdownCount) setLowdownCount(d.lowdownCount); if (d.lowdownRotation != null) setLowdownRotation(d.lowdownRotation);   // 212.141
    setFlightMode((d.flightMode as any) === "oneoff" ? "oneoff" : "off");
    setFlightCount(d.flightCount && d.flightCount >= 2 && d.flightCount <= 4 ? d.flightCount : 3);
    setTeeAssignments({ player: d.playerTeeOverrides || {}, flight: d.flightTeeIdx || {} });
    setHcpOverrides(d.hcpOverrides || {});
    if (d.createSection === "structure") setCreateSection("review");
    else if (d.createSection && ["game", "players", "format", "review", "teams"].includes(d.createSection)) setCreateSection(d.createSection as CreateGameSection);   // 212.41: + teams
    setSelectedPlayers(d.selectedPlayers || {}); setGuestPlayers(d.guestPlayers || []);
    setPendingFavName(d.favName);
    setDraftAvailable(null); setDraftDismissed(true); hydratedRef.current = true;
  };
  const startFresh = () => {
    clearSetupDraft(activeGroupId, draftSourceId);
    setDraftAvailable(null); setDraftDismissed(true); hydratedRef.current = true; setDraftAlong({});
  };

  // Restore the course once favorites have loaded (kept by name).
  useEffect(() => {
    if (!pendingFavName || favorites.length === 0) return;
    const f = favorites.find((x) => x.name === pendingFavName);
    if (f) setPickedFav(f);
    setPendingFavName(null);
  }, [pendingFavName, favorites]);

  // Canonical snapshot for autosave and for the synchronous exit checkpoint below.
  // The explicit pagehide/visibility save restores the pre-workspace guarantee that
  // leaving/killing the app mid-setup cannot lose the latest rendered setup state.
  const draftSnapshot = useMemo(() => ({
    ...toLegacySetupData(buildGameSetupDraft({
      name, matchDate, favName: pickedFav?.name ?? null, teeIdx, idxStr, gameType, allowancePct, matchLength,
      teamScoreMode, strokeBasis, fmtFamily, matchKind, teamMode, skinsTeamStyle,
      skinsMode, team1, team2, teamColors: teamColours, scrambleTeamSize, scrambleHandicap, scrambleMinDrives, scrambleAllowance, lowdownTeamSize, lowdownCount, lowdownRotation, teamVersus, scrambleSize, selectedPlayers, guestPlayers, hcpOverrides, flightMode, flightCount,
      flightTeeIdx: teeAssignments.flight, playerTeeOverrides: teeAssignments.player,
    })),
    createSection,
    oneStepTeams: draftGroups ? { groups: draftGroups, ids: { ...draftIds.current }, captains: captainsSet } : undefined,   // 212.41
    oneStepLineup: draftLineup ? { ...draftLineup, ids: { ...draftIds.current } } : undefined,   // 212.43
    oneStepAlong: Object.keys(draftAlong).length ? draftAlong : undefined,   // 212.186
  }), [draftGroups, draftLineup, draftAlong, name, matchDate, pickedFav, teeIdx, idxStr, gameType, allowancePct, matchLength, teamScoreMode, strokeBasis, fmtFamily, matchKind, teamMode, skinsTeamStyle, skinsMode, team1, team2, selectedPlayers, guestPlayers, hcpOverrides, flightMode, flightCount, teeAssignments, createSection, teamColours, scrambleTeamSize, scrambleHandicap, scrambleMinDrives, scrambleAllowance, lowdownTeamSize, lowdownCount, lowdownRotation, teamVersus, scrambleSize]);
  const latestDraftRef = React.useRef(draftSnapshot);
  latestDraftRef.current = draftSnapshot;

  // Save the in-progress setup on every meaningful change (once we've decided
  // resume-vs-fresh, so we never overwrite an offered draft before the user chooses).
  // `doneRef` stops the save once the game has been CREATED. Without it the clear on creation was
  // undone immediately: the component keeps its form state, so the next render — or the
  // pagehide/visibility checkpoint below, still listening — wrote the same snapshot back, and the
  // draft offered on the next Create Game was the one just finished.
  useEffect(() => {
    if (!hydratedRef.current || doneRef.current) return;
    if (draftHasProgress(draftSnapshot, user.id)) saveSetupDraft(activeGroupId, draftSourceId, draftSnapshot);
  }, [draftSnapshot, activeGroupId, teeTimeId, user.id]);

  useEffect(() => {
    const checkpoint = () => {
      if (!hydratedRef.current || doneRef.current) return;
      const snap = latestDraftRef.current;
      if (draftHasProgress(snap, user.id)) saveSetupDraft(activeGroupId, draftSourceId, snap);
    };
    const onVisibility = () => { if (document.visibilityState === "hidden") checkpoint(); };
    window.addEventListener("pagehide", checkpoint);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      checkpoint();
      window.removeEventListener("pagehide", checkpoint);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeGroupId, teeTimeId, user.id]);

  const tee = pickedFav?.tees?.[teeIdx];
  // NOTE: deliberately the FULL course par, even for a nine-hole game.
  //
  // chBasis computes index*(slope/113) + (rating - coursePar). Slicing par here while the rating
  // stays an 18-hole rating makes the two incoherent and yields a course handicap of ~52 rather
  // than the already-wrong ~16. The real fix halves the whole figure (the slope term dominates and
  // par does not touch it) via courseHandicapForLength, which needs chBasis to know the hole count.
  // Tracked in BACKLOG; do not "fix" this line on its own.
  const coursePar = pickedFav
    ? pickedFav.holes.reduce((s: number, h: any) => s + (h.par || 0), 0)
    : null;
  const idxVal = idxStr.trim() === "" ? null : parseFloat(idxStr);
  // The field's handicap indexes (creator + selected members + guests), for flight auto-split.
  const fieldIndexes = useMemo<(number | null)[]>(() => {
    const arr: (number | null)[] = creatorIn ? [idxVal] : [];
    groupRoster.forEach((p) => { if (selectedPlayers[p.id] && p.id !== user.id) arr.push(hcpOverrides[p.id] ?? p.handicap_index); });
    guestPlayers.forEach((g) => arr.push(g.handicap_index));
    return arr;
  }, [idxVal, creatorIn, groupRoster, selectedPlayers, guestPlayers, user.id, hcpOverrides]);
  const flightsSupported = gameType === "stroke" || gameType === "stableford";
  const flightBands = useMemo<FlightBand[] | null>(
    () => (flightMode === "oneoff" && flightsSupported ? autoSplitFlights(fieldIndexes, flightCount) : null),
    [flightMode, flightCount, fieldIndexes, flightsSupported]);
  // Flighted events need every player's index. Guests always have one; the only gap is
  // selected members whose profile handicap is blank (and the creator's own, entered above).
  const flightNeedsHcp = useMemo(
    () => (flightMode === "oneoff" && flightsSupported
      ? groupRoster.filter((p) => selectedPlayers[p.id] && p.id !== user.id && (hcpOverrides[p.id] ?? p.handicap_index) == null)
      : []),
    [flightMode, flightsSupported, groupRoster, selectedPlayers, hcpOverrides, user.id]);
  const flightBlocked = flightMode === "oneoff" && flightsSupported && ((creatorIn && idxVal == null) || flightNeedsHcp.length > 0);
  const resolveDraftTee = useCallback((participantKey: string, handicapIndex: number | null) => {
    if (!pickedFav?.tees?.length) return null;
    return resolveCreateGameTee({
      participantKey, handicapIndex, tees: pickedFav.tees, defaultTeeIdx: teeIdx,
      playerTeeOverrides: teeAssignments.player, flightMode, flightBands, flightTeeIdx: teeAssignments.flight,
    });
  }, [pickedFav, teeIdx, teeAssignments, flightMode, flightBands]);
  const creatorResolvedTee = resolveDraftTee(user.id, idxVal);
  const ch =
    creatorResolvedTee?.tee && idxVal != null && coursePar
      ? courseHandicap(idxVal, creatorResolvedTee.tee.slope, creatorResolvedTee.tee.rating, coursePar)
      : null;

  // 212.41 (one-step creation, phase 3): the game and player records Create saves are built in ONE place, used by
  // today's two-step Create and by the one-step flow — moved verbatim from create() below.
  const buildCreatePayload = (code: string) => GC.buildGamePayload({
        code, activeGroupId, name, courseName: pickedFav!.name,
        // A nine-hole game is simply nine entries in holes_meta. holesForLength keeps the
        // course's own hole numbers and stroke indexes, so a back nine reads 10-18 and strokes
        // still fall on the course's hardest holes.
        courseHoles: holesForLength(pickedFav!.holes, matchLength),
        teeYardages: tee?.yardages, coursePar, matchDate, allowancePct, gameType,
        // 212.181: a Cup session's game ALWAYS carries the Cup's two teams by name — never "Team 1 / Team 2", never
        // sides off (owner, Dec 27: a Cup Colosseum opened on Teams asking for Team 1 / Team 2 to be filled)
        teamMode: seed?.competitionSession ? true : teamMode,
        team1: seed?.competitionSession && seed.teamNames?.A ? seed.teamNames.A : team1,
        team2: seed?.competitionSession && seed.teamNames?.B ? seed.teamNames.B : team2,
        teamColors: teamColours,
        skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode, flightsSupported, flightMode, flightBands,
        sideContestsEnabled: !seed?.competitionSession,
        scramble: GC.scrambleCreateSettings({ gameType, cupScrambleSize, scrambleTeamSize, scrambleHandicap, scrambleMinDrives, scrambleAllowance, versus: versusNow }),   // 212.38: moved verbatim; 212.142: versus
        lowdown: GC.lowdownCreateSettings({ gameType, cupSize: cupLowdownSize, count: lowdownCount, mode: versusNow ? "match" : "stroke", rotation: lowdownRotation, teamSize: lowdownTeamSize }),   // 212.141; 212.142: versus
      });
  const buildCreateRows = (gameId: string, holesCount: number) => GC.buildPlayerRows({
        gameId, userId: user.id, displayName, idxVal, selectedPlayers: { ...selectedPlayers, [user.id]: creatorIn }, groupRoster, guestPlayers,
        hcpOverrides, tee, tees: pickedFav!.tees, defaultTeeIdx: teeIdx, playerTeeOverrides: teeAssignments.player,
        flightTeeIdx: teeAssignments.flight, coursePar, holesCount, flightsSupported, flightMode, flightBands,
        tgcBettingEnabled: effectiveGroupId(activeGroupId) === TGC_GROUP_ID,
        sideContestsEnabled: !seed?.competitionSession,
        includeCreator: creatorIn,
      });

  // ── 212.41: ONE-STEP CREATION (phase 3, scramble first) ──────────────────────────────────────────────────────────
  // The whole game — players, teams, groups — is a draft on the phone; nothing is saved until "Create game", which
  // saves it all in one server step (create_game_complete, 0219) and only then tells the players. Ryder Cup sessions
  // keep today's flow for now.
  // 212.68 (owner, Oct 28): Ryder Cup sessions take the one-step flow too — the Cup's sides locked, the captain's choices
  // (groups, first drivers, matchups, scramble teams) made here, one save, the link to the session, the scorecard
  const session = seed?.competitionSession ?? null;
  const oneStep = isOneStep(gameType as GC.GameTypeOpt);
  // 212.195: the Cup side after each name on the Players step too — the hint says "Red: untick 1", so show who is Red
  const cupSide = (id: string) => { const k = seed?.participantTeams?.[id]; if (k !== "A" && k !== "B") return null; const i = k === "A" ? 0 : 1; const name = i ? team2 : team1; return { key: k as string, at: i, name, colour: teamColour({ name, color: teamColours[i] }, i) }; };
  // The steps in order — the step bar, Back and Continue all follow this one list.
  const createSteps = createSectionsFor(oneStep ? (gameType as GC.GameTypeOpt) : "stableford");
  // 212.41: a step is ticked only once you've been to it — Format and Players used to show ✓ before you'd seen them
  // (a default format is always set, and you're always a player).
  const [visitedSteps, setVisitedSteps] = useState<Set<CreateGameSection>>(() => new Set(["game"]));
  useEffect(() => { setVisitedSteps((v) => (v.has(createSection) ? v : new Set([...v, createSection]))); }, [createSection]);
  const stepAt = (d: number) => createSteps[Math.min(createSteps.length - 1, Math.max(0, createSteps.indexOf(createSection) + d))];
  const idFor = (k: string) => (draftIds.current[k] ??= crypto.randomUUID());
  // 212.142: how many teams the field makes at the chosen size — the drafted teams once there are some. "Team v team" is
  // offered for exactly two (never a round robin); a Ryder Cup session is always team v team.
  const fieldN = groupRoster.filter(picked).length + guestPlayers.length;
  const scrambleSizeNow: 1 | 2 | 3 | 4 = scrambleTeamSize === 1 ? 1 : (scrambleSize ?? defaultScrambleSize(fieldN));
  const teamsNow = draftGroups && draftGroups.length
    ? draftGroups.reduce((n, g) => n + (g.a.length ? 1 : 0) + (g.b.length ? 1 : 0), 0)
    : (scrambleTeamSizes(fieldN, gameType === "lowdown" ? lowdownTeamSize : scrambleSizeNow)?.length ?? 0);
  const versusOffered = !session && (gameType === "lowdown" || (gameType === "scramble" && scrambleTeamSize !== 1)) && teamsNow === 2;
  const versusNow = !!session || (versusOffered && teamVersus);
  // 212.141: a Lowdown's teams are always stored one-leaderboard style (each group one team) — team v team reads them as
  // one match; a Ryder Cup Lowdown's groups are its matches, built by the Cup rule below
  const scrambleModeNow: "field" | "match" = gameType === "lowdown" ? "field" : versusNow ? "match" : "field";
  // 212.65 (v1.0 parity): BEST-BALL team skins is a 2 v 2 game — teams plus foursomes, built with the four-ball builders
  // (Match play → Team → Skins); head-to-head team skins is teams plus 1 v 1 matchups (Stroke play → Skins → Team skins)
  const bestBallTeamSkins = gameType === "skins" && teamMode && skinsTeamStyle === "best_ball";
  const teamGroupOneStep = oneStep && (isTeamGroupOneStep(gameType as GC.GameTypeOpt) || bestBallTeamSkins);
  // 212.58: match play and skins — teams (when on), 1 v 1 matchups and groups inside Create
  const matchOneStep = oneStep && isMatchOneStep(gameType as GC.GameTypeOpt) && !bestBallTeamSkins;
  // the format the four-ball-family rules (field sizes, groups unlocking, Review) should apply: best-ball team skins plays as four-ball
  const lineupKind = (bestBallTeamSkins ? "fourball" : gameType) as GC.GameTypeOpt;
  const matchHasMatchups = matchOneStep && gameType !== "colosseum" && (gameType === "match" || teamMode);   // 212.136: a Colosseum pairs everyone itself
  const draft = (() => {
    if (!oneStep || !pickedFav || !tee) return null;
    const holesCount = holesForLength(pickedFav.holes, matchLength).length;
    let gi = 0;
    // members are keyed by their account; each guest gets a fixed id for as long as the draft lasts
    const nineHoles = holesForLength(pickedFav.holes, matchLength) as { n: number; par: number }[];
    // 212.213: a nine-hole game's handicaps use the nine's own ratings from the first look; the server writes the same figure (0271)
    const rows = buildCreateRows("draft", holesCount).map((r: any) => ({ ...r, ...(holesCount === 9 ? { nine: nineFor((pickedFav.tees as CourseTee[]).find((t) => t.name === r.tee_name && t.rating === r.rating && t.slope === r.slope), nineHoles) } : {}), id: r.user_id ? idFor(`u:${r.user_id}`) : idFor(`g:${guestPlayers[gi++]?.id ?? gi}`) }));
    const base = { ...buildCreatePayload("000000"), id: "draft" };
    if (teamGroupOneStep) {
      // 212.43: teams, groups and foursomes from the draft line-up — the foursomes always derived by the shared rule
      const players = rows.map((r: any) => ({ ...r, team: draftLineup?.team[r.id] ?? null, tee_group: draftLineup ? (draftLineup.group[r.id] ?? null) : (r.tee_group ?? null), no_show: false, plays_along: !!draftAlong[r.id], scores: [] }));
      const game = { ...base, foursomes: draftLineup?.foursomes ?? (Array.isArray(base.foursomes) ? base.foursomes : []) };
      const assignments = players.map((p: any) => ({ player: p.id, group: p.tee_group as number | null }));
      return { game, players, rows, assignments };
    }
    if (matchOneStep) {
      // 212.58: teams (when on) and groups from the draft line-up; the matchups from the matchups builder
      const players = rows.map((r: any) => ({ ...r, team: teamMode ? (draftLineup?.team[r.id] ?? null) : null, tee_group: draftLineup ? (draftLineup.group[r.id] ?? null) : null, no_show: false, plays_along: !!draftAlong[r.id], scores: [] }));
      const game = { ...base, pairings: draftLineup?.pairings ?? [], foursomes: null };
      const assignments = players.map((p: any) => ({ player: p.id, group: p.tee_group as number | null }));
      return { game, players, rows, assignments };
    }
    const game = { ...base, foursomes: draftGroups ?? [] };
    const derived = SO.scrambleTeeAssignments(game as never, rows as never, draftGroups ?? []);
    // 212.188: a Lowdown's groups may be set apart from its teams (who rides together ≠ who scores together)
    const assignments0 = gameType === "lowdown" && draftTeeGroups ? rows.map((r: any) => ({ player: r.id as string, group: (draftTeeGroups[r.id] ?? null) as number | null })) : derived;
    // 212.189: a player playing along rides with a group (smallest with room, else their own) — they have a card too
    const rides = new Map(placeRiders(rows.map((r: any) => ({ id: r.id as string, tee_group: assignments0.find((t) => t.player === r.id)?.group ?? null, plays_along: !!draftAlong[r.id] }))).map((x) => [x.id, x.group]));
    const assignments = assignments0.map((a) => (rides.has(a.player) ? { ...a, group: rides.get(a.player)! } : a));
    // 212.195: a Cup scramble / Lowdown player carries their Cup side, as every other format's draft does — without it the
    // builders showed no team after a name, and Rebalance found nobody on either side and cleared the teams
    const players = rows.map((r: any) => ({ ...r, team: session && r.user_id ? (seed?.participantTeams?.[r.user_id] ?? null) : null, tee_group: assignments.find((t) => t.player === r.id)?.group ?? null, no_show: false, plays_along: !!draftAlong[r.id], scores: [] }));
    return { game, players, rows, assignments };
  })();
  const draftKeys = draft ? draft.players.map((p: any) => pkey(p)) : [];
  // 212.186: the field — everyone but those playing along (who may be on no team)
  const draftFieldKeys = draft ? draft.players.filter((p: any) => !p.plays_along).map((p: any) => pkey(p)) : [];
  const draftAlongRows = draft ? draft.players.filter((p: any) => p.plays_along).map((p: any) => ({ key: pkey(p), name: p.display_name as string, along: true })) : [];
  // 212.207 (cold review): a resumed setup's teams or matchups may still hold somebody who has since gone Out (or been unticked)
  const ghosts = !draft ? false : [...((draft.game.foursomes ?? []) as { a?: string[]; b?: string[] }[]).flatMap((f) => [...(f.a ?? []), ...(f.b ?? [])]), ...((draft.game.pairings ?? []) as { a?: string; b?: string }[]).flatMap((m) => [m.a, m.b])].some((k) => !!k && !draftKeys.includes(k));
  // 212.221 (cold review): the line-up waits for the members and the Cup's ticks. On a slow signal it was built from whoever was there first: the captains'
  // matchups were then never used, and a resumed setup lost its groups
  const playersReady = groupRoster.length > 0 && (!seed || resumedRef.current || tickedFor === seed);
  const draftProblem: string | null = !oneStep ? null : !draft ? "Pick a course first."
    : ghosts ? "Somebody in the teams or matchups isn't playing any more."
    : teamGroupOneStep ? teamGroupLineupProblem(lineupKind, draft.players as never, (draft.game.foursomes ?? []) as never)
    : matchOneStep ? matchLineupProblem(gameType as GC.GameTypeOpt, { teamMode, players: draft.players as never, pairings: (draft.game.pairings ?? []) as never, teams: (draft.game.teams ?? null) as never, keyOf: pkey as never })
    : !(draftGroups ?? []).length ? "Put the players into teams."
    : gameType === "lowdown" ? (lowdownSetupProblem(draftGroups, draftFieldKeys, { count: lowdownCount, exact: cupLowdownSize, sideNames: session ? [team1, team2] : undefined, noShows: draftAlongRows }) ?? (draftTeeGroups ? groupsProblem(draft.players as never) : null))   // 212.141; 212.188 free groups
    : scrambleSetupProblem(draftGroups, draftFieldKeys, scrambleModeNow, { size: scrambleTeamSize === 1 ? 1 : null, method: scrambleTeamSize === 1 ? "agreed" : scrambleHandicap, exact: cupScrambleSize, sideNames: session ? [team1, team2] : undefined, noShows: draftAlongRows });
  // 212.186: whoever the captains' plan leaves out of the matches (plays along, sits out) is IN the game, playing along —
  // ticked once the rows exist, in every format; a resumed draft keeps what it saved
  const alongSeeded = React.useRef(false);
  useEffect(() => {
    if (alongSeeded.current || !draft || !seed?.lineup?.exclude?.length || (resumedRef.current && !captainsReset)) return;
    const ids = draft.players.filter((x: any) => x.user_id && seed.lineup!.exclude.includes(x.user_id)).map((x: any) => x.id as string);
    if (!ids.length) return;
    alongSeeded.current = true;
    setDraftAlong((a) => { const next = { ...a }; for (const id of ids) next[id] = true; return next; });
  }, [draftKeys.join("|"), captainsReset]);
  const seenKeys = React.useRef<string[] | null>(null);
  /** 212.211: a scramble's or a Lowdown's teams as the captains set them in the Cup; null when they haven't */
  const captainsMatches = ((): ScrambleGroup[] | null => {
    if (!session || !draft || !seed?.lineup?.matches?.length || (gameType !== "scramble" && gameType !== "lowdown")) return null;
    const rowOf = new Map(draft.players.filter((x: any) => x.user_id).map((x: any) => [x.user_id as string, pkey(x)]));
    const keys = (ids: string[]) => ids.map((id) => rowOf.get(id)).filter((k): k is string => !!k);
    const ms = seed.lineup.matches.map((m, i) => ({ id: `match-${i + 1}`, name: `Match ${i + 1}`, a: keys(m.a), b: keys(m.b) })).filter((m) => m.a.length && m.b.length);
    return ms.length ? ms : null;
  })();
  // The Teams step opens on balanced teams. If players are added later the teams are suggested afresh (and it says
  // so); a removed player simply leaves their team.
  useEffect(() => {
    // 212.64 (owner, Oct 27, staging game 411862): SCRAMBLE only — this suggests scramble teams; when match play, skins,
    // Stableford and stroke play joined the one-step flow it ran for them too, and the save stored its "teams" as
    // foursomes, which the game room then drew as 2 v 2 match boxes on top of the real singles matchups.
    if ((createSection !== "teams" && !ghosts && !(captainsMatches && !draftGroups)) || !oneStep || teamGroupOneStep || matchOneStep || !draft || !playersReady) return;
    const keys = draftFieldKeys, placed = new Set((draftGroups ?? []).flatMap((g) => [...g.a, ...g.b]));   // 212.186: the field — plays-along players are placed nowhere
    const unplaced = keys.some((k) => !placed.has(k));
    // 212.211 (found by clicking a whole Cup through, Dec 30): a Cup session's teams are the captains' matchups. This suggested its own,
    // balanced by handicap, and never read them. Once set they are never suggested over: somebody added is placed by hand.
    if (captainsMatches) {
      const before = seenKeys.current; seenKeys.current = keys;
      if (!draftGroups) { setDraftGroups(captainsMatches.map((m) => ({ ...m, a: m.a.filter((k) => keys.includes(k)), b: m.b.filter((k) => keys.includes(k)) }))); setDraftTeeGroups(null); return; }
      // somebody who left the game leaves their team; back in it, they go back to the captains' match for them. Nobody else is moved.
      const back = before ? keys.filter((k) => !before.includes(k) && !placed.has(k)) : [];
      if (!back.length && [...placed].every((k) => keys.includes(k))) return;
      const next = draftGroups.map((g) => ({ ...g, a: g.a.filter((k) => keys.includes(k)), b: g.b.filter((k) => keys.includes(k)) }));
      for (const k of back) for (const s of ["a", "b"] as const) {
        const m = captainsMatches.find((x) => x[s].includes(k)), g = m && (next.find((x) => x.id === m.id) ?? (next.push({ ...m, a: [], b: [] }), next[next.length - 1]));
        if (m && g && g[s].length < m[s].length) g[s] = [...g[s], k];
      }
      setDraftGroups(next.filter((g) => g.a.length + g.b.length > 0));
      return;
    }
    if (!draftGroups || unplaced) {
      const size = gameType === "lowdown" ? lowdownTeamSize : scrambleSizeNow;   // 212.141 / 212.142: the size chosen on Format
      // the same handicap rule the Teams screen balances with (chBasis — a manual course handicap wins)
      const nh = (draft.game.holes_meta as unknown[]).length;
      const tp = draft.players.filter((p: any) => !p.plays_along).map((p: any) => ({ key: pkey(p), ch: Number(chBasis(p, draft.game.course_par, nh >= 18 ? undefined : nh) ?? 0), side: p.user_id ? seed?.participantTeams?.[p.user_id] ?? null : null }));
      // 212.68: a Cup scramble session — teams built WITHIN each side, side v side, at the session's team size
      setDraftGroups(session
        ? cupScrambleMatches(tp.filter((x) => x.side === "A"), tp.filter((x) => x.side === "B"), ((session.scrambleTeamSize ?? 2) as 2 | 3 | 4))   // 212.141: a Cup Lowdown too
        : (balanceScrambleTeams(tp, size, scrambleModeNow) ?? []));
      setDraftResuggested(!!draftGroups);
      setDraftTeeGroups(null);   // 212.188: new teams, new groups
    } else if ([...placed].some((k) => !keys.includes(k))) {
      setDraftGroups(draftGroups.map((g) => ({ ...g, a: g.a.filter((k) => keys.includes(k)), b: g.b.filter((k) => keys.includes(k)) })).filter((g) => g.a.length + g.b.length > 0));
    }
  }, [createSection, ghosts, playersReady, oneStep, draftFieldKeys.join("|"), scrambleTeamSize, scrambleModeNow, gameType === "lowdown" ? lowdownTeamSize : 0]);
  // 212.142: a new size or scoring (one leaderboard ↔ team v team) chosen on Format re-suggests the scramble's teams
  const chooseScrambleSize = (n: 2 | 3 | 4) => { setScrambleSize(n); if (!session) setDraftGroups(null); };
  // 212.142 (cold review): a scramble's drafted teams must match how it's scored — match-shaped teams under one
  // leaderboard (an older draft, or a field that grew past two teams) or one-team groups under team v team are suggested
  // again at the chosen size, never left half-hidden
  useEffect(() => {
    if (gameType !== "scramble" || session || !draftGroups || !draftGroups.length || scrambleTeamSize === 1) return;
    const matchShaped = draftGroups.some((g) => g.b.length > 0);
    if (matchShaped !== (scrambleModeNow === "match")) setDraftGroups(null);
  }, [gameType, scrambleModeNow, draftGroups, scrambleTeamSize]);
  const chooseVersus = (v: boolean) => { applyGuidedFormatPatch(setGuidedTeamVersus(v)); if (gameType === "scramble" && !session) setDraftGroups(null); };
  // 212.141: a Lowdown's allowance follows its scores-that-count and team size (USGA's table; the owner's for threes) —
  // set whenever they change; the organizer can still type another figure in the allowance field
  // 212.141 (cold review): once teams are drafted, the scores to choose from are the smallest team's (the rotation) —
  // 5 players in teams of 3 make 3 + 2, so "best 2" is "all 2 count" (100%), not best 2 of 3 (90%)
  const draftPool = (() => { const sz = (draftGroups ?? []).map((g) => g.a.length).filter((n) => n > 0); return sz.length && !session ? Math.min(...sz) : null; })();
  const lowdownSizeNow = (cupLowdownSize ?? (lowdownRotation ? draftPool : null) ?? lowdownTeamSize) as 2 | 3 | 4;
  const applyLowdown = (patch: LowdownSettingsPatch) => {
    const size = (cupLowdownSize ?? patch.teamSize ?? (lowdownRotation ? draftPool : null) ?? lowdownTeamSize) as 2 | 3 | 4;
    const count = Math.min(patch.count ?? lowdownCount, size) as 1 | 2 | 3 | 4;
    if (patch.teamSize) setLowdownTeamSize(patch.teamSize);
    setLowdownCount(count);
    if (patch.rotation != null) setLowdownRotation(patch.rotation);
    // the rotation alone doesn't change the default — a typed allowance survives it
    if (patch.teamSize != null || patch.count != null || Object.keys(patch).length === 0) {
      const pct = lowdownDefaultAllowance(count, size, versusNow ? "match" : "stroke").pct;
      setAllowancePct(pct); setAllowanceInput(String(pct));
    }
    if (patch.teamSize && patch.teamSize !== lowdownTeamSize && !session) setDraftGroups(null);   // re-suggest teams at the new size
  };
  // on choosing the Lowdown, switching family, or when the drafted teams change the pool — never on resuming a draft
  // (the organizer's saved allowance comes back as they left it; the cold review caught a resume resetting it)
  const lowdownApplied = React.useRef(false);
  useEffect(() => {
    if (gameType !== "lowdown") { lowdownApplied.current = false; return; }
    if (resumedRef.current && !lowdownApplied.current) { lowdownApplied.current = true; return; }
    lowdownApplied.current = true;
    applyLowdown({});
  }, [gameType, versusNow, draftPool]);
  // ── 212.43: the four-ball family's draft line-up — Manage Game's own editors, given draft handlers that apply the
  // SAME shared rules as its save handlers (lib/structure-ops, lib/grouping, lib/balance-teams) to the phone's draft.
  // 212.60 (owner, Oct 27: moving a matchup moved only one player): every change is applied to the LATEST line-up — the
  // groups builder sets each member of a unit in turn, and a change built from a stale copy lost all but the last.
  const draftRows = draft?.players ?? [];
  const updateLineup = (change: (current: any[]) => any[]) => {
    if (!draft) return;
    setDraftLineup((l) => {
      const current = draftRows.map((x: any) => ({ ...x, team: l?.team[x.id] ?? x.team ?? null, tee_group: l ? (l.group[x.id] ?? null) : (x.tee_group ?? null), plays_along: !!draftAlong[x.id] }));
      const changed = change(current);
      // 212.189: a player playing along rides with a group once groups exist (smallest with room, else their own)
      const rides = new Map(placeRiders(changed as never).map((r) => [r.id, r.group]));
      const next = changed.map((x: any) => (rides.has(x.id) ? { ...x, tee_group: rides.get(x.id) } : x));
      const game = { ...draft.game, foursomes: l?.foursomes ?? draft.game.foursomes };
      const foursomes = SO.teamPlayFoursomesAfter(game as never, next as never) ?? ((game.foursomes ?? []) as any[]);
      return { team: Object.fromEntries(next.map((x) => [x.id, x.team ?? null])), group: Object.fromEntries(next.map((x) => [x.id, x.tee_group ?? null])), foursomes, pairings: l?.pairings };
    });
  };
  const applyLineup = (nextPlayers: any[]) => updateLineup(() => nextPlayers);
  const playingHcp = (x: any) => applyAllowance(chBasis(x, draft!.game.course_par, (draft!.game.holes_meta as unknown[]).length), draft!.game.allowance_pct ?? 100);
  const suggestGroups = (ps: any[]) => {
    const t = draft!.game.teams as { key: string }[] | null;
    if (!t || t.length !== 2) return ps;
    const r = balancedTeamGroups(ps.filter((x) => !x.no_show && !x.plays_along && x.team).map((x) => ({ id: x.id, team: x.team, playingHandicap: playingHcp(x) })), [t[0].key, t[1].key], { oneShortGroup: allowsOneShortGroup(gameType) });
    const by = new Map(r.assignments.map((a) => [a.playerId, a.group]));
    return ps.map((x) => ({ ...x, tee_group: by.get(x.id) ?? null }));
  };
  /** 212.211: in a Cup session, making matchups replaces the captains' — ask */
  const okToRemakeCaptains = async (): Promise<boolean> => !(session && seed?.lineup?.matches?.length) || !(((draft?.game.foursomes ?? []) as { a?: string[]; b?: string[] }[]).some((x) => x.a?.length && x.b?.length))
    || askConfirm({ title: "Replace the matchups?", message: "The captains’ matchups are replaced with new ones.", confirmLabel: "Replace", cancelLabel: "Keep them", danger: true });
  const draftHandlers = {
    // 212.58: the matchups builder saves on every change — into the draft
    onSetPairings: async (pairings: { a: string; b: string }[]) => { setDraftLineup((l) => ({ team: l?.team ?? {}, group: l?.group ?? {}, foursomes: l?.foursomes ?? [], pairings })); },
    onSetTeam: async (pl: any, team: string | null) => { updateLineup((ps) => ps.map((x: any) => (x.id === pl.id ? { ...x, team } : x))); },
    // 212.188: a Lowdown's groups, apart from its teams — starting from the derived groups the first time
    onSetLowdownTeeGroup: async (pl: any, group: number | null) => { if (!draft) return; setDraftTeeGroups((g) => ({ ...(g ?? Object.fromEntries(draft.players.map((x: any) => [x.id, x.tee_group ?? null]))), [pl.id]: group })); },
    onLowdownEvenGroups: async () => {
      if (!draft) return;
      const field: GPlayer[] = draft.players.filter((x: any) => !x.no_show && !x.plays_along).map((x: any) => ({ id: x.id, userId: x.user_id ?? null, isGuest: !!x.is_guest, guestOf: x.guest_of ?? null }));
      const r = randomTeeGroups(field, 4);
      const by = new Map(r.assignments.map((a) => [a.playerId, a.group]));
      setDraftTeeGroups(Object.fromEntries(draft.players.map((x: any) => [x.id, by.get(x.id) ?? null])));
    },
    onLowdownGroupsFollowTeams: async () => { setDraftTeeGroups(null); },
    // 212.186: plays along — out of every unit and matchup (the foursomes re-derive without them; their pairing is dropped)
    onSetPlaysAlong: async (pl: any, next: boolean) => {
      setDraftAlong((a) => ({ ...a, [pl.id]: next }));
      const k = pkey(pl);
      if (draftLineup || teamGroupOneStep || matchOneStep) updateLineup((ps) => ps.map((x: any) => (x.id === pl.id ? { ...x, plays_along: next } : x)));
      if (next) setDraftLineup((l) => (l ? { ...l, pairings: (l.pairings ?? []).filter((p) => p.a !== k && p.b !== k) } : l));
      if (next) setDraftGroups((gs) => (gs ? gs.map((g) => ({ ...g, a: g.a.filter((m) => m !== k), b: g.b.filter((m) => m !== k) })) : gs));
    },
    onBalanceTeams: async () => {
      if (!draft) return null;
      const r = balanceTeams(draft.game as never, draft.players as never, new Set());
      if (!r.teams.length) return null;
      if (r.unrated.length) return { changed: 0, summary: "", unrated: r.unrated };
      applyLineup(draft.players.map((x: any) => { const a = r.assignments.find((y) => y.id === x.id); return a ? { ...x, team: a.team } : x; }));
      return { changed: r.assignments.length, summary: balanceSummary(r), unrated: [] };
    },
    onSetTeeGroup: async (pl: any, group: number | null) => { updateLineup((ps) => ps.map((x: any) => (x.id === pl.id ? { ...x, tee_group: group } : x))); },
    onSetTeamGroupSlot: async (current: any, next: any, group: number) => { updateLineup((ps) => applyTeamGroupSlotMove(ps as never, current?.id || null, next?.id || null, group) as any[]); },
    onSetAltShotFirstDriver: async (fid: string, side: "a" | "b", key: string) => { if (draft) setDraftLineup((l) => l && { ...l, foursomes: SO.altShotFirstDriverFoursomes((draft.game.foursomes ?? []) as never, fid, side, key) }); },
    onSetTrifectaPairing: async (fid: string, cross: boolean) => { if (draft) setDraftLineup((l) => l && { ...l, foursomes: SO.trifectaSwapFoursomes((draft.game.foursomes ?? []) as never, fid, cross) }); },
    onBalanceGroups: async () => {
      if (!draft) return;
      const t = draft.game.teams as { key: string }[] | null;
      // 212.196: only where the groups ARE the matches (four-ball family). A team Colosseum or team singles has teams too, and
      // got 2 v 2 groups built for it: the players left over had no group (Create stayed off), and singles were split up
      if (teamGroupOneStep && t && t.length === 2) { if (!(await okToRemakeCaptains())) return; applyLineup(suggestGroups(draft.players)); return; }
      // 212.61: match play — the matches two to a group; individual formats — balanced threes and fours (guests with their sponsor)
      const pairings = ((draft.game.pairings ?? []) as { a: string; b: string }[]).filter((x) => x.a && x.b);
      if (pairings.length) { const by = groupsFromMatches(pairings); updateLineup((ps) => ps.map((x: any) => ({ ...x, tee_group: by.get(pkey(x)) ?? null }))); return; }
      // 212.196: the players in the contest first; whoever plays along is placed after (updateLineup → placeRiders) — shuffled in
      // with the rest they could leave one contestant alone in a group, which can't be created
      const field: GPlayer[] = draft.players.filter((x: any) => !x.no_show && !x.plays_along).map((x: any) => ({ id: x.id, userId: x.user_id ?? null, isGuest: !!x.is_guest, guestOf: x.guest_of ?? null }));
      const r = randomTeeGroups(field, 4);
      const by = new Map(r.assignments.map((a) => [a.playerId, a.group]));
      updateLineup((ps) => ps.map((x: any) => ({ ...x, tee_group: by.get(x.id) ?? null })));
    },
    // 212.61: a unit (a matchup) moves in ONE draft change
    onSetUnitGroup: async (members: any[], group: number | null) => { const ids = new Set(members.map((m) => m.id)); updateLineup((ps) => ps.map((x: any) => (ids.has(x.id) ? { ...x, tee_group: group } : x))); },
    // "Build balanced matchups": like plays like — the same rule as Manage Game (lib/grouping + lib/structure-ops)
    onBalanceMatchups: async () => {
      if (!draft) return;
      const t = draft.game.teams as { key: string }[] | null;
      if (!t || t.length !== 2 || !(await okToRemakeCaptains())) return;
      const r = balancedTeamMatchups(draft.players.filter((x: any) => !x.no_show && !x.plays_along && x.team).map((x: any) => ({ id: x.id, team: x.team, playingHandicap: playingHcp(x) })), [t[0].key, t[1].key], { oneShortGroup: allowsOneShortGroup(gameType) });
      const by = new Map(r.assignments.map((a) => [a.playerId, a.group]));
      const built = draft.players.map((x: any) => ({ ...x, tee_group: by.get(x.id) ?? null }));
      const rides = new Map(placeRiders(built as never).map((r) => [r.id, r.group]));   // 212.189
      const next = built.map((x: any) => (rides.has(x.id) ? { ...x, tee_group: rides.get(x.id) } : x));
      setDraftLineup({ team: Object.fromEntries(next.map((x: any) => [x.id, x.team ?? null])), group: Object.fromEntries(next.map((x: any) => [x.id, x.tee_group ?? null])),
        foursomes: SO.balancedMatchupFoursomes(draft.game as never, next as never, playingHcp as never) });
    },
    // Start over (owner, Oct 26): clear every team choice (and so the groups), or just the groups
    onStartOverTeams: async () => { updateLineup((ps) => ps.map((x: any) => ({ ...x, team: null, tee_group: null }))); },
    onClearGroups: async () => { updateLineup((ps) => ps.map((x: any) => ({ ...x, tee_group: null }))); },
    // 212.60: Start over for the matchups (and so the groups, which are built from them)
    onClearPairings: async () => { setDraftLineup((l) => ({ team: l?.team ?? {}, group: Object.fromEntries(Object.keys(l?.group ?? {}).map((k) => [k, null])), foursomes: l?.foursomes ?? [], pairings: [] })); },
  };
  // Groups open once the teams are set: everyone on a team, both teams the same size, and an even number each
  // (owner, Oct 26) — a 2 v 2 group needs two from each side.
  const teamCounts = (() => {
    if (!draft || !teamGroupOneStep) return null;
    const t = (draft.game.teams ?? []) as { key: string; name: string }[];
    const field = draft.players.filter((y: any) => !y.plays_along);   // 212.186: plays along = in no unit
    return { names: t.map((x) => x.name), counts: t.map((x) => field.filter((y: any) => y.team === x.key).length), unassigned: field.filter((y: any) => !y.team).length };
  })();
  // 212.45 (owner, Oct 26): an odd four-ball / trifecta field opens the groups at 4 v 3, 6 v 5 … — one group plays 2 v 1
  const groupsOpen = !!teamCounts && teamCounts.unassigned === 0 && teamCounts.counts.length === 2 && teamSizesFitGroups(lineupKind, teamCounts.counts[0], teamCounts.counts[1]);
  const oneShort = allowsOneShortGroup(gameType);
  // 212.45 (owner, Oct 26): NOTHING is picked by default — the organizer puts players on teams (or taps "Balance by
  // handicap"), then builds the groups (or taps "Build balanced matchups" / "Build even groups"). Choices already made
  // are kept when players are added or removed; a new player simply has no team yet.
  useEffect(() => {
    // 212.221: a Cup session's teams and matchups come from the Cup, so Review has them too. Going there without opening Teams said "8 players aren't on a team yet"
    const here = createSection === "teams" || (!!session && createSection === "review");
    if ((!here && !ghosts) || !(teamGroupOneStep || matchOneStep) || !draft || !playersReady) return;
    const ids = draft.players.map((x: any) => x.id);
    const known = draftLineup ? Object.keys(draftLineup.team) : [];
    const cupSide = (x: any): string | null => (session && x.user_id ? (seed?.participantTeams?.[x.user_id] ?? null) : null);   // 212.68: the Cup set the sides
    // 212.183: a Cup session's sides are re-applied even when nothing changed (a resumed draft can't leave anyone "no team yet")
    const sidesOff = !!session && draft.players.some((x: any) => x.user_id && cupSide(x) && draftLineup?.team[x.id] !== cupSide(x));
    if (!sidesOff && draftLineup && !ids.some((id: string) => !known.includes(id)) && !known.some((id) => !ids.includes(id))) return;
    // 212.178: the captains' plan sets the groups the first time (a resumed draft keeps its own)
    const planned = seed?.lineup && !draftLineup ? seed.lineup : null;
    applyLineup(draft.players.map((x: any) => ({ ...x, team: cupSide(x) ?? draftLineup?.team[x.id] ?? null, tee_group: (planned && x.user_id ? planned.groups[x.user_id] : undefined) ?? draftLineup?.group[x.id] ?? null })));
    if (planned && planned.pairs.length) {
      const rowOf = new Map(draft.players.filter((x: any) => x.user_id).map((x: any) => [x.user_id, pkey(x)]));
      const pairings = planned.pairs.map((p) => ({ a: rowOf.get(p.a), b: rowOf.get(p.b) })).filter((p): p is { a: string; b: string } => !!p.a && !!p.b);
      if (pairings.length) setDraftLineup((l) => ({ team: l?.team ?? {}, group: l?.group ?? {}, foursomes: l?.foursomes ?? [], pairings }));
    }
  }, [createSection, ghosts, playersReady, teamGroupOneStep, draftKeys.join("|")]);
  // 212.184/185/186: the matches the line-up makes for a Cup session — one rule for Review and for Create (which sets the
  // session to this when it's short). Singles: filled pairings. Colosseum: every player on one side v every player on
  // the other (A × B). Scramble / Lowdown: team-v-team groups. Four-ball family: every group with players on both
  // sides (a 2 v 1 counts); a Trifecta foursome is three matches. Players who play along are in none of these.
  const sessionMatchesMade = (): number => {
    if (!draft) return 0;
    // 212.195: Colosseum FIRST — it is a matchOneStep format too, and asking for its pairings (it has none) read "0 matches"
    // and stopped every Cup Colosseum from being created (212.186 merged two copies of this rule in the wrong order)
    return gameType === "colosseum" ? colosseumMatchCountFor({ game_type: "colosseum", teams: draft.game.teams }, draft.players as never)
      : matchOneStep ? ((draft.game.pairings ?? []) as { a: string; b: string }[]).filter((x) => x.a && x.b).length
      : gameType === "scramble" || gameType === "lowdown" ? (draftGroups ?? []).filter((g) => g.a.length && g.b.length).length
      : ((draft.game.foursomes ?? []) as { a: string[]; b: string[] }[]).filter((f) => f.a.length > 0 && f.b.length > 0).length * (gameType === "trifecta" ? 3 : 1);
  };
  const oneStepReviewLines = () => {
    if (matchOneStep && draft) {
      // 212.58: match play / skins — teams (when on), matchups, optional groups
      const t = (draft.game.teams ?? []) as { key: string; name: string }[];
      const pairs = ((draft.game.pairings ?? []) as { a: string; b: string }[]).filter((x) => x.a && x.b);
      const grouped = draft.players.filter((x: any) => x.tee_group != null).length;
      const groupCount = new Set(draft.players.map((x: any) => x.tee_group).filter((g: any) => g != null)).size;
      return [
        { ok: !!pickedFav && !!tee, label: "Course", value: pickedFav ? `${pickedFav.name}${tee ? ` · ${tee.name} tees` : ""}` : "Pick a course" },
        { ok: true, label: "Date", value: new Date(`${matchDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) },
        { ok: !!gameType, label: "Game", value: formatReviewLabel({ gameType, teamMode, skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode, scrambleTeamSize, scrambleHandicap, scrambleMinDrives, fmtFamily, teamVersus: versusNow, lowdownTeamSize: lowdownSizeNow, lowdownCount, lowdownRotation } as never) },
        { ok: draft.players.length > 0, label: "Players", value: String(draft.players.length) },
        ...(teamMode ? [{ ok: draft.players.every((x: any) => !!x.team), label: "Teams", value: t.map((x) => `${x.name} ${draft.players.filter((y: any) => y.team === x.key).length}`).join(" · ") }] : []),
        ...(matchHasMatchups ? [(() => { const mp = matchupsProblem(gameType as GC.GameTypeOpt, { teamMode, players: draft.players as never, pairings: (draft.game.pairings ?? []) as never, teams: (draft.game.teams ?? null) as never, keyOf: pkey as never });
          return { ok: !mp, label: "Matchups", value: mp ?? `${pairs.length} ${pairs.length === 1 ? "match" : "matches"}` }; })()] : []),
        { ok: !groupsProblem(draft.players as never), label: "Groups", value: groupsProblem(draft.players as never) ?? (grouped ? `${groupCount} ${groupCount === 1 ? "group" : "groups"}` : "None — everyone keeps their own card") },
        ...(session ? [(() => { const pl = plannedMatchesLine(session.plannedMatchCount, sessionMatchesMade(), draft.players.filter((x: any) => x.plays_along).map((x: any) => x.display_name), { each: session.pointsPerMatch, cupTotal: session.cupTotalPoints });
          return { ok: pl.ok, warn: pl.warn, label: `${session.name}`, value: pl.value }; })()] : []),
        { ok: !flightBlocked, label: "Flights", value: flightMode === "oneoff" ? `${flightCount} flights ready` : "Off" },
      ];
    }
    if (teamGroupOneStep && draft) {
      // 212.43: a four-ball-family line-up
      const t = (draft.game.teams ?? []) as { key: string; name: string }[];
      const fs = (draft.game.foursomes ?? []) as any[];
      const lineupOk = !draftProblem;
      return [
        { ok: !!pickedFav && !!tee, label: "Course", value: pickedFav ? `${pickedFav.name}${tee ? ` · ${tee.name} tees` : ""}` : "Pick a course" },
        { ok: true, label: "Date", value: new Date(`${matchDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) },
        { ok: !!gameType, label: "Game", value: formatReviewLabel({ gameType, teamMode, skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode, scrambleTeamSize, scrambleHandicap, scrambleMinDrives, fmtFamily, teamVersus: versusNow, lowdownTeamSize: lowdownSizeNow, lowdownCount, lowdownRotation } as never) },
        { ok: draft.players.length > 0, label: "Players", value: String(draft.players.length) },
        { ok: draft.players.every((x: any) => !!x.team), label: "Teams", value: t.map((x) => `${x.name} ${draft.players.filter((y: any) => y.team === x.key).length}`).join(" · ") },
        { ok: lineupOk, label: "Groups", value: lineupOk ? (fs.some((f) => (f.a ?? []).length !== 2 || (f.b ?? []).length !== 2)
            ? `${fs.length} groups — one plays 2 v 1` : `${fs.length} group${fs.length === 1 ? "" : "s"} of 2 v 2`) : (draftProblem as string) },
        ...(session ? [(() => { const pl = plannedMatchesLine(session.plannedMatchCount, sessionMatchesMade(), draft.players.filter((x: any) => x.plays_along).map((x: any) => x.display_name), { each: session.pointsPerMatch, cupTotal: session.cupTotalPoints });
          return { ok: pl.ok, warn: pl.warn, label: `${session.name}`, value: pl.value }; })()] : []),
        { ok: !flightBlocked, label: "Flights", value: flightMode === "oneoff" ? `${flightCount} flights ready` : "Off" },
      ];
    }
    const n = draftKeys.length, groups = draftGroups ?? [];
    const sizes = groups.map((g) => g.a.length + g.b.length), tees = draft ? new Set(draft.assignments.map((a) => a.group).filter((x) => x != null)) : new Set();
    return [
      { ok: !!pickedFav && !!tee, label: "Course", value: pickedFav ? `${pickedFav.name}${tee ? ` · ${tee.name} tees` : ""}` : "Pick a course" },
      { ok: true, label: "Date", value: new Date(`${matchDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) },
      { ok: !!gameType, label: "Game", value: formatReviewLabel({ gameType, teamMode, skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode, scrambleTeamSize, scrambleHandicap, scrambleMinDrives, fmtFamily, teamVersus: versusNow, lowdownTeamSize: lowdownSizeNow, lowdownCount, lowdownRotation } as never) },
      { ok: n > 0, label: "Players", value: String(n) },
      { ok: !draftProblem, label: scrambleModeNow === "match" || (gameType === "lowdown" && session) ? "Matches" : "Teams", value: draftProblem ? draftProblem : scrambleModeNow === "match" || (gameType === "lowdown" && session) ? `${groups.length} match${groups.length === 1 ? "" : "es"}` : (new Set(sizes).size === 1 ? `${groups.length} team${groups.length === 1 ? "" : "s"} of ${sizes[0]}` : `${groups.length} teams of ${[...new Set(sizes)].sort().join(" and ")}`) },
      { ok: !draftProblem, label: "Groups", value: tees.size ? `${tees.size} group${tees.size === 1 ? "" : "s"} on the course` : "—" },
        ...(session && draft ? [(() => { const pl = plannedMatchesLine(session.plannedMatchCount, sessionMatchesMade(), draft.players.filter((x: any) => x.plays_along).map((x: any) => x.display_name), { each: session.pointsPerMatch, cupTotal: session.cupTotalPoints });
          return { ok: pl.ok, warn: pl.warn, label: `${session.name}`, value: pl.value }; })()] : []),
      { ok: !flightBlocked, label: "Flights", value: flightMode === "oneoff" ? `${flightCount} flights ready` : "Off" },
    ];
  };
  /** The index a member typed for themselves becomes their profile's. One typed for somebody else is for this game only (212.209:
   *  a club handicap belongs to the member and the club's admins), and the game's row says so. */
  const saveOwnIndex = async () => {
    if (idxVal == null || idxVal === profileIdx) return;
    const { error } = await hit(supabase.from("profiles").update({ handicap_index: idxVal }, { count: "exact" }).eq("id", user.id));
    if (error) notifyError("The game was created, but your new handicap index couldn't be saved to your profile. Set it in Profile.");
  };
  /** The tee time and its game know about each other only through this. */
  const linkTeeTime = (teeTimeId: string, gameId: string) => write(supabase.rpc("link_tee_time_game", { p_tee_time_id: teeTimeId, p_game_id: gameId }), "The game was created, but its tee time doesn't show it");
  const createOneStep = async (announce: boolean) => {
    if (!pickedFav || !tee || !draft) { setErr("Pick a course (from your favorites)."); return; }
    if (!playersReady) { setErr(rosterLs.failed ? "Your club's members didn't load, so the game would have no players. Tap Retry first." : "Your club's members are still loading. Try again in a moment."); return; }   // 212.221: a draft saved then had nobody in it
    if (announce && draftProblem) { setErr(draftProblem); return; }
    if (flightBlocked) { setErr("Some players need a handicap index before this event can be flighted — set them under Flights, or turn flights off."); return; }
    // 212.66 (the v1.0 parity check): v1.0's Create refused split skins above four players — the one-step save must too
    if (GC.splitSkinsTooBig(gameType, teamMode, skinsMode, draft.players.length)) {
      setErr("Split skins is best for up to 4 players. For a bigger group, use Team skins or 1:1 matchups, or switch Skins to carryover.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const gameId = crypto.randomUUID();
      // 212.58: match play and skins carry their matchups (keyed by the draft ids, which the rows keep)
      const payload = { ...buildCreatePayload(makeCode()), id: gameId, ...(matchOneStep ? { pairings: (draft.game.pairings ?? []) } : {}) };
      const rows = draft.rows.map(({ game_id: _g, ...r }: any) => ({ ...r, plays_along: !!draftAlong[r.id] }));   // 212.186
      // scramble: its teams ARE the foursomes; the four-ball family: each player's team, plus the 2 v 2 foursomes
      // 212.64: match play, skins, Stableford, stroke play never have foursomes (v1.0 parity)
      const foursomes = teamGroupOneStep ? ((draft.game.foursomes ?? []) as any[]) : matchOneStep ? [] : (draftGroups ?? []);
      const { error } = await supabase.rpc("create_game_complete", {
        p_game: payload, p_players: rows.map(({ nine: _nine, ...r }: any) => r),   // 212.213: the server works out the nine itself
        // 212.68: a Cup session carries every player's side (Cup scoring reads it — a scramble's too); otherwise as before
        p_teams: session ? draft.players.filter((x: any) => x.user_id && seed?.participantTeams?.[x.user_id]).map((x: any) => ({ player: x.id, team: seed!.participantTeams![x.user_id] }))
          : (teamGroupOneStep || (matchOneStep && teamMode)) ? draft.players.filter((x: any) => !!x.team).map((x: any) => ({ player: x.id, team: x.team })) : [],
        p_groups: draft.assignments.filter((a) => a.group != null),
        p_foursomes: foursomes.length ? foursomes : null, p_announce: announce,
      });
      if (error) throw error;
      // the same follow-ups as today's Create (create() below)
      await saveOwnIndex();
      // the club's activity feed hears about a draft only when it is sent (Manage Game → Send to players)
      if (announce) await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "game_created", group_id: activeGroupId, summary: `Created the game "${payload.name}" at ${pickedFav.name}` });
      // 212.68: a Ryder Cup session — link the game to its session, only if the session is still unlinked (v1.0's rule);
      // otherwise remove the game again and say so, so a session can never have two games
      if (session) {
        const { data: linkedSession, error: linkErr } = await supabase.from("competition_sessions").update({ game_id: gameId })
          .eq("id", session.sessionId).eq("competition_id", session.competitionId).is("game_id", null).select("id").maybeSingle();
        if (linkErr || !linkedSession) {
          const { error: undoErr } = await supabase.rpc("delete_game", { p_game: gameId, p_delete_rounds: true });
          throw new Error(`The game was not linked to the Ryder Cup session: ${linkErr?.message || "the session was already linked or no longer exists"}.${undoErr ? ` A spare copy named "${payload.name}" is still in Games. Delete it there.` : ""}`);
        }
        // 212.200 (owner, Dec 28): the session's count follows what was made, up or down, logged with who and why
        const made = sessionMatchesMade();
        if (session.plannedMatchCount && made > 0 && made !== session.plannedMatchCount) {   // 212.200: either way, every format (0266)
          const along = draft.players.filter((x: any) => x.plays_along).map((x: any) => x.display_name);
          const reason = along.length ? `${along.join(", ")} ${along.length === 1 ? "plays" : "play"} along` : `${made} ${made === 1 ? "match" : "matches"} made from the field`;
          const { error: adjErr } = await supabase.rpc("set_session_actual_matches", { p_session: session.sessionId, p_count: made, p_reason: reason });
          if (adjErr) setErr(`The game was created, but the session still says ${session.plannedMatchCount} matches: ${adjErr.message}`);
        }
      }
      if (seed?.teeTimeId) {
        if (await linkTeeTime(seed.teeTimeId, gameId)) {
          await quiet(supabase.from("group_activity").insert({ group_id: activeGroupId, actor_user_id: user.id, action: "tt_game_linked", summary: `created a game from this tee time ("${payload.name}")`, meta: { tee_time_id: seed.teeTimeId, game_id: gameId } }), "the tee time's activity list");
        }
      }
      doneRef.current = true;
      clearSetupDraft(activeGroupId, draftSourceId);
      // Create game → the scorecard; sharing is in Manage Game → Review. Save draft → Manage Game, where the Draft
      // banner's "Send to players" tells everyone when it's ready (owner, Oct 25).
      if (announce) onCreated(gameId, "play");   // owner, Oct 25: straight to the scorecard
      else onCreated(gameId, "setup", "overview");
    } catch (e: any) {
      setErr(failureMessage("Couldn't create the game", e));
      setBusy(false);
    }
  };

  const create = async () => {
    if (!pickedFav || !tee) {
      setErr("Pick a course (from your favorites).");
      return;
    }
    if (seed?.competitionSession && gameType !== seed.competitionSession.format) {
      setErr(`This Ryder Cup session is ${GC.gameTypeLabel(seed.competitionSession.format)}. Keep that format here, or cancel and change the session from the Ryder Cup.`);
      return;
    }
    if (seed?.competitionSession && (gameType === "match" || gameType === "colosseum") && !teamMode) {
      setErr(gameType === "colosseum" ? "A Ryder Cup Colosseum plays side against side. Keep Team Colosseum turned on so the result can roll into the Ryder Cup score." : "Ryder Cup Singles is a team match. Keep Team match turned on so the result can roll into the Ryder Cup score.");
      return;
    }
    if (seed?.competitionSession?.format === "trifecta" && teamScoreMode !== "best_ball") {
      setErr("Ryder Cup Trifecta uses two Singles matches and one Four-Ball match per foursome. Keep Best ball selected.");
      return;
    }
    if (seed?.competitionSession) {
      if (guestPlayers.length) { setErr("Ryder Cup sessions currently use the registered Ryder Cup roster only. Remove guests before creating this session."); return; }
      const cupRoster = new Set(seed.rosterIds ?? seed.memberIds);
      const outside = groupRoster.filter((p) => selectedPlayers[p.id] && !cupRoster.has(p.id));
      if (outside.length) { setErr(`Ryder Cup sessions can only use the Ryder Cup roster. Remove: ${outside.map((p) => p.display_name).join(", ")}.`); return; }
    }
    if (flightBlocked) {
      setErr(idxVal == null
        ? "Enter your own handicap index before flighting this event."
        : `${flightNeedsHcp.length} player${flightNeedsHcp.length === 1 ? "" : "s"} need a handicap index before this event can be flighted — set them under Flights, or turn flights off.`);
      return;
    }
    // Validate the full setup before the first database write. A rejected setup must never
    // leave an orphan games row behind.
    const skinsFieldCount = groupRoster.filter(picked).length + guestPlayers.length;
    if (GC.splitSkinsTooBig(gameType, teamMode, skinsMode, skinsFieldCount)) {
      setErr("Split skins is best for up to 4 players. For a bigger group, use Team skins or 1:1 matchups, or switch Skins to carryover.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const payload = buildCreatePayload(makeCode());   // 212.41: one builder for both Create flows
      const holesMeta = payload.holes_meta;
      const { data: game, error } = await supabase
        .from("games")
        .insert(payload)
        .select()
        .single();
      if (error || !game) throw error || new Error("Could not create game");
      // Remember the creator's handicap: if they overrode the prefilled value,
      // save it back to their profile so it persists as the new default.
      await saveOwnIndex();
      // Add creator plus any selected group members immediately, so group games do not require join codes.
      const rows = buildCreateRows(game.id, holesMeta.length);   // 212.41: one builder for both Create flows
      const seededRows = seed?.participantTeams
        ? rows.map((row) => row.user_id ? { ...row, team: seed.participantTeams?.[row.user_id] ?? null } : row)
        : rows;
      const { error: e2 } = await supabase.from("game_players").insert(seededRows);
      if (e2) throw e2;
      await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "game_created", group_id: activeGroupId, summary: `Created the game "${game.name}" at ${pickedFav.name}` });
      // P4 handoff: link this game back to the originating tee time and record it
      // in the tee-time activity trail (tt_ actions are kept out of the Money log).
      if (seed?.teeTimeId) {
        if (await linkTeeTime(seed.teeTimeId, game.id)) {
          await quiet(supabase.from("group_activity").insert({ group_id: activeGroupId, actor_user_id: user.id, action: "tt_game_linked", summary: `created a game from this tee time ("${game.name}")`, meta: { tee_time_id: seed.teeTimeId, game_id: game.id } }), "the tee time's activity list");
        }
      }
      if (seed?.competitionSession) {
        const cs = seed.competitionSession;
        const { data: linkedSession, error: linkErr } = await supabase.from("competition_sessions").update({ game_id: game.id })
          .eq("id", cs.sessionId).eq("competition_id", cs.competitionId).is("game_id", null).select("id").maybeSingle();
        if (linkErr || !linkedSession) {
          const { error: undoErr } = await hit(supabase.from("games").delete({ count: "exact" }).eq("id", game.id).eq("created_by", user.id));
          throw new Error(`The game was not linked to the Ryder Cup session: ${linkErr?.message || "the session was already linked or no longer exists"}.${undoErr ? ` A spare copy named "${game.name}" is still in Games. Delete it there.` : ""}`);
        }
      }
      // Each seeded player is told by the database trigger notify_game_added (0165), which names
      // the organizer, course, format, code and the player's tees. The client copy of that message
      // was removed so nobody is told twice.
      // Lean Create owns the core game only. Persisted structure stays authoritative in
      // Manage Game, so formats that need teams/matchups/foursomes hand off there.
      const destination = seed?.competitionSession
        // 212.181: a Cup Colosseum's teams are the roster's — nothing to assign, so land on the overview (Teams tab shows them)
        ? { roomTab: "setup" as const, setupTab: (gameType === "match" ? "matchups" : gameType === "colosseum" ? "overview" : "groups") as SetupTab }
        : GC.postCreateDestination(gameType, teamMode);
      // Set BEFORE the clear, so nothing between here and unmount can write the draft back.
      doneRef.current = true;
      clearSetupDraft(activeGroupId, draftSourceId); // setup finished — drop the local draft
      onCreated(game.id, destination.roomTab, destination.setupTab as SetupTab | undefined);
    } catch (e: any) {
      setErr(failureMessage("Couldn't create the game", e));
      setBusy(false);
    }
  };

  const teamNameFields = ([0, 1] as const).map((i) => {
    const input = (
      <input style={{ ...inputStyle, width: "100%", minWidth: 130 }} value={i === 0 ? team1 : team2} disabled={!!seed?.competitionSession}
        onChange={(e) => (i === 0 ? setTeam1(e.target.value) : setTeam2(e.target.value))} placeholder={`Team ${i + 1} name`} />
    );
    return seed?.competitionSession ? <div key={i} style={{ flex: 1, minWidth: 130 }}>{input}</div> : (
      <div key={i} style={{ flex: 1, minWidth: 200 }}>
        <TeamColourDot index={i} teams={[{ name: team1, color: teamColours[0] }, { name: team2, color: teamColours[1] }]} onChange={setTeamColours}>{input}</TeamColourDot>
      </div>
    );
  });


  return (
    <div style={{ maxWidth: 600 }}>
      <Eyebrow>CREATE A GAME</Eyebrow>
      {draftAvailable && !draftDismissed && (
        <div style={{ marginTop: 12, background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px" }}>
          <div style={{ color: C.cream, fontSize: 13, fontWeight: 700 }}>Resume your setup?</div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 3, lineHeight: 1.45 }}>
            You left a game setup unfinished {draftAgeLabel(draftAvailable.savedAt)}. Pick up where you left off, or start fresh.
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={() => applyDraft(draftAvailable)} style={{ ...btn(true), fontSize: 13 }}>Resume</button>
            <button onClick={startFresh} style={{ ...btn(false), fontSize: 13 }}>Start fresh</button>
          </div>
        </div>
      )}
      {/* 212.207: on every step, so it is seen before anybody looks for a course or a player that isn't there */}
      <LoadNotice state={favorites.length ? coursesLs : { failed: coursesLs.failed, at: null }} what="your club’s courses" onRetry={() => setAgainCourses((n) => n + 1)} />
      <LoadNotice state={groupRoster.length ? rosterLs : { failed: rosterLs.failed, at: null }} what="your club’s members" onRetry={() => setAgain((n) => n + 1)} />
      <CreateGameWorkspace
        activeSection={createSection}
        onSectionChange={setCreateSection}
        sections={createSteps.map((k) => ({ key: k, label: k === "teams" ? teamsStepLabel(gameType as GC.GameTypeOpt, teamMode) : SECTION_LABEL[k], done: visitedSteps.has(k) && k !== createSection && (
          k === "game" ? !!pickedFav && !!tee
          : k === "players" ? (groupRoster.filter(picked).length + guestPlayers.length) > 0
          : k === "format" ? !!gameType
          : k === "teams" ? !draftProblem
          : !!pickedFav && !!tee && !flightBlocked && (!oneStep || !draftProblem)) }))}   // 212.41: Format before Players; one-step formats add Teams
      >
        {createSection === "game" && (
          <div>
      {/* 212.41 (owner, Oct 25): Game name moved to the Game step; the course comes first here, then the date */}
      <div style={{ marginTop: 14 }}>
        <label style={{ color: C.sage, fontSize: 12 }}>
          Course (from your favorites — so par &amp; stroke index are correct)
        </label>
        {favorites.length === 0 && coursesLs.at && !coursesLs.failed && (
          <div
            style={{
              color: C.sage,
              fontSize: 13,
              marginTop: 8,
              background: C.greenLight,
              borderRadius: 10,
              padding: 12,
            }}
          >
            You have no favorite courses yet. Go to a New round, pick a course,
            fix its data, and save it as a favorite first — then it'll appear
            here.
          </div>
        )}
        {favorites.map((f, i) => {
          const selected = pickedFav?.id != null ? pickedFav.id === f.id : pickedFav?.name === f.name;
          return (
          <button
            key={i}
            onClick={() => {
              setPickedFav(f);
              setTeeIdx(defaultTeeIdx(f.tees, effectiveGroupId(activeGroupId) === TGC_GROUP_ID));
              setTeeAssignments({ player: {}, flight: {} });
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              width: "100%",
              textAlign: "left",
              marginTop: 8,
              cursor: "pointer",
              background: selected ? C.greenMid : C.greenLight,
              border: `${selected ? 2 : 1}px solid ${selected ? C.gold : "rgba(255,255,255,0.12)"}`,
              borderRadius: 10,
              padding: "10px 14px",
            }}
          >
            <span style={{ width: 20, height: 20, borderRadius: 999, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: selected ? C.green : "transparent", border: selected ? "none" : `1.5px solid ${C.line}`, color: C.cream, fontSize: 12, fontWeight: 800 }}>{selected ? "✓" : ""}</span>
            <span style={{ flex: 1 }}>
              <span style={{ color: C.cream, fontWeight: 700 }}>{f.name}</span>
              {f.location ? (
                <span style={{ color: C.sage, fontSize: 13 }}>{" "}· {f.location}</span>
              ) : null}
            </span>
            {selected && <span style={{ color: C.cream, fontSize: 11, fontWeight: 800, letterSpacing: 0.5 }}>SELECTED</span>}
          </button>
          );
        })}
      </div>

      {pickedFav && (
        <div
          style={{
            background: C.greenLight,
            borderRadius: 14,
            padding: 16,
            marginTop: 14,
          }}
        >
          <label style={{ color: C.sage, fontSize: 12 }}>Default tee for the field</label>
          <TeeButtons tees={pickedFav.tees} value={teeIdx} onPick={setTeeIdx} />
          <div style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>Applied to everyone unless a flight or individual player has a different tee.</div>
          {/* 212.41 (owner, Oct 25): no "your handicap index" here — a game always has several players, and every
              player's handicap (yours included, from your profile) can be updated together in Manage Game. */}
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <label style={{ color: C.sage, fontSize: 12 }}>Play date</label>
        <div style={{ marginTop: 6 }}><ShortDateInput value={matchDate} onChange={(v) => setMatchDate(v || todayLocal())} /></div>
      </div>

          </div>
        )}

        {createSection === "players" && (
          <div>
      {/* 212.41: what this many players can make in the chosen format (scramble first) */}
      <PlayerCountHint hint={oneStep ? (session ? cupSessionHint(session.format, session.scrambleTeamSize, groupRoster.filter((p) => (picked(p)) && !(draft?.players ?? []).some((x: any) => x.user_id === p.id && x.plays_along)).map((p) => seed?.participantTeams?.[p.id] ?? null), team1, team2) : playerCountHint(lineupKind, { players: groupRoster.filter(picked).length + guestPlayers.length, captains: scrambleTeamSize === 1, scrambleMode: versusNow ? "match" : "field", teamMode })) : null} />
      <div style={{ marginTop: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ color: C.sage, fontSize: 12, flex: 1 }}>
            Players from this group
          </label>
          {(() => {
            const n = groupRoster.filter(picked).length + guestPlayers.length;
            return <span style={{ color: C.gold, fontSize: 12, fontWeight: 800 }}>{n} player{n === 1 ? "" : "s"} selected</span>;
          })()}
        </div>
        <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
          Add players now so they see the game automatically. You can still
          share the code later, and add or remove players after the game starts.
        </div>
        <div
          style={{
            background: C.greenLight,
            borderRadius: 12,
            padding: 10,
            marginTop: 8,
          }}
        >
          {groupRoster.length === 0 && (
            <div style={{ color: C.sage, fontSize: 13 }}>
              No active group members found yet.
            </div>
          )}
          {/* 212.181: a Cup session lists the Cup's roster only (owner: players who didn't RSVP can still be added — from the roster, never the whole club) */}
          {groupRoster.filter((p) => !outIds.has(p.id) && (!seed?.competitionSession || (seed.rosterIds ?? seed.memberIds).includes(p.id) || p.id === user.id)).map((p) => ({ p, side: session ? cupSide(p.id) : null }))
            // 212.216 (owner, mockup C): the two teams one under the other, each under its name — the tee stays on every player's row
            .sort((x, y) => (session ? (x.side?.at ?? 2) - (y.side?.at ?? 2) : 0)).map(({ p, side }, i, all) => {
            const head = session && (i === 0 || all[i - 1].side?.key !== side?.key) ? (side ?? { name: "Not on a team", colour: C.sage }) : null;
            const isMe = p.id === user.id;
            const checked = picked(p);
            const playerIndex = isMe ? idxVal : (hcpOverrides[p.id] ?? p.handicap_index);
            const resolved = checked ? resolveDraftTee(p.id, playerIndex) : null;
            const overrideIdx = teeAssignments.player[p.id];
            return (
              <React.Fragment key={p.id}>
              {head ? <TeamHead team={head} n={all.filter((x) => x.side?.key === side?.key && picked(x.p)).length} style={{ fontSize: 14, padding: "8px 12px", marginTop: i ? 12 : 0 }} /> : null}
              <div
                style={{
                  padding: "12px",
                  borderBottom: `1px solid ${C.borderGreen}`,
                  borderRadius: 8,
                  background: checked ? "rgba(216,178,74,0.10)" : "transparent",
                }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: 12, cursor: isMe && !mayTickSelf ? "default" : "pointer" }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isMe && !mayTickSelf}
                    onChange={(e) =>
                      setSelectedPlayers((m) => ({ ...m, [p.id]: e.target.checked }))
                    }
                    style={{ width: 22, height: 22, flex: "0 0 auto", accentColor: "#D8B24A", cursor: isMe && !mayTickSelf ? "default" : "pointer" }}
                  />
                  <Avatar src={p.avatar_url} name={p.display_name} size={32} />
                  <span style={{ flex: 1, minWidth: 0, color: C.cream, fontWeight: 700, fontSize: 15 }}>
                    {p.display_name}{isMe ? " (you)" : ""}
                    {checked && resolved ? (
                      <span style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 500, marginTop: 2 }}>
                        {resolved.tee.name} · {teeSourceLabel(resolved.source, resolved.flight)}
                      </span>
                    ) : null}
                  </span>
                  <span style={{ color: C.sage, fontSize: 12 }}>
                    {playerIndex != null ? `HCP ${playerIndex}` : "no handicap"}
                  </span>
                </label>
                {checked && pickedFav?.tees?.length ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, marginLeft: 66 }}>
                    <label style={{ color: C.sage, fontSize: 11, whiteSpace: "nowrap" }}>Tee</label>
                    <select
                      value={overrideIdx != null ? String(overrideIdx) : "inherit"}
                      onChange={(e) => {
                        const value = e.target.value;
                        setTeeAssignments((cur) => {
                          const player = { ...cur.player };
                          if (value === "inherit") delete player[p.id];
                          else player[p.id] = Number(value);
                          return { ...cur, player };
                        });
                      }}
                      style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "6px 8px", fontSize: 12 }}
                    >
                      <option value="inherit">Use {resolved?.source === "flight" && resolved.flight ? `Flight ${resolved.flight}` : "default"} tee</option>
                      <TeeOptions tees={pickedFav.tees} />
                    </select>
                  </div>
                ) : null}
              </div>
              </React.Fragment>
            );
          })}
        </div>
        <TeeOutLine names={groupRoster.filter((p) => outIds.has(p.id)).map((p) => p.display_name)} />
      </div>

      <div style={{ marginTop: 14 }}>
        <label style={{ color: C.sage, fontSize: 12 }}>Guest players</label>
        <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
          Add guests before creating the game so skins, teams, tee groups, and scoring all start with the correct field. Enter the guest's handicap index — it converts to a course handicap for the selected tee.
        </div>
        <div style={{ background: C.greenLight, borderRadius: 12, padding: 10, marginTop: 8 }}>
          {guestPlayers.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
              {guestPlayers.map((g) => {
                const hasIdx = g.handicap_index != null && !Number.isNaN(g.handicap_index as number);
                const resolved = resolveDraftTee(g.id, hasIdx ? g.handicap_index as number : null);
                const nh = pickedFav ? holesForLength(pickedFav.holes, matchLength) as { n: number; par: number }[] : [];
                const ch = hasIdx && resolved?.tee && coursePar != null ? courseHandicapOf({ handicap_index: g.handicap_index as number, slope: resolved.tee.slope, rating: resolved.tee.rating, course_handicap: null, nine: nineFor(resolved.tee as CourseTee, nh) }, coursePar, nh.length) : null;   // 212.213: for the holes being played
                const overrideIdx = teeAssignments.player[g.id];
                return (
                <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 8, background: C.greenMid, borderRadius: 10, padding: "6px 10px" }}>
                  <Avatar src={(g as any).avatar_url ?? null} name={g.display_name} size={22} enlargeable={false} />
                  <span style={{ color: C.cream, fontSize: 13, flex: 1, minWidth: 0 }}>
                    {g.display_name}
                    <span style={{ color: C.sage, fontSize: 11 }}> · guest of {g.guest_of === user.id ? "me" : (groupRoster.find((m) => m.id === g.guest_of)?.display_name || "member")}</span>
                    {resolved ? <span style={{ display: "block", color: C.sage, fontSize: 11 }}>{resolved.tee.name} · {teeSourceLabel(resolved.source, resolved.flight)}</span> : null}
                    {hasIdx ? <span style={{ color: C.sage, fontSize: 11 }}> · idx {g.handicap_index}{ch != null ? ` · ch ${ch}` : ""} <button onClick={() => { setGuestIdxEdits((m) => ({ ...m, [g.id]: String(g.handicap_index) })); setGuestPlayers((prev) => prev.map((p) => (p.id === g.id ? { ...p, handicap_index: null } : p))); }} style={{ minHeight: 24, background: "none", border: "none", color: "#f6c66b", cursor: "pointer", fontSize: 11, padding: 0, textDecoration: "underline" }}>edit</button></span> : null}
                  </span>
                  {!hasIdx && (
                    <>
                      <span style={{ color: "#f6c66b", fontSize: 11, fontWeight: 800, letterSpacing: 0.4 }}>NEEDS HCP</span>
                      <input
                        value={guestIdxEdits[g.id] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v !== "" && !/^-?\d*\.?\d*$/.test(v)) return;
                          setGuestIdxEdits((m) => ({ ...m, [g.id]: v }));
                        }}
                        inputMode="decimal"
                        placeholder="Idx"
                        style={{ ...inputStyle, width: 54, padding: "4px 8px", fontSize: 12 }}
                      />
                      <button
                        onClick={() => { const raw = (guestIdxEdits[g.id] ?? "").trim(); const num = parseFloat(raw); if (raw === "" || Number.isNaN(num)) return; setGuestPlayers((prev) => prev.map((p) => (p.id === g.id ? { ...p, handicap_index: num } : p))); }}
                        style={{ background: "#7FD6A3", color: C.green, border: "none", borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 800, cursor: "pointer" }}
                      >✓</button>
                    </>
                  )}
                  {pickedFav?.tees?.length ? (
                    <select
                      value={overrideIdx != null ? String(overrideIdx) : "inherit"}
                      onChange={(e) => {
                        const value = e.target.value;
                        setTeeAssignments((cur) => {
                          const player = { ...cur.player };
                          if (value === "inherit") delete player[g.id];
                          else player[g.id] = Number(value);
                          return { ...cur, player };
                        });
                      }}
                      title="Guest tee"
                      style={{ ...inputStyle, width: 110, minWidth: 0, padding: "5px 6px", fontSize: 11 }}
                    >
                      <option value="inherit">Inherited tee</option>
                      <TeeOptions tees={pickedFav.tees} ratings={false} />
                    </select>
                  ) : null}
                  <button
                    onClick={() => { setGuestPlayers((prev) => prev.filter((p) => p.id !== g.id)); setGuestIdxEdits((m) => { const n = { ...m }; delete n[g.id]; return n; }); setTeeAssignments((cur) => { const player = { ...cur.player }; delete player[g.id]; return { ...cur, player }; }); }}
                    style={{ minHeight: 24, background: "none", border: "none", color: C.overRedDark, cursor: "pointer", fontSize: 14, padding: 0 }}
                  >
                    ✕
                  </button>
                </div>
                );
              })}
              {guestPlayers.some((g) => g.handicap_index == null) && (
                <div style={{ color: "#f6c66b", fontSize: 11, lineHeight: 1.4 }}>Guests without a handicap will be created and play off scratch — add an index above if you have one.</div>
              )}
            </div>
          )}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <input
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Guest name"
              style={{ ...inputStyle, width: "auto", minWidth: 150, flex: 1 }}
            />
            <input
              value={guestHcp}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "" || /^-?\d*\.?\d*$/.test(v)) setGuestHcp(v);
              }}
              inputMode="decimal"
              placeholder="Handicap index"
              style={{ ...inputStyle, width: 130 }}
            />
            <select
              value={guestHost}
              onChange={(e) => setGuestSponsor(e.target.value)}
              title="Which member is this guest playing with? They'll share a group."
              style={{ ...inputStyle, padding: "8px 10px", minWidth: 150 }}
            >
              {hosts.map((m) => (
                <option key={m.id} value={m.id}>Guest of {m.id === user.id ? "me" : m.display_name}</option>
              ))}
            </select>
            <button onClick={addGuestPlayer} style={{ ...btn(false), fontSize: 12 }}>+ Add guest</button>
          </div>
        </div>
      </div>

            {pickedFav && tee ? (
              <div style={{ color: C.sage, fontSize: 11, marginTop: 10 }}>Field default: <b style={{ color: C.cream }}>{tee.name}</b>. Flight tees and individual overrides take priority when configured.</div>
            ) : null}
          </div>
        )}

        {createSection === "format" && (
          <div>
      {/* 212.41 (owner, Oct 25): the game's name lives with the format — left blank, it's named from the format, course and date */}
      <div style={{ marginTop: 12 }}>
        <label style={{ color: C.sage, fontSize: 12 }}>Game name</label>
        <input style={{ ...inputStyle, marginTop: 6 }} value={name} placeholder="Leave blank to auto-name" onChange={(e) => setName(e.target.value)} />
      </div>
      <div style={{ marginTop: 14 }}>
        <label style={{ color: C.sage, fontSize: 12 }}>Format</label>
        {/* Two-family guided chooser: shared with Manage Game so both flows use the same visual language. */}
        <FormatFamilySelector
          value={fmtFamily}
          onChange={(family) => applyGuidedFormatPatch(selectGuidedFamily(guidedFormatState(), family))}
        />
        {/* 212.142 — the game picker, Option A (owner, Dec 2): family → (Match play) who's playing → the games as a list,
            each with one line on what it is; the chosen game's settings below. Scramble and Lowdown are Match play → Team. */}
        {fmtFamily === "stroke" ? (
          <FormatList rows={[
            { key: "stableford", name: "Stableford", desc: FORMAT_DESC.stableford, selected: gameType === "stableford", onSelect: () => applyGuidedFormatPatch(selectGuidedStrokeFormat("stableford")) },
            { key: "stroke", name: "Stroke play", desc: FORMAT_DESC.stroke, selected: gameType === "stroke", onSelect: () => applyGuidedFormatPatch(selectGuidedStrokeFormat("stroke")) },
            { key: "skins", name: "Skins", desc: FORMAT_DESC.skins, selected: gameType === "skins", onSelect: () => applyGuidedFormatPatch(selectGuidedStrokeFormat("skins")) },
          ]} />
        ) : (
          <>
            <WhoIsPlaying value={matchKind} onChange={(k) => applyGuidedFormatPatch(selectGuidedMatchKind(guidedFormatState(), k))} />
            {matchKind === "ind" ? (
              <FormatList label="THE GAME" rows={[
                { key: "match", name: "Singles", desc: FORMAT_DESC.match, selected: gameType === "match", onSelect: () => applyGuidedFormatPatch(selectGuidedIndividualFormat("match")) },
                { key: "colosseum", name: "Colosseum", desc: FORMAT_DESC.colosseum, selected: gameType === "colosseum", onSelect: () => applyGuidedFormatPatch(selectGuidedIndividualFormat("colosseum")) },
              ]} />
            ) : (
              <FormatList label="THE GAME" rows={[
                { key: "team_singles", name: "Team Singles · Ryder Cup style", desc: FORMAT_DESC.team_singles, selected: gameType === "match" && teamMode, onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("team_singles")) },
                { key: "fourball", name: "Four-ball", desc: FORMAT_DESC.fourball, selected: gameType === "fourball", onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("fourball")) },
                { key: "alt_shot", name: "Alternate Shot", desc: FORMAT_DESC.alt_shot, selected: gameType === "alt_shot", onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("alt_shot")) },
                { key: "trifecta", name: "Trifecta", desc: FORMAT_DESC.trifecta, selected: gameType === "trifecta", onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("trifecta")) },
                { key: "lowdown", name: "Lowdown", desc: FORMAT_DESC.lowdown, selected: gameType === "lowdown", onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("lowdown")) },
                { key: "scramble", name: "Scramble", desc: FORMAT_DESC.scramble, selected: gameType === "scramble", onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("scramble")) },
                { key: "skins", name: "Skins", desc: FORMAT_DESC.team_skins, selected: gameType === "skins", onSelect: () => applyGuidedFormatPatch(selectGuidedTeamFormat("skins")) },
              ]} />
            )}
          </>
        )}
        <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
          {gameType === "stableford"
            ? "Everyone competes on one net-Stableford leaderboard."
            : gameType === "fourball"
            ? `2-player teams play better-net-ball match play. Big groups split into foursomes (2 v 2) — ${teamGroupOneStep ? "you'll set them up on the Teams step" : "set them up after creating"}. Great for 12–16 players in 3–4 foursomes.`
            : gameType === "alt_shot"
            ? "Partners share ONE ball, alternating shots — one nominates the odd holes, the other the even. Lower net wins the hole. Team handicap is 50% of the pair's combined, and these rounds don't count toward handicaps."
            : gameType === "skins"
            ? "Skins follows match-play structure: singles can be 1:1, team 1:1 rolls skins into team totals, or team best-ball can be played in foursomes. Halved holes carry forward."
            : gameType === "trifecta"
            ? `Each 2-v-2 foursome plays for three points per hole: the two singles (each player vs their opposite number) plus a team point. Three points per hole riding on every group — ${teamGroupOneStep ? "you'll set up the foursomes on the Teams step" : "set up the foursomes after creating"}.`
            : gameType === "scramble"
            ? (versusNow
              ? "Every player hits, the team picks the best shot and everyone plays from there — one score per team. Teams play team v team, hole by hole. Scramble rounds don't count toward handicaps."
              : "Every player hits, the team picks the best shot and everyone plays from there — one score per team. Every team on one leaderboard. Scramble rounds don't count toward handicaps.")
            : gameType === "stroke"
            ? "Everyone plays their own ball; lowest total wins. Pick gross or net below — every stroke counts, with no Stableford safety net."
            : gameType === "lowdown"
            ? (versusNow
              ? "Two teams, everyone playing their own ball. Each hole a team counts its best net scores; the lower team total wins the hole. Rounds count toward handicaps."
              : lowdownTeamSize === 2 && lowdownCount === 1
              ? "Pairs across the whole field, everyone playing their own ball — best ball across the field: every pair against every other pair, on one leaderboard. Rounds count toward handicaps."
              : "Teams of 2 to 4 across the whole field, everyone playing their own ball. Each hole a team counts its best net scores — every team on one leaderboard. Rounds count toward handicaps.")
            : gameType === "colosseum"
            ? "Everyone plays everyone: every pair of players is a match, read off the scorecards you already keep — 8 players is 28 matches, nothing extra to enter. Net v net off each player's own card. 1 point a win, ½ a halve; a race to the top of the table. No pairings to set."
            : "Players are paired 1-on-1. After friends join, you'll set the matchups. Lower handicap plays off scratch; opponent gets the difference."}
        </div>
        {/* 212.142: exactly two teams — one leaderboard (the default) or team v team. Never a round robin. */}
        {versusOffered ? (
          <div data-team-versus style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>TWO TEAMS · HOW THEY&apos;RE SCORED</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <button data-team-versus-opt="board" onClick={() => chooseVersus(false)} style={{ ...btn(!teamVersus), flex: 1, fontSize: 13 }}>One leaderboard<span style={{ display: "block", fontSize: 11, fontWeight: 500 }}>lowest total</span></button>
              <button data-team-versus-opt="versus" onClick={() => chooseVersus(true)} style={{ ...btn(teamVersus), flex: 1, fontSize: 13 }}>Team v team<span style={{ display: "block", fontSize: 11, fontWeight: 500 }}>win holes</span></button>
            </div>
          </div>
        ) : null}
        {gameType === "scramble" && (
          <div data-scramble-settings style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            {cupScrambleSize ? (
              <>
                <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>RYDER CUP · {cupScrambleSize} V {cupScrambleSize}</div>
                <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Every match is one scramble team from each side, {cupScrambleSize} players each — team v team, hole by hole. Make the matches in Setup → Teams.</div>
              </>
            ) : (<>
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>WHO&apos;S ON THE APP</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <button onClick={() => setScrambleTeamSize(4)} style={{ ...btn(scrambleTeamSize !== 1), flex: 1, fontSize: 13 }}>Every player</button>
              <button onClick={() => { setScrambleTeamSize(1); setScrambleHandicap("agreed"); }} style={{ ...btn(scrambleTeamSize === 1), flex: 1, fontSize: 13 }}>Captains only</button>
            </div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>{scrambleTeamSize === 1 ? "Each team is represented by its captain, who enters the team's score — the teammates play outside the app." : "Every player on the app, in teams of the size you pick here."}</div>
            {/* 212.142 (owner: "once i select the format the next screen shouldn't ask … to rebalance"): the team size is
                picked once, here; the Teams step balances at this size or lets you pick your own */}
            {scrambleTeamSize !== 1 ? (<>
              <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>TEAM SIZE</div>
              <div data-scramble-size style={{ display: "flex", gap: 8, marginTop: 6 }}>
                {([2, 3, 4] as const).map((n) => <button key={n} data-scramble-size-opt={n} onClick={() => chooseScrambleSize(n)} style={{ ...btn(scrambleSizeNow === n), flex: 1, fontSize: 13 }}>Teams of {n}</button>)}
              </div>
              <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>{fieldN >= 2 ? `${fieldN} players make ${(scrambleTeamSizes(fieldN, scrambleSizeNow) ?? []).join(" + ") || "—"}. ` : ""}{oneStep ? "Balanced on the Teams step — change anyone there." : "Make the teams in Setup → Teams."}</div>
            </>) : null}
            </>)}
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>HANDICAPS</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              {OFFERED_METHODS.map((m) => <button key={m} disabled={m === "usga" && scrambleTeamSize === 1} onClick={() => setScrambleHandicap(m)} style={{ ...btn(scrambleHandicap === m), flex: 1, minWidth: 100, fontSize: 13, opacity: m === "usga" && scrambleTeamSize === 1 ? 0.5 : 1 }}>{SCRAMBLE_METHOD_LABEL[m]}</button>)}
            </div>
            <div data-scramble-method style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              {scrambleMethodText(scrambleHandicap, scrambleTeamSize)}
            </div>
            {scrambleHandicap === "usga" && scrambleTeamSize !== 1 ? <ScrambleAllowanceEditor value={scrambleAllowance} onChange={setScrambleAllowance} /> : null}
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>DRIVE REQUIREMENT</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              {([null, 2, 3, 4] as const).map((n) => <button key={String(n)} onClick={() => setScrambleMinDrives(n)} style={{ ...btn(scrambleMinDrives === n), flex: 1, minWidth: 70, fontSize: 13 }}>{n ? `Each ×${n}` : "None"}</button>)}
            </div>
            {scrambleMinDrives ? <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Each player&apos;s tee shot must be used at least {scrambleMinDrives} times. The scorecard reminds the team — it never blocks a score.</div> : null}
          </div>
        )}
        {gameType === "lowdown" && (
          <LowdownSettings value={{ teamSize: lowdownTeamSize, count: lowdownCount, rotation: lowdownRotation }} mode={versusNow ? "match" : "stroke"}
            allowancePct={allowancePct} cupSize={cupLowdownSize} pool={lowdownSizeNow} onChange={applyLowdown} />
        )}
        {gameType === "trifecta" && !teamGroupOneStep && (
          <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 14 }}>Two teams</div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>{seed?.competitionSession ? "One gross score per golfer feeds two true Singles matches and one Four-Ball match. Singles and Four-Ball strokes are calculated separately." : (teamGroupOneStep ? "You'll name the two sides and build the 2-v-2 foursomes on the Teams step. Each foursome plays for three points a hole." : "Name the two sides, then build the 2-v-2 foursomes after creating. Each foursome plays for three points a hole.")}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              {(teamGroupOneStep || matchOneStep) ? <div data-teams-named-later style={{ color: C.sage, fontSize: 12 }}>You&apos;ll name the teams and pick their colours on the Teams step, once the players are in.</div> : teamNameFields}
            </div>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 13, marginTop: 12 }}>Team point</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button disabled={!!seed?.competitionSession} onClick={() => setTeamScoreMode("best_ball")} style={{ ...btn(teamScoreMode === "best_ball"), fontSize: 12, padding: "7px 10px" }}>Best ball</button>
              {!seed?.competitionSession ? <button onClick={() => setTeamScoreMode("aggregate")} style={{ ...btn(teamScoreMode === "aggregate"), fontSize: 12, padding: "7px 10px" }}>Shootout (aggregate)</button> : null}
            </div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              {teamScoreMode === "aggregate"
                ? "Shootout — both partners' net scores count. The team's hole score is the two nets added together, not just the better one, so a blow-up by either player hurts."
                : "Best ball — the team's hole score is the better net of the two partners."}
            </div>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 13, marginTop: 12 }}>Scoring</div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              Each foursome plays 2 singles matches and 1 team match, worth 1 point each over the round (½ each if halved) — 3 points per foursome. Singles strokes are the difference between the two players; the team match plays off the foursome's lowest handicap.
            </div>
          </div>
        )}
        {gameType === "stroke" && (
          <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 13 }}>Scored by</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button onClick={() => setStrokeBasis("net")} style={{ ...btn(strokeBasis === "net"), fontSize: 12, padding: "7px 10px" }}>Net</button>
              <button onClick={() => setStrokeBasis("gross")} style={{ ...btn(strokeBasis === "gross"), fontSize: 12, padding: "7px 10px" }}>Gross</button>
            </div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              {strokeBasis === "gross"
                ? "Gross — raw strokes, no handicap. Lowest total wins."
                : "Net — total strokes minus each player's handicap. Lowest net total wins."}
            </div>
          </div>
        )}
        {gameType === "fourball" && (
          <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 13 }}>Team score</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button onClick={() => setTeamScoreMode("best_ball")} style={{ ...btn(teamScoreMode === "best_ball"), fontSize: 12, padding: "7px 10px" }}>Best ball</button>
              <button onClick={() => setTeamScoreMode("aggregate")} style={{ ...btn(teamScoreMode === "aggregate"), fontSize: 12, padding: "7px 10px" }}>Shootout (aggregate)</button>
            </div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              {teamScoreMode === "aggregate"
                ? "Shootout — both partners' net scores are added for the team's hole score, so a blow-up by either hurts."
                : "Best ball — the team's hole score is the better net of the two partners."}
            </div>
          </div>
        )}
        {fmtFamily === "stroke" && gameType === "skins" && !teamMode && (() => {
          const fieldCount = groupRoster.filter(picked).length + guestPlayers.length;
          const tooMany = skinsMode === "split" && fieldCount > 4;
          return (
            <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
              <div style={{ color: C.cream, fontWeight: 700, fontSize: 13 }}>When a hole ties</div>
              <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                <button onClick={() => setSkinsMode("carryover")} style={{ ...btn(skinsMode === "carryover"), fontSize: 12, padding: "7px 10px" }}>Carry over</button>
                <button onClick={() => setSkinsMode("split")} style={{ ...btn(skinsMode === "split"), fontSize: 12, padding: "7px 10px" }}>Split</button>
              </div>
              <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
                {skinsMode === "split"
                  ? "Split \u2014 each hole is its own prize and a tie shares it evenly. Stays lively, best for up to 4 players."
                  : "Carry over \u2014 a tied hole pushes its skin to the next, building the pot. Scales to any field."}
              </div>
              {tooMany && (
                <div style={{ background: "#4a1d16", border: `1px solid ${C.birdie}`, borderRadius: 8, padding: "8px 10px", marginTop: 8, color: "#f0c5bd", fontSize: 11.5, lineHeight: 1.45 }}>
                  {fieldCount} players is too many for split skins. Use <b>Team skins</b> or <b>1:1 matchups</b>, or switch to <b>Carry over</b>.
                </div>
              )}
            </div>
          );
        })()}
        {/* 212.45 (owner, Oct 26): no team tile for one-step formats — the teams are named and picked on the Teams step */}
        {/* 212.142: Singles and Team Singles are separate rows in the list — no team toggle under a singles match */}
        {!teamGroupOneStep && (((gameType === "match" && teamMode) || gameType === "colosseum" || gameType === "fourball" || gameType === "alt_shot") || (fmtFamily === "stroke" && gameType === "skins")) && (
          <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            {gameType === "match" ? <div style={{ color: C.cream, fontWeight: 700, fontSize: 14 }}>Team Singles · Ryder Cup style</div> : (
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
              <input type="checkbox" checked={(gameType === "fourball" || gameType === "alt_shot") ? true : teamMode} disabled={gameType === "fourball" || gameType === "alt_shot"} onChange={(e) => applyGuidedFormatPatch(setGuidedTeamMode(e.target.checked))} />
              <span style={{ color: C.cream, fontWeight: 700, fontSize: 14 }}>{gameType === "skins" ? "Team skins" : gameType === "colosseum" ? "Team Colosseum (side v side)" : "Create Team Names (Red vs Blue)"}</span>
            </label>)}
            <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
              {gameType === "skins"
                ? "Two teams, 1:1 pairings \u2014 skins roll into each team's total. A halved hole carries the pot forward. (For 2-v-2 better-ball, use Match \u00b7 Team \u00b7 Best-ball skins.)"
                : gameType === "colosseum"
                ? "Two sides. Everyone on one side plays everyone on the other (6 v 6 is 36 matches); only cross-side matches count, each worth a point to the winning side, \u00bd each when halved. The sides need not be equal. " + (teamGroupOneStep ? "You'll put players on sides on the Teams step." : "You'll assign players to sides after creating.")
                : gameType === "alt_shot"
                ? "Two teams. Each 2-v-2 foursome plays one ball per side and is worth a point; the team total is the sum across foursomes (a halved foursome = ½ each)."
                : gameType === "fourball"
                ? "Two teams. Each 2-v-2 foursome is worth a point; the team total is the sum across foursomes (a halved foursome = ½ each), Ryder-Cup style. " + (teamGroupOneStep ? "You'll put players on teams on the Teams step." : "You'll assign players to teams after creating.")
                : "Two teams. Each 1-on-1 pairing is worth a point; the team total is the sum (halved matches = ½ each). " + (teamGroupOneStep ? "You'll put players on teams on the Teams step." : "You'll assign players to teams after creating.")}
            </div>
            {(teamMode || gameType === "fourball" || gameType === "alt_shot") && (
              <>
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  {(teamGroupOneStep || matchOneStep) ? <div data-teams-named-later style={{ color: C.sage, fontSize: 12 }}>You&apos;ll name the teams and pick their colours on the Teams step, once the players are in.</div> : teamNameFields}
                </div>
              </>
            )}
          </div>
        )}

        {gameType === "skins" && fmtFamily === "match" && (
          <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 14 }}>Two teams · skins</div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Each hole is a skin between the two sides. Name the sides, then build the 2-v-2 foursomes after creating.</div>
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              {teamNameFields}
            </div>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 13, marginTop: 12 }}>Team score</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button onClick={() => setTeamScoreMode("best_ball")} style={{ ...btn(teamScoreMode === "best_ball"), fontSize: 12, padding: "7px 10px" }}>Best ball</button>
              <button onClick={() => setTeamScoreMode("aggregate")} style={{ ...btn(teamScoreMode === "aggregate"), fontSize: 12, padding: "7px 10px" }}>Aggregate</button>
            </div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              {teamScoreMode === "aggregate"
                ? "Aggregate — both partners' net scores are added for the side's hole score."
                : "Best ball — the side's hole score is the better net of the two partners."}
            </div>
            <div style={{ color: C.cream, fontWeight: 700, fontSize: 13, marginTop: 12 }}>When a hole ties</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button onClick={() => setSkinsMode("carryover")} style={{ ...btn(skinsMode === "carryover"), fontSize: 12, padding: "7px 10px" }}>Carry over</button>
              <button onClick={() => setSkinsMode("split")} style={{ ...btn(skinsMode === "split"), fontSize: 12, padding: "7px 10px" }}>Halved</button>
            </div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
              {skinsMode === "split"
                ? "Halved — a tied hole is split, half a skin to each side, with no carryover."
                : "Carry over — a tied hole pushes its skin to the next, building the pot."}
            </div>
          </div>
        )}
        <div style={{ marginTop: 14 }}>
          <label style={{ color: C.sage, fontSize: 12 }}>Handicap allowance</label>
          <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
            {[100, 90, 85].map((amt) => (
              <button key={amt} onClick={() => { setAllowancePct(amt); setAllowanceInput(String(amt)); }} style={{ ...btn(allowancePct === amt), fontSize: 13, padding: "8px 14px" }}>{amt}%</button>
            ))}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="number"
                value={allowanceInput}
                onChange={(e) => {
                  const next = editAllowance(e.target.value);
                  setAllowanceInput(next.text);
                  setAllowancePct(next.pct);
                }}
                onBlur={() => {
                  const next = commitAllowance(allowanceInput);
                  setAllowanceInput(next.text);
                  setAllowancePct(next.pct);
                }}
                style={{ ...inputStyle, width: 64, padding: "8px 10px", fontSize: 13, textAlign: "center" }}
              />
              <span style={{ color: C.sage, fontSize: 13 }}>%</span>
            </div>
          </div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>
            Players play off this percentage of their course handicap. 100% for singles/Stableford/Skins, 90% for four-ball and trifecta. The lower handicap still plays off the difference in match formats.
          </div>
        </div>
        {/* 18 / front nine / back nine. Renders nothing on a nine-hole course, where there is one
            nine and it is the course. Create Game passes no verdict: nothing is scored yet, so
            every length is legal. */}
        <MatchLengthPicker
          value={matchLength}
          onChange={setMatchLength}
          courseHoles={pickedFav?.holes ?? []}
        />
        {flightsSupported && (
          <div style={{ marginTop: 14 }}>
            <label style={{ color: C.sage, fontSize: 12 }}>Flights</label>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button onClick={() => setFlightMode("off")} style={{ ...btn(flightMode === "off"), fontSize: 13, padding: "8px 14px" }}>Off</button>
              <button onClick={() => setFlightMode("oneoff")} style={{ ...btn(flightMode === "oneoff"), fontSize: 13, padding: "8px 14px" }}>One-off flights</button>
              <button disabled title="Define season flights under Club settings (coming soon)"
                style={{ ...btn(false), fontSize: 13, padding: "8px 14px", opacity: 0.4, cursor: "not-allowed" }}>Season league</button>
            </div>
            {flightMode === "oneoff" && flightBands ? (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                  {[2, 3, 4].map((n) => (
                    <button key={n} onClick={() => setFlightCount(n)} style={{ ...btn(flightCount === n), fontSize: 13, padding: "7px 0", flex: 1 }}>{n}</button>
                  ))}
                </div>
                {(idxVal == null || flightNeedsHcp.length > 0) ? (
                  <div style={{ background: "rgba(184,58,46,.12)", border: "1px solid rgba(184,58,46,.4)", borderRadius: 12, padding: "10px 12px", marginBottom: 10 }}>
                    <div style={{ color: C.cream, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Handicaps needed to flight this event</div>
                    {idxVal == null ? <div style={{ color: C.sage, fontSize: 11, marginBottom: 6 }}>Enter your own index in the field above.</div> : null}
                    {flightNeedsHcp.map((p) => {
                      const draft = flightHcpDraft[p.id] ?? "";
                      const val = parseFloat(draft);
                      const valid = !Number.isNaN(val) && val >= 0 && val <= 54;
                      const setIt = () => {
                        if (!valid) return;
                        setHcpOverrides((m) => ({ ...m, [p.id]: val }));
                        setFlightHcpDraft((d) => { const nx = { ...d }; delete nx[p.id]; return nx; });
                      };
                      return (
                        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                          <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 7, minWidth: 0, fontSize: 13, color: C.cream }}><Avatar src={p.avatar_url} name={p.display_name} size={22} enlargeable={false} /><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.display_name}</span></span>
                          <input type="number" step="0.1" inputMode="decimal" placeholder="index"
                            value={draft}
                            onChange={(e) => setFlightHcpDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setIt(); } }}
                            style={{ ...inputStyle, width: 72, padding: "6px 9px", fontSize: 13, textAlign: "center" }} />
                          <button onClick={setIt} disabled={!valid}
                            style={{ ...btn(valid), fontSize: 12, padding: "6px 12px", opacity: valid ? 1 : 0.62, cursor: valid ? "pointer" : "not-allowed" }}>Set</button>
                        </div>
                      );
                    })}
                    <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>Saved to each player's profile as their handicap going forward.</div>
                  </div>
                ) : null}
                {flightBands.map((b, i) => {
                  const cnt = fieldIndexes.filter((x) => x != null && flightForIndex(x, flightBands) === b.key).length;
                  return (
                    <div key={b.key} style={{ background: C.greenLight, borderRadius: 10, padding: "9px 11px", marginBottom: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontWeight: 800, fontSize: 13 }}>{b.name}</span>
                        <span style={{ color: C.sage, fontSize: 11 }}>index {flightRangeLabel(flightBands, i)}</span>
                        <span style={{ marginLeft: "auto", fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 15, color: C.gold }}>{cnt}</span>
                      </div>
                      {pickedFav?.tees?.length ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7 }}>
                          <label style={{ color: C.sage, fontSize: 11, whiteSpace: "nowrap" }}>Flight tee</label>
                          <select
                            value={teeAssignments.flight[b.key] != null ? String(teeAssignments.flight[b.key]) : "inherit"}
                            onChange={(e) => {
                              const value = e.target.value;
                              setTeeAssignments((cur) => {
                                const flight = { ...cur.flight };
                                if (value === "inherit") delete flight[b.key];
                                else flight[b.key] = Number(value);
                                return { ...cur, flight };
                              });
                            }}
                            style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "6px 8px", fontSize: 12 }}
                          >
                            <option value="inherit">Use game default ({tee?.name || "tee"})</option>
                            <TeeOptions tees={pickedFav.tees} />
                          </select>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                <div style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>
                  Even split by handicap index into {flightCount} bands, each with its own net winner. A flight can inherit the game default tee or use its own tee. Individual player overrides still take priority. Every player needs an index. Applies to this event only.
                </div>
              </div>
            ) : flightMode === "off" ? (
              <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Everyone competes on one leaderboard.</div>
            ) : null}
          </div>
        )}
      </div>

          </div>
        )}

        {createSection === "teams" && teamGroupOneStep && draft && (
          <div data-one-step-teams>
            <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginBottom: 10 }}>
              Put each player on a team — or tap Balance by handicap — then build the groups. Nothing is saved until you create the game.
            </div>
            {/* 212.44 (owner, Oct 26): the compact team card — names and colours are chosen here, with the players in view */}
            <CompactTeamEditor game={draft.game as any} players={draft.players as any} locked={session ? { reason: `The Cup set the sides, names and colours — ${team1} v ${team2}.` } : undefined}
              onSetTeam={draftHandlers.onSetTeam} onBalanceTeams={draftHandlers.onBalanceTeams} onStartOver={draftHandlers.onStartOverTeams} onSetPlaysAlong={draftHandlers.onSetPlaysAlong}
              onRenameTeams={async ([a, b]) => { setTeam1(a); setTeam2(b); }} onSetTeamColours={(c) => setTeamColours(c)} />
            <div style={{ marginTop: 12 }}>
              {groupsOpen ? (
                <GroupsBuilder game={draft.game as any} players={draft.players as any} onSetTeeGroup={draftHandlers.onSetTeeGroup} onSetUnitGroup={draftHandlers.onSetUnitGroup} onSetTeamGroupSlot={draftHandlers.onSetTeamGroupSlot}
                  onSetAltShotFirstDriver={draftHandlers.onSetAltShotFirstDriver} onSetTrifectaPairing={draftHandlers.onSetTrifectaPairing}
                  onRandomize={draftHandlers.onBalanceGroups} onBalanceMatchups={draftHandlers.onBalanceMatchups} onClearGroups={draftHandlers.onClearGroups} canRandomize />
              ) : (
                <div data-groups-locked style={{ background: C.greenLight, borderRadius: 14, padding: 16, color: C.sage, fontSize: 12.5, lineHeight: 1.45 }}>
                  <div style={{ color: C.cream, fontWeight: 800, fontSize: 14, marginBottom: 4 }}>Groups</div>
                  {/* 212.47: when the NUMBER of players can't work for this format, say so — the same words as the Players step */}
                  {teamCounts && !fieldFitsTeamGroups(lineupKind, teamCounts.counts[0] + teamCounts.counts[1] + teamCounts.unassigned) ? (
                    <div data-groups-wrong-size style={{ color: C.gold, marginBottom: 6 }}>{playerCountHint(lineupKind, { players: teamCounts.counts[0] + teamCounts.counts[1] + teamCounts.unassigned })?.text}</div>
                  ) : null}
                  Groups open once every player is on a team and both teams have the same, even number of players{oneShort ? <> — or, with an odd number, one more on one side with that side even (4 v 3, 6 v 5) so one group plays 2 v 1</> : null}
                  {teamCounts ? <> — now <b style={{ color: C.cream }}>{teamCounts.names[0]} {teamCounts.counts[0]} v {teamCounts.names[1]} {teamCounts.counts[1]}</b>{teamCounts.unassigned ? <>, {teamCounts.unassigned} without a team</> : null}</> : null}.
                </div>
              )}
            </div>
          </div>
        )}
        {createSection === "teams" && matchOneStep && draft && (
          <div data-one-step-teams data-match-one-step>
            <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginBottom: 10 }}>
              {teamMode ? "Put each player on a team, then set the matchups and (optionally) the groups." : gameType === "match" ? "Set the matchups, then (optionally) the groups." : "Set the groups (optional)."} Nothing is saved until you create the game.
            </div>
            {teamMode && (
              <CompactTeamEditor game={draft.game as any} players={draft.players as any} locked={session ? { reason: `The Cup set the sides, names and colours — ${team1} v ${team2}.` } : undefined}
                onSetTeam={draftHandlers.onSetTeam} onBalanceTeams={draftHandlers.onBalanceTeams} onStartOver={draftHandlers.onStartOverTeams} onSetPlaysAlong={draftHandlers.onSetPlaysAlong}
                onRenameTeams={async ([a, b]) => { setTeam1(a); setTeam2(b); }} onSetTeamColours={(c) => setTeamColours(c)} />
            )}
            {matchHasMatchups && (
              <div style={{ marginTop: 12 }}>
                <MatchSetupBuilder game={draft.game as any} players={draft.players as any} teams={teamMode ? ((draft.game.teams ?? null) as any) : null} blocked={false} askFirst={!!(session && seed?.lineup?.pairs.length)} onSave={draftHandlers.onSetPairings}
                  onStartOver={draftHandlers.onClearPairings} />
              </div>
            )}
            <div style={{ marginTop: 12 }}>
              <GroupsBuilder game={draft.game as any} players={draft.players as any} onSetTeeGroup={draftHandlers.onSetTeeGroup} onSetUnitGroup={draftHandlers.onSetUnitGroup}
                onRandomize={draftHandlers.onBalanceGroups} onClearGroups={draftHandlers.onClearGroups} canRandomize />
            </div>
          </div>
        )}
        {createSection === "teams" && oneStep && !teamGroupOneStep && !matchOneStep && draft && (
          <div data-one-step-teams>
            <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginBottom: 10 }}>
              {captainsMatches ? "The captains’ matchups, from the Ryder Cup" : "Suggested teams, balanced by handicap"} — change anything. Nothing is saved until you create the game.
            </div>
            {captainsReset ? <div data-captains-reset style={{ color: C.gold, fontSize: 12, marginBottom: 10 }}>The captains’ matchups replaced the teams in your saved setup.</div> : null}
            {draftResuggested ? <div data-teams-resuggested style={{ color: C.gold, fontSize: 12, marginBottom: 10 }}>The players changed, so the teams were suggested again.</div> : null}
            <DraftTeamsBuilder game={draft.game as any} players={draft.players as any} readOnly={false} onSave={(g) => setDraftGroups(g)} onSetPlaysAlong={draftHandlers.onSetPlaysAlong} startOwn={!!captainsMatches} askFirst={!!captainsMatches} teamSize={gameType === "lowdown" ? (cupLowdownSize ?? lowdownTeamSize) : (cupScrambleSize ?? scrambleSizeNow)} />
            {/* 212.188 (owner, Dec 27): a Lowdown's groups are who RIDES together — free, any 2–4 mix; the teams above are who scores together */}
            {gameType === "lowdown" && (draftGroups ?? []).length ? (
              <div data-lowdown-groups style={{ marginTop: 12 }}>
                <GroupsBuilder game={draft.game as any} players={draft.players as any} onSetTeeGroup={draftHandlers.onSetLowdownTeeGroup}
                  onSetUnitGroup={async (members, group) => { for (const m of members) await draftHandlers.onSetLowdownTeeGroup(m, group); }}
                  onRandomize={draftHandlers.onLowdownEvenGroups} onClearGroups={draftHandlers.onLowdownGroupsFollowTeams} canRandomize />
                <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>{draftTeeGroups ? "Groups set by hand — Start over puts the groups back with the teams." : "Groups follow the teams, as suggested. Move anyone, or build even groups, to go out as foursomes."}</div>
              </div>
            ) : null}
          </div>
        )}
        {createSection === "review" && oneStep && (
          <OneStepReview busy={busy} problem={draftProblem ? `${draftProblem} Fix it on the ${teamsStepLabel(gameType as GC.GameTypeOpt, teamMode)} step — or save it as a draft and finish later.` : null}
            lines={oneStepReviewLines()} onCancel={onCancel}
            onCreate={() => void createOneStep(true)} onCreateLater={() => void createOneStep(false)} />
        )}
        {createSection === "review" && !oneStep && (
          <div>
            <div style={{ background: C.greenLight, borderRadius: 12, padding: 14, border: `1px solid ${C.borderGreen}` }}>
              {[
                [!!pickedFav, "Course", pickedFav?.name || "Select a course"],
                [!!tee, "Default tee", tee?.name || "Select a tee"],
                [(groupRoster.filter(picked).length + guestPlayers.length) > 0, "Players", `${groupRoster.filter(picked).length + guestPlayers.length} selected`],
                [!!gameType, "Format", formatReviewLabel({ gameType, teamMode, skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode })],
                [!flightBlocked, "Flights", flightMode === "oneoff" ? `${flightCount} flights ready` : "Off"],
              ].map(([ok, label, value], i) => (
                <div key={String(label)} style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 0", borderBottom: i < 4 ? "1px solid rgba(255,255,255,.08)" : "none" }}>
                  <span style={{ color: ok ? "#5BD08A" : C.gold, fontWeight: 800 }}>{ok ? "✓" : "!"}</span>
                  <span style={{ color: C.sage, fontSize: 12, minWidth: 76 }}>{label}</span>
                  <span style={{ color: C.cream, fontSize: 12.5, fontWeight: 700, marginLeft: "auto", textAlign: "right" }}>{value}</span>
                </div>
              ))}
            </div>
            <div style={{ color: C.sage, fontSize: 11.5, lineHeight: 1.45, marginTop: 9 }}>
              Next: <b style={{ color: C.cream }}>{GC.postCreateDestinationLabel(GC.postCreateDestination(gameType, teamMode))}</b>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button style={btn(false)} onClick={onCancel}>Cancel</button>
              <button
                style={{ ...btn(true), opacity: pickedFav && tee && !busy && !flightBlocked ? 1 : 0.62 }}
                disabled={!pickedFav || !tee || busy || flightBlocked}
                onClick={create}
              >
                {busy ? "Creating…" : "Create game"}
              </button>
            </div>
          </div>
        )}

        {createSection !== "review" && (
          <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
            {createSection !== "game" ? <button style={btn(false)} onClick={() => setCreateSection(stepAt(-1))}>Back</button> : <button style={btn(false)} onClick={onCancel}>Cancel</button>}
            <button style={{ ...btn(true), marginLeft: "auto" }} onClick={() => setCreateSection(stepAt(1))}>Continue</button>
          </div>
        )}
      </CreateGameWorkspace>
      {err && (
        <div style={{ color: C.overRedDark, fontSize: 13, marginTop: 10 }}>
          {err}
        </div>
      )}
    </div>
  );

}

// ---------------- Game room: score entry + leaderboard ----------------

// ---------------- Game room: score entry + leaderboard ----------------

function GameRoom({
  gameId,
  initialTab,
  initialSetupTab,
  user,
  displayName,
  isAdmin,
  adminOfClub,
  onBack,
  onOpenCompetition,
}: {
  gameId: string;
  initialTab?: "play" | "setup";
  initialSetupTab?: SetupTab;
  user: any;
  displayName: string;
  isAdmin?: boolean;
  /** 212.216: the open club, when the member is one of its admins */
  adminOfClub?: string | null;
  onBack: () => void;
  onOpenCompetition: (id: string) => void;
}) {
  const teeOffTimes = useGroupTimes();   // 212.198
  const deviceState = useScoringDevice();
  const primary = deviceState === "primary";
  const [game, setGame] = useState<Game | null>(null);
  // 212.203: random scores are offered on staging, and in the App Testing club's games — no other club
  const autoClub = (game as { group_id?: string | null } | null)?.group_id ?? null;
  const paceNow = useNowTick();
  const [players, setPlayers] = useState<Player[]>([]);
  const [altShotScores, setAltShotScores] = useState<AltShotScoreRow[]>([]);
  const [me, setMe] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);
  const [postedRoundCount, setPostedRoundCount] = useState(0);
  const [competitionLink, setCompetitionLink] = useState<{ competition_id: string; name: string; session_id?: string; planned_match_count?: number; final?: boolean } | null>(null);
  const [savingHole, setSavingHole] = useState<number | null>(null);
  const [syncState, setSyncState] = useState<"idle" | "saving" | "retry" | "synced" | "error">("idle");
  const scoreRevisionRef = React.useRef(0);
  const loadRequestRef = React.useRef(0);
  const recoveryReadyRef = React.useRef(false);
  const scoreWriterRef = React.useRef<ReturnType<typeof createGameScoreWriter> | null>(null);
  const teamWriterRef = React.useRef<ReturnType<typeof createTeamScoreWriter> | null>(null);   // 212.209
  // 212.26: the latest entry per row, in MEMORY — used when the phone's backup couldn't be written (a full storage
  // area made every backup fail silently: the writer found "nothing to send" and the next refresh wiped the entry)
  const saveTraceOn = useSaveTraceOn();   // 212.27: Admin → Diagnostics switch
  // 212.29: each entry records the scoring version and time it was made — a RESET (which bumps the version) must
  // discard it. 212.26 stamped it with the game's CURRENT version at refresh, so after Reset scores the old entries
  // passed the reset check, came back on screen and were sent again (owner, Oct 23, production).
  type MemEntry = { scores: any[]; putts: any[]; fairways: any[]; penalties: any[]; sand: any[]; at: number; scoringVersion: number };
  const claimingRef = React.useRef(false);   // 212.217: taking a card over right now
  const memBackupRef = React.useRef(scoringMemory(user.id, gameId).cards as Map<string, MemEntry>);   // 212.209: one for every opening of a game, so a room that was left holds nothing older
  const clearMemBackups = () => { for (const p of playersRef.current) memBackupRef.current.delete(p.id); teamWriterRef.current?.reset(); };
  /** the newest this phone has for a card: a full phone keeps the OLD stored copy, and only memory has the new entry (cold review) */
  const newestBackup = (rowId: string) => { const b = loadGameScores(gameIdRef.current, rowId), m = memBackupRef.current.get(rowId); return m && m.scoringVersion === (gameRef.current?.scoring_version ?? 0) && (!b || m.at > b.at) ? m : b; };
  const resettingRef = React.useRef(false);
  // 212.49 (owner, Oct 26): the game ENDED while this phone still had unsent scores — the server refuses them (BN164).
  // Stop sending for this game (no endless retries), keep them on the phone, and say so once. Cleared on reopen.
  const endedRejectedRef = React.useRef(false);
  const gameRef = React.useRef<Game | null>(game);
  gameRef.current = game;
  // Connectivity flag. Ownership changes (marker takeover / hand-off / switching to
  // self-scoring) and finishing are FROZEN while offline: they can't be coordinated
  // across devices without the server, and allowing them would break the single-
  // writer-per-row invariant the group model depends on.
  const [offline, setOffline] = useState(false);
  const [cupUnknown, setCupUnknown] = useState(false), [cupAsk, setCupAsk] = useState(0), [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.from("competition_sessions").select("id, competition_id, planned_match_count, competitions(name, status)").eq("game_id", gameId).maybeSingle();
      if (cancelled) return;
      // 212.207: deleting or ending a Cup's game works differently, so not knowing is said, and asked again on the next open
      const unknown = !!error && !(typeof navigator !== "undefined" && navigator.onLine === false);
      setCupUnknown(unknown); if (unknown) notifyError("Couldn't check whether this game is part of a Ryder Cup. Pull down to refresh.");
      if (!data) return;
      const joined = Array.isArray((data as any).competitions) ? (data as any).competitions[0] : (data as any).competitions;
      setCompetitionLink({ competition_id: String((data as any).competition_id), name: joined?.name || "Ryder Cup", session_id: String((data as any).id), planned_match_count: Number((data as any).planned_match_count || 0), final: joined?.status === "complete" });
    })();
    return () => { cancelled = true; };
  }, [gameId, cupAsk]);
  useEffect(() => {
    const upd = () => {
      const off = typeof navigator !== "undefined" && navigator.onLine === false;
      if (off) recoveryReadyRef.current = false;
      setOffline(off);
    };
    upd();
    window.addEventListener("online", upd);
    window.addEventListener("offline", upd);
    return () => { window.removeEventListener("online", upd); window.removeEventListener("offline", upd); };
  }, []);
  useEffect(() => { if (deviceState === "viewer") { teamWriterRef.current?.reset(); clearScoringMemory(); } }, [deviceState]);   // another device scores now: what only memory held must not be sent later
  const requireOnline = (msg?: string): boolean => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      notifyError(msg || "You're offline. This needs a connection — reconnect at the clubhouse first. Keep playing; scores are saved on this phone.");
      return false;
    }
    return true;
  };
  // join-setup if I'm in the game but haven't set my tee/handicap
  const [needsSetup, setNeedsSetup] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reassignTo, setReassignTo] = useState("");
  // Sub-tab inside the game room: "play" (scorecard, default) vs "setup"
  // (assign teams, matchups, manage game). Restored from the saved active game.
  const [roomTab, setRoomTab] = useState<"play" | "setup">(
    () => initialTab || loadActiveGame()?.tab || "play",
  );
  useKeepAwake(roomTab === "play" && !!game && game.status !== "ended");   // 212.206: the screen stays on while scoring
  useEffect(() => { saveActiveGame(gameId, roomTab); }, [gameId, roomTab]);
  // Desktop-only affordance: surface the organizer-console link on wide viewports.
  const [orgWide, setOrgWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const on = () => setOrgWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // Phase 2: the Betting panel signals when posted winnings no longer match the
  // current scores. Show a room-level banner (visible right after an edit) and
  // notify the organizer once per session.
  const [betStale, setBetStale] = useState(false);
  const [betStaleDetail, setBetStaleDetail] = useState("");
  const onBetStale = useCallback((stale: boolean, detail?: string) => { setBetStale(stale); setBetStaleDetail(detail || ""); }, []);
  const betStaleNotified = React.useRef(false);
  // #7: once the winnings are corrected (no longer stale), allow a fresh notification
  // for any future staleness episode — while still never spamming within one episode.
  useEffect(() => { if (!betStale) betStaleNotified.current = false; }, [betStale]);
  // #5: flip a player's betting flag. Optimistically update local players (drives
  // BOTH the payout panel and the clean-sweep banners from one source), then persist.
  const toggleBets = async (playerId: string, on: boolean) => {
    setPlayers((prev) => prev.map((p) => (p.id === playerId ? { ...p, bets: on } : p)));
    try { const { error } = await supabase.rpc("set_player_bets", { p_player: playerId, p_bets: on }); if (error) throw error; }
    catch { notifyError("Couldn't update who's betting — it'll re-sync when the game refreshes."); }
  };
  useEffect(() => {
    if (!betStale || betStaleNotified.current || !game?.group_id) return;
    betStaleNotified.current = true;
    const organizerId = game.created_by;
    const editorName = players.find((p) => p.user_id === user.id)?.display_name || "Someone";
    (async () => {
        await quiet(supabase.from("group_activity").insert({ group_id: game.group_id, actor_user_id: user.id, action: "bet_stale", summary: `a score change means the posted bet winnings for "${game.name || game.course || "the game"}" need re-posting`, meta: { game_id: game.id } }), "the club's activity list; the game itself shows the warning");
      if (organizerId && organizerId !== user.id) {
        await quiet(supabase.rpc("create_notification", { p_recipient: organizerId, p_message: `${editorName} changed a score in "${game.name || game.course || "a game"}" after the bets were posted — re-post the winnings.`, p_detail: betStaleDetail || null, p_group_id: game.group_id }), "telling the organizer; the game itself shows the warning");
      }
    })();
  }, [betStale, betStaleDetail, game, players, user.id]);
  // Which step of the setup flow is showing: players & tees, teams, matchups, groups.
  const [setupTab, setSetupTab] = useState<SetupTab>(() => initialSetupTab || "overview");
  const [cardView, setCardView] = useState(false); // show the whole-group vertical scorecard
  const [flightView, setFlightView] = useState<"flight" | "overall">("flight"); // flighted standings: segmented vs one list

  // ---- Tee groups (foursomes that play together, each with its own marker) ----
  const myRow = players.find((p) => p.user_id === user.id) || null;
  const myKey = myRow ? pkey(myRow) : user.id;
  const teeGroupsInUse = players.some((p) => p.tee_group != null);
  const teeGroupList = Array.from(new Set(players.map((p) => p.tee_group).filter((g): g is number => g != null))).sort((a, b) => a - b);
  const [viewGroup, setViewGroup] = useState<number | null>(null);
  useEffect(() => {
    if (!teeGroupsInUse) return;
    setViewGroup((cur) => (cur != null && teeGroupList.includes(cur)) ? cur : (myRow?.tee_group ?? teeGroupList[0] ?? null));
  }, [teeGroupsInUse, myRow?.tee_group, teeGroupList.join(",")]);
  // 212.55 (owner, Oct 27): groups whose scoring the ORGANIZER has taken over — the organizer owns their scores until handing back
  const organizerHolds = (grp: number | null | undefined) => grp != null && (game?.organizer_scoring_groups ?? []).includes(grp);
  const iAmOrganizer = !!game && game.created_by === user.id;
  // 212.150 (0248): a taken-over group is held by the organizer OR a system admin — whoever took it last
  const holderOf = (grp: number | null | undefined) => (grp == null ? null : game?.organizer_scoring_holders?.[String(grp)] ?? game?.created_by ?? null);
  const iHold = (grp: number | null | undefined) => organizerHolds(grp) && holderOf(grp) === user.id;
  // 212.216 (owner, Dec 31: "it is after all their club"): and an admin of the game's own club (0272), live or ended
  const canManageScoring = iAmOrganizer || !!isAdmin || (!!adminOfClub && game?.group_id === adminOfClub);
  const holderName = (grp: number | null | undefined) => { const h = holderOf(grp); const p = players.find((x) => x.user_id === h); return p?.display_name ?? (h === game?.created_by ? "The organizer" : "An admin"); };
  const myGroupHasMarker = teeGroupsInUse && myRow?.tee_group != null && (players.some((p) => p.tee_group === myRow!.tee_group && p.is_marker) || organizerHolds(myRow.tee_group));
  // Roll everyone up to the group card when group scoring turns ON, and drop
  // everyone back to their own scorecard when it turns OFF (disband). Only fires
  // on the transition, so a steady state never fights a manual tab tap. Together
  // with the "individual card hidden while a marker exists" gate, this keeps
  // exactly one writer on any row at a time — no duplicate DB writes.
  const prevGroupScoring = React.useRef(false);
  useEffect(() => {
    const on = !!game?.marker_user_id || !!myGroupHasMarker;
    // Don't auto-snap to the group card once the game is over — an ended game
    // should open on Results, not the scorecard.
    if (game?.status !== "ended" && on !== prevGroupScoring.current) setCardView(on);
    prevGroupScoring.current = on;
  }, [game?.marker_user_id, myGroupHasMarker]);
  // 212.62 (owner, Oct 27: "once the game has been created, it should just show the matches, and not the groups"): in match
  // play a group is named by its matches and the card is laid out match by match — the group is only who keeps the card.
  const matchIndexOf = (() => {
    if (game?.game_type !== "match" || !Array.isArray(game.pairings) || !game.pairings.length) return null;
    const by = new Map<string, number>();
    game.pairings.forEach((pr, i) => { by.set(pr.a, i + 1); by.set(pr.b, i + 1); });
    return (p: Player): number | null => by.get(pkey(p)) ?? null;
  })();
  const matchesLabel = (grp: number): string => {
    if (!matchIndexOf) return `Group ${grp}`;
    const nums = [...new Set(players.filter((p) => p.tee_group === grp).map(matchIndexOf).filter((n): n is number => n != null))].sort((a, b) => a - b);
    return nums.length === 0 ? `Group ${grp}` : nums.length === 1 ? `Match ${nums[0]}` : `Matches ${nums.join(" & ")}`;
  };
  const cardPlayers = (() => {
    const list = teeGroupsInUse ? players.filter((p) => p.tee_group === viewGroup) : players;
    return matchIndexOf ? [...list].sort((a, b) => (matchIndexOf(a) ?? 99) - (matchIndexOf(b) ?? 99)) : list;
  })();
  const gameEnded = game?.status === "ended";
  // 212.54 (owner, Oct 27): after the game has ENDED, its organizer can switch on "Correct scores" and edit ANY score in any
  // group — logged by the score audit — then re-post the players' rounds once they confirm (0225). 212.216: so can the club's admins and system admins (0272).
  const [correcting, setCorrecting] = useState(false);
  const correctingScores = gameEnded && canManageScoring && correcting;
  const correctingRef = React.useRef(false);
  correctingRef.current = correctingScores;
  // 212.216: said with every save (a club admin's counts on a finished game only then); and what was held because the game had ended may go now
  useEffect(() => { saysCorrecting(correctingScores); if (correctingScores) endedRejectedRef.current = false; return () => saysCorrecting(false); }, [correctingScores]);
  const viewedGroupLocked = teeGroupsInUse && cardPlayers.length > 0 && cardPlayers.some((p) => p.group_locked);
  const myGroupLocked = !!myRow?.group_locked;
  const iAmViewedMarker = !!myRow?.is_marker && myRow?.tee_group != null && myRow?.tee_group === viewGroup;
  const cardCanEdit = correctingScores ? true : gameEnded ? false : (teeGroupsInUse ? (organizerHolds(viewGroup) ? iHold(viewGroup) && !viewedGroupLocked : iAmViewedMarker && !viewedGroupLocked) : (game?.marker_user_id === user.id));
  const viewedMarkerPlayer = teeGroupsInUse
    ? (players.find((p) => p.tee_group === viewGroup && p.is_marker) || null)
    : (game?.marker_user_id ? (players.find((p) => p.user_id === game.marker_user_id) || null) : null);
  const canClaimViewed = !gameEnded && !viewedGroupLocked && !!myRow && !myRow.is_guest && !!myRow.user_id && myRow.tee_group != null && myRow.tee_group === viewGroup && !organizerHolds(viewGroup);
  const claimGroupMarker = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game || !myRow) return;
    if (!requireOnline("You're offline. Changing who keeps score needs a connection — reconnect at the clubhouse first. Keep playing; scores are saved on this phone.")) return;
    setCardView(true);
    setPlayers((ps) => ps.map((p) => (p.tee_group === myRow.tee_group ? { ...p, is_marker: p.id === myRow.id } : p))); // optimistic
    lastEditRef.current = Date.now();
    claimingRef.current = true;
    try { await write(supabase.rpc("claim_group_marker", { p_game: game.id }), "You're not keeping score for the group yet"); } finally { claimingRef.current = false; }
    load();   // the real scorer, either way
  };
  const releaseGroupMarker = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game || !myRow) return;
    if (!requireOnline("You're offline. Changing who keeps score needs a connection — reconnect at the clubhouse first. Keep playing; scores are saved on this phone.")) return;
    setPlayers((ps) => ps.map((p) => (p.id === myRow.id ? { ...p, is_marker: false } : p))); // optimistic
    await write(supabase.rpc("release_group_marker", { p_game: game.id }), "You're still keeping score for the group");
    load();
  };
  const altShotConflictHoles = (teeGroup?: number): number[] => {
    if (!game || game.game_type !== "alt_shot" || !Array.isArray(game.foursomes)) return [];
    const out = new Set<number>();
    for (const f of game.foursomes) {
      const keys = [...(f.a || []), ...(f.b || [])];
      const foursomeRows = keys.map((k: string) => players.find((p) => pkey(p) === k)).filter(Boolean) as Player[];
      if (teeGroup != null && !foursomeRows.some((p) => p.tee_group === teeGroup)) continue;
      for (const ids of [f.a || [], f.b || []]) {
        const rows = ids.map((k: string) => players.find((p) => pkey(p) === k)).filter(Boolean) as Player[];
        if (rows.length !== 2) continue;
        const hasCanonical = altShotScores.some((r) => r.foursome_id === f.id && r.side === (ids === f.a ? "a" : "b"));
        if (hasCanonical) continue;
        const read = readAltShotSideScores(rows[0].scores, rows[1].scores, game.holes_meta.length);
        for (const i of read.conflictHoles) out.add(game.holes_meta[i]?.n ?? i + 1);
      }
    }
    return [...out].sort((a, b) => a - b);
  };

  const finishMyGroup = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game || !myRow?.tee_group) return;
    if (!requireOnline("You're offline. Finishing needs a connection — do it back at the clubhouse. Keep playing; scores are saved on this phone.")) return;
    // Push everything entered offline BEFORE recording the round, so the round is
    // never written from pre-sync server state (which would drop the last holes).
    await drainOutbox();
    if (!(await dropRefused())) return;
    const left = countPending();
    if (left > 0) { recomputePending(); notifyError(left + (left === 1 ? " hole hasn't" : " holes haven't") + " uploaded yet. Tap \"Sync now\", wait until it reaches 0, then finish so the recorded round is complete."); return; }
    const conflicts = altShotConflictHoles(myRow.tee_group);
    if (conflicts.length) { notifyError(`Alternate-shot partner scores disagree on hole${conflicts.length === 1 ? "" : "s"} ${conflicts.join(", ")}. Fix those scores before finishing the group.`); return; }
    const { error } = await supabase.rpc("finish_tee_group_and_post", { p_game: game.id });
    if (error) { notifyError(failureMessage("Couldn't finish this group", error)); return; }
    await load();
  };
  // Non-organizers only ever see the scorecard.
  useEffect(() => {
    if (roomTab === "setup" && game && game.created_by !== user.id) setRoomTab("play");
  }, [roomTab, game, user.id]);
  const [teeIdx, setTeeIdx] = useState(0);
  const [idxStr, setIdxStr] = useState("");
  const [courseTees, setCourseTees] = useState<CourseTee[]>([]);
  const [courseHoles, setCourseHoles] = useState<Course["holes"]>([]);
  const [courseOptions, setCourseOptions] = useState<Course[]>([]);
  const [finishPrompt, setFinishPrompt] = useState<{ kind: "group" | "game"; teeGroup?: number; gaps: FinishGap[] } | null>(null);
  const [shareCard, setShareCard] = useState(false);
  const [shareGame, setShareGame] = useState(false);

  const onBackRef = useRef(onBack); onBackRef.current = onBack;   // 212.135: `load` closes a deleted game's room; the latest prop, not the first render's
  const load = useCallback(async () => {
    if (deviceState === "checking") recoveryReadyRef.current = false;
    if (resettingRef.current || scoreWriterRef.current?.busy || teamWriterRef.current?.busy) return;
    const request = ++loadRequestRef.current;
    const revision = scoreRevisionRef.current;
    // Boot the room from the local snapshot (merged with this device's per-hole
    // backups). Used for an offline cold launch, and as a fallback if a live fetch fails.
    const bootFromSnapshot = (): boolean => {
      const snap = loadGameSnapshot(gameId);
      if (!snap?.game) return false;
      const n0 = snap.game?.holes_meta?.length || 18;
      const mergedPlayers = (snap.players || []).map((p: any) => {
        const kept = loadGameScores(gameId, p.id), mem = memBackupRef.current.get(p.id);
        const backup = mem && mem.scoringVersion === (snap.game.scoring_version ?? 0) && (!kept || mem.at > kept.at) ? mem : kept;   // 212.209: the newest, as online
        if (!backup || !isPrimaryScoringDevice() || (backup.scoringVersion ?? 0) !== (snap.game.scoring_version ?? 0)) return p;
        const { merged } = mergeBackupRow(p, backup, n0, mergeBase(loadSyncedWatermark(gameId, p.id), loadUnsure(gameId, p.id), p));
        saveGameScores(gameId, p.id, merged, true, backup.at, backup.scoringVersion);
        return { ...p, ...merged };
      });
      setGame(snap.game as any);
      setPlayers(mergedPlayers);
      let offlineAlt = (snap.altShotScores || []) as AltShotScoreRow[];
      for (const d of isPrimaryScoringDevice() ? teamWriterRef.current?.pending() ?? loadAltShotDrafts(gameId) : []) {
        if ((d.scoringVersion ?? 0) === (snap.game.scoring_version ?? 0)) offlineAlt = upsertAltShotScoreLocal(offlineAlt, gameId, d.foursomeId, d.side, d.holeIndex, d.strokes, d.driveKey);
      }
      setAltShotScores(offlineAlt);
      const mineOff = mergedPlayers.find((p: any) => p.user_id === user.id) || null;
      setMe(mineOff);
      if (snap.courseTees) setCourseTees(snap.courseTees as any);
      if (mineOff && !hasCourseHandicap(mineOff, (snap.game as { course_par?: number | null } | null)?.course_par ?? null) && n0) setNeedsSetup(true);
      setLoading(false);
      return true;
    };
    // Offline: don't await fetches that will just hang for seconds — boot from the
    // snapshot straight away.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      recoveryReadyRef.current = false;
      if (bootFromSnapshot()) return;
      setLoadFailed(true); setLoading(false);
      return;
    }
    try {
    const { data: g, error: gameError } = await supabase
      .from("games")
      .select("*")
      .eq("id", gameId)
      .single();
    // bounded: one game's players
    const { data: ps, error: playersError } = await supabase
      .from("game_players")
      .select("*")
      .eq("game_id", gameId);
    if (request !== loadRequestRef.current || revision !== scoreRevisionRef.current || scoreWriterRef.current?.busy || teamWriterRef.current?.busy) return;
    if (gameError || playersError || !g || !ps) {
      // 212.135: "no row" while online is either a game the server no longer has, or a game this member can no longer
      // see. Only the server can tell them apart (game_exists is SECURITY DEFINER, membership-blind). A deleted game's
      // local copy is archived and cleared here — otherwise the phone shows it forever as FINAL + "not synced"
      // (owner, Nov 27: game 610175 deleted by system admin, still bootable from Profile three hours later).
      let unsure = false;
      if (gameError?.code === "PGRST116" && !playersError) {
        const { data: exists, error: existsError } = await supabase.rpc("game_exists", { p_game: gameId });
        if (request !== loadRequestRef.current) return;
        unsure = !!existsError;
        if (!existsError && exists === false) {   // quiet: not known to be deleted, so it is a failed load like any other (below)
          try { archiveScoringBackups(); } catch { /* archive is best-effort; the server has no game to lose scores for */ }
          clearAllGameScores(gameId); clearMemBackups();
          clearActiveGame();
          notifyInfo("This game was deleted. Its copy on this phone has been cleared.");
          onBackRef.current();
          return;
        }
      }
      recoveryReadyRef.current = false;
      if (!gameRef.current) bootFromSnapshot();
      setSyncState("error"); setLoadFailed(unsure || !(gameError?.code === "PGRST116" && !playersError));
      setLoading(false);
      return;
    }
    const { count: postedRounds, error: postedError } = await supabase
      .from("rounds")
      .select("id", { count: "exact", head: true })
      .eq("game_id", gameId)
      .is("deleted_at", null);
    if (!postedError) setPostedRoundCount(postedRounds || 0);   // quiet: the last count stays, and deleting asks the server again
    // bounded: one game's team holes (its teams x 18)
    const { data: altRows, error: altError } = await supabase
      .from("game_alt_shot_scores")
      .select("game_id,foursome_id,side,hole_index,strokes,drive_key,updated_at,updated_by")
      .eq("game_id", gameId);
    if (request !== loadRequestRef.current || revision !== scoreRevisionRef.current || scoreWriterRef.current?.busy || teamWriterRef.current?.busy) return;
    const sideOver: AltShotScoreDraft[] = [];
    let loadedAlt = (altRows || loadGameSnapshot(gameId)?.altShotScores || []) as AltShotScoreRow[];
    const altResetAt = (g as any)?.scores_reset_at ? new Date((g as any).scores_reset_at).getTime() : 0;
    for (const d of isPrimaryScoringDevice() ? teamWriterRef.current?.pending() ?? loadAltShotDrafts(gameId) : []) {
      if (((d.scoringVersion ?? 0) !== (g.scoring_version ?? 0)) || (d.scoringVersion == null && altResetAt && d.at < altResetAt)) { teamWriterRef.current?.forget(d); clearAltShotDraft(gameId, d.foursomeId, d.side, d.holeIndex); continue; }
      const keys: string[] = (((g as any).foursomes || []) as any[]).find((f) => f.id === d.foursomeId)?.[d.side] || [], rows = (ps as Player[]).filter((p) => keys.includes(pkey(p)));
      if (rows.length && !correctingRef.current && !claimingRef.current && (g as any).status !== "ended" && rows.every((p) => scoreKeptElsewhere(p, ps as Player[], g as Game, user.id))) { sideOver.push(d); continue; }   // 212.217: another scorer's now
      loadedAlt = upsertAltShotScoreLocal(loadedAlt, gameId, d.foursomeId, d.side, d.holeIndex, d.strokes, d.driveKey);
    }
    // 212.207: a scramble's or alternate-shot game's team scores ARE its scores: without them this is a failed load, not a blank card
    if (altError && keepsSideScores((g as any).game_type)) throw altError;
    if (!altError) setAltShotScores(loadedAlt);   // quiet: no other format uses them
    // Defensively normalize: a freshly created or legacy game may have null
    // pairings/teams/holes_meta, which would crash the match views downstream.
    const safeGame = g
      ? {
          ...g,
          pairings: Array.isArray((g as any).pairings) ? (g as any).pairings : [],
          teams: Array.isArray((g as any).teams) ? (g as any).teams : null,
          foursomes: Array.isArray((g as any).foursomes) ? (g as any).foursomes : null,
          holes_meta: Array.isArray((g as any).holes_meta) ? (g as any).holes_meta : [],
        }
      : g;
    setGame(safeGame as any);
    // Reconcile against the last CONFIRMED server snapshot, preserving local
    // corrections, deletions and stats. A read confirms remote data only. The
    // role-aware outbox below uploads pending edits after these rows are installed.
    const n = (safeGame as any)?.holes_meta?.length || 18;
    const resetAt = (safeGame as any)?.scores_reset_at ? new Date((safeGame as any).scores_reset_at).getTime() : 0;
    const reconciled: any[] = [];
    // 212.217: a card somebody else keeps now (they took over while this phone had no signal, say): their entries stand, and what this phone
    // hadn't sent is no longer waiting and no longer holds up Finish. The recovery copy on the phone is written first.
    let handedOver = 0; const overGroups = new Set<number | null>();
    // never on an ended game: what waits there is a correction or a late score, with its own way out. Not while this phone is taking a card over either
    const handOver = !correctingRef.current && !claimingRef.current && (safeGame as any)?.status !== "ended", taken = (p: any) => handOver && scoreKeptElsewhere(p, ps as Player[], safeGame as Game | null, user.id);
    // no copy (a full phone), no hand-over: it stays as it was, and the next refresh tries again
    let copied: boolean | null = null; const recoveryCopy = (): boolean => { if (copied == null) try { archiveScoringBackups(); copied = true; } catch { noteStorageWriteFailure(); copied = false; } return copied; };
    const copyOf = (id: string, b: { scores: any[]; putts: any[]; fairways: any[]; penalties: any[]; sand: any[]; at: number; scoringVersion?: number }) => { saveGameScores(gameId, id, b, true, b.at, b.scoringVersion); return recoveryCopy(); };   // an entry held only in memory goes into the copy too
    const scoredOf = (arr: any) => (Array.isArray(arr) ? arr.filter((v: any) => v != null && v > 0).length : 0);
    trace(`refresh: scorer ${isPrimaryScoringDevice() ? "yes" : "NO — phone entries ignored"} · ready ${recoveryReadyRef.current ? "yes" : "no"}`);
    for (const p of ps) {
      if (!isPrimaryScoringDevice()) { reconciled.push(p); continue; }
      // 212.26: the phone's backup, else this session's memory copy — an entry not yet confirmed must survive a refresh
      const mem = memBackupRef.current.get(p.id);
      const memOk = !!mem && mem.scoringVersion === (safeGame.scoring_version ?? 0) && !(resetAt && mem.at < resetAt);
      if (mem && !memOk) memBackupRef.current.delete(p.id);   // made before a reset: discarded, never resurrected
      const stored = loadGameScores(gameId, p.id);
      let backup = memOk && (!stored || mem!.at > stored.at) ? mem! : stored;
      if (!backup) trace(`refresh: ${String(p.display_name || "")} — no phone backup`);
      if (backup && (((backup.scoringVersion ?? 0) !== (safeGame.scoring_version ?? 0)) || (backup.scoringVersion == null && resetAt && backup.at < resetAt))) {
        trace(`refresh: ${String(p.display_name || "")} — phone backup DISCARDED (version ${backup.scoringVersion ?? 0} v ${safeGame.scoring_version ?? 0}${resetAt && backup.at < resetAt ? ", older than reset" : ""})`);
        clearGameScores(gameId, p.id);
        clearSyncedWatermark(gameId, p.id);
        backup = null;
      }
      const over = backup && taken(p) ? handOverBackup(backup, p, loadSyncedWatermark(gameId, p.id), p.user_id === user.id) : null;
      if (over && copyOf(p.id, backup!)) { overGroups.add(p.tee_group ?? null); handedOver += over.holes; backup = over.backup; memBackupRef.current.delete(p.id); trace(`refresh: ${String(p.display_name || "")} — ${over.holes} unsent, card kept by somebody else now`); }
      // what was sent and never answered counts only where this phone still writes: after a hand-over the new scorer's entry stands
      const unsure = ownUnsure(loadUnsure(gameId, p.id), !correctingRef.current && !canSendScore(p, (ps || []) as Player[], safeGame as Game | null, user.id), p.user_id === user.id);
      const { merged } = mergeBackupRow(p, backup || p, n, backup ? mergeBase(loadSyncedWatermark(gameId, p.id), unsure, p) : null);
      if (backup && scoredOf(backup.scores) !== scoredOf(merged.scores)) trace(`refresh: ${String(p.display_name || "")} — phone ${scoredOf(backup.scores)} holes, kept ${scoredOf(merged.scores)}, database ${scoredOf(p.scores)}`);
      saveGameScores(gameId, p.id, merged, true, backup?.at ?? Date.now(), backup?.scoringVersion ?? (safeGame.scoring_version ?? 0));
      // Never acknowledge the local merge here: the fetch confirmed only p.
      const confirmed = mergeBackupRow(p, p, n).merged;
      saveSyncedWatermark(gameId, p.id, confirmed, unsure);
      reconciled.push({ ...p, ...merged });
    }
    if (sideOver.length && handOver && sideOver.every((d) => { saveAltShotDraft(gameId, d); return true; }) && recoveryCopy()) { handedOver += sideOver.length; for (const d of sideOver) { teamWriterRef.current?.forget(d); clearAltShotDraft(gameId, d.foursomeId, d.side, d.holeIndex); } }
    if (handedOver) notifyInfo(`${(ps as Player[]).find((p) => p.is_marker && p.user_id !== user.id && (overGroups.size === 0 || overGroups.has(p.tee_group ?? null)))?.display_name || "Somebody else"} keeps this card now. ${handedOver} ${handedOver === 1 ? "score" : "scores"} your phone hadn't sent ${handedOver === 1 ? "wasn't" : "weren't"} added.`);
    gameRef.current = safeGame as any; setLoadFailed(false);
    if (endedRejectedRef.current && safeGame && safeGame.status !== "ended") endedRejectedRef.current = false;   // reopened, perhaps before this phone ever saw it end
    playersRef.current = reconciled;
    let mine = reconciled.find((p: any) => p.user_id === user.id) || null;
    setPlayers(reconciled);
    setMe(mine);
    if (safeGame) saveGameSnapshot(gameId, { game: safeGame, players: reconciled, altShotScores: loadedAlt });
    if (mine && !hasCourseHandicap(mine, (safeGame as { course_par?: number | null } | null)?.course_par ?? null) && (safeGame as any)?.holes_meta?.length)
      setNeedsSetup(true);
    setLoading(false);
    recoveryReadyRef.current = isPrimaryScoringDevice();
    trace(`refresh done · ready ${recoveryReadyRef.current ? "yes" : "no"}`);
    return isPrimaryScoringDevice();
    } catch {
      recoveryReadyRef.current = false;
      if (!gameRef.current) bootFromSnapshot();
      setSyncState("error"); setLoadFailed(true);
      setLoading(false);
    }
  }, [gameId, user.id, deviceState]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    let alive = true;
    const reloadAfterReset = async () => {
      recoveryReadyRef.current = false;
      await Promise.all([scoreWriterRef.current?.idle(), teamWriterRef.current?.idle()]);
      if (alive) {
        await load();
        notifyError("The organizer reset this game's scores. Earlier edits were not saved. The scorecard has been refreshed; reconnect if it could not load.");
      }
    };
    // 212.49: the game ended before this phone's scores reached the server (BN164). Unlike a reset, they are KEPT on
    // the phone — the organizer can reopen the game and they will sync then. Said once.
    let endedSaid = false;
    const endedNotice = async () => {
      if (!alive || endedSaid) return;
      endedSaid = true;
      const holes = countPending();
      await Promise.all([scoreWriterRef.current?.idle(), teamWriterRef.current?.idle()]);   // load() does nothing while a save is in line
      await load();
      notifyError(lateScoreNotice(holes));
    };
    window.addEventListener("bnn-game-ended-rejected", endedNotice);
    const dropMem = () => clearMemBackups();   // 212.29: a reset made elsewhere — pre-reset entries are void
    window.addEventListener("bnn-game-reset-rejected", dropMem);
    window.addEventListener("bnn-game-reset-rejected", reloadAfterReset);
    return () => { alive = false; window.removeEventListener("bnn-game-ended-rejected", endedNotice); window.removeEventListener("bnn-game-reset-rejected", dropMem); window.removeEventListener("bnn-game-reset-rejected", reloadAfterReset); };
  }, [load]);

  useEffect(() => {
    if (!game?.group_id || !game?.course) {
      setCourseTees([]);
      setCourseHoles([]);
      setCourseOptions([]);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const snap = loadGameSnapshot(gameId);
      setCourseTees(snap?.courseTees && snap.courseTees.length ? (snap.courseTees as any) : []);
      setCourseHoles(snap?.courseHoles && snap.courseHoles.length ? (snap.courseHoles as any) : []);
      return;
    }
    // Capture the already-validated identifiers before entering the async closure.
    // React state may change while the request is in flight, and TypeScript correctly
    // does not preserve property narrowing across that boundary.
    const groupId = game.group_id;
    const courseName = game.course;
    let alive = true;
    (async () => {
      try {
        const rows = await loadCoursesForGroup(supabase, groupId);
        if (!alive) return;
        const courses = rows.map((r: any) => ({ ...normalizeFavoriteCourse(r), id: r.id } as Course));
        setCourseOptions(courses);
        let found = courses.find((c: any) => c.name === courseName || courseLabel(c) === courseName);

        // A stale/missing group_courses link must not hide player-level tee choice.
        // Games store the course name, so fall back to the global course library by
        // exact name. Yardages may be absent; rating/slope are enough for handicap math.
        if (!found) {
          const { data: globalRows, error: globalError } = await supabase
            .from("favorite_courses")
            .select("*")
            .eq("deleted", false)
            .eq("name", courseName)
            .limit(10);
          if (globalError && alive) notifyError(failureMessage("Couldn't load this course's tees", globalError));
          if (!globalError) {
            const globalCourses = (globalRows || []).map((r: any) => normalizeFavoriteCourse(r));
            found = globalCourses.find((c: any) => c.name === courseName || courseLabel(c) === courseName);
          }
        }

        const tees = Array.isArray(found?.tees) ? found.tees : [];
        const fullHoles = Array.isArray(found?.holes) ? found.holes : [];
        setCourseHoles(fullHoles);
        if (fullHoles.length) saveGameSnapshot(gameId, { courseHoles: fullHoles });
        if (tees.length) {
          setCourseTees(tees);
          saveGameSnapshot(gameId, { courseTees: tees });
          return;
        }

        // Keep saved tee snapshots rather than blanking the selector when course data
        // is temporarily unavailable. The OrganizerPanel also merges game-player tee
        // snapshots so existing player-level tee choices remain usable.
        const snap = loadGameSnapshot(gameId);
        setCourseTees(snap?.courseTees && snap.courseTees.length ? (snap.courseTees as any) : []);
        setCourseHoles(snap?.courseHoles && snap.courseHoles.length ? (snap.courseHoles as any) : []);
      } catch (e) {
        if (!alive) return;
        const snap = loadGameSnapshot(gameId);
        if (!snap?.courseTees?.length) notifyError(failureMessage("Couldn't load this course's tees", e as Error));
        if (snap?.courseTees?.length) setCourseTees(snap.courseTees as any);
        if (snap?.courseHoles?.length) setCourseHoles(snap.courseHoles as any);
      }
    })();
    return () => { alive = false; };
  }, [game?.group_id, game?.course]);

  // Auto-refresh every minute so players see each other's scores without manual refresh.
  // Pauses while actively entering a score (a save in the last 25s, or one in progress).
  const lastEditRef = React.useRef(0);
  useEffect(() => {
    const t = setInterval(() => {
      if (savingHole != null) return;
      if (Date.now() - (lastEditRef.current || 0) < 25000) return;
      load();
    }, 60000);
    return () => clearInterval(t);
  }, [load, savingHole, game?.status]);

  // Real-time: refresh within ~1s when anyone's scores or the marker change,
  // so read-only viewers see the marker's entries land live. Guarded by
  // lastEditRef so it never clobbers an edit this device just made.
  useEffect(() => {
    if (!gameId) return;
    const refresh = () => {
      if (Date.now() - (lastEditRef.current || 0) < 1500) return;
      load();
    };
    const ch = supabase
      .channel(`game-${gameId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_players", filter: `game_id=eq.${gameId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_alt_shot_scores", filter: `game_id=eq.${gameId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "games", filter: `id=eq.${gameId}` }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [gameId]);

  // Lock-time safety: when the page hides (screen lock / app background), force the
  // latest scores into the local backup AND re-attempt the DB write, so a hole
  // entered an instant before locking can't be lost to a frozen network request.
  const meRef = React.useRef<Player | null>(me);
  meRef.current = me;
  const gameIdRef = React.useRef(gameId);
  gameIdRef.current = gameId;
  const playersRef = React.useRef<Player[]>(players);
  playersRef.current = players;
  // Pending = holes saved on this phone but not yet confirmed on the server.
  const [pendingHoles, setPendingHoles] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const countPending = React.useCallback(() => {
    let total = 0;
    for (const pl of playersRef.current) {
      const b = newestBackup(pl.id);
      if (!b) continue;
      total += rowPendingHoles(b as any, loadSyncedWatermark(gameIdRef.current, pl.id));
    }
    // 212.209: and a scramble's or alternate shot's team scores. They were left out: no "not synced yet", no Sync now for them
    return total + (gameRef.current && keepsSideScores(gameRef.current.game_type) ? teamWriterRef.current?.pending().length ?? 0 : 0);
  }, []);
  const recomputePending = React.useCallback(() => { setPendingHoles(countPending()); }, [countPending]);
  // Durable outbox drain: push every row whose local backup differs from its synced
  // watermark (only changed columns, under the existing single-writer model),
  // then mark it synced. Triggered on reconnect, foreground, a slow poll, and manual
  // Sync now — so recovery never depends on the browser’s online event firing.
  const drainingRef = React.useRef(false);
  // Set after pushRowCols is defined below; lets this memoized drain always use the latest.
  const pushRowColsRef = React.useRef<(rowId: string, bundle: any, clock?: Record<string, unknown>) => Promise<boolean>>(async () => true);
  const drainOutbox = React.useCallback(async (): Promise<number> => {
    if (!isPrimaryScoringDevice() || (typeof navigator !== "undefined" && navigator.onLine === false)) return 0;
    if (drainingRef.current) return 0;
    drainingRef.current = true;
    let pushed = 0;
    try {
      for (const pl of playersRef.current) {
        const b = newestBackup(pl.id);
        if (!b) continue;
        if (rowPendingHoles(b as any, loadSyncedWatermark(gameIdRef.current, pl.id)) === 0) continue;
        const bundle = { scores: b.scores, putts: b.putts, fairways: b.fairways, penalties: b.penalties, sand: b.sand };
        // Column-scoped + role-aware: marker/self direct-writes changed columns; a
        // non-marker's own row goes stats-only through the chokepoint. LWW per column.
        const okd = await pushRowColsRef.current(pl.id, bundle);
        if (okd) pushed++;
      }
      if (gameRef.current && keepsSideScores(gameRef.current.game_type)) await teamWriterRef.current?.flush();
    } finally {
      drainingRef.current = false;
      recomputePending();
    }
    return pushed;
  }, [recomputePending]);
  // 212.49: the organizer reopened the game — scores this phone kept after the end (BN164) may now sync
  useEffect(() => {
    if (game && lateScoreHold({ refused: endedRejectedRef.current, status: game.status }).resume) { endedRejectedRef.current = false; void drainOutbox(); }
  }, [game?.status, drainOutbox]);
  const syncNow = async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      notifyError("You\u2019re offline. Your scores are saved on this phone and will sync automatically when you\u2019re back in range.");
      return;
    }
    // 212.134: say why nothing will be sent, instead of a silent no-op (the Profile's "Open ›" lands here)
    if (!isPrimaryScoringDevice()) {
      notifyError("This phone is no longer the scoring device, so its saved entries can\u2019t be sent from here. Make it primary (the notice above) or use Profile \u2192 Download saved scores.");
      return;
    }
    setSyncing(true);
    try { if (await load()) await drainOutbox(); } finally { setSyncing(false); }
  };
  // True when someone ELSE is the marker for my group — then the marker owns my
  // row and this device must never write it (a stale background flush would
  // otherwise clobber the marker's latest entry).
  const markerOwnsMyRowRef = React.useRef(false);
  markerOwnsMyRowRef.current = markerOwnsMyRow({
    teeGroupsInUse,
    myUserId: user.id,
    myTeeGroup: myRow?.tee_group ?? null,
    myIsMarker: myRow?.is_marker ?? false,
    gameMarkerUserId: game?.marker_user_id ?? null,
    players,
  }) || (!!myRow && organizerHolds(myRow.tee_group) && holderOf(myRow.tee_group) !== user.id);   // 212.55/212.150: someone else holds my group
  // True when the gross score for a given row is owned by SOMEONE ELSE (a group/tee-group
  // marker, or the whole-game marker) — i.e. this device may write that row's peripheral
  // stats but never its score. Individual scoring returns false (you own your own row).
  const scoreLockedForRow = React.useCallback((rowId: string): boolean => {
    const row = playersRef.current.find((p) => p.id === rowId);
    if (!row) return true;
    if (correctingRef.current) return false;   // 212.54: the organizer correcting an ended game
    return scoreKeptElsewhere(row, playersRef.current, gameRef.current, user.id);
  }, [user.id]);
  // Shared writer serializes each row and acknowledges only confirmed writes.
  if (!scoreWriterRef.current) scoreWriterRef.current = createGameScoreWriter({
    backup: rowId => newestBackup(rowId) as never,
    unsure: rowId => loadUnsure(gameIdRef.current, rowId) as never,
    markUnsure: (rowId, body) => markUnsure(gameIdRef.current, rowId, body),
    watermark: rowId => loadSyncedWatermark(gameIdRef.current, rowId),
    confirm: (rowId, bundle) => saveSyncedWatermark(gameIdRef.current, rowId, bundle),
    locked: rowId => scoreLockedForRow(rowId),
    paused: () => {
      const why = [!isPrimaryScoringDevice() && "not the scorer", !recoveryReadyRef.current && "recovery not ready", resettingRef.current && "reset in progress", endedRejectedRef.current && "game ended", (typeof navigator !== "undefined" && !navigator.onLine) && "offline"].filter(Boolean);
      if (why.length) trace(`held: ${why.join(", ")}`);
      return why.length > 0;
    },
    revision: () => { scoreRevisionRef.current++; },
    send: async (rowId, body, locked, clock) => {
      const backup = loadGameScores(gameIdRef.current, rowId);
      trace(`sending ${Object.keys(body).join("+")}${locked ? " (stats only)" : ""}`);
      const { data, error } = await supabase.rpc("save_game_score_bundle", {
        p_player: rowId, p_version: backup?.scoringVersion ?? (gameRef.current?.scoring_version ?? 0),
        p_patch: { ...body, ...(!locked ? clock || {} : {}) }, p_stats_only: locked,
      });
      trace(error ? `refused: ${error.code || ""} ${error.message || ""}`.slice(0, 160) : "sent: OK");
      if (isDeviceRejection(error)) markScoringDeviceRevoked();
      if (error?.code === "BN163") {
        recoveryReadyRef.current = false;
        window.dispatchEvent(new Event("bnn-game-reset-rejected"));
      }
      if (isLateScoreRefusal(error)) { endedRejectedRef.current = true; window.dispatchEvent(new Event("bnn-game-ended-rejected")); }
      const saved = !error && !!data && Object.entries(body).every(([col, value]) => JSON.stringify(data[col]) === JSON.stringify(value));
      if (!saved && data?.late) skipSaveNumbersAhead();   // 212.215: the card stays unsent, and the next try is counted as the newest
      return saved;
    },
  });
  // The holes this phone keeps for a team, in the same kind of line (212.209). A hole entered before a reset is dropped, never sent.
  if (!teamWriterRef.current) teamWriterRef.current = createTeamScoreWriter({
    drafts: () => loadAltShotDrafts(gameIdRef.current),
    memory: scoringMemory(user.id, gameId).team,
    clear: (d) => { const kept = loadAltShotDrafts(gameIdRef.current).find((x) => teamHoleKey(x) === teamHoleKey(d)); if (kept && (sameTeamScore(kept, d) || kept.at <= d.at)) clearAltShotDraft(gameIdRef.current, d.foursomeId, d.side, d.holeIndex); },
    paused: () => !isPrimaryScoringDevice() || !recoveryReadyRef.current || resettingRef.current || endedRejectedRef.current || (typeof navigator !== "undefined" && !navigator.onLine),
    revision: () => { scoreRevisionRef.current++; },
    send: async (d) => {
      const g = gameRef.current; if (!g) return "held";
      if ((d.scoringVersion ?? 0) !== (g.scoring_version ?? 0)) return "void";
      const hole = { p_game: g.id, p_version: d.scoringVersion ?? 0, p_foursome_id: d.foursomeId, p_side: d.side, p_hole_index: d.holeIndex, p_strokes: d.strokes };
      const { error } = g.game_type === "scramble" ? await supabase.rpc("save_scramble_score_fenced", { ...hole, p_drive_key: d.driveKey ?? null }) : await supabase.rpc("save_alt_shot_score_fenced", hole);
      if (!error) return "saved";
      if (isDeviceRejection(error)) { markScoringDeviceRevoked(); return "held"; }
      if (error.code === "BN163") { recoveryReadyRef.current = false; window.dispatchEvent(new Event("bnn-game-reset-rejected")); return "held"; }
      if (isLateScoreRefusal(error)) { endedRejectedRef.current = true; window.dispatchEvent(new Event("bnn-game-ended-rejected")); return "held"; }
      // the database's own answer: it will say the same every time. Anything else is the connection or the server having a bad moment
      if (/Authentication required|permission denied/i.test(error.message || "")) return "held";   // signed out: the entry is fine, the session isn't
      return /^(P0001|22|23|42501)/.test(error.code || "") ? { refused: error.message } : "unreachable";
    },
  });
  const pushRowCols = async (rowId: string, _bundle: any, clock?: Record<string, unknown>): Promise<boolean> => {
    const ok = await scoreWriterRef.current!.write(rowId, clock);
    recomputePending();
    if (!ok) setSyncState("error");
    return ok;
  };
  pushRowColsRef.current = pushRowCols;
  useEffect(() => {
    const flush = () => {
      if (resettingRef.current) return;       // a reset is in progress; don't write
      const m = meRef.current;
      if (!m) return;
      const gid = gameIdRef.current;
      const bundle = { scores: m.scores || [], putts: m.putts || [], fairways: m.fairways || [], penalties: m.penalties || [], sand: m.sand || [] };
      saveGameScores(gid, m.id, bundle, false, undefined, gameRef.current?.scoring_version ?? 0);              // synchronous local backup, always lands
      // Best-effort network flush of only my changed columns; if a marker owns my score
      // it goes stats-only through the chokepoint (pushRowCols handles the routing).
      void pushRowColsRef.current(m.id, bundle);
    };
    const onVis = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("freeze", flush);
    window.addEventListener("pagehide", flush);
    window.addEventListener("blur", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("freeze", flush);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("blur", flush);
    };
  }, []);

  // When the device comes back online, reload — which reconciles every backed-up
  // row against its confirmed watermark, then drains pending changes. This
  // syncs without needing to reopen the game.
  useEffect(() => {
    // Reconnect: read current reset/ownership state before admitting recovered edits.
    const onOnline = () => { load().then(ready => { if (ready) return drainOutbox(); }); };
    // Foreground / focus: covers cases where the 'online' event never fires.
    const onVis = () => { if (document.visibilityState === "visible") load().then(ready => { if (ready) return drainOutbox(); }); };
    const onFocus = () => { load().then(ready => { if (ready) return drainOutbox(); }); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    // Slow poll: drainOutbox is a cheap local check when nothing's dirty / offline.
    const iv = window.setInterval(() => { load().then(ready => { if (ready) return drainOutbox(); }); }, 20000);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(iv);
    };
  }, [drainOutbox, load]);
  // Recompute the pending count whenever the players (and thus their scores) change.
  useEffect(() => { recomputePending(); void drainOutbox(); }, [players, recomputePending, drainOutbox]);

  // Build a player's per-hole Hole[] (with strokes received) for scoring math.
  const playerHoles = (p: Player): Hole[] => PS.playerHoles(p, game);
  const playerPoints = (p: Player) => PS.playerPoints(p, game);
  const playerThru = (p: Player) => PS.playerThru(p);
  // Gross = total strokes on holes played. Net = gross minus strokes received on those holes.
  const playerGross = (p: Player) => PS.playerGross(p, game);
  const playerNet = (p: Player) => PS.playerNet(p, game);
  // Net score relative to par, derived from Stableford: par = 2 pts/hole, so rel = 2*thru − points.
  const relToParStr = (p: Player) => PS.relToParStr(p, game);
  // Par of the holes played so far (for true stroke over/under par, uncapped).
  const parThru = (p: Player) => PS.parThru(p, game);
  const leaderName = (full: string) => PS.leaderName(full);

  // Save one hole's data (strokes / putts / fairway) for me.
  // Push a score row to the server with visible status + safe retries. The local backup
  // (saveGameScores) is always written BEFORE this runs, so data is never lost; this just
  // surfaces sync state and retries. Retries re-read the freshest local backup for the row,
  // so a slow retry can never revert a hole entered in the meantime.
  const pushScores = async (rowId: string, firstBody: Record<string, unknown>) => {
    const gid = gameIdRef.current;
    const clock: Record<string, unknown> = {};
    if ("clock_start" in firstBody) clock.clock_start = (firstBody as any).clock_start;
    if ("clock_end" in firstBody) clock.clock_end = (firstBody as any).clock_end;
    const bundleOf = (src: Record<string, unknown>) => ({
      scores: (src as any).scores, putts: (src as any).putts, fairways: (src as any).fairways,
      penalties: (src as any).penalties, sand: (src as any).sand,
    });
    const freshest = () => {
      const b = newestBackup(rowId);
      return b ? bundleOf(b as any) : bundleOf(firstBody);
    };
    memBackupRef.current.set(rowId, { ...(bundleOf(firstBody) as any), at: Date.now(), scoringVersion: gameRef.current?.scoring_version ?? 0 });   // 212.26 / 212.29
    if (!loadGameScores(gid, rowId)) trace("phone backup missing — sending from memory");
    const version = gameRef.current?.scoring_version ?? 0;
    for (let n = 0; n < 4; n++) {
      if (!isPrimaryScoringDevice()) return;
      if ((gameRef.current?.scoring_version ?? 0) !== version) { setSyncState("idle"); return; }   // reset meanwhile: this entry and its clock are void
      setSyncState(n === 0 ? "saving" : "retry");
      const okd = await pushRowCols(rowId, n === 0 ? bundleOf(firstBody) : freshest(), clock);   // 212.209: the clock too, until a try succeeds
      trace(`save try ${n + 1}: ${okd ? "saved" : "not saved"}`);
      if (okd) {
        memBackupRef.current.delete(rowId);   // 212.29: confirmed — the memory copy is only for unsent entries
        setSyncState("synced");
        recomputePending();
        window.setTimeout(() => setSyncState((cur) => (cur === "synced" ? "idle" : cur)), 1600);
        return;
      }
      if (n < 3) await new Promise((r) => setTimeout(r, 1500 * (n + 1)));
    }
    setSyncState("error"); // saved on this device; reconciles on next open
  };

  const setMyHole = async (
    holeIdx: number,
    patch: {
      strokes?: number | null;
      putts?: number | null;
      fairway?: "hit" | "miss" | "left" | "right" | null;
      penalties?: number | null;
      sand?: boolean | null;
    },
  ) => {
    if (!me || !isPrimaryScoringDevice()) return;
    const n = game?.holes_meta.length || 18;
    const scores = [...(me.scores || Array(n).fill(null))];
    const putts = [...(me.putts || Array(n).fill(null))];
    const fairways = [...(me.fairways || Array(n).fill(null))];
    const penalties = [...(me.penalties || Array(n).fill(null))];
    const sand = [...(me.sand || Array(n).fill(null))];
    if ("strokes" in patch) scores[holeIdx] = patch.strokes ?? null;
    if ("putts" in patch) putts[holeIdx] = patch.putts ?? null;
    if ("fairway" in patch) fairways[holeIdx] = patch.fairway ?? null;
    if ("penalties" in patch) penalties[holeIdx] = patch.penalties ?? null;
    if ("sand" in patch) sand[holeIdx] = patch.sand ?? false;
    const clockPatch: { clock_start?: string; clock_end?: string } = {};
    const nowIso = new Date().toISOString();
    if (me.clock_start == null) clockPatch.clock_start = nowIso;
    if (roundFinished(scores, game?.holes_meta || [], me.start_hole) && me.clock_end == null) clockPatch.clock_end = nowIso;   // 212.149: the group's last hole as played, not hole 18
    const updated = { ...me, scores, putts, fairways, penalties, sand, ...clockPatch };
    setMe(updated);
    setPlayers((ps) => ps.map((p) => (p.id === me.id ? updated : p)));
    // Synchronous local backup FIRST — survives an immediate lock even if the
    // network write below gets frozen. Reconciled to the DB on next load.
    if (game) saveGameScores(game.id, me.id, { scores, putts, fairways, penalties, sand }, true, undefined, game.scoring_version ?? 0);
    setSavingHole(holeIdx);
    scoreRevisionRef.current++;
    lastEditRef.current = Date.now();
    await pushScores(me.id, { scores, putts, fairways, penalties, sand, ...clockPatch });
    lastEditRef.current = Date.now();
    setSavingHole(null);
    if ("penalties" in patch) void checkPuttsAsPenalties(updated);   // 212.150


  };

  // 212.150 (owner, Dec 13 — game 155630): a card that looks like PUTTS keyed into the penalty box (two holes in a row with a
  // penalty of 1–3 and no putts) gets one question: move them to putts, or keep them. "They're penalties" is remembered
  // for that card for this visit; after a move, later holes are still watched.
  const puttsPromptQuiet = React.useRef<Set<string>>(new Set());
  const checkPuttsAsPenalties = async (row: Player) => {
    if (!game) return;
    const key = `${game.id}:${row.id}`;
    const keptKey = `bnn.puttsPromptKept.${key}`;
    let kept = false; try { kept = localStorage.getItem(keptKey) === "1"; } catch { /* storage unavailable */ }
    if (kept || puttsPromptQuiet.current.has(key)) return;
    const n = game.holes_meta.length || 18;
    const wrap = Number((row as { start_hole?: number | null }).start_hole ?? 1) > 1;   // 18 → 1 in a row only after a later start
    const idx = puttsKeyedAsPenalties((row.putts || []) as (number | null)[], (row.penalties || []) as (number | null)[], n, wrap);
    if (!idx) return;
    puttsPromptQuiet.current.add(key);   // one question at a time
    const list = idx.map((i) => game.holes_meta[i]?.n ?? i + 1).join(", ");
    const ok = await askConfirm({ title: "Putts, not penalties?", message: `${row.display_name} has a penalty and no putts on ${idx.length === 1 ? "hole" : "holes"} ${list}. Did you mean putts?`, confirmLabel: "Move to putts", cancelLabel: "They're penalties" });
    if (!ok) { try { localStorage.setItem(keptKey, "1"); } catch { /* the in-memory flag still holds for this visit */ } return; }   // "They're penalties": not asked again for this card
    puttsPromptQuiet.current.delete(key);
    // review (212.150): the card may have moved on while the question was open — re-read the LATEST row, work the holes out
    // again, and change only those cells' putts and penalties; every other value is the latest one
    const latest = playersRef.current.find((p) => p.id === row.id);
    if (!latest) return;
    const idx2 = puttsKeyedAsPenalties((latest.putts || []) as (number | null)[], (latest.penalties || []) as (number | null)[], n, wrap);
    if (!idx2) return;
    const moved = movePenaltiesToPutts([...((latest.putts || Array(n).fill(null)) as (number | null)[])], [...((latest.penalties || Array(n).fill(null)) as (number | null)[])], idx2);
    const scores = [...(latest.scores || Array(n).fill(null))], fairways = [...(latest.fairways || Array(n).fill(null))], sand = [...(latest.sand || Array(n).fill(null))];
    const fixed = { ...latest, putts: moved.putts, penalties: moved.penalties };
    setPlayers((ps) => ps.map((p) => (p.id === row.id ? { ...p, putts: moved.putts, penalties: moved.penalties } : p)));
    if (row.id === me?.id) setMe(fixed);
    saveGameScores(game.id, row.id, { scores, putts: moved.putts, fairways, penalties: moved.penalties, sand }, true, undefined, game.scoring_version ?? 0);
    scoreRevisionRef.current++;
    lastEditRef.current = Date.now();
    await pushScores(row.id, { scores, putts: moved.putts, fairways, penalties: moved.penalties, sand });
    lastEditRef.current = Date.now();
  };

  // Marker: write one hole for ANY player in the group. Requires marker rights,
  // enforced server-side by RLS (see migration 0006).
  const setPlayerHole = async (
    playerId: string,
    holeIdx: number,
    patch: { strokes?: number | null; putts?: number | null; fairway?: "hit" | "miss" | "left" | "right" | null; penalties?: number | null; sand?: boolean | null },
  ) => {
    const target = players.find((p) => p.id === playerId);
    trace(`tap ${target?.display_name || "?"} hole ${holeIdx + 1}${"strokes" in patch ? ` = ${patch.strokes}` : ""} · scorer ${isPrimaryScoringDevice() ? "yes" : "NO"}`);
    if (!game || !target || !isPrimaryScoringDevice()) return;
    const n = game.holes_meta.length || 18;
    const scores = [...(target.scores || Array(n).fill(null))];
    const putts = [...(target.putts || Array(n).fill(null))];
    const fairways = [...(target.fairways || Array(n).fill(null))];
    const penalties = [...(target.penalties || Array(n).fill(null))];
    const sand = [...(target.sand || Array(n).fill(null))];
    if ("strokes" in patch) scores[holeIdx] = patch.strokes ?? null;
    if ("putts" in patch) putts[holeIdx] = patch.putts ?? null;
    if ("fairway" in patch) fairways[holeIdx] = patch.fairway ?? null;
    if ("penalties" in patch) penalties[holeIdx] = patch.penalties ?? null;
    if ("sand" in patch) sand[holeIdx] = patch.sand ?? false;
    const clockPatch: { clock_start?: string; clock_end?: string } = {};
    const nowIso = new Date().toISOString();
    if (target.clock_start == null) clockPatch.clock_start = nowIso;
    if (roundFinished(scores, game?.holes_meta || [], target.start_hole) && target.clock_end == null) clockPatch.clock_end = nowIso;   // 212.149: the group's last hole as played, not hole 18
    const updated = { ...target, scores, putts, fairways, penalties, sand, ...clockPatch };
    setPlayers((ps) => ps.map((p) => (p.id === playerId ? updated : p)));
    if (target.id === me?.id) setMe(updated);
    // Group scoring: the marker holds everyone's scores, so back up EVERY row this
    // device writes (not just the marker's own) — with penalties/sand — so an
    // offline/lock entry for any player is recoverable. Synced back on reopen /
    // reconnect (see load()).
    if (game) saveGameScores(game.id, playerId, { scores, putts, fairways, penalties, sand }, true, undefined, game.scoring_version ?? 0);
    scoreRevisionRef.current++;
    lastEditRef.current = Date.now();
    await pushScores(playerId, { scores, putts, fairways, penalties, sand, ...clockPatch });
    lastEditRef.current = Date.now();
    if ("penalties" in patch) void checkPuttsAsPenalties(updated);   // 212.150


  };


  // One ball per team: alternate shot, and (211.1) a scramble with whose drive it was. Saved on the phone first, then sent in line
  // (212.209, lib/team-score-sync): a correction can't be overtaken by the entry it corrects.
  const setTeamHole = async (format: "alt_shot" | "scramble", foursomeId: string, side: AltShotScoreSide, holeIdx: number, strokes: number | null, driveKey?: string | null) => {
    if (!game || game.game_type !== format || !isPrimaryScoringDevice()) return;
    setAltShotScores((rows) => upsertAltShotScoreLocal(rows, game.id, foursomeId, side, holeIdx, strokes, driveKey));
    const draft = { foursomeId, side, holeIndex: holeIdx, strokes, ...(driveKey !== undefined ? { driveKey } : {}), at: Date.now(), scoringVersion: game.scoring_version ?? 0 };
    teamWriterRef.current!.hold(draft);
    saveAltShotDraft(game.id, draft);
    scoreRevisionRef.current++;
    recomputePending();
    if (typeof navigator !== "undefined" && navigator.onLine === false) { setSyncState("retry"); return; }
    for (let n = 0; n < 4; n++) {
      if (!isPrimaryScoringDevice()) return;
      setSyncState(n === 0 ? "saving" : "retry");
      const ok = await teamWriterRef.current!.write(draft);
      recomputePending();
      if (ok) {
        setSyncState("synced");
        window.setTimeout(() => setSyncState((cur) => cur === "synced" ? "idle" : cur), 1200);
        return;
      }
      if (teamWriterRef.current!.pending().some((d) => teamHoleKey(d) === teamHoleKey(draft) && !sameTeamScore(d, draft))) return;   // corrected since: the newer entry is in line and reports for itself
      if (n < 3) await new Promise((r) => setTimeout(r, 1500 * (n + 1)));
    }
    setSyncState("error");   // on this phone; drainOutbox tries again
  };
  /** A team score the database will never take (its team was changed, say) would hold up finishing for ever: show why, and let the scorer
   *  remove it. True to carry on. */
  const dropRefused = async (): Promise<boolean> => {
    const bad = teamWriterRef.current?.refused() ?? []; if (!bad.length) return true;
    const ok = await askConfirm({ title: `${bad.length} team ${bad.length === 1 ? "score" : "scores"} can't be saved`, danger: true, confirmLabel: bad.length === 1 ? "Remove it" : "Remove them", cancelLabel: "Keep",
      message: `${bad.map((r) => `Hole ${r.d.holeIndex + 1}${r.d.strokes == null ? "" : `, ${r.d.strokes}`}: ${r.why}`).join("\n")}\n\nOnly this phone has ${bad.length === 1 ? "it" : "them"}. Fix the teams and sync again, or remove ${bad.length === 1 ? "it" : "them"} here.` });
    if (!ok) return false;
    bad.forEach((r) => teamWriterRef.current?.forget(r.d)); recomputePending(); await load(); return true;
  };
  const setAltShotSideHole = (foursomeId: string, side: AltShotScoreSide, holeIdx: number, strokes: number | null) => setTeamHole("alt_shot", foursomeId, side, holeIdx, strokes);
  const setScrambleSideHole = (foursomeId: string, side: AltShotScoreSide, holeIdx: number, strokes: number | null, driveKey: string | null) => setTeamHole("scramble", foursomeId, side, holeIdx, strokes, driveKey);

    // Claim / release the group scorecard (the "marker"). Uses a SECURITY DEFINER
  // RPC so only a group member can claim, and only the marker can release.
  const takeOverScoring = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game) return;
    if (!requireOnline("You're offline. Changing who keeps score needs a connection — reconnect at the clubhouse first. Keep playing; scores are saved on this phone.")) return;
    setGame({ ...game, marker_user_id: user.id }); // optimistic
    setCardView(true);
    claimingRef.current = true; let ok = false;
    try { ok = !!(await write(supabase.rpc("claim_marker", { p_game_id: game.id }), "You're not keeping score yet")); } finally { claimingRef.current = false; }
    if (!ok) load();
  };
  const releaseScoring = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game) return;
    if (!requireOnline("You're offline. Changing who keeps score needs a connection — reconnect at the clubhouse first. Keep playing; scores are saved on this phone.")) return;
    setGame({ ...game, marker_user_id: null });
    if (!(await write(supabase.rpc("release_marker", { p_game_id: game.id }), "You're still keeping score"))) load();
  };

  // "Everyone scores their own" — disband group scoring so every player gets their
  // own card back. ANY member can do this, not just the current marker: releasing
  // the marker to "nobody" is holder-only, but anyone may take it over first
  // (claim_marker / claim_group_marker overwrite the current holder). So when we
  // don't already hold it, we claim-then-release. A marker exists continuously
  // until that final release, so individual cards stay hidden the whole time and
  // no two devices ever write the same row (the no-dupe-write invariant).
  const everyoneScoresOwn = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game) { setCardView(false); return; }
    if (!requireOnline("You're offline. Changing who keeps score needs a connection — reconnect at the clubhouse first. Keep playing; scores are saved on this phone.")) return;
    // Disband group scoring: clear BOTH marker mechanisms (a game can carry a
    // simple games.marker_user_id AND tee groups), so each player gets their own
    // card back. Any member can do this — releasing to "nobody" is holder-only,
    // but anyone may take the marker over first, so we claim-then-release when we
    // don't already hold it. A marker exists continuously until the final release,
    // so individual cards stay hidden the whole time and no two devices ever write
    // the same row.
    const STILL = "Scoring wasn't handed back, so one person still keeps it";   // 212.207: stop at the first refusal and show who really has it
    if (!(await write(supabase.rpc("everyone_scores_own", { p_game: game.id }), STILL))) { load(); return; }   // 0274: claims and releases in one go, and tells nobody "took over"
    setGame({ ...game, marker_user_id: null }); // optimistic
    setPlayers((ps) => ps.map((p) => (myRow?.tee_group != null && p.tee_group === myRow.tee_group ? { ...p, is_marker: false } : p))); // optimistic
    setCardView(false);
    load();
  };
  const completeSetup = async () => {
    if (!game || !me) return;
    const idxVal = idxStr.trim() === "" ? null : parseFloat(idxStr);
    // Use this player's own rating/slope if set, else borrow from another player who has them.
    const ref =
      me.rating != null && me.slope != null
        ? me
        : players.find((p) => p.rating != null && p.slope != null);
    const rating = ref?.rating ?? null,
      slope = ref?.slope ?? null;
    const ch =
      idxVal != null &&
      rating != null &&
      slope != null &&
      game.course_par != null
        ? courseHandicap(idxVal, slope, rating, game.course_par)
        : null;
    const { error: setupErr } = await hit(supabase
      .from("game_players")
      .update({
        handicap_index: idxVal,
        rating,
        slope,
        tee_name: ref?.tee_name ?? me.tee_name ?? null,
        course_handicap: ch,
      }, { count: "exact" })
      .eq("id", me.id));
    if (!saved(setupErr, "save your handicap")) return;
    setNeedsSetup(false);
    await load();
  };

  const setupDecision = (action: SetupAction): SetupDecision => {
    if (!game) return { decision: "block", reason: "Game is not loaded." };
    return decideSetupChange({ game, players, action });
  };
  // 212.51 (owner, Oct 26: "It doesn't look like it saved … there is no message either way"): a setup save says when the
  // server refuses it — in the server's own words — and, where asked, confirms when it lands. Since 0221/0222 the server
  // refuses what the app refuses; a save that ignored the answer became a silent failure.
  const saved = (error: { message?: string } | null | undefined, what: string, ok?: string): boolean => {
    if (error) { notifyError(`Couldn't ${what} — ${error.message || "please try again"}`); return false; }
    if (ok) notifyInfo(ok);
    return true;
  };
  const allowSetupChange = async (action: SetupAction): Promise<boolean> => {
    const d = setupDecision(action);
    if (d.decision === "block") { notifyError(d.reason); return false; }
    if (d.decision === "confirm") return (await askConfirm(`${d.title}\n\n${d.message}`));
    return true;
  };

  // Organizer: override any player's handicap index for this game (recomputes course handicap).
  const overridePlayerHandicap = async (p: Player, idxVal: number | null) => {
    if (!game || !(await allowSetupChange({ type: "set_handicap", player: p }))) return;
    // Handicap overrides must use THIS player's selected tee snapshot. Never borrow
    // another player's rating/slope: that can produce a valid-looking but wrong CH.
    const rating = p.rating ?? null;
    const slope = p.slope ?? null;
    const ch =
      idxVal != null &&
      rating != null &&
      slope != null &&
      game.course_par != null
        ? courseHandicap(idxVal, slope, rating, game.course_par)
        : null;
    // 212.213: what is said is the handicap for the holes of THIS game (the row keeps the 18-hole figure, as every row does)
    const holesN = game.holes_meta?.length, says = courseHandicapOf({ ...p, handicap_index: idxVal, course_handicap: ch, course_handicap_source: "derived" }, game.course_par, holesN), wasCh = courseHandicapOf(p, game.course_par, holesN);
    const { error: hcpErr } = await hit(supabase
      .from("game_players")
      .update({
        handicap_index: idxVal,
        course_handicap: ch,
        handicap_set_for_game: !!p.user_id && typedForGame(idxVal, (clubIndexes ?? (await loadClubIndexes()))?.[p.user_id]),   // 0268
      }, { count: "exact" })
      .eq("id", p.id));
    if (!saved(hcpErr, `save ${p.display_name}'s handicap`, `${p.display_name}'s handicap saved${idxVal != null ? ` (index ${idxVal}${says != null ? `, course handicap ${says}` : ""})` : ""}.`)) { await load(); return; }
    // Notify the player their game handicap was set by the organizer (if it's not the organizer themselves).
    if (p.user_id && p.user_id !== user.id) {
        await quiet(supabase.rpc("create_notification", {
          p_recipient: p.user_id,
          p_message: `${players.find((x) => x.user_id === user.id)?.display_name || "The organizer"} set your handicap for "${game.name}" to ${idxVal ?? "—"} (course handicap ${says ?? "—"}${wasCh != null && wasCh !== says ? `, was ${wasCh}` : ""}).`,
        }), "telling somebody else; the change itself is saved");
    }
    await load();
  };

  // 212.197 (owner, Dec 27): "Refresh handicaps from the club" — the players' profile indexes, read when Manage Game opens
  // (the status line and Review's reminder) and again on the tap; the organizer's ticks are saved here.
  const [clubIndexes, setClubIndexes] = useState<ClubIndexes | null>(null);
  const loadClubIndexes = async (): Promise<ClubIndexes | null> => {
    const ids = players.filter((p) => p.user_id && !p.is_guest).map((p) => p.user_id as string);
    if (!ids.length) { setClubIndexes({}); return {}; }
    // bounded: one game's players
    const { data, error } = await supabase.from("profiles").select("id, handicap_index").in("id", ids);
    if (error || !data) return null;   // quiet: the callers say it (the button's message); the reminder line just waits
    const next = Object.fromEntries((data as { id: string; handicap_index: number | string | null }[]).map((r) => [r.id, r.handicap_index == null ? null : Number(r.handicap_index)]));
    setClubIndexes(next); return next;
  };
  const refreshReady = roomTab === "setup" && !!game && game.created_by === user.id && game.status !== "ended";
  const playerIds = players.map((p) => p.user_id ?? "").sort().join(",");
  useEffect(() => { if (refreshReady && playerIds && !(typeof navigator !== "undefined" && navigator.onLine === false)) void loadClubIndexes(); }, [refreshReady, playerIds, setupTab]);
  const applyHandicapRefresh = async (changes: { id: string; to: number }[]): Promise<boolean> => {
    if (!game || !requireOnline("You're offline. Refreshing handicaps needs a connection.")) return false;
    // someone may have started scoring on another phone since this screen loaded: ask the server, not this copy
    // bounded: one game's players
    const { data: fresh, error: freshErr } = await supabase.from("game_players").select("id, scores").eq("game_id", game.id);
    const { data: g2, error: gErr } = await supabase.from("games").select("status, alt_shot_scoring_started_at").eq("id", game.id).single();
    if (freshErr || gErr || !fresh || !g2) { notifyError(failureMessage("Couldn't check the game", freshErr ?? gErr)); return false; }
    const stop = refreshBlocked({ ...game, ...(g2 as object) } as Game, fresh as unknown as Player[]);
    if (stop) { notifyError(stop); await load(); return true; }
    const failed: string[] = []; const done: Player[] = [];
    for (const c of changes) {
      const p = players.find((x) => x.id === c.id); if (!p) continue;
      const row = refreshedRow(p, c.to, game);
      const { data: hit, error } = await supabase.from("game_players").update(row).eq("id", p.id).select("id");
      if (error || !hit?.length) { failed.push(p.display_name); continue; }
      done.push(p);
      const nowCh = courseHandicapOf({ ...p, ...row } as Player, game.course_par, game.holes_meta?.length), wasCh = courseHandicapOf(p, game.course_par, game.holes_meta?.length);   // 212.213: for the holes of this game
      if (p.user_id && p.user_id !== user.id && !isDraftGame(game)) {   // a draft is the organizer's own until it's sent
          await quiet(supabase.rpc("create_notification", { p_recipient: p.user_id,
            p_message: `${players.find((x) => x.user_id === user.id)?.display_name || "The organizer"} set your handicap for "${game.name}" to ${c.to} (course handicap ${nowCh ?? "—"}${wasCh != null && wasCh !== nowCh ? `, was ${wasCh}` : ""}).` }), "telling somebody else; the change itself is saved");
      }
    }
    if (failed.length) notifyError(`Couldn't update ${failed.join(", ")} — please try again.${done.length ? ` ${done.length} ${done.length === 1 ? "other was" : "others were"} updated.` : ""}`);
    else notifyInfo(`${done.length} ${done.length === 1 ? "handicap" : "handicaps"} updated.${shapeOf(game).usesTeams || (game.pairings || []).length || (game.foursomes || []).length ? " Teams and matchups stay as they are — have a look if you balanced them by handicap." : ""}`);
    await load();
    return true;
  };

  const syncTeamPlayFoursomes = async (nextPlayers: Player[]) => {
    if (!game) return;
    const next = SO.teamPlayFoursomesAfter(game, nextPlayers);   // 212.39: moved verbatim to lib/structure-ops
    if (!next) return;
    const { error } = await hit(supabase.from("games").update({ foursomes: next }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the groups — please try again."); return; }
    setGame({ ...game, foursomes: next });
  };

  const setAltShotFirstDriver = async (foursomeId: string, side: "a" | "b", playerKey: string) => {
    if (!game || game.game_type !== "alt_shot" || !Array.isArray(game.foursomes)) return;
    if (!(await allowSetupChange({ type: "set_foursomes" }))) return;
    const next = SO.altShotFirstDriverFoursomes(game.foursomes, foursomeId, side, playerKey);   // 212.39: lib/structure-ops
    const { error } = await hit(supabase.from("games").update({ foursomes: next }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the starting player — please try again."); return; }
    setGame({ ...game, foursomes: next });
  };

  const setTrifectaPairing = async (foursomeId: string, cross: boolean) => {
    if (!game || game.game_type !== "trifecta" || !Array.isArray(game.foursomes)) return;
    if (!(await allowSetupChange({ type: "set_foursomes" }))) return;
    const next = SO.trifectaSwapFoursomes(game.foursomes, foursomeId, cross);   // 212.39: lib/structure-ops
    const { error } = await hit(supabase.from("games").update({ foursomes: next }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the Singles matchups — please try again."); return; }
    setGame({ ...game, foursomes: next });
  };


  // 209.4: both teams' chosen colours at once (a pick may swap them — components/team-colour-dot).
  const setTeamColours = async (colors: [string | null, string | null]) => {
    if (!game || !Array.isArray(game.teams) || game.teams.length < 2) return;
    const next = game.teams.map((t, i) => (i < 2 ? { ...t, color: colors[i] } : t));
    const { error } = await hit(supabase.from("games").update({ teams: next }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the team colours — please try again."); return; }
    setGame({ ...game, teams: next });
  };

  const renameTeams = async (names: [string, string]) => {
    if (!game || !Array.isArray(game.teams) || game.teams.length < 2) return;
    const next = game.teams.map((t, i) => i < 2 ? { ...t, name: names[i] } : t);
    const { error } = await hit(supabase.from("games").update({ teams: next }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save team names — please try again."); throw new Error(error.message); }
    setGame({ ...game, teams: next });
  };

  // Organizer: update a player's team assignment from the unified setup roster.
  // 206.2 (review follow-up 5): a manual team move saves the player's team AND the foursomes built
  // from it in ONE transaction (apply_game_structure, 0184) — the same path as the balance buttons.
  // Before, a failed team write was ignored and the foursomes were saved as if it had succeeded.
  const setPlayerTeam = async (p: Player, team: string | null) => {
    if (!game || !(await allowSetupChange({ type: "set_team", player: p, team }))) return;
    const nextPlayers = players.map((x) => x.id === p.id ? { ...x, team } : x);
    // 212.39: the payload is built by lib/structure-ops (moved verbatim)
    const { error } = await supabase.rpc("apply_game_structure", SO.teamMoveArgs(game.id, game, nextPlayers, [{ player: p.id, team }]));
    if (error) notifyError(`Couldn't move ${p.display_name} — nothing was changed. ${error.message}`);
    else setPlayers(nextPlayers);
    await load();
  };

  // Organizer: balanced teams by playing handicap (203.0). Same fence per player as a manual
  // change (allowSetupChange: scored players are locked and simply stay where they are), one
  // snapshot of the roster, one reload.
  const balanceTeamsByHandicap = async (): Promise<{ changed: number; summary: string; unrated: string[] } | null> => {
    if (!game) return null;
    // Locked = the decision engine would BLOCK a team change (a player who already has a score).
    const locked = new Set(players.filter((p) => setupDecision({ type: "set_team", player: p, team: null }).decision === "block").map((p) => p.id));
    const r = balanceTeams(game as never, players as never, locked);
    if (!r.teams.length) return null;
    // Every active player needs a course handicap first: a 0 placeholder would skew the sides and
    // force the organizer to redo the whole exercise once it was set (203.1).
    if (r.unrated.length) return { changed: 0, summary: "", unrated: r.unrated };
    if (!r.assignments.length) return { changed: 0, summary: balanceSummary(r), unrated: [] };
    if (!(await askConfirm(`Balance teams by playing handicap?\n\n${balanceSummary(r)}\n\n${r.assignments.length} player${r.assignments.length === 1 ? "" : "s"} will move${locked.size ? `; ${locked.size} with scores stay put` : ""}.`))) return null;
    // 206.1 (review finding 4): teams AND the foursomes built from them are saved in ONE transaction
    // (apply_game_structure, 0184) — never player by player with failures ignored.
    const nextPlayers = players.map((x) => { const a = r.assignments.find((y) => y.id === x.id); return a ? { ...x, team: a.team } : x; });
    // 212.39: the payload is built by lib/structure-ops (moved verbatim)
    const { error } = await supabase.rpc("apply_game_structure", SO.teamMoveArgs(game.id, game, nextPlayers, r.assignments.map((a) => ({ player: a.id, team: a.team }))));
    if (error) {
      notifyError(`Couldn't balance the teams — nothing was changed. ${error.message}`);
      await load();
      return null;
    }
    await load();
    return { changed: r.assignments.length, summary: balanceSummary(r), unrated: r.unrated };
  };

  // Staging, or an App Testing game (204.2, 212.203): random scores through hole N for every active player, via the same
  // RPC a scorecard uses — so the reset fence, version and device checks all apply. Asked again here, not only at the button.
  const autoScoreThrough = async (through: number): Promise<string> => {
    if (!game || !autoScoreAllowed(autoClub)) return "Not available here.";
    if (!(await allowSetupChange({ type: "set_handicap", player: players[0] }))) return "Blocked.";
    const holes = (game.holes_meta || []).map((h) => ({ par: h.par }));
    let n = 0;
    // 212.4: one-ball formats (scramble, alternate shot) score the TEAM / SIDE, not the players — random scores
    // go to the team-score store through the same fenced save as the scorecard (they used to land on the players'
    // own cards: visible in the score history, invisible in the results). A scramble with a drive requirement
    // also records whose drive, round-robin through the team.
    if (game.game_type === "scramble" || game.game_type === "alt_shot") {
      for (const f of game.foursomes || []) for (const side of ["a", "b"] as const) {
        const members = (f[side] || []) as string[];
        if (!members.length) continue;
        const existing = canonicalAltShotGross(altShotScores, f.id, side, holes.length, null);
        const next = autoScores(existing, holes, through, sideStrokes(game, players, f, side));
        for (let i = 0; i < Math.min(through, holes.length); i++) {
          if (existing[i] != null || next[i] == null) continue;
          // score save: one hole at a time, each awaited; only holes with no score yet
          const { error } = game.game_type === "scramble"
            ? await supabase.rpc("save_scramble_score_fenced", { p_game: game.id, p_version: game.scoring_version ?? 0, p_foursome_id: f.id, p_side: side, p_hole_index: i, p_strokes: next[i], p_drive_key: game.scramble_min_drives ? members[i % members.length] : null })
            : await supabase.rpc("save_alt_shot_score_fenced", { p_game: game.id, p_version: game.scoring_version ?? 0, p_foursome_id: f.id, p_side: side, p_hole_index: i, p_strokes: next[i] });
          if (error) throw new Error(error.message);
        }
        n++;
      }
      await load();
      return `Scored ${n} ${game.game_type === "scramble" ? "team" : "side"}${n === 1 ? "" : "s"} through hole ${through}.`;
    }
    for (const p of players) {
      if (p.no_show) continue;
      const next = autoScores(p.scores as (number | null)[] | null, holes, through, playerStrokes(game, p));
      // score save: one card at a time, each awaited
      const { error } = await supabase.rpc("save_game_score_bundle", { p_player: p.id, p_version: game.scoring_version ?? 0, p_patch: { scores: next, ...autoStats(p, next, holes, through) }, p_stats_only: false });
      if (error) throw new Error(error.message);
      n++;
    }
    await load();
    return `Scored ${n} player${n === 1 ? "" : "s"} through hole ${through}.`;
  };

  // Organizer: update a player's tee group from the unified setup roster.
  // 212.61: a unit (a matchup, a foursome) moves in ONE server call — set_tee_groups — never half of it
  const setUnitTeeGroup = async (members: Player[], group: number | null) => {
    if (!game) return;
    for (const p of members) { if (!(await allowSetupChange({ type: "set_tee_group", player: p, group }))) return; }
    const { error } = await supabase.rpc("set_tee_groups", { p_game: game.id, p_assignments: members.map((p) => ({ player: p.id, group })) });
    if (!saved(error, "move that group")) return;
    const ids = new Set(members.map((m) => m.id));
    const nextPlayers = players.map((x) => (ids.has(x.id) ? { ...x, tee_group: group } : x));
    setPlayers(nextPlayers);
    await syncTeamPlayFoursomes(nextPlayers);
    await load();
  };
  const setPlayerTeeGroup = async (p: Player, group: number | null) => {
    if (!(await allowSetupChange({ type: "set_tee_group", player: p, group }))) return;
    const { error } = await supabase.rpc("set_tee_group", { p_player: p.id, p_group: group });
    if (error) { notifyError("Couldn't update that player's group — please try again."); return; }
    const nextPlayers = players.map((x) => x.id === p.id ? { ...x, tee_group: group } : x);
    setPlayers(nextPlayers);
    await syncTeamPlayFoursomes(nextPlayers);
    await load();
  };

  // Team formats edit a visible slot rather than a player's standalone group row.
  // Save the player leaving and the player entering in one RPC so there is never
  // a transient duplicate in two group dropdowns.
  // 211.7: a scramble's settings, from Setup → Format — until scoring starts. A change that no longer fits the
  // teams (team size, how teams compete) clears them and their tee groups; the organizer remakes them in Teams.
  // 212.141: a Lowdown's settings, from Setup → Format — until scoring starts (the server refuses them after, 0244)
  const setLowdownSettings = async (patch: { lowdown_count?: number; lowdown_rotation?: boolean; lowdown_team_size?: number; allowance_pct?: number; lowdown_mode?: "stroke" | "match" }) => {
    if (!game || game.game_type !== "lowdown") return;
    if (players.some((p) => (p.scores || []).some((x) => x != null))) { notifyError("The Lowdown's settings can't change once scoring has started."); return; }
    const { error } = await hit(supabase.from("games").update(patch, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the Lowdown settings — please try again."); return; }
    await load();
  };
  const setScrambleSettings = async (patch: ScramblePatch, clearTeams: boolean) => {
    if (!game || game.game_type !== "scramble") return;
    if (players.some((p) => (p.scores || []).some((x) => x != null)) || game.alt_shot_scoring_started_at) { notifyError("Scramble settings can't change once scoring has started."); return; }
    const { error } = await hit(supabase.from("games").update({ ...patch, ...(clearTeams ? { foursomes: [] } : {}) }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the scramble settings — please try again."); return; }
    if (clearTeams) { const { error: clrErr } = await supabase.rpc("set_tee_groups", { p_game: game.id, p_assignments: players.map((p) => ({ player: p.id, group: null })) }); saved(clrErr, "clear the scramble groups"); }
    await load();
  };

  // 211.1: scramble teams — saved as the game's groups, each group's players in one tee group (so scoring
  // permissions and markers work as for alternate shot). Not once scoring has started.
  const setScrambleTeams = async (groups: ScrambleGroup[]) => {
    if (!game || (game.game_type !== "scramble" && game.game_type !== "lowdown")) return;   // 212.141: + the Lowdown's teams
    if (players.some((p) => (p.scores || []).some((x) => x != null)) || game.alt_shot_scoring_started_at) { notifyError("Teams can't change once scoring has started."); return; }
    if (game.game_type === "scramble") {
      // 212.210: the teams and everyone's tee group in ONE save
      const { error } = await supabase.rpc("apply_game_structure", { p_game: game.id, p_teams: [], p_groups: SO.groupsWithRiders(players, SO.scrambleTeeAssignments(game, players, groups)), p_foursomes: groups });
      if (error) notifyError("Couldn't save the teams — nothing was changed. Please try again.");
      await load();
      return;
    }
    const { error } = await hit(supabase.from("games").update({ foursomes: groups }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError("Couldn't save the teams — please try again."); return; }
    // 212.34: teams that play together share a tee group (one card, one scorer) — lib/scramble-teams scrambleTeeGroups
    // 212.188: a Lowdown's groups are set apart from its teams (Groups tab) — a team edit only groups players who have
    // no group yet (the first save, or someone new); groups already set by hand stay
    const derived = SO.scrambleTeeAssignments(game, players, groups);   // 212.39: lib/structure-ops (moved verbatim)
    const assignments = game.game_type === "lowdown" && players.some((p) => p.tee_group != null)
      ? derived.filter((a) => players.find((p) => p.id === a.player)?.tee_group == null) : derived;
    const { error: tErr } = assignments.length ? await supabase.rpc("set_tee_groups", { p_game: game.id, p_assignments: assignments }) : { error: null };
    if (tErr) notifyError("Teams saved, but the tee groups didn't update — please try again.");
    await load();
  };

  const setTeamGroupSlot = async (current: Player | null, next: Player | null, group: number) => {
    if (!game || current?.id === next?.id) return;
    const changes = [
      ...(current ? [{ player: current, group: null as number | null }] : []),
      ...(next ? [{ player: next, group }] : []),
    ];
    for (const change of changes) {
      if (!(await allowSetupChange({ type: "set_tee_group", player: change.player, group: change.group }))) return;
    }
    const payload = changes.map((change) => ({ player: change.player.id, group: change.group }));
    const { error } = await supabase.rpc("set_tee_groups", { p_game: game.id, p_assignments: payload });
    if (error) { notifyError("Couldn't update that group slot — please try again."); return; }
    const nextPlayers = applyTeamGroupSlotMove(players, current?.id || null, next?.id || null, group);
    setPlayers(nextPlayers);
    await syncTeamPlayFoursomes(nextPlayers);
    await load();
  };

  // Organizer: shuffle the field into balanced foursomes, keeping each guest with
  // the member who sponsored them. Overflow guests (a sponsor with >3 guests) are
  // left unassigned for manual placement. Pre-round only — see canRandomize below.
  const [randomizing, setRandomizing] = useState(false);
  const [groupOverflow, setGroupOverflow] = useState<string[]>([]); // player ids left unassigned by the shuffle
  const randomizeDecision = game ? setupDecision({ type: "randomize_groups" }) : { decision: "block", reason: "Game is not loaded." } as SetupDecision;
  const canRandomize = randomizeDecision.decision !== "block";
  const randomizeReason = randomizeDecision.decision === "block" ? randomizeDecision.reason : "";
  // 212.5: a Ryder Cup scramble — both group buttons build teams of EXACTLY the session's size from each Cup side
  // (snake-drafted by course handicap, lib/scramble-teams cupScrambleMatches), team i of each side in Group i, and
  // save groups + matches in one transaction, as the other Cup team formats do.
  /** 212.211: a button that makes new matchups asks before it replaces the ones already set (in a Cup, the captains'). One tap did it. */
  const okToRemakeMatchups = async (): Promise<boolean> => {
    if (!((game?.foursomes ?? []) as { a?: string[]; b?: string[] }[]).some((x) => x.a?.length && x.b?.length)) return true;
    return askConfirm({ title: "Replace the matchups?", message: `${competitionLink?.session_id ? "The captains’ matchups" : "The matchups set now"} are replaced with new ones.`, confirmLabel: "Replace", cancelLabel: "Keep them", danger: true });
  };
  const buildCupScrambleGroups = async () => {
    if (!game || (game.game_type !== "scramble" && game.game_type !== "lowdown") || !Array.isArray(game.teams) || game.teams.length !== 2) return;
    if (!canRandomize || !(await allowSetupChange({ type: "randomize_groups" })) || !(await okToRemakeMatchups())) return;
    // 212.141: a Ryder Cup Lowdown builds its matches the same way, at the session's team size
    const size = (Number(game.game_type === "lowdown" ? game.lowdown_team_size : game.scramble_team_size) || 2) as 2 | 3 | 4;
    const live = players.filter((p) => !p.no_show && !p.plays_along);   // 212.186: plays along = on no team
    const side = (k: string) => live.filter((p) => p.team === k).map((p) => ({ key: p.id, ch: Number(chBasis(p, game.course_par, game.holes_meta?.length) ?? 0) }));
    const matches = cupScrambleMatches(side(game.teams[0].key), side(game.teams[1].key), size);
    const groupOf = new Map<string, number>();
    const lowdown = game.game_type === "lowdown";
    // 212.142: 2 v 2 shares a foursome, 3 v 3 / 4 v 4 each team its own group — a Lowdown, and (212.210) a scramble
    const tee = lowdown ? cupLowdownTeeGroups(matches) : matchTeeGroups(matches, size);
    matches.forEach((m) => { m.a.forEach((id) => groupOf.set(id, tee.get(`${m.id}:a`)!)); m.b.forEach((id) => groupOf.set(id, tee.get(`${m.id}:b`)!)); });
    const overflow = live.filter((p) => !groupOf.has(p.id)).map((p) => p.id);
    const payload = SO.groupsWithRiders(players, live.map((p) => ({ player: p.id, group: groupOf.get(p.id) ?? null })));   // 212.210: whoever plays along goes with their group
    const at = new Map(payload.map((x) => [x.player, x.group]));
    setPlayers(players.map((p) => ({ ...p, tee_group: at.get(p.id) ?? null })));
    setGroupOverflow(overflow);
    setRandomizing(true);
    try {
      // the matches are saved as built, keyed like every foursome (212.210: a scramble's too — never worked out from its groups)
      const keyById = new Map(players.map((p) => [p.id, pkey(p)]));
      const next = matches.map((m) => ({ ...m, a: m.a.map((id) => keyById.get(id) ?? id), b: m.b.map((id) => keyById.get(id) ?? id) }));
      const { error } = await supabase.rpc("apply_game_structure", { p_game: game.id, p_teams: [], p_groups: payload, p_foursomes: next });
      if (error) throw error;
      await load();
    } catch {
      notifyError("Couldn't build the matches — please try again.");
      await load();
    } finally {
      setRandomizing(false);
    }
  };

  const randomizeGroups = async () => {
    if ((game?.game_type === "scramble" || (game?.game_type === "lowdown" && !(game.foursomes ?? []).length)) && Array.isArray(game.teams) && game.teams.length === 2) return buildCupScrambleGroups();   // 212.188: a Lowdown with matches shuffles its free groups below; without, the dice still builds the matches
    if (!game || !canRandomize || !(await allowSetupChange({ type: "randomize_groups" }))) return;
    const teamFormat = (game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "trifecta") && Array.isArray(game.teams) && game.teams.length === 2;
    if (teamFormat && !(await okToRemakeMatchups())) return;
    let assignments: { playerId: string; group: number }[];
    let overflowGuestIds: string[];
    if (teamFormat) {
      const result = balancedTeamGroups(
        players.filter((p) => !p.no_show && !p.plays_along).map((p) => ({
          id: p.id,
          team: p.team,
          playingHandicap: applyAllowance(chBasis(p, game.course_par, game.holes_meta?.length), game.allowance_pct ?? 100),
        })),
        [game.teams![0].key, game.teams![1].key],
        { oneShortGroup: allowsOneShortGroup(game.game_type) },   // 212.45: an odd field's one 2 v 1 group
      );
      assignments = result.assignments;
      overflowGuestIds = result.unassignedIds;
    } else {
      const field: GPlayer[] = players
        .filter((p) => !p.no_show && !p.plays_along)   // 212.196: riders are placed after the contestants, below
        .map((p) => ({ id: p.id, userId: p.user_id ?? null, isGuest: !!p.is_guest, guestOf: p.guest_of ?? null }));
      const result = randomTeeGroups(field, 4);
      assignments = result.assignments;
      overflowGuestIds = result.overflowGuestIds;
    }
    // 212.189: riders (plays along) get the smallest group with room, or their own
    const ridersHere = placeRiders(players.map((p) => ({ ...p, tee_group: p.plays_along ? (teamFormat ? (p.tee_group ?? null) : null) : (assignments.find((a) => a.playerId === p.id)?.group ?? null) })) as never);
    assignments = [...assignments, ...ridersHere.map((r) => ({ playerId: r.id, group: r.group }))];
    const byId = new Map(assignments.map((a) => [a.playerId, a.group]));
    setPlayers((prev) => prev.map((p) => (p.no_show || (teamFormat && p.plays_along && !byId.has(p.id)) ? p : ({ ...p, tee_group: overflowGuestIds.includes(p.id) ? null : (byId.get(p.id) ?? null) })))); // optimistic
    setGroupOverflow(overflowGuestIds);
    setRandomizing(true);
    try {
      const payload = [
        ...assignments.map((a) => ({ player: a.playerId, group: a.group })),
        ...overflowGuestIds.map((id) => ({ player: id, group: null })),
      ];
      const { error } = await supabase.rpc("set_tee_groups", { p_game: game.id, p_assignments: payload });
      if (error) throw error;
      const nextPlayers = players.map((p) => p.no_show || (teamFormat && p.plays_along) ? p : ({ ...p, tee_group: overflowGuestIds.includes(p.id) ? null : (byId.get(p.id) ?? null) }));
      await syncTeamPlayFoursomes(nextPlayers);
    } catch {
      notifyError("Couldn't save the shuffled groups — please try again."); // reload below reconciles from the DB
    } finally {
      setRandomizing(false);
      await load();
    }
  };

  // Balanced MATCHUPS (204.1): like plays like. Team formats only. Same write path as the dice
  // button (set_tee_groups → syncTeamPlayFoursomes), then for a Trifecta the swap flag is set per
  // foursome so the two singles fall strong v strong and weak v weak. Captains edit afterwards as
  // with any built structure.
  // 212.46 (owner, Oct 26): Groups → Start over. Only before scores (setup rule "clear_groups" — after that the organizer
  // resets the scores first); every group cleared, and a team format's 2 v 2 foursomes with them, in ONE transaction.
  const clearGroups = async () => {
    if (!game) return;
    const d = setupDecision({ type: "clear_groups" });
    if (d.decision === "block") { notifyError((d as { reason?: string }).reason ?? "The groups can't be cleared now."); return; }
    const grouped = players.filter((p) => p.tee_group != null);
    if (!grouped.length) return;
    if (!(await askConfirm(`Clear all ${grouped.length} players' groups and start over?`))) return;
    const nextPlayers = players.map((p) => ({ ...p, tee_group: null }));
    const foursomes = game.game_type === "scramble" && Array.isArray(game.teams) && game.teams.length === 2 ? [] : SO.teamPlayFoursomesAfter(game, nextPlayers);   // 212.210: a scramble's matches start over with them
    const { error } = await supabase.rpc("apply_game_structure", { p_game: game.id, p_teams: [], p_groups: grouped.map((p) => ({ player: p.id, group: null })), p_foursomes: foursomes });
    if (error) { notifyError("Couldn't clear the groups — nothing was changed. Please try again."); return; }
    setGroupOverflow([]);
    await load();
  };

  const balanceMatchups = async () => {
    if ((game?.game_type === "scramble" || (game?.game_type === "lowdown" && !(game.foursomes ?? []).length)) && Array.isArray(game.teams) && game.teams.length === 2) return buildCupScrambleGroups();   // 212.188: a Lowdown with matches shuffles its free groups below; without, the dice still builds the matches
    if (!game || !canRandomize || !(await allowSetupChange({ type: "randomize_groups" }))) return;
    const teamFormat = (game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "trifecta") && Array.isArray(game.teams) && game.teams.length === 2;
    if (!teamFormat || !(await okToRemakeMatchups())) return;
    const missing = players.filter((p) => !p.no_show && !p.plays_along && !hasCourseHandicap(p, game.course_par)).map((p) => p.display_name);
    if (missing.length) { notifyError(`Set a course handicap for ${missing.join(", ")} first, then build matchups.`); return; }
    const ph = (p: Player) => applyAllowance(chBasis(p, game.course_par, game.holes_meta?.length), game.allowance_pct ?? 100);
    const result = balancedTeamMatchups(
      players.filter((p) => !p.no_show && !p.plays_along).map((p) => ({ id: p.id, team: p.team, playingHandicap: ph(p) })),
      [game.teams![0].key, game.teams![1].key],
      { oneShortGroup: allowsOneShortGroup(game.game_type) },   // 212.45: an odd field's one 2 v 1 group
    );
    const ridersM = placeRiders(players.map((p) => ({ ...p, tee_group: p.plays_along ? (p.tee_group ?? null) : (result.assignments.find((a) => a.playerId === p.id)?.group ?? null) })) as never);   // 212.189
    const allAssign = [...result.assignments, ...ridersM.map((r) => ({ playerId: r.id, group: r.group }))];
    const byId = new Map(allAssign.map((a) => [a.playerId, a.group]));
    const overflow = result.unassignedIds;
    setPlayers((prev) => prev.map((p) => (p.no_show || (p.plays_along && !byId.has(p.id)) ? p : ({ ...p, tee_group: overflow.includes(p.id) ? null : (byId.get(p.id) ?? null) }))));
    setGroupOverflow(overflow);
    setRandomizing(true);
    try {
      const payload = [...allAssign.map((a) => ({ player: a.playerId, group: a.group })), ...overflow.map((id) => ({ player: id, group: null }))];
      const nextPlayers = players.map((p) => p.no_show || (p.plays_along && !byId.has(p.id)) ? p : ({ ...p, tee_group: overflow.includes(p.id) ? null : (byId.get(p.id) ?? null) }));
      // Trifecta: order each foursome's singles strong v strong — the shared rule (lib/structure-ops, 212.45)
      const next = SO.balancedMatchupFoursomes(game, nextPlayers, ph);
      // 206.1 (finding 4): groups and foursomes in ONE transaction (apply_game_structure, 0184).
      const { error: fErr } = await supabase.rpc("apply_game_structure", { p_game: game.id, p_teams: [], p_groups: payload, p_foursomes: next });
      if (fErr) throw fErr;
      setGame({ ...game, foursomes: next });
    } catch {
      notifyError("Couldn't save the balanced matchups — nothing was changed. Please try again.");
    } finally {
      setRandomizing(false);
      await load();
    }
  };

  // --- Add players / guests after the game has started (forgot someone, a walk-up, etc.) ---
  // Group members in this game's group who aren't in the field yet.
  const [teeOut, setTeeOut] = useState<Set<string>>(new Set());
  const [eligibleMembers, setEligibleMembers] = useState<{ id: string; display_name: string; handicap_index: number | null }[]>([]);
  // 212.207 (cold review): only while Manage Game is open, and only when WHO is in the game changes — never on a score
  const adding = roomTab === "setup";
  useEffect(() => {
    const gid = game?.group_id;
    if (!gid) { setEligibleMembers([]); return; }
    if (!adding || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
    let cancelled = false;
    (async () => {
      const FAIL = "Couldn't load the members you can add";
      // bounded: one club's active members
      const mem = await readOr(supabase.from("group_members").select("user_id").eq("group_id", gid).eq("status", "active"), FAIL, null);
      if (!mem) return;
      const ids = (mem || []).map((r: any) => r.user_id).filter(Boolean);
      if (!ids.length) { if (!cancelled) setEligibleMembers([]); return; }
      // bounded: one club's members
      const profs = await readOr(supabase.from("profiles").select("id, display_name, handicap_index").in("id", ids), FAIL, null);
      if (!profs) return;
      // 212.207: whoever said Out on the game's tee time isn't offered here (Replace still lists them, last and marked)
      const NOOUT = "Couldn't check who is Out on the tee time";
      const tt = game?.id ? await readOr(supabase.from("tee_times").select("id").eq("game_id", game.id).limit(1), NOOUT, null) : null;
      // bounded: one tee time's answers
      const outs = tt?.[0] ? await readOr(supabase.from("tee_time_rsvps").select("user_id").eq("tee_time_id", tt[0].id).eq("choice", "out"), NOOUT, []) : [];
      if (!cancelled) setTeeOut(new Set((outs as { user_id: string }[]).map((r) => r.user_id)));
      const inGame = new Set(players.map((p) => p.user_id).filter(Boolean) as string[]);
      if (!cancelled) setEligibleMembers((profs || [])
        .filter((p: any) => !inGame.has(p.id))
        .map((p: any) => ({ id: p.id, display_name: p.display_name || "Player", handicap_index: p.handicap_index ?? null })));
    })();
    return () => { cancelled = true; };
  }, [game?.id, game?.group_id, playerIds, adding]);

  // New players inherit the tee already in use (mirrors how a code-join borrows the tee).
  const refTee = () => GU.refTee(players);
  const blankCard = () => GU.blankCard(game);
  const addGuestToGame = async (name: string, idx: number, sponsor: string) => {
    if (!game || !name.trim() || Number.isNaN(idx) || !(await allowSetupChange({ type: "add_player", guest: true }))) return;
    const t = refTee();
    const ch = (t.slope != null && t.rating != null && game.course_par != null)
      ? courseHandicap(idx, t.slope, t.rating, game.course_par) : null;
    const { error } = await supabase.from("game_players").insert({
      game_id: game.id, user_id: null, is_guest: true, guest_of: sponsor || null, bets: effectiveGroupId(game.group_id) === TGC_GROUP_ID ? false : true, display_name: name.trim(),
      handicap_index: idx, rating: t.rating, slope: t.slope, tee_name: t.tee_name,
      course_handicap: ch, ...blankCard(),
    });
    if (error) { notifyError("Couldn't add that guest — please try again."); return; }
    // Note: game guests are intentionally NOT written to the persistent group_guests
    // list — they're temporary to this game. (The Money tab keeps its own guests.)
    await load();
  };
  const addMemberToGame = async (m: { id: string; display_name: string; handicap_index: number | null }) => {
    if (!game || !(await allowSetupChange({ type: "add_player" }))) return;
    const t = refTee();
    const ch = (m.handicap_index != null && t.slope != null && t.rating != null && game.course_par != null)
      ? courseHandicap(m.handicap_index, t.slope, t.rating, game.course_par) : null;
    const { error } = await supabase.from("game_players").insert({
      game_id: game.id, user_id: m.id, is_guest: false, bets: true, display_name: m.display_name,
      handicap_index: m.handicap_index, rating: t.rating, slope: t.slope, tee_name: t.tee_name,
      course_handicap: ch, ...blankCard(),
    });
    if (error) { notifyError("Couldn't add that player — please try again."); return; }
    await load();
  };

  // Organizer: update a player's tee from the unified setup roster. This recalculates
  // course handicap from that player's handicap index using the selected tee rating/slope.
  /**
   * Manual course handicap (0153). The number entered IS the course handicap for THIS game and its
   * hole count — used as given, not halved for a nine — and it feeds every basis including the side
   * games and posting, because GHIN is the source of truth. Passing null returns the player to the
   * derived figure.
   */
  const setManualHandicap = async (p: Player, value: number | null) => {
    if (!game) return;
    const holes = game.holes_meta?.length === 9 ? 9 : 18;
    if (!(await allowSetupChange({ type: "set_manual_handicap", playerName: p.display_name, value, holes }))) return;
    // 212.75 (owner, Oct 30, game 947286): clearing an override puts the DERIVED figure back in the row (lib/manual-handicap)
    const patch = manualHandicapPatch(p, game.course_par, value, user?.id ?? null);
    const { error: manErr } = await hit(supabase.from("game_players").update(patch, { count: "exact" }).eq("id", p.id));
    saved(manErr, `save ${p.display_name}'s course handicap`, `${p.display_name}'s course handicap ${value == null ? "cleared" : "saved"}.`);
    await load();
  };

  const setPlayerTee = async (p: Player, teeName: string) => {
    if (!game || !(await allowSetupChange({ type: "set_tee", player: p, teeName }))) return;
    const tee = gameTeeOptions(courseTees, players, game.course_par).find((t) => t.name === teeName);
    if (!tee) {
      notifyError("This tee is no longer available. Select another tee, or reload the app to refresh course data.");
      return;
    }
    const ch =
      p.handicap_index != null &&
      tee.rating != null &&
      tee.slope != null &&
      game.course_par != null
        ? courseHandicap(p.handicap_index, tee.slope, tee.rating, game.course_par)
        : null;
    const { error: teeErr } = await hit(supabase
      .from("game_players")
      .update({
        rating: tee.rating,
        slope: tee.slope,
        tee_name: tee.name,
        course_handicap: ch,
      }, { count: "exact" })
      .eq("id", p.id));
    saved(teeErr, `change ${p.display_name}'s tee`, `${p.display_name} now plays the ${tee.name} tees.`);
    await load();
  };

  // Organizer: mark/unmark a player as a no-show for formats that support it.
  // ──────────────────────────────────────────────────────────────────────────
  // DORMANT / DEFERRED FEATURE — "segmented match re-pair" (NOT built; revisit later)
  //
  // Scenario: a player leaves mid-match, stranding their opponent. Today we mark
  // the leaver "out" (below) — the holes they played still count, and in match
  // play the match simply stands on those holes. We deliberately do NOT yet
  // re-pair the stranded opponent against someone still on the course.
  //
  // The fuller design we discussed (left dormant on purpose — judged too complex
  // for the value, as it's a rare edge case):
  //   • No hard deletion — holes already played are real and stay on the card.
  //   • The leaver's match closes at the walk-off hole (e.g. B v A settles over
  //     holes 1–N where N is where A left).
  //   • The stranded opponent (B) may be re-paired with someone still playing (C);
  //     that new B v C match starts ALL SQUARE from the next hole (a reset at the
  //     switch) and is scored only over the remaining holes.
  //   • C can be in two matches at once (uses the existing multi-match support).
  //   • Fallback: if no one to re-pair with, B plays out solo — match voided,
  //     card kept. No blank-card substitution for the player who left.
  //   • Storage: a "switched at hole N" marker in the pairings JSON — no new
  //     column expected. Extends this no-show / left-mid-round flow.
  //
  // REMINDER (team): revisit this if mid-round departures in competitive matches
  // become common enough to warrant the complexity. Until then it stays dormant.
  // ──────────────────────────────────────────────────────────────────────────
  const toggleNoShow = async (p: Player) => {
    if (!game) return;
    const next = !p.no_show;
    if (!(await allowSetupChange({ type: "toggle_no_show", player: p, next }))) return;
    const { error: nsErr } = await hit(supabase.from("game_players").update({ no_show: next }, { count: "exact" }).eq("id", p.id));
    saved(nsErr, next ? `mark ${p.display_name} out` : `return ${p.display_name} to play`);
    await load();
  };

  // 212.186 (owner, Dec 27): a player plays along — keeps their card, counts for nothing. Turning it ON after the game
  // exists drops their match: the stranded opponent is offered the same, or — when each side has a stranded player —
  // the two are paired with each other; in a Cup session the planned-match count follows, logged (0261).
  const togglePlaysAlong = async (p: Player) => {
    if (!game) return;
    const next = !p.plays_along;
    if (!(await allowSetupChange({ type: "toggle_plays_along", player: p, next }))) return;
    const k = pkey(p);
    const alongNow = new Set(players.filter((x) => x.plays_along || x.no_show).map(pkey)); alongNow.add(k);
    const updates: Partial<Game> = {};
    const newlyAlong: Player[] = [];
    if (next && game.game_type === "match") {
      const pairs = (game.pairings || []).filter((pr) => pr.a && pr.b);
      const mine = pairs.filter((pr) => pr.a === k || pr.b === k);
      let rest = pairs.filter((pr) => pr.a !== k && pr.b !== k);
      const oppKeys = mine.map((pr) => (pr.a === k ? pr.b : pr.a));
      const byKey = new Map(players.map((x) => [pkey(x), x]));
      // stranded: anyone in no remaining match who is still in the contest
      const inMatch = new Set(rest.flatMap((pr) => [pr.a, pr.b]));
      const teamed = Array.isArray(game.teams) && game.teams.length === 2;
      const stranded = players.filter((x) => !alongNow.has(pkey(x)) && !inMatch.has(pkey(x)) && (!teamed || !!x.team));
      for (const ok of oppKeys) {
        const opp = byKey.get(ok); if (!opp || alongNow.has(ok)) continue;
        const other = stranded.find((x) => pkey(x) !== ok && (!teamed || x.team !== opp.team));
        if (other && (await askConfirm(`${opp.display_name} has no match now. Pair ${opp.display_name} with ${other.display_name} instead?\n\n(No: ${opp.display_name} plays along too.)`))) {
          const oppFirst = !teamed || opp.team === (game.teams as { key: string }[])[0].key;   // a team matchup lists the first team's player as "a"
          rest = [...rest, oppFirst ? { a: pkey(opp), b: pkey(other) } : { a: pkey(other), b: pkey(opp) }];
        } else {
          newlyAlong.push(opp); alongNow.add(ok);
        }
      }
      updates.pairings = rest;
    }
    if (next && Array.isArray(game.foursomes)) {   // out of their unit (a four-ball side, an alternate-shot pair, a scramble team)
      updates.foursomes = game.foursomes.map((f) => ({ ...f, a: (f.a || []).filter((uid) => uid !== k), b: (f.b || []).filter((uid) => uid !== k), a_first: f.a_first === k ? null : f.a_first, b_first: f.b_first === k ? null : f.b_first }));
    }
    const ids = [p.id, ...newlyAlong.map((x) => x.id)];
    const { error: paErr } = await hit(supabase.from("game_players").update({ plays_along: next }, { count: "exact" }).in("id", ids));
    if (!saved(paErr, next ? `mark ${p.display_name} as playing along` : `count ${p.display_name} again`)) return;
    if (Object.keys(updates).length) {   // the flag first: a refused structure edit leaves them playing along, which every engine already honours
      const { error: stErr } = await hit(supabase.from("games").update(updates, { count: "exact" }).eq("id", game.id));
      if (!saved(stErr, "drop the match")) { await load(); return; }
    }
    // a Cup session: the planned matches follow what's left, logged with who and why
    if (next && competitionLink?.session_id && competitionLink.planned_match_count) {
      const left = game.game_type === "match" ? ((updates.pairings ?? game.pairings ?? []) as { a: string; b: string }[]).filter((x) => x.a && x.b).length
        : game.game_type === "colosseum" ? colosseumMatchCountFor(game, players.map((x) => (ids.includes(x.id) ? { ...x, plays_along: true } : x)) as never)
        : ((updates.foursomes ?? game.foursomes ?? []) as { a: string[]; b: string[] }[]).filter((f) => f.a.length > 0 && f.b.length > 0).length * (game.game_type === "trifecta" ? 3 : 1);
      if (left > 0 && left < competitionLink.planned_match_count) {
        const names = [p, ...newlyAlong].map((x) => x.display_name).join(", ");
        const { error: adjErr } = await supabase.rpc("set_session_actual_matches", { p_session: competitionLink.session_id, p_count: left, p_reason: `${names} ${newlyAlong.length ? "play" : "plays"} along` });
        if (saved(adjErr, `set the Cup session to ${left} ${left === 1 ? "match" : "matches"}`)) setCompetitionLink((c) => (c ? { ...c, planned_match_count: left } : c));
      }
    }
    await load();
  };

  // 212.199 (owner, Dec 27): someone drops out before the round — who can step in (the same Cup team, or the club), and the swap
  const replaceCandidates = async (p: Player): Promise<ReplaceCandidate[] | null> => {
    if (!game) return null;
    const inGame = new Set(players.map((x) => x.user_id).filter(Boolean) as string[]);
    let pool: { id: string; display_name: string; handicap_index: number | null }[];
    if (competitionLink) {
      // bounded: one Cup's roster
      const { data, error } = await supabase.from("competition_players").select("user_id, display_name").eq("competition_id", competitionLink.competition_id).eq("team_key", p.team ?? "");
      if (error || !data) return null;   // quiet: the sheet says it couldn't load the players
      const ids = data.map((x: any) => x.user_id as string).filter((id: string) => !inGame.has(id)); if (!ids.length) return [];
      // bounded: one Cup team
      const { data: profs, error: e2 } = await supabase.from("profiles").select("id, display_name, handicap_index").in("id", ids);
      if (e2 || !profs) return null;   // quiet: as above
      pool = profs.map((x: any) => ({ id: x.id, display_name: x.display_name || "Player", handicap_index: x.handicap_index == null ? null : Number(x.handicap_index) }));
    } else pool = eligibleMembers.filter((m) => !inGame.has(m.id)).map((m) => ({ ...m, handicap_index: m.handicap_index == null ? null : Number(m.handicap_index) }));
    const answers = new Map<string, string>();
    const NOANS = "Couldn't read who signed up, so this list isn't in sign-up order";
    const tt = await readOr(supabase.from("tee_times").select("id").eq("game_id", game.id).limit(1), NOANS, null);
    // bounded: one tee time's answers
    if (tt?.[0]) (await readOr(supabase.from("tee_time_rsvps").select("user_id, choice").eq("tee_time_id", tt[0].id), NOANS, [])).forEach((r: any) => answers.set(r.user_id, r.choice));
    const rank = { in: 0, maybe: 1, none: 2, out: 3 } as Record<string, number>;
    return pool.map((m) => ({ ...m, choice: (answers.get(m.id) ?? null) as ReplaceCandidate["choice"] })).sort((a, b) => rank[a.choice ?? "none"] - rank[b.choice ?? "none"] || byName(a, b));
  };
  const replacePlayer = async (p: Player, m: ReplaceCandidate): Promise<boolean> => {
    if (!game || !requireOnline("You're offline. Replacing a player needs a connection.") || !(await allowSetupChange({ type: "replace_player", player: p }))) return false;
    const { error } = await supabase.rpc("replace_game_player", { p_game: game.id, p_player: p.id, p_member: m.id });
    if (error) { notifyError(failureMessage(`Couldn't replace ${p.display_name}`, error)); await load(); return false; }
    await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "player_replaced", group_id: game.group_id, summary: `Replaced ${p.display_name} with ${m.display_name} in "${game.name}"` });
    notifyInfo(`${m.display_name} is in for ${p.display_name}.${m.handicap_index == null ? " Set their handicap below." : ""}`);
    await load();
    return true;
  };

  const removePlayer = async (p: Player) => {
    if (!game || p.user_id === game.created_by || !(await allowSetupChange({ type: "remove_player", player: p }))) return;
    const removedKey = pkey(p);
    const updates: Partial<Game> = {};
    const nextPairings = (game.pairings || []).filter((pr) => pr.a !== removedKey && pr.b !== removedKey);
    if (nextPairings.length !== (game.pairings || []).length) updates.pairings = nextPairings;
    if (Array.isArray(game.foursomes)) {
      updates.foursomes = game.foursomes.map((f) => ({
        ...f,
        a: (f.a || []).filter((uid) => uid !== removedKey),
        b: (f.b || []).filter((uid) => uid !== removedKey),
      }));
    }
    if (Object.keys(updates).length) {
      const { error: rmStructErr } = await hit(supabase.from("games").update(updates, { count: "exact" }).eq("id", game.id));
      if (!saved(rmStructErr, `remove ${p.display_name}`)) { await load(); return; }
    }
    // Notify BEFORE removing the row, so the organizer<->player relationship the
    // create_notification check relies on still exists at insert time.
    if (p.user_id && p.user_id !== user.id) {
        await quiet(supabase.rpc("create_notification", {
          p_recipient: p.user_id,
          p_message: `${players.find((x) => x.user_id === user.id)?.display_name || "The organizer"} removed you from the game "${game.name}"${game.course ? ` (${game.course})` : ""}.`,
        }), "telling somebody else; the change itself is saved");
    }
    const { error: rmErr } = await hit(supabase.from("game_players").delete({ count: "exact" }).eq("id", p.id));
    if (!saved(rmErr, `remove ${p.display_name}`)) { await load(); return; }
    await load();
  };

  // Organizer: rename the game.
  const renameGame = async (newName: string) => {
    if (!game || !newName.trim() || !(await allowSetupChange({ type: "rename_game" }))) return;
    const { error: nameErr } = await hit(supabase
      .from("games")
      .update({ name: newName.trim() }, { count: "exact" })
      .eq("id", game.id));
    saved(nameErr, "rename the game");
    await load();
  };

  // Organizer corrects a whole game's date; all players' rounds move together (server RPC).
  const changeGameCourse = async (course: Course) => {
    if (!game || !course?.name || !Array.isArray(course.holes) || !course.holes.length) return;
    if (!(await allowSetupChange({ type: "change_course" }))) return;
    const par = course.holes.reduce((sum, h) => sum + Number(h.par || 0), 0);
    const holesMeta = course.holes.map((h) => ({ n: h.n, par: h.par, si: h.si ?? null }));
    const ok = (await askConfirm(`Change this game's course to "${courseLabel(course)}"?\n\nPlayer tee selections will be cleared because tees, ratings and slopes belong to the previous course. No scores have been entered, so no played golf will be changed.`));
    if (!ok) return;
    const { error } = await supabase.rpc("change_game_course_before_scoring", {
      p_game: game.id, p_course: course.name, p_course_par: par, p_holes_meta: holesMeta,
    });
    if (error) { notifyError(failureMessage("Couldn't change the course", error)); return; }
    clearAllGameScores(game.id); clearMemBackups();
    setCourseTees(Array.isArray(course.tees) ? course.tees : []);
    // 208.5: an automatic "Format / Course / Date" name follows the new course (a typed name is kept).
    { const nextName = GC.refreshedAutoName(game as any, { course: course.name }); if (nextName) await write(hit(supabase.from("games").update({ name: nextName }, { count: "exact" }).eq("id", game.id)), "The course changed, but the game's name still has the old one"); }
    await load();
    setSetupTab("players");
  };

  const setGameDate = async (newDate: string) => {
    if (!game || !newDate || !(await allowSetupChange({ type: "set_game_date" }))) return;
    const today = todayLocalStr();
    if (newDate < today) {
      const days = Math.round((+new Date(today + "T00:00:00") - +new Date(newDate + "T00:00:00")) / 86400000);
      if (!(await askConfirm(`This game is dated ${newDate} — ${days} day${days === 1 ? "" : "s"} in the past. Move all players' rounds to that date?`))) return;
    }
    const { error } = await supabase.rpc("set_game_played_date", { p_game: game.id, p_date: newDate });
    if (error) { notifyError(failureMessage("Couldn't change the date", error)); return; }
    // 208.5: an automatic "Format / Course / Date" name follows the new date (a typed name is kept).
    const nextName = GC.refreshedAutoName(game as any, { date: newDate });
    if (nextName) { const { error: renErr } = await hit(supabase.from("games").update({ name: nextName }, { count: "exact" }).eq("id", game.id)); saved(renErr, "update the game's name to the new date"); }
    await load();
  };

  // Organizer: change the handicap allowance on a live game. Views read
  // allowance_pct live, so standings/strokes recompute on the next load.
  const setAllowance = async (pct: number) => {
    if (!game) return;
    const v = Math.max(0, Math.min(100, Math.round(pct)));
    if ((game.allowance_pct ?? 100) === v || !(await allowSetupChange({ type: "set_allowance", pct: v }))) return;
    const { error: allowErr } = await hit(supabase.from("games").update({ allowance_pct: v }, { count: "exact" }).eq("id", game.id));
    saved(allowErr, "change the handicap allowance", `Handicap allowance set to ${v}%.`);
    await load();
  };

  // Organizer: change the format on a live game. Only safe transitions are
  // offered in the UI (see formatGroup); pairings/foursomes/teams are kept in
  // place so a switch is reversible. Allowance auto-suggests the new format's
  // common-practice number but the organizer can override after.
  const anyScores = players.some((p) => (p.scores || []).some((s) => s != null)) || !!game?.alt_shot_scoring_started_at;
  const setFormat = async (next: GameType) => {
    if (!game || next === game.game_type || !(await allowSetupChange({ type: "set_format", target: next }))) return;
    const patch = buildFormatPatch(game, next);
    // 212.23: an automatic name follows the format (the line-up / live links, recap and emails read the name)
    const nextName = GC.refreshedAutoName(game as any, { gameType: next });
    if (nextName) patch.name = nextName;
    // NOTE: we deliberately do NOT clear pairings/foursomes/teams when switching
    // format. A player's setup work is preserved so switching back restores it;
    // formats that don't use a given structure simply ignore it (see the
    // game_type guards in StrokesSummary and the setup tab steps).
    const { error } = await hit(supabase.from("games").update(patch, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError(failureMessage("Couldn't change the format", error)); return; }
    await load();
  };

  const setMatchLength = async (next: MatchLength) => {
    if (!game || courseHoles.length < 18 || !(await allowSetupChange({ type: "set_match_length", length: next }))) return;
    const current = matchLengthFromHoles(courseHoles, game.holes_meta);
    if (current === next) return;
    const nextHoles = holesForLength(courseHoles, next).map((h) => ({ n: h.n, par: h.par, si: h.si ?? null }));
    const { error } = await supabase.rpc("change_game_match_length_before_scoring", {
      p_game: game.id,
      p_holes_meta: nextHoles,
    });
    if (error) { notifyError(failureMessage("Couldn't change the number of holes", error)); return; }
    clearAllGameScores(game.id); clearMemBackups();
    await load();
  };

  const setTeamScoreMode = async (mode: "best_ball" | "aggregate") => {
    if (!game || (game.team_score_mode ?? "best_ball") === mode || !(await allowSetupChange({ type: "set_team_score_mode", mode }))) return;
    const { error } = await hit(supabase.from("games").update({ team_score_mode: mode }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError(failureMessage("Couldn't change the team scoring", error)); return; }
    await load();
  };

  const setLegConfig = async (cfg: LegConfig) => {
    if (!game || !(await allowSetupChange({ type: "set_leg_config" }))) return;
    const { error } = await hit(supabase.from("games").update({ leg_config: cfg }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError(failureMessage("Couldn't save the leg settings", error)); return; }
    await load();
  };
  const updateSkinsMode = async (mode: "carryover" | "split") => {
    if (!game || (game.skins_mode ?? "carryover") === mode || !(await allowSetupChange({ type: "set_skins_mode", mode }))) return;
    const { error } = await hit(supabase.from("games").update({ skins_mode: mode }, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError(failureMessage("Couldn't change the tie handling", error)); return; }
    await load();
  };
  // Convert a skins game between individual / 1:1 team / 2v2 best-ball mid-round.
  // Scores are never touched — only the team structure changes, and the skins
  // recompute. Team styles leave the side assignment to the Matchups step.
  const setSkinsStyle = async (style: "individual" | "team_11" | "team_2v2") => {
    if (!game || (shapeOf(game).skinsStyle ?? "individual") === style || !(await allowSetupChange({ type: "set_skins_style", style }))) return;
    const { patch, flippedSplit } = buildSkinsStylePatch(
      game,
      players.filter((p) => !p.no_show).length,
      style,
    );
    const { error } = await hit(supabase.from("games").update(patch, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError(failureMessage("Couldn't change the skins style", error)); return; }
    await load();
    if (flippedSplit) notifyError("Halved (split) skins is best for up to 4 players — with a bigger field, individual skins is set to carry over instead.");
  };
  // Singles match <-> team match (e.g. 4 v 4). Only flips the team structure;
  // pairings are assigned in Matchups. Scores untouched.
  const setMatchTeam = async (on: boolean) => {
    if (!game || shapeOf(game).usesTeams === on || !(await allowSetupChange({ type: "set_match_team", on }))) return;
    const patch = buildMatchTeamPatch(game, on);
    const { error } = await hit(supabase.from("games").update(patch, { count: "exact" }).eq("id", game.id));
    if (error) { notifyError(failureMessage("Couldn't change the match type", error)); return; }
    await load();
  };

  // Organizer: end the game — freezes scores and shows final results.
  const endGame = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game) return;
    if (!requireOnline("You're offline. Finishing needs a connection — do it back at the clubhouse. Keep playing; scores are saved on this phone.")) return;
    // Drain offline holes before ending, so every player's recorded round is complete.
    await drainOutbox();
    if (!(await dropRefused())) return;
    const left = countPending();
    if (left > 0) { recomputePending(); notifyError(left + (left === 1 ? " hole hasn't" : " holes haven't") + " uploaded yet. Tap \"Sync now\", wait until it reaches 0, then end the game so every recorded round is complete."); return; }
    const conflicts = altShotConflictHoles();
    if (conflicts.length) { notifyError(`Alternate-shot partner scores disagree on hole${conflicts.length === 1 ? "" : "s"} ${conflicts.join(", ")}. Fix those scores before ending the game.`); return; }
    // One database transaction: end the game, post every player's round, and freeze running clocks.
    // If round posting fails, the game remains active rather than entering a split-brain "ended but not posted" state.
    const { error: finErr } = await supabase.rpc("finish_game_and_post_rounds", { p_game: game.id });
    if (finErr) { notifyError(failureMessage("Couldn't end the game", finErr)); return; }
    // 207.2: announce the result (built on the server from the shared results functions). The game is ended either way;
    // 212.207: a failure shows on this page with Send again (components/unsent-notice).
    await announce("game", game.id);
    if (competitionLink) setCupAsk((n) => n + 1);   // the last session's game may have ended the Ryder Cup
    await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "game_ended", group_id: (game as any).group_id || null, summary: `Ended the game "${game.name}"` });
    await load();
  };

  // Pre-conclusion completeness: list what's missing for the players being locked.
  const computeFinishGaps = (scope: Player[]): FinishGap[] => {
    if (!game || (game.game_type !== "alt_shot" && game.game_type !== "scramble") || !Array.isArray(game.foursomes)) return FG.computeFinishGaps(scope, game?.holes_meta || []);
    // 212.11: a scramble's scores are its TEAMS' (players' own cards are always empty) — it said "no scores entered"
    // for every player of a fully scored scramble
    if (game.game_type === "scramble") return scrambleFinishGaps(game, altShotScores, new Set(scope.map((p) => pkey(p))), players);
    const scopeGroups = new Set(scope.map((p) => p.tee_group).filter((g): g is number => g != null));
    const gaps: FinishGap[] = [];
    for (const f of game.foursomes) {
      const rows = [...f.a, ...f.b].map((k) => players.find((p) => pkey(p) === k)).filter((p): p is Player => !!p);
      if (scopeGroups.size && !rows.some((p) => p.tee_group != null && scopeGroups.has(p.tee_group))) continue;
      for (const [side, ids] of [["a", f.a], ["b", f.b]] as const) {
        const ps = ids.map((k) => players.find((p) => pkey(p) === k)).filter((p): p is Player => !!p);
        if (ps.length !== 2) continue;
        const legacy = readAltShotSideScores(ps[0].scores, ps[1].scores, game.holes_meta.length).gross;
        const gross = canonicalAltShotGross(altShotScores, f.id, side, game.holes_meta.length, legacy);
        const entered = gross.filter((v) => v != null && v > 0).length;
        const missScores = game.holes_meta.filter((_, i) => gross[i] == null || (gross[i] ?? 0) <= 0).map((h) => h.n);
        if (entered === 0 || missScores.length) {
          const teamIndex = side === "a" ? 0 : 1;
          const name = Array.isArray(game.teams) && game.teams[teamIndex] ? `${f.name} · ${game.teams[teamIndex].name}` : `${f.name} · Side ${side.toUpperCase()}`;
          gaps.push({ name, noScores: entered === 0, missScores: entered === 0 ? [] : missScores, missPutts: [], missFw: [] });
        }
      }
    }
    return gaps;
  };
  const requestEndGame = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game) return;
    setFinishPrompt({ kind: "game", gaps: computeFinishGaps(players) });
  };
  const requestFinishGroup = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game || myRow?.tee_group == null) return;
    const scope = players.filter((pl) => pl.tee_group === myRow.tee_group);
    setFinishPrompt({ kind: "group", teeGroup: myRow.tee_group ?? undefined, gaps: computeFinishGaps(scope) });
  };


  // Organizer: reopen an ended game if it was ended by mistake.
  const reopenGame = async () => {
    if (!game) return;
    const { error: reopenErr } = await hit(supabase.from("games").update({ status: "active" }, { count: "exact" }).eq("id", game.id));
    saved(reopenErr, "reopen the game", "Game reopened.");
    await load();
  };

  // Organizer: turn the public live-scorecard link on (mint a token) or off
  // (revoke it). Goes through an organizer-gated SECURITY DEFINER function so the
  // games table itself stays private.
  const setShare = async (on: boolean) => {
    if (!game || !(await allowSetupChange({ type: "share_live" }))) return;
    const { data, error } = await supabase.rpc("set_game_share", { p_game: game.id, p_on: on });
    if (error) {
      // 212.207: the answer can be lost after the change landed, so ask what is really there before saying it failed.
      const { data: real, error: readErr } = await supabase.from("games").select("share_token, lineup_slug").eq("id", game.id).maybeSingle();
      const now = real as { share_token: string | null; lineup_slug: string | null } | null;
      if (readErr || !now) throw new Error(on ? "Couldn't turn the link on. Check your connection and try again." : "Couldn't confirm the link is off, so anyone who has it may still open it. Check your connection and try again.");
      setGame({ ...game, share_token: now.share_token ?? null, lineup_slug: now.lineup_slug ?? null });
      if (!!now.share_token !== on) throw new Error(on ? "The link is still off. Try again." : "The link is still on, and anyone who has it can open it. Try again.");
      return;
    }
    // The slug (0177) is minted server-side with the token; read it back so the line-up link control
    // can show the readable URL immediately.
    let slug: string | null = null;
    if (on) { const g2 = await quiet(supabase.from("games").select("lineup_slug").eq("id", game.id).maybeSingle(), "the short link; the long one works"); slug = (g2?.data as any)?.lineup_slug ?? null; }
    setGame({ ...game, share_token: (data as string | null) ?? null, lineup_slug: slug });
    if (data && !game.share_token) void recordFeatureUse(supabase, "live_share", game.id);
  };

  // Organizer: wipe all entered scores and the round clock so the game is fresh
  // again — useful after entering dummy scores to test the setup. Keeps the
  // field, teams, and matchups; reopens the game if it had been ended. Does NOT
  // touch any rounds already posted to players' history (if the game was ended
  // and scores recorded, remove those from each player's Rounds tab separately).
  const resetScores = async () => {
    if (!isPrimaryScoringDevice()) { notifyError("Make this device primary to manage scoring."); return; }
    if (!game) return;
    // Suppress the background flush BEFORE confirm() — in a standalone PWA the
    // confirm dialog can fire visibilitychange/blur, which would otherwise flush
    // the old scores right back over the reset.
    resettingRef.current = true;
    const ok = (await askConfirm(`Reset "${game.name}"? This clears every player's scores, putts, fairways, penalties/sand and the round clock, and reopens the game if it was ended. Players, teams, and matchups are kept. Use this to wipe test scores.`));
    if (!ok) { resettingRef.current = false; return; }
    await Promise.all([scoreWriterRef.current?.idle(), teamWriterRef.current?.idle()]);
    scoreRevisionRef.current++;
    const n = game.holes_meta?.length ?? 18;
    const blank = {
      scores: Array(n).fill(null),
      putts: Array(n).fill(null),
      fairways: Array(n).fill(null),
      penalties: Array(n).fill(null),
      sand: Array(n).fill(null),
      clock_start: null,
      clock_end: null,
      group_locked: false,
      no_show: false,
    };
    try {
      // Server-side reset: a SECURITY DEFINER RPC clears EVERY player's scores,
      // putts, fairways, penalties/sand and round clock in one statement. The old
      // client loop could only clear rows the organizer had RLS rights to, so
      // other foursomes kept their scores. The RPC also stamps scores_reset_at so
      // every other device drops its pre-reset local backups on next load.
      const { error } = await supabase.rpc("reset_game_scores", { p_game: game.id });
      if (error) throw error;
      setPlayers((ps) => ps.map((p) => ({ ...p, ...blank })));
      setMe((m) => (m ? { ...m, ...blank } : m));
      clearAllGameScores(game.id); clearMemBackups();
      clearAllAltShotDrafts(game.id);
      await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "game_reset", group_id: (game as any).group_id || null, summary: `Reset scores for "${game.name}"` });
    } catch (e) {
      notifyError("Couldn't reset the game — make sure you're the organizer. If this keeps happening, the reset_game_scores database function may not be installed yet.");
    } finally {
      resettingRef.current = false;
      // Failed resets retain the card and local drafts; confirmed resets reload the new version.
      await load();
    }
  };

  // Organizer: delete the entire game and all its player rows.
  const deleteGame = async () => {
    if (!game) return;
    const created = game.created_at ? new Date(game.created_at) : null;
    const now = new Date();
    const sameDay = !!created
      && created.getFullYear() === now.getFullYear()
      && created.getMonth() === now.getMonth()
      && created.getDate() === now.getDate();
    const msg = competitionLink
      ? `Delete "${game.name}" from this Ryder Cup session? The planned session will remain so you can create a replacement game. Own-ball rounds stay in player history; Alternate Shot shared-ball rounds are removed. This can't be undone.`
      : sameDay
      ? `Delete "${game.name}"? It was created today, so any scorecards already posted to players' Rounds tabs will ALSO be deleted. This can't be undone.`
      : `Delete "${game.name}"? It's removed for everyone, but each player's posted round stays in their own Rounds history. This can't be undone.`;
    if (cupUnknown) { setCupAsk((n) => n + 1); notifyError("Couldn't check whether this game belongs to a Ryder Cup. Give it a moment and try again."); return; }
    if (!(await askConfirm(msg))) return;
    const result = competitionLink
      ? await supabase.rpc("delete_competition_session_game", { p_game: game.id })
      : await supabase.rpc("delete_game", { p_game: game.id, p_delete_rounds: sameDay });
    if (result.error) {
      notifyError(`Could not delete the game: ${result.error.message}`);
      return;
    }
    await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "game_deleted", group_id: (game as any).group_id || null, summary: `Deleted the game "${game.name}"${competitionLink ? " from its Ryder Cup session" : sameDay ? " (and its posted rounds)" : ""}` });
    // Coherent local wipe so a deleted game leaves no snapshot, backups, watermarks,
    // or active-game pointer that could resurface or boot straight back into it.
    clearAllGameScores(game.id); clearMemBackups();
    clearActiveGame();
    onBack();
  };

  if (loading)
    return <div style={{ color: C.sage, padding: 20 }}>Loading game…</div>;
  if (!game && loadFailed)   // 212.207: "Game not found" is only for a game the server says isn't there
    return <div style={{ padding: 20 }}><button style={btn(false)} onClick={onBack}>‹ Back</button><LoadNotice state={{ failed: true, at: null }} what="this game" onRetry={() => load()} /></div>;
  if (!game)
    return (
      <div style={{ color: C.sage, padding: 20 }}>
        Game not found.{" "}
        <button style={btn(false)} onClick={onBack}>
          Back
        </button>
      </div>
    );

  // ---- System-admin game repair (profiles.is_admin only; works on any game) ----
  const adminLog = async (summary: string) =>
    logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "admin_game_repair", group_id: (game as any)?.group_id || null, summary });
  const adminEndGame = async () => {
    if (!game || !(await askConfirm(`Force-end "${game.name}" as system admin?`))) return;
    const { error } = await supabase.rpc("admin_end_game", { p_game: game.id });
    if (error) { notifyError(failureMessage("Couldn't end that", error)); return; }
    await adminLog(`System admin force-ended game "${game.name}"`); await load();
  };
  const adminReopenGame = async () => {
    if (!game || !(await askConfirm(`Reopen "${game.name}" as system admin?`))) return;
    const { error } = await supabase.rpc("admin_reopen_game", { p_game: game.id });
    if (error) { notifyError(failureMessage("Couldn't reopen", error)); return; }
    await load();   // 212.135: the server writes the activity row itself (0242), with the device — not logged here again
  };
  const adminResetGame = async () => {
    if (!game || !(await askConfirm(`Reset ALL scores in "${game.name}" as system admin? This can't be undone.`))) return;
    const { error } = await supabase.rpc("admin_reset_game", { p_game: game.id });
    if (error) { notifyError(failureMessage("Couldn't reset", error)); return; }
    await adminLog(`System admin reset scores in game "${game.name}"`); await load();
  };
  const adminDeleteGame = async () => {
    if (!game) return;
    const roundRule = game.game_type === "alt_shot"
      ? "Posted Alternate Shot rounds will also be deleted because they are shared-ball scores."
      : "Rounds already posted to players' history will be kept.";
    if (!(await askConfirm(`Delete "${game.name}" as system admin? ${roundRule} This can't be undone.`))) return;
    const { error } = await supabase.rpc("admin_delete_game", { p_game: game.id });
    if (error) { notifyError(failureMessage("Couldn't delete that", error)); return; }
    // 212.135: the same coherent local wipe the organizer's Delete does. Without it the admin's own phone kept the
    // snapshot, backups and active-game pointer of a game the server no longer had (owner, Nov 27, game 610175).
    try { archiveScoringBackups(); } catch { /* best-effort */ }
    clearAllGameScores(game.id); clearMemBackups();
    clearActiveGame();
    onBack();
  };
  const adminReassignOrganizer = async () => {
    if (!game || !reassignTo) return;
    const who = players.find((p) => p.user_id === reassignTo);
    if (!(await askConfirm(`As system admin, make ${who?.display_name || "this player"} the organizer of "${game.name}"?`))) return;
    const { error } = await supabase.rpc("admin_reassign_organizer", { p_game: game.id, p_user: reassignTo });
    if (error) { notifyError(failureMessage("Couldn't reassign that", error)); return; }
    await adminLog(`System admin made ${who?.display_name || "a player"} organizer of "${game.name}"`);
    setReassignTo(""); await load();
  };

  const isOrganizer = game.created_by === user.id;
  const isEnded = game.status === "ended";
  const completedGame = isEnded || postedRoundCount > 0;
  // What still needs setting for this game to score cleanly. Informational only —
  // scoring is never blocked. A missing handicap just means that player plays off scratch (0).
  const setupMissing: string[] = (() => {
    if (isEnded) return [];
    const total = players.length;
    if (total === 0) return [];
    const gt = game.game_type;
    const out: string[] = [];
    const noHcp = players.filter((p) => !hasCourseHandicap(p, game.course_par)).length;
    if (noHcp > 0) out.push(`${noHcp} player${noHcp > 1 ? "s" : ""} without a handicap — scored off scratch (0) until you set it in the Players tab`);
    const { usesTeams, usesMatchups } = shapeOf(game);
    if (usesTeams) { const n = players.filter((p) => !p.team).length; if (n > 0) out.push(`${n} player${n > 1 ? "s" : ""} not assigned to a team`); }
    if (usesMatchups) {
      const pairings = Array.isArray(game.pairings) ? game.pairings : [];
      const foursomes = Array.isArray(game.foursomes) ? game.foursomes : [];
      const placedKeys = new Set<string>([...pairings.flatMap((pr) => [pr.a, pr.b]), ...foursomes.flatMap((f) => [...f.a, ...f.b])]);
      const n = players.filter((p) => !placedKeys.has(pkey(p)) && !p.plays_along && !p.no_show).length;   // 212.194: a player playing along is in no match by design
      if (n > 0) out.push(`${n} player${n > 1 ? "s" : ""} not yet in a matchup or foursome`);
    }
    return out;
  })();
  // Rank by over/under (net Stableford vs par pace): most under (lowest 2*thru-pts)
  // leads, so a hot start can top a longer-but-flatter round. Not-yet-started
  // players sort to the bottom; ties broken by more points.
  const ouVal = (p: Player) => PS.ouVal(p, game);
  const isStroke = game.game_type === "stroke";
  const strokeNet = game.stroke_basis !== "gross"; // default to net
  const strokeTot = (p: Player) => PS.strokeTotal(p, game);
  const rankVal = (p: Player) => PS.rankVal(p, game);
  const leaderboard = PS.sortLeaderboard(players.filter((p) => !p.plays_along), game);   // 212.186: a plays-along card is on the scorecard, not in the standings
  // Flights: one-off handicap-band divisions (stroke/Stableford only). When active, the
  // standings can be viewed segmented by band (each with its own winner) or as one list.
  const flightDefs: { key: string; name: string; hi: number | null }[] = Array.isArray((game as any).flights) ? ((game as any).flights as any[]) : [];
  const hasFlights = (game as any).flight_mode === "oneoff" && flightDefs.length > 0 && (isStroke || game.game_type === "stableford");
  const posWithin = (p: Player, pool: Player[]) => PS.posWithin(p, pool, game);
  const tiedWithin = (p: Player, pool: Player[]) => PS.tiedWithin(p, pool, game);
  const renderLeaderRow = (p: Player, pos: number, tied: boolean, showTag: boolean) => (
    <LeaderRow key={p.id} p={p} pos={pos} tied={tied} showTag={showTag} coursePar={game?.course_par ?? null} holeCount={game?.holes_meta?.length} showBetStatus={effectiveGroupId((game as any)?.group_id) === TGC_GROUP_ID}
      user={user} isStroke={isStroke} strokeNet={strokeNet}
      playerPoints={playerPoints} playerThru={playerThru} playerNet={playerNet}
      playerGross={playerGross} parThru={parThru} relToParStr={relToParStr} leaderName={leaderName} />
  );

  // Segment winners (three sixes). While a six is IN PROGRESS the "leader" is whoever is
  // most under par for the holes they've actually played (pace) — matching the main
  // leaderboard — so a shorter-but-deeper card can lead a longer-but-flatter one, and the
  // lead legitimately flip-flops as holes come in. Once every bettor has all six holes in,
  // everyone's on the same par pace, so this collapses to simply who won the six.
  // The card still DISPLAYS raw points/net · thru the leader's holes (over/under is easy to read off that).
  const segOf = (p: Player) => SEG.segOf(p, game);
  const segTotals = players.map((p) => ({ p, seg: segOf(p) }));
  const segLeadersFrom = (rows: { p: Player; seg: [number, number, number] }[]) => SEG.segLeadersFrom(rows, game);
  const segWinners = segLeadersFrom(segTotals);
  // 212.24: the segment side contest the organizer chose — three sixes (default), front 9 & back 9, or off. A TGC money
  // game is always three sixes (its payouts use the sixes above, unchanged); the display follows the scheme.
  const segScheme = SEG.indivSegScheme(game, effectiveGroupId((game as any)?.group_id) === TGC_GROUP_ID);
  const segRangesShown = SEG.segRanges(segScheme, game?.holes_meta?.length || 0);
  const segLeadersShown = segScheme === "sixes" ? segWinners
    : SEG.segLeadersFor(players.map((p) => ({ p, seg: SEG.segValues(p, game, segRangesShown) })), game, segRangesShown);

  // Bettor-only segment leaders for the money banners (clean-sweep watch/achieved):
  // non-betting players (e.g. guests) still appear in the standings above, but the
  // sweep/segment money is decided among bettors only ("follow the money").
  const segTotalsBet = segTotals.filter(({ p }) => p.bets !== false);
  const segWinnersBet = segLeadersFrom(segTotalsBet);

  // Clean Sweep watch: one player won the first two sixes outright AND is leading the last
  // six alone with fewer than 4 holes left to play (i.e., 3-5 of holes 13-18 done).
  const sweepWatch = (() => {
    const [s0, s1, s2] = segWinnersBet;
    if (!s0.complete || !s1.complete) return null;
    if (s0.who.length !== 1 || s1.who.length !== 1) return null;
    const champ = s0.who[0];
    if (s1.who[0] !== champ) return null;
    if (!s2.started || s2.complete) return null;
    if (s2.maxPlayed < 3) return null;                 // fewer than 4 holes remaining
    if (s2.who.length !== 1 || s2.who[0] !== champ) return null; // leading the last six alone
    return { name: champ, val: s2.val ?? 0, thru: s2.thruHole, unit: isStroke ? "net" : "pts" };
  })();

  // Clean Sweep achieved: all three sixes are complete and won outright by the same player,
  // and that player is also the sole overall leader (18-hole total).
  const cleanSweepDone = (() => {
    const [s0, s1, s2] = segWinnersBet;
    if (![s0, s1, s2].every((s) => s.complete && s.who.length === 1)) return null;
    const champ = s0.who[0];
    if (s1.who[0] !== champ || s2.who[0] !== champ) return null;
    const totals = segTotalsBet.map(({ p, seg }) => ({ name: p.display_name, total: seg.reduce((a: number, b: number) => a + b, 0) }));
    const best = isStroke ? Math.min(...totals.map((t) => t.total)) : Math.max(...totals.map((t) => t.total));
    const leaders = totals.filter((t) => t.total === best);
    if (leaders.length !== 1 || leaders[0].name !== champ) return null;
    return { name: champ };
  })();

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <button style={btn(false)} onClick={onBack}>
          ‹ Games
        </button>
        <div>
          <div
            style={{
              color: C.cream,
              fontFamily: "Georgia, serif",
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            {game.name}
          </div>
          <div style={{ color: C.sage, fontSize: 13 }}>{game.course}</div>
        </div>
        {competitionLink ? <button onClick={() => onOpenCompetition(competitionLink.competition_id)} style={{ ...btn(false), padding: "8px 12px", fontSize: 12 }}>🏆 {competitionLink.name} standings</button> : null}
        <div style={{ flex: 1 }} />
        {roomTab === "setup" && (
        <button
          onClick={() => {
            const shareText = `Join my golf game "${game.name}" on Birdie Num Num — enter code ${game.code}.`;
            if (typeof navigator !== "undefined" && (navigator as any).share) {
              (navigator as any).share({ title: "Birdie Num Num", text: shareText }).catch(() => {});
            } else {
              navigator.clipboard
                ?.writeText(game.code)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
                .catch(() => {});
            }
          }}
          title="Share or copy the join code"
          style={{
            background: C.greenLight,
            border: "none",
            borderRadius: 10,
            padding: "8px 14px",
            textAlign: "center",
            cursor: "pointer",
          }}
        >
          <div style={{ color: C.sage, fontSize: 11, letterSpacing: 2 }}>
            {copied ? "COPIED ✓" : "SHARE CODE · TAP TO SHARE"}
          </div>
          <div
            style={{
              color: C.gold,
              fontWeight: 800,
              fontSize: 20,
              letterSpacing: 3,
            }}
          >
            {game.code}
          </div>
        </button>
        )}
      </div>

      {/* 212.198: before play, when your group goes off (the game's tee time: group n plays the nth time) */}
      {!isEnded && myRow?.tee_group != null && !(myRow.scores || []).some((x) => x != null) && groupTime(teeOffTimes, myRow.tee_group) ? (
        <div data-my-tee-off style={{ color: C.cream, fontSize: 14, marginTop: 12 }}>You tee off at <b style={{ color: C.gold }}>{groupTime(teeOffTimes, myRow.tee_group)}</b> in Group {myRow.tee_group}</div>
      ) : null}

      {/* Sub-tabs: Scorecard (play) vs Setup (organizer/teams/matchups) */}
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button onClick={() => setRoomTab("play")}
          style={{ ...btn(roomTab === "play"), flex: 1, fontSize: 14 }}>
          ⛳ Scorecard
        </button>
        {isOrganizer && (
          <button onClick={() => { setSetupTab("overview"); setRoomTab("setup"); }}
            style={{ ...btn(roomTab === "setup"), flex: 1, fontSize: 14 }}>
            ⚙ Manage game
          </button>
        )}
      </div>
      {isOrganizer && orgWide && (
        <a href={`/organize/${game.id}`} style={{ display: "block", marginTop: 10, textAlign: "center", color: C.gold, fontSize: 13, fontWeight: 700, textDecoration: "none", border: `1px solid ${C.gold}`, borderRadius: 8, padding: "9px 0" }}>
          Set up flights &amp; matchups in the desktop organizer →
        </a>
      )}

      {roomTab === "play" && cleanSweepDone && effectiveGroupId((game as any)?.group_id) === TGC_GROUP_ID && (game.game_type === "stableford" || game.game_type === "stroke") && (
        <SweepAchievedBanner name={cleanSweepDone.name} />
      )}
      {roomTab === "play" && !cleanSweepDone && sweepWatch && effectiveGroupId((game as any)?.group_id) === TGC_GROUP_ID && (game.game_type === "stableford" || game.game_type === "stroke") && (
        <CleanSweepBanner name={sweepWatch.name} val={sweepWatch.val} thru={sweepWatch.thru} unit={sweepWatch.unit} />
      )}

      {isAdmin && (!isOrganizer || completedGame) && (
        <div style={{ background: C.greenMid, border: `1px solid ${C.gold}`, borderRadius: 12, padding: 12, marginTop: 12 }}>
          <div style={{ color: C.gold, fontWeight: 800, fontSize: 13, marginBottom: 8 }}>⚠ System admin repair{!isOrganizer ? " · you are not the organizer" : ""}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {game.status === "ended"
              ? <button onClick={adminReopenGame} style={{ background: "transparent", color: C.cream, border: `1px solid ${C.sage}`, borderRadius: 8, fontSize: 12, fontWeight: 700, padding: "6px 12px", cursor: "pointer" }}>Reopen</button>
              : <button onClick={adminEndGame} style={{ background: "transparent", color: C.cream, border: `1px solid ${C.sage}`, borderRadius: 8, fontSize: 12, fontWeight: 700, padding: "6px 12px", cursor: "pointer" }}>Force end</button>}
            <button onClick={adminResetGame} style={{ background: "transparent", color: C.cream, border: `1px solid ${C.sage}`, borderRadius: 8, fontSize: 12, fontWeight: 700, padding: "6px 12px", cursor: "pointer" }}>Reset scores</button>
            <button onClick={adminDeleteGame} style={{ background: "transparent", color: C.overRedDark, border: `1px solid ${C.birdie}`, borderRadius: 8, fontSize: 12, fontWeight: 700, padding: "6px 12px", cursor: "pointer" }}>Delete game</button>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ color: C.sage, fontSize: 12 }}>Reassign organizer:</span>
            <select value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}
              style={{ ...inputStyle, width: "auto", fontSize: 12, padding: "4px 10px" }}>
              <option value="">Select player…</option>
              {players.filter((p) => p.user_id && !p.no_show && p.user_id !== game.created_by).map((p) => (
                <option key={p.user_id} value={p.user_id as string}>{p.display_name}</option>
              ))}
            </select>
            <button disabled={!reassignTo} onClick={adminReassignOrganizer}
              style={{ background: C.gold, color: C.green, border: "none", borderRadius: 8, fontSize: 12, fontWeight: 800, padding: "6px 12px", cursor: "pointer", opacity: reassignTo ? 1 : 0.62 }}>Assign</button>
          </div>
        </div>
      )}

      {/* 212.207 (mockups 14 and 15): the result is saved, but the players weren't told */}
      {isEnded ? <UnsentNotice kind="game" id={game.id} /> : null}
      {isEnded && competitionLink?.final ? <UnsentNotice kind="cup" id={competitionLink.competition_id} /> : null}
      {/* 212.26: the phone couldn't store a backup — say so where it can be seen (the bottom bar can be hidden) */}
      {(backupWriteFailed || storageWriteFailed()) && roomTab === "play" ? (
        <div data-backup-warning style={{ background: C.gold, color: C.green, borderRadius: 10, padding: "8px 12px", margin: "8px 0", fontSize: 13, fontWeight: 700 }}>
          This phone couldn&apos;t store a backup of your scores, so they&apos;re being sent straight to BNN. Keep a connection until they show as saved.
        </div>
      ) : null}
      {/* 212.25 / 212.27: the save trace — when switched on in Admin → Diagnostics (lib/save-trace) */}
      {saveTraceOn && roomTab === "play" ? <div style={{ position: "fixed", top: "calc(env(safe-area-inset-top, 0px) + 6px)", left: 8, right: 8, zIndex: 80, maxHeight: "38vh", overflowY: "auto" }}><SaveTraceView /></div> : null}

      {(syncState !== "idle" || pendingHoles > 0) && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 18, display: "flex", justifyContent: "center", zIndex: 60, padding: "0 12px", pointerEvents: "none" }}>
          <div style={{
            background: (syncState === "error" || pendingHoles > 0) ? "#3A2A12" : syncState === "synced" ? "#13412c" : "#15302a",
            color: C.cream,
            border: `1px solid ${(syncState === "error" || pendingHoles > 0) ? C.gold : syncState === "synced" ? "#1f8f54" : C.borderCard}`,
            borderRadius: 999, padding: "8px 14px", fontSize: 12.5, fontWeight: 700,
            boxShadow: "0 8px 22px rgba(0,0,0,.35)", display: "flex", alignItems: "center", gap: 10, maxWidth: "100%", pointerEvents: "auto",
          }}>
            <span>
              {syncState === "saving" ? "Saving…"
                : syncState === "retry" ? "Couldn’t sync — trying again…"
                : pendingHoles > 0
                  ? (offline
                      ? `${pendingHoles} ${pendingHoles === 1 ? "hole" : "holes"} saved on this phone · will sync when you reconnect`
                      : `${pendingHoles} ${pendingHoles === 1 ? "hole" : "holes"} not synced yet`)
                  : syncState === "error" ? "Couldn’t sync — saved on this phone, will retry"
                  : "✓ Synced"}
            </span>
            {pendingHoles > 0 && !offline && (
              <button onClick={syncNow} disabled={syncing}
                style={{ background: C.gold, color: "#3B2A00", border: "none", borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", opacity: syncing ? 0.62 : 1, whiteSpace: "nowrap" }}>
                {syncing ? "Syncing…" : "Sync now"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 207.2: a finished game opens on its recap — same results functions as the cards below. */}
      {roomTab === "play" && game.status === "ended" && (
        <GameRecapCard game={game} players={players} altShotScores={altShotScores} userId={user.id} betStale={betStale}
          competition={competitionLink} onOpenCompetition={onOpenCompetition} />
      )}
      {/* 212.150 (owner, Dec 13 — game 155630): on a LIVE game the organizer or an admin fixes a card by taking over the group's scoring (one scorer at a
          time), then handing it back. 212.54: an ENDED game is corrected directly. 212.216 (owner, mockup D): one line until it's needed, and not
          there at all for somebody who already keeps every group's score */}
      {roomTab === "play" && !isEnded && canManageScoring && teeGroupsInUse && !cardView && !teeGroupList.every((n) => iHold(n) || (myRow?.is_marker && myRow.tee_group === n) || players.some((p) => p.tee_group === n && p.group_locked)) && (
        <FixAScore kind="live">
          <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.5 }}>Take over a group&apos;s scoring, change what&apos;s wrong, then hand it back. Their scorer is told, and every change is logged.</div>
          {!primary ? <div data-fix-live-score-primary style={{ color: C.gold, fontSize: 12, marginTop: 6 }}>Taking over needs this device to be your scoring device — make it primary first.</div> : null}
          <button onClick={() => setCardView(true)} style={{ ...btn(true), width: "100%", minHeight: 44, marginTop: 10, fontSize: 13 }}>Open the Group Card</button>
          {isOrganizer ? null : <ScoreHistory gameId={gameId} inTile />}
        </FixAScore>
      )}
      {roomTab === "play" && isEnded && canManageScoring && (
        <FixAScore kind="ended" busy={correcting}>
          <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.5 }}>
            {correcting ? "Open the Group Card and tap any score, in any group, to change it. Every change is logged in Score history." : "You can correct any score. Every change is logged."}
          </div>
          <button onClick={async () => {
            if (correcting) { setCorrecting(false); void load(); return; }
            // scores this phone kept because the game had ended would go out with the first correction: only if he says so
            const kept = endedRejectedRef.current ? countPending() : 0;
            if (kept && !(await askConfirm({ title: `Add the ${kept === 1 ? "score" : `${kept} scores`} kept on this phone?`, message: `The game had ended when ${kept === 1 ? "it" : "they"} arrived. Correcting scores adds ${kept === 1 ? "it" : "them"} now, in place of what is on the card.`, confirmLabel: "Add and correct", cancelLabel: "Not now" }))) return;
            setCorrecting(true); setCardView(true);
          }} style={{ ...btn(!correcting), ...(correcting ? { border: `1px solid ${C.sage}` } : null), width: "100%", minHeight: 44, marginTop: 10, fontSize: 13 }}>
            {correcting ? "Done correcting" : "✎ Correct scores"}
          </button>
          {isOrganizer ? null : <ScoreHistory gameId={gameId} inTile />}{/* the organizer has it in Manage game, which nobody else can open */}
        </FixAScore>
      )}
      {roomTab === "play" && isEnded && canManageScoring && game.scores_corrected_at && (!game.rounds_reposted_at || game.scores_corrected_at > game.rounds_reposted_at) && (
        <div data-repost-rounds style={{ background: "#5a3a10", border: `1px solid ${C.gold}`, borderRadius: 14, padding: 14, marginTop: 16 }}>
          <div style={{ color: "#f6d98a", fontWeight: 800, fontSize: 14 }}>Scores were corrected after the game ended</div>
          <div style={{ color: C.cream, fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
            The players' posted rounds still show the old scores. Re-post them so everyone's rounds and stats match the corrected card.
          </div>
          <button onClick={async () => {
            if (!(await askConfirm("Re-post every player's round for this game from the corrected scores?"))) return;
            const { error } = await supabase.rpc("repost_game_rounds", { p_game: game.id });
            saved(error, "re-post the rounds", "Rounds re-posted from the corrected scores.");
            if (!error && competitionLink) await announce("cup", competitionLink.competition_id);   // 212.199: a corrected result of a finished Cup
            await load();
          }} style={{ ...btn(true), marginTop: 10, fontSize: 13 }}>Re-post rounds</button>
        </div>
      )}
      {roomTab === "play" && betStale && (
        <div style={{ background: "#5a3a10", border: `1px solid ${C.gold}`, borderRadius: 14, padding: 14, marginTop: 16 }}>
          <div style={{ color: "#f6d98a", fontWeight: 800, fontSize: 14 }}>⚠️ Posted bet winnings are out of date</div>
          <div style={{ color: C.cream, fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
            A score changed since the winnings were posted to Money. {isOrganizer ? "Open the betting section below and tap “Review & re-post” to correct the amounts — recorded payments stay in place." : "The organizer needs to re-post to correct the amounts."}
          </div>
        </div>
      )}

      {roomTab === "play" && isOrganizer && setupMissing.length > 0 && !isEnded && (
        <div style={{ background: "#16302A", border: `1px solid ${C.gold}`, borderRadius: 14, padding: 16, marginTop: 16 }}>
          <Eyebrow>A FEW THINGS AREN'T SET</Eyebrow>
          <div style={{ color: C.cream, fontSize: 13, marginTop: 8, lineHeight: 1.5 }}>
            You can start scoring right away — this is just a heads-up:
          </div>
          <ul style={{ color: C.sage, fontSize: 12.5, margin: "8px 0 0", paddingLeft: 18, lineHeight: 1.5 }}>
            {setupMissing.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          <button style={{ ...btn(true), marginTop: 12 }} onClick={() => { setSetupTab("overview"); setRoomTab("setup"); }}>Open setup</button>
        </div>
      )}

      {roomTab === "play" && needsSetup && me && (
        <div
          style={{
            background: C.greenLight,
            borderRadius: 14,
            padding: 16,
            marginTop: 16,
          }}
        >
          <Eyebrow>SET YOUR HANDICAP</Eyebrow>
          <div style={{ color: C.sage, fontSize: 13, marginTop: 8 }}>
            Enter your handicap index so your net Stableford is scored
            correctly. You can still enter scores below without it — it only
            affects net scoring.
          </div>
          <div
            style={{
              display: "flex",
              gap: 10,
              marginTop: 12,
              alignItems: "flex-end",
              flexWrap: "wrap",
            }}
          >
            <div>
              <label style={{ color: C.sage, fontSize: 12 }}>
                Handicap index
              </label>
              <input
                style={{ ...inputStyle, marginTop: 6, maxWidth: 140 }}
                inputMode="decimal"
                placeholder="14.2"
                value={idxStr}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "" || /^\d*\.?\d*$/.test(v)) setIdxStr(v);
                }}
              />
            </div>
            <button style={btn(true)} onClick={completeSetup}>
              Save
            </button>
            <button style={btn(false)} onClick={() => setNeedsSetup(false)}>
              Skip for now
            </button>
          </div>
        </div>
      )}

      {roomTab === "setup" && isOrganizer && (() => {
        const panelProps = {
          game, players, user,
          onOverride: overridePlayerHandicap, courseTees, onSetTee: setPlayerTee, onSetManualHandicap: setManualHandicap,
          handicapRefresh: { clubIndexes, onLoad: async () => { const r = await loadClubIndexes(); if (!r) notifyError("Couldn't read the club's handicaps — check your connection and try again."); return r; }, onApply: applyHandicapRefresh },
          onRemove: removePlayer, replace: { cup: !!competitionLink, load: replaceCandidates, save: replacePlayer }, onToggleNoShow: toggleNoShow, onTogglePlaysAlong: togglePlaysAlong, onSetTeam: setPlayerTeam, onBalanceTeams: balanceTeamsByHandicap, onAutoScore: autoScoreAllowed(autoClub) ? autoScoreThrough : undefined, onRenameTeams: renameTeams,
          onRename: renameGame, onDelete: deleteGame, onSetTeamColours: setTeamColours,
          canDelete: !completedGame, deleteRestriction: "Only a system admin can delete a completed game. Posted own-ball rounds remain in player history; Alternate Shot rounds are removed.",
          onEnd: requestEndGame, onReopen: reopenGame, onReset: resetScores, onShare: setShare,
          eligibleMembers: eligibleMembers.filter((m) => !teeOut.has(m.id)), teeOutNames: eligibleMembers.filter((m) => teeOut.has(m.id)).map((m) => m.display_name), onAddMember: addMemberToGame, onAddGuest: addGuestToGame,
          onSetAllowance: setAllowance, onSetFormat: setFormat, onSetScrambleSettings: setScrambleSettings, onSetLowdownSettings: setLowdownSettings, courseHoles, onSetMatchLength: setMatchLength, onSetTeamScoreMode: setTeamScoreMode, onSetSkinsMode: updateSkinsMode, onSetSkinsStyle: setSkinsStyle, onSetMatchTeam: setMatchTeam, anyScores,
        } satisfies OrganizerPanelProps;
        const workspaceProps = {
          game, players, setupTab, onSetupTabChange: setSetupTab, organizerPanelProps: panelProps, onSetGameDate: setGameDate, courseOptions, onChangeCourse: changeGameCourse,
          onSetTeeGroup: setPlayerTeeGroup, onSetUnitGroup: setUnitTeeGroup, onSetAltShotFirstDriver: setAltShotFirstDriver, onSetTrifectaPairing: setTrifectaPairing, onSetLegConfig: setLegConfig, getTeeGroupPolicy: (p: Player, group: number | null) => { const d = setupDecision({ type: "set_tee_group", player: p, group }); return { blocked: d.decision === "block", reason: d.decision === "block" ? d.reason : undefined }; }, onRandomizeGroups: randomizeGroups, onBalanceMatchups: balanceMatchups, canRandomize, randomizeReason,
          randomizing, groupOverflow, onSetTeamGroupSlot: setTeamGroupSlot, onSetScrambleTeams: setScrambleTeams, isCompetitionGame: !!competitionLink,
          onClearGroups: clearGroups,
          // 212.41: a saved draft — tell every player at once (announce_game_players, 0219), which makes it visible to them
          onSendToPlayers: async () => {
            const { error } = await supabase.rpc("announce_game_players", { p_game: game.id });
            if (error) throw new Error(`Couldn't send the game — ${error.message}`);
            // the club's activity feed hears about it now — not while it was a draft
            await logActivity(supabase, { actor_id: user.id, actor_name: players.find((x) => x.user_id === user.id)?.display_name || "The organizer", action: "game_created", group_id: game.group_id, summary: `Created the game "${game.name}" at ${game.course}` });
            await load();
          },
          courseTees,
        } satisfies React.ComponentProps<typeof GameSetupWorkspace>;
        return <GameSetupWorkspace {...workspaceProps} />;
      })()}

      {roomTab === "play" && (
      <div style={{ marginTop: 16, background: isEnded ? "#3A3A3A" : game.game_type === "match" || game.game_type === "fourball" || game.game_type === "trifecta" || game.game_type === "alt_shot" || game.game_type === "colosseum" ? "#1E3A8A" : C.green, borderRadius: 12, padding: "12px 16px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span data-game-header-name style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <GameIcon type={game.game_type} size={20} /><span>{game.game_type === "lowdown" ? "Lowdown" : game.game_type === "scramble" ? "Scramble" : game.game_type === "colosseum" ? "Colosseum" : game.game_type === "match" ? "Singles Match Play" : game.game_type === "fourball" ? (game.team_score_mode === "aggregate" ? "Four-Ball · Shootout" : "Four-Ball Match (Best Net)") : game.game_type === "trifecta" ? (game.team_score_mode === "aggregate" ? "Trifecta · Shootout" : "Trifecta") : game.game_type === "alt_shot" ? "Alternate Shot Match" : game.game_type === "skins" ? "Skins (Net)" : game.game_type === "stroke" ? (game.stroke_basis === "gross" ? "Stroke Play (Gross)" : "Stroke Play (Net)") : "Stableford Tournament"}</span>
        </span>
        {isEnded ? (
          <span style={{ fontSize: 12, fontWeight: 800, background: C.gold, color: C.cream, borderRadius: 14, padding: "3px 10px" }}>FINAL · GAME ENDED</span>
        ) : (
          <span style={{ color: C.cream, opacity: 0.8, fontSize: 12 }}>
            {game.game_type === "lowdown" ? (() => { const lr = lowdownResults(game as never, players as never); return `${lowdownSubtitle(lr.count, lr.pool)} · own ball, net · ${lr.mode === "stroke" ? "one leaderboard" : "team v team"}`; })()
              : game.game_type === "scramble" ? `one score per team · ${game.scramble_mode === "match" ? "team v team" : "one leaderboard"}`
              : game.game_type === "colosseum" ? `${isCupColosseum(game) ? "side v side" : "everyone plays everyone"} · ${colosseumMatchCountFor(game, players)} matches · net v net` : game.game_type === "match" ? "1-on-1 pairings" : game.game_type === "fourball" ? (game.team_score_mode === "aggregate" ? "2 v 2 · aggregate net (both balls)" : "2 v 2 better-net-ball") : game.game_type === "trifecta" ? "2 singles + a team match · 3 pts/foursome" : game.game_type === "alt_shot" ? "2 v 2 · one ball per side · match play" : game.game_type === "skins" ? "net skins · carryovers" : game.game_type === "stroke" ? "lowest total wins" : "net Stableford leaderboard"}
          </span>
        )}
      </div>
      )}
      {roomTab === "play" && !cardView ? <NineHandicapHelp players={players} coursePar={game.course_par} holes={game.holes_meta} allowance={game.allowance_pct} style={{ padding: "13px 16px" }} /> : null}

      {roomTab === "play" && !cardView && (() => {
        const subset = (teeGroupsInUse && myRow?.tee_group != null)
          ? players.filter((p) => p.tee_group === myRow.tee_group)
          : players;
        const starts = subset.map((p) => p.clock_start).filter(Boolean) as string[];
        if (!starts.length) return null;
        const startMs = Math.min(...starts.map((s) => new Date(s).getTime()));
        const ends = subset.map((p) => p.clock_end).filter(Boolean) as string[];
        const allEnded = subset.length > 0 && ends.length === subset.length;
        const endMs = allEnded ? Math.max(...ends.map((s) => new Date(s).getTime())) : paceNow;
        const mins = Math.max(0, Math.round((endMs - startMs) / 60000));
        const label = teeGroupsInUse && myRow?.tee_group != null ? ` · Group ${myRow.tee_group}` : "";
        // Pace: target minutes/hole scales with the group's size (6 + 2*players,
        // so a 2-ball = 10, 3-ball = 12, 4-ball = 14). "Holes done" is the group's
        // leading edge — the most holes any player in the group has scored. We nudge
        // (amber) once the group is more than 10 minutes past the expected time.
        const groupSize = Math.max(1, subset.length);
        const targetPerHole = 6 + 2 * groupSize;
        const holesDone = Math.max(0, ...subset.map((p) => (p.scores || []).filter((s) => s != null && (s as number) > 0).length));
        const expected = holesDone * targetPerHole;
        const behind = mins - expected;
        const showPace = !allEnded && holesDone >= 1;
        const onPace = behind <= 10;
        return (
          <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: 15 }}>⏱</span>
            <span style={{ color: C.cream, fontWeight: 700, fontFamily: "Georgia, serif", fontSize: 17 }}>{Math.floor(mins / 60)}:{String(mins % 60).padStart(2, "0")}</span>
            <span style={{ color: C.sage, fontSize: 12 }}>{allEnded ? "round time" : "elapsed"}{label}{holesDone >= 1 ? ` · thru ${holesDone}` : ""}</span>
            {showPace && (
              <>
                <span style={{ flex: 1 }} />
                {onPace ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(91,208,138,0.15)", color: "#7FD0A0", border: "1px solid rgba(91,208,138,0.4)", borderRadius: 999, padding: "3px 10px", fontSize: 11, fontWeight: 700 }}>
                    <span style={{ width: 7, height: 7, borderRadius: 999, background: "#5BD08A", display: "block" }} />On pace
                  </span>
                ) : (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(216,178,74,0.16)", color: "#E4CF86", border: `1px solid rgba(216,178,74,0.5)`, borderRadius: 999, padding: "3px 10px", fontSize: 11, fontWeight: 700 }}>
                    ⚑ ~{behind} min behind
                  </span>
                )}
              </>
            )}
          </div>
          {showPace && !onPace && (
            <div style={{ color: "#C9A66A", fontSize: 11, marginTop: 6 }}>
              Keep it moving — you're behind the group's pace (about {targetPerHole} min a hole for {groupSize} player{groupSize === 1 ? "" : "s"}).
            </div>
          )}
          </>
        );
      })()}

      {((roomTab === "play") || (roomTab === "setup" && setupTab === "matchups")) && (
        <StrokesSummary game={game} players={players} collapsible={roomTab === "play"} meKey={myRow ? pkey(myRow) : undefined} />
      )}

      {roomTab === "play" && (
        <ContestsSection
          gameId={game.id}
          holesMeta={(game.holes_meta || []).map((h: any) => ({ n: h.n, par: h.par }))}
          players={players}
          userId={user.id}
          myName={myRow?.display_name || "Me"}
          isOrganizer={isOrganizer}
          isEnded={isEnded}
        />
      )}

      {/* Contests are CONFIGURATION, so their editable home — including the empty add-a-contest
          prompt — is the setup Format tab. The play tab keeps them read-mostly and only when they
          exist. 178.8 gated the empty prompt and passed allowEmpty nowhere, so no new game could
          gain a contest at all; this is the missing entry point, put where configuration lives. */}
      {roomTab === "setup" && setupTab === "format" && (
        <ContestsSection
          gameId={game.id}
          holesMeta={(game.holes_meta || []).map((h: any) => ({ n: h.n, par: h.par }))}
          players={players}
          userId={user.id}
          myName={myRow?.display_name || "Me"}
          isOrganizer={isOrganizer}
          isEnded={isEnded}
          allowEmpty
        />
      )}

      {roomTab === "play" && (game.game_type === "match" || game.game_type === "fourball" || game.game_type === "trifecta") && (
        <GroupSegmentSummary game={game} players={players} />
      )}

      {finishPrompt && (() => {
        const fp = finishPrompt;
        const lockMsg = fp.kind === "group"
          ? "Your group's scores lock and post to each player's Rounds tab; the rest of the game keeps going."
          : "Final standings lock in and every player's scorecard posts to their Rounds tab.";
        const complete = fp.gaps.length === 0;
        return (
          <div {...backdropDismiss(() => setFinishPrompt(null))} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18, zIndex: 1000 }}>
            <div onClick={(e) => e.stopPropagation()} style={{ background: C.greenLight, color: C.cream, borderRadius: 14, maxWidth: 460, width: "100%", boxSizing: "border-box", maxHeight: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 32px)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
              {/* 212.206 (owner, mockup 4): the title and buttons stay put, only the list between them scrolls */}
              <div style={{ fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 800, color: C.cream, padding: "16px", flex: "none" }}>
                {fp.kind === "group" ? `Finish Group ${fp.teeGroup}'s round?` : "End the game for everyone?"}
              </div>
              <div data-finish-scroll style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", padding: "16px", paddingTop: 0, borderTop: `1px solid ${C.borderGreen}` }}>
              {complete ? (
                <div style={{ color: C.sage, fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>Everything's entered. {lockMsg}</div>
              ) : (
                <>
                  <div style={{ color: C.cream, fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>Some things aren't filled in yet:</div>
                  <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                    {FG.groupFinishGaps(fp.gaps).map((g) => (
                      <div key={g.text} data-finish-gap style={{ background: C.green, borderRadius: 10, padding: "9px 12px", fontSize: 14, lineHeight: 1.45 }}>
                        <b>{g.names.join(", ")}</b>
                        <div style={{ color: g.noScores ? C.overRedDark : C.sage, fontSize: 13 }}>{g.text}</div>
                      </div>
                    ))}
                  </div>
                  {/* 212.198 (owner, Dec 27): what an early end does to each match, before it's done */}
                  {fp.kind === "game" && game ? <EarlyEndMatches game={game} players={players} altShotScores={altShotScores} /> : null}
                  {/* 212.214 (owner, mockup 2): the game is never estimated; only each player's index is */}
                  {[["The game", [`Uses only the holes played. Nothing is estimated. ${FG.missingScoreEffect(game as never)}`]], ["Each player's index", FG.indexEffect(fp.gaps.filter((g) => players.some((q) => q.display_name === g.name && q.user_id && q.rating != null && q.slope != null)), (game.holes_meta || []).length, game.game_type)]].map(([what, lines]) => fp.gaps.some((g) => g.missScores.length || g.noScores) && lines.length ? (
                    <div key={what as string} data-end-effect={what} style={{ background: C.green, borderRadius: 10, padding: "8px 12px", marginTop: 12, fontSize: 14, lineHeight: 1.45 }}>
                      <b>{what}</b>{(lines as string[]).map((t) => <div key={t} style={{ color: C.sage, fontSize: 13 }}>{t}</div>)}
                    </div>) : null)}
                  <div style={{ color: C.sage, fontSize: 12.5, marginTop: 12, lineHeight: 1.5 }}>{lockMsg} You can finish anyway.</div>
                </>
              )}
              </div>
              <div data-finish-buttons style={{ flex: "none", display: "flex", gap: 10, padding: "16px", borderTop: `1px solid ${C.borderGreen}` }}>
                <button onClick={() => setFinishPrompt(null)} style={{ ...btn(false), flex: 1, minHeight: 48, border: `1px solid ${C.sage}` }}>{complete ? "Cancel" : "Go back"}</button>
                <button onClick={async () => { const run = fp.kind === "group" ? finishMyGroup : endGame; setFinishPrompt(null); await run(); }} style={{ ...btn(true), flex: 1, minHeight: 48, background: C.danger, color: C.cream }}>
                  {complete ? (fp.kind === "group" ? "Finish group" : "End game") : "Finish anyway"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {roomTab === "play" && !isEnded && (() => {
        const canFinishGroup = !!myRow?.is_marker && myRow?.tee_group != null && !myRow?.group_locked;
        if (!canFinishGroup && !isOrganizer) return null;
        return (
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            {canFinishGroup && (
              <button onClick={requestFinishGroup} style={{ ...btn(true), flex: 1, minWidth: 180, fontSize: 13, padding: "10px 0" }}>
                🏁 Finish Group {myRow!.tee_group}'s round
              </button>
            )}
            {isOrganizer && (
              <button onClick={requestEndGame} style={{ ...btn(!canFinishGroup), flex: 1, minWidth: 180, fontSize: 13, padding: "10px 0", ...(canFinishGroup ? { background: C.danger, color: C.cream } : {}) }}>
                🔒 End game for everyone
              </button>
            )}
          </div>
        );
      })()}

      {roomTab === "play" && (
        <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
          <button onClick={() => setCardView(false)} style={{ ...btn(!cardView), flex: 1, fontSize: 13 }}>Results</button>
          <button onClick={() => setCardView(true)} style={{ ...btn(cardView), flex: 1, fontSize: 13 }}>Group Card</button>
        </div>
      )}
      {roomTab === "setup" && isOrganizer && <ScoreHistory gameId={gameId} />}
      {roomTab === "play" && cardView && (game.marker_user_id || myGroupHasMarker) && !isEnded && !(organizerHolds(myRow?.tee_group) && !iHold(myRow?.tee_group)) && (
        <div style={{ background: "#16302A", border: `1px solid ${C.borderCard}`, borderRadius: 12, padding: "12px 14px", marginTop: 10 }}>
          <div style={{ color: C.cream, fontSize: 13, fontWeight: 700 }}>Group scoring is on</div>
          <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.5, marginTop: 4 }}>
            One person is keeping the whole group's card. Anyone can switch the group back to scoring their own cards.
          </div>
          {offline
            ? <div style={{ color: C.gold, fontSize: 11.5, marginTop: 10 }}>Offline — you can switch back to self-scoring once you reconnect.</div>
            : <button disabled={!primary} onClick={everyoneScoresOwn} style={{ ...btn(false), fontSize: 12, padding: "7px 12px", marginTop: 10 }}>Everyone scores their own</button>}
        </div>
      )}
      {roomTab === "play" && cardView ? (
        <>
          {teeGroupsInUse && teeGroupList.length > 1 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
              {teeGroupList.map((g) => {
                const grpPlayers = players.filter((p) => p.tee_group === g);
                const locked = gameEnded || grpPlayers.some((p) => p.group_locked);
                const hasMarker = grpPlayers.some((p) => p.is_marker) || organizerHolds(g);   // 212.55: the organizer counts
                return (
                  <button key={g} onClick={() => setViewGroup(g)} style={{ ...btn(viewGroup === g), fontSize: 12, padding: "5px 12px" }}>
                    {matchesLabel(g)}{locked ? " 🔒" : hasMarker ? " ✓" : " · needs scorer"}
                  </button>
                );
              })}
            </div>
          )}
          {/* 212.55 (owner, Oct 27): the organizer takes over any group's scoring (its scorer is told, no permission needed)
              and hands it back for anyone in the group who chooses to score */}
          {teeGroupsInUse && viewGroup != null && !gameEnded && !viewedGroupLocked && canManageScoring && (
            iHold(viewGroup) ? (
              <div data-organizer-holds style={{ background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 12, padding: 14, marginTop: 12 }}>
                <div style={{ color: C.cream, fontSize: 14, fontWeight: 700 }}>You're keeping score for {matchesLabel(viewGroup)}</div>
                <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.5, marginTop: 4 }}>The group's players can still enter their own stats. Hand it back when you're done — anyone in the group can then keep score.</div>
                <button disabled={!primary || offline} onClick={async () => {
                  if (!(await askConfirm(`Hand back scoring for ${matchesLabel(viewGroup!)}? Its players will be told they can keep score again.`))) return;
                  const { error } = await supabase.rpc("organizer_release_group_scoring", { p_game: game.id, p_group: viewGroup });
                  saved(error, `hand back ${matchesLabel(viewGroup!)}'s scoring`, `${matchesLabel(viewGroup!)} can choose a new scorer.`);
                  await load();
                }} style={{ ...btn(false), fontSize: 13, marginTop: 10 }}>Hand back scoring</button>
              </div>
            ) : (myRow?.tee_group !== viewGroup || !iAmViewedMarker) ? (
              <button data-organizer-take-over disabled={!primary || offline} onClick={async () => {
                const who = organizerHolds(viewGroup) ? holderName(viewGroup) : viewedMarkerPlayer?.display_name;
                if (!(await askConfirm(`Take over scoring for ${matchesLabel(viewGroup!)}?${who ? ` ${who} is keeping score now — they'll be told, no permission needed.` : ""}`))) return;
                const { error } = await supabase.rpc("organizer_take_group_scoring", { p_game: game.id, p_group: viewGroup });
                saved(error, `take over ${matchesLabel(viewGroup!)}'s scoring`, `You're keeping score for ${matchesLabel(viewGroup!)}.`);
                await load();
              }} style={{ ...btn(false), fontSize: 13, marginTop: 12 }}>Take over scoring for {matchesLabel(viewGroup)}</button>
            ) : null
          )}
          {teeGroupsInUse && viewGroup != null && !gameEnded && organizerHolds(viewGroup) && !iHold(viewGroup) && (
            <div data-organizer-holds-notice style={{ background: C.greenLight, border: `1px solid ${C.borderCard}`, borderRadius: 12, padding: 14, marginTop: 12, color: C.sage, fontSize: 12.5, lineHeight: 1.5 }}>
              {holderName(viewGroup)} is keeping score for {matchesLabel(viewGroup)}. You can still enter your own stats; they'll hand the card back when they're done.
            </div>
          )}
          {canClaimViewed && !viewedMarkerPlayer && (
            <div style={{ background: "#16302A", border: `1px solid ${C.gold}`, borderRadius: 12, padding: 14, marginTop: 12 }}>
              <div style={{ color: C.cream, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>📋 Who's keeping {viewGroup != null ? `${matchesLabel(viewGroup!)}` : "this group"}'s card?</div>
              <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.5, marginBottom: 12 }}>
                One person enters everyone's scores for the group — usually quicker than four phones, and everyone still sees it update live. Or skip it and each player scores their own.
              </div>
              {offline ? (
                <div style={{ color: C.gold, fontSize: 12 }}>Offline — pick a scorer once you’re back in range. For now, keep entering on whatever card you already have.</div>
              ) : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button disabled={!primary} onClick={claimGroupMarker} style={{ ...btn(true), flex: 1, minWidth: 130, fontSize: 13 }}>I'll keep score</button>
                  <button disabled={!primary} onClick={everyoneScoresOwn} style={{ ...btn(false), flex: 1, minWidth: 130, fontSize: 13 }}>We'll each score our own</button>
                </div>
              )}
            </div>
          )}
          <GroupScorecard game={game} players={cardPlayers} allPlayers={players} user={user} courseTees={courseTees}
            readOnly={!primary}
            isMarker={primary && cardCanEdit}
            markerName={organizerHolds(viewGroup) ? (holderOf(viewGroup) === game.created_by ? `${holderName(viewGroup)} (organizer)` : holderName(viewGroup)) : (viewedMarkerPlayer?.display_name ?? null)}
            onTakeOver={takeOverScoring}
            onRelease={releaseScoring}
            onSetHole={setPlayerHole}
            altShotScores={altShotScores}
            onSetAltShotScore={setAltShotSideHole}
            onSetScrambleScore={setScrambleSideHole}
            teeMode={teeGroupsInUse}
            groupLabel={viewGroup != null ? matchesLabel(viewGroup) : ""}
            matchOf={matchIndexOf ?? undefined}
            groupLocked={correctingScores ? false : (viewedGroupLocked || gameEnded)}
            canClaim={primary && canClaimViewed}
            onClaimGroup={claimGroupMarker}
            onReleaseGroup={iAmViewedMarker && !gameEnded ? releaseGroupMarker : undefined}
            logsForOthers={iAmViewedMarker || iAmOrganizer || !!isAdmin}
            offline={offline}
            onMarkOut={!gameEnded && (iAmOrganizer || isAdmin) ? toggleNoShow : undefined}
          />
          {/* 204.0: this group's Results card, directly under the scorecard — same component as the
              Results tab, header and pair boxes suppressed (the scorecard already names the group). */}
          {/* 212.2: a scramble's leaderboard (or matches) under the card, as the other team formats show theirs */}
          {game.game_type === "scramble" && <ScrambleView game={game} players={players} altShotScores={altShotScores} meKey={user.id} />}
          {/* 212.137 (owner): everyone's card under the scorecard, with "v you" and the head-to-head card a tap away */}
          {game.game_type === "colosseum" && <IndividualLeaderboard game={game} players={players} user={user} />}
          {/* 212.141: the Lowdown's team board under the card (the whole field), as the Colosseum shows its leaderboard */}
          {game.game_type === "lowdown" && <LowdownView game={game} players={players} user={user} />}
          {(game.game_type === "fourball" || game.game_type === "trifecta" || game.game_type === "alt_shot") && (() => {
            const keys = new Set(cardPlayers.map((p) => pkey(p)));
            const mineF = (game.foursomes || []).find((f) => f.a.some((k) => keys.has(k)) || f.b.some((k) => keys.has(k)));
            return mineF ? <FourballView game={game} players={players} user={user} isCreator={game.created_by === user.id} mode="play" altShotScores={altShotScores} onChanged={load} onlyFoursomeId={mineF.id} embedded /> : null;
          })()}
        </>
      ) : (game.game_type === "fourball" || game.game_type === "trifecta" || game.game_type === "alt_shot") && (roomTab === "play" || (roomTab === "setup" && setupTab === "matchups" && game.game_type !== "trifecta")) ? (
        <FourballView
          game={game}
          players={players}
          user={user}
          isCreator={game.created_by === user.id}
          mode={roomTab}
          altShotScores={altShotScores}
          onChanged={load}
        />
      ) : game.game_type === "match" && (roomTab === "play" || (roomTab === "setup" && setupTab === "matchups")) ? (
        <MatchView
          game={game}
          players={players}
          user={user}
          isCreator={game.created_by === user.id}
          mode={roomTab}
          onChanged={load}
        />
      ) : game.game_type === "scramble" && roomTab === "play" ? (
        <ScrambleView game={game} players={players} altShotScores={altShotScores} meKey={user.id} />
      ) : game.game_type === "colosseum" && roomTab === "play" ? (
        <ColosseumResults game={game} players={players} user={user} />
      ) : game.game_type === "lowdown" && roomTab === "play" ? (
        <LowdownResults game={game} players={players} user={user} />
      ) : game.game_type === "skins" && (roomTab === "play" || (roomTab === "setup" && setupTab === "matchups")) ? (
        <SkinsView game={game} players={players} user={user}
          isCreator={game.created_by === user.id} mode={roomTab} onChanged={load} />
      ) : roomTab === "play" ? (
        <>
          {/* Leaderboard */}
          <div style={{ marginTop: 18 }}>
            <Eyebrow>{isStroke ? `STROKE PLAY · ${strokeNet ? "NET" : "GROSS"}` : "LEADERBOARD · NET STABLEFORD"}</Eyebrow>
            {hasFlights ? (
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                {(["flight", "overall"] as const).map((v) => (
                  <button key={v} onClick={() => setFlightView(v)} style={{
                    flex: 1, padding: "7px 0", borderRadius: 8,
                    border: `1px solid ${flightView === v ? C.gold : "rgba(255,255,255,0.25)"}`,
                    background: flightView === v ? C.gold : "transparent",
                    color: flightView === v ? "#06251A" : C.cream, fontWeight: 800, fontSize: 12, cursor: "pointer",
                  }}>{v === "flight" ? "By flight" : "Overall"}</button>
                ))}
              </div>
            ) : null}
            {/* Column header */}
            <div style={{ display: "flex", alignItems: "center", padding: "9px 16px", marginTop: 4, color: C.cream, fontSize: 12, fontWeight: 800, letterSpacing: 0.3, background: C.greenMid, borderRadius: 10 }}>
              <div style={{ width: 20 }}>#</div>
              <div style={{ width: 40 }} />
              <div style={{ flex: 1 }}>Player</div>
              {isStroke ? (<>
                <div style={{ width: 40, textAlign: "center" }}>Thru</div>
                <div style={{ width: 48, textAlign: "center" }}>Gross</div>
                <div style={{ width: 48, textAlign: "center" }}>Par</div>
                <div style={{ width: 50, textAlign: "center" }}>Net</div>
              </>) : (<>
                <div style={{ width: 44, textAlign: "center" }}>Thru</div>
                <div style={{ width: 48, textAlign: "center" }}>Gross</div>
                <div style={{ width: 44, textAlign: "center" }}>O/U</div>
                <div style={{ width: 40, textAlign: "center" }}>Pts</div>
              </>)}
            </div>
            {hasFlights && flightView === "flight" ? (
              <>
                {flightDefs.map((b, bi) => {
                  const inFlight = leaderboard.filter((p) => (p as any).flight === b.key);
                  if (!inFlight.length) return null;
                  return (
                    <div key={b.key} style={{ marginTop: 12 }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "8px 4px 0" }}>
                        <span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 6, background: flightTagColor(b.key) }} />
                        <span style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 700, color: C.cream }}>{b.name}</span>
                        <span style={{ color: C.sage, fontSize: 11 }}>index {flightRangeLabel(flightDefs, bi)} · {inFlight.length} player{inFlight.length === 1 ? "" : "s"}</span>
                      </div>
                      {inFlight.map((p) => renderLeaderRow(p, posWithin(p, inFlight), tiedWithin(p, inFlight), false))}
                    </div>
                  );
                })}
                {(() => {
                  const un = leaderboard.filter((p) => !(p as any).flight);
                  if (!un.length) return null;
                  return (
                    <div style={{ marginTop: 12 }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "8px 4px 0" }}>
                        <span style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 700, color: C.cream }}>Unassigned</span>
                        <span style={{ color: C.sage, fontSize: 11 }}>no flight · {un.length}</span>
                      </div>
                      {un.map((p) => renderLeaderRow(p, posWithin(p, un), tiedWithin(p, un), false))}
                    </div>
                  );
                })()}
              </>
            ) : (
              leaderboard.map((p) => renderLeaderRow(p, posWithin(p, leaderboard), tiedWithin(p, leaderboard), hasFlights))
            )}
            <div style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>
              {isStroke ? `Thru = holes played · Gross = total strokes · Par = ${strokeNet ? "net" : "gross"} vs par · Net = net total. Lowest ${strokeNet ? "net" : "gross"} wins.` : "Gross = total strokes · Thru = holes played · O/U = net Stableford vs par pace (under = green) · Pts = net Stableford points. Ranked by O/U."}
            </div>
          </div>

          {/* Three sixes — a SIDE GAME: each player's own low net across the sixes. It rendered on
              roomTab alone, so it appeared for every format including ones with no individual
              score. In alternate shot both partners hold the SIDE's score after the fan-out, so
              this listed four players with duplicated figures, implying four rounds nobody played.
              Gated on the SHAPE, so a future non-individual format is covered without another edit. */}
          {shapeOf(game).dotBasis !== "alt_shot_side" && segRangesShown.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <Eyebrow>{`${segScheme === "nines" ? "FRONT 9 & BACK 9" : "SIX-HOLE SEGMENTS"} (${isStroke ? "NET SCORE" : "NET STABLEFORD"})`}</Eyebrow>
            <div
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                marginTop: 8,
              }}
            >
              {segLeadersShown.map((s, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    minWidth: 150,
                    background: C.greenLight,
                    borderRadius: 12,
                    padding: 14,
                  }}
                >
                  <div style={{ color: C.sage, fontSize: 12 }}>{s.label}</div>
                  {!s.started ? (
                    <div style={{ color: C.sage, fontSize: 13, marginTop: 6 }}>
                      Not started
                    </div>
                  ) : s.complete ? (
                    <>
                      <div style={{ color: C.cream, fontWeight: 800, marginTop: 6 }}>
                        {s.who.join(", ")}
                      </div>
                      <div style={{ color: C.gold, fontSize: 13 }}>
                        {isStroke ? `${s.val} net` : `${s.val} pts`} {s.who.length > 1 ? "(tie)" : ""}
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ color: C.cream, fontWeight: 800, marginTop: 6 }}>
                        {s.who.join(" & ")}
                        <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase", color: C.green, background: C.sage, borderRadius: 6, padding: "1px 6px", verticalAlign: "middle" }}>
                          {s.who.length > 1 ? "tied" : "leading"}
                        </span>
                      </div>
                      <div style={{ color: C.gold, fontSize: 13 }}>
                        {isStroke ? `${s.val} net` : `${s.val} pts`} · thru hole {s.leaderThru}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
            <SegmentBoard
              cols={segRangesShown.map((r) => r.short)}
              isStroke={isStroke}
              rows={leaderboard.map((p) => {
                const s = segScheme === "sixes" ? segOf(p) : SEG.segValues(p, game, segRangesShown);
                return {
                  name: p.display_name,
                  thru: playerThru(p),
                  segs: s,
                  total: s.reduce((a: number, b: number) => a + b, 0),
                  isMe: p.user_id === user.id,
                };
              })}
            />
          </div>
          )}

          {effectiveGroupId((game as any)?.group_id) === TGC_GROUP_ID && (
            <BettingPanel
              players={players}
              playerPoints={playerPoints}
              playerHoles={playerHoles}
              ended={isEnded}
              game={game}
              user={user}
              canPost={game.created_by === user.id || !!isAdmin}
              onBetStale={onBetStale}
              onToggleBets={toggleBets}
            />
          )}
        </>
      ) : null}

      {/* My card. In group scoring EVERYONE sees their own card here; when someone else
          keeps my gross score it's shown view-only ("kept by X") while my putts / fairways
          / sand / penalties stay editable (they save through the stats chokepoint). The
          group scorer and self-scorers get a fully-editable card. */}
      {/* 212.41 (owner, Oct 25): no personal scorecard in a format where you don't play your own ball — scramble
          (the team's ball) and alternate shot (the pair's). One rule, lib/round-rules countsForIndividualStats; a shamble
          (best drive, then your own ball) would keep it. Scramble used to show an empty card here. */}
      {roomTab === "play" && me && countsForIndividualStats(game.game_type) && (() => {
        const myScoreLocked = !isEnded && markerOwnsMyRowRef.current;
        const mk = myScoreLocked
          ? ((teeGroupsInUse && myRow?.tee_group != null)
              ? players.find((p) => p.tee_group === myRow.tee_group && p.is_marker)
              : players.find((p) => p.user_id === game.marker_user_id))
          : null;
        const mkName = mk?.display_name || "the scorer";
        return (
        <div style={{ marginTop: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Eyebrow>{isEnded ? "YOUR FINAL SCORES" : myScoreLocked ? "YOUR CARD" : "ENTER YOUR SCORES"}</Eyebrow>
            <div style={{ flex: 1 }} />
            {!isEnded && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: C.sage, fontSize: 11 }}>
                <span style={{ width: 7, height: 7, borderRadius: 999, background: "#5BD08A", display: "inline-block" }} />
                Live
              </span>
            )}
            <button style={{ ...btn(false), fontSize: 12, padding: "6px 12px" }} onClick={load}>⟳ Refresh</button>
          </div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>
            {isEnded
              ? "This game has ended — scores are locked in."
              : myScoreLocked
                ? `${mkName} keeps the group's score, so your gross is view-only (🔒). Tap any hole to add your own putts, fairways, sand and penalties — they save instantly.`
                : "Tap a hole and pick your strokes — it saves instantly. Others' scores update automatically; ⟳ Refresh forces it."}
          </div>
          <ScoreEntryCard
            allowancePct={game.allowance_pct}
            readOnly={!primary}
            holes={(() => {
              // In match play, dots reflect the RELATIVE allowance (strokes given/received
              // vs. the opponent), not full course handicap. Stroke-play uses full allocation.
              let matchAllow: number | null = null;
              let oppAllow: number | null = null; // opponent's allowance — used to show holes I GIVE
              if (game.game_type === "match") {
                const pr = game.pairings.find((p) => p.a === myKey || p.b === myKey);
                if (pr) {
                  const oppId = pr.a === myKey ? pr.b : pr.a;
                  const oppP = players.find((p) => pkey(p) === oppId);
                  const allowPair = matchAllowance(chBasis(me, game.course_par, game.holes_meta?.length), oppP ? chBasis(oppP, game.course_par, game.holes_meta?.length) : null, game.allowance_pct ?? 100);
                  matchAllow = allowPair.a;
                  oppAllow = allowPair.b;
                }
              }
              const alloc = allocateStrokes(
                game.holes_meta.map((m) => ({
                  hole_number: m.n,
                  stroke_index: m.si,
                })),
                applyAllowance(chBasis(me, game.course_par, game.holes_meta?.length), game.allowance_pct ?? 100),
              );
              return game.holes_meta.map((m, i) => ({
                n: m.n,
                par: m.par,
                si: m.si,
                yards: courseTees.find((t) => t.name === me.tee_name)?.yardages?.[i] ?? m.yards ?? null,
                strokes: me.scores?.[i] ?? null,
                putts: me.putts?.[i] ?? null,
                fairway: me.fairways?.[i] ?? null,
                penalties: me.penalties?.[i] ?? null,
                sand: me.sand?.[i] ?? null,
                // ONE source for every dot drawn on this card: lib/game-shape.strokeSets returns each
                // basis in play with a written label. A Trifecta has three (your single off your
                // opponent, the team leg off the foursome low, your course handicap); before 185.0
                // the singles basis was drawn nowhere even though it decides two of the three points.
                sets: strokeSets(game, me, m.si, players),
                recv: dotStrokes(game, me, m.si, players),
                indRecv: fullStrokes(game, me, m.si),
                // If I receive none but my opponent does, show the holes where I give a stroke.
                gives: game.game_type === "match" && (matchAllow ?? 0) === 0 && oppAllow != null
                  ? matchStrokesFor(oppAllow, m.si, game.holes_meta.map((x: any) => ({ hole_number: x.n, stroke_index: x.si })))
                  : 0,
              }));
            })()}
            hasHandicap={hasCourseHandicap(me, game.course_par)}
            opponents={opponentCards(game, me, players)}   /* 212.202: only for a player with two opponents */
            showIndivDots={shapeOf(game).dotBasis !== "absolute"}
            matchStrokeLabel={game.game_type === "fourball" ? "Four-Ball" : game.game_type === "trifecta" ? "Trifecta" : "match"}
            matchMode={game.game_type === "match"}
            uncap={game.game_type === "stroke"}
            showSixes={effectiveGroupId((game as any).group_id) === TGC_GROUP_ID}
            strokeSixes={game.game_type === "stroke"}
            scoreLocked={myScoreLocked}
            lockedByName={mkName}
            onSet={(i, patch) => { if (!isEnded) setMyHole(i, patch); }}
            savingHole={savingHole}
            showPenalties={true}
            opp={(() => {
              if (game.game_type !== "match") return undefined;
              const pr = game.pairings.find((p) => p.a === myKey || p.b === myKey);
              if (!pr) return undefined;
              const oppId = pr.a === myKey ? pr.b : pr.a;
              const oppP = players.find((p) => pkey(p) === oppId);
              return oppP?.scores || undefined;
            })()}
            oppLabel={(() => {
              if (game.game_type !== "match") return undefined;
              const pr = game.pairings.find((p) => p.a === myKey || p.b === myKey);
              if (!pr) return undefined;
              const oppId = pr.a === myKey ? pr.b : pr.a;
              const oppP = players.find((p) => pkey(p) === oppId);
              return shortNamer(players)(oppP, "Opp");
            })()}
            matchRun={(() => {
              if (game.game_type === "match") {
                const pr = game.pairings.find((p) => p.a === myKey || p.b === myKey);
                if (!pr) return undefined;
                const oppId = pr.a === myKey ? pr.b : pr.a;
                const oppP = players.find((p) => pkey(p) === oppId);
                if (!oppP) return undefined;
                // Compute from MY perspective: me = A.
                const prog = matchProgress(resultHoles(game, [me, oppP], players),   // 212.149: our start hole sets play order
                  me.scores || [],
                  oppP.scores || [],
                  chBasis(me, game.course_par, game.holes_meta?.length),
                  chBasis(oppP, game.course_par, game.holes_meta?.length),
                  game.allowance_pct ?? 100,
                );
                return prog.map((lead) => matchLeadLabel(lead));
              }
              if (game.game_type === "fourball" && Array.isArray(game.foursomes)) {
                // Four-ball has no singles: the player's match IS the team best-ball,
                // from MY team's perspective.
                const f = game.foursomes.find((x: any) => (x.a || []).includes(myKey) || (x.b || []).includes(myKey));
                if (!f || !f.a?.length || !f.b?.length) return undefined;
                const onA = f.a.includes(myKey);
                const myIds = onA ? f.a : f.b;
                const oppIds = onA ? f.b : f.a;
                const members = [...f.a, ...f.b].map((uid: string) => {
                  const p = players.find((pp) => pkey(pp) === uid);
                  return { id: uid, gross: p?.scores || [], ch: p ? chBasis(p, game.course_par, game.holes_meta?.length) : null, noShow: !!p?.no_show || !!p?.plays_along };
                });
                const prog = fourballProgress(resultHoles(game, [...f.a, ...f.b].map((uid: string) => players.find((pp) => pkey(pp) === uid))), members, myIds, oppIds, game.allowance_pct ?? 100, game.team_score_mode === "aggregate" ? "aggregate" : "best_ball");
                return prog.map((lead) => matchLeadLabel(lead));
              }
              if (game.game_type === "trifecta" && Array.isArray(game.foursomes)) {
                // Trifecta: the card tracks the player's OWN singles match vs their
                // direct opponent, using the same foursome group-low nets that
                // computeTrifecta (the Results page) uses — so the running number
                // matches exactly, instead of showing the team best-ball position.
                const f = game.foursomes.find((x: any) => (x.a || []).includes(myKey) || (x.b || []).includes(myKey));
                if (!f || !f.a?.length || !f.b?.length) return undefined;
                const members = [...f.a, ...f.b].map((uid: string) => {
                  const p = players.find((pp) => pkey(pp) === uid);
                  return { id: uid, gross: p?.scores || [], ch: p ? chBasis(p, game.course_par, game.holes_meta?.length) : null, noShow: !!p?.no_show || !!p?.plays_along };
                });
                // Same engine call as Results (scoring-views) and the Cup tally (competition.ts). Until 183.0 a
                // second per-hole path existed and the card fell into it, disagreeing with Results from the 14th
                // on (Architects, Jul 5 2026 — lib/trifecta-card-scoring.test.ts). One rule now.
                const res = computeTrifecta(resultHoles(game, [...f.a, ...f.b].map((uid: string) => players.find((pp) => pkey(pp) === uid))), members, f.a, f.b, game.allowance_pct ?? 100, game.team_score_mode === "aggregate" ? "aggregate" : "best_ball", !!(f as any).swap);
                const mine = res.contests.find((c) => c.kind === "single" && (c.aIds[0] === myKey || c.bIds[0] === myKey));
                if (!mine) return undefined;
                const iAmA = mine.aIds[0] === myKey;
                return mine.perHole.map((h) => {
                  if (h.aNet == null || h.bNet == null) return matchLeadLabel(null);
                  return matchLeadLabel(iAmA ? h.aRun - h.bRun : h.bRun - h.aRun);
                });
              }
              return undefined;
            })()}
          />
          <MyStatsLine me={me} holes={playerHoles(me)} />
        </div>
        );
      })()}
      {!me && (
        <div
          style={{
            background: C.greenLight,
            borderRadius: 12,
            padding: 18,
            marginTop: 18,
            color: C.sage,
          }}
        >
          You're viewing this game but haven't joined it as a player yet.
          Re-open it from the Games list with the share code to join and enter
          scores.
        </div>
      )}
      {roomTab === "play" && me && countsForIndividualStats(game.game_type) && (me.scores || []).some((s: any) => s != null && s > 0) && (
        <button onClick={() => setShareCard(true)} style={{ ...btn(false), width: "100%", marginTop: 18, fontSize: 13, padding: "10px 0" }}>📤 Share my scorecard</button>
      )}
      {roomTab === "play" && players.some((p: any) => (p.scores || []).some((s: any) => s != null && s > 0)) && (
        <button onClick={() => setShareGame(true)} style={{ ...btn(false), width: "100%", marginTop: 10, fontSize: 13, padding: "10px 0" }}>📋 Share group card to chat</button>
      )}
      {shareCard && me && <ShareScorecardModal game={game} player={me} onClose={() => setShareCard(false)} />}
      {shareGame && <ShareGameModal game={game} players={players} courseTees={courseTees} onClose={() => setShareGame(false)} />}
    </div>
  );
}

function MyStatsLine({ me, holes }: { me: Player; holes: Hole[] }) {
  const withPutts = holes.filter((h) => h.putts != null);
  const fwHoles = holes.filter((h) => h.par >= 4 && h.fairway != null);
  const { totalPutts, girHit, fwHit, fwLeft, fwRight } = roundStats(holes);
  return (
    <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>
      Your round: {totalPutts} putts
      {withPutts.length
        ? ` (${(totalPutts / withPutts.length).toFixed(1)}/hole)`
        : ""}
      {" · "}GIR{" "}
      {withPutts.length
        ? `${girHit}/${withPutts.length} (${Math.round((100 * girHit) / withPutts.length)}%)`
        : "—"}
      {" · "}Fairways{" "}
      {fwHoles.length
        ? `${fwHit}/${fwHoles.length} (${Math.round((100 * fwHit) / fwHoles.length)}%)${fwLeft || fwRight ? ` · ${fwLeft}L ${fwRight}R` : ""}`
        : "—"}
    </div>
  );
}

// ---------------- Match play view ----------------
