"use client";
import { PickRows } from "@/components/pick-rows";
import { byTeeOff, dayAndFirst } from "@/lib/tee-clock";
import { notifyError } from "@/components/toast";
import { hit, must, mustAll, quiet, readOr } from "@/lib/db-read";
import { announce } from "@/lib/announce";
import { readCupTeeTimeQuestion, sessionTeeTimes } from "@/lib/cup-tee-time";
import { todayLocalStr } from "@/lib/game-utils";
import { UnsentNotice } from "@/components/unsent-notice";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { teeField, waitingInMatches, waitingSentence, type FieldRsvp } from "@/lib/tee-field";
import { noSplit } from "@/lib/no-split";
import { loadCups } from "@/lib/cup-load";
import type { CupSession } from "@/lib/cup-standing";
import { cupReport, cupScoreLine, cupState } from "@/lib/cup-report";
import { CupFinalBanner, CupReport, CupTag } from "@/components/cup-report";
import { askConfirm, askText } from "@/components/confirm";
import { fetchAllIn, rpcAll } from "@/lib/fetch-all";
import { balanceTeams, balanceSummary } from "@/lib/balance-teams";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { unplayedLabel, C } from "@/lib/golf";
import { PairingsPanel } from "@/components/cup-pairings";
import { cupColosseumSides, cupColosseumSidesLabel } from "@/lib/colosseum";
import { checkPlan, fieldWorth, halfFilled, matchesEach, planToLineup, rosterNames, type PairingsPlan, type PlanMatch } from "@/lib/cup-pairings";
import { Avatar, Eyebrow, ShortDateInput, btn, inputStyle } from "@/components/ui";
import { ShareControl } from "@/components/game/scorecard-views";
import { clearAllGameScores, clearActiveGame, loadActiveGame } from "@/lib/draft";
import { failureMessage } from "@/lib/errors";
import type { Game, GameSeed, Player } from "@/lib/game-types";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import {
  combineCompetitionScores,
  competitionFormatLabel,
  competitionOutcome,
  competitionSchedule,
  fmtCompetitionPoints,
  scoreCompetitionGame,
  type Competition,
  type CompetitionPlayer,
  type CompetitionSession,
  type CompetitionSessionScore, matchesInPlay
} from "@/lib/competition";
import { teamAccent } from "@/lib/game-colors";

const supabase = createClient();

type Roster = { id: string; display_name: string; avatar_url: string | null; handicap_index: number | null };
type SessionLive = CompetitionSession & { game?: Game | null; players: Player[]; altScores: AltShotScoreRow[]; postedRoundCount: number; score: CompetitionSessionScore };

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function formatDate(v: string) {
  const [y, m, d] = (v || "").split("-").map(Number);
  if (!y || !m || !d) return v;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** 212.72 (owner, Oct 29: "Ryder Cup Roster Selection does not fit in the width of the phone screen"): one roster row —
 *  the name shrinks and truncates, the two team buttons share the remaining width and truncate, so the row is never wider
 *  than the phone. Rendered in the design gallery with long team names, where the overflow guard watches it. */
/** 212.74 (owner): a team's short label for the roster's buttons — the name itself up to 7 characters, otherwise the first
 *  four letters of its first real word ("The Magnificent Eagles" → "Magn", "Americas" → "Amer", "Hawks" → "Hawks"). */
export function shortTeamLabel(name: string, fallback: string): string {
  const n = (name || "").trim() || fallback;
  if (n.length <= 7) return n;
  const words = n.split(/\s+/).filter((w) => !/^(the|team|of|and)$/i.test(w));
  return (words[0] || n).slice(0, 4);
}

export function CupRosterRow({ p, t, playing, teamA, teamB, onIn, onOut, onAssign }: {
  p: { id: string; display_name: string; handicap_index: number | null; avatar_url?: string | null }; t: string; playing: boolean; teamA: string; teamB: string;
  onIn: () => void; onOut: () => void; onAssign: (team: "A" | "B") => void;
}) {
  // 212.74 (owner, Oct 30): the avatar shows; the name keeps at least 10 characters before it truncates; the team
  // 212.147: on a phone too narrow for the name's 10 characters and the three buttons (320px), the buttons move to a
  // second line together (flex-wrap) instead of running off the screen; the name floor stays 10ch (owner rule)
  // buttons carry a SHORT label (shortTeamLabel) so a long team name never squeezes the name
  return <div style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, rowGap: 6, minWidth: 0, maxWidth: "100%" }} data-cup-roster-row>
    <Avatar src={p.avatar_url ?? null} name={p.display_name} size={28} enlargeable={false} />
    <div style={{ minWidth: "10ch", flex: "1 1 10ch" }}><div style={{ color: C.cream, fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} data-cup-roster-name>{p.display_name}</div><div style={{ color: C.sage, fontSize: 11 }}>{p.handicap_index != null ? `HI ${p.handicap_index}` : "no index"}</div></div>
    <div data-cup-roster-buttons style={{ display: "flex", gap: 8, marginLeft: "auto", flex: "none" }}>
    {playing ? (
      <button onClick={onOut} aria-pressed title="Playing — tap to leave out" style={{ ...btn(false), background: C.gold, color: C.green, border: `1px solid ${C.gold}`, padding: "8px 12px", fontSize: 12, minWidth: 44, flexShrink: 0 }}>✓ In</button>
    ) : (
      <button onClick={onIn} aria-pressed={false} title="Not playing — tap to include" style={{ ...btn(false), background: C.greenMid, color: C.cream, border: `1px solid ${C.borderCard}`, padding: "8px 12px", fontSize: 12, minWidth: 44, flexShrink: 0 }}>In</button>
    )}
    <button onClick={() => onAssign("A")} title={teamA || "Team 1"} data-cup-team-btn="A" style={{ ...btn(false), background: C.greenMid, border: t === "A" ? `2px solid ${C.gold}` : `1px solid ${C.borderGreen}`, padding: "8px 12px", fontSize: 11, color: C.cream, flexShrink: 0, minWidth: 44, whiteSpace: "nowrap" }}>{shortTeamLabel(teamA, "Team 1")}</button>
    <button onClick={() => onAssign("B")} title={teamB || "Team 2"} data-cup-team-btn="B" style={{ ...btn(false), background: C.greenMid, border: t === "B" ? `2px solid ${C.gold}` : `1px solid ${C.borderGreen}`, padding: "8px 12px", fontSize: 11, color: C.cream, flexShrink: 0, minWidth: 44, whiteSpace: "nowrap" }}>{shortTeamLabel(teamB, "Team 2")}</button>
  </div>
  </div>;
}

/** 212.177: a tee time a session can be made from */
type TeeTimeLite = { id: string; seq: number | null; title: string | null; course: string | null; play_date: string; tee_off_times: string[] | null; competition_id: string | null; status: string; max_spots?: number | null; game_id?: string | null };
/** 212.177: a session's field from its tee time's sign-ups, by team; out = roster members not in */
export type SessionField = { inA: CompetitionPlayer[]; inB: CompetitionPlayer[]; maybe: CompetitionPlayer[]; out: CompetitionPlayer[]; teeTime: TeeTimeLite | null; /** 212.206: In, but no spot yet, in waitlist order (the Cup's players only); place = their number on the tee time's waitlist */ waiting: CompetitionPlayer[]; place: Map<string, number>; spots: number; /** 212.207: answered Out (out also holds whoever hasn't answered) */ saidOut: string[] };
export function sessionField(roster: CompetitionPlayer[], rsvps: FieldRsvp[], teeTime: TeeTimeLite | null): SessionField {
  const choice = new Map(rsvps.map((r) => [r.user_id, r.choice]));
  const f = teeField(rsvps, teeTime?.max_spots), playing = new Set(f.playing.map((r) => r.user_id));   // 212.206: guests and the limit count here as they do on the tee time
  const ins = roster.filter((p) => playing.has(p.user_id));
  return { inA: ins.filter((p) => p.team_key === "A"), inB: ins.filter((p) => p.team_key === "B"), maybe: roster.filter((p) => choice.get(p.user_id) === "maybe"), out: roster.filter((p) => choice.get(p.user_id) !== "in" && choice.get(p.user_id) !== "maybe"), teeTime,
    waiting: f.waiting.flatMap((r) => roster.find((p) => p.user_id === r.user_id) ?? []), place: f.place, spots: f.spots, saidOut: rsvps.filter((r) => r.choice === "out").map((r) => r.user_id) };
}

