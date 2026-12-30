"use client";
/** 212.206 (owner, Dec 29: "if a connection gets broken…"; mockup 1): how the three public pages (live scorecard, line-up, Ryder Cup)
 * load and stay fresh. One refresh that fails on weak signal used to wipe the whole page: the scorecard and the line-up showed an
 * error in its place, and the Cup said "This link isn't available", though nothing was wrong with the link.
 *
 * Now the last good copy stays. A failed try is repeated after 5 seconds, and from the second failure in a row the page says how
 * old its copy is. "Not available" is said only when the server answered and there is no such link. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";

const RETRY_MS = 5000, GIVE_UP_MS = 15000;
export type PublicFeed<T> = { data: T | null; state: "loading" | "ok" | "missing" | "error"; /** the copy on screen may be old */ stale: boolean; at: Date | null; busy: boolean; retry: () => void };

export function usePublicFeed<T>(rpc: string, token: string, everyMs = 25000): PublicFeed<T> {
  const [supabase] = useState(() => createClient());
  const [s, set] = useState<{ data: T | null; state: PublicFeed<T>["state"]; fails: number; at: Date | null; busy: boolean }>({ data: null, state: "loading", fails: 0, at: null, busy: false });
  const seq = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const load = useCallback(async () => {
    const mine = ++seq.current;   // an older request that answers late never replaces a newer one
    clearTimeout(timer.current);
    set((x) => ({ ...x, busy: true }));
    let give: ReturnType<typeof setTimeout> | undefined, next = everyMs;
    try {
      const { data, error } = await Promise.race([supabase.rpc(rpc, { p_token: token }), new Promise<never>((_, no) => { give = setTimeout(() => no(new Error("timed out")), GIVE_UP_MS); })]);
      if (mine !== seq.current) return;
      if (error) throw error;
      set(data ? { data: data as T, state: "ok", fails: 0, at: new Date(), busy: false } : { data: null, state: "missing", fails: 0, at: null, busy: false });
    } catch {
      if (mine !== seq.current) return;
      next = RETRY_MS;
      set((x) => ({ ...x, busy: false, fails: x.fails + 1, state: x.data ? "ok" : x.state === "missing" ? "missing" : "error" }));   // a dead link stays dead: only the server says otherwise
    } finally {
      clearTimeout(give);
      if (mine === seq.current) timer.current = setTimeout(() => void load(), next);
    }
  }, [supabase, rpc, token, everyMs]);
  useEffect(() => {
    void load();
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again); window.addEventListener("online", again);
    return () => { seq.current++; clearTimeout(timer.current); document.removeEventListener("visibilitychange", again); window.removeEventListener("online", again); };
  }, [load]);
  return { data: s.data, state: s.state, stale: s.data != null && s.fails >= 2, at: s.at, busy: s.busy, retry: () => void load() };
}

/** "2:14 PM"; with the day once it isn't today. */
export function clockOf(d: Date, now = new Date()): string {
  const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === now.toDateString() ? t : `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}, ${t}`;
}

/** The notice above the page. `what`: "These scores are", "This line-up is". Nothing when the page is fresh. */
export function ConnectionNotice({ feed, what }: { feed: PublicFeed<unknown>; what: string }) {
  const first = feed.state === "error";
  if (!first && !(feed.stale && feed.at)) return null;
  return <div role="status" data-connection-lost style={{ background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 14, padding: "14px 16px", margin: "14px 0", color: C.cream }}>
    <div style={{ fontSize: 16, fontWeight: 800 }}>{first ? "Couldn’t connect" : "Connection lost"}</div>
    <div style={{ fontSize: 14, lineHeight: 1.45, marginTop: 4 }}>{first ? "The page will open as soon as there’s a signal." : `${what} from ${clockOf(feed.at!)} and may be out of date.`}</div>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 8 }}>
      <div style={{ color: C.sage, fontSize: 13 }}>{feed.busy ? "Trying now…" : "Trying again automatically"}</div>
      <button type="button" data-try-now disabled={feed.busy} onClick={feed.retry} style={{ ...btn(false), background: "none", minHeight: 44, border: `1px solid ${C.sage}`, fontSize: 14, opacity: feed.busy ? .6 : 1 }}>Try now</button>
    </div>
  </div>;
}
