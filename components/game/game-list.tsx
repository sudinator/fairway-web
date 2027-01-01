"use client";
import { todayLocalStr as todayLocal } from "@/lib/game-utils";
import { YearSection } from "@/components/year-section";
import { byYear, openAtFirst, LIST_PAGE } from "@/lib/by-year";
import { unfinishedLine, nearestFirst } from "@/lib/unfinished-game";
import { failureMessage } from "@/lib/errors";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { must, quiet } from "@/lib/db-read";
import { GameIcon } from "@/components/game/game-icon";
import { noSplit } from "@/lib/no-split";
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase";
import { gameRowSummary, type GameRowSummary } from "@/lib/game-list-summary";
import { loadTeamRounds } from "@/lib/team-rounds";
import { prepareRound } from "@/lib/round-prep";
import { dedupeHoles, type Round } from "@/lib/golf";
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
import { pkey, chBasis, shapeOf, dotStrokes, fullStrokes } from "@/lib/game-shape";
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
import { saveActiveGame, loadActiveGame, saveActiveHole, clearActiveGame, saveGameScores, loadGameScores, clearGameScores, clearAllGameScores, saveGameSnapshot, loadGameSnapshot, saveSyncedWatermark, loadSyncedWatermark, clearSyncedWatermark, rowPendingHoles } from "@/lib/draft";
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
import { isDraftGame, visibleGames } from "@/lib/one-step-create";
import { teamAccent, TEAM_COLOR_BY_NAME } from "@/lib/game-colors";

const supabase = createClient();

type Listed = Game & { played_at?: string | null; created_at?: string | null };

