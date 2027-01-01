"use client";
import { inferTerms, readTerms, sameNets, type BetTerms, type MemberNets } from "@/lib/bet-terms";
import { TeeOutLine } from "@/components/game/group-times";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { must, mustAll, quiet } from "@/lib/db-read";
import { TeeOptions } from "@/components/tee-picker";
import { noSplit } from "@/lib/no-split";
import { gameTeeOptions } from "@/lib/game-tee-options";
import { ScrambleSettings, type ScramblePatch } from "@/components/game/scramble-settings";
import { LowdownSettings } from "@/components/game/lowdown-settings";
import { lowdownCountOf, lowdownModeOf, lowdownDefaultAllowance, isCupLowdown, lowdownPoolSize, lowdownTeamsOf } from "@/lib/lowdown";
import { byName } from "@/lib/names";
import { rpcAll } from "@/lib/fetch-all";
import { TeamColourDot } from "@/components/team-colour-dot";
import { shortNamer } from "@/lib/short-names";
import { createLatestSaver } from "@/lib/latest-saver";
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { FormatPicker, AllowancePicker } from "@/components/game/format-picker";
import type { GameType } from "@/lib/game-shape";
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
  mergeBackupRow,
} from "@/lib/golf";
import { pkey, chBasis, shapeOf, dotStrokes, fullStrokes, courseHandicapOf, hasCourseHandicap } from "@/lib/game-shape";
import { decideSetupChange, type SetupAction } from "@/lib/game-setup-policy";
import { randomTeeGroups, type GPlayer } from "@/lib/grouping";
import { notifyError } from "@/components/toast";
import { buildLegs, legResult, teamTally, fmtPt, legPoints, DEFAULT_LEG_CONFIG } from "@/lib/legs";
import type { LegConfig, Leg } from "@/lib/legs";
import { loadCoursesForGroup, courseLabel, type CourseTee } from "@/lib/courses";
import { loadSetupDraft, saveSetupDraft, clearSetupDraft, draftHasProgress, draftAgeLabel, type SetupDraft } from "@/lib/setup-draft";
import { autoSplitFlights, flightForIndex, flightRangeLabel, type FlightBand } from "@/lib/flights";

// Every game_players INSERT must set these NOT-NULL columns explicitly rather than
// leaning on the DB default. A drifted default (0059's `if not exists` skipped it)
// once caused a NOT-NULL violation on `bets`; these columns carry the same risk.
const GP_STATE_DEFAULTS = { penalties: [] as unknown[], sand: [] as unknown[], is_marker: false, group_locked: false };
import { logActivity } from "@/lib/activity";
import { saveActiveGame, loadActiveGame, clearActiveGame, saveGameScores, loadGameScores, clearGameScores, clearAllGameScores, saveGameSnapshot, loadGameSnapshot, saveSyncedWatermark, loadSyncedWatermark, clearSyncedWatermark, rowPendingHoles } from "@/lib/draft";
import { changedCols, pickCols } from "@/lib/sync-cols";
import {
  btn,
  inputStyle,
  Eyebrow,
  NumPicker,
  ScoreEntryCard,
  HoleScoreModal,
  ShortDateInput,
  Avatar,
} from "@/components/ui";
import type { Game, Player } from "@/lib/game-types";
import { ReplacePlayer, type ReplaceSetup } from "@/components/game/replace-player";
import { parseIndex, typingIndex } from "@/lib/typed-for-game";
import { handicapRefresh as compareWithClub, indexText, playerHandicapNote, refreshBlocked } from "@/lib/handicap-refresh";
import { RefreshHandicaps, type RefreshHandicapsProps } from "@/components/game/refresh-handicaps";
import { teamAccent, teamColour, TEAM_COLOR_BY_NAME, nameColour, TEAM_PALETTE } from "@/lib/game-colors";
import { FormatFamilySelector, type FormatFamily } from "@/components/game/setup/format-family-selector";
import { MatchLengthPicker } from "@/components/game/match-length-picker";
import { NineHandicapHelp } from "@/components/nine-handicap";
import { matchLengthFromHoles, type MatchLength } from "@/lib/match-length";

const supabase = createClient();

export type OrganizerPanelProps = {
  game: Game;
  players: Player[];
  user: any;
  onOverride: (p: Player, idx: number | null) => Promise<void>;
  courseTees: CourseTee[];
  onSetTee: (p: Player, teeName: string) => Promise<void>;
  /** Manual course handicap for this game. null clears it and returns the player to derived. */
  onSetManualHandicap?: (p: Player, value: number | null) => Promise<void>;
  /** 212.197: "Refresh handicaps from the club" (components/game/refresh-handicaps) */
  handicapRefresh?: Pick<RefreshHandicapsProps, "clubIndexes" | "onLoad" | "onApply">;
  onRemove: (p: Player) => Promise<void>;
  /** 212.199: Replace — someone else takes this player's place, before the first score */
  replace?: ReplaceSetup;
  onToggleNoShow: (p: Player) => Promise<void>;
  /** 212.186: plays along — keeps their card, counts for nothing */
  onTogglePlaysAlong?: (p: Player) => Promise<void>;
  onSetTeam: (p: Player, team: string | null) => Promise<void>;
  /** Balanced teams by playing handicap (203.0); returns what changed, or null if cancelled/unavailable. */
  onBalanceTeams?: () => Promise<{ changed: number; summary: string; unrated: string[] } | null>;
  /** STAGING only (204.2): randomised scores through hole N for every player. */
  onAutoScore?: (through: number) => Promise<string>;
  onRenameTeams?: (names: [string, string]) => Promise<void>;
  onSetTeamColours?: (colors: [string | null, string | null]) => void | Promise<void>;
  onRename: (name: string) => Promise<void>;
  onDelete: () => Promise<void>;
  canDelete?: boolean;
  deleteRestriction?: string;
  onEnd: () => Promise<void>;
  onReopen: () => Promise<void>;
  onReset: () => Promise<void>;
  onShare: (on: boolean) => Promise<void>;
  section?: "players" | "teams" | "format";
  eligibleMembers?: { id: string; display_name: string; handicap_index: number | null }[];
  /** 212.207: said Out on the game's tee time, so not offered above */ teeOutNames?: string[];
  onAddMember?: (m: { id: string; display_name: string; handicap_index: number | null }) => Promise<void>;
  onAddGuest?: (name: string, hcp: number, sponsor: string) => Promise<void>;
  onSetAllowance?: (pct: number) => Promise<void>;
  onSetFormat?: (f: GameType) => Promise<void>;
  /** 211.7: a scramble's own settings (Setup → Format); clearTeams when the change no longer fits the teams. */
  onSetScrambleSettings?: (patch: ScramblePatch, clearTeams: boolean) => Promise<void>;
  /** 212.141: a Lowdown's settings (Setup → Format) — scores that count, rotation, team size — and the allowance that follows. */
  onSetLowdownSettings?: (patch: { lowdown_count?: number; lowdown_rotation?: boolean; lowdown_team_size?: number; allowance_pct?: number; lowdown_mode?: "stroke" | "match" }) => Promise<void>;
  courseHoles?: { n?: number | null; hole_number?: number | null; par?: number | null; si?: number | null }[];
  onSetMatchLength?: (length: MatchLength) => Promise<void>;
  onSetTeamScoreMode?: (m: "best_ball" | "aggregate") => Promise<void>;
  onSetSkinsMode?: (m: "carryover" | "split") => Promise<void>;
  onSetSkinsStyle?: (s: "individual" | "team_11" | "team_2v2") => Promise<void>;
  onSetMatchTeam?: (on: boolean) => Promise<void>;
  anyScores?: boolean;
  /** 212.43: shown inside the one-step Create flow — no "Organizer · Manage game" header or Hide button. */
  inCreate?: boolean;
};

