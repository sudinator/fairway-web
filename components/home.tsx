"use client";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { hit, must, quiet, readOr } from "@/lib/db-read";
import { askConfirm, ConfirmHost } from "@/components/confirm";
import { useScoreCorrectionNavigation } from "@/components/score-correction-navigation";
import { parseScoreCorrection } from "@/lib/score-correction-links";
import { parseAppLink } from "@/lib/app-links";
import { fetchAll, fetchAllIn } from "@/lib/fetch-all";
import { prepareRound } from "@/lib/round-prep";
import { RoundRecovery } from "@/components/round-recovery";
import { SeasonWrappedEntry, type SeasonResume } from "@/components/season-wrapped";

import { ScoringDeviceNotice, usePrimaryScoringDevice } from "@/components/scoring-device";
import { recordPhoneDiagnostic } from "@/lib/phone-diagnostics";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { failureMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase";
import { C, titleCaseName, Round, Hole, allocateStrokes, dedupeHoles, TGC_GROUP_ID, effectiveGroupId } from "@/lib/golf";
import { computeBalances, fmtUSD } from "@/lib/money";
import { logActivity } from "@/lib/activity";
import { write } from "@/lib/db-write";
import { Toaster, notifyInfo, notifyError } from "@/components/toast";
import { signOutSafely } from "@/lib/sign-out";
import { loadDraft, clearDraft, sameDraftRound, personalRoundFingerprint, personalDraftIsPending, draftHasScores, clearActiveGame, loadGameSnapshot, shouldResumeGame } from "@/lib/draft";
import { STAY_HOME } from "@/components/crash-page";
import { loadActiveGame, saveAppBootCache, loadAppBootCache, loadEditorDraft, loadActiveCourseEdit } from "@/lib/draft";
import { btn, Wordmark, inputStyle, Eyebrow } from "@/components/ui";
import { IsThisYou, WaitingForApproval, AccountUnavailable, type AccountGateState } from "@/components/account-gate";
import Tournaments, { type GameSeed } from "@/components/tournaments";
import { CoursesLibrary } from "@/components/manage/courses";
import { ProfilePanel, NotificationBell, NotificationsScreen, AdminHome, HelpPage } from "@/components/manage";
import { MoneyTab } from "@/components/money";
import { TeeTimes } from "@/components/tee-times";
import { RoundSetup } from "@/components/round-setup";
import { RoundEditor } from "@/components/round-editor";
import { RoundDetail } from "@/components/round-detail";
import { diagEnabled } from "@/lib/debuglog";
import { Dashboard } from "@/components/dashboard";
import { RoundsList, TeamRoundsList } from "@/components/rounds-list";
import { YourCourses } from "@/components/your-courses";
import { loadTeamRounds, type TeamRound } from "@/lib/team-rounds";
import { ClubHub } from "@/components/club-hub";
import { InstallHint } from "@/components/install-hint";
import { PullToRefresh } from "@/components/pull-to-refresh";

import type { AppGroup } from "@/lib/groups";

const supabase = createClient();

type Tab = "dashboard" | "rounds" | "games" | "courses" | "players" | "groups" | "admin" | "help" | "profile" | "money" | "teetimes" | "notifications";

// Viewport diagnostic overlay — measures the real device numbers so we can locate the
// gap below the nav precisely instead of guessing. Self-gates on diagEnabled(); zero cost
// for normal users. Toggle via Admin -> Diagnostics.
function ViewportDiag() {
  const [on, setOn] = useState(false);
  const [m, setM] = useState<Record<string, number | string> | null>(null);
  const [copied, setCopied] = useState(false);

  const probe = (cssHeight: string): number => {
    try {
      const d = document.createElement("div");
      d.style.cssText = `position:absolute;top:0;left:0;width:0;visibility:hidden;height:${cssHeight};`;
      document.body.appendChild(d);
      const h = d.getBoundingClientRect().height;
      document.body.removeChild(d);
      return Math.round(h * 100) / 100;
    } catch { return -1; }
  };

  const measure = () => {
    const vv = (window as any).visualViewport;
    const shell = document.querySelector('[data-diag="shell"]') as HTMLElement | null;
    const nav = document.querySelector('[data-diag="nav"]') as HTMLElement | null;
    const sr = shell?.getBoundingClientRect();
    const nr = nav?.getBoundingClientRect();
    const inner = window.innerHeight;
    const navBottom = nr ? Math.round(nr.bottom) : -1;
    const standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || (navigator as any).standalone === true;
    setM({
      mode: standalone ? "installed" : "browser",
      innerHeight: inner,
      docClientH: document.documentElement.clientHeight,
      visualVP_h: vv ? Math.round(vv.height) : -1,
      vvOffsetTop: vv ? Math.round(vv.offsetTop) : -1,
      appH_var: (getComputedStyle(document.documentElement).getPropertyValue("--app-h") || "unset").trim(),
      dvh: probe("100dvh"),
      svh: probe("100svh"),
      lvh: probe("100lvh"),
      safeTop: probe("env(safe-area-inset-top)"),
      safeBottom: probe("env(safe-area-inset-bottom)"),
      bodyH: Math.round(document.body.getBoundingClientRect().height),
      shellH: sr ? Math.round(sr.height) : -1,
      shellBottom: sr ? Math.round(sr.bottom) : -1,
      navH: nr ? Math.round(nr.height) : -1,
      navTop: nr ? Math.round(nr.top) : -1,
      navBottom,
      // The reference is the height the shell is SIZED to (199.4): the layout viewport when
      // installed, the visual viewport in a Safari tab. Comparing against the visual viewport in
      // installed mode read −283 on 2026-10-06 while the nav was flush — iOS's stale value, not a
      // layout fault. visualVP_h is still shown above for that diagnosis.
      navBottom_vs_visible: nr ? (standalone ? inner : (vv ? Math.round(vv.height) : inner)) - navBottom : -1,
    });
  };

  useEffect(() => {
    let alive = true;
    let prev = false;
    const sync = () => {
      if (!alive) return;
      const en = diagEnabled();
      setOn(en);
      if (en && !prev) requestAnimationFrame(measure); // just turned on → capture
      prev = en;
    };
    sync();
    const poll = setInterval(sync, 800); // reflect the Admin toggle without a reload
    const run = () => requestAnimationFrame(measure);
    window.addEventListener("resize", run);
    window.addEventListener("orientationchange", run);
    const vv = (window as any).visualViewport;
    vv?.addEventListener("resize", run);
    return () => {
      alive = false;
      clearInterval(poll);
      window.removeEventListener("resize", run);
      window.removeEventListener("orientationchange", run);
      vv?.removeEventListener("resize", run);
    };
  }, []);

  if (!on || !m) return null;

  const copy = () => {
    try { navigator.clipboard.writeText(JSON.stringify(m, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  return (
    <div style={{
      position: "fixed", top: "calc(env(safe-area-inset-top) + 6px)", left: 6, right: 6, zIndex: 9999,
      background: "rgba(0,0,0,0.86)", color: "#fff", borderRadius: 10, padding: "8px 10px",
      fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11, lineHeight: 1.5,
      boxShadow: "0 4px 18px rgba(0,0,0,0.5)",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <b style={{ fontSize: 12, color: "#C9A227" }}>VIEWPORT DIAG</b>
        <span style={{ display: "flex", gap: 6 }}>
          <button onClick={measure} style={{ fontSize: 11, background: C.greenMid, color: "#fff", border: "none", borderRadius: 6, padding: "9px 8px", fontWeight: 700 }}>Remeasure</button>
          <button onClick={copy} style={{ fontSize: 11, background: C.gold, color: "#0E3B2E", border: "none", borderRadius: 6, padding: "9px 8px", fontWeight: 700 }}>{copied ? "Copied" : "Copy"}</button>
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
        {Object.entries(m).map(([k, v]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between",
            color: k === "navBottom_vs_visible" ? (Math.abs(Number(v)) > 2 ? "#F08" : "#6f6") : "#ddd",
            fontWeight: k === "navBottom_vs_visible" || k === "mode" ? 800 : 400 }}>
            <span>{k}</span><span>{String(v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Home({ session }: { session: any }) {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [badgeSync, setBadgeSync] = useState(0);
  const [dbInProgress, setDbInProgress] = useState<Round | null>(null);
  const [inProgressCount, setInProgressCount] = useState(0);
  // Weekly "finish your profile" nudge — dismissible; re-appears after 7 days.
  const [profNudgeHidden, setProfNudgeHidden] = useState<boolean>(() => {
    try { const v = typeof window !== "undefined" ? localStorage.getItem("bnn_prof_nudge") : null; return v ? (Date.now() - Number(v) < 7 * 86400000) : false; } catch { return false; }
  });
  const dismissProfNudge = () => { try { localStorage.setItem("bnn_prof_nudge", String(Date.now())); } catch { /* ignore */ } setProfNudgeHidden(true); };
  const profNudgeLogged = useRef(false);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  // 208.0: a new or held account sees a gate screen before anything loads (components/account-gate).
  const [accountGate, setAccountGate] = useState<AccountGateState | null>(null);
  // 212.221: an account that can't come in (rejected, merged, suspended, waiting) doesn't ask to be the scoring phone; it asked every 20 seconds and was refused
  const scoringDevice = usePrimaryScoringDevice(accountGate || profile?.banned ? "" : session.user.id);
  const [groups, setGroups] = useState<AppGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("dashboard");
  useEffect(() => { recordPhoneDiagnostic("app.screen", { screen: tab }); }, [tab]);
  // When a reused page (Members / Club settings) is opened FROM the admin home, we remember
  // that origin so the page shows an iOS-style back bar to return there. null = no back bar.
  const [returnTab, setReturnTab] = useState<Tab | null>(null);
  const tabTitle = (t: Tab | null) => (t === "admin" ? "Admin" : t === "players" ? "Members" : t === "groups" ? "Club settings" : "");
  // When the owe banner is tapped we want the Money tab to open straight on "Settle".
  // The MoneyTab remounts each time you enter it, so this one-shot flag is read on mount;
  // clear it whenever we're not on the money tab so a normal re-entry lands on Balances.
  const [moneyInitialTab, setMoneyInitialTab] = useState<"settle" | "balances" | null>(null);
  useEffect(() => { if (tab !== "money") setMoneyInitialTab(null); }, [tab]);
  // Game deep link (201.1): /?game=<code> from the live line-up page, a chat share, or a
  // game_added notification. Resolves the code to a game the signed-in person can see (RLS: a
  // player or a member of its club), switches to that club if needed, and opens the game room.
  // Unknown code or not a member: no-op, the Games tab shows as usual. Same shape as the tee-time
  // deep link below.
  // Season Wrapped deep link (205.0): /?wrapped=YYYY from the Dec 31 notification.
  const [wrappedYear, setWrappedYear] = useState<number | null>(() => {
    try { const y = Number(new URLSearchParams(window.location.search).get("wrapped")); return y > 2000 && y < 3000 ? y : null; } catch { return null; }
  });
  useEffect(() => { if (wrappedYear) setTab("dashboard"); }, [wrappedYear]);
  const clearWrappedYear = useCallback(() => {
    setWrappedYear(null);
    try { const url = new URL(window.location.href); if (url.searchParams.has("wrapped")) { url.searchParams.delete("wrapped"); window.history.replaceState({}, "", url.pathname + url.search); } } catch { /* ignore */ }
  }, []);
  const [deepGameCode, setDeepGameCode] = useState<string | null>(() => {
    try { const c = new URLSearchParams(window.location.search).get("game"); return c && /^\d{6}$/.test(c) ? c : null; } catch { return null; }
  });
  useEffect(() => {
    if (!deepGameCode) return;
    if (groupsLoading) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await must(supabase.from("games").select("id, group_id").eq("code", deepGameCode).maybeSingle());
        if (cancelled) return;
        const gid = (data as any)?.group_id as string | undefined;
        const id = (data as any)?.id as string | undefined;
        if (id && gid && groups.some((g) => g.id === gid)) {
          if (gid !== activeGroupId) {
            setActiveGroupId(gid);
            saveAppBootCache({ groups, activeGroupId: gid });
            void quiet(supabase.from("profiles").update({ active_group_id: gid }).eq("id", user.id), "remembered club");
            setProfile((p: any) => (p ? { ...p, active_group_id: gid } : p));
          }
          setGameSeed(null); setOpenGameId(id); setOpenGameVisit((v) => v + 1); setOpenGameReturnTab(null); setTab("games");
        }
      } catch (e) { if (!cancelled) notifyError(failureMessage("Couldn't open that game. Tap the link again", e as Error)); }
      if (!cancelled) {
        setDeepGameCode(null);
        try { const url = new URL(window.location.href); url.searchParams.delete("game"); window.history.replaceState({}, "", url.pathname + url.search); } catch { /* ignore */ }
      }
    })();
    return () => { cancelled = true; };
  }, [deepGameCode, groupsLoading, groups]);

  // Tee Times → game handoff (P4): a seed prefills Create Game; openGameId opens an
  // already-linked game. One-shot, cleared when we leave the Games tab (like money).
  const [gameSeed, setGameSeed] = useState<GameSeed | null>(null);
  const [openGameId, setOpenGameId] = useState<string | null>(null);
  const [openGameVisit, setOpenGameVisit] = useState(0);   // 212.211: counts links and notifications, so the same one works twice
  const [openCupId, setOpenCupId] = useState<string | null>(null);   // 212.180: tee time → its Cup
  // 212.7: the member's team rounds (scramble / alternate shot) — listed under their rounds, not in their stats
  const [teamRounds, setTeamRounds] = useState<TeamRound[]>([]);
  useEffect(() => {
    const uid = session?.user?.id as string | undefined;   // (the `user` const is defined further down)
    if (!uid || tab !== "rounds") return;
    let live = true;
    // 212.158: the Rounds tab is the member's own record; a test club's scrambles are not part of it (owner: "their own little island").
    loadTeamRounds(createClient(), uid, { excludeTestClubs: true }).then((x) => { if (live) setTeamRounds(x); }).catch(() => { if (live) notifyError("Couldn't load your team rounds. Pull down to try again."); });
    return () => { live = false; };
  }, [session?.user?.id, tab]);
  const [openGameReturnTab, setOpenGameReturnTab] = useState<"admin" | "profile" | "rounds" | null>(null);
  useEffect(() => { if (tab !== "games") { setGameSeed(null); setOpenGameId(null); setOpenGameReturnTab(null); setOpenCupId(null); } }, [tab]);
  const [stage, setStage] = useState<null | "setup" | { round: Round }>(null);
  // Tracks the in-progress round draft so we can show a "Resume" banner from any
  // screen. Re-read from storage whenever navigation happens (see refreshDraft).
  const [draftRound, setDraftRound] = useState<Round | null>(null);
  const refreshDraft = useCallback(() => {
    const d = loadDraft();
    setDraftRound(d && (!d.round.id || d.round.status === "in_progress") && draftHasScores(d.round) ? d.round : null);
  }, []);
  // Keep the resume banner in sync: re-check storage on mount and whenever we
  // leave the editor (stage changes), so the banner appears/disappears correctly.
  useEffect(() => { refreshDraft(); }, [refreshDraft, stage, tab]);
  const [viewing, setViewing] = useState<Round | null>(null);
  const [resumeChecked, setResumeChecked] = useState(false);
  // Deep link from a WhatsApp reminder (birdienumnum.vercel.app/?tt=<id>): page.tsx
  // stashes the id to localStorage before auth; read + clear it once here.
  const [deepTeeId, setDeepTeeId] = useState<string | null>(() => {
    try { const v = typeof window !== "undefined" ? localStorage.getItem("bnn_dl_tt") : null; if (v) localStorage.removeItem("bnn_dl_tt"); return v; } catch { return null; }
  });
  useEffect(() => { if (deepTeeId) setTab("teetimes"); }, [deepTeeId]);
  // 210.10: a notification about a club (approved, its report…) links /?tab=groups&club=<id> — refresh the member's
  // clubs (a just-approved club isn't in the list yet), select that club, and open Clubs.
  const [deepClubId, setDeepClubId] = useState<string | null>(null);
  // 212.168: /?clubstory=<year>&club=<id> opens the club's year story once that club is selected.
  // 212.168: the story opens only once the linked club is the active one — never another club's modal by fallback
  const [clubStoryYear, setClubStoryYear] = useState<{ year: number; club: string } | null>(null);
  const clearClubStoryYear = useCallback(() => setClubStoryYear(null), []);
  // Remembered until that club is actually selected — so the app's own startup load of clubs (which may finish
  // after the deep link's refresh) can't put the member back on their usual club.
  const pendingClubRef = useRef<string | null>(null);

  // 212.199: a "Cup is final" notice opens that Cup — in its own club, which may not be the one on screen
  const [deepCup, setDeepCup] = useState<{ id: string; club: string | null } | null>(null);
  useEffect(() => {
    if (!deepCup || groupsLoading) return;
    if (deepCup.club && deepCup.club !== activeGroupId && groups.some((g) => g.id === deepCup.club)) {
      const gid = deepCup.club;
      setActiveGroupId(gid); saveAppBootCache({ groups, activeGroupId: gid });
      void quiet(supabase.from("profiles").update({ active_group_id: gid }).eq("id", user.id), "remembered club");
      setProfile((p: any) => (p ? { ...p, active_group_id: gid } : p));
      return;   // runs again once that club is the active one
    }
    setGameSeed(null); setOpenGameId(null); setOpenGameReturnTab(null); setOpenCupId(deepCup.id); setTab("games"); setDeepCup(null);
  }, [deepCup, groupsLoading, groups, activeGroupId]);

  // Deep link from a notification (/?tab=money|games|teetimes…): open that tab once.
  useEffect(() => {
    try {
      const l = parseAppLink(window.location.search);   // lib/app-links — the same reading as an in-app tap
      if (l.cup) setDeepCup({ id: l.cup, club: l.cupClub });
      if (l.club) setDeepClubId(l.club);
      if (l.clubStory && l.club) setClubStoryYear({ year: l.clubStory, club: l.club });
      if (l.tab) setTab(l.tab as Tab);
      if (l.tab || l.club || l.cup) {
        const url = new URL(window.location.href); url.searchParams.delete("tab"); url.searchParams.delete("club"); url.searchParams.delete("clubstory"); url.searchParams.delete("cup");
        window.history.replaceState({}, "", url.pathname + url.search);
      }
    } catch { /* ignore */ }
  }, []);

  // In-app navigation when a "live" notification (one carrying a link) is tapped. Parses the
  // stored link (/?tab=… or /?tt=<id>) and routes without a full reload.
  const navigateFromNotif = (link?: string | null) => {
    if (!link) return;
    try {
      const l = parseAppLink(link);   // lib/app-links — the same reading as opening from a phone notification
      setStage(null); setViewing(null); setMoreOpen(false); setReturnTab(null);
      if (l.cup) setDeepCup({ id: l.cup, club: l.cupClub });
      else if (l.club) { setDeepClubId(l.club); if (l.clubStory) setClubStoryYear({ year: l.clubStory, club: l.club }); setTab("groups"); }
      else if (l.wrapped) { setWrappedYear(l.wrapped); setTab("dashboard"); }
      else if (l.game) { setDeepGameCode(l.game); setTab("games"); }
      else if (l.teeTime) { setDeepTeeId(l.teeTime); setTab("teetimes"); }
      else if (l.tab) setTab(l.tab as Tab);
    } catch { /* ignore malformed links */ }
  };

  // A deep link may point at a tee time in a group the user isn't currently viewing.
  // Resolve that tee time's group and switch to it BEFORE handing the id to TeeTimes,
  // so the tee time is actually in the loaded list when TeeTimes tries to open it.
  // deepTeeGroupId: undefined = still resolving; null = unresolvable (unknown id, or
  // not a member — let TeeTimes try the current group and gracefully no-op); string =
  // the target group (we switch to it and wait until it's active).
  const [deepTeeGroupId, setDeepTeeGroupId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!deepTeeId) { setDeepTeeGroupId(undefined); return; }
    if (groupsLoading) return; // wait until we know which groups the user belongs to
    let cancelled = false;
    (async () => {
      let gid: string | null = null;
      try {
        const data = await must(supabase.from("tee_times").select("group_id").eq("id", deepTeeId).maybeSingle());
        gid = ((data as any)?.group_id as string) || null;
      } catch (e) { if (!cancelled) notifyError(failureMessage("Couldn't open that tee time. Tap the link again", e as Error)); }
      if (cancelled) return;
      if (gid && groups.some((g) => g.id === gid)) {
        setDeepTeeGroupId(gid);
        if (gid !== activeGroupId) {
          setActiveGroupId(gid);
          saveAppBootCache({ groups, activeGroupId: gid });
          void quiet(supabase.from("profiles").update({ active_group_id: gid }).eq("id", user.id), "remembered club");
          setProfile((p: any) => (p ? { ...p, active_group_id: gid } : p));
        }
      } else {
        setDeepTeeGroupId(null); // unknown tee time or not a member — don't switch
      }
    })();
    return () => { cancelled = true; };
    // activeGroupId intentionally omitted: we set it here and don't want to re-run on our own change
  }, [deepTeeId, groupsLoading, groups]);
  // Only pass the deep link to TeeTimes once its group is the active one (or we've
  // given up resolving), so TeeTimes can't prematurely "consume" it against the wrong group.
  const deepReady = !!deepTeeId && deepTeeGroupId !== undefined && (deepTeeGroupId === null || activeGroupId === deepTeeGroupId);

  // 210.11: the game room the member was last in is only resumed while that game is still being played. Ask the
  // server (the game may have been finished on another phone); fall back to this phone's copy when offline. A
  // finished or deleted game is forgotten, so the app opens on the dashboard.
  const [activeGameChecked, setActiveGameChecked] = useState(false);
  useEffect(() => {
    const ag = loadActiveGame();
    if (!ag) { setActiveGameChecked(true); return; }
    let live = true;
    (async () => {
      let serverStatus: string | null | undefined;
      try {
        const { data, error } = await supabase.from("games").select("status").eq("id", ag.gameId).maybeSingle();
        // quiet: not known: the game on this phone is opened, and opening it says if it can't load
        serverStatus = error ? undefined : data ? ((data as { status?: string | null }).status ?? "active") : null;
      } catch { serverStatus = undefined; }
      if (!live) return;
      if (!shouldResumeGame(serverStatus, loadGameSnapshot(ag.gameId)?.game?.status)) clearActiveGame();
      setActiveGameChecked(true);
    })();
    return () => { live = false; };
  }, [supabase]);

  // On open, resume an in-progress round straight into the scorecard.
  // Priority: an active (still-being-played) game → this device's round draft → the server's in-progress round.
  useEffect(() => {
    if (resumeChecked || scoringDevice === "checking" || !activeGameChecked) return;
    // 212.221: sent here by the page a broken screen shows: open on Home, don't go back into what broke. Nothing is forgotten
    try { if (window.sessionStorage.getItem(STAY_HOME)) { window.sessionStorage.removeItem(STAY_HOME); setResumeChecked(true); return; } } catch { /* as usual */ }
    // A deep link (a game, a tee time, a Cup) takes priority over resuming a round/game.
    if (deepGameCode || openGameId || deepTeeId || deepCup || openCupId || parseScoreCorrection(window.location.search)) { setResumeChecked(true); return; }
    // If the user was in a game room, reopen the Games tab so it can restore the room.
    if (loadActiveGame()) {
      setResumeChecked(true);
      setStage(null);
      setTab("games");
      return;
    }
    const d = loadDraft();
    if (d && (!d.round.id || d.round.status === "in_progress") && draftHasScores(d.round)) {
      setResumeChecked(true);
      setStage({ round: d.round });
      return;
    }
    // Mid round-setup / course edit: reopen the setup screen so the persisted edits (176.11)
    // restore, instead of dropping the user on the dashboard with their changes seemingly gone.
    if (loadEditorDraft("round-setup")) {
      setResumeChecked(true);
      // 212.157: a draft started while a test club was active would only be refused by the rounds table at the
      // end (0251); say so now instead of reopening the setup screen.
      if (groups.find((g) => g.id === activeGroupId)?.is_test) {
        if (typeof window !== "undefined") notifyInfo("Rounds aren't recorded in a test club (App Testing). Switch to your club to log a round.");
        setTab("dashboard");
        return;
      }
      setStage("setup");
      setTab("dashboard");
      return;
    }
    // Mid course-library edit: reopen the Courses tab so CoursesLibrary reopens the editor
    // (its form-draft then restores the edits), instead of dropping the user on the dashboard.
    if (loadActiveCourseEdit()) {
      setResumeChecked(true);
      setStage(null);
      setTab("courses");
      return;
    }
    // No local draft — wait until rounds have loaded, then check the server.
    if (loading) return;
    setResumeChecked(true);
    if (dbInProgress && draftHasScores(dbInProgress)) {
      setStage({ round: dbInProgress });
    }
  }, [resumeChecked, loading, dbInProgress, deepTeeId, scoringDevice, activeGameChecked]);

  const user = session.user;
  const displayName = profile?.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "Golfer";

  // The app shell is a fixed-height flex column: content scrolls inside scrollRef and
  // the bottom nav is a normal flex child, NOT position:fixed. On iOS home-screen PWAs
  // position:fixed drifts during scroll and visualViewport reports the wrong height, so
  // layout-pinning the nav is the only reliable way to keep it glued to the bottom.
  const scrollRef = useRef<HTMLDivElement>(null);

  const index = profile?.handicap_index ?? null;

  // 212.207: the account, the clubs and the rounds each keep the last good copy when they can't be read, and say so
  const acctLs = useLoad(), clubsLs = useLoad(), roundsLs = useLoad();
  const runAcct = acctLs.run, runClubs = clubsLs.run, runRounds = roundsLs.run;
  const activateEmailInvites = useCallback(async () => {
    if (!user.email) return;
    await quiet(supabase.rpc("accept_group_email_invites"), "tried again every time the app opens");
  }, [user.id, user.email]);

  const loadGroups = useCallback(async (preferId?: string | null) => {
    // Offline: don't sit on "Loading clubs…" waiting for a request that can't land.
    // Hydrate groups + active group from cache immediately.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const cache = loadAppBootCache();
      if (cache?.groups?.length) {
        setGroups(cache.groups as any);
        setActiveGroupId(cache.activeGroupId ?? cache.groups[0]?.id ?? null);
      } else { setGroups([]); setActiveGroupId(null); }
      setGroupsLoading(false);
      return;
    }
    setGroupsLoading(true);
    await activateEmailInvites();
    const ok = await runClubs(user.id, async () => {
    // bounded: one member's clubs
    const data = await must(supabase
      .from("group_members")
      .select("group_id, role, status, is_support, groups(id, name, status, is_test)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true }));

    let list: AppGroup[] = (data || [])
      // Drop memberships whose group row no longer exists (e.g. just deleted) —
      // the join returns a null group for those, and they must not show in the picker.
      .filter((m: any) => !!m.groups && !!m.groups.id)
      // Hide groups still awaiting admin approval (legacy groups have no status → treated as active).
      .filter((m: any) => (m.groups?.status ?? "active") === "active" || m.is_support === true)
      .map((m: any) => ({
        id: m.groups?.id || m.group_id,
        name: m.groups?.name || "Club",
        role: m.role,
        status: m.status,
        is_support: !!m.is_support,
        is_test: !!m.groups?.is_test,
      })).filter((g: AppGroup) => !!g.id);

    if (!list.length && !(data && data.length) && profile?.account_status === "active") {
      // Stranded (or brand-new) — no membership rows at all. First try to land them
      // in the app's designated default group and bring any homeless rounds along.
      const gid = await must(supabase.rpc("join_default_group", { p_email: user.email || "" }));
      if (gid) {
        const gg = await must(supabase.from("groups").select("id, name").eq("id", gid as string).maybeSingle());
        if (gg) list = [{ id: gg.id, name: gg.name, role: "member", status: "active" }];
      }
      // 210.8 (owner): no automatic club. The old fallback created an ACTIVE "Main" club the member ran — a club
      // that skipped approval and could be renamed and grown. A member with no club joins one by invite, or
      // requests one (Clubs page) for a system admin to approve.
    }

    return () => {
    setGroups(list);
    const preferred = preferId ?? pendingClubRef.current ?? profile?.active_group_id ?? null;
    if (pendingClubRef.current && list.some((g) => g.id === pendingClubRef.current)) pendingClubRef.current = null;   // selected now
    const next = (preferred && list.some((g) => g.id === preferred)) ? preferred : list[0]?.id || null;
    setActiveGroupId(next);
    saveAppBootCache({ groups: list, activeGroupId: next });
    if (next && next !== profile?.active_group_id) {
      void quiet(supabase.from("profiles").update({ active_group_id: next }).eq("id", user.id), "remembered club");
      setProfile((p: any) => p ? ({ ...p, active_group_id: next }) : p);
    }
    }; });
    if (!ok) {   // never "no clubs" from a failed read: the clubs on screen, or the ones this phone last saw
      const cache = loadAppBootCache();
      if (cache?.groups?.length) {
        setGroups((g) => (g.length ? g : cache.groups as any));
        setActiveGroupId((a) => a ?? cache.activeGroupId ?? cache.groups![0]?.id ?? null);
      }
    }
    setGroupsLoading(false);
  }, [runClubs, activateEmailInvites, user.id, user.email, profile?.active_group_id, profile?.account_status]);
  useEffect(() => {
    if (!deepClubId || !user?.id) return;
    const id = deepClubId;
    pendingClubRef.current = id;
    setDeepClubId(null);
    void loadGroups(id).then(() => setTab("groups"));
  }, [deepClubId, user?.id, loadGroups]);

  // Load (or create) this user's profile: display name, handicap index, GHIN number.
  const loadProfile = useCallback(async () => {
    // Offline: skip the network entirely so we don't hang on a request that can't
    // complete — use the cached profile (or a minimal local one) immediately.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const cache = loadAppBootCache();
      setProfile(cache?.profile || { id: user.id, display_name: user.user_metadata?.full_name || null, handicap_index: null, ghin_number: null, is_admin: false });
      return;
    }
    const ok = await runAcct(user.id, async () => {
    let data: any = await must(supabase.from("profiles").select("*").eq("id", user.id).maybeSingle());
    if (!data || data.account_status === "new" || data.account_status === "pending") {
      // The server decides: creates the profile if needed, runs the duplicate check, admits invitees.
      // 212.207: a request that failed is not "Waiting for approval" — an approved member was told that when the connection dropped
      const acct = await must(supabase.rpc("begin_account", { p_invite_code: null }));
      if (!acct) throw new Error("no answer about this account");
      if ((acct as any).state !== "active") return () => { setAccountGate(acct as AccountGateState); setProfile({ id: user.id }); };
      data = await must(supabase.from("profiles").select("*").eq("id", user.id).maybeSingle());
    }
    if (data && ["merged", "removed"].includes(data.account_status)) return () => { setAccountGate({ state: "blocked", reason: data.account_status }); setProfile(data); };
    return () => {
    setAccountGate((g) => (g && g.state !== "blocked" ? null : g));
    if (data) {
      setProfile(data);
      saveAppBootCache({ profile: data });
      void quiet(supabase.from("profiles").update({ last_active: new Date().toISOString(), email: user.email }).eq("id", user.id), "last active");
      void quiet(supabase.rpc("mark_active", { p_standalone: (typeof window !== "undefined") && ((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || (window.navigator as any).standalone === true) }), "activity and install mode, for analytics");
      return;
    }
    // (208.0: profiles are created on the server by begin_account, with the Google name — never by the browser.)
    setProfile({ id: user.id, display_name: (user.user_metadata?.full_name || user.user_metadata?.name || "").trim() || null, handicap_index: null, ghin_number: null, is_admin: false });
    }; });
    if (!ok) { const cached = loadAppBootCache()?.profile; if (cached?.id === user.id) setProfile((p: any) => p ?? cached); }
  }, [runAcct, user.id, user.email, user.user_metadata]);

  useEffect(() => { loadProfile(); }, [loadProfile]);
  useEffect(() => { if (profile && !accountGate) loadGroups(); }, [loadGroups, profile, accountGate]);

  // After a group is deleted, clear any pointer to it and reload. loadGroups will
  // fall back to (or create) the "Main" group when the user has none left.
  const onGroupDeleted = useCallback(async () => {
    setActiveGroupId(null);
    setProfile((p: any) => p ? ({ ...p, active_group_id: null }) : p);
    await quiet(supabase.from("profiles").update({ active_group_id: null }).eq("id", user.id), "remembered club");
    await loadGroups();
  }, [loadGroups, user.id]);

  const saveIndex = async (idx: number | null) => {
    const previous = profile?.handicap_index ?? null;
    setProfile((p: any) => ({ ...p, handicap_index: idx }));
    // A handicap that silently fails to save changes every net score recorded afterwards, and the
    // optimistic update above gives the player no reason to doubt it. On failure, put the old
    // value back so the screen matches the database.
    if (!(await write(hit(supabase.from("profiles").update({ handicap_index: idx }, { count: "exact" }).eq("id", user.id)),
      "Couldn't save your handicap index"))) {
      setProfile((p: any) => ({ ...p, handicap_index: previous }));
    }
  };

  const loadRounds = useCallback(async () => {
    setLoading(true);
    // 212.207: offline or refused, the rounds already on screen stay ("Couldn't refresh"); the history never reads as empty
    await runRounds(user.id, async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
    // Personal views intentionally show this user's rounds across every group.
    // 210.4: every row, paged — a single request stops at 1,000 rows (holes reach that at ~55 rounds).
    let rs: any[];
    try {
      rs = await fetchAll<any>((from, to) => supabase.from("rounds").select("*, groups(name)").eq("user_id", user.id).is("deleted_at", null)
        .order("played_at", { ascending: false }).order("id").range(from, to));
    } catch {
      // quiet: 212.205 (owner, Dec 29): one more try, the SAME request. It used to retry without the deleted_at filter (from before
      // migration 0058), so a deleted round came back into the history until the next good load.
      rs = await fetchAll<any>((from, to) => supabase.from("rounds").select("*, groups(name)").eq("user_id", user.id).is("deleted_at", null)
        .order("played_at", { ascending: false }).order("id").range(from, to));
    }
    const ids = rs.map((r: any) => r.id);
    const hs = await fetchAllIn<any>(supabase, "holes", "round_id", ids);   // without its holes a round would show no scores
    const byRound: Record<string, Hole[]> = {};
    (hs || []).forEach((h: any) => { (byRound[h.round_id] ||= []).push(h); });
    // Shared preparation (lib/round-prep): the season summary uses exactly the same step.
    const merged: Round[] = rs.map((r: any) => prepareRound({ ...r, group_name: r.groups?.name || null, holes: dedupeHoles(byRound[r.id] || []) }) as Round);
    // Keep in-progress rounds out of the normal list (no clutter); surface the most
    // recent one for resume (covers a cleared-storage or different-device case).
    const finished = merged.filter((r: any) => (r.status ?? "final") !== "in_progress");
    const inProgAll = merged.filter((r: any) => (r.status ?? "final") === "in_progress")
      .sort((a: any, b: any) => +new Date(b.played_at) - +new Date(a.played_at));
    const inProg = inProgAll[0] || null;
    // Daily completion may have happened while this installation was closed.
    // Retire only an acknowledged local copy after a successful complete read;
    // unknown server state and unacknowledged phone edits remain recoverable.
    return () => {
    const local = loadDraft()?.round;
    if (local?.id && !personalDraftIsPending(local) && rs.some((r: any) => r.id === local.id && r.status === "final")) {
      clearDraft(local.id);
      refreshDraft();
    }
    setRounds(finished);
    setDbInProgress(inProg);
    setInProgressCount(inProgAll.length);
    }; });
    setLoading(false);
  }, [runRounds, user.id, refreshDraft]);

  useEffect(() => { loadRounds(); }, [loadRounds]);

  // Stale-game/round maintenance is a daily server job (0234), not an app-open side effect.

  // Keep achievements in step with finished rounds. This single reconcile covers
  // every finalize path (new round, mark-complete, game-recorded) and doubles as
  // the one-time backfill of history — it's idempotent and a no-op when nothing
  // changed, so running it on each rounds change is cheap. Only bumps the wall's
  // refresh key when something actually moved.
  useEffect(() => {
    if (!user?.id || !rounds.length) return;
    let alive = true;
    // 211.6: the SERVER works out badges and the player card from this member's rounds as the database holds
    // them (lib/member-stats-server) — the phone sends no numbers, so neither can be overwritten by hand.
    // quiet: badges catch up on the next open
    fetch("/api/member-stats", { method: "POST" }).then((r) => (r.ok ? r.json() : null)).then((res) => {
      if (alive && res && (res.badgesChanged || res.badgesRemoved)) setBadgeSync((v) => v + 1);
    }).catch(() => {});
    return () => { alive = false; };
  }, [rounds, user?.id]);

  const clearRecoveredDraft = (id: string, before: Round | null) => {
    const current = loadDraft()?.round;
    // A delayed server reply must not clear edits entered after the action began.
    if (before && current && sameDraftRound(current, before) && personalRoundFingerprint(current) === personalRoundFingerprint(before)) clearDraft(id);
    refreshDraft();
  };

  const deleteRound = async (id: string) => {
    const draftAtStart = loadDraft()?.round ?? null;
    const r = rounds.find((x) => x.id === id);
    // A round recorded from a game is just a personal copy — deleting it never
    // touches the game result, the leaderboard, or any posted/paid winnings
    // (those live on the game, not the round). Make that explicit so nobody
    // panics that they've broken the money.
    if (r?.game_id && typeof window !== "undefined") {
      const ok = await askConfirm({ title: "Delete it from your history?", message: "This round came from a Club game. Deleting it only removes it from your own history and handicap — it does NOT change the game result or any winnings already posted to Money.", confirmLabel: "Delete", danger: true });
      if (!ok) return;
    }
    // Soft-delete every round (not just game-linked ones). A hard DELETE that RLS
    // doesn't permit silently removes 0 rows; an owner UPDATE is allowed, so setting
    // deleted_at reliably removes the round from all stats/handicap. It also survives
    // any re-post (recordMyGameRound finds the hidden row and updates it in place).
    const { data: deleted, error } = await supabase.from("rounds").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id");
    if (error) { notifyError(failureMessage("Couldn't delete that round", error)); return; }
    if (!deleted?.some((row: { id: string }) => row.id === id)) { notifyError("That round was not deleted. Your local scores are still saved. Reload and try again."); return; }
    await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "round_deleted", summary: `Deleted a round${r ? ` at ${r.course}` : ""}` });
    clearRecoveredDraft(id, draftAtStart);
    await loadRounds();
  };

  // Finalize an in-progress round exactly as it stands (e.g. only 9 or 15 holes played).
  // status='final' is what makes a round count in stats; a partial round is legitimate.
  const markRoundComplete = async (r: Round) => {
    const draftAtStart = loadDraft()?.round ?? null;
    const gross = (r.holes || []).reduce((s: number, h: any) => s + (h.strokes || 0), 0);
    const { data: completed, error } = await supabase.from("rounds")
      .update({ status: "final", gross_score: gross || null, played_at: (r as any).played_at || new Date().toISOString(), finished_by: user.id, finished_at: new Date().toISOString() })
      .eq("id", r.id).select("id");
    if (error) { notifyError(failureMessage("Couldn't mark that round complete", error)); return; }
    if (!completed?.some((row: { id: string }) => row.id === r.id)) { notifyError("That round was not completed. Your local scores are still saved. Reload and try again."); return; }
    await logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "round_completed", summary: `Marked a round complete${r.course ? ` at ${r.course}` : ""}` });
    clearRecoveredDraft(r.id, draftAtStart);
    await loadRounds();
  };

  // Discard every unfinished (in_progress) round for this user in one action. These never
  // counted toward stats or handicap (the app ignores in_progress), so this only clears
  // clutter. Soft-delete (deleted_at) so it's recoverable server-side if ever needed.
  const discardAllInProgress = async () => {
    const draftAtStart = loadDraft()?.round ?? null;
    if (!(await askConfirm({ title: `Discard ${inProgressCount > 1 ? `all ${inProgressCount} unfinished rounds` : "this unfinished round"}?`, message: "They were never completed, so this doesn’t touch your stats or handicap.", confirmLabel: "Discard", danger: true }))) return;
    const { data: discarded, error } = await supabase.from("rounds").update({ deleted_at: new Date().toISOString() })
      .eq("user_id", user.id).eq("status", "in_progress").is("deleted_at", null).select("id");
    if (error) { notifyError(failureMessage("Couldn't discard that", error)); return; }
    const local = loadDraft()?.round;
    if (local?.id && discarded?.some((r: { id: string }) => r.id === local.id)) clearRecoveredDraft(local.id, draftAtStart);
    refreshDraft();
    setStage(null);
    await loadRounds();
  };

  const resumePersonalRound = (round: Round) => { setViewing(null); setTab("dashboard"); setStage({ round }); };
  const completeRecoveredRound = (round: Round) => {
    const local = loadDraft()?.round;
    if (local && sameDraftRound(local, round) && personalDraftIsPending(local)) {
      notifyInfo("Finish this round from its scorecard so your latest scores saved on this device are included.");
      resumePersonalRound(local);
      return;
    }
    void markRoundComplete(local && sameDraftRound(local, round) ? local : round);
  };

  const chooseGroup = async (id: string) => {
    setActiveGroupId(id);
    setProfile((p: any) => p ? ({ ...p, active_group_id: id }) : p);
    await quiet(supabase.from("profiles").update({ active_group_id: id }).eq("id", user.id), "remembered club");
  };

  // Master admin: temporarily enter a group as a logged support member and drop
  // straight into it. Membership-based access carries the session; exiting removes
  // only the support row (never a real membership).
  const enterSupportGroup = async (g: { group_id: string; name: string }) => {
    const { error } = await supabase.rpc("admin_enter_group", { p_group: g.group_id, p_email: user.email || "" });
    if (error) { notifyError(failureMessage("Couldn't enter the Club", error)); return; }
    await logActivity(supabase, { actor_id: user.id, actor_name: user.email || "Master admin", action: "admin_entered_group", group_id: g.group_id, summary: `Master admin entered Club "${g.name}" (support session)` });
    await loadGroups(g.group_id);
    setStage(null); setViewing(null); setMoreOpen(false); setTab("dashboard");
  };
  const exitSupportGroup = async (g: { group_id: string; name: string }) => {
    const { error } = await supabase.rpc("admin_exit_group", { p_group: g.group_id });
    if (error) { notifyError(failureMessage("Couldn't exit the Club", error)); return; }
    await logActivity(supabase, { actor_id: user.id, actor_name: user.email || "Master admin", action: "admin_exited_group", group_id: g.group_id, summary: `Master admin exited group "${g.name}" (support session)` });
    await loadGroups();
  };

  // 212.171: Season Wrapped's drill-down opens a round (the Rounds tab's detail) or a game. 212.173: the story remembers
  // where it was (seasonResume); the round's or game's back returns to Rounds, where the story reopens at that list.
  const [seasonResume, setSeasonResume] = useState<SeasonResume | null>(null);
  useEffect(() => { if (tab !== "rounds" && tab !== "games") setSeasonResume(null); }, [tab]);
  const openSeasonRound = (r: Round, back: SeasonResume) => { setSeasonResume(back); setStage(null); setMoreOpen(false); setReturnTab(null); setViewing(r); setTab("rounds"); };
  const openSeasonGame = (id: string, back: SeasonResume) => { setSeasonResume(back); setStage(null); setViewing(null); setMoreOpen(false); setReturnTab(null); setGameSeed(null); setOpenGameReturnTab("rounds"); setOpenGameId(id); setTab("games"); };
  const clearSeasonResume = useCallback(() => setSeasonResume(null), []);
  const inFlow = stage || viewing;
  const [moreOpen, setMoreOpen] = useState(false);
  const activeGroup = groups.find((g) => g.id === activeGroupId) || groups[0] || null;

  const [scoreCorrectionVisit, setScoreCorrectionVisit] = useState(0);
  useScoreCorrectionNavigation({
    ready: !groupsLoading && !loading,
    userId: user.id,
    groups,
    readGame: async id => {
      // Bounded by the primary key; the linked game determines its club, never the current picker.
      const { data, error } = await supabase.from("games").select("id,group_id").eq("id", id).maybeSingle();
      if (error) throw new Error("Could not check this game's club. Reconnect and try the link again; saved scores are unchanged.");
      return data;
    },
    readRound: async id => {
      const draft = loadDraft()?.round;
      if (draft && (id === "draft" || (draft.id || draft.draft_session_id) === id)) return draft;
      if (draft && personalDraftIsPending(draft)) throw new Error("Finish or save your current personal round before opening a different round. Its saved scores are unchanged.");
      const edit = loadEditorDraft<{ round?: Round }>(`round:${id}`, Infinity);
      if (edit?.round) return edit.round;
      // Personal rounds are always constrained to the signed-in owner.
      const { data, error } = await supabase.from("rounds").select("*,groups(name)").eq("id", id).eq("user_id", user.id).is("deleted_at", null).maybeSingle();
      if (error) throw new Error("Could not open this round. Reconnect and try again; saved scores are unchanged.");
      if (!data) return null;
      // throws: the "fix this score" link that asked shows it
      const holes = await fetchAll<any>((from, to) => supabase.from("holes").select("*").eq("round_id", id).order("hole_number").range(from, to));
      return prepareRound({ ...data, group_name: (data.groups as any)?.name || null, holes: dedupeHoles(holes) }) as Round;
    },
    selectClub: id => {
      setActiveGroupId(id);
      saveAppBootCache({ groups, activeGroupId: id });
      setProfile((p: any) => p ? { ...p, active_group_id: id } : p);
      void quiet(supabase.from("profiles").update({ active_group_id: id }).eq("id", user.id), "remembered club");
    },
    openGame: id => { setScoreCorrectionVisit(v => v + 1); setStage(null); setViewing(null); setMoreOpen(false); setReturnTab(null); setGameSeed(null); setOpenGameReturnTab(null); setOpenGameId(id); setTab("games"); },
    openRound: round => { setScoreCorrectionVisit(v => v + 1); setViewing(null); setMoreOpen(false); setReturnTab(null); setStage({ round }); setTab("rounds"); },
    reportError: message => notifyInfo(message),
  });

  // Profile-completion nudge funnel: log one impression per session when the banner is
  // visible, and a click when the CTA is tapped (see the button below).
  const showProfNudge = !!(activeGroup && !profNudgeHidden && profile && (!profile.avatar_url || profile.handicap_index == null));
  useEffect(() => {
    if (showProfNudge && !profNudgeLogged.current && user?.id) {
      profNudgeLogged.current = true;
      logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "profile_nudge_shown", summary: "Profile-completion nudge shown" });
    }
  }, [showProfNudge, user?.id, displayName]);

  // Aggregated owe-banner: how much the current user owes across ALL their groups.
  const [owed, setOwed] = useState<{ cents: number; clubs: { id: string; name: string; cents: number }[] }>({ cents: 0, clubs: [] });
  const loadOwed = useCallback(async () => {
    const gids = groups.map((g) => g.id);
    if (!gids.length) { setOwed({ cents: 0, clubs: [] }); return; }
    // 210.4: every row, paged (a request stops at 1,000 rows). A failed read keeps the last good figure —
    // it never shows "you owe nothing" from missing data.
    let exp: any[], setl: any[], gg: any[], sh: any[], py: any[];
    try {
      [exp, setl, gg] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from("expenses").select("id, group_id, payer_user_id, amount_cents").in("group_id", gids).is("deleted_at", null).order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("settlements").select("id, group_id, from_user_id, to_user_id, amount_cents, status").in("group_id", gids).order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("group_guests").select("id, group_id, sponsor_user_id").in("group_id", gids).order("id").range(from, to)),
      ]);
      const ids = exp.map((e) => e.id);
      [sh, py] = await Promise.all([fetchAllIn<any>(supabase, "expense_shares", "expense_id", ids), fetchAllIn<any>(supabase, "expense_payers", "expense_id", ids)]);
    } catch { return; }   // quiet: the last good figure stays; it never becomes "you owe nothing"
    const exps = exp;
    const g2 = (o: Record<string, any[]>, k: string) => (o[k] || (o[k] = []));
    const expBy: Record<string, any[]> = {}; exps.forEach((e) => g2(expBy, e.group_id).push(e));
    const setlBy: Record<string, any[]> = {}; ((setl || []) as any[]).filter((x) => (x.status || "confirmed") === "confirmed").forEach((x) => g2(setlBy, x.group_id).push(x));
    const ggBy: Record<string, any[]> = {}; ((gg || []) as any[]).forEach((x) => g2(ggBy, x.group_id).push(x));
    const expToGroup: Record<string, string> = {}; exps.forEach((e) => { expToGroup[e.id] = e.group_id; });
    const shBy: Record<string, any[]> = {}; ((sh || []) as any[]).forEach((x) => { const gid = expToGroup[x.expense_id]; if (gid) g2(shBy, gid).push(x); });
    const pyBy: Record<string, any[]> = {}; ((py || []) as any[]).forEach((x) => { const gid = expToGroup[x.expense_id]; if (gid) g2(pyBy, gid).push(x); });
    const nameById: Record<string, string> = {}; groups.forEach((g) => { nameById[g.id] = g.name; });
    const clubs = gids
      .map((gid) => ({ id: gid, name: nameById[gid] || "Club", cents: -(computeBalances(expBy[gid] || [], shBy[gid] || [], setlBy[gid] || [], ggBy[gid] || [], pyBy[gid] || [])[user.id] || 0) }))
      .filter((c) => c.cents > 0)
      .sort((a, b) => b.cents - a.cents);
    setOwed({ cents: clubs.reduce((s, c) => s + c.cents, 0), clubs });
  }, [groups, user.id]);
  useEffect(() => { loadOwed(); }, [loadOwed]);
  // Everyone can see the Clubs tab — that's where a member requests a new club and
  // switches between the clubs they belong to. (Creation is still request-and-approve
  // until we open up free self-serve creation.)
  const showGroupsTab = true;

  if (accountGate?.state === "possible_duplicate") return <IsThisYou gate={accountGate} onNotMe={() => setAccountGate({ state: "pending", kind: "possible_duplicate", signed_in_as: user.email })} />;
  if (accountGate?.state === "pending") return <WaitingForApproval gate={accountGate} />;
  if (accountGate?.state === "blocked") return <AccountUnavailable reason={accountGate.reason} />;

  // nothing on this phone to show instead: say so, rather than "Waiting for approval" or an app with no clubs
  const appPage = (child: React.ReactNode) => <div style={{ maxWidth: 480, margin: "44px auto 0", padding: "16px" }}><div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}><Wordmark width={220} /></div>{child}</div>;
  if (acctLs.failed && !profile) return appPage(<LoadNotice state={{ failed: true, at: null }} what="your account" onRetry={loadProfile} />);
  if (clubsLs.failed && !groupsLoading && !groups.length) return appPage(<LoadNotice state={{ failed: true, at: null }} what="your clubs" onRetry={() => loadGroups()} />);
  if (groupsLoading || (!!profile && !groups.length && !clubsLs.at && !clubsLs.failed && !(typeof navigator !== "undefined" && navigator.onLine === false))) {
    return <div style={{ maxWidth: 1040, margin: "0 auto", padding: "20px 16px 60px", color: C.sage }}>Loading clubs…</div>;
  }

  if (profile?.banned) {
    return (
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "60px 20px", textAlign: "center" }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>🚫</div>
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 700 }}>Account suspended</div>
        <div style={{ color: C.sage, fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>
          Your access to Birdie Num Num has been suspended. If you think this is a mistake, contact the app administrator.
        </div>
      </div>
    );
  }

  if (profile?.deactivated) {
    return (
      <div style={{ maxWidth: 480, margin: "80px auto", padding: 24, textAlign: "center" }}>
        <Wordmark width={220} />
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 20, marginTop: 24 }}>Your access is paused</div>
        <div style={{ color: C.sage, fontSize: 14, marginTop: 10, lineHeight: 1.6 }}>
          An administrator has deactivated your account. Your history is saved. If you think this is a mistake, please reach out to your group admin.
        </div>
        <button style={{ ...btn(false), marginTop: 20 }} onClick={() => { void signOutSafely(user.id, { signOut: () => supabase.auth.signOut(), confirm: askConfirm, notify: notifyError }); }}>Sign out</button>
        {/* 212.132: the paused screen renders before Home's hosts, so the sign-out sheet and any error went to the browser's own
            dialogs (the one thing components/confirm exists to avoid). The hosts are mounted here too. */}
        <Toaster />
        <ConfirmHost />
      </div>
    );
  }

  // Require a real name before using the app, so group-mates see a name, not an email.
  if (profile && !((profile.display_name || "").trim())) {
    return <NameGate user={user} onSaved={loadProfile} />;
  }

  const testMode = !!profile?.is_test || !!groups.find((g) => g.id === activeGroupId)?.is_test;

  return (
    <div data-diag="shell" className="app-shell">
      <Toaster />
      <ConfirmHost />
      <ViewportDiag />
      {testMode && (
        <div aria-hidden="true" style={{ position: "fixed", top: "env(safe-area-inset-top, 0px)", left: 0, right: 0, bottom: 0, border: "3px solid #DC2626", pointerEvents: "none", zIndex: 9999 }}>
          <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", background: "#DC2626", color: "#fff", fontSize: 11, fontWeight: 800, letterSpacing: 1, padding: "2px 10px", borderRadius: "0 0 8px 8px" }}>TEST MODE</div>
        </div>
      )}
      <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: moreOpen ? "hidden" : "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch" }}>
      <InstallHint />
      <PullToRefresh scrollEl={scrollRef} onRefresh={async () => { await Promise.all([loadProfile(), loadGroups(), loadRounds()]); }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "20px 16px 24px" }}>
      <ScoringDeviceNotice userId={session.user.id} />
      {/* Line 1: logo + active club (display only — change it in the Clubs tab) */}
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <Wordmark width={150} />
        {activeGroup && (
          <span style={{ background: C.greenLight, color: C.cream, fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 14 }}>
            {activeGroup.name}
          </span>
        )}
      </div>

      {/* Line 2: name + handicap, notifications, new round */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: C.cream, fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayName}</div>
          <div style={{ color: C.sage, fontSize: 12 }}>{index != null ? `Handicap ${index}` : "Set your handicap in Profile"}</div>
        </div>
        <NotificationBell user={user} onNavigate={navigateFromNotif} onSeeAll={() => { setTab("notifications"); setReturnTab(null); setStage(null); setViewing(null); }} />
        {tab !== "money" && <button style={{ ...btn(true), opacity: activeGroup ? 1 : 0.62 }} disabled={!activeGroup} onClick={() => {
          // 212.157: a test club never records rounds (the rounds table refuses them, 0251). Say so here, at the
          // start, rather than letting the editor autosave fail silently and the final save throw after 18 holes.
          if (activeGroup?.is_test) {
            if (typeof window !== "undefined") notifyInfo(`Rounds aren't recorded in ${activeGroup.name} — it's a test club. Switch to your club to log a round.`);
            return;
          }
          if (dbInProgress) {
            if (typeof window !== "undefined") notifyInfo(`You have an unfinished round at ${dbInProgress.course || "a course"}. Finish it, mark it complete, or discard it before starting a new one.`);
            setStage(null); setViewing(null); setTab("dashboard");
            return;
          }
          setStage("setup"); setViewing(null);
        }}>＋ New round</button>}
      </div>

      {!(stage && typeof stage === "object" && "round" in stage) && (
        <RoundRecovery draft={draftRound} server={dbInProgress} count={inProgressCount}
          onResume={resumePersonalRound}
          onComplete={completeRecoveredRound}
          onDelete={async (r) => { if (await askConfirm({ title: "Delete this unfinished round?", message: `At ${r.course || "this course"}, including any scores saved on this device.`, confirmLabel: "Delete", danger: true })) void deleteRound(r.id); }}
          onDiscardAll={discardAllInProgress} />
      )}

      {/* Weekly profile-completion nudge — shown in-app when the profile is missing a
          photo or handicap; links to the Profile tab. Dismiss hides it for a week. */}
      {showProfNudge && tab === "dashboard" && (
        <div style={{ background: "#16302A", border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px", marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <div style={{ color: C.cream, fontSize: 13, fontWeight: 700, flex: 1 }}>✨ Finish setting up your profile</div>
            <button onClick={dismissProfNudge} style={{ background: "none", border: "none", color: C.sage, fontSize: 12, cursor: "pointer" }}>Dismiss</button>
          </div>
          <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.5, marginTop: 3 }}>
            {[!profile.avatar_url ? "a profile photo" : null, profile.handicap_index == null ? "your handicap index" : null].filter(Boolean).join(" and ")} {(!profile.avatar_url && profile.handicap_index == null) ? "are" : "is"} missing — adding {(!profile.avatar_url && profile.handicap_index == null) ? "them" : "it"} helps your group recognise you and keeps net scoring accurate.
          </div>
          <button onClick={() => { logActivity(supabase, { actor_id: user.id, actor_name: displayName, action: "profile_nudge_clicked", summary: "Tapped the profile-completion nudge" }); setMoreOpen(false); setViewing(null); setStage(null); setTab("profile"); }} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 12 }}>Complete my profile →</button>
        </div>
      )}

      {!activeGroup && (
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 18, marginTop: 18, color: C.sage }}>
          You are not in a Club yet. Create one from the Clubs tab.
        </div>
      )}

      {activeGroup?.is_support && (
        <div style={{ background: C.birdie, borderRadius: 12, padding: "12px 14px", marginTop: 14, display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, color: C.cream, fontSize: 13 }}>
            <b>Support mode</b> — you&apos;re inside <b>{activeGroup.name}</b> as a logged admin. Members can see you in the roster while you&apos;re here.
          </div>
          <button onClick={() => exitSupportGroup({ group_id: activeGroup.id, name: activeGroup.name })}
            style={{ background: C.cream, color: C.birdie, border: "none", borderRadius: 8, padding: "7px 14px", fontWeight: 800, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" }}>
            Exit
          </button>
        </div>
      )}

      {owed.cents > 0 && !inFlow && owed.clubs.map((club) => {
        const multi = groups.length > 1;
        const goToClub = () => {
          const switched = club.id !== activeGroupId;
          if (switched) {
            setActiveGroupId(club.id);
            saveAppBootCache({ groups, activeGroupId: club.id });
            void quiet(supabase.from("profiles").update({ active_group_id: club.id }).eq("id", user.id), "remembered club");
            setProfile((p: any) => (p ? { ...p, active_group_id: club.id } : p));
          }
          setMoneyInitialTab("balances"); setTab("money"); setStage(null); setViewing(null);
          if (switched) notifyInfo(`Switched to ${club.name} to view expense`);
        };
        return (
          <button key={club.id} onClick={goToClub}
            style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: C.danger, border: "1px solid #7a2e22", borderRadius: 12, padding: "11px 14px", marginTop: 14, cursor: "pointer" }}>
            <span style={{ fontSize: 18 }}>&#9888;&#65039;</span>
            <span style={{ flex: 1, color: "#ffd9d2", fontSize: 13 }}>You owe <b style={{ color: "#fff" }}>{fmtUSD(club.cents)}</b>{multi ? <> in <b style={{ color: "#fff" }}>{club.name}</b></> : " to settle up"}</span>
            <span style={{ background: C.gold, color: "#2a2410", borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap" }}>Settle up &#8594;</span>
          </button>
        );
      })}

      {(acctLs.failed || clubsLs.failed) && !stage ? <LoadNotice state={{ failed: true, at: acctLs.at || clubsLs.at || new Date(loadAppBootCache()?.at || Date.now()) }} what="your account" extra="Your clubs and handicap may have changed since."
        onRetry={async () => { await loadProfile(); await loadGroups(); }} /> : null}
      <div style={{ marginTop: 20 }}>
        {returnTab && !stage && !viewing && (tab === "players" || tab === "groups") && (
          <div style={{ display: "flex", alignItems: "center", position: "relative", padding: "2px 0 12px", marginBottom: 4, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
            <button onClick={() => { const t = returnTab; setReturnTab(null); setTab(t); }}
              style={{ display: "flex", alignItems: "center", gap: 3, background: "none", border: "none", color: C.gold, fontSize: 15, fontWeight: 700, cursor: "pointer", padding: "7px 4px" }}>
              <span style={{ fontSize: 20, lineHeight: 1, marginTop: -1 }}>‹</span>{tabTitle(returnTab)}
            </button>
            <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", color: C.cream, fontSize: 14, fontWeight: 800, pointerEvents: "none" }}>{tabTitle(tab)}</div>
          </div>
        )}
        {stage === "setup" && activeGroup ? (
          <RoundSetup index={index} saveIndex={saveIndex} activeGroupId={activeGroup.id} activeGroupName={activeGroup.name} onCancel={() => setStage(null)}
            onReady={(round) => setStage({ round })} />
        ) : stage && typeof stage === "object" && "round" in stage ? (
          <RoundEditor key={`${scoreCorrectionVisit}:${stage.round.id || stage.round.draft_session_id || "draft"}`} round={stage.round} onCancel={() => setStage(null)}
            onSaved={async () => { await loadRounds(); setStage(null); setTab("rounds"); }} />
        ) : viewing ? (
          <RoundDetail round={viewing} ghinNumber={profile?.ghin_number || null} playerName={displayName}
            priorRounds={rounds.filter((r) => r.id !== viewing.id)}
            userEmail={user?.email || null}
            onBack={() => setViewing(null)} backLabel={seasonResume ? "‹ Back to the list" : undefined}
            onEdit={() => { setSeasonResume(null); setStage({ round: viewing }); setViewing(null); }}
            onDelete={async () => { setSeasonResume(null); await deleteRound(viewing.id); setViewing(null); }}
            onRoundUpdated={(nextRound) => {
              setViewing(nextRound);
              setRounds((current) => current.map((r) => r.id === nextRound.id ? nextRound : r));
            }} />
        ) : tab === "courses" && activeGroup ? (
          <>
            {/* 212.18: your record at each course you've played, above the club's course library */}
            <YourCourses rounds={rounds} groupId={activeGroup.id} />
            <CoursesLibrary user={user} activeGroupId={activeGroup.id} />
          </>
        ) : tab === "players" || tab === "groups" ? (
          <ClubHub user={user} groups={groups} activeGroupId={activeGroupId} onGroupsChanged={loadGroups} onActiveGroupChange={chooseGroup} onGroupDeleted={onGroupDeleted} initialPane={returnTab === "admin" && tab === "groups" ? "settings" : "members"} openStoryYear={clubStoryYear && clubStoryYear.club === activeGroupId ? clubStoryYear.year : null} onStoryOpened={clearClubStoryYear} />
        ) : tab === "admin" && (profile?.is_admin || activeGroup?.role === "admin") ? (
          <AdminHome
            user={user}
            profile={profile}
            activeGroupName={activeGroup?.name}
            activeGroupRole={activeGroup?.role}
            onGoto={(t) => { setReturnTab("admin"); setTab(t as Tab); setMoreOpen(false); }}
            onOpenGame={(gid) => { setGameSeed(null); setOpenGameId(gid); setOpenGameReturnTab("admin"); setTab("games"); setMoreOpen(false); }}
            onEnterGroup={enterSupportGroup}
            onExitGroup={exitSupportGroup}
            onGroupsChanged={loadGroups}
          />
        ) : tab === "help" ? (
          <HelpPage isAdmin={!!profile?.is_admin} user={user} displayName={displayName} groupId={activeGroupId} />
        ) : tab === "notifications" ? (
          <NotificationsScreen user={user} onNavigate={navigateFromNotif} />
        ) : tab === "profile" ? (
          <ProfilePanel profile={profile} user={user} onSaved={loadProfile} badgeRefresh={badgeSync} rounds={rounds} onOpen={setViewing} onOpenGame={(gid) => { setGameSeed(null); setOpenGameId(gid); setOpenGameReturnTab("profile"); setTab("games"); setMoreOpen(false); }} />
        ) : tab === "teetimes" && activeGroup ? (
          <TeeTimes user={user} activeGroupId={activeGroup.id} activeGroupName={activeGroup.name} canManage={activeGroup.role === "admin"} initialTeeId={deepReady ? deepTeeId : null} onConsumedDeepLink={() => setDeepTeeId(null)} onSpawnGame={(s) => { setOpenGameId(null); setOpenGameReturnTab(null); setOpenCupId(null); setGameSeed(s); setTab("games"); }} onOpenCup={(cid) => { setOpenGameId(null); setOpenGameReturnTab(null); setGameSeed(null); setOpenCupId(cid); setTab("games"); }} onOpenGame={(gid) => { setGameSeed(null); setOpenGameId(gid); setOpenGameReturnTab(null); setTab("games"); }} />
        ) : tab === "money" && activeGroup ? (
          <MoneyTab user={user} activeGroup={activeGroup} onChanged={loadOwed} initialTab={moneyInitialTab} />
        ) : tab === "games" && activeGroup ? (
          <Tournaments key={scoreCorrectionVisit} session={session} activeGroupId={activeGroup.id} isAdmin={!!profile?.is_admin} isGroupAdmin={activeGroup.role === "admin"} seed={gameSeed} openGameId={openGameId} openGameVisit={openGameVisit} openCupId={openCupId} onOpenTeeTime={(id) => setDeepTeeId(id)}
            onExitOpenGame={openGameReturnTab ? () => { const back = openGameReturnTab; setOpenGameId(null); setOpenGameReturnTab(null); setTab(back); } : undefined} />
        ) : !roundsLs.at && !roundsLs.failed ? (
          <div style={{ color: C.sage, textAlign: "center", padding: 40 }}>Loading your rounds…</div>
        ) : roundsLs.failed && !roundsLs.at ? (
          <LoadNotice state={roundsLs} what="your rounds" onRetry={loadRounds} />
        ) : tab === "dashboard" ? (
          <>
          <LoadNotice state={roundsLs} what="your rounds" onRetry={loadRounds} />
          <SeasonWrappedEntry rounds={rounds} userId={user.id} name={displayName} variant="dashboard" openYear={wrappedYear} onOpened={clearWrappedYear} seenYears={(profile?.season_wrapped_seen as number[] | undefined) || []} onOpenRound={openSeasonRound} onOpenGame={openSeasonGame} />
          <Dashboard rounds={rounds} name={displayName} onOpen={setViewing} currentIndex={index} saveIndex={saveIndex}
            userEmail={user?.email || null} userId={user.id} savedCoach={profile?.dashboard_ai || null} onCoachSaved={loadProfile}
            onViewAchievements={() => { setTab("profile"); setTimeout(() => document.getElementById("achievements-wall")?.scrollIntoView({ behavior: "smooth", block: "start" }), 140); }} />
          </>
        ) : (
          <>
          <LoadNotice state={roundsLs} what="your rounds" onRetry={loadRounds} />
          <SeasonWrappedEntry rounds={rounds} userId={user.id} name={displayName} variant="rounds" onOpenRound={openSeasonRound} onOpenGame={openSeasonGame} resume={seasonResume} onResumed={clearSeasonResume} />
          <RoundsList rounds={rounds} onOpen={setViewing} />
          <TeamRoundsList items={teamRounds} onOpenGame={(gid) => { setGameSeed(null); setOpenGameId(gid); setTab("games"); }} />
          </>
        )}
      </div>
      </div>
      </PullToRefresh>
      </div>
      {/* Bottom navigation bar — a normal flex child pinned at the bottom by layout (NOT
          position:fixed, which drifts in iOS home-screen PWAs). */}
      <div style={{ position: "relative", flexShrink: 0, zIndex: 61 }}>
      <nav data-diag="nav" style={{
        flexShrink: 0, zIndex: 50,
        background: C.green, borderTop: `1px solid ${C.borderGreen}`,
        display: "flex", justifyContent: "space-around", alignItems: "stretch",
        // The safe-area inset alone keeps the label clear of the home indicator; the button
        // below already pads its own bottom, so adding a further 8px here just deepened the
        // dead band under the labels. See the note on the button padding.
        // NOT env(safe-area-inset-bottom). The shell is sized to the VISIBLE viewport
        // (--app-h), which on a notched iPhone already ends above the home indicator:
        // shell bottom 894, glass bottom 956, indicator inside that strip. Reserving the
        // inset here as well counted it twice and floated the nav above the bottom of the
        // app — the gap reported after 177.79. In a browser tab the inset resolves to 0,
        // so nothing changes there. 4px, not 8: the button already contributes its own
        // bottom padding, and ci/check_shell_geometry.py allows 8px total of padding we
        // chose below the labels before the bar reads as bottom-heavy.
        paddingBottom: 4,
      }}>
        {(() => {
          const primary: { key: Tab; label: string; icon: string }[] = [
            { key: "dashboard", label: "Home", icon: "⌂" },
            { key: "rounds", label: "Rounds", icon: "⛳" },
            { key: "games", label: "Games", icon: "🏆" },
            { key: "courses", label: "Courses", icon: "🗺" },
          ];
          const item = (active: boolean, icon: string, label: string, onClick: () => void) => (
            <button onClick={onClick} style={{
              flex: 1, background: "none", border: "none", cursor: "pointer",
              // 4px 10px (an allowed padding — see DISPLAY_RULES Part 5) rather than 10px 4px 8px:
              // measured on device the nav was 97px — 63px of content
              // plus the 34px home-indicator inset — against Apple's own 83pt tab bar
              // (49pt + 34pt). The surplus all sat below the label, since that is the last
              // ink in the button. Now 43px of content, inside the platform standard, and still
              // well above the 24px tap-target floor. Horizontal padding is irrelevant here:
              // the button is flex:1, so it fills a fifth of the bar whatever it is set to.
              // gap 4, not 3: the button padding must stay "4px 10px" to remain on the
              // documented scale (DISPLAY_RULES Part 5), which left the tap target at 43px —
              // 1px under Apple's 44pt minimum. The gap is not scale-governed, so the pixel
              // comes from there. Nav content 48px against Apple's own 49pt tab bar.
              padding: "4px 10px", display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              color: active ? C.gold : C.sage,
            }}>
              <span style={{ fontSize: 19, lineHeight: 1 }}>{icon}</span>
              <span style={{ fontSize: 11, fontWeight: 700 }}>{label}</span>
            </button>
          );
          return (
            <>
              {primary.map((p) =>
                <React.Fragment key={p.key}>
                  {item(tab === p.key && !inFlow, p.icon, p.label, () => { setTab(p.key); setReturnTab(null); setStage(null); setViewing(null); setMoreOpen(false); setSeasonResume(null); })}
                </React.Fragment>
              )}
              {item(moreOpen || (["players","groups","admin","help","profile","money","teetimes","notifications"].includes(tab) && !inFlow), "⋯", "More", () => setMoreOpen((v) => !v))}
            </>
          );
        })()}
      </nav>

      {/* "More" menu — anchored flush above the nav; nav stays visible below it */}
      {moreOpen && (
          <div style={{
            position: "absolute", left: 0, right: 0, bottom: "100%",
            background: C.greenLight, borderTopLeftRadius: 18, borderTopRightRadius: 18,
            padding: "6px 12px 12px", boxShadow: "0 -8px 30px rgba(0,0,0,.4)",
            // Space above the nav: the shell height, less the top inset, less the nav
            // itself (97px on a notched iPhone: 53px of content + 8px + the 34px home
            // indicator inset), less a 16px gap so the menu never touches the status bar.
            // The old value subtracted a flat 96px, which was 1px short of the nav — masked
            // until 177.79 made the shell 62px shorter and removed the spare room.
            maxHeight: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 79px)",
            overflowY: "auto",
          }}>
            <div style={{ display: "flex", alignItems: "center", padding: "2px 2px 8px" }}>
              <span style={{ flex: 1, color: C.gold, fontSize: 11, letterSpacing: 3, fontWeight: 700 }}>MORE</span>
              <button onClick={() => setMoreOpen(false)} aria-label="Close menu" style={{ background: "none", border: "none", color: C.sage, fontSize: 22, lineHeight: 1, cursor: "pointer", padding: "0 4px" }}>×</button>
            </div>
            {(() => {
              const more: { key: Tab; label: string; show: boolean }[] = [
                { key: "money", label: "Money", show: !!activeGroup },
                { key: "teetimes", label: "Tee Times", show: !!activeGroup },   // 212.177 (owner): every club
                { key: "groups", label: "Clubs", show: showGroupsTab },
                { key: "admin", label: "Admin ★", show: !!profile?.is_admin || activeGroup?.role === "admin" },
                { key: "help", label: "Help", show: true },
                { key: "profile", label: "Profile", show: true },
                { key: "notifications", label: "Notifications", show: true },
              ];
              return more.filter((m) => m.show).map((m) => (
                <button key={m.key} onClick={() => { setTab(m.key); setReturnTab(null); setStage(null); setViewing(null); setMoreOpen(false); setSeasonResume(null); }}
                  style={{
                    display: "block", width: "100%", textAlign: "left",
                    background: tab === m.key && !inFlow ? C.green : "none", border: "none", cursor: "pointer",
                    padding: "14px 16px", borderRadius: 10, marginBottom: 4,
                    color: tab === m.key && !inFlow ? C.gold : C.cream, fontSize: 16, fontWeight: 700,
                  }}>{m.label}</button>
              ));
            })()}
          </div>
      )}
      </div>
      {moreOpen && <div onClick={() => setMoreOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />}
    </div>
  );
}

// One-time gate: a new user must enter their name before using the app, so
// group-mates see a real name instead of an email-derived placeholder.
function NameGate({ user, onSaved }: { user: any; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (name.trim().length < 2) { setErr("Please enter your name."); return; }
    setSaving(true); setErr(null);
    // 212.76 audit 4: the new name reaches every game row too (set_my_display_name, 0232), as an avatar change does
    const { error } = await supabase.rpc("set_my_display_name", { p_name: titleCaseName(name.trim()) });
    setSaving(false);
    if (error) { setErr("Couldn't save your name. Please try again."); return; }
    onSaved();
  };
  return (
    <div style={{ maxWidth: 440, margin: "70px auto", padding: 24, textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "center" }}><Wordmark width={240} /></div>
      <div style={{ background: C.greenLight, borderRadius: 14, padding: 26, marginTop: 26, textAlign: "left" }}>
        <Eyebrow style={{ marginTop: 0 }}>WELCOME</Eyebrow>
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, marginTop: 8 }}>
          What's your name?
        </div>
        <div style={{ color: C.sage, fontSize: 13, marginTop: 8, lineHeight: 1.5 }}>
          This is how you'll appear to others in your group — on leaderboards, matches, and rosters.
        </div>
        <input autoFocus style={{ ...inputStyle, marginTop: 16, fontSize: 16 }} placeholder="e.g. Amit Sharma"
          value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
        {err && <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 8 }}>{err}</div>}
        <button style={{ ...btn(true), width: "100%", marginTop: 16, padding: "13px", opacity: saving ? 0.62 : 1 }} disabled={saving} onClick={save}>
          {saving ? "Saving…" : "Continue"}
        </button>
      </div>
    </div>
  );
}
