"use client";
// The story player (212.171) — ONE set of mechanics for Season Wrapped and the club's story (owner, Dec 25: "make the
// scrolling the same as the club summary"): 20 s a card with a countdown filling the current segment, ‹ › arrows and a
// PAUSE / PLAY button at the bottom, tap right / left to move, hold to pause, the last card stops. A tall card scrolls
// inside its frame (margin auto centres a short one). Controls and anything marked data-story-tap stop the tap-to-move.
import React, { useEffect, useRef, useState } from "react";
import { C } from "@/lib/golf";

export function StoryPlayer({ cards, autoplay = true, intervalMs = 20000, kindOf, dataAttr = "data-story-card", hold = false }: {
  cards: React.ReactNode[]; autoplay?: boolean; intervalMs?: number;
  /** something is open over the story (a drill panel): the clock stops */
  hold?: boolean;
  /** the card's kind, written on its frame for tests */
  kindOf?: (k: number) => string;
  dataAttr?: string;
}) {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);       // finger down
  const [stopped, setStopped] = useState(false); // the pause button
  const [progress, setProgress] = useState(0);   // 0–1 of the current card's time
  const n = cards.length;
  const paused = held || stopped || hold;
  const startRef = useRef<number>(Date.now());
  const doneRef = useRef<number>(0);             // ms already spent on this card when paused
  const downOnTap = useRef(false);               // the press began on a tappable figure: never a card flip
  useEffect(() => { startRef.current = Date.now(); doneRef.current = 0; setProgress(0); }, [i]);
  useEffect(() => {
    if (!autoplay) return;
    if (paused) { doneRef.current += Date.now() - startRef.current; return; }
    startRef.current = Date.now();
    const t = setInterval(() => {
      const spent = doneRef.current + (Date.now() - startRef.current);
      if (spent >= intervalMs) { if (i + 1 >= n) { setProgress(1); setStopped(true); } else setI((x) => x + 1); }
      else setProgress(spent / intervalMs);
    }, 100);
    return () => clearInterval(t);
  }, [autoplay, paused, n, intervalMs, i]);
  const go = (d: number) => { setStopped(false); setI((v) => Math.max(0, Math.min(n - 1, v + d))); };
  const frame = (k: number, child: React.ReactNode) => (
    <div key={k} {...{ [dataAttr]: kindOf ? kindOf(k) : String(k) }} style={{ background: C.green, color: C.cream, borderRadius: autoplay ? 0 : 14, padding: autoplay ? "40px 16px 56px" : 16, minHeight: autoplay ? "100%" : 220, height: autoplay ? "100%" : undefined, overflowY: autoplay ? "auto" : undefined, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
      <div style={{ margin: "auto 0" }}>{child}</div>
    </div>
  );
  if (!autoplay) return <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{cards.map((c, k) => frame(k, c))}</div>;
  const ctl: React.CSSProperties = { background: "rgba(255,255,255,0.1)", color: C.cream, border: "1px solid rgba(255,255,255,0.18)", borderRadius: 999, width: 44, height: 44, fontSize: 20, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" };
  const isTap = (e: React.PointerEvent) => !!(e.target as HTMLElement | null)?.closest?.("[data-story-tap]");
  return (
    <div data-story-player style={{ position: "relative", height: "100%", minHeight: 420, background: C.green, overflow: "hidden", userSelect: "none", touchAction: "manipulation" }}
      onPointerDown={(e) => { downOnTap.current = isTap(e); if (!downOnTap.current) setHeld(true); }}
      onPointerCancel={() => setHeld(false)}
      onPointerUp={(e) => { setHeld(false); if (isTap(e) || downOnTap.current) { downOnTap.current = false; return; } const box = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = (e.clientX - box.left) / Math.max(1, box.width); go(x < 0.35 ? -1 : 1); }}>
      <div data-story-progress style={{ position: "absolute", top: 10, left: 12, right: 52, display: "flex", gap: 4 }}>
        {cards.map((_, k) => (<div key={k} style={{ flex: 1, height: 3, borderRadius: 999, background: C.greenMid, overflow: "hidden" }}>
          <div style={{ width: k < i ? "100%" : k === i ? `${Math.round(progress * 100)}%` : "0%", height: "100%", background: C.gold }} />
        </div>))}
      </div>
      {frame(i, cards[i])}
      {/* 212.172 (owner): a timer bar that runs left to right across the card as the 20 s go by */}
      <div data-story-timer aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: 56, height: 4, background: "rgba(255,255,255,0.1)" }}>
        <div style={{ width: `${Math.round(progress * 100)}%`, height: "100%", background: C.gold }} />
      </div>
      <div data-story-controls style={{ position: "absolute", left: 12, right: 12, bottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between" }}
        onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Previous" onClick={() => go(-1)} disabled={i === 0} style={{ ...ctl, opacity: i === 0 ? 0.35 : 1 }}>‹</button>
        <button type="button" aria-label={stopped ? "Play" : "Pause"} aria-pressed={stopped} onClick={() => setStopped((v) => !v)} style={{ ...ctl, width: "auto", padding: "6px 12px", fontSize: 13, letterSpacing: 1.2 }}>{stopped ? "▶ PLAY" : "❚❚ PAUSE"}</button>
        <button type="button" aria-label="Next" onClick={() => go(1)} disabled={i === n - 1} style={{ ...ctl, opacity: i === n - 1 ? 0.35 : 1 }}>›</button>
      </div>
    </div>
  );
}

/** A tappable figure inside a story card: dotted underline and a chevron; the player ignores it for tap-to-move. */
export function Tap({ onTap, children, label }: { onTap?: () => void; children: React.ReactNode; label?: string }) {
  if (!onTap) return <>{children}</>;
  return (
    <button type="button" data-story-tap aria-label={label} onClick={(e) => { e.stopPropagation(); onTap(); }}
      style={{ background: "none", border: "none", padding: "8px 0", margin: "-8px 0", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer", textDecoration: "underline dotted", textDecorationColor: C.gold, textDecorationThickness: "1px", textUnderlineOffset: 5 }}>
      {children}<span aria-hidden style={{ color: C.gold, marginLeft: 4, fontSize: "0.8em" }}>›</span>
    </button>
  );
}
