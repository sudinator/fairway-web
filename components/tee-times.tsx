"use client";
import { failureMessage } from "@/lib/errors";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { hit, must, mustAll, quiet, readOr } from "@/lib/db-read";
import { notifyError } from "@/components/toast";
import { readCupTeeTimeQuestion } from "@/lib/cup-tee-time";
import { inOrder, spotsOf, teeField, waitingInMatches, waitingSentence } from "@/lib/tee-field";
import { TeeTimeGroups } from "@/components/game/group-times";
import { askConfirm } from "@/components/confirm";
import { fetchAll, fetchAllIn, rpcAll } from "@/lib/fetch-all";
import { shortNamer } from "@/lib/short-names";

import React, { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase";
import { C, effectiveGroupId } from "@/lib/golf";
import { courseChoices, loadCoursesForGroup } from "@/lib/courses";
import { DEFAULT_KINDS, defaultKind, kindOf as kindOfClub, kindsFor, type TeeKind } from "@/lib/tee-kinds";
import type { GameSeed } from "@/lib/game-types";
import { checkPlan, halfFilled, planToLineup, type PairingsPlan } from "@/lib/cup-pairings";
import { byTeeOff, timesLabel } from "@/lib/tee-clock";
import { Avatar, btn, inputStyle, Eyebrow, FieldLabel, BottomSheet } from "@/components/ui";
import { loadFormDraft, saveFormDraft, clearFormDraft, draftAgeLabel } from "@/lib/form-draft";

const supabase = createClient();

type TeeTime = {
  id: string; group_id: string; created_by: string | null; seq: number | null;
  title: string | null; kind: string | null; course: string | null; play_date: string;
  tee_off_times: string[] | null; signup_opens_at: string | null; signup_deadline: string | null;
  max_spots: number | null; notes: string | null; status: string; captain_user_id: string | null; game_id: string | null;
  competition_id?: string | null;   // 212.177: a tee time for a Ryder Cup — its roster alone sees it
  invite_only?: boolean;            // 212.179: only the invited (tee_time_invites) see it
};
/** 212.177: the Cups a tee time can be for, and the sessions tee times feed */
type CupLite = { id: string; name: string; status: string; created_by?: string | null };
type CupSessionLite = { id: string; competition_id: string; name: string; session_order: number; tee_time_id: string | null; game_id?: string | null };
type Rsvp = { id: string; tee_time_id: string; user_id: string; choice: "in" | "out" | "maybe"; guest_names: string[]; signup_order: number | null };
type Member = { id: string; display_name: string; avatar_url: string | null; handicap_index: number | null };

// 212.179: types are the club's own (lib/tee-kinds; groups.tee_kinds). The screen sets `clubKinds` once the club is
// loaded (same pattern as the short-name set); labels are looked up, so a renamed type renames everywhere.
let clubKinds: TeeKind[] = DEFAULT_KINDS;
const kindOf = (k: string | null) => kindOfClub(clubKinds, k);
// 212.178 (owner: "the colors are not always visible"): the choice accents are LIGHT so they read on the green cards
// they sit on (the old dark green / amber / red were 1.4–4:1 on C.green). ≥ 5:1 on every green in the app.
// `c` goes on green; `onLight` on the sage "Your response" strip (≥ 4.6:1 there).
const CHOICE: Record<string, { c: string; onLight: string; label: string; icon: string }> = {
  in: { c: "#7EE0A3", onLight: "#145C2C", label: "In", icon: "✓" },
  maybe: { c: "#FFC866", onLight: "#7A4A08", label: "Maybe", icon: "?" },
  out: { c: "#FFA98A", onLight: "#8F2A20", label: "Out", icon: "✕" },
};
/** 212.224: the answer given — its own colour, dark text (#0E241B on all three is 8:1 or better) */
const chosenStyle = (c: string): React.CSSProperties => ({ background: CHOICE[c].c, border: `1.5px solid ${CHOICE[c].c}`, color: "#0E241B" });

const fmtFull = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
const dow = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
const dayN = (d: string) => new Date(d + "T12:00:00").getDate();
const monN = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short" }).toUpperCase();
const shortCourse = (c: string | null) => (c ? (c.split(/\s[\u2013-]\s/).pop() || c).trim() : "");
const shortDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
const teeName = (t: { title: string | null; kind: string | null; course: string | null; play_date: string }) =>
  (t.title && t.title.trim()) || [kindOf(t.kind).label, shortCourse(t.course), shortDate(t.play_date)].filter(Boolean).join(" \u00b7 ");

// Section-label spacing for Tee Times (gold eyebrows were flush against the cards).

function DateBadge({ d }: { d: string }) {
  return (
    <div style={{ width: 46, textAlign: "center", background: C.sage, borderRadius: 10, padding: "6px 0", flex: "none" }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: C.green, letterSpacing: 0.5 }}>{dow(d)}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: C.ink, lineHeight: 1 }}>{dayN(d)}</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.green }}>{monN(d)}</div>
    </div>
  );
}

