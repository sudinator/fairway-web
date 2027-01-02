"use client";
import { noSplit } from "@/lib/no-split";
import { playerTeams, TeamHead, TeamTag } from "@/components/game/team-tag";
import { scoringDeviceHolder, holderPhrase, subscribeScoringDevice } from "@/lib/scoring-device";
import { askConfirm } from "@/components/confirm";
import { scrambleResults } from "@/lib/scramble-game";
import { holeSkip } from "@/lib/hole-skip";
import { sortByName, byName } from "@/lib/names";
import { scrambleTeamsOf, cupSideNames, type ScrambleGroup } from "@/lib/scramble-teams";
import { ScrambleMatchesBuilder } from "@/components/game/scramble-tee-groups";
import { driveTally } from "@/lib/scramble";
import { shortNamer } from "@/lib/short-names";
import React, { useEffect, useState, useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import { altShotDrivers } from "@/lib/alt-shot";
import { readAltShotSideScores } from "@/lib/alt-shot-scores";
import { canonicalAltShotGross, type AltShotScoreRow, type AltShotScoreSide } from "@/lib/alt-shot-side-scores";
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
  mergeBackupRow, playedThrough, sharedStartHole } from "@/lib/golf";
import { lowdownSitOuts, lowdownCards, lowdownTeamsOf } from "@/lib/lowdown";
import { CardKey } from "@/components/game/card-key";
import { scrambleLineupTeams, scrambleLineupMethod } from "@/components/game/scramble-lineup";
import { pkey, chBasis, shapeOf, dotStrokes, fullStrokes, strokeSets, strokeKeyLabel, opponentsOf, altShotSides, scrambleTeamHandicapFor } from "@/lib/game-shape";
import { randomTeeGroups, teamGroupSlotChoices, type GPlayer, groupShapeOk, allowsOneShortGroup } from "@/lib/grouping";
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
import { saveActiveGame, loadActiveGame, saveActiveHole, clearActiveGame, saveGameScores, loadGameScores, clearGameScores, clearAllGameScores, saveGameSnapshot, loadGameSnapshot, saveSyncedWatermark, loadSyncedWatermark, clearSyncedWatermark, rowPendingHoles } from "@/lib/draft";
import { changedCols, pickCols } from "@/lib/sync-cols";
import {
  btn,
  BottomSheet,
  inputStyle,
  Eyebrow,
  NumPicker,
  ScoreEntryCard,
  HoleScoreModal,
  ShortDateInput,
  Avatar,
  strokeGlyph,
} from "@/components/ui";
import type { Game, Player } from "@/lib/game-types";
import { teamAccent, teamColour, TEAM_COLOR_BY_NAME } from "@/lib/game-colors";
import { useNowTick } from "@/lib/use-now-tick";
import { GroupTime, MissingGroupTimes } from "@/components/game/group-times";

const supabase = createClient();