export function GameList({
  displayName,
  activeGroupId,
  onOpen,
  onCreate,
}: {
  displayName: string;
  activeGroupId: string;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  // Every game of mine in this club, as a short row each: enough to list, group and count them. What a row says about the result comes for
  // the rows on show only (212.209), so a club with years of games opens as fast as a new one.
  const [games, setGames] = useState<Listed[] | null>(null);
  const [openYears, setOpenYears] = useState<Set<number> | null>(null), [shown, setShown] = useState<Record<number, number>>({});
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState("");
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const ls = useLoad(), runLoad = ls.run;
  const load = useCallback(async () => {
    await runLoad(activeGroupId, async () => {
    // 212.209 (owner, Dec 30): in batches. One request stops at 1,000 rows, and this asked for every player of every game, so past about 125
    // games of 8 some were missing without a word. Now: this club's games, and which of them are mine (a system admin sees them all; 212.216: so do the club's own admins).
    const { fetchAll } = await import("@/lib/fetch-all");
    const who = (await supabase.auth.getUser()).data.user?.id ?? null;
    const [all, mine, prof, role] = await Promise.all([
      fetchAll<any>((from, to) => supabase.from("games").select("id, name, code, course, game_type, status, played_at, created_at, created_by, players_notified_at, alt_shot_scoring_started_at, group_id").eq("group_id", activeGroupId).order("id").range(from, to)),
      fetchAll<{ game_id: string }>((from, to) => supabase.from("game_players").select("game_id").eq("user_id", who).order("id").range(from, to)),
      must(supabase.from("profiles").select("is_admin").eq("id", who).maybeSingle()),
      must(supabase.from("group_members").select("role").eq("group_id", activeGroupId).eq("user_id", who).eq("status", "active").maybeSingle()),   // 212.216: a club's admins see its games, or they couldn't fix a score in one they didn't play
    ]);
    const own = new Set(mine.map((m) => m.game_id)), everything = !!(prof as { is_admin?: boolean } | null)?.is_admin || (role as { role?: string } | null)?.role === "admin";
    const data = all.filter((g) => everything || own.has(g.id) || g.created_by === who)
      .sort((x, y) => String(y.played_at ?? y.created_at ?? "").localeCompare(String(x.played_at ?? x.created_at ?? "")) || String(y.created_at ?? "").localeCompare(String(x.created_at ?? "")));
    // 212.41 (owner, Oct 25): a saved DRAFT shows only to its organizer and club admins until it is sent to players.
    const me = who;
    return () => setGames(visibleGames((data || []) as Listed[], me, (role as { role?: string } | null)?.role === "admin"));
    });
  }, [activeGroupId, runLoad]);
  useEffect(() => {
    load();
  }, [load]);

  // 212.126: the richer row — players, and for a FINAL game your result and your line (lib/game-list-summary). A
  // failure here leaves the plain row; it never blocks the list.
  const [summary, setSummary] = useState<Record<string, GameRowSummary>>({}), [waiting, setWaiting] = useState<Record<string, string>>({});
  const today = todayLocal();
  const dateOf = (g: Listed) => g.played_at ?? g.created_at ?? null;
  const unfinished = React.useMemo(() => (games ?? []).filter((g) => g.status !== "ended").sort(nearestFirst(today)), [games, today]);
  const years = React.useMemo(() => byYear((games ?? []).filter((g) => g.status === "ended"), dateOf), [games]);
  const open = openYears ?? openAtFirst(years), limit = (y: number) => shown[y] ?? LIST_PAGE;
  const onShow = [...unfinished, ...years.filter((y) => open.has(y.year)).flatMap((y) => y.items.slice(0, limit(y.year)))];
  const wanted = onShow.map((g) => g.id).join(",");
  const told = React.useRef<{ of: unknown; ids: Set<string> }>({ of: null, ids: new Set() });   // rows already read since the list was: opening a year reads only what is new
  useEffect(() => {
    if (told.current.of !== games) told.current = { of: games, ids: new Set() };
    const seen = told.current.ids, missing = wanted.split(",").filter((id) => id && !seen.has(id));
    if (!missing.length) return;
    let live = true;
    (async () => {
      try {
        const me = (await supabase.auth.getUser()).data.user?.id;
        if (!me) return;
        const { fetchAllIn } = await import("@/lib/fetch-all");
        const ids = missing;
        const [rows, players] = await Promise.all([fetchAllIn<Listed>(supabase, "games", "id", ids), fetchAllIn<Player>(supabase, "game_players", "game_id", ids)]);
        const of = (id: string) => players.filter((p) => p.game_id === id), ended = rows.filter((g) => g.status === "ended");
        let mine: Round[] = [];
        if (ended.length) {
          const posted: any[] = [];   // 100 games at a time: hundreds of ids don't fit in one request
          for (let i = 0; i < ended.length; i += 100) posted.push(...(((await must(supabase.from("rounds").select("*").eq("user_id", me).in("game_id", ended.slice(i, i + 100).map((g) => g.id)).is("deleted_at", null))) || []) as any[]));   // bounded: the viewer's own posted round, at most one per game
          const hs = posted.length ? await fetchAllIn<any>(supabase, "holes", "round_id", posted.map((r) => r.id)) : [];
          mine = posted.map((r) => prepareRound({ ...r, holes: dedupeHoles(hs.filter((h) => h.round_id === r.id)) }) as Round);
        }
        const team = ended.some((g) => g.game_type === "scramble" || g.game_type === "alt_shot") ? await loadTeamRounds(supabase, me) : [];
        const out: Record<string, GameRowSummary> = {}, lines: Record<string, string> = {};
        for (const g of rows) {
          out[g.id] = gameRowSummary(g, of(g.id), me, mine.find((r) => (r as { game_id?: string }).game_id === g.id) ?? null, team.find((t) => t.gameId === g.id) ?? null);
          if (g.status !== "ended") lines[g.id] = unfinishedLine(g, of(g.id), today);
        }
        if (live) { ids.forEach((id) => seen.add(id)); setSummary((s) => ({ ...s, ...out })); setWaiting((s) => ({ ...s, ...lines })); }
      } catch { /* quiet: the plain rows stand, with nothing wrong on them */ }
    })();
    return () => { live = false; };
  }, [wanted, games, today]);

  const join = async () => {
    const c = code.trim();
    if (!c) return;
    setJoining(true);
    setJoinErr(null);
    try {
      const { data: game, error } = await supabase
        .from("games")
        .select("*")
        .eq("code", c)
        .eq("group_id", activeGroupId)
        .single();
      if (error && error.code !== "PGRST116") throw new Error(failureMessage("Couldn't look up that code", error));
      if (error || !game) throw new Error("No game found with that code.");
      // 212.41: a draft isn't open to anyone but its organizer until it is sent to the players
      if (isDraftGame(game) && game.created_by !== (await supabase.auth.getUser()).data.user?.id) throw new Error("No game found with that code.");
      const uid = (await supabase.auth.getUser()).data.user!.id;
      // Add me as a player if not already in.
      // bounded: one player in one game
      const existing = await must(supabase
        .from("game_players")
        .select("id")
        .eq("game_id", game.id)
        .eq("user_id", uid));
      if (!existing || !existing.length) {
        // Borrow course rating/slope/tee from the ORGANIZER's row — they set the
        // course and tee when creating the game, so their row always has these.
        // Fall back to any player with a rating if the organizer row is missing.
        const orgRow = await must(supabase
          .from("game_players")
          .select("rating,slope,tee_name")
          .eq("game_id", game.id)
          .eq("user_id", game.created_by)
          .limit(1));
        let ref: any = orgRow && orgRow[0] ? orgRow[0] : null;
        if (!ref || ref.rating == null) {
          const others = await must(supabase
            .from("game_players")
            .select("rating,slope,tee_name")
            .eq("game_id", game.id)
            .not("rating", "is", null)
            .limit(1));
          ref = others && others[0] ? others[0] : (ref || {});
        }
        const n = game.holes_meta.length;
        const myAvatar: string | null = (await quiet(supabase.from("profiles").select("avatar_url").eq("id", uid).maybeSingle(), "a photo; initials show instead"))?.data?.avatar_url || null;
        const { error: e2 } = await supabase.from("game_players").insert({
          game_id: game.id,
          user_id: uid,
          is_guest: false,
          bets: true, // member default: in the money game
          ...GP_STATE_DEFAULTS,
          display_name: displayName,
          avatar_url: myAvatar,
          rating: (ref as any).rating ?? null,
          slope: (ref as any).slope ?? null,
          tee_name: (ref as any).tee_name ?? null,
          scores: Array(n).fill(null),
          putts: Array(n).fill(null),
          fairways: Array(n).fill(null),
        });
        if (e2) throw e2;
      }
      onOpen(game.id);
    } catch (e: any) {
      setJoinErr(e.message || "Couldn't join.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div>
      {/* Two clear paths: start a game (you organize) or join one (someone shared a code). 212.209 (owner, mockup 21): two buttons, so your
          games are on the screen without scrolling. */}
      <Eyebrow>GAMES</Eyebrow>
      <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
        <button style={{ ...btn(true), flex: 1, minHeight: 44, padding: "8px 12px" }} onClick={onCreate}>＋ Start a game</button>
        <button style={{ ...btn(false), flex: 1, minHeight: 44, padding: "8px 12px" }} aria-expanded={joinOpen} onClick={() => setJoinOpen((v) => !v)}>Join with a code</button>
      </div>
      {joinOpen ? <div data-join-code style={{ background: C.greenLight, borderRadius: 14, padding: "13px 16px", marginTop: 10 }}>
        <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.5 }}>Enter the 6-digit code a friend shared with you.</div>
        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          <input
            style={{ ...inputStyle, letterSpacing: 3, fontWeight: 700 }}
            value={code} aria-label="Game code"
            placeholder="123456"
            maxLength={6}
            inputMode="numeric"
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && join()}
          />
          <button style={{ ...btn(true), whiteSpace: "nowrap", opacity: code.trim() ? 1 : 0.62 }} disabled={!code.trim() || joining} onClick={join}>{joining ? "Joining…" : "Join"}</button>
        </div>
        {joinErr && <div style={{ color: C.overRedDark, fontSize: 13, marginTop: 8 }}>{joinErr}</div>}
      </div> : null}

      <LoadNotice state={ls} what="your games" onRetry={load} />
      {games === null && !ls.failed && (
        <div style={{ color: C.sage, marginTop: 12 }}>Loading…</div>
      )}
      {games?.length === 0 && (
        <div
          style={{
            background: C.greenLight,
            borderRadius: 14,
            padding: 24,
            marginTop: 12,
            color: C.sage,
            textAlign: "center",
          }}
        >
          No games yet. Use <b style={{ color: C.cream }}>Start a game</b> above to create one, or <b style={{ color: C.cream }}>Join with a code</b> if a friend shared one.
        </div>
      )}
      {unfinished.length ? <div data-unfinished>
        <Eyebrow style={{ marginBottom: 0 }}>UNFINISHED</Eyebrow>
        {unfinished.map((g) => <GameRow key={g.id} g={g} summary={summary[g.id]} onOpen={onOpen} waiting={waiting[g.id] ?? (isDraftGame(g) ? unfinishedLine(g, null, today) : "")} />)}
      </div> : null}
      {years.map((y) => (
        <YearSection key={y.year} year={y.year} noun="game" count={y.items.length} open={open.has(y.year)} shown={Math.min(limit(y.year), y.items.length)}
          onToggle={() => { const next = new Set(open); if (next.has(y.year)) next.delete(y.year); else next.add(y.year); setOpenYears(next); }}
          onMore={() => setShown((m) => ({ ...m, [y.year]: limit(y.year) + LIST_PAGE }))}>
          {y.items.slice(0, limit(y.year)).map((g) => <GameRow key={g.id} g={g} summary={summary[g.id]} onOpen={onOpen} />)}
        </YearSection>
      ))}
    </div>
  );
}