export function Competitions({
  user,
  activeGroupId,
  canManage,
  isSystemAdmin,
  selectedId,
  onSelected,
  onOpenGame,
  onCreateGame,
  onOpenTeeTime,
}: {
  user: any;
  activeGroupId: string;
  canManage: boolean;
  isSystemAdmin: boolean;
  selectedId: string | null;
  onSelected: (id: string | null) => void;
  onOpenGame: (id: string) => void;
  onCreateGame: (seed: GameSeed) => void;
  /** 212.206: to the tee time a session is made from */ onOpenTeeTime?: (id: string) => void;
}) {
  const [competitions, setCompetitions] = useState<Competition[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [roster, setRoster] = useState<Roster[]>([]);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [startDate, setStartDate] = useState(today());
  const [teamA, setTeamA] = useState("Violet");
  const [teamB, setTeamB] = useState("Burgundy");
  const [assign, setAssign] = useState<Record<string, "A" | "B" | "">>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [balanceNote, setBalanceNote] = useState<string | null>(null);
  // Who is playing (203.3): a player is IN when ticked here or already placed on a side. Balance
  // deals only the players who are in; the rest stay out, as the A/B toggles always allowed.
  const [playing, setPlaying] = useState<Record<string, boolean>>({});

  const [standings, setStandings] = useState<Map<string, CupSession[]> | null>(null);   // 212.199: each Cup's sessions and games
  const listLs = useLoad(), runList = listLs.run;
  const loadList = useCallback(async () => {
    // bounded: one club's Cups
    await runList(activeGroupId, async () => {
      // bounded: one club's Cups
      const data = await must(supabase.from("competitions").select("*").eq("group_id", activeGroupId).order("start_date", { ascending: false }).order("created_at", { ascending: false }));
      return () => setCompetitions((data || []) as Competition[]);
    });
  }, [activeGroupId, runList]);
  const cupIds = (competitions ?? []).map((c) => c.id).join(",");
  useEffect(() => {   // the list still opens without its scores (212.207: and says so)
    if (!cupIds) return;
    let live = true;
    loadCups(supabase, cupIds.split(",")).then((m) => { if (live) setStandings(m); }).catch((e) => { if (live) notifyError(failureMessage("Couldn't load the Ryder Cup scores", e as Error)); });
    return () => { live = false; };
  }, [competitions, cupIds]);

  useEffect(() => { if (!selectedId) loadList(); }, [loadList, selectedId]);   // 212.199: and again on the way back from a Cup
  useEffect(() => {
    if (!creating) return;
    (async () => {
      const rpc = await rpcAll(supabase, "group_roster", { p_group: activeGroupId }, "id");
      if (rpc.error) { setErr(`Could not load the club roster: ${rpc.error.message}`); return; }
      if (Array.isArray(rpc.data)) {
        const rows = (rpc.data as any[]).map((p) => ({ id: p.id, display_name: p.display_name || "Player", avatar_url: p.avatar_url ?? null, handicap_index: p.handicap_index ?? null }))
          .sort((a, b) => a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" }));
        setRoster(rows);
      }
    })();
  }, [creating, activeGroupId]);

  const createCompetition = async () => {
    if (!name.trim()) { setErr("Enter a competition name."); return; }
    const picked = Object.entries(assign).filter(([, t]) => t === "A" || t === "B");
    if (teamA.trim().toLocaleLowerCase() === teamB.trim().toLocaleLowerCase()) { setErr("Give the two Ryder Cup teams different names."); return; }
    if (!picked.some(([, t]) => t === "A") || !picked.some(([, t]) => t === "B")) { setErr("Put at least one player on each team."); return; }
    setBusy(true); setErr(null);
    try {
      const { data: competitionId, error } = await supabase.rpc("create_team_competition", {
        p_group: activeGroupId,
        p_name: name.trim(),
        p_location: location.trim() || null,
        p_start_date: startDate,
        p_team_a_name: teamA.trim() || "Team 1",
        p_team_b_name: teamB.trim() || "Team 2",
        p_roster: picked.map(([userId, teamKey]) => ({ user_id: userId, team_key: teamKey })),
      });
      if (error || !competitionId) throw error || new Error("Could not create competition");
      setCreating(false); setName(""); setLocation(""); setAssign({}); await loadList(); onSelected(String(competitionId));
    } catch (e: any) { setErr(e?.message || "Could not create competition."); }
    finally { setBusy(false); }
  };

  if (selectedId) return <CompetitionDetail onOpenTeeTime={onOpenTeeTime} competitionId={selectedId} user={user} canManage={canManage} isSystemAdmin={isSystemAdmin} onBack={() => onSelected(null)} onDeleted={() => { onSelected(null); void loadList(); }} onOpenGame={onOpenGame} onCreateGame={onCreateGame} />;

  if (creating) {
    const assignedA = roster.filter((p) => assign[p.id] === "A");
    const assignedB = roster.filter((p) => assign[p.id] === "B");
    const handicapTotal = (rows: Roster[]) => rows.reduce((sum, p) => sum + (p.handicap_index ?? 0), 0);
    // Balanced sides by HANDICAP INDEX (203.1): no course yet at roster time, so the index is the
    // basis; sessions use the playing handicap. Everyone on the roster is dealt (a blank side counts
    // as unassigned); everyone must have an index first — a blank would skew the split.
    const isIn = (p: Roster) => !!playing[p.id] || assign[p.id] === "A" || assign[p.id] === "B";
    const inPlayers = roster.filter(isIn);
    const balanceRoster = () => {
      if (inPlayers.length < 2) { setBalanceNote("Tick who is playing first, then balance."); return; }
      const missing = inPlayers.filter((p) => p.handicap_index == null).map((p) => p.display_name);
      if (missing.length) { setBalanceNote(`Set a handicap index for ${missing.join(", ")} first (their profile), then balance.`); return; }
      const r = balanceTeams(
        { allowance_pct: 100, course_par: 72, holes_meta: null, teams: [{ key: "A", name: teamA || "Team 1" }, { key: "B", name: teamB || "Team 2" }] },
        inPlayers.map((p) => ({ id: p.id, user_id: p.id, display_name: p.display_name, course_handicap: p.handicap_index, handicap_index: p.handicap_index, team: null })),
      );
      const next: Record<string, "A" | "B" | ""> = { ...assign };
      for (const p of roster) next[p.id] = isIn(p) ? ((r.teams.find((t) => t.members.includes(p.display_name))?.key as "A" | "B") || "") : "";
      setAssign(next);
      setBalanceNote(`${inPlayers.length} playing · ${balanceSummary(r)}`);
    };
    const indexA = handicapTotal(assignedA);
    const indexB = handicapTotal(assignedB);
    const countBalanced = assignedA.length === assignedB.length;
    const indexDifference = Math.abs(indexA - indexB);
    return (
      <div style={{ maxWidth: 620 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={() => setCreating(false)} style={{ ...btn(false), padding: "8px 12px" }}>‹ Back</button>
          <Eyebrow style={{ margin: 0 }}>NEW RYDER CUP</Eyebrow>
        </div>
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 14 }}>
          <label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>COMPETITION NAME</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Club Ryder Cup 2026" style={{ ...inputStyle, marginTop: 6 }} />
          <label style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 800, marginTop: 14 }}>LOCATION <span style={{ fontWeight: 500 }}>(optional)</span></label>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Tumble Creek Club" style={{ ...inputStyle, marginTop: 6 }} />
          <div style={{ marginTop: 14 }}><label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>START DATE</label><ShortDateInput value={startDate} onChange={setStartDate} /></div>
        </div>

        <Eyebrow>TEAMS</Eyebrow>
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>TEAM 1</label><input value={teamA} onChange={(e) => setTeamA(e.target.value)} style={{ ...inputStyle, marginTop: 6 }} /></div>
            <div><label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>TEAM 2</label><input value={teamB} onChange={(e) => setTeamB(e.target.value)} style={{ ...inputStyle, marginTop: 6 }} /></div>
          </div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 12, lineHeight: 1.45 }}>Assign the Ryder Cup roster once. Each session inherits these teams; you can choose which players participate when creating that session's game.</div>
        </div>

        <Eyebrow>ROSTER</Eyebrow>
        <div style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", marginBottom: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", gap: 8, alignItems: "center", textAlign: "center" }}>
            <div style={{ minWidth: 0 }}><div style={{ color: teamAccent(teamA || "Team 1", 0), fontSize: 12, fontWeight: 800, overflowWrap: "anywhere" }}>{teamA || "Team 1"}</div><div style={{ color: C.cream, fontSize: 14, fontWeight: 800 }}>{assignedA.length} players · {indexA.toFixed(1)} index</div></div>
            <div style={{ color: countBalanced ? C.gold : C.overRedDark, fontSize: 11, fontWeight: 800 }}>{countBalanced ? "BALANCED" : `${Math.abs(assignedA.length - assignedB.length)} PLAYER GAP`}</div>
            <div style={{ minWidth: 0 }}><div style={{ color: teamAccent(teamB || "Team 2", 1), fontSize: 12, fontWeight: 800, overflowWrap: "anywhere" }}>{teamB || "Team 2"}</div><div style={{ color: C.cream, fontSize: 14, fontWeight: 800 }}>{assignedB.length} players · {indexB.toFixed(1)} index</div></div>
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <button style={{ ...btn(false), fontSize: 12 }} onClick={() => setPlaying(Object.fromEntries(roster.map((p) => [p.id, true])))}>Everyone in</button>
            <button style={{ ...btn(false), fontSize: 12 }} onClick={() => { setPlaying({}); setAssign({}); setBalanceNote(null); }}>Clear</button>
            <button style={{ ...btn(true), fontSize: 12 }} onClick={balanceRoster}>⚖️ Balance by handicap index</button>
          </div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6, textAlign: "center" }}>Tick who is playing ({inPlayers.length} in), then balance — or set sides by hand with the team buttons.</div>
          {balanceNote ? <div style={{ color: C.cream, fontSize: 12, marginTop: 6, textAlign: "center" }}>{balanceNote}</div> : null}
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6, textAlign: "center" }}>Team index difference: {indexDifference.toFixed(1)}. Equal player counts are required; handicap totals help you judge competitive balance.</div>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {roster.map((p) => {
            const t = assign[p.id] || "";
            return <CupRosterRow key={p.id} p={p as never} t={t} playing={isIn(p)} teamA={teamA} teamB={teamB}
              onOut={() => { setPlaying((x) => ({ ...x, [p.id]: false })); setAssign((a) => ({ ...a, [p.id]: "" })); }}
              onIn={() => setPlaying((x) => ({ ...x, [p.id]: true }))}
              onAssign={(team) => { setAssign((a) => ({ ...a, [p.id]: t === team ? "" : team })); setPlaying((x) => ({ ...x, [p.id]: true })); }} />;
          })}
        </div>
        {err ? <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 12 }}>{err}</div> : null}
        <button disabled={busy} onClick={createCompetition} style={{ ...btn(true), width: "100%", marginTop: 16 }}>{busy ? "Creating…" : "Create Ryder Cup"}</button>
      </div>
    );
  }

  return (
    <div>
      <Eyebrow>RYDER CUP</Eyebrow>
      <div style={{ background: C.greenLight, borderRadius: 14, padding: 18, marginTop: 10 }}>
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, fontWeight: 700 }}>Run a Ryder Cup</div>
        <div style={{ color: C.sage, fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>Create two club teams, add Four-Ball, Alternate Shot and Singles sessions, and let BNN tally every match into one live Ryder Cup score.</div>
        {canManage ? <button onClick={() => setCreating(true)} style={{ ...btn(true), marginTop: 12 }}>＋ Start a Ryder Cup</button> : null}
      </div>
      <Eyebrow>YOUR RYDER CUPS</Eyebrow>
      <LoadNotice state={listLs} what="the Ryder Cups" onRetry={loadList} />
      {competitions === null ? listLs.failed ? null : <div style={{ color: C.sage }}>Loading…</div> : competitions.length === 0 ? <div style={{ background: C.greenLight, borderRadius: 14, padding: 22, color: C.sage, textAlign: "center" }}>No Ryder Cups yet.</div> : competitions.map((c) => {
        // 212.199 (owner, Dec 27: "in the list of Ryder Cups we don't have a notification like the cup is now final")
        const ss = standings?.get(c.id), st = ss ? cupState(c, ss) : null, f = fmtCompetitionPoints;
        return (
        <button key={c.id} data-cup-row={c.name} onClick={() => onSelected(c.id)} style={{ width: "100%", textAlign: "left", background: C.greenLight, border: `1px solid ${st?.state === "final" ? C.gold : "transparent"}`, borderRadius: 12, padding: "13px 16px", marginTop: 10, cursor: "pointer" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}><div style={{ flex: 1, minWidth: 0, color: C.cream, fontSize: 15, fontWeight: 700, overflowWrap: "anywhere" }}>{c.name}</div>{st ? <CupTag state={st.state} /> : null}</div>
          {st?.state === "final" ? <div data-cup-result style={{ color: C.cream, fontSize: 14, fontWeight: 800, marginTop: 4 }}>🏆 {noSplit(cupScoreLine(c, st))}</div>
            : st && st.state !== "not_started" ? <div data-cup-result style={{ color: C.cream, fontSize: 13, marginTop: 4 }}>{st.state === "to_lock" ? "All sessions played" : `Session ${Math.min(st.played + 1, st.sessions)} of ${st.sessions}`} · {c.team_a_name} {f(st.a)}, {c.team_b_name} {f(st.b)}</div> : null}
          <div style={{ color: C.sage, fontSize: 12, marginTop: 3 }}>{formatDate(c.start_date)}{c.location ? ` · ${c.location}` : ""}{st?.sessions ? ` · ${st.sessions} session${st.sessions === 1 ? "" : "s"}` : ""} · {c.team_a_name} vs {c.team_b_name}</div>
        </button>); })}
      {err ? <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 12 }}>{err}</div> : null}
    </div>
  );
}

