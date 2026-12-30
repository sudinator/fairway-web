"use client";

import { SCRAMBLE_METHOD_LABEL, type ScrambleMethod } from "@/lib/scramble-method";
import { DraftBanner, ShareLinks } from "@/components/game/setup/one-step";
import { CompactTeamEditor } from "@/components/game/compact-team-editor";
import { groupShapesOk } from "@/lib/grouping";
import { decideSetupChange } from "@/lib/game-setup-policy";
import { isDraftGame } from "@/lib/one-step-create";
import { handicapRefresh, indexText, outOfDate, refreshBlocked, refreshStatus, setForGame } from "@/lib/handicap-refresh";
import { ScrambleTeamsBuilder } from "@/components/game/scramble-teams-builder";
import { scrambleSetupProblem, scrambleTeamsOf, type ScrambleGroup } from "@/lib/scramble-teams";
import { lowdownSetupProblem, lowdownCountOf, lowdownSubtitle, lowdownModeOf } from "@/lib/lowdown";
import React from "react";
import { gameTypeLabel } from "@/lib/game-create";
import { ShareLineupModal } from "@/components/share-card";
import type { CourseTee } from "@/lib/courses";
import { buildSetupSummary } from "@/lib/setup-summary";
import { C } from "@/lib/golf";
import { pkey, shapeOf, scrambleMethodOf, hasCourseHandicap } from "@/lib/game-shape";
import type { Game, Player } from "@/lib/game-types";
import { courseLabel, type Course } from "@/lib/courses";
import { ShareControl } from "@/components/game/scorecard-views";
import { OrganizerPanel, type OrganizerPanelProps } from "@/components/game/organizer-panel";
import { LegConfigEditor, IndivSegmentChoice } from "@/components/game/segment-views";
import { effectiveGroupId, TGC_GROUP_ID } from "@/lib/golf";
import type { LegConfig } from "@/lib/legs";
import { GroupsBuilder } from "@/components/game/scorecard-views";
import { btn, inputStyle, ShortDateInput } from "@/components/ui";

export type SetupTab = "overview" | "details" | "players" | "format" | "teams" | "matchups" | "groups" | "review";

export type GameSetupWorkspaceProps = {
  game: Game;
  players: Player[];
  setupTab: SetupTab;
  onSetupTabChange: (tab: SetupTab) => void;
  organizerPanelProps: OrganizerPanelProps;
  onSetGameDate: (date: string) => Promise<void>;
  courseOptions: Course[];
  onChangeCourse: (course: Course) => Promise<void>;
  onSetTeeGroup: (p: Player, group: number | null) => Promise<void>;
  /** 212.61: a unit (a matchup, a foursome) moves in one server call. */
  onSetUnitGroup?: (members: Player[], group: number | null) => Promise<void>;
  /** 212.46: Groups → Start over — clear every group (only before scores; see the setup rule "clear_groups"). */
  onClearGroups?: () => Promise<void>;
  onSetTeamGroupSlot?: (current: Player | null, next: Player | null, group: number) => Promise<void>;
  /** 211.1: save a scramble's teams (games.foursomes + tee groups). */
  onSetScrambleTeams?: (groups: ScrambleGroup[]) => Promise<void>;
  onSetAltShotFirstDriver?: (foursomeId: string, side: "a" | "b", playerKey: string) => Promise<void>;
  onSetTrifectaPairing?: (foursomeId: string, cross: boolean) => Promise<void>;
  onSetLegConfig?: (cfg: LegConfig) => void;
  getTeeGroupPolicy: (p: Player, group: number | null) => { blocked: boolean; reason?: string };
  onRandomizeGroups: () => Promise<void>;
  /** 204.1: like-plays-like matchups for team formats; captains edit afterwards. */
  onBalanceMatchups?: () => Promise<void>;
  canRandomize: boolean;
  randomizeReason: string;
  randomizing: boolean;
  groupOverflow: string[];
  isCompetitionGame?: boolean;
  /** 212.41: a saved draft — tell every player (announce_game_players) and make the game visible to them. */
  onSendToPlayers?: () => Promise<void>;
  /** Tees of the game's course, for rating/slope on the line-up card (200.0). */
  courseTees?: CourseTee[];
};