export function GroupScorecard({ readOnly = false, game, players, allPlayers, user, isMarker, markerName, onTakeOver, onRelease, onSetHole, altShotScores = [], onSetAltShotScore, onSetScrambleScore, matchOf, teeMode = false, groupLabel = "", canClaim = false, onClaimGroup, onReleaseGroup, groupLocked = false, logsForOthers, onMarkOut, courseTees = [], offline = false }: {
  readOnly?: boolean;
  game: Game; players: Player[];
  /** Every player in the game. `players` is filtered by tee group for DISPLAY; stroke bases
   *  that need the opposing side (alternate shot) must see the whole field. */
  allPlayers?: Player[];
  user: any;
  isMarker: boolean; markerName: string | null;
  onTakeOver: () => void; onRelease: () => void;
  onSetHole: (playerId: string, holeIdx: number, patch: { strokes?: number | null; putts?: number | null; fairway?: "hit" | "miss" | "left" | "right" | null; penalties?: number | null; sand?: boolean | null }) => void;
  altShotScores?: AltShotScoreRow[];
  onSetAltShotScore?: (foursomeId: string, side: AltShotScoreSide, holeIdx: number, strokes: number | null) => void;
  /** 211.1: scramble — a team's hole score and whose drive (null keeps none). */
  onSetScrambleScore?: (foursomeId: string, side: AltShotScoreSide, holeIdx: number, strokes: number | null, driveKey: string | null) => void;
  teeMode?: boolean; groupLabel?: string; canClaim?: boolean;
  /** 212.62 (owner, Oct 27): match play — which match (1-based) each column belongs to; columns arrive ordered by match. */
  matchOf?: (p: Player) => number | null;
  onClaimGroup?: () => void; onReleaseGroup?: () => void; groupLocked?: boolean;
  onMarkOut?: (p: Player) => void;
  /** 212.216: may log a side contest for somebody else (log_contest_entry); left out = whoever keeps the card */ logsForOthers?: boolean;
  courseTees?: CourseTee[];
  offline?: boolean;
}) {
  // Names shortened within the GROUP shown (lib/short-names): first name unless it collides here.
  const shortOf = shortNamer(players);
  const [edit, setEdit] = useState<{ playerId: string; holeIdx: number; vs?: Player; alt?: { foursomeId: string; side: AltShotScoreSide } } | null>(null);
  // 212.111: opening a hole that skips the group's next hole asks first ("Hole 2 hasn't been scored — score hole 2 instead?")
  type EditTarget = { playerId: string; holeIdx: number; /** 212.202: the opponent whose column was tapped */ vs?: Player; alt?: { foursomeId: string; side: AltShotScoreSide } };
  const [skipAsk, setSkipAsk] = useState<{ target: EditTarget; expectedIdx: number } | null>(null);
  const skipDismissed = useRef<Set<number>>(new Set());
  const openForScoring = (target: EditTarget) => {
    const rows = players.map((pl) => (pl.scores ?? []) as (number | null)[]);
    const skip = skipDismissed.current.has(target.holeIdx) ? null : holeSkip(rows, (game.holes_meta ?? []).length, target.holeIdx);
    if (skip) { setSkipAsk({ target, expectedIdx: skip.expectedIdx }); return; }
    setEdit(target);
  };
  useEffect(() => { if (readOnly) setEdit(null); }, [readOnly]);
  const holder = useSyncExternalStore(subscribeScoringDevice, scoringDeviceHolder, () => null);   // 212.176: which device holds scoring
  const paceNow = useNowTick();
  const allowance = game.allowance_pct ?? 100;
  const meta = game.holes_meta;
  const GREEN = "#1B7A4B", BLUE = "#1E5B8A", RED = "#C0392B";
  // Net-vs-par color: under green, level blue, over red.
  const netColor = (gross: number | null, recv: number, par: number) => {
    if (gross == null || gross <= 0) return "#8B8775";
    const net = gross - recv;
    return net < par ? GREEN : net === par ? BLUE : RED;
  };
  // ALL players, not the visible subset. `players` here is filtered by tee group for display,
  // and a stroke basis that needs the opposing side — alternate shot — returns 0 when that
  // side is filtered out, so the card showed no dots at all.
  const strokePool = allPlayers && allPlayers.length ? allPlayers : players;
  // 212.202: `vs` = a column of a player with two opponents — his strokes in THAT match
  const recvFor = (p: Player, si: number | null, vs?: Player) => (vs ? strokeSets(game, p, si, strokePool, pkey(vs)).find((r) => r.key === "opponent")?.strokes ?? 0 : dotStrokes(game, p, si, strokePool));
  // Individual (full playing handicap) strokes for the low-net / Stableford side game.
  // Only meaningful when the game uses a relative basis (match/four-ball/trifecta) — on
  // stableford/stroke the orange dots already ARE the full-handicap strokes, so we don't
  // draw a duplicate blue set.
  // Drives the blue course-handicap dots and the per-player course-Stableford column. Alternate
  // shot records no individual score, so both describe something that never happened.
  // 212.1: nor does a scramble (one ball per team — only the team's strokes exist).
  const relBasis = shapeOf(game).dotBasis !== "absolute" && game.game_type !== "alt_shot" && game.game_type !== "scramble";
  const indRecvFor = (p: Player, si: number | null) => fullStrokes(game, p, si);
  // ONE source and ONE colour per stroke basis, shared with the personal card (185.0).
  const BASIS_COLOR: Record<string, string> = {
    course: C.basisCourse, opponent: C.basisOpponent, group_low: C.basisGroupLow, alt_side: C.basisOpponent, team: C.basisOpponent,
  };
  // Each basis owns a fixed vertical slot down the LEFT EDGE of the cell — top, middle, bottom —
  // rather than stacking from the top. With three bases an 8px stack bunched them in the corner and
  // the count per slot became unreadable. A fixed slot also makes POSITION a cue that does not
  // depend on hue: your single is always the top one.
  const DOT_SLOT: Record<string, React.CSSProperties> = {
    opponent: { top: 4 },
    group_low: { top: "50%", transform: "translateY(-50%)" },
    course: { bottom: 4 },
    alt_side: { top: 4 },
    team: { top: 4 },
  };
  const cellSets = (p: Player, si: number | null, vs?: Player, again = false) =>
    // A set with only `gives` still draws — as a hollow glyph. Filtering on strokes alone meant the
    // group card never showed "you give a stroke here", which the personal card has always shown.
    // 212.202: his second column is only that match's strokes; the ones that don't change are on the first
    strokeSets(game, p, si, strokePool, vs ? pkey(vs) : undefined).filter((r) => (r.strokes > 0 || r.gives > 0) && (!again || r.key === "opponent"));

  // Column order + colour. Stableford: alphabetical. Team match: each pairing's
  // two players adjacent, with a divider between matches. Foursome formats: Pair A
  // then Pair B. Column underline uses the real team colour when teams exist.
  type AltSideMeta = { /** 212.210: false = the opponents, out in another tee group — shown, never scored here */ here: boolean; name: string; memberIds: string[]; memberNames: string[]; sideCh: number | null; receiving: boolean; matchStrokes: number; foursomeId: string; side: AltShotScoreSide };
  // 212.202 (owner, Dec 28): a player with two opponents has a column for each — `vs` names the opponent, `again` = the second
  type Col = { type: "player"; p: Player; altSide?: AltSideMeta; vs?: Player; again?: boolean } | { type: "divider" };
  const colsOf = (p: Player): Extract<Col, { type: "player" }>[] => {
    const opps = opponentsOf(game, p, strokePool) as Player[];
    return opps.length < 2 ? [{ type: "player", p }] : opps.map((vs, i) => ({ type: "player" as const, p, vs, again: i > 0 }));
  };
  // 212.196 (owner, Dec 27: a player playing along keeps "their own card"): in the one-ball formats the card's columns are
  // the TEAMS, so a player playing along — on no team — had no column, and in a scramble no way to enter a score at all
  const withRiders = (out: Col[], ps: Player[]): Col[] => {
    const riders = ps.filter((p) => p.plays_along && !p.no_show).sort((a, b) => a.display_name.localeCompare(b.display_name));
    if (riders.length) out.push({ type: "divider" });
    riders.forEach((p) => out.push({ type: "player", p }));
    return out;
  };
  const cols: Col[] = (() => {
    const ps = players;
    const gt = game.game_type;
    if (gt === "stableford") {
      return [...ps].sort((a, b) => a.display_name.localeCompare(b.display_name)).map((p) => ({ type: "player" as const, p }));
    }
    if (gt === "match" && Array.isArray(game.pairings) && game.pairings.length) {
      const byKey = (k: string) => ps.find((p) => pkey(p) === k);
      const used = new Set<string>();
      const out: Col[] = [];
      game.pairings.forEach((pr) => {
        const pair = [byKey(pr.a), byKey(pr.b)].filter((p): p is Player => !!p);
        if (!pair.length) return;
        if (out.length) out.push({ type: "divider" });
        pair.forEach((p) => { const mine = colsOf(p); out.push(mine.find((c) => c.vs && pkey(c.vs) === (pkey(p) === pr.a ? pr.b : pr.a)) ?? mine[0]); used.add(p.id); });
      });
      const rest = ps.filter((p) => !used.has(p.id)).sort((a, b) => a.display_name.localeCompare(b.display_name));
      if (rest.length && out.length) out.push({ type: "divider" });
      rest.forEach((p) => out.push({ type: "player", p }));
      return out.length ? out : ps.map((p) => ({ type: "player" as const, p }));
    }
    // SCRAMBLE (211.1): one ball per TEAM — each team in this group is one row, scores from game_alt_shot_scores.
    if (gt === "scramble" && Array.isArray(game.foursomes)) {
      const allTeams = scrambleTeamsOf(game.foursomes as never, cupSideNames(game), (k) => strokePool.find((p) => pkey(p) === k)?.display_name);   // 212.143: named after its players
      const out: Col[] = [];
      for (const f of game.foursomes) {
        if (![...f.a, ...f.b].some((uid) => ps.some((p) => pkey(p) === uid))) continue;
        for (const which of ["a", "b"] as const) {
          const members = (f[which] || []).map((uid) => strokePool.find((p) => pkey(p) === uid)).filter((p): p is Player => !!p);
          if (!members.length) continue;
          const teamName = allTeams.find((t) => t.groupId === f.id && t.side === which)?.name ?? "Team";
          const gross = canonicalAltShotGross(altShotScores, f.id, which, meta.length, null);
          if (out.length) out.push({ type: "divider" });
          out.push({ type: "player", p: { ...members[0], display_name: teamName, scores: gross },
            altSide: { name: teamName, here: members.some((m) => ps.some((p) => p.id === m.id)), memberIds: members.map((m) => m.id), memberNames: members.map((m) => m.display_name),
              sideCh: scrambleTeamHandicapFor(game, strokePool, pkey(members[0])), receiving: false, matchStrokes: 0, foursomeId: f.id, side: which } });
        }
      }
      if (out.length) return withRiders(out, ps);
    }
    // Alternate shot is one ball per side. Canonical scores now live in game_alt_shot_scores;
    // historical duplicated partner rows are read only as a backward-compatible fallback.
    // The scorecard therefore renders exactly TWO scoring entities: the two sides.
    if (gt === "alt_shot" && Array.isArray(game.foursomes)) {
      const f = game.foursomes.find((fr) => [...fr.a, ...fr.b].some((uid) => ps.some((p) => pkey(p) === uid)));
      if (f) {
        const sideInfo = altShotSides(game, strokePool, f);
        const makeSide = (ids: string[], which: "a" | "b"): Col | null => {
          const members = ids.map((uid) => strokePool.find((p) => pkey(p) === uid)).filter((p): p is Player => !!p);
          if (!members.length) return null;
          const rep = members[0];
          const legacy = members.length >= 2 ? readAltShotSideScores(members[0].scores, members[1].scores, meta.length).gross : (rep.scores || []);
          const gross = canonicalAltShotGross(altShotScores, f.id, which, meta.length, legacy);
          const teamKey = rep.team;
          const ti = Array.isArray(game.teams) ? game.teams.findIndex((t) => t.key === teamKey) : -1;
          const teamName = ti >= 0 ? game.teams![ti].name : `Team ${which === "a" ? "A" : "B"}`;
          const sideCh = which === "a" ? sideInfo.aCh : sideInfo.bCh;
          return {
            type: "player",
            p: { ...rep, display_name: teamName, scores: gross },
            altSide: { name: teamName, here: true, memberIds: members.map((m) => m.id), memberNames: members.map((m) => m.display_name), sideCh, receiving: sideInfo.receiving === which, matchStrokes: sideInfo.receiving === which ? sideInfo.strokes : 0, foursomeId: f.id, side: which },
          };
        };
        const a = makeSide(f.a || [], "a");
        const b = makeSide(f.b || [], "b");
        const out: Col[] = [];
        if (a) out.push(a);
        if (a && b) out.push({ type: "divider" });
        if (b) out.push(b);
        if (out.length) return withRiders(out, ps);
      }
    }
    if ((gt === "fourball" || gt === "trifecta") && Array.isArray(game.foursomes)) {
      const f = game.foursomes.find((fr) => [...fr.a, ...fr.b].some((uid) => ps.some((p) => pkey(p) === uid)));
      if (f) {
        // 212.111 (owner, Nov 16: two players on the same pair swapped columns mid-round): each side in the FOURSOME's
        // stored order, never the order the player rows happened to arrive in (which changes as scores sync)
        const inOrder = (ids: string[]) => ids.map((uid) => ps.find((p) => pkey(p) === uid)).filter((p): p is Player => !!p);
        const aSide = inOrder(f.a);
        const bSide = inOrder(f.b);
        const others = ps.filter((p) => !f.a.includes(pkey(p)) && !f.b.includes(pkey(p)));
        const out: Col[] = [];
        aSide.forEach((p) => out.push(...colsOf(p)));
        if (aSide.length && bSide.length) out.push({ type: "divider" });
        bSide.forEach((p) => out.push(...colsOf(p)));
        others.forEach((p) => out.push({ type: "player", p }));
        return out.length ? out : ps.map((p) => ({ type: "player" as const, p }));
      }
    }
    // 212.142 (owner: "Group scorecards — should show team names"): a Lowdown card's columns grouped by team, in the
    // team's line-up order (also the sit-out rotation's), a divider between teams; the team names ride above them
    if (gt === "lowdown") {
      const out: Col[] = [];
      const placed = new Set<string>();
      for (const t of lowdownTeamsOf(game as never, (allPlayers ?? players) as never)) {
        const mine = t.members.map((k) => ps.find((p) => pkey(p) === k)).filter((p): p is Player => !!p);
        if (!mine.length) continue;
        if (out.length) out.push({ type: "divider" });
        mine.forEach((p) => { out.push({ type: "player", p }); placed.add(p.id); });
      }
      const rest = ps.filter((p) => !placed.has(p.id));
      if (out.length && rest.length) out.push({ type: "divider" });
      rest.forEach((p) => out.push({ type: "player", p }));
      if (out.length) return out;
    }
    // 212.111: every other format alphabetical — a stable order, never the order the rows happened to arrive in
    return [...ps].sort((a, b) => a.display_name.localeCompare(b.display_name)).map((p) => ({ type: "player" as const, p }));
  })();
  // a scramble's teams have their own table (scrambleBody); every other column — and a scramble's riders — is a player's card
  const scrambleTeams = game.game_type === "scramble" && cols.some((c) => c.type === "player" && !!c.altSide);
  const ownCols = scrambleTeams ? cols.filter((c) => c.type === "player" && !c.altSide) : cols;
  const playerOrder = cols.filter((c): c is { type: "player"; p: Player } => c.type === "player").map((c) => c.p).filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i);
  /** 212.202: somebody has two columns — the card is tight, so the header uses the short labels the legend explains */
  const twoCols = cols.some((c) => c.type === "player" && !!c.vs);
  // Yardage for the hole header: if every shown player is on the same tee, use that
  // tee's yardages (resolves even for older games whose holes_meta had none);
  // otherwise fall back to the game's stored yardage.
  const refTee = playerOrder.length && playerOrder.every((p) => p.tee_name === playerOrder[0].tee_name) ? playerOrder[0].tee_name : null;
  // 212.21 (owner): a tee's yardage on a hole; null when the tee or its yardage is unknown
  const teeYds = (tee: string | null | undefined, idx: number) => (tee ? courseTees.find((x) => x.name === tee)?.yardages?.[idx] ?? null : null);
  const ydsAt = (idx: number, fallback: number | null | undefined) => (refTee ? teeYds(refTee, idx) : null) ?? fallback ?? null;
  // a group on MORE THAN ONE tee: each tee's yardage, longest first ("Blue 412 · White 388") — it used to fall back to
  // the game's one stored yardage for everyone
  const groupTees = Array.from(new Set(playerOrder.map((p) => p.tee_name).filter((t): t is string => !!t)));
  const teesAt = (idx: number) => (groupTees.length > 1
    ? groupTees.map((t) => ({ t, y: teeYds(t, idx) })).filter((x) => x.y != null).sort((a, b) => (b.y as number) - (a.y as number))
    : []);
  const colorFor = (p: Player): string => {
    if (shapeOf(game).usesTeams && Array.isArray(game.teams) && game.teams.length && p.team) {
      const ti = game.teams.findIndex((t) => t.key === p.team);
      if (ti >= 0) return teamColour(game.teams[ti], ti);
    }
    const idx = playerOrder.findIndex((x) => x.id === p.id);
    return idx % 2 === 0 ? C.overDark : "#E0C25E";
  };
  const colTmpl = `58px ${cols.map((c) => (c.type === "divider" ? "10px" : "minmax(58px, 1fr)")).join(" ")}`;
  const cell: React.CSSProperties = { position: "relative", background: C.cell, borderRadius: 6, height: 42, display: "flex", alignItems: "center", justifyContent: "center" };
  const agg: React.CSSProperties = { position: "relative", background: C.greenLight, borderRadius: 6, height: 30, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 15, fontWeight: 800 };

  // 212.22: net score badges, not Stableford points. 212.141: a Lowdown counts NETS too.
  const isStrokePlay = game.game_type === "stroke" || game.game_type === "lowdown";
  // 212.141: who sits out which hole (uneven Lowdown teams rotate) — the cell greys and says so; a score there still saves
  const sitOuts = game.game_type === "lowdown" ? lowdownSitOuts(game as never, (allPlayers ?? players) as never) : null;
  // 212.142 (item 11): the scores that COUNTED for the team, once its hole is complete — the green highlight
  const ldCards = game.game_type === "lowdown" ? lowdownCards(game as never, (allPlayers ?? players) as never) : null;
  const countedAt = (p: Player, i: number) => !!ldCards?.some((c) => c.holes[i]?.complete && c.holes[i].counted.includes(pkey(p)));
  // 212.143 (owner, Dec 2: "flag a missing score rather than ignore it … often there is 1 marker scoring so they might
  // have missed entering the score"): a blank on a hole the group has moved past — someone on the card has a score on a
  // LATER hole — is flagged on its cell and listed above the card, in every format (a team's score in a scramble or
  // alternate shot). A no-show isn't expected to score; a Lowdown sit-out needn't.
  // in PLAY order (a shotgun start on 10 runs 10..18, 1..9 — cold review): the holes the card has played through, the
  // furthest one still coming in. A team column (scramble / alternate shot) is never "a no-show" — its first member may be.
  // 212.210: only who is OUT in this group — opponents a few holes behind in another group haven't missed anything
  const cardPlayers = cols.filter((c): c is Extract<typeof c, { type: "player" }> => c.type === "player" && c.altSide?.here !== false);
  // 212.149: the server's start hole for the card's group, when it knows one, wins over the guess from the gaps
  const cardStart = sharedStartHole(cardPlayers.map((c) => c.p)), cardStartIdx = cardStart == null ? -1 : meta.findIndex((m) => m.n === cardStart);
  const cardThrough = playedThrough(cardPlayers.map((c) => (c.p.scores || []) as (number | null)[]), meta.length, false, cardStartIdx >= 0 ? cardStartIdx : null);
  const isMissing = (p: Player, i: number, team = false) => cardThrough.through[i] && i !== cardThrough.last && (team || !p.no_show) && !((p.scores?.[i] ?? 0) > 0) && !sitOuts?.get(pkey(p))?.has(i);
  const missingList = (() => {
    const byHole: { hole: number; names: string[] }[] = [];
    meta.forEach((m, i) => {
      const names = cols.filter((c): c is Extract<typeof c, { type: "player" }> => c.type === "player" && !c.again && c.altSide?.here !== false).filter((c) => isMissing(c.p, i, !!c.altSide)).map((c) => c.altSide ? c.altSide.name : c.p.display_name);
      if (names.length) byHole.push({ hole: m.n, names });
    });
    return byHole;
  })();
  // 212.210: a match whose other team is out in another group — whose scores this card takes
  const oneBall = cols.flatMap((c) => (c.type === "player" && c.altSide ? [c.altSide] : [])), theirs = oneBall.some((s) => !s.here), ours = oneBall.filter((s) => s.here).map((s) => s.name).join(" and ");
  const missingBanner = missingList.length ? (
    <div data-missing-scores role="status" style={{ background: C.card, color: C.ink, borderRadius: 10, padding: "8px 12px", marginBottom: 8, fontSize: 13, lineHeight: 1.45, boxShadow: `inset 3px 0 0 ${C.birdie}` }}>
      <b style={{ color: C.birdie }}>Missing {missingList.length === 1 ? "score" : "scores"}</b>
      {missingList.slice(0, 4).map((x) => <div key={x.hole}>Hole {x.hole}: no score for {x.names.join(", ")}</div>)}
      {missingList.length > 4 ? <div>…and {missingList.length - 4} more hole{missingList.length - 4 === 1 ? "" : "s"}</div> : null}
    </div>
  ) : null;
  // 212.142 (item 10): each team's name over its columns ("Team Hogan", or the Cup side) — one band above the holes
  const ldBand = (() => {
    if (game.game_type !== "lowdown") return null;
    const teamOf = new Map<string, string>();
    for (const t of lowdownTeamsOf(game as never, (allPlayers ?? players) as never)) for (const k of t.members) teamOf.set(k, t.members.length >= 3 ? t.short : t.name);   // 212.143: "Sud +3" for a team of 3–4
    const segs: { name: string; n: number }[] = [];
    let cur: { name: string; n: number } | null = null;
    for (const c of cols) {
      if (c.type === "divider") { cur = null; continue; }
      const name = teamOf.get(pkey(c.p)) ?? "";
      if (!cur) { cur = { name, n: 0 }; segs.push(cur); }
      cur.n++;
    }
    return segs.some((x) => x.name) ? segs : null;
  })();
  const sums = (p: Player, from: number, to: number, vs?: Player) => {
    let g = 0, net = 0, mPts = 0, cPts = 0;
    for (let i = from; i <= to && i < meta.length; i++) {
      const gross = p.scores?.[i] ?? null;
      if (gross != null && gross > 0) {
        g += gross;
        net += gross - recvFor(p, meta[i].si, vs);
        mPts += stablefordPts(gross, meta[i].par, recvFor(p, meta[i].si)) || 0;          // match handicap
        cPts += relBasis ? (stablefordPts(gross, meta[i].par, indRecvFor(p, meta[i].si)) || 0) : 0; // course handicap
      }
    }
    return { g, net, mPts, cPts };
  };

  // --- Resume where the user was scoring (survives a phone lock / app refresh) ---
  // Persist the hole whenever a cell is opened or advanced to.
  useEffect(() => {
    if (edit) saveActiveHole(game.id, edit.holeIdx);
  }, [edit?.holeIdx]);

  // On first mount with players loaded, scroll to the LAST hole that has any score — the hole
  // the scorer was working on. This shows their most recent entries (so an incomplete hole is
  // visible, not skipped) with the next holes just below. Offset by the sticky header's height
  // so the hole number stays visible instead of hiding behind it.
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current || !playerOrder.length) return;
    restoredRef.current = true;
    let target = -1;
    for (let i = meta.length - 1; i >= 0; i--) {
      if (playerOrder.some((p) => (p.scores?.[i] ?? 0) > 0)) { target = i; break; }
    }
    if (target > 0) {
      requestAnimationFrame(() => setTimeout(() => {
        const el = document.getElementById(`grphole-${target}`);
        if (!el) return;
        const hdr = document.getElementById("scorecard-sticky");
        el.style.scrollMarginTop = `${(hdr?.offsetHeight ?? 90) + 10}px`;
        el.scrollIntoView({ block: "start", behavior: "auto" });
      }, 60));
    }
  }, [playerOrder.length]);


  // 212.14 (owner): a SCRAMBLE's card — one header per team (name, team handicap, every member with their course
  // handicap, the running score) and a compact table (Hole · Par · SI · one score column per team; Out / In / Total).
  // It used the per-player layout: a crunched one-line team header and a thumb-high box per hole, 18 times over.
  // Cells open the same score editor (drives, saving and permissions unchanged).
  const scrambleBody = () => {
    const teams = cols.filter((c): c is Extract<typeof c, { type: "player" }> => c.type === "player" && !!c.altSide);
    const canEdit = (c: (typeof teams)[number]) => !readOnly && c.altSide!.here && (isMarker || c.altSide!.memberIds.some((id) => strokePool.find((x) => x.id === id)?.user_id === user?.id));
    const split = teams.some((c) => !c.altSide!.here), groupNo = (c: (typeof teams)[number]) => strokePool.find((x) => c.altSide!.memberIds.includes(x.id) && x.tee_group != null)?.tee_group ?? null;   // 212.210
    const toPar = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
    const tot = (c: (typeof teams)[number], from: number, to: number) => {
      let g = 0, net = 0, par = 0, thru = 0;
      for (let k = from; k <= to && k < meta.length; k++) {
        const v = c.p.scores?.[k] ?? null;
        if (v != null && v > 0) { g += v; net += v - recvFor(c.p, meta[k].si); par += meta[k].par; thru++; }
      }
      return { g, net, toPar: net - par, thru };
    };
    const driveOf = (c: (typeof teams)[number], k: number) => {
      const key = altShotScores.find((r) => r.foursome_id === c.altSide!.foursomeId && r.side === c.altSide!.side && r.hole_index === k)?.drive_key;
      const who = key ? strokePool.find((x) => pkey(x) === key) : null;
      return who ? shortOf(who.display_name) : null;
    };
    const working = scrambleLineupTeams(game, strokePool).filter((w) => teams.some((c) => w.key === `${c.altSide!.foursomeId}:${c.altSide!.side}`));
    const captainsOnly = game.scramble_team_size === 1, vsMatch = game.scramble_mode === "match" && game.scramble_handicap !== "gross";   // by the game, not by how many teams are on this card: two matches can share a tee group
    const grid = `40px 32px 32px repeat(${teams.length}, minmax(0, 1fr))`;
    const subRow = (label: string, from: number, to: number) => (
      <div key={label} style={{ display: "grid", gridTemplateColumns: grid, gap: 6, alignItems: "center", marginTop: 6, marginBottom: 6 }}>
        <span style={{ gridColumn: "span 3", color: C.gold, fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>{label}</span>
        {teams.map((c) => { const t = tot(c, from, to); return (
          <div key={c.p.id} style={{ background: C.greenLight, borderRadius: 8, padding: "4px 10px", textAlign: "center" }}>
            <span style={{ color: C.cream, fontSize: 15, fontWeight: 800 }}>{t.thru ? t.g : "—"}</span>
            {t.thru ? <span style={{ color: C.sage, fontSize: 11, fontWeight: 700, marginLeft: 6 }}>net {t.net}</span> : null}
          </div>
        ); })}
      </div>
    );
    return (
      <div data-scramble-card>
        {missingBanner}
        {game.scramble_handicap === "gross" && !captainsOnly ? null : <div data-scramble-method style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginBottom: 8 }}>{scrambleLineupMethod(game, working)}</div>}
        {/* one header per team */}
        <div style={{ display: "grid", gridTemplateColumns: teams.length > 1 ? "1fr 1fr" : "1fr", gap: 8, marginBottom: 10 }}>
          {teams.map((c) => {
            const t = tot(c, 0, meta.length - 1);
            return (
              <div key={c.p.id} data-scramble-team-header style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <span style={{ color: C.cream, fontSize: 16, fontWeight: 800 }}>{c.altSide!.name}</span>
                  <span style={{ color: C.gold, fontSize: 12, fontWeight: 800, whiteSpace: "nowrap" }}>{game.scramble_handicap === "gross" ? "gross" : `Team hcp ${c.altSide!.sideCh ?? "–"}`}</span>
                </div>
                {/* 212.223 (owner: "hard for me to determine if the handicaps were calculated correctly"): the working, lowest first */}
                {(() => {
                  const w = working.find((x) => x.key === `${c.altSide!.foursomeId}:${c.altSide!.side}`);
                  const row = (k: string, l: React.ReactNode, r: React.ReactNode) => <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", columnGap: 8, marginTop: 4, fontSize: 13 }}><span style={{ color: C.cream }}>{l}</span><span style={{ color: C.sage, whiteSpace: "nowrap", marginLeft: "auto" }}>{r}</span></div>;
                  const num = (x: string) => <b style={{ color: C.cream, display: "inline-block", minWidth: 24, textAlign: "right" }}>{x}</b>;
                  return <div data-scramble-working>
                    {(w?.lines ?? []).map((l, k) => row(`${l.name}${k}`, l.name, l.pct != null && l.counts != null ? <><span style={{ fontSize: 12 }}>{l.ch.toFixed(1)} × {Math.round(l.pct * 1000) / 10}%</span> {num(l.counts.toFixed(1))}</> : l.ch.toFixed(1)))}
                    {w?.raw != null ? row("total", "Total", <b style={{ color: C.cream }}>{w.raw.toFixed(1)} → {w.handicap}</b>) : null}
                    {vsMatch ? row("match", "In the match", <b style={{ color: C.cream }}>{(w?.strokes ?? 0) > 0 ? `gets ${w!.strokes}` : "plays off 0"}</b>) : null}
                  </div>;
                })()}
                <div style={{ color: C.sage, fontSize: 12, marginTop: 6, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 6 }}>
                  {/* 212.16: two deliberate lines (one wrapped awkwardly at phone width) */}
                  {split && groupNo(c) != null ? <div data-team-group>Group {groupNo(c)}{t.thru ? ` · thru ${t.thru}` : ""}</div> : null}{t.thru ? <>{split && groupNo(c) != null ? null : <div>Thru {t.thru}</div>}<div><b style={{ color: C.cream }}>{t.g}</b> gross · <b style={{ color: C.cream }}>{t.net}</b> net ({toPar(t.toPar)})</div></> : "Not started"}
                </div>
              </div>
            );
          })}
        </div>
        {/* 212.16: team v team — the match status first (the leaderboard's own calculation) */}
        {game.scramble_mode === "match" ? scrambleResults(game, strokePool as never, altShotScores as never).matches.filter((x) => teams.some((c) => c.altSide!.foursomeId === x.groupId)).map((m, _i, all) => {
          return <div key={m.groupId} data-scramble-match-status style={{ background: C.greenLight, borderRadius: 10, padding: "8px 12px", marginBottom: 10, color: C.cream, fontSize: 16, fontWeight: 800, textAlign: "center" }}>{all.length > 1 ? <span style={{ fontSize: 12, fontWeight: 700 }}>{m.name}: </span> : null}{noSplit(m.line)}{m.split && m.status.thru > 0 && !m.status.decided ? <div data-common-holes style={{ color: C.sage, fontSize: 12, fontWeight: 500, marginTop: 4 }}>Counts the {m.status.thru === 1 ? "hole" : `${m.status.thru} holes`} both teams have played</div> : null}</div>;
        }) : null}
        <CardKey sets={game.scramble_handicap === "gross" ? [] : ["team"]} teamMatch={vsMatch} allowance={allowance} initials={!!game.scramble_min_drives} />
        {/* the table */}
        <div style={{ display: "grid", gridTemplateColumns: grid, gap: 6, color: C.sage, fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
          <span>Hole</span><span>Par</span><span>SI</span>
          {teams.map((c) => <span key={c.p.id} style={{ textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{teams.length > 1 ? c.altSide!.name : "Score"}{c.altSide!.here ? null : <span data-view-only style={{ display: cupSideNames(game) ? "inline" : "block" }}>{cupSideNames(game) ? " · " : ""}view only</span>}</span>)}
        </div>
        {meta.map((m, k) => (
          <React.Fragment key={k}>
            <div id={`grphole-${k}`} style={{ display: "grid", gridTemplateColumns: grid, gap: 6, alignItems: "center", marginBottom: 6 }}>
              <span style={{ color: C.cream, fontSize: 15, fontWeight: 800 }}>{m.n}</span>
              <span style={{ color: C.cream, fontSize: 13 }}>{m.par}</span>
              <span style={{ color: C.sage, fontSize: 12 }}>{m.si ?? "–"}</span>
              {teams.map((c) => {
                const gross = c.p.scores?.[k] ?? null, recv = recvFor(c.p, m.si), drive = game.scramble_min_drives ? driveOf(c, k) : null;
                const editable = canEdit(c);
                return (
                  <div key={c.p.id} data-scramble-cell={c.altSide!.here ? "" : undefined} data-scramble-theirs={c.altSide!.here ? undefined : ""} onClick={editable ? () => { openForScoring({ playerId: c.p.id, holeIdx: k, alt: { foursomeId: c.altSide!.foursomeId, side: c.altSide!.side } }); } : undefined}
                    style={{ position: "relative", background: c.altSide!.here ? C.cell : "#D3D9CC", borderRadius: 8, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: editable ? "pointer" : "default" }}>
                    {cellSets(c.p, m.si).map((r) => (
                      <div key={r.key} style={{ position: "absolute", left: 5, top: 4, display: "flex", gap: 2 }}>
                        {Array.from({ length: Math.min(Math.max(r.strokes, r.gives), 2) }).map((_, d) => strokeGlyph(r.key, BASIS_COLOR[r.key], r.strokes === 0 && r.gives > 0, d))}
                      </div>
                    ))}
                    {c.altSide!.here && isMissing(c.p, k, true)
                      ? <span data-missing style={{ fontSize: 12, fontWeight: 800, color: C.birdie }}>no score</span>
                      : <span style={{ fontSize: 20, fontWeight: 800, color: gross != null && gross > 0 ? netColor(gross, recv, m.par) : c.altSide!.here ? "#C7C2B0" : "#8A8875" }}>{gross != null && gross > 0 ? gross : "·"}</span>}
                    {gross != null && gross > 0 ? <span style={{ position: "absolute", right: 6, bottom: 3, color: c.altSide!.here ? C.faint : C.ink, fontSize: 11, fontWeight: 700 }}>net {gross - recv}</span> : null}
                    {drive ? <span style={{ position: "absolute", left: 6, bottom: 3, color: C.ink, fontSize: 11, fontWeight: 700 }}>{drive}</span> : null}
                  </div>
                );
              })}
            </div>
            {meta.length >= 18 && k === 8 ? subRow("OUT", 0, 8) : null}
            {meta.length >= 18 && k === 17 ? subRow("IN", 9, 17) : null}
          </React.Fragment>
        ))}
        {subRow("TOTAL", 0, meta.length - 1)}
      </div>
    );
  };

  const holeCard = (i: number) => {
    const m = meta[i];
    return (
      <div key={`hc${i}`} id={scrambleTeams ? `grphole-own-${i}` : `grphole-${i}`} style={{ background: "#13352A", border: "1px solid #2E6B55", borderRadius: 10, padding: 8, marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <span style={{ color: C.cream, fontSize: 18, fontWeight: 800, lineHeight: 1 }}>Hole {m.n}</span>
          <span style={{ color: "#CFE3D8", fontSize: 13 }}>Par <b style={{ color: C.cream }}>{m.par}</b>{(() => {
            const multi = teesAt(i);
            if (multi.length > 1) return <span data-tee-yardages> · {multi.map((x, k) => <React.Fragment key={x.t}>{k ? " · " : ""}{x.t} <b style={{ color: C.cream }}>{x.y}</b></React.Fragment>)}</span>;
            const y = ydsAt(i, m.yards); return y ? <> · <b style={{ color: C.cream }}>{y}</b> yds</> : null;
          })()} · SI <b style={{ color: C.cream }}>{m.si ?? "–"}</b></span>
        </div>
        {game.game_type === "alt_shot" && Array.isArray(game.foursomes) ? (
          <div style={{ color: C.sage, fontSize: 11.5, marginBottom: 8, display: "flex", gap: 10, flexWrap: "wrap" }}>
            {(game.foursomes || []).flatMap((fr: { a?: string[]; b?: string[] }) =>
              [fr.a, fr.b].map((sideIds, si2) => {
                const first = si2 === 0 ? (fr as any).a_first : (fr as any).b_first;
                const d = altShotDrivers(sideIds, i, first);   // POSITION in the round, not the hole number
                if (!d) return null;
                const who = strokePool.find((q) => pkey(q) === d.driver);
                if (!who) return null;
                return (
                  <span key={`tee${fr ? si2 : si2}-${d.driver}`}>
                    <span style={{ color: C.gold }}>{"\u26F3"}</span>{" "}
                    <b style={{ color: C.cream, fontWeight: 700 }}>{shortOf(who)}</b> tees off
                  </span>
                );
              }),
            )}
          </div>
        ) : null}
        <div style={{ display: "flex", gap: 6 }}>
          {ownCols.map((c, ci) => {
            if (c.type === "divider") return <div key={`hd${i}-${ci}`} style={{ width: 2, alignSelf: "stretch", background: "rgba(216,178,74,0.5)", borderRadius: 6, margin: "16px 1px 0" }} />;
            const p = c.p;
            const gross = p.scores?.[i] ?? null;
            const recv = recvFor(p, m.si, c.vs);
            const indRecv = relBasis ? indRecvFor(p, m.si) : 0;
            const oPts = stablefordPts(gross, m.par, recv);                    // orange = match handicap
            const bPts = relBasis ? stablefordPts(gross, m.par, indRecv) : null; // blue = course handicap
            return (
              <div key={p.id + i + (c.vs ? pkey(c.vs) : "")} data-sits-out={sitOuts?.get(pkey(p))?.has(i) ? "" : undefined} data-missing={isMissing(p, i, !!c.altSide) ? "" : undefined} style={{ flex: 1, minWidth: 0 }}>
                {/* 212.141: a Lowdown sit-out keeps the name (whose column it is) and says "out" — no dimming (contrast) */}
                <div style={{ color: colorFor(p), fontSize: 11, fontWeight: 700, textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginBottom: 3 }}>{sitOuts?.get(pkey(p))?.has(i) ? `out · ${p.display_name}` : c.vs ? `v ${shortOf(c.vs)}` : p.display_name}</div>
                <div data-vs={c.vs ? c.vs.display_name : undefined} data-hole-cell={`${i + 1}:${p.display_name}`}
                  style={{ position: "relative", background: C.cell, borderRadius: 6, height: 56, display: "flex", alignItems: "center", justifyContent: "center", cursor: !readOnly && (isMarker || (c.altSide ? c.altSide.memberIds.some((id) => strokePool.find((x) => x.id === id)?.user_id === user?.id) : p.user_id === user?.id)) ? "pointer" : "default", outline: readOnly ? "none" : isMarker ? "1px solid #E6E0CC" : ((c.altSide ? c.altSide.memberIds.some((id) => strokePool.find((x) => x.id === id)?.user_id === user?.id) : p.user_id === user?.id) ? "1px dashed #C9BF9B" : "none") }}
                  onClick={!readOnly && (isMarker || (c.altSide ? c.altSide.memberIds.some((id) => strokePool.find((x) => x.id === id)?.user_id === user?.id) : p.user_id === user?.id)) ? () => { openForScoring({ playerId: p.id, holeIdx: i, vs: c.vs, alt: c.altSide ? { foursomeId: c.altSide.foursomeId, side: c.altSide.side } : undefined }); } : undefined}>
                  {/* One row per stroke basis, from lib/game-shape.strokeSets — the same source and the
                      same colours as the personal card (185.0). Before this the second row used
                      C.indivDot, a colour tuned for dark grounds: 1.83:1 on these cream cells, so the
                      course-handicap dots were effectively invisible here. */}
                  {cellSets(p, m.si, c.vs, c.again).map((r) => (
                    <div key={r.key} style={{ position: "absolute", left: 5, display: "flex", gap: 2, ...DOT_SLOT[r.key] }}>
                      {Array.from({ length: Math.min(Math.max(r.strokes, r.gives), 2) }).map((_, d) =>
                        strokeGlyph(r.key, BASIS_COLOR[r.key], r.strokes === 0 && r.gives > 0, d),
                      )}
                    </div>
                  ))}
                  {isMissing(p, i, !!c.altSide)
                    ? <span style={{ fontSize: 12, fontWeight: 800, color: C.birdie, textAlign: "center", lineHeight: 1.1 }}>no score</span>
                    : <span style={{ fontSize: 26, fontWeight: 800, color: gross != null && gross > 0 ? netColor(gross, recv, m.par) : "#C7C2B0" }}>{gross != null && gross > 0 ? gross : m.par}</span>}
                  {c.altSide && gross != null && gross > 0 && <span style={{ position: "absolute", bottom: 3, right: 4, color: C.faint, fontSize: 11, fontWeight: 800 }}>net {gross - recv}</span>}
                  {/* Stableford points are scored off the COURSE handicap. The second box here used to
                      show points computed on the MATCH basis — a number nobody scores — so it is gone (185.0). */}
                  {/* 212.22 (owner): in STROKE PLAY the same badge shows the hole's NET score — points decide nothing there */}
                  {c.vs && gross != null && gross > 0 ? <span data-net-v={c.vs.display_name} style={{ position: "absolute", bottom: 3, right: 3, fontSize: 11, fontWeight: 800, minWidth: 18, textAlign: "center", borderRadius: 6, background: C.green, color: "#fff" }}>{gross - recv}</span> : null}
                  {!c.vs && !c.altSide && gross != null && gross > 0 && (relBasis && !isStrokePlay ? (
                    <>
                      <span style={{ position: "absolute", bottom: 3, right: 3, minWidth: 16, height: 16, padding: "0 2px", border: `1.5px solid ${C.borderCard}`, borderRadius: 6, background: C.cellChip, color: C.ink, fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{bPts ?? 0}</span>
                    </>
                  ) : (
                    // 212.142: a counted Lowdown score — the same badge in the green "counted" highlight
                    <span data-net-badge={isStrokePlay ? "" : undefined} data-counted={countedAt(p, i) ? "" : undefined} style={{ position: "absolute", bottom: 3, right: 4, fontSize: 11, fontWeight: 800, padding: "0 6px", borderRadius: 6,
                      ...(countedAt(p, i) ? { background: C.countedFill, boxShadow: `inset 0 0 0 1.5px ${C.countedRing}`, color: C.ink } : { background: C.green, color: "#fff" }) }}>{isStrokePlay ? `net ${gross - recv}` : (oPts ?? 0)}</span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const summaryCard = (label: string, from: number, to: number) => (
    <div key={`sum${label}`} style={{ background: "#0A241C", border: "1px solid #2E6B55", borderRadius: 10, padding: 8, marginTop: 2, marginBottom: 8 }}>
      <div style={{ color: "#CFE3D8", fontSize: 11, fontWeight: 800, letterSpacing: 1.5, marginBottom: 8 }}>{label}</div>
      <div style={{ display: "flex", gap: 6 }}>
        {ownCols.map((c, ci) => {
          if (c.type === "divider") return <div key={`sd${label}-${ci}`} style={{ width: 2, alignSelf: "stretch", background: "rgba(216,178,74,0.5)", borderRadius: 6, margin: "0 1px" }} />;
          const p = c.p;
          const s = sums(p, from, to, c.vs);
          return (
            <div key={p.id + label + (c.vs ? pkey(c.vs) : "")} style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
              <div style={{ position: "relative", background: C.greenLight, borderRadius: 6, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>
                <span style={{ fontSize: 20, fontWeight: 800 }}>{s.g || "–"}</span>
                {(c.altSide || c.vs) && s.g > 0 && <span style={{ position: "absolute", bottom: 2, right: 4, color: C.sage, fontSize: 11, fontWeight: 800 }}>net {s.net}</span>}
                {/* Second Stableford box removed (185.0): it showed points computed on the MATCH
                    basis, which is not a number anyone scores. Points are off the course handicap. */}
                {!c.altSide && !c.vs && s.g > 0 && (relBasis && !isStrokePlay ? (
                  <>
                    <span style={{ position: "absolute", bottom: 3, right: 3, minWidth: 15, height: 15, padding: "0 2px", border: `1.5px solid ${C.sage}`, borderRadius: 6, color: C.cream, fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{s.cPts}</span>
                  </>
                ) : (
                  <span style={{ position: "absolute", bottom: 3, right: 4, background: C.green, color: "#E4CF86", fontSize: 11, fontWeight: 800, padding: "0 5px", borderRadius: 6 }}>{isStrokePlay ? `net ${s.net}` : s.mPts}</span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const half = meta.length >= 18 ? 9 : Math.ceil(meta.length / 2);

  return (
    <div style={{ marginTop: 16 }}>
      {readOnly ? (
        <div style={{ color: C.gold, fontSize: 12, marginBottom: 8 }}>Viewing scores — scoring is available on {holderPhrase(holder)}.</div>
      ) : offline ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#3A2A12", border: `0.5px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
          <span style={{ fontSize: 14 }}>📴</span>
          <span style={{ color: "#E4CF86", fontSize: 12, flex: 1 }}>Offline — you can’t change who’s scoring until you reconnect. The current scorer can keep entering; everything saves on this phone.</span>
        </div>
      ) : teeMode ? (
        groupLocked ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#2A2A2A", border: `0.5px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
            <span style={{ color: C.gold, fontSize: 14 }}>🔒</span>
            <span style={{ color: "#E4CF86", fontSize: 12, flex: 1 }}>{groupLabel} · final — scores locked{game.game_type === "alt_shot" || game.game_type === "scramble" ? `. ${game.game_type === "scramble" ? "A Scramble" : "Alternate Shot"} does not post individual handicap rounds.` : " and posted to each player’s Rounds tab."}</span>
          </div>
        ) : isMarker ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#3F3414", border: `0.5px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
            <span style={{ color: C.gold, fontSize: 15 }}>✎</span>
            <span style={{ color: "#E4CF86", fontSize: 12, flex: 1 }}>{theirs ? `You're keeping score for ${ours}` : `You're scoring ${groupLabel}`} — tap a cell to edit</span>
            {onReleaseGroup && <button onClick={onReleaseGroup} style={{ ...btn(false), fontSize: 11, padding: "5px 10px" }}>Hand off</button>}
          </div>
        ) : markerName ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#13352A", border: "0.5px solid #2E6B55", borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, background: "#5BD08A", boxShadow: "0 0 0 3px rgba(91,208,138,0.25)" }} />
            <span style={{ color: "#CFE3D8", fontSize: 12, flex: 1 }}>{groupLabel} · <strong style={{ color: C.cream }}>{markerName}</strong> is keeping score</span>
            {canClaim && onClaimGroup && <button onClick={async () => { if ((await askConfirm(`Take over scoring for ${groupLabel} from ${markerName}?`))) onClaimGroup(); }} style={{ ...btn(false), fontSize: 11, padding: "5px 10px" }}>Take over</button>}
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#13352A", border: "0.5px solid #2E6B55", borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
            <span style={{ color: C.sage, fontSize: 12, flex: 1 }}>No one is keeping score for {groupLabel} yet.</span>
            {canClaim && onClaimGroup
              ? <button onClick={onClaimGroup} style={{ ...btn(true), fontSize: 11, padding: "5px 10px" }}>Keep score for this group</button>
              : <span style={{ color: C.sage, fontSize: 11 }}>view only</span>}
          </div>
        )
      ) : isMarker ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#3F3414", border: `0.5px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
          <span style={{ color: C.gold, fontSize: 15 }}>✎</span>
          <span style={{ color: "#E4CF86", fontSize: 12, flex: 1 }}>You're keeping score — tap a cell to edit</span>
          <button onClick={onRelease} style={{ ...btn(false), fontSize: 11, padding: "5px 10px" }}>Hand off</button>
        </div>
      ) : markerName ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#13352A", border: "0.5px solid #2E6B55", borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: "#5BD08A", boxShadow: "0 0 0 3px rgba(91,208,138,0.25)" }} />
          <span style={{ color: "#CFE3D8", fontSize: 12, flex: 1 }}>Live · <strong style={{ color: C.cream }}>{markerName}</strong> is keeping score</span>
          <button onClick={async () => { if ((await askConfirm(`Take over scoring from ${markerName}?`))) onTakeOver(); }} style={{ ...btn(false), fontSize: 11, padding: "5px 10px" }}>Take over</button>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#13352A", border: "0.5px solid #2E6B55", borderRadius: 10, padding: "8px 12px", marginBottom: 8 }}>
          <span style={{ color: C.sage, fontSize: 12, flex: 1 }}>No one is keeping score for the group yet.</span>
          <button onClick={onTakeOver} style={{ ...btn(true), fontSize: 11, padding: "5px 10px" }}>Keep score</button>
        </div>
      )}
      {scrambleTeams ? scrambleBody() : null}
      {!ownCols.length ? null : (<>
      <CardKey sets={(() => {
        // Every basis the cells actually draw, once; the key is card-wide, so it never names one player's opponent (641032)
        const seen = new Set<string>();
        for (const p of scrambleTeams ? players.filter((x) => x.plays_along) : players) for (const m of meta) for (const r of strokeSets(game, p, m.si, strokePool)) seen.add(r.key);
        return [...seen];
      })()} allowance={allowance} box={(() => {
        const own = ownCols.some((c) => c.type === "player" && !c.altSide && !c.vs), vs = ownCols.some((c) => c.type === "player" && !!c.vs);
        const first = !own ? null : isStrokePlay ? `net score${game.game_type === "lowdown" ? "; light green = counted" : ""}` : `points${relBasis ? `, off ${strokeKeyLabel("course", allowance)}` : ""}`;
        return [first, vs ? "green = net score v that opponent" : null].filter(Boolean).join("; ") || null;
      })()} />
      <div id="scorecard-sticky" style={{ position: "sticky", top: 0, zIndex: 5, background: C.green, paddingTop: 8, paddingBottom: 10, marginBottom: 4, boxShadow: "0 6px 10px -8px rgba(0,0,0,0.55)" }}>
        {(() => {
          const starts = players.map((p) => p.clock_start).filter(Boolean) as string[];
          if (!starts.length) return null;
          const startMs = Math.min(...starts.map((s) => new Date(s).getTime()));
          const ends = players.map((p) => p.clock_end).filter(Boolean) as string[];
          const allEnded = players.length > 0 && ends.length === players.length;
          const endMs = allEnded ? Math.max(...ends.map((s) => new Date(s).getTime())) : paceNow;
          const mins = Math.max(0, Math.round((endMs - startMs) / 60000));
          const groupSize = Math.max(1, players.length);
          const targetPerHole = 6 + 2 * groupSize;
          const holesDone = Math.max(0, ...players.map((p) => (p.scores || []).filter((s) => s != null && (s as number) > 0).length));
          const behind = mins - holesDone * targetPerHole;
          const showPace = !allEnded && holesDone >= 1;
          const onPace = behind <= 10;
          return (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 14 }}>⏱</span>
              <span style={{ color: C.cream, fontWeight: 700, fontFamily: "Georgia, serif", fontSize: 16 }}>{Math.floor(mins / 60)}:{String(mins % 60).padStart(2, "0")}</span>
              <span style={{ color: C.sage, fontSize: 11 }}>{allEnded ? "round time" : "elapsed"}{holesDone >= 1 ? ` · thru ${holesDone}` : ""}</span>
              {showPace && <span style={{ flex: 1 }} />}
              {showPace && (onPace ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(91,208,138,0.15)", color: "#7FD0A0", border: "1px solid rgba(91,208,138,0.4)", borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 700 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: "#5BD08A", display: "block" }} />On pace
                </span>
              ) : (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(216,178,74,0.16)", color: "#E4CF86", border: "1px solid rgba(216,178,74,0.5)", borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 700 }}>
                  ⚑ ~{behind} min behind
                </span>
              ))}
            </div>
          );
        })()}
        <div style={{ display: "flex", gap: 6 }}>
          {ownCols.map((c, ci) => {
            if (c.type === "divider") return <div key={`lg${ci}`} style={{ width: 2, alignSelf: "stretch", background: "rgba(216,178,74,0.5)", borderRadius: 6, margin: "0 1px" }} />;
            const p = c.p;
            const mOf = (x: { p: Player; vs?: Player }) => matchOf?.(x.vs ?? x.p) ?? null;   // 212.202: his second column belongs to the second match
            const prevP = (ownCols.slice(0, ci).reverse().find((x) => x.type !== "divider") as { p: Player; vs?: Player } | undefined) ?? null;   // 212.62
            return (
              <div key={p.id + (c.vs ? pkey(c.vs) : "")} data-match-col={mOf(c) ?? undefined} data-card-col={p.display_name} data-card-vs={c.vs?.display_name} style={{ flex: 1, minWidth: 0, textAlign: "center", padding: "4px 2px", borderBottom: `2px solid ${colorFor(p)}`,
                  ...(matchOf && prevP && mOf(c) !== mOf(prevP) ? { borderLeft: `1px solid ${C.borderCard}`, marginLeft: 4 } : {}) }}>
                {matchOf && (!prevP || mOf(c) !== mOf(prevP)) && mOf(c) != null
                  ? <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginBottom: 3 }}>MATCH {mOf(c)}</div>
                  : matchOf ? <div style={{ fontSize: 11, marginBottom: 3 }}>&nbsp;</div> : null}
                {c.altSide ? (
                  <>
                    <div style={{ color: C.cream, fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.altSide.name}</div>
                    <div style={{ color: C.sage, fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.altSide.memberNames.map((n) => shortOf(n)).join(" / ")}</div>
                    {game.game_type !== "scramble" ? <div style={{ color: C.sage, fontSize: 11 }}>playing hcp {c.altSide.sideCh == null ? "–" : Number(c.altSide.sideCh.toFixed(2))}</div> : null}
                    {game.game_type === "scramble"
                      ? <div style={{ color: C.gold, fontSize: 11, fontWeight: 700 }}>{game.scramble_handicap === "gross" ? "gross" : `team hcp ${c.altSide.sideCh ?? "–"}`}</div>
                      : <div style={{ color: c.altSide.receiving ? C.gold : C.sage, fontSize: 11, fontWeight: 700 }}>{c.altSide.receiving ? `gets ${c.altSide.matchStrokes}` : "plays scratch"}</div>}
                  </>
                ) : (
                  <>
                    <div style={{ display: "flex", justifyContent: "center", marginBottom: 3 }}><Avatar src={p.avatar_url} name={p.display_name} cssSize="min(54px, 90%)" accent={colorFor(p)} /></div>
                    <div style={{ color: C.cream, fontSize: 12, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.display_name}{p.is_guest ? " ·G" : ""}</div>
                    {/* 212.186: plays along — on the card, counting for nothing in the contest */}
                    {p.plays_along ? <div data-plays-along-tag style={{ display: "inline-block", background: C.gold, color: C.green, fontSize: 11, fontWeight: 800, letterSpacing: .4, borderRadius: 6, padding: "4px 10px", marginBottom: 2 }}>PLAYS ALONG</div> : null}
                    {c.vs ? (() => {
                      const hs = meta.map((m) => strokeSets(game, p, m.si, strokePool, pkey(c.vs!)).find((r) => r.key === "opponent"));
                      const gets = hs.reduce((a, r) => a + (r?.strokes ?? 0), 0), gives = hs.reduce((a, r) => a + (r?.gives ?? 0), 0);
                      return <div data-vs-head style={{ color: C.gold, fontSize: 11, fontWeight: 800 }}>
                        <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>v {shortOf(c.vs)}</div>
                        <div style={{ color: C.sage, fontWeight: 700, whiteSpace: "nowrap" }}>{gets ? `gets ${gets}` : gives ? `gives ${gives}` : "level"}</div>
                      </div>;
                    })() : null}
                    {(() => {
                      const matchHcp = meta.reduce((a, m) => a + recvFor(p, m.si), 0);
                      const courseHcp = meta.reduce((a, m) => a + indRecvFor(p, m.si), 0);
                      if (!relBasis) return <div style={{ color: C.sage, fontSize: 11 }}>hcp {matchHcp}</div>;
                      const line = (key: string, color: string, label: string, val: number) => (<div style={{ color: C.sage, fontSize: 11, display: "flex", alignItems: "center", justifyContent: "center", gap: 3, whiteSpace: "nowrap" }}><span style={{ display: "inline-flex", flex: "none" }}>{strokeGlyph(key, color, false, key)}</span>{twoCols ? ({ course: "hcp", group_low: "low" }[key] ?? label) : label} {val}</div>);
                      // Totals per basis, labelled by basis. Header sits on dark green.
                      const sets = strokeSets(game, p, null, strokePool).filter((r) => !c.vs || (!c.again && r.key !== "opponent"));
                      const totalFor = (key: string) => meta.reduce((a, m) => a + (strokeSets(game, p, m.si, strokePool).find((r) => r.key === key)?.strokes || 0), 0);
                      const DARKH: Record<string, string> = {
                        course: C.basisCourseDark, opponent: C.basisOpponentDark, group_low: C.basisGroupLowDark, alt_side: C.basisOpponentDark,
                      };
                      return <>{sets.map((r) => line(r.key, DARKH[r.key], r.label, totalFor(r.key)))}</>;
                    })()}
                    {p.tee_name && <div style={{ color: C.sage, fontSize: 11, opacity: 0.8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.tee_name}</div>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {scrambleTeams ? null : missingBanner}
      {ldBand ? (
        <div data-team-band style={{ display: "flex", gap: 6, margin: "0 8px 6px" }}>
          {ldBand.map((sg, k) => (
            <React.Fragment key={k}>
              {k ? <div style={{ width: 4 }} /> : null}
              <div data-team-band-name={sg.name} style={{ flex: sg.n, minWidth: 0, color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, textAlign: "center", borderBottom: `1px solid ${C.borderGreen}`, paddingBottom: 2, overflowWrap: "anywhere" }}>{sg.name.toUpperCase()}</div>
            </React.Fragment>
          ))}
        </div>
      ) : null}
      {(() => {
        const nodes: React.ReactNode[] = [];
        meta.forEach((_, i) => {
          nodes.push(holeCard(i));
          if (meta.length >= 18 && i === 8) nodes.push(summaryCard("OUT", 0, 8));
          if (meta.length >= 18 && i === 17) nodes.push(summaryCard("IN", 9, 17));
        });
        nodes.push(summaryCard("TOT", 0, meta.length - 1));
        return nodes;
      })()}
      </>)}

      {!readOnly && skipAsk ? (
        <BottomSheet dismissOnBackdrop={false} onClose={() => setSkipAsk(null)} maxWidth={440}
          header={<div style={{ padding: 16, marginRight: 32, color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 700 }}>Hole {skipAsk.target.holeIdx + 1}?</div>}>
          <div data-hole-skip-ask style={{ color: C.cream, fontSize: 14, lineHeight: 1.5 }}>
            Hole {skipAsk.expectedIdx + 1} hasn’t been scored yet. You’re probably on hole {skipAsk.expectedIdx + 1}.
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button type="button" data-hole-skip-anyway onClick={() => { skipDismissed.current.add(skipAsk.target.holeIdx); setEdit(skipAsk.target); setSkipAsk(null); }} style={{ ...btn(false), flex: 1 }}>Score hole {skipAsk.target.holeIdx + 1}</button>
            <button type="button" data-hole-skip-switch onClick={() => { setEdit({ ...skipAsk.target, holeIdx: skipAsk.expectedIdx }); setSkipAsk(null); }} style={{ ...btn(true), flex: 1 }}>Score hole {skipAsk.expectedIdx + 1}</button>
          </div>
        </BottomSheet>
      ) : null}
      {!readOnly && edit && (() => {
        const p = players.find((x) => x.id === edit.playerId);
        const m = meta[edit.holeIdx];
        if (!p || !m) return null;
        const sideCol = cols.find((c): c is Extract<Col, { type: "player" }> => c.type === "player" && !!c.altSide && c.p.id === edit.playerId);
        const displayP = sideCol?.p || p;
        const gross = displayP.scores?.[edit.holeIdx] ?? null;
        const putts = p.putts?.[edit.holeIdx] ?? null;
        const fw = p.fairways?.[edit.holeIdx] ?? null;
        const penN = p.penalties?.[edit.holeIdx] || 0;
        const sandOn = !!p.sand?.[edit.holeIdx];
        const recv = recvFor(p, m.si, edit.vs);
        const order = cols.flatMap((c) => (c.type === "player" && !c.altSide ? [c.p] : []));   // 212.196: players, never a team's column
        const scoreLocked = sideCol?.altSide ? false : (!isMarker && !!p.user_id && p.user_id === user?.id); // alternate shot edits the SIDE; ordinary non-marker self-row stays stats-only
        const goNext = () => {
          if (sideCol?.altSide) {
            const sideCols = cols.filter((c): c is Extract<Col, { type: "player" }> => c.type === "player" && !!c.altSide?.here);
            const idx = sideCols.findIndex((c) => c.altSide!.foursomeId === sideCol.altSide!.foursomeId && c.altSide!.side === sideCol.altSide!.side);
            for (let k = 1; k <= sideCols.length; k++) {
              const cand = sideCols[(idx + k) % sideCols.length];
              if ((cand.p.scores?.[edit.holeIdx] ?? null) == null) {
                setEdit({ playerId: cand.p.id, holeIdx: edit.holeIdx, alt: { foursomeId: cand.altSide!.foursomeId, side: cand.altSide!.side } });
                return;
              }
            }
            setEdit(null);
            return;
          }
          const needs = (pl: Player) => !pl.no_show && pl.id !== edit.playerId && ((pl.scores?.[edit.holeIdx] ?? null) == null || (pl.scores?.[edit.holeIdx] ?? 0) <= 0);
          const idx = order.findIndex((x) => x.id === edit.playerId);
          for (let k = 1; k <= order.length; k++) {
            const cand = order[(idx + k) % order.length];
            if (needs(cand)) { setEdit({ playerId: cand.id, holeIdx: edit.holeIdx }); return; }
          }
          setEdit(null);
        };
        return (
          <HoleScoreModal
            title={`${sideCol?.altSide ? `${sideCol.altSide.name} · ${game.game_type === "scramble" ? "team" : "playing"} hcp ${sideCol.altSide.sideCh == null ? "–" : Number(sideCol.altSide.sideCh.toFixed(2))}` : p.display_name} · Hole ${m.n}`}
            par={m.par}
            si={m.si ?? null}
            yardage={teeYds(strokePool.find((x) => x.id === edit.playerId)?.tee_name, edit.holeIdx) ?? ydsAt(edit.holeIdx, m.yards)}   /* 212.21: the tapped player's tee */
            strokes={gross}
            putts={putts}
            fairway={fw}
            penalties={penN}
            sand={sandOn}
            recv={recv}
            sets={cellSets(displayP, m.si, edit.vs)}
            showFairway={!sideCol?.altSide}
            showPutts={!sideCol?.altSide}
            showPenalties={!sideCol?.altSide}
            scoreLocked={scoreLocked}
            lockedByName={markerName}
            onPatch={(patch) => { if (sideCol?.altSide && edit.alt && game.game_type === "scramble" && onSetScrambleScore) { onSetScrambleScore(edit.alt.foursomeId, edit.alt.side, edit.holeIdx, patch.strokes ?? null, scrambleDriveAt(altShotScores, edit.alt.foursomeId, edit.alt.side, edit.holeIdx)); } else if (sideCol?.altSide && edit.alt && onSetAltShotScore) { onSetAltShotScore(edit.alt.foursomeId, edit.alt.side, edit.holeIdx, patch.strokes ?? null); } else if (scoreLocked) { const { strokes: _s, ...statsOnly } = patch; onSetHole(p.id, edit.holeIdx, statsOnly); } else { onSetHole(p.id, edit.holeIdx, patch); } }}
            onNext={scoreLocked ? () => { const ni = edit.holeIdx + 1; if (ni < meta.length) setEdit({ playerId: p.id, holeIdx: ni }); else setEdit(null); } : goNext}
            onClose={() => setEdit(null)}
            belowPicker={game.game_type === "scramble" && sideCol?.altSide && edit.alt && game.scramble_min_drives && onSetScrambleScore ? (() => {
              const team = sideCol.altSide!; const alt = edit.alt!;
              const keys = team.memberIds.map((id) => { const q = strokePool.find((x) => x.id === id); return q ? pkey(q) : id; });
              const drives = Array.from({ length: meta.length }, (_, hi) => scrambleDriveAt(altShotScores, alt.foursomeId, alt.side, hi));
              const tally = driveTally(drives, keys, game.scramble_min_drives ?? null, meta.length);
              const current = drives[edit.holeIdx];
              return (
                <div data-scramble-drives style={{ marginTop: 10 }}>
                  <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>WHOSE DRIVE?</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                    {keys.map((k, ki) => (
                      <button key={k} type="button" onClick={() => onSetScrambleScore(alt.foursomeId, alt.side, edit.holeIdx, gross ?? null, current === k ? null : k)}
                        style={{ ...btn(current === k), padding: "8px 12px", fontSize: 12 }}>{shortOf(team.memberNames[ki])} {tally.counts[k] ?? 0}{current === k ? " ✓" : ""}</button>
                    ))}
                  </div>
                  {tally.needs.length ? <div style={{ color: C.gold, fontSize: 11.5, marginTop: 6 }}>{tally.needs.map((x) => `${shortOf(team.memberNames[keys.indexOf(x.player)])} needs ${x.more} more${x.short ? " — can no longer make it" : ""}`).join(" · ")} · {tally.needs[0].holesLeft} holes left</div> : null}
                </div>
              );
            })() : <ContestHoleChip gameId={game.id} hole={m.n} players={players} userId={user.id} myName={players.find((x: Player) => x.user_id === user.id)?.display_name || "Me"} canLogOthers={logsForOthers ?? !!isMarker} />}
          />
        );
      })()}
      {isMarker && onMarkOut && !groupLocked && (
        <div style={{ marginTop: 14, borderTop: `0.5px solid ${C.borderCard}`, paddingTop: 12 }}>
          <div style={{ color: C.sage, fontSize: 11, marginBottom: 7 }}>Someone leave early? Tap to mark them out. The holes they've played still count; {(game.game_type === "fourball" || game.game_type === "trifecta") ? "the holes they didn't play score net double bogey for their team" : game.game_type === "match" ? "the match stands on the holes already played" : "their unplayed holes score nothing"}.</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {players.map((p) => (
              <button key={p.id} onClick={() => onMarkOut(p)}
                style={{ border: `1px solid ${p.no_show ? "#E08A5B" : C.borderCard}`, background: p.no_show ? "#5A2E22" : "transparent", color: p.no_show ? "#F2B894" : C.sage, borderRadius: 999, padding: "6px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                {p.no_show ? `${p.display_name} · out ✓` : p.display_name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Organizer/admin score-change history for a game (reads migration 0042's audit log).
/** 212.45/212.46: "Start over" for the groups — clears every group choice. In Manage Game it's allowed only before scores
 * are entered (the setup rule "clear_groups"); when blocked, tapping it explains how to redo the groups instead. */
function GroupsStartOver({ onClear, blocked, disabled }: { onClear: () => Promise<void>; blocked?: string | null; disabled?: boolean }) {
  const [why, setWhy] = React.useState<string | null>(null);
  return (
    <>
      <button data-groups-start-over disabled={disabled} onClick={() => { if (blocked) setWhy(blocked); else { setWhy(null); void onClear(); } }}
        style={{ ...btn(false), fontSize: 13, marginLeft: 8, opacity: blocked ? 0.75 : 1 }}>Start over</button>
      {why ? <div data-groups-start-over-blocked style={{ color: C.gold, fontSize: 12, lineHeight: 1.45, marginTop: 8 }}>{why}</div> : null}
    </>
  );
}

export function GroupsBuilder({ game, players, onSetTeeGroup, onSetUnitGroup, onSetTeamGroupSlot, onSetAltShotFirstDriver, onSetTrifectaPairing, onBalanceMatchups, onClearGroups, clearGroupsBlocked, getTeeGroupPolicy, onSaveScramble, onRandomize, canRandomize = false, randomizeReason = "", randomizing = false, overflowIds = [] }: {
  game: Game; players: Player[];
  onSetTeeGroup: (p: Player, group: number | null) => Promise<void>;
  onSetTeamGroupSlot?: (current: Player | null, next: Player | null, group: number) => Promise<void>;
  onSetAltShotFirstDriver?: (foursomeId: string, side: "a" | "b", playerKey: string) => Promise<void>;
  onSetTrifectaPairing?: (foursomeId: string, cross: boolean) => Promise<void>;
  /** 212.210: a Ryder Cup scramble's matches and each team's tee group, in one save */
  onSaveScramble?: (groups: ScrambleGroup[]) => Promise<void> | void;
  getTeeGroupPolicy?: (p: Player, group: number | null) => { blocked: boolean; reason?: string };
  onRandomize?: () => Promise<void>;
  canRandomize?: boolean; randomizeReason?: string; randomizing?: boolean; overflowIds?: string[];
  onBalanceMatchups?: () => Promise<void>;
  /** 212.45 (owner, Oct 26): clear every group choice — "if I build balanced groups and don't like it, start over". */
  /** 212.61: move every member of a unit in one save (Manage Game: one server call; Create: one draft change). */
  onSetUnitGroup?: (members: Player[], group: number | null) => Promise<void>;
  onClearGroups?: () => Promise<void>;
  /** Why Start over isn't allowed right now (scores entered) — shown when tapped. */
  clearGroupsBlocked?: string | null;
}) {
  const byKey = (k: string) => players.find((p) => pkey(p) === k) || null;
  const groupOptions = Array.from({ length: Math.max(2, Math.ceil(players.length / 2) + 1) }, (_, i) => i + 1);

  type Unit = { id: string; label: string; members: Player[] };
  const pairings = Array.isArray(game.pairings) ? game.pairings : [];
  const foursomes = Array.isArray(game.foursomes) ? game.foursomes : [];
  let units: Unit[];
  const sh = shapeOf(game);
  const teamGroupsOwnStructure = sh.usesTeams && (game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "trifecta" || game.game_type === "scramble"
    || sh.skinsStyle === "team_2v2");   // 212.5: + a Ryder Cup scramble; 212.65: + best-ball team skins (a 2 v 2 game — its groups ARE its matches)
  const scoringStarted = players.some((p) => (p.scores || []).some((x) => x != null) || p.group_locked) || !!game.alt_shot_scoring_started_at;
  // 212.188 (owner, Dec 27: a 3 v 3 Lowdown with 12 players had to go out as four threesomes): a Lowdown's teams are who
  // SCORES together, own ball — who RIDES together is free, any 2–4 mix, so its units are the players, not its teams
  const lowdownFree = game.game_type === "lowdown";
  if (sh.usesFoursomes && foursomes.length && !teamGroupsOwnStructure && !lowdownFree) {
    units = foursomes.map((f, i) => ({
      id: f.id || `f${i}`,
      label: f.name || `Foursome ${i + 1}`,
      members: [...f.a, ...f.b].map(byKey).filter((p): p is Player => !!p),
    }));
  } else if (sh.usesMatchups && !sh.usesFoursomes && pairings.length) {
    units = pairings.map((pr, i) => {
      const members = [byKey(pr.a), byKey(pr.b)].filter((p): p is Player => !!p);
      return { id: `m${i}`, label: members.map((m) => m.display_name).join(" v ") || `Match ${i + 1}`, members };
    });
    // 212.186: a player who plays along is in no match — their own unit, so they can ride with a group
    const paired = new Set(pairings.flatMap((pr) => [pr.a, pr.b]));
    for (const p of sortByName(players.filter((x) => x.plays_along && !paired.has(pkey(x))))) units.push({ id: p.id, label: p.display_name, members: [p] });
  } else {
    units = sortByName(players).map((p) => ({ id: p.id, label: p.display_name, members: [p] }));   // 212.48: alphabetical
  }

  // 212.184 (owner, Dec 27: "put the team name after each player so it is easier to create groups" — every team format,
  // Cup or not): the team's name in its colour after the name, wherever a player is listed here
  // 212.195: the shared tag — also a club Lowdown's own teams, which no player row carries
  const teamOf = playerTeams(game, players);
  // 212.216 (owner): the team is said once where it can be — a match row always has the first team on the left, under one heading; a group's card lists
  // each team under its name. The tag stays on a single player's row and in a club Lowdown, whose teams have no side.
  const twoTeams = Array.isArray(game.teams) && game.teams.length === 2 ? game.teams.map((t, i) => ({ key: t.key, name: t.name, colour: teamColour(t, i) })) : null;
  const bySide = (ms: Player[]) => { if (!twoTeams) return ms; const at = (p: Player) => { const i = twoTeams.findIndex((t) => t.key === p.team); return i < 0 ? 2 : i; }; return [...ms].sort((x, y) => at(x) - at(y)); };
  const teamIn = (p: Player) => twoTeams?.find((t) => t.key === p.team) ?? null;
  const headOf = (p: Player, before?: Player) => !twoTeams || (before && teamIn(before)?.key === teamIn(p)?.key) ? null : teamIn(p) ?? { name: "Not on a team", colour: C.sage };
  const isMatchRow = (u: Unit) => !!twoTeams && u.members.length === 2 && u.members[0].team !== u.members[1].team && u.members.every((m) => twoTeams.some((t) => t.key === m.team));
  const alongTag = (p: Player) => p.plays_along ? <span data-plays-along-tag style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: .6, marginLeft: 6, whiteSpace: "nowrap" }}>PLAYS ALONG</span> : null;
  const teamTag = (p: Player) => {
    // 212.186: a player who plays along is tagged so nobody looks for their match
    return <><TeamTag team={teamOf(p)} />{alongTag(p)}</>;
  };
  const unitGroup = (u: Unit): number | null => {
    const gs = Array.from(new Set(u.members.map((m) => m.tee_group ?? null)));
    return gs.length === 1 ? gs[0] : null;
  };
  // 212.61: a unit (a matchup, a foursome) moves as ONE save when the caller offers it; otherwise member by member
  const assign = async (u: Unit, g: number | null) => {
    if (onSetUnitGroup && u.members.length > 1) { await onSetUnitGroup(u.members, g); return; }
    for (const m of u.members) await onSetTeeGroup(m, g);
  };
  const teeGroups = Array.from(new Set(players.map((p) => p.tee_group).filter((g): g is number => g != null))).sort((a, b) => a - b);
  const firstGroup = teeGroups.length ? Math.min(...teeGroups) : null;

  if (teamGroupsOwnStructure && game.game_type === "scramble") return <ScrambleMatchesBuilder game={game} players={players} onSave={onSaveScramble} onSetTeeGroup={onSetTeeGroup} onBalance={onBalanceMatchups ?? onRandomize} canBalance={canRandomize} balanceReason={randomizeReason} busy={randomizing}
    startOver={onClearGroups && (foursomes.length || players.some((p) => p.tee_group != null)) ? <GroupsStartOver onClear={onClearGroups} blocked={clearGroupsBlocked} disabled={randomizing} /> : null} />;
  if (teamGroupsOwnStructure && Array.isArray(game.teams) && game.teams.length === 2) {
    return <TeamGroupsBuilder game={game} players={players} onSetTeeGroup={onSetTeeGroup} onClearGroups={onClearGroups} clearGroupsBlocked={clearGroupsBlocked} onSetTeamGroupSlot={onSetTeamGroupSlot} onSetAltShotFirstDriver={onSetAltShotFirstDriver} onSetTrifectaPairing={onSetTrifectaPairing} onBalanceMatchups={onBalanceMatchups} onRandomize={onRandomize} canRandomize={canRandomize} randomizeReason={randomizeReason} randomizing={randomizing} />;
  }

  return (
    <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 12 }}>
      <Eyebrow>GROUPS · WHO TEES OFF TOGETHER</Eyebrow>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>
        {lowdownFree
          ? "Who tees off together — any mix of 2 to 4. A Lowdown team scores from its members' own cards wherever they play, so the groups needn't follow the teams."
          : teamGroupsOwnStructure
          ? "Assign each player to a playing group. For Four-Ball and Alternate Shot, the two teams inside that group automatically define the match — no separate Matchups step."
          : foursomes.length
          ? "Each foursome is already a group — set the group number to order who tees off first."
          : pairings.length
          ? "Put the matches that tee off together in the same group — usually two matches make a foursome."
          : "Split players into the groups that tee off together (foursomes, 3-balls, or 2-balls). One scorer per group keeps the cards, or players score themselves."}
      </div>
      {scoringStarted && (
        <div style={{ background: "rgba(201,162,39,.12)", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "9px 11px", color: C.cream, fontSize: 11.5, lineHeight: 1.45, marginTop: 10 }}>
          Scoring is in progress. Players who have scored, and finished/locked groups, cannot be moved. An unscored player may join an active group with confirmation.
        </div>
      )}

      {/* 212.60 (owner, Oct 27): match play — the units are the matchups, so no shuffle (it would split them), but Start over */}
      {!!pairings.length && (onRandomize || onClearGroups) ? (
        <div style={{ marginTop: 12 }}>
          {onRandomize ? <button data-build-match-groups onClick={() => { if (canRandomize) onRandomize(); }} disabled={!canRandomize || randomizing}
            style={{ ...btn(true), fontSize: 13, opacity: canRandomize && !randomizing ? 1 : 0.62 }}>{randomizing ? "Building…" : "🎲 Build groups — two matches each"}</button> : null}
          {onClearGroups && players.some((p) => p.tee_group != null) ? <GroupsStartOver onClear={onClearGroups} blocked={clearGroupsBlocked} disabled={randomizing} /> : null}
        </div>
      ) : null}
      {onRandomize && (teamGroupsOwnStructure || !foursomes.length || lowdownFree) && !pairings.length && (
        <div style={{ marginTop: 12 }}>
          <button
            onClick={() => { if (canRandomize) onRandomize(); }}
            disabled={!canRandomize || randomizing}
            style={{ ...btn(true), fontSize: 13, opacity: canRandomize && !randomizing ? 1 : 0.62, cursor: canRandomize && !randomizing ? "pointer" : "not-allowed" }}>
            {randomizing ? "Shuffling…" : "🎲 Randomize groups"}
          </button>
          {onClearGroups && players.some((p) => p.tee_group != null) ? <GroupsStartOver onClear={onClearGroups} blocked={clearGroupsBlocked} disabled={randomizing} /> : null}
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6, lineHeight: 1.45 }}>
            {canRandomize
              ? "Shuffles everyone into balanced foursomes. Guests stay in their sponsor's group. You can still fine-tune below."
              : randomizeReason}
          </div>
          {overflowIds.length > 0 && (
            <div style={{ marginTop: 8, background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 8, padding: "9px 11px", color: C.gold, fontSize: 12, lineHeight: 1.45 }}>
              {overflowIds.length} guest{overflowIds.length === 1 ? "" : "s"} couldn&apos;t be auto-placed (a member brought more than three): {overflowIds.map((id) => players.find((p) => p.id === id)?.display_name || "guest").join(", ")}. Assign {overflowIds.length === 1 ? "them" : "each"} to a group below.
            </div>
          )}
        </div>
      )}

      {twoTeams && units.some(isMatchRow) ? <div data-match-sides style={{ display: "flex", gap: 6, fontSize: 12, marginTop: 14 }}><TeamHead team={twoTeams[0]} /><span style={{ color: C.sage }}>v</span><TeamHead team={twoTeams[1]} /></div> : null}
      {units.map((u) => {
        const g = unitGroup(u);
        return (
          <div key={u.id} style={{ background: C.greenLight, borderRadius: 10, padding: 12, marginTop: 10, border: `1px solid ${C.borderCard}`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: C.cream, fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis" }}>
                {u.members.length === 1 ? <>{u.label}{teamTag(u.members[0])}</> : (isMatchRow(u) ? bySide(u.members) : u.members).map((m, k) => <React.Fragment key={m.id}>{k ? <span style={{ color: C.sage, fontWeight: 500 }}> v </span> : null}{m.display_name}{isMatchRow(u) ? alongTag(m) : teamTag(m)}</React.Fragment>)}
              </div>
              <div style={{ color: C.sage, fontSize: 11 }}>{u.members.length} player{u.members.length === 1 ? "" : "s"}</div>
            </div>
            {(() => {
              const unitBlocked = u.members.some((m) => getTeeGroupPolicy?.(m, g).blocked);
              const unitReason = u.members.map((m) => getTeeGroupPolicy?.(m, g).reason).find(Boolean);
              return <select value={g ?? ""} onChange={(e) => assign(u, e.target.value ? parseInt(e.target.value, 10) : null)}
                disabled={unitBlocked} title={unitReason}
                style={{ ...inputStyle, padding: "6px 8px", minWidth: 110, opacity: unitBlocked ? 0.62 : 1 }}>
              <option value="">No group</option>
              {groupOptions.map((n) => <option key={n} value={n}>Group {n}</option>)}
            </select>;
            })()}
          </div>
        );
      })}

      <MissingGroupTimes groups={Math.max(0, ...teeGroups)} />
      {teeGroups.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginTop: 14 }}>
          {teeGroups.map((gn) => {
            const mem = players.filter((p) => p.tee_group === gn);
            return (
              <div key={gn} style={{ background: C.greenLight, borderRadius: 10, padding: 12, border: `1px solid ${C.gold}` }}>
                <div style={{ color: C.gold, fontWeight: 800, fontSize: 13 }}>Group {gn}<GroupTime n={gn} />{gn === firstGroup ? " · off first" : ""}</div>
                <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>{mem.length} player{mem.length === 1 ? "" : "s"}</div>
                <div style={{ marginTop: 8, color: C.cream, fontSize: 13, lineHeight: 1.7 }}>
                  {(twoTeams ? bySide(mem) : mem).map((p, k, all) => {
                    const head = headOf(p, all[k - 1]);
                    const sponsor = p.is_guest && p.guest_of ? (players.find((m) => m.user_id === p.guest_of)?.display_name || null) : null;
                    return <React.Fragment key={p.id}>{head ? <TeamHead team={head} style={{ marginTop: k ? 8 : 0 }} /> : null}<div style={{ display: "flex", alignItems: "center", gap: 7 }}><Avatar src={p.avatar_url} name={p.display_name} size={20} enlargeable={false} /><span>{p.display_name}{twoTeams ? alongTag(p) : teamTag(p)}{sponsor ? <span style={{ color: C.sage, fontSize: 11 }}> · guest of {sponsor}</span> : null}</span></div></React.Fragment>;
                  })}
                </div>
                {game.game_type === "alt_shot" && Array.isArray(game.teams) && game.teams.length === 2 && (() => {
                  const f = foursomes.find((x) => [...x.a, ...x.b].some((k) => mem.some((p) => pkey(p) === k)));
                  if (!f) return null;
                  return <div style={{ marginTop: 9, borderTop: `1px solid ${C.borderCard}`, paddingTop: 8 }}>
                    {(["a", "b"] as const).map((side, si) => {
                      const ids = f[side] || [];
                      if (ids.length !== 2) return <div key={side} style={{ color: C.gold, fontSize: 11, marginTop: 4 }}>{game.teams![si].name}: assign exactly 2 players</div>;
                      const chosen = side === "a" ? f.a_first : f.b_first;
                      return <label key={side} style={{ display: "block", color: C.sage, fontSize: 11, marginTop: 6 }}>
                        {game.teams![si].name} · tees off first
                        <select value={chosen || ""} onChange={(e) => e.target.value && onSetAltShotFirstDriver?.(f.id, side, e.target.value)} style={{ ...inputStyle, width: "100%", marginTop: 3, padding: "8px 12px", fontSize: 12 }}>
                          <option value="">Select player…</option>
                          {[...ids].sort((x, y) => byName({ display_name: byKey(x)?.display_name }, { display_name: byKey(y)?.display_name })).map((id) => <option key={id} value={id}>{byKey(id)?.display_name || id}</option>)}
                        </select>
                      </label>;
                    })}
                  </div>;
                })()}
                <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Scorer: chosen on the course</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TeamGroupsBuilder({ game, players, onSetTeeGroup, onSetTeamGroupSlot, onSetAltShotFirstDriver, onSetTrifectaPairing, onRandomize, onBalanceMatchups, onClearGroups, clearGroupsBlocked, canRandomize, randomizeReason, randomizing }: {
  game: Game;
  players: Player[];
  /** 212.186: a player who plays along rides with a group (in no unit) */
  onSetTeeGroup?: (p: Player, group: number | null) => Promise<void>;
  onSetTeamGroupSlot?: (current: Player | null, next: Player | null, group: number) => Promise<void>;
  onSetAltShotFirstDriver?: (foursomeId: string, side: "a" | "b", playerKey: string) => Promise<void>;
  onSetTrifectaPairing?: (foursomeId: string, cross: boolean) => Promise<void>;
  onRandomize?: () => Promise<void>;
  onBalanceMatchups?: () => Promise<void>;
  onClearGroups?: () => Promise<void>;
  clearGroupsBlocked?: string | null;
  canRandomize: boolean;
  randomizeReason: string;
  randomizing: boolean;
}) {
  const teams = game.teams!;
  const teamOf = playerTeams(game, players);   // 212.195
  const teamNameOfPlayer = (p: Player | null) => { const t = p ? teamOf(p) : null; return t ? ` · ${t.name}` : ""; };
  const perSide = 2;   // four-ball, alternate shot, trifecta (212.210: a scramble has its own builder, scramble-tee-groups)
  const foursomes = Array.isArray(game.foursomes) ? game.foursomes : [];
  const byKey = (key: string) => players.find((p) => pkey(p) === key) || null;
  const ph = (p: Player) => applyAllowance(chBasis(p, game.course_par, game.holes_meta?.length), game.allowance_pct ?? 100);
  const label = (p: Player) => `${p.display_name} · PH ${ph(p)}`;
  const assignedGroups = players.map((p) => p.tee_group).filter((g): g is number => g != null);
  const maxExisting = assignedGroups.length ? Math.max(...assignedGroups) : 0;
  const groupCount = Math.max(1, maxExisting, Math.ceil(Math.max(...teams.map((t) => players.filter((p) => p.team === t.key && !p.plays_along).length)) / perSide));   // 212.186: the field
  const unassigned = players.filter((p) => p.tee_group == null && !p.no_show && !p.plays_along);
  const along = sortByName(players.filter((p) => p.plays_along && !p.no_show));   // 212.186: ride with a group, in no unit
  // 212.45: a group is ready at two a side — or as the one 2 v 1 group an odd four-ball / trifecta field allows (lib/grouping)
  const groupSides = (group: number) => teams.map((t) => players.filter((p) => p.tee_group === group && p.team === t.key && !p.no_show && !p.plays_along).length) as [number, number];
  const shortGroups = Array.from({ length: groupCount }, (_, i) => groupSides(i + 1)).filter(([x, y]) => (x > 0 || y > 0) && !(x === perSide && y === perSide)).length;
  const groupReady = (group: number) => { const [x, y] = groupSides(group); return groupShapeOk(game.game_type, x, y, shortGroups, perSide); };
  const readyCount = Array.from({ length: groupCount }, (_, i) => i + 1).filter(groupReady).length;
  const scoringStarted = players.some((p) => (p.scores || []).some((score) => score != null) || p.group_locked) || !!game.alt_shot_scoring_started_at;

  const selectFor = (teamKey: string, group: number, slot: number) => {
    const inGroup = players.filter((p) => p.team === teamKey && p.tee_group === group && !p.no_show && !p.plays_along);
    const current = inGroup[slot] || null;
    const choices = teamGroupSlotChoices(players, teamKey, group, current?.id || null);
    return (
      <select
        aria-label={`Group ${group} ${teams.find((t) => t.key === teamKey)?.name || "team"} player ${slot + 1}`}
        value={current?.id || ""}
        disabled={!onSetTeamGroupSlot || scoringStarted}
        onChange={(e) => {
          const next = players.find((p) => p.id === e.target.value) || null;
          void onSetTeamGroupSlot?.(current, next, group);
        }}
        style={{ ...inputStyle, width: "100%", minWidth: 0, padding: "8px 12px", fontSize: 12 }}
      >
        <option value="">{current ? "Move to unassigned" : "Select player…"}</option>
        {choices.sort(byName).map((p) => <option key={p.id} value={p.id}>{p.display_name} · PH {ph(p)}{p.tee_group != null && p.id !== current?.id ? ` · Group ${p.tee_group}` : ""}</option>)}
      </select>
    );
  };

  return (
    <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 12 }}>
      <Eyebrow>GROUPS · BUILD EACH MATCH</Eyebrow>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 8, lineHeight: 1.45 }}>
        {<>Each {game.game_type === "alt_shot" ? "Alternate Shot" : game.game_type === "trifecta" ? "Trifecta" : "Four-Ball"} group needs exactly two {teams[0].name} and two {teams[1].name} players{allowsOneShortGroup(game.game_type) ? <> — with an odd number, one group plays 2 v 1 ({game.game_type === "trifecta" ? "the lone player plays a single against each opponent" : "the lone player's ball against the pair's best ball"})</> : null}.</>} Team membership stays visible while you build the match.
      </div>
      {game.game_type === "trifecta" ? <div style={{ color: C.sage, fontSize: 11, marginTop: 6, lineHeight: 1.45 }}>Once four players are selected, choose the two Singles matchups inside that group.</div> : null}
      {scoringStarted ? <div style={{ background: "rgba(201,162,39,.12)", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", color: C.cream, fontSize: 11.5, lineHeight: 1.45, marginTop: 10 }}>Groups and Trifecta Singles matchups are locked because scoring has started.</div> : null}
      {onRandomize ? <div style={{ marginTop: 12 }}>
        {onBalanceMatchups && (
          <button onClick={() => canRandomize && onBalanceMatchups()} disabled={!canRandomize || randomizing} style={{ ...btn(true), fontSize: 13, opacity: canRandomize && !randomizing ? 1 : 0.62, marginRight: 8 }}>
            {randomizing ? "Building…" : "⚖️ Build balanced matchups"}
          </button>
        )}
        <button onClick={() => canRandomize && onRandomize()} disabled={!canRandomize || randomizing} style={{ ...btn(false), fontSize: 13, opacity: canRandomize && !randomizing ? 1 : 0.62 }}>
          {randomizing ? "Building…" : "🎲 Build even groups"}
        </button>
        {onClearGroups && players.some((p) => p.tee_group != null) ? <GroupsStartOver onClear={onClearGroups} blocked={clearGroupsBlocked} disabled={randomizing} /> : null}
        <div style={{ color: C.sage, fontSize: 11, marginTop: 6, lineHeight: 1.45 }}>{canRandomize ? ("Balanced matchups: like plays like — each team's strongest pair meets the other's strongest, and in a Trifecta the singles fall strong v strong, weak v weak. Even groups: spreads handicaps so every group is a similar mix. Either is a starting point — captains can still move anyone afterwards.") : randomizeReason}</div>
      </div> : null}

      <div style={{ marginTop: 12, padding: "8px 12px", borderTop: `1px solid ${C.borderGreen}`, borderBottom: `1px solid ${C.borderGreen}` }}>
        <div style={{ color: C.cream, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>UNASSIGNED PLAYERS</div>
        {teams.map((t, ti) => {
          const rows = unassigned.filter((p) => p.team === t.key);
          return <div key={t.key} style={{ marginTop: 6, color: C.sage, fontSize: 11.5, lineHeight: 1.4 }}><span style={{ color: teamColour(t, ti), fontWeight: 800 }}>{t.name}:</span> {rows.length ? rows.map(label).join(", ") : "None"}</div>;
        })}
      </div>

      {along.length ? <div data-plays-along-riders style={{ marginTop: 10, padding: "8px 12px", borderBottom: `1px solid ${C.borderGreen}` }}>
        <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>PLAYS ALONG</div>
        <div style={{ color: C.sage, fontSize: 11, marginTop: 4, lineHeight: 1.4 }}>In no match — pick the group they ride with (their scores go on that group's card), or a group of their own.</div>
        {along.map((p) => <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, color: C.cream, fontSize: 13, fontWeight: 700 }}><span style={{ flex: 1, minWidth: 0 }}>{p.display_name}<TeamTag team={teamOf(p)} /></span>
          <select aria-label={`Group for ${p.display_name}`} value={p.tee_group ?? ""} disabled={!onSetTeeGroup || scoringStarted} onChange={(e) => void onSetTeeGroup?.(p, e.target.value === "" ? null : Number(e.target.value))} style={{ ...inputStyle, width: 150, flexShrink: 0, padding: "8px 12px", fontSize: 12 }}>
            <option value="">Pick a group…</option>
            {Array.from({ length: groupCount }, (_, i) => i + 1).map((g) => <option key={g} value={g}>Rides with group {g}</option>)}
            <option value={groupCount + 1}>Own group (group {groupCount + 1}, their own card)</option>
          </select></label>)}
      </div> : null}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, color: C.sage, fontSize: 11, marginTop: 12 }}><b style={{ color: C.cream }}>{readyCount} of {groupCount} groups ready</b><span>{players.filter((p) => !p.no_show).length} players · {groupCount} matches</span></div>

      <MissingGroupTimes groups={groupCount} />
      {Array.from({ length: groupCount }, (_, i) => i + 1).map((group) => {
        const sides = teams.map((t) => players.filter((p) => p.team === t.key && p.tee_group === group && !p.no_show && !p.plays_along));
        const ready = groupReady(group);   // 212.45: two a side, or the one allowed 2 v 1
        const extras = sides.flatMap((side) => side.slice(perSide));
        const f = foursomes.find((x) => [...x.a, ...x.b].some((key) => players.some((p) => p.tee_group === group && pkey(p) === key)));
        return <div key={group} style={{ background: C.greenMid, borderRadius: 12, padding: 12, marginTop: 10, border: `1px solid ${ready ? C.gold : C.borderGreen}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}><div style={{ color: C.cream, fontSize: 15, fontWeight: 800 }}>Group {group}<GroupTime n={group} /></div><div style={{ marginLeft: "auto", color: ready ? "#FFE08A" : C.sage, fontSize: 11, fontWeight: 800 }}>{ready ? `✓ READY · ${sides[0].length} v ${sides[1].length}` : `NEEDS ${Math.max(0, 2 * perSide - sides.reduce((n, s) => n + Math.min(perSide, s.length), 0))} MORE`}</div></div>
          {teams.map((t, ti) => <div key={t.key} style={{ marginTop: 10, paddingTop: 9, borderTop: "1px solid rgba(178,203,189,.22)" }}>
            <div style={{ display: "flex", color: teamColour(t, ti), fontSize: 12, fontWeight: 800, marginBottom: 7 }}><span>{t.name}</span><span style={{ marginLeft: "auto", color: C.sage, fontSize: 11 }}>{sides[ti].length}/{perSide} selected</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 7 }}>{Array.from({ length: perSide }, (_, slot) => <React.Fragment key={slot}>{selectFor(t.key, group, slot)}</React.Fragment>)}</div>
          </div>)}
          {extras.map((p) => <button key={p.id} disabled={scoringStarted} onClick={() => void onSetTeamGroupSlot?.(p, null, group)} style={{ ...btn(false), width: "100%", marginTop: 7, color: C.overRedDark, fontSize: 11, opacity: scoringStarted ? .62 : 1 }}>Move extra player {p.display_name}{teamNameOfPlayer(p)} to unassigned</button>)}
          {game.game_type === "alt_shot" && ready && f ? <div style={{ marginTop: 10, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 9 }}>
            {(["a", "b"] as const).map((side, si) => <label key={side} style={{ display: "block", color: C.sage, fontSize: 11, marginTop: si ? 8 : 0 }}>{teams[si].name} · tees off first<select value={(side === "a" ? f.a_first : f.b_first) || ""} onChange={(e) => e.target.value && onSetAltShotFirstDriver?.(f.id, side, e.target.value)} style={{ ...inputStyle, width: "100%", marginTop: 3, padding: "8px 12px", fontSize: 12 }}><option value="">Select player…</option>{f[side].map((id) => <option key={id} value={id}>{byKey(id)?.display_name || id}</option>)}</select></label>)}
          </div> : null}
          {game.game_type === "trifecta" && ready && f ? <div style={{ marginTop: 10, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 9 }}>
            <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>SINGLES MATCHUPS</div>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 5 }}>Choose who faces whom. This does not change the Four-Ball teams.</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 7, marginTop: 8 }}>
              {([false, true] as const).map((cross) => {
                const pairs = cross
                  ? [[f.a[0], f.b[1]], [f.a[1], f.b[0]]]
                  : [[f.a[0], f.b[0]], [f.a[1], f.b[1]]];
                const selected = !!f.swap === cross;
                return <button key={String(cross)} type="button" disabled={scoringStarted || !onSetTrifectaPairing} onClick={() => void onSetTrifectaPairing?.(f.id, cross)} style={{ ...btn(selected), width: "100%", textAlign: "left", padding: "8px 12px", opacity: scoringStarted ? .62 : 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 800 }}>{selected ? "✓ " : ""}{cross ? "Cross" : "Straight"}</div>
                  {pairs.map(([a, b]) => <div key={`${a}-${b}`} style={{ fontSize: 11, fontWeight: 500, marginTop: 4, overflowWrap: "anywhere", lineHeight: 1.3 }}>{[a, b].map((k, i) => { const q = byKey(k); return <React.Fragment key={i}>{i ? " vs " : ""}{q?.display_name || "—"}</React.Fragment>; })}</div>)}
                </button>;
              })}
            </div>
          </div> : null}
        </div>;
      })}
    </div>
  );
}

/**
 * Organizer control to publish / revoke a public live link. Used for a GAME's live scorecard and for
 * a Ryder Cup's whole-competition link (188.1) — one control, two paths, so the wording, the copy
 * affordance and the revoke button cannot drift apart between them.
 */
export function ShareControl({ game, onShare, token, path = "live", title, blurb }: {
  game?: Game;
  onShare: (on: boolean) => Promise<void>;
  /** Explicit token, for callers that are not a Game (a competition). Overrides game.share_token. */
  token?: string | null;
  /** URL segment under /: "live" for a game, "live/cup" for a competition. */
  path?: string;
  title?: string;
  blurb?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const tok = token !== undefined ? token : game?.share_token ?? null;
  const shared = !!tok;
  const link = shared && typeof window !== "undefined" ? `${window.location.origin}/${path}/${tok}` : "";
  const [failed, setFailed] = useState<string | null>(null);
  // Surface failures HERE. The Cup handler reported errors to a page-level banner far from this
  // button, so when the RPC failed the control simply did nothing and gave no reason (188.2).
  const toggle = async (on: boolean) => {
    setBusy(true); setFailed(null);
    try { await onShare(on); }
    catch (e) { setFailed(e instanceof Error ? e.message : "Couldn't update the link. Try again."); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <div style={{ marginTop: 10, padding: "12px 14px", background: C.greenLight, borderRadius: 8 }}>
      <div style={{ color: C.cream, fontWeight: 700, fontSize: 13 }}>{title || "\u26f3 Live scorecard link"}</div>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 4, lineHeight: 1.5 }}>{blurb || "Share a read-only live scorecard with anyone \u2014 no login needed. They can follow the action but can\u2019t join or change scores. Stays live for 3 days after the game ends."}</div>
      {failed && (
        <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 8, fontWeight: 700 }}>{failed}</div>
      )}
      {!shared ? (
        <button disabled={busy} onClick={() => toggle(true)}
          style={{ ...btn(true), marginTop: 10, fontSize: 13, display: "block", opacity: busy ? 0.62 : 1 }}>
          {busy ? "Creating…" : "Create live link"}
        </button>
      ) : (
        <div style={{ marginTop: 10 }}>
          <div style={{ display: "flex", gap: 6 }}>
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()}
              style={{ ...inputStyle, flex: 1, width: "auto", padding: "8px 12px", fontSize: 12 }} />
            <button onClick={copy} style={{ ...btn(true), fontSize: 12, padding: "8px 12px" }}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <button disabled={busy} onClick={() => toggle(false)}
            style={{ background: "transparent", color: C.overRedDark, border: `0.5px solid #7A3A34`, borderRadius: 8, padding: "7px 12px", fontWeight: 700, cursor: "pointer", marginTop: 8, fontSize: 12, display: "block", opacity: busy ? 0.62 : 1 }}>
            {busy ? "…" : "Stop sharing (revoke link)"}
          </button>
        </div>
      )}
    </div>
  );
}

/** 211.1: whose drive a scramble team used on a hole (null when none recorded). */
function scrambleDriveAt(rows: AltShotScoreRow[], foursomeId: string, side: AltShotScoreSide, holeIdx: number): string | null {
  return rows.find((r) => r.foursome_id === foursomeId && r.side === side && r.hole_index === holeIdx)?.drive_key ?? null;
}
