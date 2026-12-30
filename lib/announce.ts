"use client";
/** 212.207 (owner, Dec 29: "Game saved. Results announcement couldn't be sent."): telling the players a result, and knowing when it
 * didn't go out. `fetch` doesn't throw on a server error, so the answer is read. The result is noted on this phone BEFORE it is
 * sent and cleared when the server confirms it, so closing the app halfway still leaves the notice and its button.
 * Sending again is safe: 0198 and 0265 record the outcome and the notifications together and tell the same result once. */
import { useCallback, useEffect, useState } from "react";
import { scoringStorage } from "./scoring-device";

export type AnnounceKind = "game" | "cup";
const KEY = "bnn_unsent_announcements_v1", KEEP_MS = 7 * 86400000;
const listeners = new Set<() => void>(), inFlight = new Set<string>();
type Marks = Record<string, number>;
const read = (): Marks => { try { const m = JSON.parse(scoringStorage().getItem(KEY) || "{}") as Marks; return Object.fromEntries(Object.entries(m).filter(([, at]) => Date.now() - Number(at) < KEEP_MS)); } catch { return {}; } };
let memory: Marks = {};   // a phone whose storage is full still shows the notice until the app closes
const set = (k: string, on: boolean) => {
  const m = { ...read(), ...memory }; if (on) m[k] = Date.now(); else delete m[k];
  memory = m; try { scoringStorage().setItem(KEY, JSON.stringify(m)); } catch { /* kept in memory */ }
  listeners.forEach((l) => l());
};
const has = (k: string) => k in memory || k in read();

/** True when the server recorded the announcement (or there was nothing to announce). */
export async function announce(kind: AnnounceKind, id: string): Promise<boolean> {
  const key = `${kind}:${id}`;
  if (inFlight.has(key)) return false;
  inFlight.add(key); set(key, true);
  let ok = false;
  try {
    const res = await fetch(kind === "game" ? `/api/games/${id}/completed` : `/api/cups/${id}/final`, { method: "POST" });
    const body = (await res.json().catch(() => null)) as { announced?: string; cup?: { id: string; failed: boolean } | null } | null;
    ok = res.ok && !!body && "announced" in body;
    // the last session's game also ends the Ryder Cup; the two are told separately, so they can fail separately
    if (body?.cup) set(`cup:${body.cup.id}`, body.cup.failed);
  } catch { ok = false; }
  inFlight.delete(key);
  set(key, !ok);
  return ok;
}

export function useUnsent(kind: AnnounceKind, id: string | null | undefined): { unsent: boolean; busy: boolean; send: () => Promise<boolean> } {
  const [, tick] = useState(0);
  useEffect(() => { const l = () => tick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const key = `${kind}:${id}`, busy = inFlight.has(key);
  const send = useCallback(async () => (id ? announce(kind, id) : false), [kind, id]);
  return { unsent: !!id && has(key), busy, send };
}
