"use client";
/** 212.206 (owner, Dec 29): the phone's screen stays on while scores are being kept. The browser drops the lock whenever the app
 * goes to the background, so it is asked for again on return. To save the battery it lets go 15 minutes after the last touch.
 * A phone that can't do it (or refuses, e.g. low-power mode) behaves as before: this is a convenience, never an error. */
import { useEffect } from "react";
export const AWAKE_MS = 15 * 60 * 1000;
type Lock = { release: () => Promise<void>; addEventListener?: (t: "release", f: () => void) => void };
type Nav = { wakeLock?: { request: (t: "screen") => Promise<Lock> } };

export function useKeepAwake(active: boolean) {
  useEffect(() => {
    const nav = (typeof navigator === "undefined" ? {} : navigator) as Nav;
    if (!active || !nav.wakeLock) return;
    let lock: Lock | null = null, asking = false, gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const drop = () => { const l = lock; lock = null; if (l) l.release().catch(() => {}); };
    const hold = async () => {
      clearTimeout(timer); timer = setTimeout(drop, AWAKE_MS);
      if (lock || asking || document.visibilityState !== "visible") return;
      asking = true;
      try { const l = await nav.wakeLock!.request("screen"); if (gone) { l.release().catch(() => {}); return; } lock = l; l.addEventListener?.("release", () => { if (lock === l) lock = null; }); } catch { /* not allowed now: tried again at the next touch */ } finally { asking = false; }
    };
    const on = () => { if (document.visibilityState === "visible") void hold(); };
    void hold();
    document.addEventListener("visibilitychange", on); document.addEventListener("pointerdown", on);
    return () => { gone = true; clearTimeout(timer); document.removeEventListener("visibilitychange", on); document.removeEventListener("pointerdown", on); drop(); };
  }, [active]);
}
