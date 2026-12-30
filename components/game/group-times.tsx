"use client";
// 212.198 (owner, Dec 27): "the posted tee times should match the groups assigned, ie group 1 gets the first tee time, group
// 2 the second, and so on". The tee time a game was made from holds the times, in the order they were entered; group n
// plays the nth. One provider reads them; every screen that names a group asks here (0264 applies the same rule in notices).
import { readOr } from "@/lib/db-read";
import React, { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { C } from "@/lib/golf";
import { byName } from "@/lib/names";

const supabase = createClient();
const Times = createContext<string[] | null>(null);
/** the time group n plays, or null when the game came from no tee time (or there are more groups than times) */
export const groupTime = (times: string[] | null, n: number | null | undefined): string | null => (times && n != null && times[n - 1]?.trim()) || null;
export const useGroupTimes = (): string[] | null => useContext(Times);
export const GroupTimesProvider = Times.Provider;

/** The times of the tee time a game was (or is being) made from. No tee time → the screens say nothing about times. */
export function GroupTimesFor({ teeTimeId, gameId, children }: { teeTimeId?: string | null; gameId?: string | null; children: React.ReactNode }) {
  const [times, setTimes] = useState<string[] | null>(null);
  useEffect(() => {
    let off = false; setTimes(null);
    if (!teeTimeId && !gameId) return;
    void (async () => {
      // bounded: one tee time
      const q = supabase.from("tee_times").select("tee_off_times");
      const data = await readOr((teeTimeId ? q.eq("id", teeTimeId) : q.eq("game_id", gameId!)).limit(1), "Couldn't load the groups' tee times", null);
      const t = (data as { tee_off_times: string[] | null }[] | null)?.[0]?.tee_off_times?.filter((x) => x.trim());
      if (!off && t?.length) setTimes(t);
    })();
    return () => { off = true; };
  }, [teeTimeId, gameId]);
  return <Times.Provider value={times}>{children}</Times.Provider>;
}

/** " · 8:10" after a group's name; "no tee time yet" for a group past the last time. Nothing without a tee time. */
export function GroupTime({ n }: { n: number }) {
  const times = useGroupTimes();
  if (!times) return null;
  const t = groupTime(times, n);
  return <span data-group-time={n} style={{ color: t ? "inherit" : "#E4CF86", fontWeight: t ? 800 : 500, whiteSpace: "nowrap" }}> · {t ?? "no tee time yet"}</span>;
}

/** Under the groups: more groups than tee times. */
export function MissingGroupTimes({ groups }: { groups: number }) {
  const times = useGroupTimes();
  if (!times || groups <= times.length) return null;
  return <div data-missing-group-times style={{ color: "#E4CF86", fontSize: 12, lineHeight: 1.45, marginTop: 10 }}>{times.length} tee time{times.length === 1 ? "" : "s"} for {groups} groups. To add another, edit the tee time under Tee Times.</div>;
}

/** The tee time's own page: who goes when, once its game has been sent to the players. */
export function TeeTimeGroups({ gameId, times }: { gameId: string; times: string[] | null }) {
  const [rows, setRows] = useState<{ display_name: string; tee_group: number | null; no_show: boolean | null }[]>([]);
  useEffect(() => {
    let off = false;
    void (async () => {
      const FAIL = "Couldn't load the groups";
      const g = await readOr(supabase.from("games").select("players_notified_at").eq("id", gameId).maybeSingle(), FAIL, null);
      if (!(g as { players_notified_at: string | null } | null)?.players_notified_at) return;
      // bounded: one game's players
      const data = await readOr(supabase.from("game_players").select("display_name, tee_group, no_show").eq("game_id", gameId), FAIL, null);
      if (!off && data) setRows(data as typeof rows);
    })();
    return () => { off = true; };
  }, [gameId]);
  const groups = [...new Set(rows.map((r) => r.tee_group).filter((n): n is number => n != null))].sort((a, b) => a - b);
  if (!groups.length) return null;
  return (
    <div data-tee-time-groups style={{ background: C.greenLight, borderRadius: 12, padding: "12px 14px", marginTop: 12 }}>
      <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>GROUPS</div>
      {groups.map((n) => (
        <div key={n} style={{ marginTop: 8 }}>
          <div style={{ color: C.cream, fontSize: 14, fontWeight: 800 }}>Group {n} · {groupTime(times, n) ?? "no tee time yet"}</div>
          <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.45 }}>{rows.filter((r) => r.tee_group === n && !r.no_show).sort(byName).map((r) => r.display_name).join(", ")}</div>
        </div>
      ))}
    </div>
  );
}

/** 212.207 (owner, Dec 30): under a list of players to pick from — who isn't in it, and how to change that. */
export function TeeOutLine({ names }: { names: string[] }) {
  if (!names.length) return null;
  return <div data-tee-out style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, padding: "8px 0" }}>Out on the tee time: {[...names].sort((a, b) => a.localeCompare(b)).join(", ")}. To add one, mark them In there first.</div>;
}