const cardStyle: React.CSSProperties = {
  background: C.greenLight,
  borderRadius: 12,
  padding: "12px 13px",
  border: `1px solid ${C.borderGreen}`,
};

export function GameSetupWorkspace({
  game,
  players,
  setupTab,
  onSetupTabChange,
  organizerPanelProps,
  onSetGameDate,
  courseOptions,
  onChangeCourse,
  onSetTeeGroup,
  onSetUnitGroup,
  onSetTeamGroupSlot,
  onSetScrambleTeams,
  onSetAltShotFirstDriver,
  onSetTrifectaPairing,
  onSetLegConfig,
  getTeeGroupPolicy,
  onRandomizeGroups,
  onBalanceMatchups,
  canRandomize,
  randomizeReason,
  randomizing,
  groupOverflow,
  isCompetitionGame = false,
  courseTees = [],
  onSendToPlayers,
  onClearGroups,
}: GameSetupWorkspaceProps) {
  // 212.41 (owner, Oct 25): a saved draft is the organizer's alone until sent; nothing can be shared before that.
  const draft = isDraftGame(game);
  const draftBanner = draft && onSendToPlayers ? <DraftBanner onSend={onSendToPlayers} /> : null;
  // Whether the line-up card is open. Local: presentation, not setup state.
  const [showLineup, setShowLineup] = React.useState(false);
  /**
   * The side games actually running, named. "None" is a real answer and must be shown as one —
   * a blank line reads as "not configured yet" rather than "nothing is running".
   */
  const sideGameSummary = React.useMemo(() => {
    const on: string[] = [];
    const scheme = (game as { leg_config?: { scheme?: string } }).leg_config?.scheme ?? "sixes";
    // Formats with no individual score never run the segment side game, whatever the config says.
    const individual = shapeOf(game).dotBasis !== "alt_shot_side";
    if (individual && scheme !== "none") {
      on.push(scheme === "nines" ? "Nines" : scheme === "total" ? "Total" : "Six-hole segments");
    }
    const contests = (game as { contests?: unknown[] }).contests;
    if (Array.isArray(contests) && contests.length) on.push(`${contests.length} side contest${contests.length === 1 ? "" : "s"}`);
    return on.length ? on.join(" \u00b7 ") : "None";
  }, [game]);

  const { usesTeams, usesMatchups, usesFoursomes } = shapeOf(game);
  const total = players.length;
  const pairings = Array.isArray(game.pairings) ? game.pairings : [];
  const foursomes = Array.isArray(game.foursomes) ? game.foursomes : [];
  const placedKeys = new Set<string>([
    ...pairings.flatMap((pr) => [pr.a, pr.b]),
    ...foursomes.flatMap((f) => [...f.a, ...f.b]),
  ]);
  const cWithHcp = players.filter((p) => hasCourseHandicap(p, game.course_par)).length;
  const cWithTeam = players.filter((p) => p.team).length;
  // 212.196: a player who plays along is in no match or team by design, so they are never "still to place" — Manage Game said
  // "Setup items remain" for as long as someone played along
  const inContest = players.filter((p) => !p.plays_along);
  const cPlaced = inContest.filter((p) => placedKeys.has(pkey(p))).length;
  const cGrouped = players.filter((p) => p.tee_group != null).length;
  const playersDone = total > 0 && cWithHcp === total;
  const teamsDone = !usesTeams || (total > 0 && cWithTeam === total);
  // 211.1: a scramble's "matchups" are its teams — complete when every player is on a valid team.
  // 212.141: a Lowdown's teams are built in the same editor — "isScramble" here means "teams built in the team builder"
  const isLowdown = game.game_type === "lowdown" && !usesTeams;
  const isScramble = (game.game_type === "scramble" || game.game_type === "lowdown") && !usesTeams;   // 212.5: a Ryder Cup scramble uses Teams + Groups
  // a no-show on a team is a setup problem only before scoring — once scores are in the teams are locked, and a player
  // marked Out mid-round simply stops counting (lib/lowdown); 212.141 cold review
  const lowdownScored = players.some((p) => (p.scores || []).some((s) => s != null));
  const scrambleProblem = isLowdown ? lowdownSetupProblem(foursomes as never, inContest.filter((p) => !p.no_show || (p.scores || []).some((s) => s != null && s > 0)).map(pkey), { count: lowdownCountOf(game as never), noShows: lowdownScored ? [] : players.filter((p) => p.no_show).map((p) => ({ key: pkey(p), name: p.display_name })) })
    : isScramble ? scrambleSetupProblem(foursomes as never, inContest.filter((p) => !p.no_show).map(pkey), (game as { scramble_mode?: string | null }).scramble_mode === "match" ? "match" : "field",
    { size: (game as { scramble_team_size?: number | null }).scramble_team_size === 1 ? 1 : null, method: ((game as { scramble_handicap?: string | null }).scramble_handicap ?? "usga") as "usga" | "gross" | "agreed",
      noShows: players.filter((p) => p.no_show).map((p) => ({ key: pkey(p), name: p.display_name })) }) : null;   // 212.33
  const matchupsDone = !usesMatchups || (isScramble ? scrambleProblem == null : total > 0 && cPlaced === inContest.length);
  const teamGroupFormat = usesTeams && (game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "trifecta" || game.game_type === "scramble");   // 212.188: a Lowdown's groups are free (not 2-a-side slots)
  // 212.5: players per side in each group — 2, or a Ryder Cup scramble session's size (212.141: or a Lowdown session's)
  const perSide = game.game_type === "scramble" ? Number((game as { scramble_team_size?: number | null }).scramble_team_size) || 2
    : game.game_type === "lowdown" ? Number((game as { lowdown_team_size?: number | null }).lowdown_team_size) || 2 : 2;
  const showGroupsTab = !usesFoursomes || teamGroupFormat || game.game_type === "lowdown";   // 212.188: a Lowdown's groups are free
  const showMatchupsTab = usesMatchups && game.game_type !== "trifecta";
  // 212.45: two a side — or the one 2 v 1 group an odd four-ball / trifecta field allows (lib/grouping groupShapesOk)
  const teamGroupsValid = teamGroupFormat && total > 0 && cGrouped === total && foursomes.length > 0 && groupShapesOk(game.game_type, foursomes.map((f) => [f.a.length, f.b.length] as [number, number]), perSide);
  const altDriversDone = game.game_type !== "alt_shot" || (foursomes.length > 0 && foursomes.every((f) => !!f.a_first && !!f.b_first));
  const lowdownFree = game.game_type === "lowdown";   // 212.188: its groups are free, so they must be set
  const groupsDone = teamGroupFormat ? (teamGroupsValid && altDriversDone) : (usesFoursomes && !lowdownFree) || (total > 0 && cGrouped === total);
  const structureDone = teamsDone && matchupsDone && groupsDone;
  const allDone = playersDone && structureDone;
  const anyScores = players.some((p) => (p.scores || []).some((s) => s != null)) || !!game.alt_shot_scoring_started_at;

  const section = setupTab === "teams" || setupTab === "matchups" || setupTab === "groups" ? "structure" : setupTab;
  const [nameEdit, setNameEdit] = React.useState(game.name);
  const [dateEdit, setDateEdit] = React.useState(String((game as any).played_at || "").slice(0, 10));
  const [dateBusy, setDateBusy] = React.useState(false);
  const [courseBusy, setCourseBusy] = React.useState(false);
  React.useEffect(() => setNameEdit(game.name), [game.name]);
  React.useEffect(() => setDateEdit(String((game as any).played_at || "").slice(0, 10)), [(game as any).played_at]);
  React.useEffect(() => {
    if (game.game_type === "trifecta" && setupTab === "matchups") onSetupTabChange("groups");
    // 211.7: a "teams" tab on a format without two global teams (scramble) shows its own editor instead.
    else if (setupTab === "teams" && !usesTeams && showMatchupsTab) onSetupTabChange("matchups");
  }, [game.game_type, onSetupTabChange, setupTab, usesTeams, showMatchupsTab]);

  const stepDefs = [
    { key: "details", label: "Game", done: !!game.name && !!game.course },
    { key: "players", label: "Players", done: playersDone },
    { key: "format", label: "Format", done: !!game.game_type },
    { key: "structure", label: "Teams", done: structureDone },
    { key: "review", label: "Review", done: allDone },
  ] as const;

  // 211.7: the Teams step opens on the editor THIS format uses. It always opened "teams" — the two-team editor —
  // so a scramble (whose teams are built in its own editor, the matchups slot) landed on the wrong one.
  const firstStructureTab = usesTeams ? "teams" : showMatchupsTab ? "matchups" : "groups";
  const openSection = (key: typeof stepDefs[number]["key"]) => {
    if (key === "structure") onSetupTabChange(firstStructureTab);
    else onSetupTabChange(key);
  };

  const structureSummary = isLowdown
    ? (scrambleProblem ?? `${scrambleTeamsOf(foursomes as never).length} teams · ${lowdownModeOf(game as never) === "match" ? "team v team" : "one leaderboard"}`)
    : isScramble
    ? (scrambleProblem ?? `${scrambleTeamsOf(foursomes as never).length} teams · ${(game as { scramble_mode?: string | null }).scramble_mode === "match" ? "team v team" : "one leaderboard"}`)
    : usesTeams
    ? `${cWithTeam}/${total} team assignments · ${cGrouped}/${total} grouped`
    : usesMatchups
      ? `${cPlaced}/${inContest.length} matched · ${cGrouped}/${total} grouped`
      : `${cGrouped}/${total} grouped`;

  const summary = [
    { key: "details" as const, title: "Game", sub: `${game.course}${(game as any).played_at ? ` · ${String((game as any).played_at).slice(0, 10)}` : ""}`, done: true },
    { key: "players" as const, title: "Players", sub: `${total} player${total === 1 ? "" : "s"} · ${cWithHcp}/${total} handicaps set`, done: playersDone },
    { key: "format" as const, title: "Format", sub: game.game_type === "lowdown" ? `Lowdown · ${usesTeams ? `Ryder Cup · ${perSide} v ${perSide} · ` : ""}${lowdownSubtitle(lowdownCountOf(game as never), usesTeams ? perSide : Number((game as { lowdown_team_size?: number | null }).lowdown_team_size) || null)} · ${game.allowance_pct ?? 100}%` : game.game_type === "scramble" ? `Scramble · ${usesTeams ? `Ryder Cup · ${perSide} v ${perSide}` : (game as { scramble_team_size?: number | null }).scramble_team_size === 1 ? "captains only" : "teams of 2 to 4"} · ${SCRAMBLE_METHOD_LABEL[scrambleMethodOf(game as never) as ScrambleMethod] ?? "USGA allowance"}` : `${game.game_type === "colosseum" ? "Colosseum · everyone plays everyone" : game.game_type.replace("fourball", "Four-ball")} · ${game.allowance_pct ?? 100}%`, done: true },
    { key: "structure" as const, title: "Teams & groups", sub: structureSummary, done: structureDone },
    { key: "review" as const, title: "Review", sub: allDone ? "Setup looks good" : "Setup items remain", done: allDone },
  ];

  if (section === "overview") {
    return (
      <div style={{ marginTop: 16 }}>
        {draftBanner}
        <div style={{ ...cardStyle, padding: 14, marginBottom: 10 }}>
          <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, fontWeight: 800 }}>{game.name}</div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 3 }}>{game.course} · {game.game_type === "fourball" ? "Four-ball" : game.game_type}</div>
          <span style={{ display: "inline-block", marginTop: 7, padding: "3px 9px", borderRadius: 999, background: anyScores ? "#5BD08A" : C.gold, color: anyScores ? "#0E241B" : "#23303A", fontSize: 11, fontWeight: 800 }}>
            {game.status === "ended" ? "FINAL" : anyScores ? "SCORING" : "SETUP"}
          </span>
        </div>
        {summary.map((s) => (
          <button key={s.key} onClick={() => openSection(s.key)} style={{ ...cardStyle, width: "100%", marginBottom: 8, color: C.cream, textAlign: "left", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 800 }}>{s.title}</div>
              <div style={{ color: C.sage, fontSize: 11.5, marginTop: 2 }}>{s.sub}</div>
            </div>
            <div style={{ width: 24, height: 24, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", background: s.done ? "#5BD08A" : C.gold, color: "#0E241B", fontWeight: 800, fontSize: 13 }}>{s.done ? "✓" : "!"}</div>
            <span style={{ color: C.sage, fontSize: 18 }}>›</span>
          </button>
        ))}
        <button style={{ ...btn(true), width: "100%", marginTop: 4 }} onClick={() => onSetupTabChange("review")}>{anyScores ? "Review game setup" : "Review & start"}</button>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 16 }}>
      {draftBanner}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <button style={{ ...btn(false), padding: "7px 10px", fontSize: 12 }} onClick={() => onSetupTabChange("overview")}>‹ Control center</button>
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 17 }}>
          {section === "details" ? "Game" : section === "players" ? "Players" : section === "format" ? "Format" : section === "structure" ? "Teams & groups" : "Review"}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "flex-start", gap: 3, marginBottom: 12 }}>
        {stepDefs.map((s, i) => {
          const active = section === s.key;
          return (
            <button key={s.key} onClick={() => openSection(s.key)} style={{ flex: 1, minWidth: 0, background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "center" }}>
              <div style={{ width: active ? 30 : 26, height: active ? 30 : 26, lineHeight: active ? "30px" : "26px", margin: "0 auto", borderRadius: 999, fontWeight: 800, fontSize: 12, background: s.done ? "#5BD08A" : active ? C.gold : "transparent", color: s.done ? "#0E241B" : active ? "#23303A" : C.sage, border: s.done || active ? "none" : "1px solid rgba(255,255,255,.25)", boxShadow: active ? `0 0 0 3px ${C.gold}` : "none" }}>{s.done ? "✓" : i + 1}</div>
              <div style={{ color: active ? C.cream : C.sage, fontSize: 11, marginTop: 3, fontWeight: active ? 700 : 400 }}>{s.label}</div>
            </button>
          );
        })}
      </div>

      {section === "details" && (
        <div>
          <div style={cardStyle}>
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>GAME INFORMATION</div>
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>GAME NAME</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <input value={nameEdit} onChange={(e) => setNameEdit(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 180 }} />
              <button style={{ ...btn(false), opacity: nameEdit.trim() && nameEdit.trim() !== game.name ? 1 : .5 }} disabled={!nameEdit.trim() || nameEdit.trim() === game.name} onClick={() => organizerPanelProps.onRename(nameEdit.trim())}>Save name</button>
            </div>

            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 14 }}>COURSE</div>
            <div style={{ ...inputStyle, marginTop: 6 }}>{game.course}</div>
            {anyScores || game.status === "ended" ? (
              <div style={{ color: C.sage, fontSize: 11, marginTop: 5 }}>{game.status === "ended" ? "The course cannot be changed on an ended game." : "Course is locked once scoring begins."}</div>
            ) : (
              <>
                <select
                  defaultValue=""
                  disabled={courseBusy || courseOptions.length === 0}
                  onChange={async (e) => {
                    const c = courseOptions.find((x) => x.id === e.target.value);
                    e.currentTarget.value = "";
                    if (!c || c.name === game.course) return;
                    setCourseBusy(true);
                    try { await onChangeCourse(c); } finally { setCourseBusy(false); }
                  }}
                  style={{ ...inputStyle, marginTop: 7, width: "100%" }}
                >
                  <option value="">{courseBusy ? "Changing course…" : "Change course…"}</option>
                  {courseOptions.filter((c) => c.name !== game.course).map((c) => <option key={c.id} value={c.id}>{courseLabel(c)}</option>)}
                </select>
                <div style={{ color: C.sage, fontSize: 11, marginTop: 5 }}>Available only before scoring. Changing course clears every player's tee so the correct new rating and slope can be selected.</div>
              </>
            )}

            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 14 }}>PLAY DATE</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, alignItems: "center", flexWrap: "wrap" }}>
              <ShortDateInput value={dateEdit} onChange={setDateEdit} />
              <button disabled={!dateEdit || dateBusy || dateEdit === String((game as any).played_at || "").slice(0,10)} onClick={async () => { setDateBusy(true); try { await onSetGameDate(dateEdit); } finally { setDateBusy(false); } }} style={{ ...btn(false), opacity: dateEdit && dateEdit !== String((game as any).played_at || "").slice(0,10) ? 1 : .5 }}>{dateBusy ? "Saving…" : "Save date"}</button>
            </div>
          </div>

          {/* 212.41 (owner, Oct 25): sharing moved to the Review tab (ShareLinks) — one place to share */}

          <div style={{ ...cardStyle, marginTop: 10 }}>
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>GAME STATUS</div>
            <div style={{ color: C.cream, fontSize: 13, marginTop: 8 }}>{game.status === "ended" ? "Final results are locked." : anyScores ? "Scoring is in progress." : "Game is active and ready for scoring."}</div>
            {game.status === "ended" ? (
              <button style={{ ...btn(false), marginTop: 10 }} onClick={organizerPanelProps.onReopen}>↺ Reopen game</button>
            ) : (
              <button style={{ ...btn(true), marginTop: 10 }} onClick={organizerPanelProps.onEnd}>🏁 End game (lock final results)</button>
            )}
          </div>

          <div style={{ ...cardStyle, marginTop: 10, border: "1px solid rgba(214,96,83,.55)" }}>
            <div style={{ color: "#F0B0A8", fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>DESTRUCTIVE ACTIONS</div>
            <div style={{ color: "#F0B0A8", fontSize: 11.5, fontWeight: 700, marginTop: 6 }}>These actions cannot be undone.</div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 10 }}>Reset clears all scoring and clocks but keeps players and game structure.</div>
            <button style={{ background: "#3F3414", color: "#E4CF86", border: `0.5px solid ${C.gold}`, borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer", marginTop: 8, fontSize: 13, display: "block" }} onClick={organizerPanelProps.onReset}>↺ Reset scores</button>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 12 }}>
              {organizerPanelProps.canDelete === false
                ? organizerPanelProps.deleteRestriction || "Only a system admin can delete a completed game."
                : "Delete permanently removes this game."}
            </div>
            {organizerPanelProps.canDelete !== false ? <button style={{ background: C.danger, color: "#F6DEDB", border: "none", borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer", marginTop: 8, fontSize: 13, display: "block" }} onClick={organizerPanelProps.onDelete}>Delete this game</button> : null}
          </div>
        </div>
      )}

      {section === "players" && <OrganizerPanel section="players" {...organizerPanelProps} />}
      {section === "format" && (
        <>
          <OrganizerPanel section="format" {...organizerPanelProps} />
          {onSetLegConfig && (game.game_type === "match" || game.game_type === "fourball" || game.game_type === "trifecta") && game.status !== "ended" && (
            <LegConfigEditor game={game} onSave={onSetLegConfig} />
          )}
          {/* 212.24: individual games choose their segment side contest; a TGC money game is three sixes */}
          {onSetLegConfig && (game.game_type === "stableford" || game.game_type === "stroke") && game.status !== "ended" && (
            <IndivSegmentChoice game={game} moneyGame={effectiveGroupId((game as { group_id?: string | null }).group_id) === TGC_GROUP_ID} onSave={onSetLegConfig} />
          )}
        </>
      )}

      {section === "structure" && (
        <>
          <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            {usesTeams && <button onClick={() => onSetupTabChange("teams")} style={{ ...btn(setupTab === "teams"), flex: 1, fontSize: 12 }}>Teams</button>}
            {showMatchupsTab && <button onClick={() => onSetupTabChange("matchups")} style={{ ...btn(setupTab === "matchups"), flex: 1, fontSize: 12 }}>{isScramble ? "Teams" : "Matchups"}</button>}
            {showGroupsTab && <button onClick={() => onSetupTabChange("groups")} style={{ ...btn(setupTab === "groups"), flex: 1, fontSize: 12 }}>Groups</button>}
          </div>
          {setupTab === "teams" && (isCompetitionGame ? (
            <div style={cardStyle}>
              <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1.2 }}>RYDER CUP TEAMS</div>
              <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 7 }}>Teams are inherited from the Ryder Cup roster and cannot be changed inside one session.</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 10, marginTop: 12 }}>
                {(game.teams || []).map((team) => (
                  <div key={team.key} style={{ border: `1px solid ${C.borderGreen}`, borderRadius: 10, padding: 10, minWidth: 0 }}>
                    <div style={{ color: C.gold, fontSize: 12, fontWeight: 800 }}>{team.name}</div>
                    {players.filter((p) => p.team === team.key).map((p) => <div key={p.id} style={{ color: C.cream, fontSize: 12, marginTop: 6, overflowWrap: "anywhere" }}>{p.display_name}</div>)}
                  </div>
                ))}
              </div>
              <div style={{ color: C.sage, fontSize: 11, marginTop: 10 }}>To change sides, return to the Ryder Cup roster before configuring its sessions.</div>
            </div>
          ) : (
            // 212.44 (owner, Oct 26): the compact team card, as in Create — one row per player, each side's colour, name
            // and strength at the top. A player who already has scores can't change team (the setup policy's rule).
            <CompactTeamEditor game={game} players={players} onSetTeam={organizerPanelProps.onSetTeam} onBalanceTeams={organizerPanelProps.onBalanceTeams}
              onRenameTeams={organizerPanelProps.onRenameTeams} onSetTeamColours={organizerPanelProps.onSetTeamColours}
              isBlocked={(p) => { const d = decideSetupChange({ game, players, action: { type: "set_team", player: p, team: null } } as never); return d.decision === "block" ? (d as { reason?: string }).reason ?? "Can't change team now." : null; }} />
          ))}
          {setupTab === "groups" && <GroupsBuilder game={game} players={players} onSetTeeGroup={onSetTeeGroup} onSetUnitGroup={onSetUnitGroup}
            onClearGroups={onClearGroups} clearGroupsBlocked={(() => { const d = decideSetupChange({ game, players, action: { type: "clear_groups" } } as never); return d.decision === "block" ? (d as { reason?: string }).reason ?? null : null; })()} onSetTeamGroupSlot={onSetTeamGroupSlot} onSetAltShotFirstDriver={onSetAltShotFirstDriver} onSetTrifectaPairing={onSetTrifectaPairing} getTeeGroupPolicy={getTeeGroupPolicy} onSaveScramble={onSetScrambleTeams} onRandomize={onRandomizeGroups} canRandomize={canRandomize} randomizeReason={randomizeReason} randomizing={randomizing} overflowIds={groupOverflow} />}
          {setupTab === "matchups" && (isScramble
            ? <div style={cardStyle}><ScrambleTeamsBuilder game={game} players={players} readOnly={anyScores || !onSetScrambleTeams} askFirst onSave={(g) => onSetScrambleTeams?.(g)} /></div>
            : <div style={{ ...cardStyle, color: C.sage, fontSize: 12 }}>Build and review matchups below. The existing matchup editor is unchanged.</div>)}
        </>
      )}

      {section === "review" && (
        <div>
          {/* 212.197 (owner, Dec 27): the reminder — before play, when a member's club handicap has moved since the game was set up */}
          {(() => {
            const club = organizerPanelProps.handicapRefresh?.clubIndexes;
            if (!club || refreshBlocked(game, players)) return null;
            const r = handicapRefresh(game, players, club);
            const late = outOfDate(r), here = setForGame(r);
            return late.length || here.length ? (<>
              {late.length ? <div data-handicaps-moved style={{ ...cardStyle, border: `1px solid ${C.gold}`, marginBottom: 10 }}>
                <div style={{ color: C.cream, fontWeight: 800, fontSize: 14 }}>{refreshStatus(r)}</div>
                <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>{late.map((c) => c.name).join(", ")}</div>
                <button type="button" onClick={() => onSetupTabChange("players")} style={{ ...btn(true), width: "100%", minHeight: 44, marginTop: 10, fontSize: 13 }}>Go to Refresh handicaps</button>
              </div> : null}
              {here.length ? <div data-handicaps-set-here style={{ ...cardStyle, marginBottom: 10 }}>
                <div style={{ color: C.sage, fontSize: 12 }}>Set for this game</div>
                {here.map((c) => <div key={c.id} style={{ color: C.cream, fontSize: 14, fontWeight: 700, marginTop: 4 }}>{c.byHand ? `${c.name} course handicap ${c.chFrom}` : `${c.name} ${indexText(c.from)}`} <span style={{ color: C.sage, fontWeight: 500 }}>(club {indexText(c.to)})</span></div>)}
              </div> : null}
            </>
            ) : null;
          })()}
          {/* The roster, as a shareable card. Opens the same modal the scorecard share uses, so
              the image, the Web Share sheet and the copy-as-text path are all one implementation. */}
          {/* 212.41 (owner, Oct 25): the game's share links live here — and only once the game is created and sent */}
          <div style={{ ...cardStyle, marginBottom: 10 }}>
            {draft ? <div data-share-after-send style={{ color: C.sage, fontSize: 12.5, lineHeight: 1.45 }}>The line-up and live scores links — and the line-up card — can be shared once you send the game to its players.</div>
              : <ShareLinks lineupToken={game.lineup_slug ?? null} liveToken={game.share_token ?? null} onShare={organizerPanelProps.onShare} />}
          </div>
          {draft ? null : <div style={{ ...cardStyle, marginBottom: 10 }}>
            <div style={{ color: C.cream, fontWeight: 800, fontSize: 14, marginBottom: 4 }}>Share the line-up</div>
            <div style={{ color: C.sage, fontSize: 11.5, marginBottom: 8 }}>
              Post this to your group chat so everyone can check their handicap, tee and team before you start.
            </div>
            <button onClick={() => setShowLineup(true)} style={{ ...btn(true), width: "100%", fontSize: 13 }}>
              View line-up card
            </button>
          </div>}
          {/* What is actually RUNNING. The reported bug was a side game nobody chose; being able to
              turn it off is half the fix, and saying plainly what is on is the other half. */}
          <div style={{ ...cardStyle, marginBottom: 10 }}>
            <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, marginBottom: 6 }}>WHAT YOU ARE PLAYING</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "3px 0" }}>
              <span style={{ color: C.sage, fontSize: 11, width: 74, flex: "none" }}>Main game</span>
              <span style={{ color: C.cream, fontSize: 14, fontWeight: 700 }}>{gameTypeLabel(game.game_type)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "3px 0" }}>
              <span style={{ color: C.sage, fontSize: 11, width: 74, flex: "none" }}>Side games</span>
              <span style={{ color: C.cream, fontSize: 14 }}>{sideGameSummary}</span>
            </div>
          </div>
          <div style={cardStyle}>
            {[
              [playersDone, "All players have tees and handicaps set"],
              [teamsDone, usesTeams ? "Team assignments are complete" : "Teams are not required"],
              [matchupsDone, isScramble ? (scrambleProblem ?? "Teams are complete") : usesMatchups ? "Matchups are complete" : "Matchups are not required"],
              [groupsDone, teamGroupFormat ? (game.game_type === "alt_shot" ? "Teams, groups and first tee players are set" : "Teams and groups define each Four-Ball match") : usesFoursomes && !lowdownFree ? "Foursomes define the playing groups" : "Tee groups are set"],
            ].map(([ok, text], i) => <div key={i} style={{ display: "flex", gap: 9, alignItems: "center", padding: "8px 0", borderBottom: i < 3 ? "1px solid rgba(255,255,255,.08)" : "none", color: C.cream, fontSize: 12.5 }}><span style={{ color: ok ? "#5BD08A" : C.gold, fontWeight: 800 }}>{ok ? "✓" : "!"}</span><span>{text}</span></div>)}
          </div>
          <div style={{ background: allDone ? "rgba(91,208,138,.12)" : "rgba(201,162,39,.12)", border: `1px solid ${allDone ? "#5BD08A" : C.gold}`, borderRadius: 12, padding: 12, marginTop: 10, color: C.cream, fontSize: 12.5, lineHeight: 1.45 }}>
            {allDone ? "Setup looks good. Return to the scorecard when you are ready to play." : "Setup is still usable — complete the highlighted items or return to any section to make changes."}
          </div>
        </div>
      )}
      {showLineup ? (
        <ShareLineupModal game={game} players={players} courseTees={courseTees} currentUserId={organizerPanelProps.user?.id ?? null}
          linkControl={draft ? null : <ShareControl game={game} onShare={organizerPanelProps.onShare} path="lineup" token={game.lineup_slug ?? game.share_token ?? null} title="Live line-up link"
            blurb="One link for the chat. It shows every player's tees, playing handicap, opponents and strokes, updates as you change pairings, and stops working when the game ends." />}
          onClose={() => setShowLineup(false)} />
      ) : null}
    </div>
  );
}