export function TeeTimes({ user, activeGroupId, activeGroupName, canManage, initialTeeId, onConsumedDeepLink, onSpawnGame, onOpenGame, onOpenCup }: {
  user: { id: string };
  activeGroupId: string;
  activeGroupName: string;
  canManage: boolean;
  initialTeeId?: string | null;
  onConsumedDeepLink?: () => void;
  onSpawnGame?: (seed: GameSeed) => void;
  /** 212.180: a tee time that feeds a Cup session hands off to that Cup, where the pairings and the session's game live */
  onOpenCup?: (competitionId: string) => void;
  onOpenGame?: (gameId: string) => void;
}) {
  const [tees, setTees] = useState<TeeTime[]>([]);
  const [cupSessions, setCupSessions] = useState<CupSessionLite[]>([]);   // 212.177
  const [cupNames, setCupNames] = useState<Record<string, string>>({});
  const [cupOwners, setCupOwners] = useState<Record<string, string | null>>({});   // 212.180: who may set up a Cup session's game
  const [cupRosters, setCupRosters] = useState<Record<string, Set<string>>>({});
  const [kinds, setKinds] = useState<TeeKind[]>(DEFAULT_KINDS);                         // 212.179: the club's tee time types
  const [invites, setInvites] = useState<Record<string, string[]>>({});                 // 212.179: invite-only tee times → invited user ids   // 212.178: who is on each Cup's roster — a trip tee time's field is the roster, not the club
  /** "Trip Cup · session 2" / "Trip Cup — not in a session yet" / null for a club tee time with no session */
  const cupTag = (t: TeeTime): string | null => {
    const sess = cupSessions.find((x) => x.tee_time_id === t.id);
    if (sess) return `${cupNames[sess.competition_id] || "Ryder Cup"} · session ${sess.session_order}`;
    if (t.competition_id) return `${cupNames[t.competition_id] || "Ryder Cup"} — roster only, not in a session yet`;
    return null;
  };
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => { setTeeNameSet(members); }, [members]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"upcoming" | "past" | "cancelled">("upcoming");
  const [screen, setScreen] = useState<"list" | "detail" | "create">("list");
  const [selId, setSelId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"info" | "signups" | "activity">("info");
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [captainPickerOpen, setCaptainPickerOpen] = useState(false);
  const [inviteMoreOpen, setInviteMoreOpen] = useState(false);          // 212.179
  const [inviteMorePicked, setInviteMorePicked] = useState<Set<string>>(new Set());
  const [dutiesOpen, setDutiesOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [activity, setActivity] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [remindCopied, setRemindCopied] = useState(false);
  const [signupCopied, setSignupCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [endedGameIds, setEndedGameIds] = useState<Set<string>>(new Set());
  const [endedGames, setEndedGames] = useState<Record<string, { name: string; game_type: string }>>({});   // 212.187: the complete game's name, for the banner
  const [dlDone, setDlDone] = useState(false);
  const [actionErr, setActionErr] = useState<string | null>(null);

  // 212.207 (owner, Dec 29): everything is read before anything on screen changes. Each read used to turn a failure into an empty list:
  // "Nothing here yet", everybody "not responded" — and an organizer's In tapped then saved the member without their guests.
  const ls = useLoad();
  const runLoad = ls.run;
  const load = useCallback(async () => {
    setLoading(true);
    await runLoad(activeGroupId, async () => {
      // 210.4: paged — a club's tee times and RSVPs grow every week.
      const list = await fetchAll<any>((f, t) => supabase.from("tee_times").select("*").eq("group_id", activeGroupId).order("play_date", { ascending: false }).order("id").range(f, t)) as TeeTime[];
      const ids = list.map((t) => t.id), gameIds = Array.from(new Set(list.map((t) => t.game_id).filter(Boolean))) as string[], invIds = list.filter((t) => t.invite_only).map((t) => t.id);
      const inIds = <T,>(table: string, col: string, of: string[]): Promise<T[]> => (of.length ? fetchAllIn<T>(supabase, table, col, of) : Promise.resolve([]));
      const [games, rs, sessions, invited, club, cs, roster, act] = await Promise.all([
        inIds<any>("games", "id", gameIds), inIds<Rsvp>("tee_time_rsvps", "tee_time_id", ids),
        inIds<CupSessionLite>("competition_sessions", "tee_time_id", ids),   // 212.177: the Cup a tee time is for, and the session it feeds
        inIds<{ tee_time_id: string; user_id: string }>("tee_time_invites", "tee_time_id", invIds),   // 212.179: who is invited to the invite-only ones
        must(supabase.from("groups").select("tee_kinds").eq("id", activeGroupId).maybeSingle()),
        must(supabase.from("competitions").select("id, name, status, created_by").eq("group_id", activeGroupId)),   // bounded: one club's Cups
        must(rpcAll<any>(supabase, "group_roster", { p_group: activeGroupId }, "id")),
        // this doesn't decide who is playing: without it the history waits, and sign-ups still work
        readOr(supabase.from("group_activity").select("*").eq("group_id", activeGroupId).like("action", "tt%").order("created_at", { ascending: false }).limit(300), "Couldn't load the sign-up history", null),
      ]);
      const cups = (cs || []) as CupLite[], cupIds = cups.map((c) => c.id);
      const cp = cupIds.length ? await must(supabase.from("competition_players").select("competition_id, user_id").in("competition_id", cupIds)) : [];   // bounded: a club's Cup rosters
      const rosters: Record<string, Set<string>> = {};
      for (const r of (cp || []) as { competition_id: string; user_id: string }[]) (rosters[r.competition_id] ||= new Set()).add(r.user_id);
      const inv: Record<string, string[]> = {};
      for (const r of invited) (inv[r.tee_time_id] ||= []).push(r.user_id);
      return () => {
        const ended = games.filter((g: any) => g.status === "ended");   // a tee time linked to a FINISHED game is done regardless of its date
        clubKinds = kindsFor((club as { tee_kinds?: unknown } | null)?.tee_kinds); setKinds(clubKinds);
        setTees(list); setRsvps(rs); setCupSessions(sessions); setInvites(inv);
        setEndedGameIds(new Set(ended.map((g: any) => g.id)));
        setEndedGames(Object.fromEntries(ended.map((g: any) => [g.id, { name: String(g.name || ""), game_type: String(g.game_type || "") }])));
        setCupNames(Object.fromEntries(cups.map((c) => [c.id, c.name]))); setCupOwners(Object.fromEntries(cups.map((c) => [c.id, c.created_by ?? null]))); setCupRosters(rosters);
        setMembers(((roster || []) as any[]).map((m) => ({ id: m.id, display_name: m.display_name, avatar_url: m.avatar_url, handicap_index: m.handicap_index })));
        if (act) setActivity(act as any[]);
      };
    });
    setLoading(false);
  }, [activeGroupId, runLoad]);
  // another club's list never stands in for this one's
  useEffect(() => { setTees([]); setRsvps([]); setMembers([]); setInvites({}); setCupSessions([]); }, [activeGroupId]);
  /** While the last read failed, nothing that depends on who has answered may be changed (mockup 12). */
  const locked = (): boolean => { if (!ls.failed) return false; notifyError("The sign-ups couldn't be refreshed. Tap Try again first."); return true; };
  useEffect(() => { load(); }, [load]);

  // Real-time: reflect other people's changes (new tee times, RSVPs, waitlist, cancellations, reordering)
  // without waiting for a manual pull-to-refresh. RLS scopes which change events we receive, so the
  // unfiltered rsvps listener only fires for tee times in groups we belong to.
  useEffect(() => {
    if (!activeGroupId) return;
    const ch = supabase
      .channel(`teetimes-${activeGroupId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tee_times", filter: `group_id=eq.${activeGroupId}` }, () => { load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "tee_time_rsvps" }, () => { load(); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [activeGroupId, load]);

  const memberOf = (id: string) => members.find((m) => m.id === id);
  // 212.178 (owner: "it should limit the field for the applicable sign ups"): a Cup's tee time counts only its roster as
  // the field — "not responded", the reminder count and the captain picker — never the whole club.
  const fieldFor = (tt: TeeTime): Member[] => {
    const base = tt.competition_id && cupRosters[tt.competition_id] ? members.filter((m) => cupRosters[tt.competition_id!].has(m.id)) : members;
    if (!tt.invite_only) return base;
    const inv = new Set([...(invites[tt.id] || []), ...(tt.created_by ? [tt.created_by] : [])]);   // 212.179: the invited (and the poster)
    return base.filter((m) => inv.has(m.id));
  };
  // 212.179: "✉ Invite only · 8 invited" on an invite-only tee time
  const inviteTag = (t: TeeTime): string | null => t.invite_only ? `✉ Invite only · ${(invites[t.id] || []).length} invited` : null;
  const rsvpsFor = (ttId: string) => rsvps.filter((r) => r.tee_time_id === ttId);
  const myRsvp = (ttId: string) => rsvpsFor(ttId).find((r) => r.user_id === user.id);
  const inList = (ttId: string) => inOrder(rsvpsFor(ttId));   // 212.206: lib/tee-field, the one rule
  const spotsUsed = (ttId: string) => inList(ttId).reduce((s, r) => s + spotsOf(r), 0);

  const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const isPast = (t: TeeTime) => new Date(t.play_date + "T12:00:00") < midnight();
  // A finalized linked game supersedes the date: the tee time is done even if the play date is future.
  const gameEnded = (t: TeeTime) => !!(t.game_id && endedGameIds.has(t.game_id));
  const isDone = (t: TeeTime) => isPast(t) || gameEnded(t);
  const upcoming = tees.filter((t) => t.status !== "cancelled" && !isDone(t)).sort(byTeeOff);   // lib/tee-clock: date, then first tee-off time
  const past = tees.filter((t) => t.status !== "cancelled" && isDone(t)).sort((a, b) => byTeeOff(b, a));
  const cancelled = tees.filter((t) => t.status === "cancelled").sort((a, b) => byTeeOff(b, a));
  // a Cup's or an invite-only tee time asks only who it is for, not every admin who can see it
  const asksMe = (t: TeeTime) => fieldFor(t).some((m) => m.id === user.id);
  const pending = upcoming.filter((t) => !myRsvp(t.id) && asksMe(t));
  const [changing, setChanging] = useState<string | null>(null), [guestsFor, setGuestsFor] = useState<string | null>(null), answering = React.useRef(false);
  /** In, Out or Maybe from the list. In again keeps the guests; anything else gives their spots up, so it asks. */
  const answerHere = async (t: TeeTime, choice: "in" | "out" | "maybe") => {
    if (answering.current || locked()) return; answering.current = true;
    try {
      const mine = myRsvp(t.id), guests = mine?.choice === "in" ? mine.guest_names || [] : [];
      if (mine?.choice === choice) { setChanging(null); return; }
      if (guests.length && choice !== "in" && !(await askConfirm({ title: choice === "out" ? "You’re out?" : "Change to maybe?", message: `${guests.join(" and ")} ${guests.length > 1 ? "come" : "comes"} off too, and the spots go to whoever is next.`, confirmLabel: choice === "out" ? "I’m out" : "Maybe" }))) return;
      if (await submitRsvp(t, choice, guests)) setChanging(null);
    } finally { answering.current = false; }
  };
  const shown = filter === "upcoming" ? upcoming : filter === "past" ? past : cancelled;
  const sel = tees.find((t) => t.id === selId) || null;

  // Append-only audit trail to group_activity (immutable, member-visible) so a
  // disputed "but I signed up" has a timestamped record. tt-prefixed actions are
  // filtered out of the Money log so they don't bleed into it.
  // 212.179: invite more / open to the club (the poster or an admin; the RPCs check)
  const inviteMore = async (tt: TeeTime, ids: string[]) => {
    if (locked()) return;
    if (!ids.length) { setInviteMoreOpen(false); return; }
    setBusy(true); setActionErr(null);
    const { data, error } = await supabase.rpc("invite_tee_time_members", { p_tee: tt.id, p_ids: ids });
    setBusy(false);
    if (error) { setActionErr(error.message); return; }
    await logTee("tt_invited", `invited ${data ?? ids.length} more to tee time #${tt.seq ?? "?"}`, { tee_time_id: tt.id, seq: tt.seq, count: data ?? ids.length });
    setInviteMoreOpen(false); setInviteMorePicked(new Set()); await load();
  };
  const openToClub = async (tt: TeeTime) => {
    if (locked()) return;
    if (!(await askConfirm("Open this tee time to the whole club? Everyone in the club will see it and get the notice; the responses so far stay."))) return;
    setBusy(true); setActionErr(null);
    const { error } = await supabase.rpc("open_tee_time_to_club", { p_tee: tt.id });
    setBusy(false);
    if (error) { setActionErr(error.message); return; }
    await logTee("tt_opened", `opened tee time #${tt.seq ?? "?"} to the whole club`, { tee_time_id: tt.id, seq: tt.seq });
    await load();
  };

  async function logTee(action: string, summary: string, meta: Record<string, any>) {
    await quiet(supabase.from("group_activity").insert({ group_id: activeGroupId, actor_user_id: user.id, action, summary, meta }), "tee time log");
  }

  async function submitRsvp(tt: TeeTime, choice: "in" | "out" | "maybe", guestNames: string[]): Promise<boolean> {
    if (locked()) return false;
    setBusy(true); setActionErr(null);
    const { error } = await supabase.rpc("upsert_tee_time_rsvp", {
      p_tee_time: tt.id, p_user: user.id, p_choice: choice, p_guest_names: choice === "in" ? guestNames : [],
    });
    if (error) { setBusy(false); if (typeof window !== "undefined") notifyError("Couldn't save your RSVP — please try again."); return false; }
    const gtxt = choice === "in" && guestNames.length ? ` (+${guestNames.length} guest${guestNames.length > 1 ? "s" : ""})` : "";
    await logTee("tt_rsvp", `responded ${CHOICE[choice].label}${gtxt} for tee time #${tt.seq ?? "?"}`, { tee_time_id: tt.id, seq: tt.seq, choice, guests: choice === "in" ? guestNames.length : 0 });
    setBusy(false); setRsvpOpen(false); await load(); return true;
  }
  async function orgSetRsvp(tt: TeeTime, memberId: string, choice: "in" | "out" | "maybe") {
    if (locked()) return;
    setBusy(true); setActionErr(null);
    const existing = rsvpsFor(tt.id).find((r) => r.user_id === memberId);
    // Server assigns a collision-safe signup order for first-time RSVPs; edits retain the original order.
    const { error } = await supabase.rpc("upsert_tee_time_rsvp", {
      p_tee_time: tt.id, p_user: memberId, p_choice: choice, p_guest_names: choice === "in" ? (existing?.guest_names || []) : [],
    });
    if (error) { setBusy(false); setActionErr((error as { code?: string }).code === "55000" ? error.message : "Couldn't update that RSVP — please try again."); return; }
    await logTee("tt_rsvp_org", `marked ${shortName(memberOf(memberId)?.display_name || "a member")} ${CHOICE[choice].label} for tee time #${tt.seq ?? "?"}`, { tee_time_id: tt.id, seq: tt.seq, choice, target_user_id: memberId });
    setBusy(false); await load();
  }
  async function cancelTeeTime(tt: TeeTime) {
    if (locked()) return;
    // 212.211: one tap cancelled it and told everyone, with no way back
    if (!(await askConfirm({ title: `Cancel tee time #${tt.seq ?? "?"}?`, message: "The players are told. This can’t be undone.", confirmLabel: "Cancel tee time", cancelLabel: "Keep it", danger: true }))) return;
    setBusy(true); setActionErr(null);
    const { error } = await hit(supabase.from("tee_times").update({ status: "cancelled" }, { count: "exact" }).eq("id", tt.id));
    if (error) { setBusy(false); setActionErr("Couldn't cancel this tee time — please try again."); return; }
    await logTee("tt_cancelled", `cancelled tee time #${tt.seq ?? "?"} (${teeName(tt)})`, { tee_time_id: tt.id, seq: tt.seq });
    setBusy(false); setScreen("list"); await load();
  }
  async function setCaptain(tt: TeeTime, memberId: string | null) {
    if (locked()) return;
    setBusy(true); setActionErr(null);
    const { error } = await supabase.rpc("set_tee_time_captain", { p_tee_time_id: tt.id, p_new_captain: memberId });
    if (error) { setBusy(false); setActionErr(error.message?.includes("In for this round") ? "That player needs to RSVP \u201cIn\u201d before they can be captain." : error.message?.includes("Not authorized") ? "Only an admin, the tee-time creator, or the current captain can set the captain." : "Couldn't update the captain — please try again."); return; }
    await logTee("tt_captain", memberId ? `assigned ${shortName(memberOf(memberId)?.display_name || "a member")} as captain for tee time #${tt.seq ?? "?"}` : `cleared the captain for tee time #${tt.seq ?? "?"}`, { tee_time_id: tt.id, seq: tt.seq, target_user_id: memberId });
    setBusy(false); setCaptainPickerOpen(false); await load();
  }
  async function promote(tt: TeeTime, memberId: string) {
    if (locked()) return;
    const list = inList(tt.id);
    const minOrder = Math.min(...list.map((r) => r.signup_order || 0));
    setBusy(true); setActionErr(null);
    const { error } = await hit(supabase.from("tee_time_rsvps").update({ signup_order: minOrder - 1 }, { count: "exact" }).eq("tee_time_id", tt.id).eq("user_id", memberId));
    if (error) { setBusy(false); setActionErr("Couldn't move that member up — please try again."); return; }
    await logTee("tt_promote", `moved ${shortName(memberOf(memberId)?.display_name || "a member")} up from the waitlist for tee time #${tt.seq ?? "?"}`, { tee_time_id: tt.id, seq: tt.seq, target_user_id: memberId });
    setBusy(false); await load();
  }
  const deadlinePassed = (t: TeeTime) => !!t.signup_deadline && new Date(t.signup_deadline) < new Date();
  // Organizer removes a single guest from a member's IN row, freeing exactly one
  // spot. The field/waitlist split recomputes by signup order on reload, so the
  // next waitlisted member moves into the field automatically.
  async function dropGuest(tt: TeeTime, memberId: string, guestIdx: number) {
    if (locked()) return;
    const r = rsvpsFor(tt.id).find((x) => x.user_id === memberId);
    if (!r || !r.guest_names || guestIdx < 0 || guestIdx >= r.guest_names.length) return;
    const gname = r.guest_names[guestIdx] || "Guest";
    const hostName = memberOf(memberId)?.display_name || "a member";
    if (typeof window !== "undefined" && !(await askConfirm(`Remove guest "${gname}" from ${hostName}'s signup? This frees a spot for the waitlist.`))) return;
    const next = r.guest_names.filter((_, i) => i !== guestIdx);
    setBusy(true); setActionErr(null);
    const { error } = await hit(supabase.from("tee_time_rsvps").update({ guest_names: next }, { count: "exact" }).eq("tee_time_id", tt.id).eq("user_id", memberId));
    if (error) { setBusy(false); setActionErr("Couldn't remove that guest — please try again."); return; }
    await logTee("tt_guest_removed", `removed ${shortName(hostName)}'s guest "${gname}" from tee time #${tt.seq ?? "?"}`, { tee_time_id: tt.id, seq: tt.seq, target_user_id: memberId, guest_name: gname });
    if (memberId !== user.id) {
      await quiet(supabase.rpc("create_notification", { p_recipient: memberId, p_message: `An organizer removed your guest "${gname}" from tee time #${tt.seq ?? "?"} (${teeName(tt)}) to free a spot.`, p_group_id: activeGroupId }), "telling the member");
    }
    setBusy(false); await load();
  }
  const copyExport = async (tt: TeeTime) => { if (locked()) return; try { await navigator.clipboard.writeText(teeExport(tt, inList(tt.id), memberOf, activeGroupName)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ } };
  const copyReminder = async (tt: TeeTime) => {
    if (locked()) return;
    const respondedIds = new Set(rsvpsFor(tt.id).map((r) => r.user_id));
    const notResponded = fieldFor(tt).filter((m) => !respondedIds.has(m.id)).length;
    try { await navigator.clipboard.writeText(teeReminderExport(tt, inList(tt.id), notResponded, activeGroupName)); setRemindCopied(true); setTimeout(() => setRemindCopied(false), 2000); } catch { /* clipboard unavailable */ }
  };
  // Admin only: mint a multi-use group invite code and build a link that lets a BRAND-NEW
  // player join the group and land straight on this tee time to RSVP. Members who tap it
  // are simply taken to the tee time (redeem is a no-op for an existing member).
  const copySignupLink = async (tt: TeeTime) => {
    setBusy(true);
    try {
      const { data: code, error } = await supabase.rpc("create_group_invite_multi", {
        invite_group: activeGroupId, invite_role: "member", hours: 336, uses: null,
      });
      if (error || !code) { setBusy(false); notifyError(failureMessage("Couldn't make the invite link", error)); return; }
      const origin = (typeof window !== "undefined" && window.location?.origin) ? window.location.origin : "https://birdienumnum.vercel.app";
      const link = `${origin}/join/${code}?tt=${tt.id}`;
      await navigator.clipboard.writeText(teeSignupExport(tt, link, activeGroupName));
      setSignupCopied(true); setTimeout(() => setSignupCopied(false), 2000);
    } catch (e) { notifyError(failureMessage("Couldn't copy the invite", e as Error)); }
    setBusy(false);
  };

  const open = (id: string) => { setSelId(id); setDetailTab("info"); setScreen("detail"); };
  const openEdit = (id: string) => { setEditId(id); setScreen("create"); };

  // Deep link (from a WhatsApp reminder, e.g. birdienumnum.vercel.app/?tt=<id>):
  // once tee times have loaded, jump straight to that tee time and open its RSVP
  // window (unless it's cancelled or already in the past). Fires only once.
  useEffect(() => {
    if (loading || !ls.at || ls.failed || dlDone || !initialTeeId) return;   // 212.207: a failed load keeps the link waiting for Try again
    const t = tees.find((x) => x.id === initialTeeId);
    if (t) {
      setSelId(t.id); setDetailTab("info"); setScreen("detail");
      if (t.status !== "cancelled" && !isDone(t)) setRsvpOpen(true);
    }
    setDlDone(true);
    onConsumedDeepLink?.();
  }, [loading, ls.at, ls.failed, dlDone, initialTeeId, tees]);

  // ---------------- CREATE ----------------
  if (screen === "create") return <CreateForm user={user} groupId={activeGroupId} members={members} kinds={kinds} invited={editId ? invites[editId] || [] : []} lockedToCup={!!editId && cupSessions.some((x) => x.tee_time_id === editId)} editing={editId ? tees.find((t) => t.id === editId) || null : null} existingSeqs={tees.map((t) => t.seq).filter((n): n is number => n != null)} onCancel={() => { setEditId(null); setScreen("list"); }} onCreated={async () => { setEditId(null); setScreen("list"); await load(); }} />;

  // ---------------- DETAIL ----------------
  if (screen === "detail" && sel) {
    const k = kindOf(sel.kind);
    const mine = myRsvp(sel.id);
    const ins = inList(sel.id);
    const maybes = rsvpsFor(sel.id).filter((r) => r.choice === "maybe");
    const outs = rsvpsFor(sel.id).filter((r) => r.choice === "out");
    const used = spotsUsed(sel.id);
    const spotsLeft = sel.max_spots != null ? sel.max_spots - used : null;
    const responded = new Set(rsvpsFor(sel.id).map((r) => r.user_id));
    const notResponded = fieldFor(sel).filter((m) => !responded.has(m.id));
    // waitlist: cumulative In spots beyond max, with each waitlisted member's
    // position (#1, #2, …) by signup order so we can show "Waitlist #N".
    const { playing: fieldIns, waiting, place: waitPos } = teeField(ins, sel.max_spots);   // 212.206: lib/tee-field
    const waitSet = new Set(waiting.map((r) => r.user_id));
    const canOrganizeTee = canManage || sel.created_by === user.id; // admin OR the tee-time creator
    const isCaptain = sel.captain_user_id === user.id;
    // 212.187 (owner, Dec 27: "now that the game is marked complete, the tee time should mark this game as such and not allow
    // responses to be editable"): a complete game closes the sign-ups for EVERYONE, organizer included (the server refuses too)
    const frozen = gameEnded(sel) || (isDone(sel) && !canOrganizeTee);
    const hasGameBtn = sel.status !== "cancelled" && (!!sel.game_id || (ins.length > 0 && (canOrganizeTee || isCaptain)));
    // 212.180 (owner: "the tee time sets the players for the round, and a game created from that round carries the players
    // and responses forward to build a game for the Ryder Cup session, with the teams recognized"): the sign-ups are the
    // field, the Cup's roster gives the teams, the captains' pairings (if set) the groups, the session its format and name.
    const spawnCupGame = async () => {
    if (locked()) return;
      const session = cupSessions.find((x) => x.tee_time_id === sel.id);
      if (!session) return;
      setBusy(true); setActionErr(null);
      try {
        const [comp, full, rosterRows, planRow] = await mustAll([   // 212.207: a plan that failed to load made the game without the captains' matchups
          supabase.from("competitions").select("id, name, team_a_name, team_b_name, schedule_status").eq("id", session.competition_id).maybeSingle(),
          supabase.from("competition_sessions").select("*").eq("id", session.id).maybeSingle(),
          supabase.from("competition_players").select("user_id, team_key, display_name").eq("competition_id", session.competition_id),   // bounded: one Cup's roster
          supabase.from("competition_session_pairings").select("matches, play_along, a_confirmed_at, b_confirmed_at").eq("session_id", session.id).maybeSingle(),
        ]);
        if (!comp || !full) { setActionErr("This Ryder Cup session no longer exists."); return; }
        if (full.game_id) { onOpenGame?.(full.game_id); return; }   // already set up — open it
        const rr = (rosterRows || []) as { user_id: string; team_key: "A" | "B"; display_name: string | null }[];
        const teamOf: Record<string, "A" | "B"> = Object.fromEntries(rr.map((p) => [p.user_id, p.team_key]));
        const nameOf: Record<string, string> = Object.fromEntries(rr.map((p) => [p.user_id, p.display_name || memberOf(p.user_id)?.display_name || "a player"]));
        const inIds = fieldIns.map((r) => r.user_id).filter((id) => teamOf[id]);
        const inA = inIds.filter((id) => teamOf[id] === "A"), inB = inIds.filter((id) => teamOf[id] === "B");
        const plan: PairingsPlan | null = planRow ? { matches: Array.isArray(planRow.matches) ? planRow.matches : [], play_along: Array.isArray(planRow.play_along) ? planRow.play_along : [], a_confirmed_at: planRow.a_confirmed_at ?? null, b_confirmed_at: planRow.b_confirmed_at ?? null } : null;
        const lineup = plan && plan.matches.some((m) => m.a.length && m.b.length) ? planToLineup(plan, full.format, inA, inB) : null;
        const members = inIds;   // 212.186: whoever the plan leaves out of the matches plays along — in the game, on their own card
        const wl = waitingInMatches(plan?.matches, waitSet);   // 212.206: never made with somebody who has no spot
        if (wl.length) { setActionErr(`${waitingSentence(wl, (id) => nameOf[id], full.format === "trifecta" ? "group" : "match")} Pick someone else in the Ryder Cup, or make room here.`); return; }
        const half = halfFilled(plan);   // 212.200
        if (half.length) { setActionErr(`The Cup's matchup ${half.join(" and ")} has only one side. Finish it or remove it in the Ryder Cup.`); return; }
        if (lineup && plan) {
          // same gate as the Cup's own button: an unfinished plan — say what, and ask
          const check = checkPlan(plan, full.format, inA, inB, nameOf, full.scramble_team_size);
          if (!check.ok) {
            const msg = [`The pairings aren't finished: ${check.problems.join(" ")}`, lineup.exclude.length ? `Playing along, in no match: ${lineup.exclude.map((id) => nameOf[id]).join(", ")}.` : "", "Set up the game with the pairings as they are?"].filter(Boolean).join("\n\n");
            setBusy(false);
            if (!(await askConfirm(msg))) return;
            setBusy(true);
          }
        }
        const participantTeams: Record<string, "A" | "B"> = { ...teamOf };   // every roster member has a team, so anyone added later scores on the right side
        onSpawnGame?.({
          teeTimeId: sel.id, lineup: lineup ?? undefined,
          playDate: full.play_date || sel.play_date, course: sel.course, memberIds: members, rosterIds: rr.map((p) => p.user_id), outIds: outs.map((r) => r.user_id), guests: [],
          name: `${comp.name} · ${full.name}`, gameType: full.format,
          teamNames: { A: comp.team_a_name, B: comp.team_b_name }, participantTeams,
          competitionSession: { sessionId: full.id, competitionId: comp.id, name: full.name, sessionOrder: full.session_order, format: full.format,
            scrambleTeamSize: full.format === "scramble" || full.format === "lowdown" ? (full.scramble_team_size ?? 2) : undefined, lowdownCount: full.format === "lowdown" ? (full.lowdown_count ?? 1) : undefined,
            playDate: full.play_date, pointsPerMatch: Number(full.points_per_match), plannedMatchCount: Number(full.planned_match_count || 0) },
        });
      } catch (e) { setActionErr(failureMessage("Couldn't create the game", e as Error)); } finally { setBusy(false); }
    };
    const spawnGame = () => { if (locked()) return; onSpawnGame?.({ teeTimeId: sel.id, course: sel.course, playDate: sel.play_date, memberIds: fieldIns.map((r) => r.user_id), outIds: outs.map((r) => r.user_id), guests: fieldIns.flatMap((r) => (r.guest_names || []).map((name) => ({ name, sponsorUserId: r.user_id }))) }); };

    const memberRow = (r: Rsvp, showOrg: boolean, wait?: boolean) => {
      const m = memberOf(r.user_id);
      const name = m?.display_name || "Member";
      return (
        <div key={r.user_id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${C.borderCard}` }}>
          <Avatar src={m?.avatar_url || undefined} name={name} size={34} />
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* 212.179 (owner: "my name in black … hard to read on a green background"): cream and sage on the green card */}
            <div style={{ fontSize: 14, fontWeight: 700, color: C.cream }}>{name}{r.user_id === user.id ? " (you)" : ""}</div>
            <div style={{ fontSize: 11, color: C.sage }}>
              {m?.handicap_index != null ? `Idx ${m.handicap_index}` : "no idx"}
              {r.guest_names?.length && !canOrganizeTee ? ` · +${r.guest_names.length} guest: ${r.guest_names.join(", ")}` : ""}
            </div>
            {canOrganizeTee && r.guest_names?.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 4 }}>
                {r.guest_names.map((gn, gi) => (
                  <span key={gi} style={{ display: "inline-flex", alignItems: "center", gap: 5, background: C.greenLight, border: `1px solid ${C.borderCard}`, borderRadius: 999, padding: "2px 6px 2px 9px", fontSize: 11, color: C.cream }}>
                    {gn || "Guest"}
                    <button onClick={() => dropGuest(sel, r.user_id, gi)} disabled={busy || frozen} aria-label={`Remove guest ${gn || ""}`} title="Remove guest (frees a spot)" style={{ minHeight: 24, background: "none", border: "none", color: C.overRedDark, cursor: "pointer", fontSize: 12, padding: 0, lineHeight: 1 }}>✕</button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          {wait ? <span style={{ fontSize: 11, fontWeight: 800, background: C.greenLight, color: C.gold, borderRadius: 14, padding: "9px 9px" }}>Waitlist{waitPos.get(r.user_id) ? ` #${waitPos.get(r.user_id)}` : ""}</span> : null}
          {wait && canOrganizeTee && !frozen ? <button onClick={() => promote(sel, r.user_id)} disabled={busy} style={{ ...btn(false), fontSize: 11, padding: "5px 9px" }}>Move up</button> : null}
          {showOrg && canOrganizeTee && !frozen ? (
            <button onClick={() => orgSetRsvp(sel, r.user_id, r.choice === "in" ? "out" : "in")} disabled={busy}
              style={{ ...btn(false), fontSize: 11, padding: "5px 9px" }}>{r.choice === "in" ? "Mark out" : "Mark in"}</button>
          ) : null}
        </div>
      );
    };

    return (
      <div>
        <div style={{ background: `linear-gradient(160deg,#0b2f24,${C.greenLight})`, padding: 16, borderRadius: 14, color: C.cream }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <button onClick={() => setScreen("list")} style={{ ...btn(false), fontSize: 12, padding: "6px 10px" }}>‹ Back</button>
            {canOrganizeTee && <button onClick={() => openEdit(sel.id)} style={{ ...btn(false), fontSize: 12, padding: "6px 10px" }}>Edit</button>}
          </div>
          <div style={{ fontSize: 11, fontWeight: 800, color: C.gold, letterSpacing: 0.4, marginTop: 10 }}>TEE TIME #{sel.seq ?? "—"}</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 3 }}>{teeName(sel)}</div>
          {cupTag(sel) && <div data-tee-cup-tag style={{ fontSize: 12, color: C.gold, fontWeight: 800, marginTop: 4 }}>🏆 {cupTag(sel)}{sel.competition_id ? " · roster only" : ""}</div>}
          {inviteTag(sel) && <div data-tee-invite-tag style={{ fontSize: 12, color: C.gold, fontWeight: 800, marginTop: 4 }}>{inviteTag(sel)}</div>}
          <div style={{ fontSize: 13, opacity: 0.78, marginTop: 3 }}>
            {fmtFull(sel.play_date)}{sel.tee_off_times?.length ? ` · ${sel.tee_off_times.join("/")}` : ""}{sel.course ? ` · ${sel.course}` : ""}
          </div>
          {sel.status === "cancelled" ? <div style={{ marginTop: 8, display: "inline-block", background: "rgba(184,58,46,0.3)", borderRadius: 6, padding: "2px 8px", fontSize: 11, fontWeight: 800 }}>CANCELLED</div> : null}
        </div>

        <LoadNotice state={ls} what="tee times" extra="You can’t change sign-ups until it reloads." onRetry={load} />
        {actionErr && (
          <div onClick={() => setActionErr(null)} style={{ background: "rgba(184,58,46,0.18)", border: `1px solid ${C.birdie}`, color: "#ffd9cf", borderRadius: 10, padding: "10px 12px", margin: "10px 0", fontSize: 12.5, cursor: "pointer" }}>
            {actionErr} <span style={{ opacity: 0.7 }}>(tap to dismiss)</span>
          </div>
        )}

        {sel.status !== "cancelled" && (
          <div style={{ background: C.sage, borderRadius: 12, margin: "10px 0", padding: "11px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 13, color: C.ink }}>
              {frozen ? (gameEnded(sel) ? "The game is complete, so the sign-ups are closed" : "This tee time has passed") : mine ? <>Your response: <b style={{ color: CHOICE[mine.choice].onLight }}>{CHOICE[mine.choice].label}</b>{mine.choice === "in" && sel.max_spots != null ? (waitSet.has(user.id) ? <span style={{ color: C.gold, fontWeight: 700 }}> — Waitlist #{waitPos.get(user.id)}</span> : <span style={{ color: CHOICE.in.onLight, fontWeight: 700 }}> — In the field</span>) : null}</> : "You haven't responded"}
            </div>
            {!frozen && <button onClick={() => setRsvpOpen(true)} style={{ ...btn(true), fontSize: 12, padding: "7px 12px" }}>{mine ? "Change" : "RSVP"}</button>}
          </div>
        )}

        <div style={{ display: "flex", background: C.greenMid, borderRadius: 10, overflow: "hidden", margin: "10px 0" }}>
          {(["info", "signups", "activity"] as const).map((t) => (
            <button key={t} onClick={() => setDetailTab(t)} style={{ flex: 1, background: "none", border: "none", cursor: "pointer", padding: "11px 0", fontSize: 12, fontWeight: 700, color: detailTab === t ? C.cream : C.sage, borderBottom: detailTab === t ? `2px solid ${C.gold}` : "2px solid transparent" }}>{t === "info" ? "Info" : t === "signups" ? "Signups" : "Activity"}</button>
          ))}
        </div>

        {detailTab === "info" ? (
          <>
          <div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>
            {[["Tee time", "#" + (sel.seq ?? "—")], ["Date", fmtFull(sel.play_date)], ["Tee-off", sel.tee_off_times?.length ? sel.tee_off_times.join("/") : "—"], ["Course", sel.course || "—"], ["Type", kindOf(sel.kind).label], ["Spots", sel.max_spots != null ? `${used} / ${sel.max_spots}` : `${used}`], ["Notes", sel.notes || "—"]].map(([l, v], i, arr) => (
              <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "11px 14px", borderBottom: i < arr.length - 1 ? `1px solid ${C.line}` : "none" }}>
                <div style={{ fontSize: 12, color: C.sage }}>{l}</div>
                <div style={{ fontSize: 13, fontWeight: 500, color: C.cream, textAlign: "right", maxWidth: "62%" }}>{v}</div>
              </div>
            ))}
          </div>
          {sel.game_id ? <TeeTimeGroups gameId={sel.game_id} times={sel.tee_off_times} /> : null}
          <div style={{ background: C.greenLight, borderRadius: 14, padding: "11px 14px", marginTop: 10, display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, color: C.sage }}>Captain</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: C.cream }}>{sel.captain_user_id ? (memberOf(sel.captain_user_id)?.display_name || "Assigned") : "Not assigned"}</div>
            </div>
            {(canOrganizeTee || isCaptain) && !isDone(sel) && sel.status !== "cancelled" && <button onClick={() => setCaptainPickerOpen(true)} style={{ ...btn(false), fontSize: 11, padding: "5px 9px" }}>{sel.captain_user_id ? "Change" : "Assign"}</button>}
            <button onClick={() => setDutiesOpen(true)} style={{ ...btn(false), fontSize: 11, padding: "5px 9px" }}>Duties</button>
          </div>
          {sel.status !== "cancelled" && gameEnded(sel) && sel.game_id ? (
            <div data-tee-game-complete style={{ background: C.green, borderRadius: 12, padding: "12px 14px", marginTop: 10 }}>
              <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>GAME COMPLETE</div>
              <div style={{ color: C.cream, fontSize: 14, fontWeight: 800, marginTop: 4 }}>{endedGames[sel.game_id]?.name || "The game"}</div>
              <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>Sign-ups, guests and the waitlist are closed. The result is on the game.</div>
              {onOpenGame ? <button onClick={() => onOpenGame(sel.game_id!)} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Open the game ›</button> : null}
            </div>
          ) : null}
          {sel.status !== "cancelled" && !isDone(sel) && (
            sel.game_id ? (
              (canOrganizeTee || isCaptain) ? <button onClick={() => onOpenGame?.(sel.game_id!)} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Open linked game ›</button> : null
            ) : sel.competition_id && !cupSessions.some((x) => x.tee_time_id === sel.id) ? (
              // 212.183 (owner, Dec 27: a Cup tee time with no session yet fell through to the club's Create game and asked for
              // teams): a Cup tee time never makes a club game — it needs a session in the Cup first
              <div data-tee-cup-no-session style={{ background: C.green, borderRadius: 12, padding: "12px 14px", marginTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.cream }}>This tee time is for {cupNames[sel.competition_id] || "the Cup"} but isn't a session yet</div>
                <div style={{ fontSize: 12, color: C.sage, marginTop: 3, lineHeight: 1.45 }}>In the Cup, add a session and pick this tee time under FROM A TEE TIME. Then the game is made from the session: teams from the roster, the captains' matchups, the session's format.</div>
                <button onClick={() => onOpenCup?.(sel.competition_id!)} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Open the Cup ›</button>
              </div>
            ) : cupSessions.some((x) => x.tee_time_id === sel.id) ? (
              // 212.180 (owner: "it doesn't honor the team selection … then asks me to pick teams"): a Cup round's game is
              // made in the Cup — teams from the roster, the captains' pairings, the session's format — never here.
              <div data-tee-cup-handoff style={{ background: C.green, borderRadius: 12, padding: "12px 14px", marginTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.cream }}>This round is a Ryder Cup session</div>
                <div style={{ fontSize: 12, color: C.sage, marginTop: 3, lineHeight: 1.45 }}>The sign-ups here are the field ({fieldIns.length} playing{waiting.length ? `, ${waiting.length} on the waitlist` : ""}). Teams come from the Cup's roster, the captains' matchups (set in the Cup) become the groups, and the game scores as the session's format.</div>
                {(() => { const cs = cupSessions.find((x) => x.tee_time_id === sel.id); const mayLink = canManage || (!!sel.competition_id && cupOwners[sel.competition_id] === user.id);   // the session link needs the Cup's organizer or a club admin (0142)
                  return cs?.game_id ? <button onClick={() => onOpenGame?.(cs.game_id!)} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Open the session's game ›</button>
                    : mayLink && fieldIns.length >= 2 ? <button data-create-cup-game onClick={() => void spawnCupGame()} disabled={busy} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Create the Cup session's game from this tee time</button>
                    : !mayLink ? <div style={{ fontSize: 11, color: C.sage, marginTop: 6 }}>The Cup's organizer or a club admin sets up the session's game.</div> : null; })()}
                {sel.competition_id && <button onClick={() => onOpenCup?.(sel.competition_id!)} style={{ ...btn(false), width: "100%", marginTop: 8, fontSize: 13 }}>Open the Cup · {cupTag(sel)} › (pairings)</button>}
              </div>
            ) : ins.length === 0 ? (
              (canOrganizeTee || isCaptain) ? <div style={{ background: "#14352b", borderRadius: 12, padding: "11px 14px", marginTop: 10, fontSize: 12.5, color: C.sage, lineHeight: 1.45 }}>Once players sign up, the captain can create the game from here.</div> : null
            ) : !sel.captain_user_id ? (
              <div style={{ background: "#14352b", borderRadius: 12, padding: "12px 14px", marginTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.cream }}>Assign a captain to create the game</div>
                <div style={{ fontSize: 12, color: C.sage, marginTop: 3, lineHeight: 1.45 }}>The captain sets up and runs the game for this round. {canOrganizeTee ? "Pick anyone who's In — you can choose yourself." : "An organizer will assign one soon."}</div>
                {canOrganizeTee ? <button onClick={() => setCaptainPickerOpen(true)} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Assign captain</button> : null}
                {canOrganizeTee && !ins.some((r) => r.user_id === user.id) ? <div style={{ fontSize: 11, color: C.sage, opacity: 0.75, marginTop: 6 }}>To captain it yourself, RSVP “In” first.</div> : null}
              </div>
            ) : isCaptain ? (
              <div style={{ marginTop: 10 }}>
                <div style={{ background: "#14352b", borderRadius: 12, padding: "11px 14px", fontSize: 12.5, color: C.sage, lineHeight: 1.45 }}>You're the captain — set up the game when you're ready.</div>
                <button onClick={spawnGame} style={{ ...btn(true), width: "100%", marginTop: 8, fontSize: 13 }}>Create game from this tee time</button>
              </div>
            ) : (
              <div style={{ background: "#14352b", borderRadius: 12, padding: "11px 14px", marginTop: 10, fontSize: 12.5, color: C.sage, lineHeight: 1.45 }}>
                <span><b style={{ color: C.cream }}>{memberOf(sel.captain_user_id)?.display_name || "The captain"}</b> is the captain and will set up the game.</span>
                {canManage ? <button onClick={spawnGame} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13 }}>Create game from this tee time (admin)</button> : null}
              </div>
            )
          )}
          <button onClick={() => copyExport(sel)} style={{ ...btn(!hasGameBtn), width: "100%", marginTop: hasGameBtn ? 8 : 10, fontSize: 13 }}>{copied ? "Copied ✓" : "Copy for WhatsApp"}</button>
          {canOrganizeTee && sel.status !== "cancelled" && !isDone(sel) && (
            <button onClick={() => copyReminder(sel)} style={{ ...btn(false), width: "100%", marginTop: 8, fontSize: 13 }}>{remindCopied ? "Reminder copied ✓" : "Copy reminder for WhatsApp"}</button>
          )}
          {canOrganizeTee && sel.status !== "cancelled" && !isDone(sel) && !sel.invite_only && (
            <button onClick={() => copySignupLink(sel)} disabled={busy} style={{ ...btn(false), width: "100%", marginTop: 8, fontSize: 13, opacity: busy ? 0.62 : 1 }}>{signupCopied ? "Sign-up link copied ✓" : "Copy sign-up link (new players)"}</button>
          )}
          </>
        ) : detailTab === "signups" ? (
          <div>
            <div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden", display: "flex", marginBottom: 10 }}>
              {[["In", teeField(ins, sel.max_spots).spots, CHOICE.in.c], ["Maybe", maybes.length, CHOICE.maybe.c], ["Out", outs.length, CHOICE.out.c], ["Left", spotsLeft == null ? "—" : Math.max(0, spotsLeft), C.cream]].map(([l, n, col], i) => (
                <div key={l as string} style={{ flex: 1, textAlign: "center", padding: "12px 0", borderRight: i < 3 ? `1px solid ${C.line}` : "none" }}>
                  <div style={{ fontSize: 22, fontWeight: 800, fontFamily: "Georgia, serif", color: col as string }}>{n as any}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: C.sage, textTransform: "uppercase" }}>{l}</div>
                </div>
              ))}
            </div>
            {ins.length > 0 && <><Eyebrow>{/* 212.216: it read "3 OF 2 SPOTS" and "-1 left" with somebody on the waitlist */`IN — ${teeField(ins, sel.max_spots).spots}${sel.max_spots != null ? ` OF ${sel.max_spots} SPOTS` : ""}${waiting.length ? ` · ${waiting.reduce((n, r) => n + 1 + (r.guest_names?.length || 0), 0)} ON THE WAITLIST` : ""}`}</Eyebrow><div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>{ins.map((r) => memberRow(r, true, waitSet.has(r.user_id)))}</div></>}
            {maybes.length > 0 && <><Eyebrow>{`MAYBE (${maybes.length})`}</Eyebrow><div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>{maybes.map((r) => memberRow(r, true))}</div></>}
            {outs.length > 0 && <><Eyebrow>{`OUT (${outs.length})`}</Eyebrow><div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>{outs.map((r) => memberRow(r, true))}</div></>}
            {sel.invite_only && (() => {
              // 212.179: the invited, with each response; the poster/admin can invite more or open it to the club
              const inv = (invites[sel.id] || []).map((id) => memberOf(id)).filter((m): m is Member => !!m).sort((a, b) => a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" }));
              const choiceOf = (id: string) => rsvpsFor(sel.id).find((r) => r.user_id === id)?.choice;
              const notInvited = members.filter((m) => m.id !== user.id && m.id !== sel.created_by && !(invites[sel.id] || []).includes(m.id) && (!sel.competition_id || !cupRosters[sel.competition_id] || cupRosters[sel.competition_id].has(m.id)));
              return (
                <>
                  <Eyebrow>{`INVITED (${inv.length})`}</Eyebrow>
                  <div data-tee-invited style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>
                    {inv.map((m, i) => { const c = choiceOf(m.id); return (
                      <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", minHeight: 44, borderBottom: i < inv.length - 1 ? `1px solid ${C.line}` : "none" }}>
                        <Avatar src={m.avatar_url || undefined} name={m.display_name} size={28} />
                        <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: C.cream }}>{m.display_name}</div>
                        <span style={{ fontSize: 12, fontWeight: 800, color: c ? CHOICE[c].c : C.sage }}>{c ? CHOICE[c].label : "no reply"}</span>
                      </div>); })}
                    {inv.length === 0 && <div style={{ padding: "12px 14px", fontSize: 13, color: C.sage }}>Nobody invited yet.</div>}
                  </div>
                  {canOrganizeTee && !isDone(sel) && sel.status !== "cancelled" && (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                      <button data-invite-more disabled={busy} onClick={() => { setInviteMorePicked(new Set()); setInviteMoreOpen(true); }} style={{ ...btn(true), fontSize: 13, minHeight: 44 }}>＋ Invite more…</button>
                      <button data-open-to-club disabled={busy} onClick={() => void openToClub(sel)} style={{ ...btn(false), fontSize: 13, minHeight: 44 }}>Open to the whole club</button>
                    </div>
                  )}
                  {inviteMoreOpen && (
                    <div data-invite-more-panel style={{ marginTop: 10, background: C.green, border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px" }}>
                      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>＋ INVITE MORE</div>
                      <div style={{ color: C.sage, fontSize: 12, margin: "4px 0 6px" }}>Not yet invited · {notInvited.length}. They get the notice now; everyone already invited keeps their response.</div>
                      <MemberPicker members={notInvited} picked={inviteMorePicked} onToggle={(id) => setInviteMorePicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; })} onAll={() => setInviteMorePicked(new Set(notInvited.map((m) => m.id)))} onNone={() => setInviteMorePicked(new Set())} />
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button data-invite-send disabled={busy || inviteMorePicked.size === 0} onClick={() => void inviteMore(sel, Array.from(inviteMorePicked))} style={{ ...btn(true), flex: 1, fontSize: 13, minHeight: 44, opacity: inviteMorePicked.size ? 1 : .5 }}>Invite {inviteMorePicked.size || ""} · notice goes to them now</button>
                        <button disabled={busy} onClick={() => setInviteMoreOpen(false)} style={{ ...btn(false), fontSize: 13, minHeight: 44 }}>Cancel</button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
            {canOrganizeTee && notResponded.length > 0 && (
              <><Eyebrow>{`NOT RESPONDED (${notResponded.length})`}</Eyebrow>
                <div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>
                  {notResponded.map((m) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${C.borderCard}` }}>
                      <Avatar src={m.avatar_url || undefined} name={m.display_name} size={34} />
                      <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: C.cream }}>{m.display_name}</div>
                      <button onClick={() => orgSetRsvp(sel, m.id, "in")} disabled={busy || frozen} style={{ ...btn(true), fontSize: 11, padding: "5px 9px" }}>In</button>
                      <button onClick={() => orgSetRsvp(sel, m.id, "out")} disabled={busy || frozen} style={{ ...btn(false), fontSize: 11, padding: "5px 9px" }}>Out</button>
                    </div>
                  ))}
                </div></>
            )}
          </div>
        ) : (
          <div>
            {(() => {
              const rows = activity.filter((a) => a?.meta?.tee_time_id === sel.id);
              if (rows.length === 0) return <div style={{ background: C.greenLight, borderRadius: 14, padding: 24, textAlign: "center", color: C.sage, fontSize: 13 }}>No activity yet.</div>;
              return (
                <div style={{ background: C.greenLight, borderRadius: 14, overflow: "hidden" }}>
                  {rows.map((a) => {
                    const who = shortName(memberOf(a.actor_user_id)?.display_name || "Someone");
                    const when = new Date(a.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
                    return (
                      <div key={a.id} style={{ padding: "10px 14px", borderBottom: `1px solid ${C.borderCard}` }}>
                        <div style={{ fontSize: 13, color: C.cream }}><b>{who}</b> {a.summary}</div>
                        <div style={{ fontSize: 11, color: C.sage, marginTop: 2 }}>{when}</div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}

        {canOrganizeTee && sel.status !== "cancelled" && (
          <button onClick={() => cancelTeeTime(sel)} disabled={busy} style={{ ...btn(false), width: "100%", marginTop: 14, fontSize: 13, color: C.overRedDark, borderColor: C.birdie }}>Cancel this tee time</button>
        )}

        {rsvpOpen && <RsvpSheet tt={sel} cup={!!cupTag(sel)} mine={mine} spotsLeft={spotsLeft} warn={deadlinePassed(sel) && !canManage} busy={busy} onClose={() => setRsvpOpen(false)} onSubmit={(choice, guests) => submitRsvp(sel, choice, guests)} />}
        {captainPickerOpen && <CaptainPicker candidates={fieldIns.map((r) => members.find((m) => m.id === r.user_id)).filter(Boolean) as Member[]} current={sel.captain_user_id} busy={busy} onClose={() => setCaptainPickerOpen(false)} onPick={(id) => setCaptain(sel, id)} />}
        {dutiesOpen && <DutiesModal onClose={() => setDutiesOpen(false)} />}
      </div>
    );
  }

  // ---------------- LIST ----------------
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.cream }}>Tee Times</div>
          <div style={{ fontSize: 11, color: C.sage, textTransform: "uppercase", letterSpacing: 1 }}>{activeGroupName}</div>
        </div>
        <button onClick={() => setScreen("create")} style={{ ...btn(true), fontSize: 13, padding: "9px 14px" }}>+ New</button>
      </div>

      <div style={{ display: "flex", gap: 6, margin: "6px 0 4px" }}>
        {(["upcoming", "past", "cancelled"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} style={{ flex: 1, textAlign: "center", fontSize: 12, fontWeight: 700, padding: "8px 0", borderRadius: 8, border: "none", cursor: "pointer", color: filter === f ? "#1c1706" : C.sage, background: filter === f ? C.gold : C.greenMid }}>{f[0].toUpperCase() + f.slice(1)}</button>
        ))}
      </div>

      {(() => { const t = guestsFor ? tees.find((x) => x.id === guestsFor) : null; if (!t) return null; const f = teeField(inList(t.id), t.max_spots);
        return <RsvpSheet key={t.id} tt={t} cup={!!cupTag(t)} mine={myRsvp(t.id)} spotsLeft={t.max_spots != null ? t.max_spots - f.spots : null} warn={deadlinePassed(t) && !canManage} busy={busy} onClose={() => setGuestsFor(null)} onSubmit={async (choice, names) => { if (await submitRsvp(t, choice, names)) setGuestsFor(null); }} />; })()}
      <LoadNotice state={ls} what="tee times" extra="You can’t change sign-ups until it reloads." onRetry={load} />
      {!ls.at ? (ls.failed ? null : <div style={{ color: C.sage, textAlign: "center", padding: 40 }}>Loading tee times…</div>) : (
        <>
          <Eyebrow>{filter === "upcoming" ? `UPCOMING${pending.length ? ` · ${pending.length} ${pending.length === 1 ? "NEEDS" : "NEED"} YOUR ANSWER` : ""}` : filter === "past" ? "PAST" : "CANCELLED"}</Eyebrow>
          {shown.length === 0 ? (
            <div style={{ background: C.greenLight, borderRadius: 14, padding: 24, textAlign: "center", color: C.sage, fontSize: 13 }}>Nothing here yet.</div>
          ) : (() => {
            // 212.222 (owner, Jan 1): the times and the course large, and In / Out answered right here. Tapping the card opens the tee time, as before.
            const row = (t: TeeTime) => {
              const mine = myRsvp(t.id), field = teeField(inList(t.id), t.max_spots), cup = !!cupTag(t), custom = (t.title || "").trim();
              const mayAnswer = filter === "upcoming" && asksMe(t), asking = mayAnswer && (!mine || changing === t.id), wait = field.place.get(user.id);
              const full = t.max_spots != null && field.spots >= t.max_spots, joins = (full || field.waiting.length > 0) && !(mine?.choice === "in" && !wait);
              const count = t.max_spots != null ? `${field.spots} of ${t.max_spots} in${field.waiting.length ? ` · ${field.waiting.length} on the waitlist` : full ? " · full" : ""}` : `${field.spots} in`;
              const say = mine?.choice === "in" ? (wait ? `Waitlist, number ${wait}` : `You’re in${mine.guest_names?.length ? `, with ${mine.guest_names.join(" and ")}` : ""}`) : mine?.choice === "maybe" ? "You said maybe" : "You’re out";
              const tap = (e: React.MouseEvent, run: () => void) => { e.stopPropagation(); run(); };
              const link: React.CSSProperties = { background: "none", border: "none", color: C.gold, fontSize: 13, fontWeight: 700, minHeight: 44, padding: "0 6px", cursor: "pointer" };
              return (
                <div key={t.id} data-tee-card={t.id} onClick={() => open(t.id)} style={{ background: C.greenLight, borderRadius: 14, padding: "12px 14px", marginBottom: 10, cursor: "pointer", border: `1.5px solid ${mayAnswer && !mine ? C.gold : C.greenLight}` }}>
                  <div style={{ display: "flex", gap: 12 }}>
                    <DateBadge d={t.play_date} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div data-tee-times style={{ fontSize: 18, fontWeight: 800, color: C.cream, lineHeight: 1.25, textDecoration: t.status === "cancelled" ? "line-through" : "none" }}>{timesLabel(t.tee_off_times) || "Time not set"}</div>
                      <div data-tee-course style={{ fontSize: 15, fontWeight: 700, color: C.cream, lineHeight: 1.3, marginTop: 1 }}>{t.course || "Course not set"}</div>
                      {custom ? <div style={{ fontSize: 13, color: C.cream, marginTop: 2 }}>{custom}</div> : null}
                      {cupTag(t) && <div data-tee-cup-tag style={{ fontSize: 12, color: C.gold, fontWeight: 800, marginTop: 3 }}>🏆 {cupTag(t)}</div>}
                      {inviteTag(t) && <div data-tee-invite-tag style={{ fontSize: 12, color: C.gold, fontWeight: 800, marginTop: 3 }}>{inviteTag(t)}</div>}
                      <div style={{ fontSize: 12, color: C.sage, marginTop: 3, lineHeight: 1.4 }}>{kindOf(t.kind).label} · Tee time #{t.seq ?? "—"} · {count}</div>
                      {asking && deadlinePassed(t) && !canManage ? <div style={{ fontSize: 12, color: CHOICE.maybe.c, marginTop: 3, lineHeight: 1.4 }}>The signup deadline has passed. You can still answer, but a spot isn’t guaranteed.</div> : null}
                    </div>
                    {mayAnswer ? null : mine ? <span style={{ fontSize: 11, fontWeight: 800, color: CHOICE[mine.choice].c }}>{CHOICE[mine.choice].label.toUpperCase()}</span> : <span style={{ color: C.sage, fontSize: 18 }}>›</span>}
                  </div>
                  {asking ? (
                    // 212.224 (owner, Jan 1; mockup A): an outline is a choice, colour is the one chosen (DISPLAY_RULES, pick controls). A gold In read as already answered
                    <div data-tee-answer style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      {([["in", joins ? "Join waitlist" : "In"], ["out", "Out"], ["maybe", "Maybe"]] as const).map(([c, label]) => (
                        <button key={c} type="button" data-answer={c} aria-pressed={mine?.choice === c} disabled={busy} onClick={(e) => tap(e, () => void answerHere(t, c))}
                          style={{ ...btn(false), flex: 1, minHeight: 44, fontSize: 14, padding: "6px 8px", ...(mine?.choice === c ? chosenStyle(c) : { background: "transparent", border: `1.5px solid ${C.cream}`, color: C.cream }) }}>{mine?.choice === c ? `${CHOICE[c].icon} ${c === "in" && wait ? "On waitlist" : CHOICE[c].label}` : label}</button>
                      ))}
                    </div>
                  ) : mayAnswer && mine ? (
                    <div data-tee-answered style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, borderTop: `1px solid ${C.borderCard}`, paddingTop: 2 }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 800, color: CHOICE[wait ? "maybe" : mine.choice].c }}>{say}</span>
                      {mine.choice === "in" && !cup ? <button type="button" style={link} onClick={(e) => tap(e, () => setGuestsFor(t.id))}>{mine.guest_names?.length ? "Guests" : "+ Guest"}</button> : null}
                      <button type="button" style={link} onClick={(e) => tap(e, () => setChanging(t.id))}>Change</button>
                    </div>
                  ) : null}
                </div>
              );
            };
            // 212.178, 212.222 (owner): a Cup's tee times stay together, as they are for its own players; a Cup with one is in the list by date like any other
            const cupIds = Array.from(new Set(shown.map((t) => t.competition_id).filter((x): x is string => !!x))).filter((id) => shown.filter((t) => t.competition_id === id).length > 1);
            const groups: { key: string; title: string | null; items: TeeTime[] }[] = [
              ...cupIds.map((id) => ({ key: id, title: `🏆 ${(cupNames[id] || "Ryder Cup").toUpperCase()}`, items: shown.filter((t) => t.competition_id === id) })),
              { key: "club", title: cupIds.length ? (activeGroupName || "CLUB").toUpperCase() : null, items: shown.filter((t) => !t.competition_id || !cupIds.includes(t.competition_id)) },
            ].filter((g) => g.items.length);
            return (
              <div>
                {groups.map((g, gi) => (
                  <div key={g.key} data-tee-group={g.key}>
                    {g.title && <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, color: C.gold, marginBottom: 8, marginTop: gi ? 16 : 0 }}>{g.title} · {g.items.length}</div>}
                    {g.items.map(row)}
                  </div>
                ))}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}

// ---------------- RSVP SHEET ----------------
function RsvpSheet({ tt, cup = false, mine, spotsLeft, warn, busy, onClose, onSubmit }: {
  tt: TeeTime; /** 212.217: a Ryder Cup tee time takes no guests */ cup?: boolean; mine: Rsvp | undefined; spotsLeft: number | null; warn?: boolean; busy: boolean;
  onClose: () => void; onSubmit: (choice: "in" | "out" | "maybe", guests: string[]) => void;
}) {
  const [choice, setChoice] = useState<"in" | "out" | "maybe" | null>(mine?.choice ?? null);   // 212.224 (owner): nothing is picked until he picks it
  const [gCount, setGCount] = useState<number>(mine?.guest_names?.length || 0);
  const [gNames, setGNames] = useState<string[]>(mine?.guest_names || []);
  const setName = (i: number, v: string) => setGNames((p) => { const n = [...p]; n[i] = v; return n; });

  return (
    <BottomSheet onClose={onClose} maxWidth={520} panelStyle={{ background: C.green }} bodyStyle={{ padding: "8px 0 0" }}>
        <div style={{ padding: "0 16px 8px" }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: C.gold, letterSpacing: 0.4 }}>TEE TIME #{tt.seq ?? "—"} · {dow(tt.play_date)} {monN(tt.play_date)} {dayN(tt.play_date)}</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: C.cream, marginTop: 2 }}>Your response</div>
          {spotsLeft != null && <div style={{ fontSize: 12, fontWeight: 700, color: spotsLeft <= 0 ? "#ff9d7a" : C.sage, marginTop: 3 }}>{spotsLeft > 0 ? `${spotsLeft} of ${tt.max_spots} spots left` : "This tee time's full — sign up and you'll join the waitlist, moving into the field automatically if a spot opens. Your RSVP still counts; no further action needed."}</div>}
        </div>
        {warn && <div style={{ margin: "4px 16px 8px", background: "#5a3a10", color: "#f6d98a", borderRadius: 10, padding: "9px 12px", fontSize: 12, lineHeight: 1.4 }}>Signup deadline has passed — you can still respond, but a spot isn't guaranteed.</div>}
        {(["in", "maybe", "out"] as const).map((c) => (
          <div key={c} data-rsvp-choice={c} role="button" aria-pressed={choice === c} onClick={() => setChoice(c)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", cursor: "pointer", background: choice === c ? CHOICE[c].c + "1A" : "none", borderBottom: `1px solid ${C.borderGreen}` }}>
            <div style={{ width: 40, height: 40, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 800, flex: "none", background: CHOICE[c].c + "2E", color: CHOICE[c].c }}>{CHOICE[c].icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, color: C.cream }}>{CHOICE[c].label}</div>
              <div style={{ fontSize: 12, color: C.sage }}>{c === "in" ? "I'm playing" : c === "maybe" ? "Not sure yet" : "Can't make it"}</div>
            </div>
            {choice === c ? <span style={{ color: CHOICE[c].c, fontSize: 18, fontWeight: 800 }}>●</span> : null}
          </div>
        ))}
        {choice === "in" && cup && <div data-rsvp-cup style={{ padding: "13px 16px", fontSize: 12, color: C.sage, lineHeight: 1.4 }}>Ryder Cup tee time: players only.{mine?.guest_names?.length ? ` ${mine.guest_names.join(" and ")} will come off when you confirm.` : ""}</div>}
        {choice === "in" && !cup && (
          <div style={{ padding: "12px 16px 0" }}>
            <FieldLabel style={{ marginBottom: 8 }}>Guests</FieldLabel>
            <div style={{ display: "flex", gap: 8 }}>
              {[0, 1, 2].map((n) => (
                <div key={n} onClick={() => setGCount(n)} style={{ flex: 1, textAlign: "center", padding: 9, borderRadius: 8, cursor: "pointer", fontWeight: 800, color: gCount === n ? "#1c1706" : C.cream, background: gCount === n ? C.gold : C.greenMid }}>{n}</div>
              ))}
            </div>
            {Array.from({ length: gCount }, (_, i) => (
              <input key={i} value={gNames[i] || ""} onChange={(e) => setName(i, e.target.value)} placeholder={`Guest ${i + 1} name`} style={{ ...inputStyle, width: "100%", marginTop: 8 }} />
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 10, padding: 16 }}>
          <button onClick={onClose} disabled={busy} style={{ ...btn(false), flex: 1, fontSize: 13 }}>Cancel</button>
          <button data-rsvp-confirm onClick={() => { if (choice) onSubmit(choice, cup ? [] : gNames.slice(0, gCount).filter(Boolean)); }} disabled={busy || !choice} style={{ ...btn(!!choice), flex: 1, fontSize: 13, opacity: choice ? 1 : 0.6 }}>{busy ? "Saving…" : choice ? "Confirm" : "Choose one above"}</button>
        </div>
    </BottomSheet>
  );
}

// ---------------- CREATE FORM ----------------
function CreateForm({ user, groupId, editing, existingSeqs, members, kinds, invited, lockedToCup, onCancel, onCreated }: {
  user: { id: string }; groupId: string; editing?: TeeTime | null; existingSeqs: number[]; members: Member[]; kinds: TeeKind[]; invited: string[]; lockedToCup?: boolean; onCancel: () => void; onCreated: () => void;
}) {
  const [courses, setCourses] = useState<string[]>([]);   // what a tee time stores: courseChoices
  const [kind, setKind] = useState(editing?.kind || defaultKind(kinds).k);
  // 212.179: "Who's it for" — the whole club, a Cup's roster, or people you pick
  const [audience, setAudience] = useState<"club" | "cup" | "invite">(editing?.invite_only ? "invite" : editing?.competition_id ? "cup" : "club");
  const [picked, setPicked] = useState<Set<string>>(new Set(invited));
  const alreadyInvited = new Set(editing?.invite_only ? invited : []);   // on an edit, the already-invited stay (the RPC only adds)
  const [title, setTitle] = useState(editing?.title || "");
  const [date, setDate] = useState(editing?.play_date || "");
  const [times, setTimes] = useState((editing?.tee_off_times || []).join(", "));
  const [course, setCourse] = useState(editing?.course || "");
  const [maxSpots, setMaxSpots] = useState(editing?.max_spots != null ? String(editing.max_spots) : "12");
  const [cups, setCups] = useState<CupLite[]>([]);                                       // 212.177: this club's Ryder Cups, for "Who's it for"
  const [competitionId, setCompetitionId] = useState<string>(editing?.competition_id || "");
  useEffect(() => {
    let live = true;
    void (async () => {
      // bounded: one club's Cups that aren't finished
      const data = await readOr(supabase.from("competitions").select("id, name, status").eq("group_id", groupId).neq("status", "complete").order("start_date", { ascending: false }), "Couldn't load the Ryder Cups", []);
      if (live) setCups(((data || []) as CupLite[]));
    })();
    return () => { live = false; };
  }, [groupId]);
  const [deadline, setDeadline] = useState(editing?.signup_deadline ? editing.signup_deadline.slice(0, 10) : "");
  const [notes, setNotes] = useState(editing?.notes || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const todayStr = (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; })();

  useEffect(() => {
    (async () => {
      // 212.216: the club's courses as every other screen reads them. This list still asked for courses by the club that FIRST added them, from before
      // courses were shared between clubs, so a course another club had added first — Francis Byrne — was missing
      const gid = effectiveGroupId(groupId);
      const rows = gid ? await readOr(loadCoursesForGroup(supabase, gid).then((data) => ({ data, error: null })), "Couldn't load the club's courses", []) : [];
      setCourses(courseChoices(rows).map((c) => c.value));
    })();
  }, [groupId]);

  const resumingRef = React.useRef(false);
  // auto-fill deadline 3 days before date
  useEffect(() => {
    if (resumingRef.current) { resumingRef.current = false; return; } // don't clobber a resumed deadline
    if (!date || editing) return;
    const d = new Date(date + "T12:00:00"); d.setDate(d.getDate() - 3);
    let dd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (dd < todayStr) dd = todayStr; // never default into the past (e.g. a round tomorrow)
    if (dd > date) dd = date;         // never default after the play date
    setDeadline(dd);
  }, [date, editing]);

  // ---- Resume an interrupted tee-time (device-local draft, new tee times only) ----
  type TeeDraftData = { kind: string; title: string; date: string; times: string; course: string; maxSpots: string; deadline: string; notes: string; competitionId?: string; audience?: "club" | "cup" | "invite"; picked?: string[] };
  const isNew = !editing;
  const teeDraftKey = `bnn_teetime_draft:${groupId}`;
  const teeHasProgress = (d: TeeDraftData) => !!(d.course || d.date || d.title.trim() || d.notes.trim() || d.times.trim());
  const [teeDraft, setTeeDraft] = useState<{ savedAt: number; data: TeeDraftData } | null>(null);
  const [teeDraftDismissed, setTeeDraftDismissed] = useState(false);
  const teeHydratedRef = React.useRef(false);

  useEffect(() => {
    if (!isNew) { teeHydratedRef.current = true; return; }
    const d = loadFormDraft<TeeDraftData>(teeDraftKey);
    if (d && teeHasProgress(d.data)) setTeeDraft(d);
    else teeHydratedRef.current = true;
  }, []);

  const applyTeeDraft = (data: TeeDraftData) => {
    resumingRef.current = true;
    setKind(data.kind); setTitle(data.title); setDate(data.date); setTimes(data.times);
    setCourse(data.course); setMaxSpots(data.maxSpots); setDeadline(data.deadline); setNotes(data.notes);
    setCompetitionId(data.competitionId || "");
    if (data.audience) setAudience(data.audience); if (data.picked) setPicked(new Set(data.picked));
    setTeeDraft(null); setTeeDraftDismissed(true); teeHydratedRef.current = true;
  };
  const startFreshTee = () => {
    clearFormDraft(teeDraftKey); setTeeDraft(null); setTeeDraftDismissed(true); teeHydratedRef.current = true;
  };

  useEffect(() => {
    if (!isNew || !teeHydratedRef.current) return;
    const data: TeeDraftData = { kind, title, date, times, course, maxSpots, deadline, notes, competitionId, audience, picked: Array.from(picked) };
    if (teeHasProgress(data)) saveFormDraft(teeDraftKey, data);
  }, [kind, title, date, times, course, maxSpots, deadline, notes, competitionId, audience, picked]);

  // Display preview only — the database assigns the authoritative number on insert
  // (atomically, collision-safe). This estimate may differ by one in a rare race.
  const yy = Number(String(new Date((date || new Date().toISOString().slice(0, 10)) + "T12:00:00").getFullYear()).slice(-2));
  const seq = editing?.seq != null ? editing.seq : yy * 100 + existingSeqs.filter((n) => Math.floor(n / 100) === yy).length + 1;

  async function post() {
    if (!date) { setErr("Pick a play date."); return; }
    if (!editing && date < todayStr) { setErr("Play date can't be in the past."); return; }
    if (deadline && deadline > date) { setErr("Signup deadline can't be after the play date."); return; }
    if (!editing && deadline && deadline < todayStr) { setErr("Signup deadline can't be in the past."); return; }
    const parsedTimes = times.split(",").map((t) => t.trim()).filter(Boolean);
    if (!parsedTimes.length) { setErr("Add at least one tee-off time."); return; }
    const rawCap = maxSpots.trim();
    let cap = 60; // blank => the 60-player max
    if (rawCap !== "") {
      const n = Number(rawCap);
      if (!Number.isInteger(n) || n < 1 || n > 60) { setErr("Max spots must be a whole number from 1 to 60 (leave blank for the 60-player max)."); return; }
      cap = n;
    }
    const inviteOnly = audience === "invite";
    const cupId = audience === "cup" ? competitionId || null : null;
    const memberIds = new Set(members.map((m) => m.id));
    const newInvites = inviteOnly ? Array.from(picked).filter((id) => id !== user.id && !alreadyInvited.has(id) && memberIds.has(id)) : [];   // a resumed draft may name someone who has left
    if (inviteOnly && picked.size === 0 && alreadyInvited.size === 0) { setErr("Pick at least one person to invite, or choose the whole club."); return; }
    setBusy(true); setErr(null);
    // 212.217: it becomes the Cup's tee time — asked first, naming who comes off (0274 takes them off and tells them)
    if (editing && cupId && cupId !== (editing.competition_id ?? null)) {
      try { if (!(await askConfirm(await readCupTeeTimeQuestion(supabase, { teeTimeId: editing.id, cupId, groupId, me: user.id })))) { setBusy(false); return; } }
      catch (e) { setBusy(false); setErr(failureMessage("Couldn't read who has signed up", e as Error)); return; }
    }
    if (editing) {
      // 212.179: the audience changes go through the RPCs — switching TO invite-only inserts the invites before the flag
      // flips (so the trigger keeps the invited members' RSVPs); switching back to the club tells the rest of the club.
      const wasInvite = !!editing.invite_only;
      const { error } = await hit(supabase.from("tee_times").update({ ...(wasInvite === inviteOnly ? { invite_only: inviteOnly } : {}), competition_id: cupId, kind, title: title.trim() || null, course: course || null, play_date: date, tee_off_times: parsedTimes, signup_deadline: deadline ? new Date(deadline + "T23:59:59.999").toISOString() : null, max_spots: cap, notes: notes.trim() || null, updated_at: new Date().toISOString() }, { count: "exact" }).eq("id", editing.id));
      if (!error && inviteOnly && (newInvites.length || !wasInvite)) {
        const r = await supabase.rpc("invite_tee_time_members", { p_tee: editing.id, p_ids: newInvites, p_make_invite_only: !wasInvite });
        if (r.error) { setBusy(false); setErr(r.error.message); return; }
      }
      if (!error && wasInvite && !inviteOnly) {
        const r = await supabase.rpc("open_tee_time_to_club", { p_tee: editing.id });
        if (r.error) { setBusy(false); setErr(r.error.message); return; }
      }
      setBusy(false);
      if (error) { setErr("Couldn't save — please try again."); return; }
      onCreated(); return;
    }
    const payload = {
      group_id: groupId, created_by: user.id, kind,
      title: title.trim() || null,
      course: course || null,
      play_date: date,
      tee_off_times: parsedTimes,
      signup_deadline: deadline ? new Date(deadline + "T23:59:59.999").toISOString() : null,
      max_spots: cap,
      notes: notes.trim() || null,
      status: "upcoming",
      competition_id: cupId,   // 212.177
      invite_only: inviteOnly,  // 212.179: the notice goes to the invited, by the RPC below
    };
    const { data: created, error } = await supabase.from("tee_times").insert(payload).select("id, seq").single();
    if (error) { setBusy(false); setErr("Couldn't post — please try again."); return; }
    if (inviteOnly && newInvites.length) {
      const r = await supabase.rpc("invite_tee_time_members", { p_tee: (created as { id: string }).id, p_ids: newInvites });
      if (r.error) {
        // the tee time exists: leave the form (a second tap would post it twice) and say what to do
        clearFormDraft(teeDraftKey); setBusy(false);
        if (typeof window !== "undefined") notifyError(`Posted, but the invites failed (${r.error.message}). Open the tee time and use Invite more.`);
        onCreated(); return;
      }
    }
    setBusy(false);
    const assignedSeq = (created as any)?.seq ?? seq; // DB-assigned number is authoritative
    const nm = (title.trim() || [kindOf(kind).label, shortCourse(course || null), shortDate(date)].filter(Boolean).join(" \u00b7 "));
    await quiet(supabase.from("group_activity").insert({ group_id: groupId, actor_user_id: user.id, action: "tt_posted", summary: `posted tee time #${assignedSeq} (${nm})`, meta: { tee_time_id: (created as any)?.id, seq: assignedSeq } }), "tee time log");
    clearFormDraft(teeDraftKey); // posted — drop the local draft
    onCreated();
  }

  const label = (t: string) => <FieldLabel style={{ marginTop: 12 }}>{t}</FieldLabel>;
  const hint = (t: string) => <div style={{ fontSize: 11, color: C.sage, opacity: 0.72, margin: "5px 0 2px", lineHeight: 1.35 }}>{t}</div>;
  const dateStyle: React.CSSProperties = { ...inputStyle, width: "100%", maxWidth: "100%", minWidth: 0, WebkitAppearance: "none", appearance: "none" };

  return (
    <div>
      <div style={{ fontSize: 20, fontWeight: 800, color: C.cream }}>{editing ? "Edit" : "New"} Tee Time <span style={{ fontSize: 13, color: C.gold }}>#{seq}</span></div>
      {teeDraft && !teeDraftDismissed && isNew && (
        <div style={{ marginTop: 12, background: "#14352b", border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px" }}>
          <div style={{ color: C.cream, fontSize: 13, fontWeight: 700 }}>Resume your tee time?</div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 3, lineHeight: 1.45 }}>
            You left an unfinished tee time {draftAgeLabel(teeDraft.savedAt)}. Pick up where you left off, or start fresh.
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={() => applyTeeDraft(teeDraft.data)} style={{ ...btn(true), fontSize: 13 }}>Resume</button>
            <button onClick={startFreshTee} style={{ ...btn(false), fontSize: 13 }}>Start fresh</button>
          </div>
        </div>
      )}
      {label("Type")}
      <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ ...inputStyle, width: "100%" }}>{kinds.map((k) => <option key={k.k} value={k.k}>{k.label}</option>)}</select>
      {label("Who's it for")}
      {lockedToCup && hint("This tee time feeds a Cup session, so it stays with the Cup's roster. Take it out of the session first to change who it's for.")}
      <div data-tee-audience style={{ display: "grid", gridTemplateColumns: cups.length ? "1fr 1fr 1fr" : "1fr 1fr", gap: 6, opacity: lockedToCup ? .6 : 1, pointerEvents: lockedToCup ? "none" : "auto" }}>
        {([["club", "Whole club"], ...(cups.length ? [["cup", "🏆 A Cup"]] : []), ["invite", "Invite only"]] as ["club" | "cup" | "invite", string][]).map(([a, l]) => (
          <button key={a} type="button" data-audience={a} aria-pressed={audience === a} onClick={() => { setAudience(a); if (a === "cup" && !competitionId && cups[0]) setCompetitionId(cups[0].id); }} style={{ ...btn(audience === a), fontSize: 12, minHeight: 44, padding: "6px 12px" }}>{l}</button>
        ))}
      </div>
      {audience === "cup" && <>
        <select aria-label="Which Cup" value={competitionId} onChange={(e) => setCompetitionId(e.target.value)} style={{ ...inputStyle, width: "100%", marginTop: 6 }}>
          {cups.map((c) => <option key={c.id} value={c.id}>{c.name} — Ryder Cup roster only</option>)}
        </select>
        {hint("Only the Cup's roster sees this tee time, gets the notice and the reminders (plus you and the club's admins). The rest of the club sees nothing.")}
      </>}
      {audience === "club" && hint("Everyone in the club sees it and is told about it. The notice goes out when you post — pick the audience before posting.")}
      {audience === "invite" && <>
        {hint("Tap a name to invite. Only the people you pick see this tee time, get the notice and the reminders (plus you and the club's admins). You can invite more later, or open it to the whole club.")}
        <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, margin: "8px 0 6px" }}>INVITED · {picked.size} OF {members.filter((m) => m.id !== user.id).length}</div>
        <MemberPicker members={members.filter((m) => m.id !== user.id)} picked={picked} locked={alreadyInvited}
          onToggle={(id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
          onAll={() => setPicked(new Set(members.filter((m) => m.id !== user.id).map((m) => m.id)))} onNone={() => setPicked(new Set(alreadyInvited))} />
      </>}
      {label("Title (optional)")}
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Saturday Meadow" style={{ ...inputStyle, width: "100%" }} />
      {label("Play date")}
      <input type="date" value={date} min={editing ? undefined : todayStr} onChange={(e) => setDate(e.target.value)} style={dateStyle} />
      {hint("Tap to choose the round date.")}
      {label("Tee-off time(s) — required, comma separated; the first is Group 1's")}
      <input value={times} onChange={(e) => setTimes(e.target.value)} placeholder="e.g. 8:10 AM, 8:20 AM" style={{ ...inputStyle, width: "100%" }} />
      {label("Course")}
      <select value={course} onChange={(e) => setCourse(e.target.value)} style={{ ...inputStyle, width: "100%" }}>
        <option value="">— none —</option>
        {/* a course that has since left the club's list stays on the tee times that have it */}
        {course && !courses.includes(course) ? <option value={course}>{course}</option> : null}
        {courses.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {label("Max spots")}
      <input value={maxSpots} onChange={(e) => setMaxSpots(e.target.value)} type="number" min={1} max={60} step={1} placeholder="Blank = 60 (max)" style={{ ...inputStyle, width: "100%" }} />
      {label("Signup deadline")}
      <input type="date" value={deadline} min={editing ? undefined : todayStr} max={date || undefined} onChange={(e) => setDeadline(e.target.value)} style={dateStyle} />
      {hint("Auto-set 3 days before — tap to change. Can't be in the past.")}
      {label("Notes")}
      <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" style={{ ...inputStyle, width: "100%" }} />
      {err && <div style={{ color: "#ffd9cf", fontSize: 12, marginTop: 10 }}>{err}</div>}
      <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
        <button onClick={onCancel} disabled={busy} style={{ ...btn(false), flex: 1, fontSize: 13 }}>Cancel</button>
        <button data-post-tee onClick={post} disabled={busy} style={{ ...btn(true), flex: 1, fontSize: 13 }}>{busy ? "Saving…" : editing ? "Save changes" : audience === "invite" ? `Post #${seq} · notice goes to the ${picked.size}` : `Post #${seq}`}</button>
      </div>
    </div>
  );
}

// ---------------- CAPTAIN PICKER ----------------
function CaptainPicker({ candidates, current, busy, onClose, onPick }: {
  candidates: Member[]; current: string | null; busy: boolean; onClose: () => void; onPick: (id: string | null) => void;
}) {
  return (
    <BottomSheet onClose={onClose} maxWidth={520} panelStyle={{ background: C.green }} bodyStyle={{ padding: "8px 0 0" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: C.cream, padding: "0 16px 10px" }}>Assign captain</div>
        {candidates.length === 0 ? (
          <div style={{ padding: "0 16px 12px", fontSize: 13, color: C.sage }}>No one is signed up as "In" yet.</div>
        ) : candidates.map((m) => (
          <div key={m.id} onClick={() => onPick(m.id)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", cursor: "pointer", borderBottom: `1px solid ${C.borderGreen}` }}>
            <Avatar src={m.avatar_url || undefined} name={m.display_name} size={34} />
            <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: C.cream }}>{m.display_name}</div>
            {current === m.id ? <span style={{ color: C.gold, fontSize: 18, fontWeight: 800 }}>●</span> : null}
          </div>
        ))}
        <div style={{ display: "flex", gap: 10, padding: 16 }}>
          {current && <button onClick={() => onPick(null)} disabled={busy} style={{ ...btn(false), flex: 1, fontSize: 13, color: C.overRedDark, borderColor: C.birdie }}>Clear</button>}
          <button onClick={onClose} disabled={busy} style={{ ...btn(false), flex: 1, fontSize: 13 }}>Close</button>
        </div>
    </BottomSheet>
  );
}

// ---------------- MEMBER PICKER (212.179) ----------------
// An alphabetical list — avatar, name, a tick on the right (owner: "list the names with the avatars … sorted
// alphabetically"). Used to invite people to an invite-only tee time, on creation and later ("Invite more").
export function MemberPicker({ members, picked, locked, onToggle, onAll, onNone }: {
  members: Member[]; picked: Set<string>; locked?: Set<string>; onToggle: (id: string) => void; onAll?: () => void; onNone?: () => void;
}) {
  const sorted = [...members].sort((a, b) => a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" }));
  return (
    <div data-member-picker>
      <div style={{ background: C.green, borderRadius: 12, overflow: "hidden" }}>
        {sorted.length === 0 ? <div style={{ padding: "12px 14px", fontSize: 13, color: C.sage }}>Nobody to invite.</div> : sorted.map((m, i) => {
          const on = picked.has(m.id), fixed = !!locked?.has(m.id);
          return (
            <div key={m.id} role="checkbox" aria-checked={on} aria-disabled={fixed} data-pick-member={m.id} onClick={() => { if (!fixed) onToggle(m.id); }}
              style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "6px 12px", cursor: fixed ? "default" : "pointer", opacity: fixed ? .6 : 1, borderBottom: i < sorted.length - 1 ? `1px solid ${C.line}` : "none" }}>
              <Avatar src={m.avatar_url || undefined} name={m.display_name} size={28} />
              <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: C.cream, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.display_name}{fixed ? <span style={{ color: C.sage, fontWeight: 500, fontSize: 12 }}> · invited</span> : null}</div>
              <span aria-hidden style={{ width: 24, height: 24, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 800, background: "transparent", color: C.gold, border: `2px solid ${on ? C.gold : C.sage}` }}>{on ? "✓" : ""}</span>
            </div>
          );
        })}
      </div>
      {(onAll || onNone) && <div style={{ display: "flex", gap: 12, marginTop: 6 }}>
        {onAll && <button type="button" onClick={onAll} style={{ background: "none", border: "none", color: C.sage, fontSize: 12, fontWeight: 700, padding: "8px 0", cursor: "pointer", minHeight: 44 }}>Select all</button>}
        {onNone && <button type="button" onClick={onNone} style={{ background: "none", border: "none", color: C.sage, fontSize: 12, fontWeight: 700, padding: "8px 0", cursor: "pointer", minHeight: 44 }}>Clear</button>}
      </div>}
    </div>
  );
}

// ---------------- CAPTAIN DUTIES ----------------
const DEFAULT_DUTIES: [string, string][] = [
  ["Set up groups & handicaps", "Configure the playing groups and confirm each player's course handicap before the round."],
  ["Confirm the tee sheet", "Check that the names and times on the course's tee sheet match the signups."],
  ["Cart / walking prefs", "Confirm each player's riding, walking, or push-cart preference."],
  ["Rally the group", "A few days out, nudge anyone who hasn't confirmed their spot."],
];
function DutiesModal({ onClose }: { onClose: () => void }) {
  return (
    <BottomSheet onClose={onClose} maxWidth={520} bodyStyle={{ padding: "8px 0 0" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: C.cream, padding: "0 16px 4px" }}>Captain duties</div>
        <div style={{ fontSize: 12, color: C.sage, padding: "0 16px 8px" }}>Responsibilities for the round captain.</div>
        {DEFAULT_DUTIES.map(([t, d], i) => (
          <div key={t} style={{ display: "flex", gap: 12, padding: "12px 16px", borderTop: `1px solid rgba(255,255,255,0.08)` }}>
            <div style={{ width: 26, height: 26, borderRadius: "50%", background: C.green, color: C.cream, fontSize: 13, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{i + 1}</div>
            <div><div style={{ fontSize: 14, fontWeight: 700, color: C.cream }}>{t}</div><div style={{ fontSize: 12, color: C.sage, marginTop: 2, lineHeight: 1.4 }}>{d}</div></div>
          </div>
        ))}
        <div style={{ padding: 16 }}><button onClick={onClose} style={{ ...btn(true), width: "100%", fontSize: 13 }}>Got it</button></div>
    </BottomSheet>
  );
}

// ---------------- WHATSAPP EXPORT ----------------
// Names in tee-time text follow the one shortening rule (lib/short-names): first name unless it
// collides among the club's members. `members` is set by the screen once they are loaded.
let teeMembers: { display_name?: string | null }[] = [];
export function setTeeNameSet(m: { display_name?: string | null }[]) { teeMembers = m; }
function shortName(n: string) { return shortNamer(teeMembers)(n, n); }
function teeExport(tt: TeeTime, ins: Rsvp[], memberOf: (id: string) => Member | undefined, groupName: string): string {
  const { playing: field, waiting: wait, spots: used } = teeField(ins, tt.max_spots);
  const line = (r: Rsvp) => {
    const m = memberOf(r.user_id);
    const idx = m?.handicap_index;
    // 212.216 (owner, Dec 31: "using what tees?"): the index only. A course handicap needs a tee, and nobody has picked one yet
    const hcp = idx != null ? `Idx ${idx}` : "—";
    const g = r.guest_names?.length ? ` +${r.guest_names.length} guest: ${r.guest_names.join(", ")}` : "";
    return `${shortName(m?.display_name || "Member")} (${hcp})${g}`;
  };
  const cap = tt.captain_user_id ? memberOf(tt.captain_user_id)?.display_name : null;
  const L: string[] = [];
  L.push(`🏌️ ${groupName} · Tee Time #${tt.seq ?? "—"} — ${teeName(tt)} (${kindOf(tt.kind).label})`);
  L.push(`📅 ${fmtFull(tt.play_date)}${tt.tee_off_times?.length ? ` · ${tt.tee_off_times.join("/")}` : ""}`);
  if (tt.course) L.push(`📍 ${tt.course}`);
  if (cap) L.push(`🧢 Captain: ${shortName(cap)}`);
  if (tt.signup_deadline) L.push(`⏱ Sign up by ${fmtFull(tt.signup_deadline.slice(0, 10))}`);
  L.push("");
  L.push(`IN — ${used}${tt.max_spots != null ? ` of ${tt.max_spots}` : ""}`);
  field.forEach((r) => L.push(line(r)));
  if (wait.length) { L.push(""); L.push(`WAITLIST (${wait.length})`); wait.forEach((r) => L.push(line(r))); }
  const origin = (typeof window !== "undefined" && window.location?.origin) ? window.location.origin : "https://birdienumnum.vercel.app";
  L.push("");
  L.push(`👉 Open in the app to RSVP or view: ${origin}/?tt=${tt.id}`);
  return L.join("\n");
}

// Short "please RSVP" nudge for pasting into the group chat. Ends with a deep link
// that opens the app straight on this tee time's RSVP window (see home.tsx / page.tsx).
function teeReminderExport(tt: TeeTime, ins: Rsvp[], notResponded: number, groupName: string): string {
  const { spots: used, waiting } = teeField(ins, tt.max_spots);   // 212.206: it could say "14/12 in"
  const origin = (typeof window !== "undefined" && window.location?.origin) ? window.location.origin : "https://birdienumnum.vercel.app";
  const link = `${origin}/?tt=${tt.id}`;
  const spots = tt.max_spots != null ? `${used}/${tt.max_spots} in${waiting.length ? ` · ${waiting.length} on the waitlist` : ""}` : `${used} in`;
  const L: string[] = [];
  L.push(`⏰ ${groupName} · Tee Time #${tt.seq ?? "—"} — please RSVP`);
  L.push(`🏌️ ${teeName(tt)} (${kindOf(tt.kind).label})`);
  L.push(`📅 ${fmtFull(tt.play_date)}${tt.tee_off_times?.length ? ` · ${tt.tee_off_times.join("/")}` : ""}`);
  if (tt.course) L.push(`📍 ${tt.course}`);
  L.push(`✅ ${spots}${notResponded > 0 ? ` · ${notResponded} still to respond` : ""}`);
  if (tt.signup_deadline) L.push(`⏱ Sign up by ${fmtFull(tt.signup_deadline.slice(0, 10))}`);
  L.push("");
  L.push(`👉 Tap to RSVP: ${link}`);
  return L.join("\n");
}

// Sign-up link for brand-NEW players (admin only). Carries a multi-use group invite code
// plus this tee time, so tapping it signs them in, joins the group, and drops them on the
// tee time to RSVP. Existing members who tap it just land on the tee time (join is a no-op).
function teeSignupExport(tt: TeeTime, link: string, groupName: string): string {
  const L: string[] = [];
  L.push(`🏌️ ${groupName} · Tee Time #${tt.seq ?? "—"} — ${teeName(tt)} (${kindOf(tt.kind).label})`);
  L.push(`📅 ${fmtFull(tt.play_date)}${tt.tee_off_times?.length ? ` · ${tt.tee_off_times.join("/")}` : ""}`);
  if (tt.course) L.push(`📍 ${tt.course}`);
  if (tt.signup_deadline) L.push(`⏱ Sign up by ${fmtFull(tt.signup_deadline.slice(0, 10))}`);
  L.push("");
  L.push(`👉 New here? Tap to join ${groupName} and RSVP: ${link}`);
  L.push(`(Already in the club? Same link takes you straight to RSVP.)`);
  return L.join("\n");
}
