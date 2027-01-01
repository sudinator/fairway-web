"use client";
/** 212.207 (owner, Dec 30; mockup screens 12–13): one look for every list that couldn't be read. "Nothing here" is only for a read
 *  that worked. With a copy on screen: "Couldn't refresh", and when it is from. Without one: "Couldn't load …". */
import React, { useCallback, useRef, useState } from "react";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";
import { loadFailureReason, type SupabaseishError } from "@/lib/errors";

const clock = (d: Date) => { const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}, ${t}`; };

export type LoadState = { failed: boolean; at: Date | null; /** 212.220: what went wrong, so the notice can say it */ why?: unknown };
/** `run(key, load)`: `load` reads everything first and only then sets state (its return value applies it). A failure changes nothing on
 *  screen; an older answer never replaces a newer one; until the first answer or failure
 *  (`!at && !failed`) it is still loading, whatever an overtaken call returned; a new `key` (another club) forgets the old copy's time. */
export function useLoad() {
  const [state, set] = useState<LoadState>({ failed: false, at: null });
  const seq = useRef(0), applied = useRef(0), key = useRef<unknown>(undefined);
  const run = useCallback(async (k: unknown, load: () => Promise<() => void>): Promise<boolean> => {
    const mine = ++seq.current;
    if (key.current !== k) { key.current = k; applied.current = mine - 1; set({ failed: false, at: null }); }
    // any answer newer than the one on screen is shown, even when another load has started since (on a slow line the next one always has)
    try { const apply = await load(); if (mine <= applied.current || key.current !== k) return false; applied.current = mine; apply(); set({ failed: false, at: new Date() }); return true; }
    catch (e) { if (mine !== seq.current) return false; console.warn("[load failed]", e); set((s) => ({ failed: true, at: s.at, why: e })); return false; }
  }, []);
  return { ...state, run };
}

export function LoadNotice({ state, what, extra, onRetry }: { state: LoadState; /** "tee times" */ what: string; /** what can't be done meanwhile */ extra?: string; onRetry: () => unknown }) {
  const [busy, setBusy] = useState(false);
  if (!state.failed) return null;
  const again = async () => { setBusy(true); try { await onRetry(); } finally { setBusy(false); } };
  const button = <button type="button" data-try-again disabled={busy} onClick={() => void again()} style={{ ...btn(true), width: "100%", minHeight: 44, marginTop: 10, opacity: busy ? .6 : 1 }}>{busy ? "Trying…" : "Try again"}</button>;
  const why = loadFailureReason(state.why as SupabaseishError).text;
  if (!state.at) return <div role="status" data-load-failed={what} style={{ background: C.greenLight, color: C.cream, borderRadius: 14, padding: 16, margin: "12px 0", textAlign: "center" }}>
    <div style={{ fontSize: 15, fontWeight: 800 }}>Couldn’t load {what}</div>
    <div style={{ color: C.sage, fontSize: 14, lineHeight: 1.5, marginTop: 6 }}>{why}</div>{button}
  </div>;
  return <div role="status" data-refresh-failed={what} style={{ background: C.noticeBg, color: C.ink, border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px", margin: "12px 0", fontSize: 14, lineHeight: 1.5 }}>
    <b>Couldn’t refresh</b><br />This is from {clock(state.at)}.{extra ? ` ${extra}` : ""}<br />{why}{button}
  </div>;
}