/** One game in the list (212.126). Also rendered by the design gallery; `legacy` reproduces the pre-212.126 row for
 *  the before/after only. */
export function GameRow({ g, summary, onOpen, legacy = false, waiting }: { g: Game; summary?: GameRowSummary; onOpen: (id: string) => void; legacy?: boolean;
  /** 212.209: a game that hasn't ended — what it is waiting for. Outlined in gold: somebody has to play it or end it (DISPLAY_RULES Part 4). */
  waiting?: string }) {
  const s = legacy ? undefined : summary;
  const metaText = legacy ? g.course : s ? s.meta : g.course;
  const title = (
    <div style={{ color: C.cream, fontWeight: 700, fontSize: 15 }}>
      {/* 212.147 (owner, Dec 3: option B): the game's icon just before its name — on the title line, so no row grows */}
      {legacy ? null : <GameIcon type={g.game_type} size={17} style={{ verticalAlign: "-3px", marginRight: 6 }} />}
      {noSplit(g.name, <>{isDraftGame(g) ? <span data-draft-badge style={{ marginLeft: 8, color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 0.5 }}>DRAFT</span> : null}
      {g.status === "ended" ? <span style={{ color: C.cream, background: C.gold, borderRadius: 14, padding: "2px 8px", fontSize: 11, fontWeight: 800, marginLeft: 8 }}>FINAL</span> : null}</>)}
    </div>
  );
  const meta = (
    <div data-game-meta style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>
      {metaText}{metaText ? " · " : ""}code <b style={{ color: C.cream }}>{g.code}</b>
    </div>
  );
  // 212.128 (owner: "results shown for complete games on the right with a dedicated margin"): a finished game is a
  // two-column grid — description on the left, a fixed RESULTS column on the right; the headline sits at the top and
  // each match's own result sits level with its line.
  const hasResults = !!s && g.status === "ended" && (!!s.result || !!s.notPlaying || s.lines.some((l) => l.value));
  return (
    <div onClick={() => onOpen(g.id)} data-game-row={g.id}
      style={{ background: C.greenLight, borderRadius: 12, padding: "13px 16px", marginTop: 10, cursor: "pointer", ...(waiting !== undefined ? { border: `1px solid ${C.gold}` } : {}) }}>
      {hasResults ? (
        <div data-game-grid style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 96px", columnGap: 12, rowGap: 2, alignItems: "baseline" }}>
          <div>{title}{meta}</div>
          <div data-game-result style={{ textAlign: "right", alignSelf: "start" }}>
            {s!.caption ? <div data-game-result-caption style={{ color: C.sage, fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>{s!.caption}</div> : null}
            {s!.result ? <div style={{ color: C.cream, fontSize: 14, fontWeight: 700 }}>{s!.result}</div> : s!.notPlaying ? <div data-not-playing style={{ color: C.sage, fontSize: 14 }}>Didn&apos;t play</div> : null}
          </div>
          {s!.lines.map((l, i) => l.value ? (
            <React.Fragment key={i}>
              <div data-game-line style={{ color: C.sage, fontSize: 12 }}>{l.text}</div>
              <div data-game-line-value style={{ color: C.cream, fontSize: 12, fontWeight: 700, textAlign: "right" }}>{l.value}</div>
            </React.Fragment>
          ) : (
            // a line with no result of its own (your gross line, the opponents) runs the full width
            <div key={i} data-game-line style={{ gridColumn: "1 / -1", color: C.sage, fontSize: 12 }}>{l.text}</div>
          ))}
        </div>
      ) : (
        <>
          {title}{meta}
          {s?.notPlaying ? <div data-not-playing style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>You&apos;re not playing</div> : null}
          {waiting ? <div data-game-waiting style={{ color: "#E4CF86", fontSize: 12, fontWeight: 700, marginTop: 4 }}>{waiting}</div> : null}
          {s?.lines.map((l, i) => <div key={i} data-game-line style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{l.text}{l.value ? ` — ${l.value}` : ""}</div>)}
        </>
      )}
    </div>
  );
}

// ---------------- Create a game ----------------
// Seed passed from a Tee Time to prefill Create Game (P4 handoff): course + date
// + the IN-list members to preselect + the IN-list guests to carry forward (by
// name; their handicap is entered/confirmed in review). Tee groups are set in setup.

// Default tee selection when a course is picked. For TGC: prefer a "member" tee by
// name; else the tee whose total yardage is closest to 6400; else the first tee.