function CompetitionDetail({ competitionId, user, canManage, isSystemAdmin, onBack, onDeleted, onOpenGame, onCreateGame, onOpenTeeTime }: { onOpenTeeTime?: (id: string) => void; competitionId: string; user: any; canManage: boolean; isSystemAdmin: boolean; onBack: () => void; onDeleted: () => void; onOpenGame: (id: string) => void; onCreateGame: (seed: GameSeed) => void }) {
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [roster, setRoster] = useState<CompetitionPlayer[]>([]);
  const [sessions, setSessions] = useState<SessionLive[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionName, setSessionName] = useState("Saturday Morning");
  const [format, setFormat] = useState<CompetitionSession["format"]>("fourball");
  const [scrambleSize, setScrambleSize] = useState<2 | 3 | 4>(2);   // 212.3: players per team in a scramble session (212.141: and a Lowdown session)
  const [lowdownCount, setLowdownCount] = useState<1 | 2 | 3 | 4>(1);   // 212.141: scores that count in a Lowdown session
  const [playDate, setPlayDate] = useState(today());
  const [teeTimeId, setTeeTimeId] = useState<string>("");   // 212.177: a session made FROM a tee time — its sign-ups are the field
  // 212.200 (owner, Dec 28): nobody types a match count — it comes from the field. Who has said Out on the tee time being picked
  const [teeOut, setTeeOut] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (!adding || !teeTimeId) return;
    let gone = false; const id = teeTimeId;
    void readOr(supabase.from("tee_time_rsvps").select("id, user_id, choice, guest_names, signup_order").eq("tee_time_id", id), "Couldn't read that tee time's sign-ups", null).then((data) => { if (!gone && data) { const rs = (data || []) as FieldRsvp[], w = teeField(rs, teeTimesRef.current.find((t) => t.id === id)?.max_spots).waiting; setTeeOut((x) => ({ ...x, [id]: [...rs.filter((r) => r.choice === "out"), ...w].map((r) => r.user_id) })); } });   // bounded: one tee time's answers
    return () => { gone = true; };
  }, [adding, teeTimeId]);
  const [teeTimes, setTeeTimes] = useState<TeeTimeLite[]>([]);
  // 212.224: how many are playing on each tee time a session can be made from. Not read yet, or it failed: the row leaves the number out
  const [signed, setSigned] = useState<Record<string, { spots: number; waiting: number }> | null>(null);
  const countIds = adding ? teeTimes.filter((t) => t.competition_id === competitionId && !t.game_id).map((t) => t.id).sort().join() : "";
  useEffect(() => {
    if (!countIds) return;
    let gone = false; const ids = countIds.split(",");
    void readOr(supabase.from("tee_time_rsvps").select("id, tee_time_id, user_id, choice, guest_names, signup_order").in("tee_time_id", ids), "Couldn't read how many are playing", null).then((data) => {   // bounded: one Cup's players on its own tee times
      if (gone || !data) return;
      const all = data as (FieldRsvp & { tee_time_id: string })[];
      setSigned(Object.fromEntries(ids.map((id) => { const f = teeField(all.filter((r) => r.tee_time_id === id), teeTimesRef.current.find((t) => t.id === id)?.max_spots); return [id, { spots: f.spots, waiting: f.waiting.length }]; })));
    });
    return () => { gone = true; };
  }, [countIds]);
  const teeTimesRef = React.useRef<TeeTimeLite[]>([]); teeTimesRef.current = teeTimes;
  const [fields, setFields] = useState<Record<string, SessionField>>({});   // by session id
  const [plans, setPlans] = useState<Record<string, PairingsPlan>>({});     // 212.178: the captains' pairings, by session id
  // 212.186: planned-match changes (0261 'matches_adjusted'), by session id, newest first — shown under the session
  const [adjustments, setAdjustments] = useState<Record<string, { old_count: number; new_count: number; reason: string | null; created_at: string }[]>>({});
  const [captainBusy, setCaptainBusy] = useState(false);                     // 212.180: one captain change at a time
  const [pointsPerMatch, setPointsPerMatch] = useState("1");
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // 212.207: everything is read before anything on screen changes. A failed read of the tee times, the answers or the captains'
  // matchups used to show them as empty, and a game made then left the captains' matchups out.
  const ls = useLoad(), runLoad = ls.run;
  const load = useCallback(async () => {
    setErr(null);
    await runLoad(competitionId, async () => {
      const [comp, rosterRows, sRows] = await mustAll([
        supabase.from("competitions").select("*").eq("id", competitionId).maybeSingle(),
        // bounded: one Cup's players
        supabase.from("competition_players").select("*").eq("competition_id", competitionId).order("display_name"),
        // bounded: one Cup's sessions
        supabase.from("competition_sessions").select("*").eq("competition_id", competitionId).order("session_order"),
      ]);
      if (!comp) return () => { setCompetition(null); setRoster([]); setSessions([]); setErr("This Ryder Cup no longer exists."); };
      const rawSessions = (sRows || []) as CompetitionSession[], cupRoster = (rosterRows || []) as CompetitionPlayer[];
      // 212.221: this Cup's upcoming tee times (to make a session from) and each linked session's field; 212.178: the captains' plans
      const linkedIds = rawSessions.map((x) => x.tee_time_id).filter((x): x is string => !!x), planIds = rawSessions.filter((x) => !x.game_id).map((x) => x.id), ids = rawSessions.map((s) => s.game_id).filter((x): x is string => !!x);
      const TT = "id, seq, title, course, play_date, tee_off_times, competition_id, status, max_spots, game_id";
      const none = Promise.resolve({ data: [] as any[], error: null });
      const [coming, linkedTts, rs, pl, ev, games, players, altScores, postedAll] = await Promise.all([
        must(supabase.from("tee_times").select(TT).eq("competition_id", competitionId).neq("status", "cancelled").gte("play_date", new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10)).order("play_date")),   // bounded: a Cup's upcoming tee times
        must(linkedIds.length ? supabase.from("tee_times").select(TT).in("id", linkedIds) : none),   // the sessions' own tee times, whatever their date
        must(linkedIds.length ? supabase.from("tee_time_rsvps").select("id, tee_time_id, user_id, choice, guest_names, signup_order").in("tee_time_id", linkedIds) : none),   // bounded: a Cup's sessions' RSVPs
        must(planIds.length ? supabase.from("competition_session_pairings").select("session_id, matches, play_along, absent, a_confirmed_at, b_confirmed_at, row_count").in("session_id", planIds) : none),   // bounded: a Cup's sessions
        must(supabase.from("competition_schedule_events").select("session_id, old_count, new_count, reason, created_at").eq("competition_id", competitionId).eq("action", "matches_adjusted").order("created_at", { ascending: false }).limit(200)),   // bounded: a Cup's own log
        // 210.4: every row, paged and in id batches (a request stops at 1,000 rows) — the pattern 210.0 copied.
        ids.length ? fetchAllIn<Game>(supabase, "games", "id", ids) : [], ids.length ? fetchAllIn<Player>(supabase, "game_players", "game_id", ids) : [],
        ids.length ? fetchAllIn<AltShotScoreRow>(supabase, "game_alt_shot_scores", "game_id", ids) : [], ids.length ? fetchAllIn<{ game_id: string; deleted_at: string | null }>(supabase, "rounds", "game_id", ids) : [],
      ]);
      const postedRounds = postedAll.filter((r) => r.deleted_at == null);
      const list = [...((coming || []) as TeeTimeLite[]), ...((linkedTts || []) as TeeTimeLite[]).filter((t) => !((coming || []) as TeeTimeLite[]).some((c) => c.id === t.id))];
      const next: Record<string, SessionField> = {};
      for (const sess of rawSessions) if (sess.tee_time_id) next[sess.id] = sessionField(cupRoster, ((rs || []) as (FieldRsvp & { tee_time_id: string })[]).filter((r) => r.tee_time_id === sess.tee_time_id), list.find((t) => t.id === sess.tee_time_id) || null);
      const by: Record<string, { old_count: number; new_count: number; reason: string | null; created_at: string }[]> = {};
      for (const r of (ev || []) as any[]) if (r.session_id) (by[r.session_id] ??= []).push({ old_count: Number(r.old_count), new_count: Number(r.new_count), reason: r.reason ?? null, created_at: String(r.created_at) });
      return () => {
        setTeeTimes(list); setFields(next); setAdjustments(by);
        setPlans(Object.fromEntries(((pl || []) as any[]).map((r) => [r.session_id, { matches: Array.isArray(r.matches) ? r.matches : [], play_along: Array.isArray(r.play_along) ? r.play_along : [], absent: Array.isArray(r.absent) ? r.absent : [], a_confirmed_at: r.a_confirmed_at ?? null, b_confirmed_at: r.b_confirmed_at ?? null, row_count: r.row_count ?? null }])));
        setCompetition(comp as Competition); setRoster(cupRoster);
        setSessions(rawSessions.map((s) => {
          const game = games.find((g) => g.id === s.game_id) || null;
          const gp = game ? players.filter((p) => p.game_id === game.id) : [];
          const as = game ? altScores.filter((a) => a.game_id === game.id) : [];
          return { ...s, game, players: gp, altScores: as, postedRoundCount: game ? postedRounds.filter((r) => r.game_id === game.id).length : 0, score: game ? scoreCompetitionGame(game, gp, as, Number(s.points_per_match || 1)) : { projectedA: 0, projectedB: 0, decidedA: 0, decidedB: 0, matchCount: 0, decidedCount: 0, matches: [] } };
        }));
      };
    });
  }, [competitionId, runLoad]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = window.setInterval(() => { void load(); }, 15000);
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [load]);

  const total = useMemo(() => combineCompetitionScores((sessions || []).map((s) => s.score)), [sessions]);
  const schedule = useMemo(() => competitionSchedule((sessions || []).map((s) => ({ ...s, void_match_count: s.score.voidCount ?? 0 })), competition?.tie_rule || "shared"), [sessions, competition?.tie_rule]);
  if (!competition) return <div><button onClick={onBack} style={{ ...btn(false), marginBottom: 12 }}>‹ Ryder Cup</button>{ls.failed ? <LoadNotice state={ls} what="this Ryder Cup" onRetry={load} /> : <div style={{ color: err ? C.overRedDark : C.sage }}>{err || "Loading…"}</div>}</div>;
  const manage = canManage || competition.created_by === user.id;
  const aColor = teamAccent(competition.team_a_name, 0), bColor = teamAccent(competition.team_b_name, 1);

  // 212.200: what the session being added is worth — everyone on the teams who hasn't said Out; once it is set up, its own count
  const formWorth = (() => {
    const editing = sessions?.find((x) => x.id === editingSessionId), out = new Set(teeTimeId ? teeOut[teeTimeId] ?? [] : editing ? plans[editing.id]?.absent ?? [] : []);
    const n = (k: "A" | "B") => roster.filter((p) => p.team_key === k && !out.has(p.user_id)).length;
    const a = n("A"), b = n("B"), w = fieldWorth(format, a, b, format === "scramble" || format === "lowdown" ? scrambleSize : null), kept = editing && editing.format === format ? plans[editing.id]?.row_count : null;
    if (editing?.game_id) return { a, b, rows: editing.planned_match_count / matchesEach(format), matches: editing.planned_match_count };
    return kept ? { a, b, rows: kept, matches: kept * matchesEach(format) } : { a, b, ...w };
  })();

  const savePlannedSession = async () => {
    const order = (sessions?.reduce((m, s) => Math.max(m, s.session_order), 0) || 0) + 1;
    const points = Number(pointsPerMatch), count = formWorth.matches;
    if (count < 1) { setErr("Add players to both teams first, so the session has matches to play for."); return; }
    if (count > 100) { setErr("That makes more than 100 matches. A Colosseum goes up to 10 v 10."); return; }
    if (!Number.isFinite(points) || points <= 0 || points > 10) { setErr("Points per match must be greater than 0 and no more than 10."); return; }
    setScheduleBusy(true); setErr(null);
    // 212.217 (owner, Dec 31): a club tee time picked here becomes the Cup's own (0274) — asked first, naming who comes off
    const picked = teeTimes.find((t) => t.id === teeTimeId);
    const before = sessions?.find((x) => x.id === editingSessionId);
    if (picked && !picked.competition_id && (before?.tee_time_id !== picked.id || !before.game_id)) {   // one picked before 212.217 too, until it has a game
      try { if (!(await askConfirm(await readCupTeeTimeQuestion(supabase, { teeTimeId: picked.id, cupId: competition.id, groupId: competition.group_id, me: user.id })))) { setScheduleBusy(false); return; } }
      catch (e) { setScheduleBusy(false); setErr(failureMessage("Couldn't read that tee time's sign-ups", e as Error)); return; }
    }
    const values = {
      name: sessionName.trim() || competitionFormatLabel(format), format, play_date: playDate,
      points_per_match: points, planned_match_count: count,
      scramble_team_size: format === "scramble" || format === "lowdown" ? scrambleSize : null,   // 212.3 (0212); 212.141: a Lowdown session's team size
      lowdown_count: format === "lowdown" ? Math.min(lowdownCount, scrambleSize) : null,   // 212.141 (0244)
      tee_time_id: teeTimeId || null,   // 212.177 (0258)
    };
    const { error } = editingSessionId
      ? await hit(supabase.from("competition_sessions").update(values, { count: "exact" }).eq("id", editingSessionId).eq("competition_id", competition.id))
      : await supabase.from("competition_sessions").insert({ competition_id: competition.id, session_order: order, ...values });
    setScheduleBusy(false);
    if (error) { setErr(error.message); return; }
    setAdding(false); setEditingSessionId(null); setTeeTimeId(""); await load();
  };

  // 212.195: the two sides of a Colosseum session (its label on the card), read back from its match count with its field (or the roster) as the guide
  const colosseumSidesOf = (s: { id: string; planned_match_count: number }) => { const f = fields[s.id]; return cupColosseumSides(Number(s.planned_match_count), f ? f.inA.length : roster.filter((p) => p.team_key === "A").length, f ? f.inB.length : roster.filter((p) => p.team_key === "B").length); };
  const editPlannedSession = (session: CompetitionSession) => {
    setTeeTimeId(session.tee_time_id || "");
    setSessionName(session.name); setFormat(session.format); setPlayDate(session.play_date); setScrambleSize(((session.scramble_team_size ?? 2) as 2 | 3 | 4)); setLowdownCount(((session.lowdown_count ?? 1) as 1 | 2 | 3 | 4));
    setPointsPerMatch(String(session.points_per_match));
    setEditingSessionId(session.id); setAdding(true); setErr(null);
  };

  // 212.177 (0258): one captain per team — clearing the current one first, since the index allows only one
  const setCaptain = async (p: CompetitionPlayer) => {
    if (captainBusy) return;
    setCaptainBusy(true); setErr(null);
    try {
    // clear the team's captain, then set — the second write is retried on the first's failure so a team is never left captain-less by mistake
    // zero rows: a team with no captain yet
    const r1 = await supabase.from("competition_players").update({ is_captain: false }).eq("competition_id", competition.id).eq("team_key", p.team_key);
    if (r1.error) { setErr(r1.error.message); return; }
    if (!p.is_captain) {
      const { error } = await hit(supabase.from("competition_players").update({ is_captain: true }, { count: "exact" }).eq("competition_id", competition.id).eq("user_id", p.user_id));
      if (error) { setErr(`${error.message} — ${p.team_key === "A" ? competition.team_a_name : competition.team_b_name} has no captain now; tap again.`); await load(); return; }
    }
    await load();
    } finally { setCaptainBusy(false); }
  };

  // 212.178: the captains' pairings — RPCs do the checking (own side, roster, field, frozen once the game exists)
  const rpcOrThrow = async (name: string, args: Record<string, unknown>) => { const { error } = await supabase.rpc(name, args); if (error) throw new Error(error.message); await load(); };
  const iAmCaptain = (side: "A" | "B") => roster.some((p) => p.user_id === user.id && p.team_key === side && p.is_captain);

  const createSessionGame = (session: CompetitionSession) => {
    if (ls.failed) { notifyError("The Ryder Cup couldn't be refreshed. Tap Try again first."); return; }   // an old field or old matchups would seed the game
    const participantTeams: Record<string, "A" | "B"> = Object.fromEntries(roster.map((p) => [p.user_id, p.team_key]));
    // 212.177: a session from a tee time is seeded with its FIELD (whoever is in), not the whole roster
    const field = session.tee_time_id ? fields[session.id] : null;
    const tt = session.tee_time_id ? teeTimes.find((t) => t.id === session.tee_time_id) || null : null;
    const absent = new Set(session.tee_time_id ? [] : (plans[session.id]?.absent ?? []));   // 212.187: no tee time → the captains' IN THIS ROUND list
    const inA = (field ? field.inA : roster.filter((p) => p.team_key === "A")).map((p) => p.user_id).filter((id) => !absent.has(id)), inB = (field ? field.inB : roster.filter((p) => p.team_key === "B")).map((p) => p.user_id).filter((id) => !absent.has(id));
    // 212.178: the captains' plan becomes the line-up. 212.186: whoever plays along or sits out is IN the game, playing
    // along — on the course on their own card, in no match (Create Game lists them ticked "Along")
    const plan = plans[session.id];
    const lineup = plan && plan.matches.some((m) => m.a.length && m.b.length) ? planToLineup(plan, session.format, inA, inB) : null;
    const members = [...inA, ...inB];
    // 212.200: a matchup with one side in it is finished or removed, never dropped by accident
    const wl = waitingInMatches(plan?.matches, field?.place.keys() ?? []);   // 212.206: the server refuses the captain's Confirm too
    if (wl.length) { const nm = rosterNames(roster); setErr(`${session.name}: ${waitingSentence(wl, (id) => nm[id] || "A player", session.format === "trifecta" ? "group" : "match")} Pick someone else, or make room on the tee time.`); return; }
    const half = halfFilled(plan);
    if (half.length) { setErr(`${session.name}: ${session.format === "trifecta" ? "group" : "match"} ${half.join(" and ")} has only one side. Finish it or remove it.`); return; }
    if (lineup) {
      // an incomplete plan would leave players out of the matches: say who, and ask
      const check = checkPlan(plan, session.format, inA, inB, rosterNames(roster), session.scramble_team_size);
      if (!check.ok) {
        const nm = rosterNames(roster);
        const msg = [`The pairings aren't finished: ${check.problems.join(" ")}`, lineup.exclude.length ? `Playing along, in no match: ${lineup.exclude.map((id) => nm[id] || "a player").join(", ")}.` : "", "Set up the game with the pairings as they are?"].filter(Boolean).join("\n\n");
        return void askConfirm(msg).then((yes) => { if (yes) go(); });
      }
    }
    const comp = competition;
    function go() { onCreateGame({
      teeTimeId: session.tee_time_id || undefined,
      lineup: lineup ?? undefined,
      playDate: session.play_date, course: tt?.course ?? null, memberIds: members, rosterIds: roster.map((p) => p.user_id), outIds: field?.saidOut ?? [], guests: [],
      name: `${comp.name} · ${session.name}`,
      gameType: session.format,
      teamNames: { A: comp.team_a_name, B: comp.team_b_name },
      participantTeams,
      competitionSession: { sessionId: session.id, competitionId: comp.id, name: session.name, sessionOrder: session.session_order, format: session.format, scrambleTeamSize: session.format === "scramble" || session.format === "lowdown" ? (session.scramble_team_size ?? 2) : undefined, lowdownCount: session.format === "lowdown" ? (session.lowdown_count ?? 1) : undefined, playDate: session.play_date, pointsPerMatch: Number(session.points_per_match), plannedMatchCount: Number(session.planned_match_count || 0), cupTotalPoints: schedule.totalPoints },
    }); }
    go();
  };

  const lockSchedule = async () => {
    if (!(await askConfirm(`Lock ${sessions?.length || 0} sessions worth ${fmtCompetitionPoints(schedule.totalPoints)} total points? Session scoring cannot change unless the schedule is explicitly reopened.`))) return;
    setScheduleBusy(true); setErr(null);
    const { error } = await supabase.rpc("lock_competition_schedule", { p_competition: competition.id });
    setScheduleBusy(false); if (error) { setErr(error.message); return; }
    // 212.199: locking a Cup that has been played out finishes it — tell its players (the server decides whether it is final)
    if (cupState({ ...competition, schedule_status: "locked" }, (sessions || []) as CupSession[]).state === "final") await announce("cup", competition.id);   // 212.207: a failure shows on this page, with Send again
    await load();
  };

  const reopenSchedule = async () => {
    const reason = (await askText("Why is the locked Ryder Cup schedule being changed?"))?.trim();
    if (!reason) return;
    setScheduleBusy(true); setErr(null);
    const { error } = await supabase.rpc("reopen_competition_schedule", { p_competition: competition.id, p_reason: reason });
    setScheduleBusy(false); if (error) { setErr(error.message); return; } await load();
  };

  // Organizer or system admin: mint / revoke the Cup's public live link. Goes through the same kind
  // of gated SECURITY DEFINER function the game link uses, so competitions stays private (0152).
  const setCupShare = async (on: boolean) => {
    const { data, error } = await supabase.rpc("set_competition_share", { p_competition: competition.id, p_on: on });
    // THROW so ShareControl can show the reason next to the button (188.2). 212.209: the answer can be lost after the change
    // landed, so ask what is really there first, and say it in plain words, as a game's link does (212.207).
    if (error) {
      const { data: real, error: readErr } = await supabase.from("competitions").select("share_token, share_slug").eq("id", competition.id).maybeSingle();
      const now = real as { share_token: string | null; share_slug: string | null } | null;
      if (readErr || !now) throw new Error(on ? "Couldn't turn the link on. Check your connection and try again." : "Couldn't confirm the link is off, so anyone who has it may still open it. Check your connection and try again.");
      setCompetition({ ...competition, share_token: now.share_token ?? null, share_slug: now.share_slug ?? null });
      if (!!now.share_token !== on) throw new Error(on ? "The link is still off. Try again." : "The link is still on, and anyone who has it can open it. Try again.");
      return;
    }
    let slug: string | null = null;
    if (on) { const c2 = await quiet(supabase.from("competitions").select("share_slug").eq("id", competition.id).maybeSingle(), "the short link; the long one works"); slug = (c2?.data as any)?.share_slug ?? null; }
    setCompetition({ ...competition, share_token: (data as string | null) ?? null, share_slug: slug });
  };

  const changeTieRule = async (tieRule: Competition["tie_rule"]) => {
    setScheduleBusy(true); setErr(null);
    const { error } = await hit(supabase.from("competitions").update({ tie_rule: tieRule }, { count: "exact" }).eq("id", competition.id));
    setScheduleBusy(false); if (error) { setErr(error.message); return; } await load();
  };

  const renameCompetition = async () => {
    const nextName = (await askText("Rename this Ryder Cup", competition.name))?.trim();
    if (!nextName || nextName === competition.name) return;
    if (nextName.length > 120) { setErr("Ryder Cup title must be 120 characters or fewer."); return; }
    setLifecycleBusy(true); setErr(null);
    const { error } = await supabase.rpc("rename_team_competition", {
      p_competition: competition.id,
      p_name: nextName,
    });
    setLifecycleBusy(false);
    if (error) { setErr(failureMessage("Couldn't rename this Ryder Cup", error)); return; }
    await load();
  };

  const deleteCompetition = async () => {
    const linked = (sessions || []).filter((s) => !!s.game_id);
    const altShot = linked.filter((s) => s.format === "alt_shot").length;
    const ownBall = linked.length - altShot;
    const message = [
      `Delete "${competition.name}" and its ${linked.length} linked game${linked.length === 1 ? "" : "s"}?`,
      ownBall ? "Personal rounds from Four-Ball and Singles will remain in each player's history." : "",
      altShot ? "Posted Alternate Shot rounds will also be deleted because they are shared-ball scores." : "",
      "The Ryder Cup, sessions, games and match scores cannot be recovered.",
    ].filter(Boolean).join("\n\n");
    if (!(await askConfirm(message))) return;

    setLifecycleBusy(true); setErr(null);
    // bounded: returns the one deleted Cup's summary
    const { error } = await supabase.rpc("delete_team_competition", {
      p_competition: competition.id,
    });
    setLifecycleBusy(false);
    if (error) { setErr(failureMessage("Couldn't delete this Ryder Cup", error)); return; }

    const active = loadActiveGame();
    linked.forEach((session) => {
      if (session.game_id) clearAllGameScores(session.game_id);
    });
    if (active && linked.some((session) => session.game_id === active.gameId)) clearActiveGame();
    onDeleted();
  };

  const locked = competition.schedule_status === "locked";
  const containsCompletedGame = competition.status === "complete" || (sessions || []).some((s) => s.game?.status === "ended" || s.postedRoundCount > 0);
  const canDeleteCompetition = manage && (!containsCompletedGame || isSystemAdmin);
  const editingSession = sessions?.find((s) => s.id === editingSessionId) || null;
  const plannedMatchCount = (sessions || []).reduce((sum, s) => sum + matchesInPlay({ planned_match_count: s.planned_match_count, void_match_count: s.score.voidCount }), 0);
  // 212.199: the Cup's ending and its report — lib/cup-report
  const cup = cupState(competition, (sessions || []) as CupSession[]), final = cup.state === "final";
  const report = cupReport((sessions || []) as CupSession[], roster);
  const outcome = competitionOutcome(total.decidedA, total.decidedB, schedule, competition.tie_rule);
  const clinched: "A" | "B" | null = locked && outcome.teamA.clinched ? "A" : locked && outcome.teamB.clinched ? "B" : null;
  const cupShared = locked && competition.tie_rule === "shared" && outcome.remainingPoints < 1e-9 && Math.abs(total.decidedA - total.decidedB) < 1e-9;
  const pathText = (name: string, path: typeof outcome.teamA, target: number) => {
    if (path.canWin) {
      const action = target <= schedule.totalPoints / 2 + 1e-9 ? "retain the Ryder Cup" : "win the Ryder Cup";
      return `${name} needs ${fmtCompetitionPoints(path.pointsNeeded)} ${path.pointsNeeded <= 1 + 1e-9 ? "point" : "points"} to ${action}`;
    }
    if (path.canShare) {
      const mustTakeAll = Math.abs(path.maxPoints - schedule.totalPoints / 2) < 1e-9;
      return mustTakeAll
        ? `${name} must take all ${fmtCompetitionPoints(outcome.remainingPoints)} remaining points to share the Ryder Cup`
        : `${name} can still share the Ryder Cup`;
    }
    return `${name} cannot win or share the Ryder Cup`;
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button onClick={onBack} style={{ ...btn(false), padding: "8px 12px" }}>‹ Ryder Cup</button>
        <div style={{ flex: 1 }} />
        <span style={{ color: locked ? "#5BD08A" : C.gold, fontSize: 11 }}>{locked ? "● Schedule locked" : "● Schedule draft"}</span>
        <button onClick={() => { void load(); }} style={{ ...btn(false), padding: "8px 12px", fontSize: 12 }}>↻ Refresh</button>
      </div>
      <LoadNotice state={ls} what="this Ryder Cup" extra="You can’t set up a session or its game until it reloads." onRetry={load} />
      {final ? <UnsentNotice kind="cup" id={competition.id} /> : null}
      <div style={{ marginTop: 12, background: C.green, borderRadius: 14, padding: 16, border: `1px solid ${C.borderGreen}` }}>
        <div style={{ color: C.sage, fontSize: 11, letterSpacing: 2, fontWeight: 800 }}>TEAM COMPETITION · {final ? "FINAL SCORE" : "LIVE SCORE"}</div>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginTop: 4 }}>
          <div style={{ minWidth: 0, flex: 1, color: C.cream, fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 800, overflowWrap: "anywhere" }}>{competition.name}</div>
          {manage ? <button disabled={lifecycleBusy} onClick={() => { void renameCompetition(); }} style={{ ...btn(false), flexShrink: 0, padding: "8px 12px", fontSize: 11, opacity: lifecycleBusy ? .6 : 1 }}>Edit title</button> : null}
        </div>
        {final ? <CupFinalBanner st={cup} top={report.top} /> : null}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 32px minmax(0,1fr)", alignItems: "center", marginTop: 14 }}>
          <div style={{ textAlign: "center" }}><div style={{ color: aColor, fontSize: 15, fontWeight: 800 }}>{competition.team_a_name}</div><div style={{ color: total.projectedA >= total.projectedB ? "#FFE08A" : C.cream, fontFamily: "Georgia, serif", fontSize: 40, fontWeight: 800 }}>{fmtCompetitionPoints(final ? total.decidedA : total.projectedA)}</div></div>
          <div style={{ textAlign: "center", color: C.sage, fontSize: 18 }}>–</div>
          <div style={{ textAlign: "center" }}><div style={{ color: bColor, fontSize: 15, fontWeight: 800 }}>{competition.team_b_name}</div><div style={{ color: total.projectedB >= total.projectedA ? "#FFE08A" : C.cream, fontFamily: "Georgia, serif", fontSize: 40, fontWeight: 800 }}>{fmtCompetitionPoints(final ? total.decidedB : total.projectedB)}</div></div>
        </div>
        {final ? null : <div style={{ color: C.sage, fontSize: 11, textAlign: "center", marginTop: 7 }}>
          Live projection · {fmtCompetitionPoints(total.decidedA)}–{fmtCompetitionPoints(total.decidedB)} secured · {total.decidedCount}/{locked ? plannedMatchCount : total.matchCount} matches final
        </div>}
        {cup.state === "to_lock" ? <div data-cup-to-lock style={{ marginTop: 12, border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", color: C.cream, fontSize: 13, lineHeight: 1.45, textAlign: "center" }}>Every session has been played. {manage ? "Lock the schedule under Sessions to make the result final." : "The organizer locks the schedule to make the result final."}</div>
        : final ? null : locked ? <div style={{ marginTop: 12, borderTop: `1px solid ${C.borderGreen}`, paddingTop: 10, textAlign: "center" }}>
          <div style={{ color: C.cream, fontSize: 12, fontWeight: 800 }}>
            {cupShared
              ? "The Ryder Cup is shared"
              : clinched
                ? <><div data-cup-clinched style={{ fontFamily: "Georgia, serif", fontSize: 20 }}>{clinched === "A" ? competition.team_a_name : competition.team_b_name} has {Math.abs((clinched === "A" ? total.decidedA : total.decidedB) * 2 - schedule.totalPoints) < 1e-9 ? "retained" : "won"} the Cup</div><div style={{ color: C.sage, fontSize: 12, fontWeight: 500, marginTop: 4 }}>{fmtCompetitionPoints(outcome.remainingPoints)} point{outcome.remainingPoints === 1 ? "" : "s"} still to play · final after the last session</div></>
                : <><div>{pathText(competition.team_a_name, outcome.teamA, schedule.teamATarget)}</div><div style={{ marginTop: 3 }}>{pathText(competition.team_b_name, outcome.teamB, schedule.teamBTarget)}</div></>}
          </div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 3 }}>{fmtCompetitionPoints(schedule.totalPoints)} scheduled points · {competition.tie_rule === "shared" ? "a level finish shares the Ryder Cup" : `${competition.tie_rule === "team_a_retains" ? competition.team_a_name : competition.team_b_name} retains on a tie`}</div>
        </div> : <div style={{ marginTop: 12, background: "rgba(201,162,39,.12)", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", color: C.cream, fontSize: 11.5, lineHeight: 1.4 }}>
          Schedule is not locked. Current games can be scored, but BNN will not declare a Ryder Cup winner until the points denominator is confirmed.
        </div>}
      </div>

      {report.decided ? <><Eyebrow>RYDER CUP REPORT</Eyebrow><CupReport report={report} a={{ name: competition.team_a_name, color: aColor }} b={{ name: competition.team_b_name, color: bColor }} roster={roster} meId={user.id} /></> : null}

      <Eyebrow>TEAMS</Eyebrow>
      {/* 212.180 (owner): the two teams stack on a phone (side by side only when there is room), names never clip, and
          the captain is one select per team instead of a pill against every name */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
        {(["A", "B"] as const).map((key, idx) => {
          const team = roster.filter((p) => p.team_key === key);
          const captain = team.find((p) => p.is_captain) || null;
          return (
            <div key={key} data-team-card={key} style={{ background: C.greenLight, borderRadius: 12, padding: 12, minWidth: 0 }}>
              <div style={{ color: idx === 0 ? aColor : bColor, fontSize: 13, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{key === "A" ? competition.team_a_name : competition.team_b_name} · {team.length}</div>
              <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
                {team.map((p) => (
                  <div key={p.user_id} style={{ display: "flex", alignItems: "center", gap: 7, color: C.cream, fontSize: 13, minWidth: 0 }}>
                    <Avatar src={p.avatar_url} name={p.display_name} size={22} />
                    <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.display_name}</span>
                    {p.is_captain ? <span data-captain={p.user_id} title="Captain" aria-label="Captain" style={{ color: C.gold, fontSize: 11, fontWeight: 800, flex: "none" }}>CAPTAIN</span> : null}
                  </div>
                ))}
                {team.length === 0 && <div style={{ color: C.sage, fontSize: 12 }}>Nobody yet.</div>}
              </div>
              {manage && team.length > 0 && (
                <label style={{ display: "block", marginTop: 10, color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>CAPTAIN
                  <select data-set-captain={key} disabled={captainBusy} aria-label={`${key === "A" ? competition.team_a_name : competition.team_b_name} captain`} value={captain?.user_id || ""} onChange={(e) => { const p = team.find((x) => x.user_id === e.target.value); if (p) void setCaptain(p); else if (captain) void setCaptain(captain); }}
                    style={{ ...inputStyle, width: "100%", marginTop: 4, fontSize: 13, minHeight: 44 }}>
                    <option value="">— none yet —</option>
                    {[...team].sort((a, b) => a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" })).map((p) => <option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}
                  </select>
                </label>
              )}
            </div>
          );
        })}
      </div>


      {manage && (
        <ShareControl
          onShare={setCupShare}
          token={competition.share_slug ?? competition.share_token ?? null}
          path="live/cup"
          title={"\u26f3 Ryder Cup live link"}
          blurb={"One public page for the whole Cup \u2014 standings, every session and its matches, no login needed. Anyone with the link can follow along but cannot change anything. Stays live for 3 days after the Cup is completed."}
        />
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 22, marginBottom: 12 }}><Eyebrow style={{ marginTop: 0, marginBottom: 0 }}>SESSIONS</Eyebrow><div style={{ flex: 1 }} />{manage && !locked ? <button onClick={() => { setAdding((v) => !v); setEditingSessionId(null); }} style={{ ...btn(false), fontSize: 12, padding: "8px 12px", flexShrink: 0 }}>{adding ? "Cancel" : "＋ Add session"}</button> : null}</div>
      <div style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginBottom: 10, border: `1px solid ${locked ? "#5BD08A" : C.gold}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><div style={{ flex: 1 }}><div style={{ color: C.cream, fontWeight: 800, fontSize: 13 }}>{locked ? "Ryder Cup scoring contract" : "Build the Ryder Cup scoring contract"}</div><div style={{ color: C.sage, fontSize: 11, marginTop: 3 }}>{sessions?.length || 0} sessions · {plannedMatchCount} matches · {fmtCompetitionPoints(schedule.totalPoints)} total points</div></div>{manage ? <button disabled={scheduleBusy || (!locked && !sessions?.length)} onClick={locked ? reopenSchedule : lockSchedule} style={{ ...btn(!locked), fontSize: 11, padding: "8px 12px", opacity: scheduleBusy ? .6 : 1 }}>{locked ? "Reopen schedule" : "Review & lock"}</button> : null}</div>
        <label style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 800, marginTop: 10 }}>IF THE RYDER CUP FINISHES LEVEL<select disabled={locked || !manage || scheduleBusy} value={competition.tie_rule} onChange={(e) => void changeTieRule(e.target.value as Competition["tie_rule"])} style={{ ...inputStyle, marginTop: 5, width: "100%", fontSize: 12 }}><option value="shared">The Ryder Cup is shared</option><option value="team_a_retains">{competition.team_a_name} retains the Ryder Cup</option><option value="team_b_retains">{competition.team_b_name} retains the Ryder Cup</option></select></label>
      </div>
      {adding ? <div style={{ background: C.greenLight, borderRadius: 14, padding: 14, marginBottom: 12 }}>
        {(() => {
          // 212.221: this Cup's own tee times only, still to be played (lib/cup-tee-time)
          const taken = new Set((sessions || []).filter((x) => x.id !== editingSessionId).map((x) => x.tee_time_id).filter((x): x is string => !!x));
          const choices = sessionTeeTimes(teeTimes, { cupId: competition.id, taken, keep: editingSession?.tee_time_id, today: todayLocalStr() });
          if (!choices.length) return null;
          return <div style={{ marginBottom: 12 }}>
            <label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>FROM A TEE TIME</label>
            {/* 212.224 (owner, Jan 1; mockup B): the day, the first tee, the course, how many are playing, and the title he typed */}
            <div data-session-tee-time><PickRows label="From a tee time" disabled={!!editingSession?.game_id} value={teeTimeId} onPick={(id) => { setTeeTimeId(id); const t = choices.find((x) => x.id === id); if (t) { setPlayDate(t.play_date); if (!editingSessionId) setSessionName(t.title?.trim() || `${t.course || "Round"} · ${formatDate(t.play_date)}`); } }}
              rows={[...[...choices].sort(byTeeOff).map((t) => { const f = signed?.[t.id]; return { id: t.id, title: dayAndFirst(t),
                line: [t.course || "Course not set", f ? `${f.spots}${t.max_spots != null ? ` of ${t.max_spots}` : ""} playing${f.waiting ? ` · ${f.waiting} on the waitlist` : ""}` : null].filter(Boolean).join(" · "), note: [t.title?.trim(), `#${t.seq ?? "—"}`].filter(Boolean).join(" · ") }; }),
                { id: "", title: "Not from a tee time", line: "The whole roster plays" }]} /></div>
            <div style={{ color: C.sage, fontSize: 11, lineHeight: 1.45, marginTop: 5 }}>The session&apos;s field is whoever signs up on the tee time; the game is set up with them, not the whole roster.</div>
          </div>;
        })()}
        <label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>SESSION NAME</label><input value={sessionName} onChange={(e) => setSessionName(e.target.value)} style={{ ...inputStyle, marginTop: 6 }} />
        <label style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 800, marginTop: 12 }}>FORMAT</label>
        <select disabled={!!editingSession?.game_id} value={format} onChange={(e) => { const f = e.target.value as CompetitionSession["format"]; setFormat(f); if (f === "colosseum" && !editingSessionId) setPointsPerMatch("0.25"); else if (format === "colosseum" && !editingSessionId) setPointsPerMatch("1"); }} style={{ ...inputStyle, marginTop: 6, opacity: editingSession?.game_id ? .65 : 1 }}><option value="fourball">Four-Ball</option><option value="alt_shot">Alternate Shot</option><option value="match">Singles</option><option value="trifecta">Trifecta</option><option value="scramble">Scramble</option><option value="colosseum">Colosseum</option><option value="lowdown">Lowdown</option></select>
        {format === "colosseum" ? <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Everyone on one side plays everyone on the other, off the cards they already keep — 6 v 6 is 36 matches, and uneven sides are fine (5 v 4 is 20). Net v net on each player&apos;s own strokes. Points each is per match: at ¼ a match a 6-a-side session is worth 9 points.</div> : null}
        {format === "scramble" ? (
          <div style={{ marginTop: 12 }}>
            <label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>PLAYERS PER TEAM</label>
            <select disabled={!!editingSession?.game_id} aria-label="Players per team" value={scrambleSize} onChange={(e) => setScrambleSize(Number(e.target.value) as 2 | 3 | 4)} style={{ ...inputStyle, marginTop: 6 }}>
              <option value={2}>2 v 2</option><option value={3}>3 v 3</option><option value={4}>4 v 4</option>
            </select>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Every match is one scramble team from each side, both with this many players — team v team, hole by hole, with team handicaps.{scrambleSize > 2 ? " Each team goes out in its own group and keeps its own score." : ""}</div>
          </div>
        ) : null}
        {format === "lowdown" ? (
          // 212.141: a Lowdown session — one team from each side per match, own ball, best N nets a hole
          <div data-session-lowdown style={{ marginTop: 12 }}>
            <label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>PLAYERS PER TEAM</label>
            <select disabled={!!editingSession?.game_id} aria-label="Players per team" value={scrambleSize} onChange={(e) => { const n = Number(e.target.value) as 2 | 3 | 4; setScrambleSize(n); if (lowdownCount > n) setLowdownCount(n as 1 | 2 | 3 | 4); }} style={{ ...inputStyle, marginTop: 6 }}>
              <option value={2}>2 v 2</option><option value={3}>3 v 3</option><option value={4}>4 v 4</option>
            </select>
            <label style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 800, marginTop: 12 }}>SCORES THAT COUNT</label>
            <select disabled={!!editingSession?.game_id} aria-label="Scores that count" value={lowdownCount} onChange={(e) => setLowdownCount(Number(e.target.value) as 1 | 2 | 3 | 4)} style={{ ...inputStyle, marginTop: 6 }}>
              {([1, 2, 3, 4] as const).filter((n) => n <= scrambleSize).map((n) => <option key={n} value={n}>{n === scrambleSize ? `All ${n}` : `Best ${n} of ${scrambleSize}`}</option>)}
            </select>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Every match is one Lowdown team from each side, both with this many players — everyone plays their own ball, and each hole goes to the lower total of the counted net scores.</div>
          </div>
        ) : null}
        <div style={{ marginTop: 12 }}><label style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>DATE</label><ShortDateInput value={playDate} onChange={setPlayDate} /></div>
        <label style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 800, marginTop: 12 }}>POINTS FOR EACH MATCH<input data-points-each inputMode="decimal" value={pointsPerMatch} onChange={(e) => setPointsPerMatch(e.target.value)} style={{ ...inputStyle, marginTop: 6 }} /></label>
        <div data-form-worth style={{ background: "#16503d", border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px", marginTop: 12 }}>
          <div style={{ color: "#E4CF86", fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>THIS SESSION IS WORTH</div>
          {formWorth.matches > 0 ? <>
            <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 28, fontWeight: 700, marginTop: 4 }}>{(() => { const p = formWorth.matches * Number(pointsPerMatch); return Number.isFinite(p) && p > 0 ? `${fmtCompetitionPoints(p)} ${p <= 1 ? "point" : "points"}` : "—"; })()}</div>
            <div style={{ color: C.cream, fontSize: 14, fontWeight: 700, lineHeight: 1.45, marginTop: 4 }}>{noSplit(`${formWorth.a} v ${formWorth.b} · ${format === "trifecta" ? `${formWorth.rows} ${formWorth.rows === 1 ? "group" : "groups"} · ` : ""}${formWorth.matches} ${formWorth.matches === 1 ? "match" : "matches"} × ${pointsPerMatch || "0"}`)}</div>
            <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>Worked out from the two teams{teeTimeId ? ", less anyone who has said they're out" : ""}. It follows the matchups as they are set, added or removed.</div>
          </> : <div style={{ color: C.cream, fontSize: 13, lineHeight: 1.45, marginTop: 4 }}>Add players to both teams first.</div>}
        </div>
        <div style={{ color: C.sage, fontSize: 11, lineHeight: 1.45, marginTop: 10 }}>A halved match splits its value equally. Save every planned session, review the total, then lock the schedule before play.</div>
        <button disabled={scheduleBusy} onClick={savePlannedSession} style={{ ...btn(true), width: "100%", marginTop: 12 }}>{scheduleBusy ? "Saving…" : editingSessionId ? "Save schedule changes" : "Add to Ryder Cup schedule"}</button>
      </div> : null}

      {sessions === null ? <div style={{ color: C.sage }}>Loading sessions…</div> : sessions.length === 0 ? <div style={{ background: C.greenLight, borderRadius: 12, padding: 18, color: C.sage, textAlign: "center" }}>No sessions yet. Add Four-Ball, Alternate Shot, Singles or Trifecta.</div> : sessions.map((s) => (
        <div key={s.id} style={{ width: "100%", boxSizing: "border-box", background: C.greenLight, borderRadius: 12, padding: "13px 16px", marginBottom: 9 }}>
          <button disabled={!s.game_id} onClick={() => s.game_id && onOpenGame(s.game_id)} style={{ width: "100%", background: "none", border: "none", padding: 0, textAlign: "left", cursor: s.game_id ? "pointer" : "default" }}><div style={{ display: "flex", alignItems: "center", gap: 10 }}><div style={{ flex: 1, minWidth: 0 }}><div style={{ color: C.cream, fontSize: 14, fontWeight: 800 }}>{s.name}</div><div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>{competitionFormatLabel(s.format)} · {formatDate(s.play_date)} · {s.format === "trifecta" ? `${s.planned_match_count / 3} foursomes · ` : s.format === "colosseum" ? `${cupColosseumSidesLabel(colosseumSidesOf(s))} · ` : ""}{s.planned_match_count} × {fmtCompetitionPoints(Number(s.points_per_match))} pt · {s.game?.status === "ended" ? <b style={{ color: C.gold }}>FINAL</b> : <>{s.score.decidedCount}/{s.planned_match_count} final</>}</div></div>{s.game_id ? <><div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, fontWeight: 800 }}><span style={{ color: aColor }}>{fmtCompetitionPoints(s.score.projectedA)}</span><span style={{ color: C.sage, margin: "0 6px" }}>–</span><span style={{ color: bColor }}>{fmtCompetitionPoints(s.score.projectedB)}</span></div><span style={{ color: C.gold, fontSize: 18 }}>›</span></> : null}</div></button>
          {/* 212.216 (owner, Dec 31: "only when relevant"): the sign-ups until there is a game, then which tee time it was, then nothing */}
          {s.tee_time_id && s.game_id ? (() => { const tt = teeTimes.find((t) => t.id === s.tee_time_id); return tt && s.game?.status !== "ended" ? <div data-session-tee-time style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>Tee time #{tt.seq ?? "—"}{tt.course ? ` · ${tt.course}` : ""}</div> : null; })() : null}
          {s.tee_time_id && !s.game_id ? (() => { const f = fields[s.id]; const tt = teeTimes.find((t) => t.id === s.tee_time_id); return <div data-session-field style={{ background: C.green, borderRadius: 10, padding: "8px 12px", marginTop: 9 }}>
            <div style={{ color: C.sage, fontSize: 11 }}>From tee time{tt ? ` #${tt.seq ?? "—"}${tt.course ? ` · ${tt.course}` : ""}${tt.max_spots != null ? ` · ${tt.max_spots} spots` : ""}` : ""}</div>
            {f ? <>
              <div style={{ color: C.cream, fontSize: 12, marginTop: 3 }}><b data-field-line style={{ display: "block", color: C.gold, fontSize: 15 }}>{f.inA.length + f.inB.length} playing{f.waiting.length ? ` · ${f.waiting.length} on the waitlist` : ` of ${roster.length}`}</b><span style={{ color: aColor, fontWeight: 800 }}>{competition.team_a_name} {f.inA.length}</span> · <span style={{ color: bColor, fontWeight: 800 }}>{competition.team_b_name} {f.inB.length}</span>{f.maybe.length ? ` · ${f.maybe.length} maybe` : ""}{f.spots > f.inA.length + f.inB.length ? ` · ${f.spots - f.inA.length - f.inB.length} other ${f.spots - f.inA.length - f.inB.length === 1 ? "spot" : "spots"} taken by guests or players outside the Cup` : ""}</div>
              {f.waiting.length ? <div data-field-waitlist style={{ borderTop: `1px solid ${C.borderGreen}`, marginTop: 10, paddingTop: 8 }}>
                <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>WAITLIST</div>
                {f.waiting.map((p) => <div key={p.user_id} style={{ display: "flex", justifyContent: "space-between", gap: 10, color: C.cream, fontSize: 14, marginTop: 6 }}><span><b>#{f.place.get(p.user_id)}</b> {p.display_name}</span><span style={{ color: p.team_key === "A" ? aColor : bColor, fontSize: 13, fontWeight: 700 }}>{p.team_key === "A" ? competition.team_a_name : competition.team_b_name}</span></div>)}
                <><div style={{ color: C.sage, fontSize: 13, lineHeight: 1.5, marginTop: 8 }}>They can’t be paired until there’s a spot. Add spots or move someone up on the tee time.</div>
                {onOpenTeeTime ? <button type="button" data-open-tee-time onClick={() => onOpenTeeTime(s.tee_time_id!)} style={{ ...btn(false), border: `1px solid ${C.sage}`, width: "100%", minHeight: 44, marginTop: 8, fontSize: 13 }}>Open tee time{tt?.seq != null ? ` #${tt.seq}` : ""}</button> : null}</>
              </div> : null}
              {f.out.length ? <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>Sitting out: {f.out.map((p) => p.display_name).join(", ")}</div> : null}
              {s.format !== "colosseum" && f.inA.length !== f.inB.length ? <div style={{ color: C.gold, fontSize: 11, marginTop: 2 }}>Uneven sides — the captains decide the odd match.</div> : null}
            </> : <div style={{ color: C.sage, fontSize: 11, marginTop: 3 }}>Sign-ups not loaded.</div>}
          </div>; })() : null}
          {!s.game_id && s.format !== "colosseum" && (manage || iAmCaptain("A") || iAmCaptain("B") || plans[s.id]) ? (() => {
            const f = s.tee_time_id ? fields[s.id] : null;
            const absent = new Set(s.tee_time_id ? [] : (plans[s.id]?.absent ?? []));   // 212.187
            const inA = (f ? f.inA : roster.filter((p) => p.team_key === "A")).map((p) => p.user_id).filter((id) => !absent.has(id)), inB = (f ? f.inB : roster.filter((p) => p.team_key === "B")).map((p) => p.user_id).filter((id) => !absent.has(id));
            return <PairingsPanel session={s} teamA={competition.team_a_name} teamB={competition.team_b_name} aColor={aColor} bColor={bColor} roster={roster} past={report.matches} inA={inA} inB={inB} plan={plans[s.id] ?? null} waitlist={f?.place} teeTimeSeq={f?.teeTime?.seq} onOpenTeeTime={onOpenTeeTime && s.tee_time_id ? () => onOpenTeeTime(s.tee_time_id!) : undefined}
              canEditA={manage || iAmCaptain("A")} canEditB={manage || iAmCaptain("B")} canPlayAlong={manage || iAmCaptain("A") || iAmCaptain("B")}
              onSetSide={(side, slots) => rpcOrThrow("set_session_pairings", { p_session: s.id, p_side: side, p_slots: slots })}
              onConfirm={(side, confirmed) => rpcOrThrow("confirm_session_pairings", { p_session: s.id, p_side: side, p_confirmed: confirmed })}
              onPlayAlong={(ids) => rpcOrThrow("set_session_play_along", { p_session: s.id, p_ids: ids })}
              canRemoveAny={manage}
              onRemove={(n, rows) => rpcOrThrow("remove_session_match", { p_session: s.id, p_n: n, p_rows: rows })}
              onRestore={async (rows: number, matches: PlanMatch[]) => {
                // Undo: the rows, then each side as it was. 212.206: without anybody who has no spot or is out by now — the server refuses them, which
                // left one side back and the other moved up, everybody facing somebody else
                const field = new Set([...inA, ...inB]), nm = rosterNames(roster), gone = [...new Set(matches.flatMap((m) => [...m.a, ...m.b]).filter((id) => !field.has(id) && !(plans[s.id]?.matches ?? []).some((m) => m.a.includes(id) || m.b.includes(id))))];
                matches = matches.map((m) => ({ ...m, a: m.a.filter((id) => !gone.includes(id)), b: m.b.filter((id) => !gone.includes(id)) }));
                for (const [name, args] of [["set_session_match_rows", { p_session: s.id, p_rows: rows }], ...(["A", "B"] as const).map((side) => ["set_session_pairings", { p_session: s.id, p_side: side, p_slots: matches.map((m) => ({ n: m.n, ids: side === "A" ? m.a : m.b })) }])] as [string, Record<string, unknown>][]) { const { error } = await supabase.rpc(name, args); if (error) { await load(); throw new Error(error.message); } }
                await load();
                return gone.length ? `The ${s.format === "trifecta" ? "group" : "match"} is back without ${gone.map((id) => nm[id] || "a player").join(" and ")}, who ${gone.length === 1 ? "isn't" : "aren't"} in the field any more.` : undefined;
              }}
              onNotPlaying={async (ids) => {
                if (!s.tee_time_id) return rpcOrThrow("set_session_absent", { p_session: s.id, p_ids: [...absent, ...ids] });
                for (const id of ids) { const { error } = await supabase.rpc("upsert_tee_time_rsvp", { p_tee_time: s.tee_time_id, p_user: id, p_choice: "out" }); if (error) { await load(); throw new Error(error.message); } }
                await load();
              }}
              onSetAbsent={!s.tee_time_id && (manage || iAmCaptain("A") || iAmCaptain("B")) ? (ids) => rpcOrThrow("set_session_absent", { p_session: s.id, p_ids: ids }) : undefined} />;
          })() : null}
          {/* 212.187 (owner): a session whose game is complete is final — the server refuses edits; the button goes */}
          {manage && !locked && s.game?.status !== "ended" ? <button onClick={() => editPlannedSession(s)} style={{ ...btn(false), marginTop: 9, padding: "8px 12px", fontSize: 11 }}>Edit schedule</button> : null}
          {!s.game_id && manage ? (() => { const f = s.tee_time_id ? fields[s.id] : null; const thin = !!f && (f.inA.length + f.inB.length) < 2; const pl = plans[s.id]; const planned = !!pl && pl.matches.some((m) => m.a.length && m.b.length); const unconfirmed = planned && !(pl.a_confirmed_at && pl.b_confirmed_at); const wl = waitingInMatches(pl?.matches, f?.place.keys() ?? []), fix = [...new Set(wl.map((x) => x.n))].join(" and ");
            return <><button disabled={thin || !!wl.length} onClick={() => createSessionGame(s)} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 12, opacity: thin || wl.length ? .6 : 1 }}>{thin ? "Set up this session’s game — waiting for sign-ups" : unconfirmed ? "Set up this session’s game (pairings not confirmed by both captains)" : planned ? "Set up this session’s game with the pairings" : "Set up this session’s game"}</button>{wl.length ? <div data-fix-first style={{ color: C.sage, fontSize: 13, textAlign: "center", marginTop: 6 }}>Fix {s.format === "trifecta" ? "group" : "match"} {fix} first.</div> : null}</>; })() : null}
          {/* 212.200: a game whose matchups were changed after it was made — one tap brings the session in line */}
          {s.game_id && s.game?.status !== "ended" && s.score.matchCount > 0 && s.score.matchCount !== Number(s.planned_match_count) ? <div data-count-differs style={{ color: C.gold, fontSize: 12, lineHeight: 1.45, marginTop: 8 }}>The game has {s.score.matchCount} {s.score.matchCount === 1 ? "match" : "matches"}; the session is down for {s.planned_match_count}.{manage ? <button type="button" onClick={() => void rpcOrThrow("set_session_actual_matches", { p_session: s.id, p_count: s.score.matchCount, p_reason: "The game's matchups changed" }).catch((e) => setErr(e instanceof Error ? e.message : String(e)))} style={{ ...btn(false), border: `1px solid ${C.sage}`, display: "block", width: "100%", minHeight: 44, marginTop: 8, fontSize: 12 }}>Set the session to {s.score.matchCount}</button> : null}</div> : null}
          {/* 212.198 (owner, Dec 27): under nine holes is a wash — said where the points went */}
          {s.score.voidCount ? <div data-no-result-matches style={{ color: C.gold, fontSize: 11, lineHeight: 1.45, marginTop: 8 }}>{s.score.voidCount} match{s.score.voidCount === 1 ? "" : "es"} had no result (fewer than 9 holes played) — {fmtCompetitionPoints(s.score.voidCount * Number(s.points_per_match))} point{s.score.voidCount * Number(s.points_per_match) === 1 ? "" : "s"} out of the Cup total.</div> : null}
          {(s.game?.status === "ended" ? [] : adjustments[s.id] ?? []).slice(0, 2).map((a, i) => (
            <div key={i} data-matches-adjusted style={{ color: C.gold, fontSize: 11, marginTop: i ? 3 : 8 }}>Planned matches {a.old_count} → {a.new_count}{a.reason ? ` — ${a.reason}` : ""} · {formatDate(a.created_at.slice(0, 10))}</div>
          ))}
          {s.format === "colosseum" && s.score.matches.length ? <div style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>{s.score.decidedCount} of {s.score.matchCount} matches decided — open the game for the table and every player&apos;s matches.</div> : null}
          {s.score.matches.length && s.format !== "colosseum" ? <div style={{ borderTop: `1px solid ${C.borderGreen}`, marginTop: 10, paddingTop: 6 }}>{s.score.matches.map((m) => {
            const status = !m.started ? unplayedLabel(m) : m.decided ? (m.result || (m.lead === 0 ? "Halved" : `${Math.abs(m.lead)} UP`)) : (m.lead === 0 ? `All square thru ${m.thru}` : `${m.winnerTeam === "A" ? competition.team_a_name : competition.team_b_name} ${Math.abs(m.lead)} UP thru ${m.thru}`);
            return <div key={m.key} style={{ padding: "8px 12px", borderBottom: `1px solid rgba(178,203,189,.14)` }}><div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 18px minmax(0,1fr)", gap: 6, color: C.cream, fontSize: 11.5 }}><span style={{ overflowWrap: "anywhere" }}>{m.leftNames}</span><span style={{ color: C.sage, textAlign: "center" }}>v</span><span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{m.rightNames}</span></div><div style={{ marginTop: 3, color: m.winnerTeam === "A" ? aColor : m.winnerTeam === "B" ? bColor : C.sage, fontSize: 11, fontWeight: 800, textAlign: "center" }}>{noSplit(m.decided && m.winnerTeam ? `${m.winnerTeam === "A" ? m.leftNames : m.rightNames} · ${status}` : status)}</div></div>;
          })}</div> : null}
        </div>
      ))}
      {manage ? <div style={{ width: "100%", boxSizing: "border-box", background: C.greenLight, borderRadius: 12, padding: 14, marginTop: 18, border: `1px solid ${C.borderGreen}` }}>
        <div style={{ color: C.cream, fontSize: 13, fontWeight: 800 }}>Ryder Cup settings</div>
        <div style={{ color: C.sage, fontSize: 11, lineHeight: 1.45, marginTop: 4 }}>Deleting removes this Ryder Cup and every linked game. Personal rounds are preserved only when each golfer played their own ball.</div>
        {!canDeleteCompetition ? <div style={{ color: C.gold, fontSize: 11.5, lineHeight: 1.45, marginTop: 9 }}>This Ryder Cup contains a completed game. Only a system admin can delete it.</div> : null}
        {canDeleteCompetition ? <button disabled={lifecycleBusy} onClick={() => { void deleteCompetition(); }} style={{ background: "transparent", color: C.overRedDark, border: `1px solid ${C.birdie}`, borderRadius: 8, fontSize: 12, fontWeight: 700, padding: "8px 12px", marginTop: 10, cursor: lifecycleBusy ? "default" : "pointer", opacity: lifecycleBusy ? .6 : 1 }}>{lifecycleBusy ? "Working…" : "Delete Ryder Cup"}</button> : null}
      </div> : null}
      {err ? <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 10 }}>{err}</div> : null}
    </div>
  );
}