export function OrganizerPanel({
  game,
  players,
  user,
  onOverride,
  courseTees,
  onSetTee,
  onSetManualHandicap, handicapRefresh,
  onRemove, replace,
  onToggleNoShow,
  onTogglePlaysAlong,
  onSetTeam,
  onBalanceTeams,
  onAutoScore,
  onRenameTeams,
  onSetTeamColours,
  section = "players",
  eligibleMembers = [], teeOutNames = [],
  onAddMember,
  onAddGuest,
  onSetAllowance,
  onSetFormat,
  onSetScrambleSettings,
  onSetLowdownSettings,
  courseHoles = [],
  onSetMatchLength,
  onSetTeamScoreMode,
  onSetSkinsMode,
  onSetSkinsStyle,
  onSetMatchTeam,
  anyScores = false,
  inCreate = false,
}: OrganizerPanelProps) {
  // Compact control padding, defined ONCE. Every small input and button in this panel shares it, so
  // the manual-handicap field lines up with the handicap field beside it by construction rather
  // than by two places happening to carry the same literal.
  const COMPACT = { padding: "6px 8px" } as const;
  const [balancing, setBalancing] = useState(false);
  const [autoThrough, setAutoThrough] = useState(9);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  const [balanceMsg, setBalanceMsg] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [manualEdits, setManualEdits] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const [addGuestName, setAddGuestName] = useState("");
  const [addGuestHcp, setAddGuestHcp] = useState("");
  const [addGuestSponsor, setAddGuestSponsor] = useState(""); // sponsor user id; "" -> current user
  const [teamNameEdits, setTeamNameEdits] = useState<[string, string]>([game.teams?.[0]?.name || "Team 1", game.teams?.[1]?.name || "Team 2"]);
  // Team names save themselves (203.2): on blur, and 700ms after the last keystroke. The former
  // "Save names" button was redundant and, after a reload of the game (balance, load()), its
  // enabled/disabled check compared stale edits with fresh names and appeared to do nothing.
  const [teamNameStatus, setTeamNameStatus] = useState<string | null>(null);
  const teamNameTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedTeamNames = React.useRef<[string, string]>([game.teams?.[0]?.name || "Team 1", game.teams?.[1]?.name || "Team 2"]);
  useEffect(() => {
    // Keep the boxes in step with the game when it reloads under us (balance, another device).
    const fresh: [string, string] = [game.teams?.[0]?.name || "Team 1", game.teams?.[1]?.name || "Team 2"];
    if (fresh[0] !== savedTeamNames.current[0] || fresh[1] !== savedTeamNames.current[1]) { savedTeamNames.current = fresh; setTeamNameEdits(fresh); }
  }, [game.teams]);
  // 206.1 (review finding 9): one save in flight; the newest names always win; "Saved" only when
  // what was saved is what was last typed (lib/latest-saver).
  const renameRef = React.useRef(onRenameTeams);
  renameRef.current = onRenameTeams;
  const nameSaver = React.useMemo(() => createLatestSaver<[string, string]>(
    async (names) => { if (!renameRef.current) return; await renameRef.current(names); savedTeamNames.current = names; },
    (st) => {
      if (st.status === "saving") setTeamNameStatus("Saving…");
      else if (st.status === "saved") { setTeamNameStatus("Saved"); setTimeout(() => setTeamNameStatus((cur) => (cur === "Saved" ? null : cur)), 1500); }
      else if (st.status === "error") setTeamNameStatus(`Couldn't save: ${st.error || "try again"}`);
    },
    undefined,
    (names) => names[0] === savedTeamNames.current[0] && names[1] === savedTeamNames.current[1],
  ), []);
  const commitTeamNames = async (edits: [string, string]) => {
    if (!onRenameTeams) return;
    const names: [string, string] = [edits[0].trim() || "Team 1", edits[1].trim() || "Team 2"];
    // No "already saved" shortcut here (206.2): the queue decides, so a reversal made while a save
    // is in flight is still sent.
    await nameSaver.request(names);
  };
  const editTeamName = (i: 0 | 1, value: string) => {
    setTeamNameEdits((prev) => { const next: [string, string] = [...prev] as [string, string]; next[i] = value; if (teamNameTimer.current) clearTimeout(teamNameTimer.current); teamNameTimer.current = setTimeout(() => { void commitTeamNames(next); }, 700); return next; });
  };
  // (206.1: the unconditional reset that stood here overwrote names typed since the last save
  // whenever the game reloaded; the effect above already follows genuine outside changes.)
  const currentFormatFamily: FormatFamily =
    game.game_type === "match" || game.game_type === "colosseum" || game.game_type === "fourball" || game.game_type === "trifecta" ||
    (game.game_type === "skins" && shapeOf(game).skinsStyle === "team_2v2")
      ? "match"
      : "stroke";
  const [manageFormatFamily, setManageFormatFamily] = useState<FormatFamily>(currentFormatFamily);
  useEffect(() => { setManageFormatFamily(currentFormatFamily); }, [currentFormatFamily]);
  // Setup rosters use a deliberate, stable alphabetical order. Never rely on PostgreSQL
  // return order: updating a row can change its physical tuple position and otherwise make
  // that player appear to jump in the UI after a tee/handicap/team edit.
  const orderedPlayers = useMemo(() => [...players].sort((a, b) => byName(a, b) || a.id.localeCompare(b.id)), [players]);   // 212.48: the shared name rule
  // Members already in this game can sponsor a walk-up guest (keeps them together when grouping).
  const gameMembers = orderedPlayers.filter((p) => !p.is_guest && p.user_id && !p.no_show).map((p) => ({ id: p.user_id as string, name: p.display_name }));
  const guestHost = gameMembers.some((m) => m.id === addGuestSponsor) ? addGuestSponsor : gameMembers.some((m) => m.id === user.id) || !gameMembers.length ? user.id : gameMembers[0].id;   // 212.221: an organizer who isn't playing isn't the host


  // 212.209: under each name, what the club has now — or that this one was set for this game
  const clubNotes = useMemo(() => new Map(handicapRefresh?.clubIndexes && !refreshBlocked(game, players) ? compareWithClub(game, players, handicapRefresh.clubIndexes).changes.map((c) => [c.id, playerHandicapNote(c)!] as const) : []), [game, players, handicapRefresh?.clubIndexes]);
  const withHcp = players.filter((p) => hasCourseHandicap(p, game.course_par)).length;
  const allSet = players.length > 0 && withHcp === players.length;

  const teams = Array.isArray(game.teams) ? game.teams : [];
  // Tee choice is a player-level setting and must not depend on yardage availability.
  // Merge the course library tees with tee snapshots already stored on game_players so
  // the organizer keeps a usable selector even if the course link/library lookup is stale.
  const teeOptions = useMemo(() => gameTeeOptions(courseTees, players, game.course_par), [courseTees, players, game.course_par]);
  const groupOptions = Array.from({ length: Math.max(1, Math.ceil(players.length / 4) + 1) }, (_, i) => i + 1);
  const teeGroups = Array.from(new Set(players.map((p) => p.tee_group).filter((g): g is number => g != null))).sort((a, b) => a - b);
  const teamLabel = (key: string | null | undefined) => teams.find((t) => t.key === key)?.name || "No team";

  // One policy owns every setup transition. UI state mirrors the same decision
  // the mutation handler will enforce, so disabled controls and writes cannot drift.
  // Free-text allowance, seeded from the game so the field opens showing the current value
  // rather than blank. Kept local: it is editor state, not game state, until committed.
  const [replacing, setReplacing] = React.useState<string | null>(null);   // 212.199: a player row id
  const [allowanceText, setAllowanceText] = React.useState(String(game.allowance_pct ?? 100));
  const policy = (action: SetupAction) => decideSetupChange({ game, players, action });
  const blocked = (action: SetupAction) => policy(action).decision === "block";
  const reasonFor = (action: SetupAction) => { const d = policy(action); return d.decision === "block" ? d.reason : undefined; };

  const save = async (p: Player) => {
    const raw = edits[p.id];
    if (raw === undefined) return;
    const idx = parseIndex(raw);
    if (Number.isNaN(idx)) return;
    setSavingId(p.id);
    await onOverride(p, idx);
    setSavingId(null);
  };

  return (
    <div
      style={{
        background: C.greenLight,
        borderRadius: 14,
        padding: 16,
        marginTop: 16,
      }}
    >
      {inCreate ? null : (
      <div style={{ display: "flex", alignItems: "center" }}>
        <Eyebrow>★ ORGANIZER · MANAGE GAME</Eyebrow>
        <div style={{ flex: 1 }} />
        <button
          style={{ ...btn(false), fontSize: 12 }}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide" : "Show"}
        </button>
      </div>
      )}
      <div
        style={{
          color: allSet ? C.cream : C.gold,
          fontSize: 13,
          marginTop: 8,
          fontWeight: 700,
        }}
      >
        {players.length} player{players.length === 1 ? "" : "s"} in game ·{" "}
        {withHcp}/{players.length} have a handicap set
        {allSet ? " ✓ everyone's ready" : ""}
      </div>

      {open && (
        <div style={{ marginTop: 10 }}>
          {/* Unified player setup */}
          {anyScores && section !== "format" && (
            <div style={{ background: "rgba(201,162,39,.12)", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "9px 11px", color: C.cream, fontSize: 11.5, lineHeight: 1.45, marginTop: 10 }}>
              {section === "teams"
                ? "Scoring is in progress. A player who already has a score is locked to their current team."
                : "Scoring is in progress. Handicap and tee corrections are allowed with confirmation; scored players cannot be removed from the game."}
            </div>
          )}
          <div style={{ marginTop: 12, display: section === "format" ? "none" : undefined }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <Eyebrow>{section === "teams" ? "ASSIGN TEAMS" : "PLAYERS · HANDICAPS · TEES"}</Eyebrow>
              <div style={{ flex: 1 }} />
              <span style={{ color: C.sage, fontSize: 11 }}>
                {section === "teams" ? "Tap a team to assign each player." : "Set each player's handicap and tee."}
              </span>
            </div>
            {section === "players" && handicapRefresh ? <RefreshHandicaps game={game} players={players} {...handicapRefresh} /> : null}
            {section === "players" && handicapRefresh && game.status !== "ended" ? <div data-game-handicap-hint style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginBottom: 12 }}>A handicap you type here is for this game only. It never changes the player’s profile.</div> : null}
            {section !== "teams" && onAutoScore && (
              <div style={{ background: C.greenMid, border: `2px solid ${C.gold}`, borderRadius: 12, padding: "13px 16px", marginBottom: 10 }}>
                <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>APP TESTING · AUTO-SCORE</div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
                  <label style={{ color: C.cream, fontSize: 12 }}>Through hole <input type="number" min={1} max={18} value={autoThrough} onChange={(e) => setAutoThrough(Math.max(1, Math.min(18, Number(e.target.value) || 1)))} style={{ ...inputStyle, width: 64, marginLeft: 6 }} /></label>
                  <button style={{ ...btn(true), fontSize: 12, opacity: autoBusy ? 0.6 : 1 }} disabled={autoBusy}
                    onClick={async () => { setAutoBusy(true); setAutoMsg(null); try { setAutoMsg(await onAutoScore(autoThrough)); } catch (e: any) { setAutoMsg(`Couldn't auto-score: ${e?.message || "try again"}`); } finally { setAutoBusy(false); } }}>
                    {autoBusy ? "Scoring…" : "🎲 Random scores for everyone"}
                  </button>
                  <span style={{ color: C.sage, fontSize: 11, flex: 1, minWidth: 160 }}>Fills holes 1–{autoThrough} with random scores for every player, 2 under to 2 over net par on each hole, and putts, fairways, bunkers and penalties to match (anything already entered is kept). Only in the App Testing club.</span>
                </div>
                {autoMsg ? <div style={{ color: C.cream, fontSize: 12, marginTop: 8 }}>{autoMsg}</div> : null}
              </div>
            )}
            {section === "teams" && onBalanceTeams && teams.length >= 2 && (
              <div style={{ background: C.greenLight, borderRadius: 12, padding: "13px 16px", marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <button style={{ ...btn(true), fontSize: 12, opacity: balancing ? 0.6 : 1 }} disabled={balancing}
                    onClick={async () => { setBalancing(true); setBalanceMsg(null); try { const r = await onBalanceTeams(); if (r) setBalanceMsg(r.unrated.length ? `Set a course handicap for ${r.unrated.join(", ")} first (Players tab), then balance.` : r.changed === 0 ? `Already balanced: ${r.summary}.` : r.summary); } finally { setBalancing(false); } }}>
                    {balancing ? "Balancing…" : "⚖️ Balance by handicap"}
                  </button>
                  <span style={{ color: C.sage, fontSize: 11, flex: 1, minWidth: 160 }}>Splits the field by playing handicap so the sides add up evenly; every player needs a course handicap first; players with scores stay put.</span>
                </div>
                {balanceMsg ? <div style={{ color: C.cream, fontSize: 12, marginTop: 8 }}>{balanceMsg}</div> : null}
              </div>
            )}
            {replace && replacing && players.some((x) => x.id === replacing) ? <ReplacePlayer key={replacing} game={game} players={players} player={players.find((x) => x.id === replacing)!} setup={replace} onClose={() => setReplacing(null)} /> : null}
            {orderedPlayers.map((p) => {
              const raw = edits[p.id] ?? (p.handicap_index != null ? (p.handicap_index < 0 ? indexText(p.handicap_index) : String(p.handicap_index)) : "");
              return (
                <div
                  key={p.id}
                  style={{
                    background: C.greenLight,
                    borderRadius: 12,
                    padding: 12,
                    marginTop: 10,
                    border: `1px solid ${C.borderCard}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar src={p.avatar_url} name={p.display_name} size={48} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                      <div style={{ color: C.cream, fontWeight: 800, fontSize: 15, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {noSplit(p.display_name, p.user_id === game.created_by ? " (organizer)" : null)}
                      </div>
                      {p.is_guest ? <span style={{ color: C.gold, fontSize: 11, fontWeight: 800 }}>guest</span> : null}
                    </div>
                    <div style={{ color: C.sage, fontSize: 12 }}>
                      {courseHandicapOf(p, game.course_par, game.holes_meta?.length) != null
                        ? `course handicap ${courseHandicapOf(p, game.course_par, game.holes_meta?.length)} · plays ${applyAllowance(chBasis(p, game.course_par, game.holes_meta?.length), game.allowance_pct ?? 100)}${(game.allowance_pct ?? 100) !== 100 ? ` (${game.allowance_pct}%)` : ""}`
                        : "no handicap yet"}
                      {p.tee_name ? ` · ${p.tee_name}` : ""}
                    </div>
                    {section === "players" ? <NineHandicapHelp players={[p]} coursePar={game.course_par} holes={game.holes_meta} allowance={game.allowance_pct} /> : null}
                    {section === "players" && clubNotes.get(p.id) ? <div data-club-note={p.display_name} style={{ color: clubNotes.get(p.id)!.late ? "#E4CF86" : C.sage, fontSize: 12, marginTop: 2 }}>{clubNotes.get(p.id)!.text}</div> : null}
                  </div>
                  </div>

                  {section === "players" ? (
                  <>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(132px, 1fr))", gap: 10, marginTop: 12 }}>
                    <div>
                      <label style={{ color: C.sage, fontSize: 11 }}>Handicap</label>
                    <div style={{ display: "flex", gap: 5, marginTop: 2 }}>
                      <input
                        inputMode="decimal"
                        value={raw}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (typingIndex.test(v)) setEdits((m) => ({ ...m, [p.id]: v }));
                        }}
                        style={{ ...inputStyle, ...COMPACT, width: 58, textAlign: "center" }}
                      />
                      <button
                        style={{ ...btn(true), ...COMPACT, fontSize: 11, opacity: savingId === p.id ? 0.5 : 1 }}
                        disabled={savingId === p.id || blocked({ type: "set_handicap", player: p })}
                        title={reasonFor({ type: "set_handicap", player: p })}
                        onClick={() => save(p)}
                      >
                        Set
                      </button>
                    </div>
                  </div>

                  {onSetManualHandicap ? (() => {
                    // Labelled with the game's OWN hole count. A manual figure is the course handicap
                    // FOR this many holes and is used as given — not halved for a nine — so an 18-hole
                    // number typed into a nine-hole game is wrong by a factor of two and looks entirely
                    // plausible in the result. The label is the only thing standing between the two.
                    const holes = game.holes_meta?.length === 9 ? 9 : 18;
                    const isManual = (p as { course_handicap_source?: string | null }).course_handicap_source === "manual";
                    const derivedCh = Math.round(chBasis({ ...p, course_handicap_source: "derived" } as never, game.course_par, game.holes_meta?.length));
                    const key = `manual:${p.id}`;
                    const rawManual = manualEdits[key] ?? (isManual && p.course_handicap != null ? String(p.course_handicap) : "");
                    const act = { type: "set_manual_handicap" as const, playerName: p.display_name, value: rawManual === "" ? null : Number(rawManual), holes };
                    return (
                      <div>
                        <label style={{ color: C.sage, fontSize: 11 }}>{holes}-hole course handicap</label>
                        <div style={{ display: "flex", gap: 5, marginTop: 2 }}>
                          <input
                            inputMode="decimal"
                            placeholder={String(derivedCh)}
                            value={rawManual}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === "" || /^-?\d*\.?\d*$/.test(v)) setManualEdits((m) => ({ ...m, [key]: v }));
                            }}
                            style={{ ...inputStyle, ...COMPACT, width: 58, textAlign: "center" }}
                          />
                          <button
                            style={{ ...btn(true), ...COMPACT, fontSize: 11 }}
                            disabled={blocked(act)}
                            title={reasonFor(act)}
                            onClick={async () => {
                              await onSetManualHandicap(p, rawManual === "" ? null : Number(rawManual));
                              setManualEdits((m) => { const c = { ...m }; delete c[key]; return c; });
                            }}
                          >
                            {rawManual === "" ? "Clear" : "Set"}
                          </button>
                        </div>
                        <div style={{ color: isManual ? C.gold : C.sage, fontSize: 11, marginTop: 3 }}>
                          {isManual
                            ? `Manual course handicap: applied as entered for this ${holes}-hole game.${holes === 9 ? " It will not be halved." : ""} Format allowance: ${game.allowance_pct ?? 100}%.`
                            : `Derived: ${derivedCh}. A manual entry applies as entered for ${holes} holes${holes === 9 ? "; it will not be halved" : ""}, before the ${game.allowance_pct ?? 100}% format allowance. Leave blank to keep derived.`}
                        </div>
                      </div>
                    );
                  })() : null}

                  <div>
                    <label style={{ color: C.sage, fontSize: 11 }}>Tee</label>
                    <select
                      value={p.tee_name || ""}
                      onChange={(e) => onSetTee(p, e.target.value)}
                      disabled={teeOptions.length === 0 || blocked({ type: "set_tee", player: p, teeName: p.tee_name || "selected tee" })}
                      title={reasonFor({ type: "set_tee", player: p, teeName: p.tee_name || "selected tee" })}
                      style={{ ...inputStyle, ...COMPACT, marginTop: 2, width: "100%", opacity: teeOptions.length && !blocked({ type: "set_tee", player: p, teeName: p.tee_name || "selected tee" }) ? 1 : 0.65 }}
                    >
                      <option value="" disabled>{teeOptions.length ? "Select tee" : "No tee data available"}</option>
                      <TeeOptions tees={teeOptions} byName />
                    </select>
                    {teeOptions.length === 0 ? (
                      <div style={{ color: C.gold, fontSize: 11, marginTop: 4 }}>
                        Tee choices are unavailable for this course. Yardage is optional; rating and slope are required to calculate a course handicap.
                      </div>
                    ) : null}
                  </div>
                  </div>

                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 12 }}>
                    {replace && (replace.cup || p.user_id !== game.created_by) ? (
                      <button data-replace={p.display_name} style={{ background: "none", border: `1px solid ${C.gold}`, borderRadius: 6, color: C.gold, fontWeight: 800, cursor: "pointer", padding: "8px 12px", fontSize: 12, opacity: blocked({ type: "replace_player", player: p }) ? 0.5 : 1 }}
                        disabled={blocked({ type: "replace_player", player: p })} title={reasonFor({ type: "replace_player", player: p }) || "Someone else takes this place"} onClick={() => setReplacing(p.id)}>Replace</button>
                    ) : null}
                    {(
                      <button
                        style={{
                          background: p.no_show ? C.gold : "none",
                          border: `1px solid ${p.no_show ? C.gold : C.borderCard}`,
                          borderRadius: 6,
                          color: p.no_show ? C.cream : C.sage,
                          fontWeight: 800,
                          cursor: "pointer",
                          padding: "6px 8px",
                          fontSize: 12,
                        }}
                        disabled={blocked({ type: "toggle_no_show", player: p, next: !p.no_show })}
                        title={reasonFor({ type: "toggle_no_show", player: p, next: !p.no_show }) || "Mark out / no-show"}
                        onClick={() => onToggleNoShow(p)}
                      >
                        {p.no_show ? "No-show ✓" : "No-show"}
                      </button>
                    )}
                    {onTogglePlaysAlong && !p.no_show ? (
                      <button data-plays-along={p.display_name}
                        style={{ background: "none", border: `1px solid ${p.plays_along ? C.gold : C.borderCard}`, borderRadius: 6, color: p.plays_along ? C.gold : C.sage, fontWeight: 800, cursor: "pointer", padding: "8px 12px", fontSize: 12 }}
                        disabled={blocked({ type: "toggle_plays_along", player: p, next: !p.plays_along })}
                        title={reasonFor({ type: "toggle_plays_along", player: p, next: !p.plays_along }) || "Plays along: keeps their card, counts for nothing in this game"}
                        onClick={() => onTogglePlaysAlong(p)}
                      >
                        {p.plays_along ? "Plays along ✓" : "Plays along"}
                      </button>
                    ) : null}
                    {p.user_id !== game.created_by && (
                      <button
                        style={{ background: "none", border: `1px solid ${C.borderCard}`, borderRadius: 6, color: C.overRedDark, fontWeight: 800, cursor: "pointer", padding: "6px 8px", fontSize: 12 }}
                        disabled={blocked({ type: "remove_player", player: p })}
                        title={reasonFor({ type: "remove_player", player: p }) || "Remove player"}
                        onClick={() => onRemove(p)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  </>
                  ) : (
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                    {teams.map((t, ti) => {
                      const on = p.team === t.key;
                      const col = teamColour(t, ti);
                      return (
                        <button key={t.key} onClick={() => onSetTeam(p, on ? null : t.key)}
                          disabled={blocked({ type: "set_team", player: p, team: on ? null : t.key })}
                          title={reasonFor({ type: "set_team", player: p, team: on ? null : t.key })}
                          style={{ borderRadius: 999, padding: "8px 16px", fontSize: 13, fontWeight: 700, cursor: blocked({ type: "set_team", player: p, team: on ? null : t.key }) ? "not-allowed" : "pointer", opacity: blocked({ type: "set_team", player: p, team: on ? null : t.key }) ? .45 : 1, background: on ? col : "transparent", border: `1.5px solid ${on ? col : C.borderCard}`, color: on ? "#0E241B" : C.sage }}>
                          {t.name}
                        </button>
                      );
                    })}
                    {p.team ? <span style={{ color: C.sage, fontSize: 11 }}>tap again to clear</span> : <span style={{ color: C.sage, fontSize: 11 }}>no team yet</span>}
                  </div>
                  )}
                </div>
              );
            })}
          </div>

          {section === "teams" && teams.length >= 2 && onRenameTeams && (
            <div style={{ background: C.greenLight, borderRadius: 10, padding: 12, marginTop: 12, border: `1px solid ${C.borderGreen}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>TEAM NAMES</div>
                <div style={{ flex: 1 }} />
                {teamNameStatus ? <span style={{ color: teamNameStatus.startsWith("Couldn") ? C.gold : C.sage, fontSize: 11 }}>{teamNameStatus}</span> : <span style={{ color: C.sage, fontSize: 11 }}>Saves as you type</span>}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                {([0, 1] as const).map((i) => {
                  const input = (
                    <input value={teamNameEdits[i]} onChange={(e) => editTeamName(i, e.target.value)}
                      onBlur={() => { if (teamNameTimer.current) clearTimeout(teamNameTimer.current); void commitTeamNames(teamNameEdits); }}
                      placeholder={`Team ${i + 1}`} aria-label={`Team ${i + 1} name`} style={{ ...inputStyle, width: "100%", minWidth: 120 }} />
                  );
                  // 209.4: the colour dot sits right beside the name (owner-approved mock).
                  return onSetTeamColours ? (
                    <div key={teams[i].key} style={{ flex: 1, minWidth: 200 }}>
                      <TeamColourDot index={i} onChange={onSetTeamColours}
                        teams={[{ name: teamNameEdits[0], color: (teams[0] as { color?: string | null }).color }, { name: teamNameEdits[1], color: (teams[1] as { color?: string | null }).color }]}>
                        {input}
                      </TeamColourDot>
                    </div>
                  ) : <div key={teams[i].key} style={{ flex: 1, minWidth: 120 }}>{input}</div>;
                })}
              </div>
            </div>
          )}

          {section === "teams" && teams.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginTop: 12 }}>
              {teams.map((t, ti) => {
                const mem = orderedPlayers.filter((p) => p.team === t.key);
                const accent = teamColour(t, ti);
                return (
                  <div key={t.key} style={{ background: C.greenLight, borderRadius: 10, padding: 12, border: `1px solid ${accent}` }}>
                    <div style={{ color: accent, fontWeight: 800, fontSize: 13 }}>{t.name}</div>
                    <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>{mem.length} player{mem.length === 1 ? "" : "s"}</div>
                    <div style={{ marginTop: 8, color: C.cream, fontSize: 13, lineHeight: 1.8 }}>
                      {mem.length ? mem.map((p) => <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 7 }}><Avatar src={p.avatar_url} name={p.display_name} size={20} enlargeable={false} /><span>{p.display_name} <span style={{ color: C.sage }}>CH {courseHandicapOf(p, game.course_par, game.holes_meta?.length) ?? "—"}</span></span></div>) : <span style={{ color: C.sage }}>No players assigned</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 212.51 (owner, Oct 26: "I can still enter details for a guest … no message either way"): when adding isn't
              allowed (a team contest once scoring starts, an ended game), say WHY in place of the forms — the disabled
              button looked enabled and its reason was a hover tooltip, which phones never show. */}
          {section === "players" && (onAddMember || onAddGuest) && blocked({ type: "add_player", guest: true }) && (
            <div data-add-blocked style={{ marginTop: 14, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 12, color: C.gold, fontSize: 13, lineHeight: 1.45 }}>
              {reasonFor({ type: "add_player", guest: true })}
            </div>
          )}
          {section === "players" && (onAddMember || onAddGuest) && !blocked({ type: "add_player", guest: true }) && (
            <div style={{ marginTop: 14, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 12 }}>
              {onAddMember && eligibleMembers.length > 0 && (
                <>
                  <div style={{ color: C.sage, fontSize: 11, letterSpacing: 2, fontWeight: 700 }}>ADD FROM YOUR CLUB</div>
                  <div style={{ marginTop: 8 }}>
                    {eligibleMembers.map((m) => (
                      <div key={m.id} onClick={() => { if (!blocked({ type: "add_player" })) onAddMember(m); }}
                        title={reasonFor({ type: "add_player" })}
                        style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 8px", cursor: blocked({ type: "add_player" }) ? "not-allowed" : "pointer", opacity: blocked({ type: "add_player" }) ? .5 : 1, borderBottom: `1px solid ${C.borderGreen}`, borderRadius: 8 }}>
                        <span style={{ width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${C.sage}`, flex: "0 0 auto" }} />
                        <span style={{ flex: 1, color: C.cream, fontWeight: 700, fontSize: 15 }}>{m.display_name}</span>
                        <span style={{ color: C.sage, fontSize: 12 }}>{m.handicap_index != null ? `HCP ${m.handicap_index}` : "no handicap"}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Tap a name to add them to the field.</div>
                </>
              )}
              {onAddMember && teeOutNames.length > 0 ? <TeeOutLine names={teeOutNames} /> : null}
              {onAddGuest && (
                <>
                  <div style={{ color: C.sage, fontSize: 11, letterSpacing: 2, fontWeight: 700, marginTop: eligibleMembers.length > 0 ? 14 : 0 }}>ADD A GUEST</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input value={addGuestName} onChange={(e) => setAddGuestName(e.target.value)} placeholder="Guest name" style={{ ...inputStyle, padding: "8px 10px", flex: 1, minWidth: 140 }} />
                    <input value={addGuestHcp} onChange={(e) => { const v = e.target.value; if (v === "" || /^-?\d*\.?\d*$/.test(v)) setAddGuestHcp(v); }} inputMode="decimal" placeholder="Handicap index" style={{ ...inputStyle, padding: "8px 10px", width: 120 }} />
                    {gameMembers.length > 0 && (
                      <select value={guestHost} onChange={(e) => setAddGuestSponsor(e.target.value)}
                        title="Which member is this guest playing with? They'll share a group." style={{ ...inputStyle, padding: "8px 10px", minWidth: 140 }}>
                        {gameMembers.map((m) => <option key={m.id} value={m.id}>Guest of {m.id === user.id ? "me" : m.name}</option>)}
                      </select>
                    )}
                    <button
                      disabled={!addGuestName.trim() || addGuestHcp === "" || blocked({ type: "add_player", guest: true })}
                      title={reasonFor({ type: "add_player", guest: true })}
                      onClick={async () => {
                        if (onAddGuest) { await onAddGuest(addGuestName, parseFloat(addGuestHcp), guestHost); setAddGuestName(""); setAddGuestHcp(""); setAddGuestSponsor(""); }
                      }}
                      style={{ ...btn(false), fontSize: 13, padding: "8px 14px", opacity: addGuestName.trim() && addGuestHcp !== "" && !blocked({ type: "add_player", guest: true }) ? 1 : 0.5 }}
                    >+ Add guest</button>
                  </div>
                </>
              )}
            </div>
          )}

          {section === "players" && (
          <div style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>
            Tees default to the course tee. Set teams and groups on the next steps.
          </div>
          )}
          {section === "format" && (
          <div
            style={{
              borderTop: `1px solid ${C.borderGreen}`,
              marginTop: 14,
              paddingTop: 14,
            }}
          >
            <div
              style={{
                color: C.sage,
                fontSize: 11,
                letterSpacing: 2,
                fontWeight: 700,
              }}
            >
              GAME SETTINGS
            </div>
            {game.status !== "ended" && onSetAllowance && (
              <div style={{ marginTop: 12 }}>
                {/* Shared with Create Game. The Format tab previously offered three presets and
                    no free-text field, and 50 was not among them — so a game created as alternate
                    shot at its defined 50% could not be corrected back to it. blocked() carries the
                    mid-game legality Create Game does not need. */}
                <AllowancePicker
                  value={game.allowance_pct ?? 100}
                  onPick={(pct) => onSetAllowance(pct)}
                  text={allowanceText}
                  onText={setAllowanceText}
                  blocked={(pct) => {
                    const d = policy({ type: "set_allowance", pct });
                    return { allowed: d.decision !== "block", reason: d.decision === "block" ? d.reason : undefined };
                  }}
                  note={
                    <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                      In match formats the lower handicap plays off the difference; standings update immediately.
                    </div>
                  }
                />
              </div>
            )}

            {game.status !== "ended" && game.game_type === "scramble" && onSetScrambleSettings && (
              <ScrambleSettings game={game} locked={anyScores} onSave={onSetScrambleSettings} />
            )}
            {game.status !== "ended" && game.game_type === "lowdown" && onSetLowdownSettings && (() => {
              // 212.141: the Lowdown's settings — locked once scoring starts (the server refuses them too, 0244). A Ryder Cup
              // Lowdown's size and scores that count are the session's (read-only here).
              const cup = isCupLowdown(game);
              const stored = (Number(game.lowdown_team_size) || 3) as 2 | 3 | 4;
              // once teams exist, the scores a team chooses from (the smallest team, with the rotation) set the allowance
              const pool = lowdownPoolSize(game, lowdownTeamsOf(game), players as never);
              const mode = lowdownModeOf(game);
              return (
                <div style={{ marginTop: 12 }}>
                  <LowdownSettings value={{ teamSize: stored, count: lowdownCountOf(game) as 1 | 2 | 3 | 4, rotation: game.lowdown_rotation !== false }} mode={mode}
                    allowancePct={game.allowance_pct} cupSize={cup ? stored : null} pool={pool} readOnly={anyScores || cup}
                    onChange={(p) => {
                      const nextSize = (p.teamSize ?? stored) as number;
                      const scoresFrom = p.teamSize ? nextSize : (pool ?? nextSize);
                      const count = Math.min(p.count ?? lowdownCountOf(game), scoresFrom);
                      // the rotation alone leaves a typed allowance alone
                      const resetAllowance = p.teamSize != null || p.count != null;
                      void onSetLowdownSettings({ ...(p.teamSize ? { lowdown_team_size: p.teamSize } : {}), lowdown_count: count, ...(p.rotation != null ? { lowdown_rotation: p.rotation } : {}),
                        ...(resetAllowance ? { allowance_pct: lowdownDefaultAllowance(count, scoresFrom, mode).pct } : {}) });
                    }} />
                  {/* 212.142: two teams — one leaderboard or team v team (never a round robin); a Cup is always team v team */}
                  {!cup && lowdownTeamsOf(game).length === 2 ? (
                    <div data-team-versus style={{ marginTop: 10 }}>
                      <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>TWO TEAMS · HOW THEY&apos;RE SCORED</div>
                      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                        <button data-team-versus-opt="board" disabled={anyScores} onClick={() => mode !== "stroke" && void onSetLowdownSettings({ lowdown_mode: "stroke", allowance_pct: lowdownDefaultAllowance(lowdownCountOf(game), pool ?? stored, "stroke").pct })} style={{ ...btn(mode === "stroke"), flex: 1, fontSize: 13 }}>One leaderboard</button>
                        <button data-team-versus-opt="versus" disabled={anyScores} onClick={() => mode !== "match" && void onSetLowdownSettings({ lowdown_mode: "match", allowance_pct: lowdownDefaultAllowance(lowdownCountOf(game), pool ?? stored, "match").pct })} style={{ ...btn(mode === "match"), flex: 1, fontSize: 13 }}>Team v team</button>
                      </div>
                    </div>
                  ) : null}
                  {anyScores ? <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Scores are in — the Lowdown&apos;s settings are locked.</div> : cup ? <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Set by the Ryder Cup session.</div> : null}
                </div>
              );
            })()}
            {game.status !== "ended" && onSetFormat && game.game_type !== "scramble" && game.game_type !== "lowdown" && (
              <div style={{ marginTop: 12 }}>
                <div style={{ color: C.sage, fontSize: 12 }}>Format</div>
                <FormatFamilySelector value={manageFormatFamily} onChange={setManageFormatFamily} />
                {/* Shared with Create Game, driven by GAME_TYPES. The list used to be hardcoded
                    here — an eighth copy of the game types — which is why Alternate Shot appeared
                    at creation and was absent afterwards. verdictFor carries the mid-game legality
                    Create Game has no need of: a blocked format is greyed WITH its reason rather
                    than hidden, because an option that silently vanishes teaches nobody why. */}
                <FormatPicker
                  family={manageFormatFamily}
                  current={game.game_type}
                  teamSingles={game.game_type === "match" && shapeOf(game).usesTeams}
                  onPick={(t) => onSetFormat(t)}
                  verdictFor={(t) => {
                    const d = policy({ type: "set_format", target: t });
                    return { allowed: d.decision !== "block", reason: d.decision === "block" ? d.reason : undefined };
                  }}
                />
                <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Choose a family above, then the format. The family cards only filter the choices; the game changes when you select a format.</div>
                {anyScores && <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Scores are in — individual Stableford / Stroke / Individual Skins may be reinterpreted with confirmation. Structural individual/team changes are locked.</div>}
              </div>
            )}

            {game.status !== "ended" && onSetMatchLength && courseHoles.length >= 18 && (
              <MatchLengthPicker
                value={matchLengthFromHoles(courseHoles, game.holes_meta)}
                onChange={(length) => { void onSetMatchLength(length); }}
                courseHoles={courseHoles}
                verdict={(() => {
                  const d = policy({ type: "set_match_length", length: matchLengthFromHoles(courseHoles, game.holes_meta) });
                  return { allowed: d.decision !== "block", reason: d.decision === "block" ? d.reason : undefined };
                })()}
              />
            )}

            {game.status !== "ended" && game.game_type === "skins" && onSetSkinsStyle && (() => {
              const style = shapeOf(game).skinsStyle ?? "individual";
              return (
                <div style={{ marginTop: 12 }}>
                  <div style={{ color: C.sage, fontSize: 12 }}>Skins style</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                    <button onClick={() => onSetSkinsStyle("individual")} disabled={blocked({ type: "set_skins_style", style: "individual" })} title={reasonFor({ type: "set_skins_style", style: "individual" })} style={{ ...btn(style === "individual"), fontSize: 13, padding: "7px 12px", opacity: blocked({ type: "set_skins_style", style: "individual" }) ? .45 : 1 }}>Individual</button>
                    <button onClick={() => onSetSkinsStyle("team_11")} disabled={blocked({ type: "set_skins_style", style: "team_11" })} title={reasonFor({ type: "set_skins_style", style: "team_11" })} style={{ ...btn(style === "team_11"), fontSize: 13, padding: "7px 12px", opacity: blocked({ type: "set_skins_style", style: "team_11" }) ? .45 : 1 }}>1:1 Teams</button>
                    <button onClick={() => onSetSkinsStyle("team_2v2")} disabled={blocked({ type: "set_skins_style", style: "team_2v2" })} title={reasonFor({ type: "set_skins_style", style: "team_2v2" })} style={{ ...btn(style === "team_2v2"), fontSize: 13, padding: "7px 12px", opacity: blocked({ type: "set_skins_style", style: "team_2v2" }) ? .45 : 1 }}>2v2 Best-ball</button>
                  </div>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                    {style === "individual"
                      ? "Individual — everyone for themselves; one skin per hole."
                      : style === "team_11"
                      ? "1:1 Teams — pair players across two teams in Matchups; won skins roll into each team's total."
                      : "2v2 Best-ball — build foursomes in Matchups; each side's better net ball contests the hole."}
                    {anyScores ? " Structure is locked once scoring begins." : ""}
                  </div>
                </div>
              );
            })()}
            {game.status !== "ended" && (game.game_type === "match" || game.game_type === "colosseum") && onSetMatchTeam && (() => {
              const isTeam = shapeOf(game).usesTeams;
              const col = game.game_type === "colosseum";
              return (
                <div style={{ marginTop: 12 }}>
                  <div style={{ color: C.sage, fontSize: 12 }}>Players</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                    <button onClick={() => onSetMatchTeam(false)} disabled={blocked({ type: "set_match_team", on: false })} title={reasonFor({ type: "set_match_team", on: false })} style={{ ...btn(!isTeam), fontSize: 13, padding: "7px 12px", opacity: blocked({ type: "set_match_team", on: false }) ? .45 : 1 }}>{col ? "Everyone plays everyone" : "Individual"}</button>
                    <button onClick={() => onSetMatchTeam(true)} disabled={blocked({ type: "set_match_team", on: true })} title={reasonFor({ type: "set_match_team", on: true })} style={{ ...btn(isTeam), fontSize: 13, padding: "7px 12px", opacity: blocked({ type: "set_match_team", on: true }) ? .45 : 1 }}>{col ? "Side v side" : "Team Singles · Ryder Cup style"}</button>
                  </div>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                    {col ? (isTeam ? "Side v side — two sides; everyone on one side plays everyone on the other (only cross-side matches count)." : "Everyone plays everyone — every pair in the field is a match.") : isTeam ? "Team match — assign two teams, then pair players 1:1 across them in Matchups." : "Individual — 1:1 pairings, each match stands alone."}
                  </div>
                </div>
              );
            })()}
            {game.status !== "ended" && (game.game_type === "trifecta" || game.game_type === "fourball" || (game.game_type === "skins" && (game.foursomes?.length ?? 0) > 0)) && onSetTeamScoreMode && (
              <div style={{ marginTop: 12 }}>
                <div style={{ color: C.sage, fontSize: 12 }}>{game.game_type === "skins" ? "Team score" : "Team point"}</div>
                <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                  <button onClick={() => onSetTeamScoreMode("best_ball")} disabled={blocked({ type: "set_team_score_mode", mode: "best_ball" })} title={reasonFor({ type: "set_team_score_mode", mode: "best_ball" })} style={{ ...btn((game.team_score_mode ?? "best_ball") === "best_ball"), fontSize: 13, padding: "7px 12px" }}>Best ball</button>
                  <button onClick={() => onSetTeamScoreMode("aggregate")} disabled={blocked({ type: "set_team_score_mode", mode: "aggregate" })} title={reasonFor({ type: "set_team_score_mode", mode: "aggregate" })} style={{ ...btn(game.team_score_mode === "aggregate"), fontSize: 13, padding: "7px 12px" }}>{game.game_type === "skins" ? "Aggregate" : "Shootout"}</button>
                </div>
                <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                  {game.team_score_mode === "aggregate"
                    ? "Shootout: both partners' net scores are added for the team point — a blow-up by either player hurts."
                    : "Best ball: the team point uses the better net of the two partners."}
                </div>
              </div>
            )}
            {game.status !== "ended" && game.game_type === "skins" && onSetSkinsMode && (() => {
              const indiv = shapeOf(game).skinsStyle === "individual";
              const splitBlocked = indiv && players.filter((p) => !p.no_show && !p.plays_along).length > 4;
              return (
                <div style={{ marginTop: 12 }}>
                  <div style={{ color: C.sage, fontSize: 12 }}>When a hole ties</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                    <button onClick={() => onSetSkinsMode("carryover")} disabled={blocked({ type: "set_skins_mode", mode: "carryover" })} title={reasonFor({ type: "set_skins_mode", mode: "carryover" })} style={{ ...btn((game.skins_mode ?? "carryover") === "carryover"), fontSize: 13, padding: "7px 12px", opacity: blocked({ type: "set_skins_mode", mode: "carryover" }) ? .45 : 1 }}>Carry over</button>
                    <button onClick={() => { if (splitBlocked) return; onSetSkinsMode("split"); }} disabled={splitBlocked || blocked({ type: "set_skins_mode", mode: "split" })} title={splitBlocked ? "Halved skins is unavailable with more than four individual players." : reasonFor({ type: "set_skins_mode", mode: "split" })} style={{ ...btn(game.skins_mode === "split"), fontSize: 13, padding: "7px 12px", opacity: splitBlocked || blocked({ type: "set_skins_mode", mode: "split" }) ? 0.4 : 1 }}>Halved</button>
                  </div>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                    {splitBlocked
                      ? "Halved (split) skins is best for up to 4 players — unavailable with a bigger field."
                      : game.skins_mode === "split"
                      ? "Halved: a tied hole is split — half a skin to each side, no carryover."
                      : "Carry over: a tied hole pushes its skin to the next, building the pot."}
                  </div>
                </div>
              );
            })()}

          </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------- Betting (TGC group, Stableford) ----------------
// Configurable Stableford betting calculator. Bet amount per person, who's in,
// and the split percentages (default: 3 six-hole segments at 10/75 each, 2nd at
// 15/75, 1st at 30/75). Computes payouts including ties, all-tied-first, and the
// clean-sweep double. See computeBetting() in lib/golf.ts for the full rules.
export function BettingPanel({ players, playerPoints, playerHoles, ended, game, user, canPost, onBetStale, onToggleBets }: {
  players: Player[];
  playerPoints: (p: Player) => number;
  playerHoles: (p: Player) => Hole[];
  ended: boolean;
  game: Game;
  user: { id: string };
  canPost: boolean;
  onBetStale?: (stale: boolean, detail?: string) => void;
  onToggleBets?: (playerId: string, on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [bet, setBet] = useState(75);
  // Who's betting is derived from the persisted `bets` flag — the SAME source the
  // clean-sweep banners use — so the two can never disagree. Toggling flips the
  // flag on the player (optimistic in the parent + persisted), which re-renders
  // both surfaces together.
  const inIds = players.filter((p) => p.bets !== false).map((p) => p.id);
  const [split, setSplit] = useState<BetSplit>(DEFAULT_BET_SPLIT);
  const [editSplit, setEditSplit] = useState(false);

  const toggle = (id: string) => {
    if (!canPost) return;
    onToggleBets?.(id, !inIds.includes(id)); // optimistic update + persist happens in the parent
  };

  // Betting -> Money posting (TGC phase 1).
  const [memberIds, setMemberIds] = useState<Set<string> | null>(null);
  const betLs = useLoad(), [betAsk, setBetAsk] = useState(0), [readAt, setReadAt] = useState(0);
  const [postedExpense, setPostedExpense] = useState<{ id: string; created_at: string } | null>(null);
  const lastPost = React.useRef<string | null>(null);   // an amount worked out for this posting stays when it is read again
  const [postedTerms, setPostedTerms] = useState<BetTerms | null>(null); // the bet and split it was posted at
  const [postedNets, setPostedNets] = useState<Record<string, number> | null>(null); // user_id -> cents (+win/-loss) as posted
  const [confirming, setConfirming] = useState(false);
  const [reposting, setReposting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [postMsg, setPostMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!ended || !game.group_id) return;
    let alive = true;
    // 212.207: if this can't be read, what is posted isn't known either: the notice shows, and nothing can be posted twice
    void betLs.run(game.id, async () => {
      // Member-safe roster (SECURITY DEFINER) first, mirroring the Money tab; fall
      // back to a direct read only if the RPC returns nothing.
      // quiet: the direct read below is the second try
      const rpc = await rpcAll(supabase, "group_pay_roster", { p_group: game.group_id }, "id");
      let ids: string[] = ((rpc.data as any[]) || []).map((r) => r.id).filter(Boolean);
      if (!ids.length) {
        // bounded: one club's active members
        const mem = await must(supabase.from("group_members").select("user_id").eq("group_id", game.group_id).eq("status", "active"));
        ids = (mem || []).map((m: any) => m.user_id).filter(Boolean);
      }
      const exp = await must(supabase
        .from("expenses").select("id, created_at, bet_terms")
        .eq("source_game_id", game.id).eq("source_kind", "tgc_bet").maybeSingle());
      const nets: Record<string, number> = {};
      if (exp) {
        const [pys, shs] = await mustAll([
          // bounded: one expense's payers
          supabase.from("expense_payers").select("user_id, guest_id, sponsor_user_id, paid_cents").eq("expense_id", exp.id),
          // bounded: one expense's shares
          supabase.from("expense_shares").select("user_id, guest_id, sponsor_user_id, share_cents").eq("expense_id", exp.id),
        ]);
        (pys || []).forEach((p: any) => { const mid = p.user_id || p.sponsor_user_id; if (mid) nets[mid] = (nets[mid] || 0) + p.paid_cents; });
        (shs || []).forEach((s: any) => { const mid = s.user_id || s.sponsor_user_id; if (mid) nets[mid] = (nets[mid] || 0) - s.share_cents; });
      }
      return () => { if (!alive) return; setMemberIds(new Set(ids)); setReadAt((n) => n + 1); setPostedExpense(exp ? { id: exp.id, created_at: exp.created_at } : null); setPostedNets(exp ? nets : null); setPostedTerms((cur) => (exp ? readTerms(exp.bet_terms) ?? (lastPost.current === exp.id ? cur : null) : null)); lastPost.current = exp?.id ?? null; };
    });
    return () => { alive = false; };
  }, [ended, game.group_id, game.id, betAsk]);

  const betPlayers: BetPlayer[] = players
    .filter((p) => inIds.includes(p.id))
    .map((p) => {
      const hs = playerHoles(p);
      const seg: [number, number, number] = [0, 1, 2].map((si) =>
        hs.slice(si * 6, si * 6 + 6).reduce((s, h) => s + (stablefordPts(h.strokes, h.par, h.recv || 0) || 0), 0),
      ) as [number, number, number];
      const segPlayed: [boolean, boolean, boolean] = [0, 1, 2].map((si) =>
        hs.slice(si * 6, si * 6 + 6).filter((h) => h.strokes != null).length === 6,
      ) as [boolean, boolean, boolean];
      return { id: p.id, name: p.display_name, total: playerPoints(p), seg, segPlayed };
    });

  const result = computeBetting(betPlayers, bet, split);

  const idToUser: Record<string, string | null> = {};
  const idToGuestOf: Record<string, string | null> = {};
  const idToIsGuest: Record<string, boolean> = {};
  players.forEach((p) => { idToUser[p.id] = p.user_id; idToGuestOf[p.id] = p.guest_of || null; idToIsGuest[p.id] = !!p.is_guest; });
  // The member responsible for a bettor: the member themselves, or a guest's sponsor.
  const memberOf = (id: string): string | null => idToUser[id] || idToGuestOf[id] || null;
  const bettorIds = betPlayers.map((b) => b.id);
  // Can't post if a bettor has no member to attribute to: a real non-member account,
  // or a guest with no sponsor. A guest sponsored by a member is fine — it folds to them.
  const nonMembers = memberIds
    ? bettorIds
        .filter((id) => {
          const uid = idToUser[id];
          if (uid) return !memberIds.has(uid);          // a real account, not in the group
          const sp = idToGuestOf[id];                    // a guest — needs a member sponsor
          return !(sp && memberIds.has(sp));
        })
        .map((id) => players.find((p) => p.id === id)?.display_name || "?")
    : [];
  const netSum = result.perPlayer.reduce((s, p) => s + p.net, 0);
  const balanced = Math.abs(netSum) < 0.5;

  // Find-or-create a Money guest record for this GAME (keyed by group + name + game), so
  // a betting guest can be booked as their own ledger line. Tagged with source_game_id so
  // it's a per-appearance throwaway (hidden from the deliberate add-a-guest picker / Retire
  // list) and re-posting the same game reuses it rather than duplicating.
  async function findOrCreateGuestId(name: string, sponsor: string): Promise<string | null> {
    // throws: doPost and its re-post catch it ("nothing was partially saved")
    const existing = await must(supabase.from("group_guests").select("id").eq("group_id", game.group_id).eq("name", name).eq("source_game_id", game.id).limit(1));
    if (existing && existing.length) return (existing[0] as any).id;
    // Persist the guest WITH the sponsoring member it already carries from the tee time / game roster
    // (game_players.guest_of). A game guest always belongs to a member — this is what betting requires,
    // and what the money_guests_insert RLS policy enforces.
    const { data, error } = await supabase.from("group_guests").insert({ group_id: game.group_id, name, sponsor_user_id: sponsor, archived: false, source_game_id: game.id, created_by: user.id }).select("id").single();
    if (!error && data) return (data as any).id;
    // Insert failed — most often a uniqueness collision because a guest with this name already
    // exists in the group (e.g. carried in from the tee time). Reuse that record so posting still
    // succeeds rather than blocking with a misleading "assign a sponsor" message.
    // throws: as above
    const byName = await must(supabase.from("group_guests").select("id").eq("group_id", game.group_id).eq("name", name).limit(1));
    if (byName && byName.length) return (byName[0] as any).id;
    if (error) console.error("findOrCreateGuestId failed", error);
    return null;
  }
  // Build the nets for posting, materializing a guest record + sponsor for each guest bettor.
  async function buildPostNets(): Promise<{ ok: true; nets: BetNet[] } | { ok: false; reason: string }> {
    const out: BetNet[] = [];
    for (const pp of result.perPlayer) {
      const uid = idToUser[pp.id];
      if (uid) { out.push({ user_id: uid, name: pp.name, net: pp.net }); continue; }
      const sponsor = idToGuestOf[pp.id];
      if (!sponsor) return { ok: false, reason: `Assign a sponsor for ${pp.name} first.` };
      const gid = await findOrCreateGuestId(pp.name, sponsor);
      if (!gid) return { ok: false, reason: `Couldn't create a guest record for ${pp.name} — please try again.` };
      out.push({ user_id: null, guest_id: gid, sponsor_user_id: sponsor, name: pp.name, net: pp.net });
    }
    return { ok: true, nets: out };
  }
  const payerRows = (post: BetPost, expId: string) => post.payers.map((py) => ({ expense_id: expId, user_id: py.user_id, guest_id: py.guest_id, sponsor_user_id: py.sponsor_user_id, paid_cents: py.paid_cents }));
  const shareRows = (post: BetPost, expId: string) => post.shares.map((sh) => ({ expense_id: expId, user_id: sh.user_id, guest_id: sh.guest_id, sponsor_user_id: sh.sponsor_user_id, share_cents: sh.share_cents }));
  const primaryPayer = (post: BetPost) => post.payers.map((p) => p.user_id || p.sponsor_user_id).find(Boolean) || null;
  const rpcBetRows = (post: BetPost) => ({
    p_payers: post.payers.map((py) => ({ user_id: py.user_id ?? null, guest_id: py.guest_id ?? null, sponsor_user_id: py.sponsor_user_id ?? null, paid_cents: py.paid_cents })),
    p_shares: post.shares.map((sh) => ({ user_id: sh.user_id ?? null, guest_id: sh.guest_id ?? null, sponsor_user_id: sh.sponsor_user_id ?? null, share_cents: sh.share_cents })),
  });

  async function doPost() {
    if (!betLs.at || betLs.failed) { setPostMsg("Couldn't check whether this bet is already posted. Tap Try again first."); return; }
    setBusy(true); setPostMsg(null);
    try {
      const built = await buildPostNets();
      if (!built.ok) { setPostMsg(built.reason); setBusy(false); return; }
      const post = betResultToPost(built.nets);
      if (!post.ok) { setPostMsg(post.reason || "Couldn't balance the bet."); setBusy(false); return; }
      if (!primaryPayer(post)) { setPostMsg("Couldn't post — no member to record as payer."); setBusy(false); return; }
      const desc = `TGC bet — ${game.name || game.course || "game"}`;
      const { data: betEventId, error: eventErr } = await supabase.rpc("ensure_game_event", { p_game: game.id });
      if (eventErr) { setPostMsg("Couldn't create the Money event — please try again."); setBusy(false); return; }
      const rows = rpcBetRows(post);
      // bounded: returns the one expense it saved
      const { data, error } = await supabase.rpc("save_bet_expense_atomic", {
        p_replace_expense: null, p_group: game.group_id, p_game: game.id, p_event: betEventId ?? null,
        p_description: desc, p_amount_cents: post.amount_cents, ...rows, p_terms: { bet, split },
      });
      const exp = Array.isArray(data) ? data[0] : data;
      if (error || !exp?.id) { console.error("[bet post] atomic save failed", error); setPostMsg("Couldn't post — nothing was changed. Please try again."); setBusy(false); return; }
      await quiet(supabase.from("group_activity").insert({ group_id: game.group_id, actor_user_id: user.id, action: "bet_posted", summary: `posted bet winnings — pot $${(post.amount_cents / 100).toFixed(0)}`, meta: { game_id: game.id, expense_id: exp.id, amount_cents: post.amount_cents } }), "the club's activity list; the bet is posted");
      setPostedExpense({ id: exp.id, created_at: exp.created_at }); setPostedNets(liveNetsCents); setPostedTerms({ bet, split }); setConfirming(false);
      setPostMsg("Posted to Money.");
    } catch { setPostMsg("Something went wrong posting to Money — nothing was partially saved."); }
    setBusy(false);
  }

  async function doUnpost() {
    if (!postedExpense) return;
    setBusy(true); setPostMsg(null);
    try {
      const uids = bettorIds.map((id) => idToUser[id]).filter(Boolean) as string[];
      // 212.207: a failed read here used to un-post while saying there were no payments to reverse
      // bounded: one club's settlements since this game's bet was posted
      const setl = await must(supabase.from("settlements").select("from_user_id, to_user_id, amount_cents, method, created_at").eq("group_id", game.group_id).gte("created_at", postedExpense.created_at));
      const relevant = (setl || []).filter((s: any) => uids.includes(s.from_user_id) || uids.includes(s.to_user_id));
      const nameOf = (uid: string) => players.find((p) => p.user_id === uid)?.display_name || "someone";
      const reversals = relevant.map((s: any) => `${nameOf(s.from_user_id)} → ${nameOf(s.to_user_id)} $${(s.amount_cents / 100).toFixed(0)}${s.method ? ` (${s.method})` : ""}`);
      const { error } = await supabase.rpc("delete_bet_expense_atomic", { p_expense: postedExpense.id, p_game: game.id });
      if (error) { setPostMsg("Couldn't un-post — nothing was changed. Please try again."); setBusy(false); return; }
      const { error: logErr } = await supabase.from("group_activity").insert({
        group_id: game.group_id, actor_user_id: user.id, action: "bet_unposted",
        summary: relevant.length ? `un-posted bet — reverse these recorded payments: ${reversals.join("; ")}` : "un-posted bet winnings",
        meta: { game_id: game.id, expense_id: postedExpense.id, reversals },
      });
      setPostedExpense(null); setPostedNets(null); setPostedTerms(null); setConfirming(false); setReposting(false);
      setPostMsg(!relevant.length ? "Un-posted from Money." : logErr ? `Un-posted, but the payments to reverse couldn't be logged. Note them now: ${reversals.join("; ")}` : `Un-posted. ${relevant.length} recorded payment(s) logged in group activity for reversal.`);
    } catch { setPostMsg("Couldn't un-post — nothing was changed. Please try again."); }
    setBusy(false);
  }
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
  const centsNet = (c: number) => `${c >= 0 ? "+" : "\u2212"}$${Math.abs(c / 100).toFixed(0)}`;

  // Raw per-bettor nets, tagging guests with their sponsor (guest_id filled in only at
  // post time). Members carry user_id; guests carry sponsor_user_id = their guest_of.
  const rawNets = (r: typeof result): BetNet[] => r.perPlayer.map((pp) => {
    const uid = idToUser[pp.id];
    return uid
      ? { user_id: uid, name: pp.name, net: pp.net }
      : { user_id: null, guest_id: null, sponsor_user_id: idToGuestOf[pp.id] || null, name: pp.name, net: pp.net };
  });

  // ---- Phase 2: detect that scores changed after posting, and re-post to correct.
  // Nets in cents at MEMBER level (guests fold to their sponsor), same shape as postedNets.
  const centsByMember = (nets: BetNet[]): MemberNets => {
    const post = betResultToPost(nets), m: MemberNets = {};
    if (post.ok) {
      post.payers.forEach((p) => { const mid = p.user_id || p.sponsor_user_id; if (mid) m[mid] = (m[mid] || 0) + p.paid_cents; });
      post.shares.forEach((s) => { const mid = s.user_id || s.sponsor_user_id; if (mid) m[mid] = (m[mid] || 0) - s.share_cents; });
    }
    return m;
  };
  const netsAt = (t: BetTerms) => centsByMember(rawNets(computeBetting(betPlayers, t.bet, t.split)));
  const liveNetsCents = centsByMember(rawNets(result));
  // 212.222: scores are compared at the bet they were posted at; changing the amount on this screen isn't a score change
  const posted = !!postedExpense && !!postedNets && Object.keys(liveNetsCents).length > 0;
  const terms = posted ? postedTerms ?? inferTerms(postedNets!, netsAt) : null;
  const netsNow = posted ? (terms ? netsAt(terms) : netsAt({ bet: 75, split: DEFAULT_BET_SPLIT })) : {};
  const scoresMoved = posted && !sameNets(postedNets!, netsNow);
  const needsUpdate = posted && !sameNets(postedNets!, liveNetsCents);
  const termsKey = terms ? JSON.stringify(terms) : "";
  useEffect(() => { if (!terms) return; setPostedTerms(terms); setBet(terms.bet); setSplit(terms.split); }, [postedExpense?.id, termsKey]);   // the screen opens at the bet that was posted
  const nameOfUid = (uid: string) => players.find((p) => p.user_id === uid)?.display_name || "someone";
  // What the organizer needs to know is how the money moved: per member, posted vs live. The
  // scoring change itself is not an event we hold; the result of it is (0166).
  const staleDetail = (() => {
    if (!scoresMoved || !postedNets) return "";
    const fmt = (c: number) => `${c < 0 ? "-" : "+"}$${(Math.abs(c) / 100).toFixed(2)}`;
    const keys = new Set([...Object.keys(postedNets), ...Object.keys(netsNow)]);
    return Array.from(keys)
      .filter((k) => (postedNets[k] || 0) !== (netsNow[k] || 0))
      .map((k) => `${nameOfUid(k)}: posted ${fmt(postedNets[k] || 0)}, now ${fmt(netsNow[k] || 0)}`)
      .join("; ");
  })();
  // A phone left open holds the posting it read: the organizer may have posted again since. Read it once more before telling anybody
  const movedKey = scoresMoved ? `${postedExpense!.id} ${staleDetail}` : "", askedFor = React.useRef({ key: "", at: 0 });
  useEffect(() => { if (movedKey && askedFor.current.key !== movedKey) { askedFor.current = { key: movedKey, at: readAt }; setBetAsk((n) => n + 1); } }, [movedKey]);
  const wasSure = React.useRef(false), sureMoved = scoresMoved && (wasSure.current || (askedFor.current.key === movedKey && readAt > askedFor.current.at));
  useEffect(() => { wasSure.current = sureMoved; }, [sureMoved]);   // one more correction is the same episode: the organizer is told once
  useEffect(() => { onBetStale?.(sureMoved, sureMoved ? staleDetail : ""); }, [sureMoved, staleDetail]);
  // Per-bettor old -> new change, for the re-post preview.
  const repostDeltas = (() => {
    if (!postedNets) return [] as { uid: string; name: string; oldC: number; newC: number }[];
    const keys = new Set([...Object.keys(postedNets), ...Object.keys(liveNetsCents)]);
    return Array.from(keys).map((uid) => ({ uid, name: nameOfUid(uid), oldC: postedNets[uid] || 0, newC: liveNetsCents[uid] || 0 }))
      .filter((r) => r.oldC !== r.newC)
      .sort((a, b) => b.newC - a.newC);
  })();

  async function doRepost() {
    if (!postedExpense) return;
    setBusy(true); setPostMsg(null);
    try {
      const built = await buildPostNets();
      if (!built.ok) { setPostMsg(built.reason); setBusy(false); return; }
      const post = betResultToPost(built.nets);
      if (!post.ok) { setPostMsg(post.reason || "Couldn't balance the corrected bet."); setBusy(false); return; }
      if (!primaryPayer(post)) { setPostMsg("Couldn't re-post — no member to record as payer."); setBusy(false); return; }
      const oldSnapshot = postedNets;
      const desc = `TGC bet — ${game.name || game.course || "game"}`;
      const { data: betEventId2, error: eventErr } = await supabase.rpc("ensure_game_event", { p_game: game.id });
      if (eventErr) { setPostMsg("Couldn't create the Money event — nothing was changed."); setBusy(false); return; }
      const rows = rpcBetRows(post);
      // bounded: returns the one expense it saved
      const { data, error } = await supabase.rpc("save_bet_expense_atomic", {
        p_replace_expense: postedExpense.id, p_group: game.group_id, p_game: game.id, p_event: betEventId2 ?? null,
        p_description: desc, p_amount_cents: post.amount_cents, ...rows, p_terms: { bet, split },
      });
      const exp = Array.isArray(data) ? data[0] : data;
      if (error || !exp?.id) { console.error("[bet re-post] atomic save failed", error); setPostMsg("Couldn't update the winnings — the original posting is unchanged."); setBusy(false); return; }
      await quiet(supabase.from("group_activity").insert({
        group_id: game.group_id, actor_user_id: user.id, action: "bet_reposted",
        summary: `re-posted corrected bet winnings — pot $${(post.amount_cents / 100).toFixed(0)}. Recorded payments stay in place; anyone who overpaid now shows as owed back in Money.`,
        meta: { game_id: game.id, expense_id: exp.id, old_nets: oldSnapshot, new_amount_cents: post.amount_cents },
      }), "the club's activity list; the bet is re-posted");
      setPostedExpense({ id: exp.id, created_at: exp.created_at });
      setPostedNets(liveNetsCents); setPostedTerms({ bet, split });
      setConfirming(false); setReposting(false);
      setPostMsg("Winnings corrected in Money.");
    } catch { setPostMsg("Something went wrong re-posting — the original posting is unchanged."); }
    setBusy(false);
  }


  // One-tap shareable recap of the finished round.
  const [copied, setCopied] = useState(false);
  const buildSummary = (): string => {
    const courseName = game?.course || "Round";
    const dateStr = new Date(game?.ended_at || game?.created_at || Date.now()).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    // One shortening rule (lib/short-names): first name unless it collides among this game's players.
    const shortName = shortNamer(players);
    const grossOf = (p: Player) => playerHoles(p).reduce((sum, h) => sum + (h.strokes && h.strokes > 0 ? h.strokes : 0), 0);
    const rows = players
      .map((p) => ({ name: p.display_name, total: playerPoints(p), gross: grossOf(p), seg: stablefordBySix(playerHoles(p)) }))
      .sort((a, b) => b.total - a.total);
    const segNames = ["Front 6", "Middle 6", "Last 6"];
    const segLines = [0, 1, 2].map((si) => {
      const elig = players.filter((p) => playerHoles(p).slice(si * 6, si * 6 + 6).filter((h) => h.strokes != null && h.strokes > 0).length === 6);
      if (!elig.length) return `${segNames[si]}: \u2014`;
      const best = Math.max(...elig.map((p) => stablefordBySix(playerHoles(p))[si]));
      const w = elig.filter((p) => stablefordBySix(playerHoles(p))[si] === best).map((p) => shortName(p.display_name));
      return `${segNames[si]}: ${w.join(" & ")} (${best}${w.length > 1 ? ", tie" : ""})`;
    });
    const overall: string[] = [];
    const allScoresIn = betPlayers.every((bp) => bp.segPlayed.every(Boolean));
    if (!allScoresIn) {
      overall.push("Not all scores in — no payout yet.");
    } else if (rows.length) {
      const maxTotal = rows[0].total;
      const firsts = rows.filter((r) => r.total === maxTotal);
      if (firsts.length > 1) {
        overall.push(`\ud83e\udd47 1st (tie): ${firsts.map((r) => shortName(r.name)).join(" & ")} (${maxTotal})`);
        overall.push("\u2014 no 2nd \u2014");
      } else {
        overall.push(`\ud83e\udd47 1st: ${shortName(firsts[0].name)} (${maxTotal})`);
        const rest = rows.filter((r) => r.total < maxTotal);
        if (rest.length) {
          const secondVal = rest[0].total;
          const seconds = rest.filter((r) => r.total === secondVal);
          overall.push(`\ud83e\udd48 2nd: ${seconds.map((r) => shortName(r.name)).join(" & ")} (${secondVal})${seconds.length > 1 ? " (tie)" : ""}`);
        }
      }
    }
    const money = (v: number) => `$${Math.round(v)}`;
    const netStr = (v: number) => (v > 0 ? `+${money(v)}` : v < 0 ? `-${money(Math.abs(v))}` : "$0");
    const moneyLines = result.perPlayer.map((pp) => `${shortName(pp.name)}: won ${money(pp.won)}, net ${netStr(pp.net)}`);
    return [
      `\ud83c\udfcc\ufe0f TGC Stableford \u2014 ${courseName} \u00b7 ${dateStr}`,
      ``,
      `STANDINGS (net stableford)`,
      ...rows.map((r) => `${shortName(r.name)} - ${r.seg[0]}/${r.seg[1]}/${r.seg[2]} ${r.total} . Gross ${r.gross}`),
      ``,
      `SIXES`,
      ...segLines,
      ``,
      `OVERALL`,
      ...overall,
      ``,
      `MONEY \u2014 pot ${money(result.pot)}`,
      ...moneyLines,
    ].join("\n");
  };
  const copySummary = async () => {
    try { await navigator.clipboard.writeText(buildSummary()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  };

  return (
    <div style={{ marginTop: 18, background: C.greenLight, borderRadius: 14, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }} onClick={() => setOpen((v) => !v)}>
        <div style={{ color: C.gold, fontSize: 11, letterSpacing: 3, fontWeight: 800 }}>💰 BETTING (TGC)</div>
        <div style={{ flex: 1 }} />
        <span style={{ color: C.sage, fontSize: 16 }}>{open ? "▾" : "▸"}</span>
      </div>

      {ended && (
        <button onClick={copySummary} style={{ ...btn(true), width: "100%", marginTop: 12, fontSize: 14, padding: "11px 0", ...(copied ? { background: "#1F8F54", color: C.cream } : {}) }}>
          {copied ? "\u2713 Copied \u2014 paste into your chat" : "\u29c9 Copy round summary"}
        </button>
      )}

      {!open && (
        <div style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>
          Pot ${(bet * inIds.length).toFixed(0)} · {inIds.length} in at ${bet} — tap to see payouts
        </div>
      )}

      {open && (
        <div style={{ marginTop: 12 }}>
          {/* Bet amount */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ color: C.sage, fontSize: 13 }}>Bet per person:</span>
            {[75, 150].map((amt) => (
              <button key={amt} onClick={() => setBet(amt)} style={{ ...btn(bet === amt), fontSize: 13, padding: "6px 12px" }}>${amt}</button>
            ))}
            <input type="number" value={bet} onChange={(e) => setBet(Math.max(0, Number(e.target.value) || 0))}
              style={{ ...inputStyle, width: 90, padding: "6px 10px", fontSize: 13 }} />
          </div>

          {/* Who's in */}
          <div style={{ marginTop: 12 }}>
            <div style={{ color: C.sage, fontSize: 12, marginBottom: 6 }}>Who's betting ({inIds.length}){canPost ? "" : " — organizer sets this"}:</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {players.map((p) => {
                const on = inIds.includes(p.id);
                return (
                  <button key={p.id} onClick={() => canPost && toggle(p.id)} disabled={!canPost}
                    style={{ ...btn(on), fontSize: 12, padding: "6px 10px", opacity: on ? 1 : 0.5, cursor: canPost ? "pointer" : "default" }}>
                    {on ? "✓ " : ""}{p.display_name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pot + split */}
          <div style={{ marginTop: 14, background: C.greenLight, borderRadius: 10, padding: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ color: C.cream, fontWeight: 800, fontSize: 15 }}>Pot: ${result.pot.toFixed(0)}</div>
              <div style={{ flex: 1 }} />
              <button onClick={() => setEditSplit((v) => !v)} style={{ ...btn(false), fontSize: 11, padding: "5px 9px" }}>
                {editSplit ? "Done" : "Edit split"}
              </button>
            </div>
            {editSplit ? (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {([["segPct", "Each six-hole segment (×3)"], ["secondPct", "2nd overall"], ["firstPct", "1st overall"]] as [keyof BetSplit, string][]).map(([k, label]) => (
                  <div key={k} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ color: C.sage, fontSize: 12, flex: 1 }}>{label}</span>
                    <input type="number" value={Math.round(split[k] * 1000) / 10}
                      onChange={(e) => setSplit((s) => ({ ...s, [k]: (Number(e.target.value) || 0) / 100 }))}
                      style={{ ...inputStyle, width: 70, padding: "5px 8px", fontSize: 12 }} />
                    <span style={{ color: C.sage, fontSize: 12 }}>%</span>
                  </div>
                ))}
                <div style={{ color: C.sage, fontSize: 11 }}>
                  3 segments + 2nd + 1st = {pct(split.segPct * 3 + split.secondPct + split.firstPct)} of pot.
                  {Math.abs(split.segPct * 3 + split.secondPct + split.firstPct - 1) > 0.001 && " ⚠ Should total 100%."}
                </div>
                <button onClick={() => setSplit(DEFAULT_BET_SPLIT)} style={{ ...btn(false), fontSize: 11, padding: "5px 9px", alignSelf: "flex-start" }}>Reset to default</button>
              </div>
            ) : (
              <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                {result.pot > 0
                  ? `Each six: $${Math.round(result.pot * split.segPct)} · 2nd: $${Math.round(result.pot * split.secondPct)} · 1st: $${Math.round(result.pot * split.firstPct)}`
                  : `Each six: ${pct(split.segPct)} · 2nd: ${pct(split.secondPct)} · 1st: ${pct(split.firstPct)}`}
              </div>
            )}
          </div>

          {/* Result lines */}
          <div style={{ marginTop: 14 }}>
            <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1, fontWeight: 800 }}>PAYOUTS</div>
            {result.cleanSweep && (
              <div style={{ background: "#5A4500", borderRadius: 8, padding: "8px 10px", marginTop: 6, color: C.gold, fontSize: 13, fontWeight: 800 }}>
                🧹 CLEAN SWEEP — bets doubled!
              </div>
            )}
            <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
              {result.lines.map((l, i) => (
                <div key={i} style={{ color: C.cream, fontSize: 13, lineHeight: 1.5 }}>{l}</div>
              ))}
            </div>
          </div>

          {/* Net per player */}
          <div style={{ marginTop: 14 }}>
            <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1, fontWeight: 800 }}>NET RESULT</div>
            <div style={{ marginTop: 6 }}>
              {result.perPlayer.slice().sort((a, b) => b.net - a.net).map((p) => (
                <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, background: C.greenLight, borderRadius: 10, padding: "9px 12px", marginTop: 6 }}>
                  <div style={{ flex: 1, minWidth: 0, color: C.cream, fontWeight: 800 }}>
                    {p.name}
                    {idToIsGuest[p.id] && (() => { const sp = nameOfUid(idToGuestOf[p.id] || ""); return <div style={{ color: C.sage, fontSize: 11, fontWeight: 700 }}>guest of {sp} · {sp} {p.net >= 0 ? "is paid this" : "pays this"}</div>; })()}
                  </div>
                  <div style={{ color: C.sage, fontSize: 12 }}>won ${p.won.toFixed(2)}</div>
                  <div style={{ width: 80, textAlign: "right", fontWeight: 800, fontFamily: "Georgia, serif", fontSize: 15, color: p.net >= 0 ? C.cream : C.overRedDark }}>
                    {p.net >= 0 ? "+" : "−"}${Math.abs(p.net).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ color: C.sage, fontSize: 11, marginTop: 12 }}>
            Net = winnings minus your ${bet} ante. Payouts update live as scores come in; segments only pay once all 6 holes are entered.
          </div>

          {ended && canPost && result.pot > 0 ? <LoadNotice state={{ failed: betLs.failed, at: null }} what="what is already posted to Money" onRetry={() => setBetAsk((n) => n + 1)} /> : null}
          {ended && canPost && result.pot > 0 && (
            <div style={{ marginTop: 14, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 14 }}>
              {postedExpense ? (
                <div>
                  <div style={{ color: C.sage, fontSize: 13, fontWeight: 800 }}>Posted to Money ✓{terms ? ` · $${terms.bet} each` : ""}</div>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>Losers owe winners in the Money tab. Un-posting removes that expense.</div>
                  {needsUpdate ? (
                    <div style={{ marginTop: 10, background: "#5a3a10", color: "#f6d98a", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontWeight: 800, fontSize: 13 }}>⚠️ {scoresMoved ? "Scores changed since posting" : "The bet changed since posting"}</div>
                      <div style={{ fontSize: 12, marginTop: 3, lineHeight: 1.4 }}>The posted winnings are out of date. Re-posting corrects the amounts; recorded payments stay in place, so anyone who overpaid shows as owed back in the Money tab.</div>
                      {!terms ? <div data-bet-unknown style={{ fontSize: 12, marginTop: 6, lineHeight: 1.4, fontWeight: 800 }}>BNN didn&apos;t keep the bet this was posted at. Check the bet and the split above first: re-posting uses ${bet} each.</div> : null}
                      {!reposting ? (
                        <button onClick={() => { setReposting(true); setPostMsg(null); }} disabled={busy} style={{ ...btn(true), fontSize: 12, marginTop: 8 }}>Review &amp; re-post</button>
                      ) : (
                        <div style={{ background: C.greenLight, borderRadius: 10, padding: 12, marginTop: 8 }}>
                          <div style={{ color: C.cream, fontWeight: 800, fontSize: 13 }}>Corrected winnings</div>
                          <div style={{ marginTop: 8 }}>
                            {repostDeltas.map((r) => (
                              <div key={r.uid} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 12.5 }}>
                                <span style={{ color: C.cream }}>{r.name}</span>
                                <span style={{ fontFamily: "Georgia, serif" }}>
                                  <span style={{ color: C.sage, textDecoration: "line-through" }}>{centsNet(r.oldC)}</span>{"  "}
                                  <span style={{ fontWeight: 800, color: r.newC >= 0 ? C.cream : C.overRedDark }}>{centsNet(r.newC)}</span>
                                </span>
                              </div>
                            ))}
                          </div>
                          {postMsg && <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 6 }}>{postMsg}</div>}
                          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                            <button onClick={() => { setReposting(false); setPostMsg(null); }} disabled={busy} style={{ ...btn(false), flex: 1, fontSize: 13 }}>Cancel</button>
                            <button onClick={doRepost} disabled={busy} style={{ ...btn(true), flex: 1, fontSize: 13 }}>{busy ? "Updating…" : "Confirm & re-post"}</button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                  {reposting && needsUpdate ? null : <button onClick={doUnpost} disabled={busy} style={{ ...btn(false), fontSize: 12, marginTop: 8 }}>{busy ? "Working…" : "Un-post"}</button>}
                </div>
              ) : nonMembers.length ? (
                <div style={{ color: C.overRedDark, fontSize: 12 }}>
                  Can't post to Money — these bettors aren't in the group: {nonMembers.join(", ")}. Add them to the group first.
                </div>
              ) : !confirming ? (
                <button onClick={() => { setConfirming(true); setPostMsg(null); }} style={{ ...btn(true), width: "100%", fontSize: 14, padding: "11px 0" }}>Post winnings to Money</button>
              ) : (
                <div style={{ background: C.greenLight, borderRadius: 12, padding: 14 }}>
                  <div style={{ color: C.cream, fontWeight: 800, fontSize: 14 }}>Confirm bet winnings</div>
                  <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>Posts one “Bet” expense so losers owe winners in the Money tab.</div>
                  <div style={{ marginTop: 10 }}>
                    {result.perPlayer.slice().sort((a, b) => b.net - a.net).map((p) => (
                      <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "5px 0", fontSize: 13 }}>
                        <div style={{ minWidth: 0 }}>
                          <span style={{ color: C.cream }}>{p.name}</span>
                          {idToIsGuest[p.id] && (() => { const sp = nameOfUid(idToGuestOf[p.id] || ""); return <div style={{ color: C.sage, fontSize: 11, fontWeight: 700 }}>guest of {sp} · {sp} {p.net >= 0 ? "is paid this" : "pays this"}</div>; })()}
                        </div>
                        <span style={{ fontWeight: 800, fontFamily: "Georgia, serif", color: p.net >= 0 ? C.cream : C.overRedDark }}>{p.net >= 0 ? "+" : "−"}${Math.abs(p.net).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  {result.cleanSweep && <div style={{ color: C.gold, fontSize: 12, fontWeight: 800, marginTop: 6 }}>{"\uD83E\uDDF9"} Clean sweep — pot doubled.</div>}
                  <div style={{ fontSize: 12, marginTop: 8, fontWeight: 700, color: balanced ? C.cream : C.overRedDark }}>{balanced ? "Balances to zero ✓" : `Off by $${netSum.toFixed(2)} — not balanced`}</div>
                  {postMsg && <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 6 }}>{postMsg}</div>}
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <button onClick={() => { setConfirming(false); setPostMsg(null); }} disabled={busy} style={{ ...btn(false), flex: 1, fontSize: 13 }}>Cancel</button>
                    <button onClick={doPost} disabled={busy || !balanced} style={{ ...btn(true), flex: 1, fontSize: 13 }}>{busy ? "Posting…" : "Confirm & post"}</button>
                  </div>
                </div>
              )}
              {postMsg && !confirming && <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>{postMsg}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Group results for matchup formats: each player's low NET (or Stableford POINTS via
// the toggle) across the three sixes, both nines, and the full round. Net and points
// are computed independently and the leader is highlighted per column in whichever
// metric is shown (they usually agree, but a blow-up hole — floored at 0 in Stableford
// — can split them).
