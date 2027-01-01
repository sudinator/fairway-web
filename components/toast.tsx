"use client";
import React, { useEffect, useState } from "react";

// A tiny global toast so a failed database write becomes VISIBLE instead of a silent
// no-op. Any code can call notifyError(msg); a single <Toaster/> (mounted in home)
// renders it above everything, including modal overlays.
type Toast = { id: number; msg: string; kind: "error" | "info" };
let listeners: ((t: Toast) => void)[] = [];
let seq = 1;

function emit(msg: string, kind: "error" | "info") {
  const t = { id: seq++, msg, kind };
  if (!listeners.length) { const a = (globalThis as { alert?: (m: string) => void }).alert; if (a) a(msg); return; }   // 212.122: never silent off-Home
  listeners.forEach((l) => l(t));
}
export function notifyError(msg: string) { emit(msg, "error"); }
export function notifyInfo(msg: string) { emit(msg, "info"); }
/** True while a <Toaster/> is mounted (Home). A notice that is only worth showing in the app, never as a native alert on a public page, checks this first. */
export function toasterMounted() { return listeners.length > 0; }
/** An in-app notice that must never become a native alert: shown now if the Toaster is mounted, else held until it mounts
 *  (212.132 — the "phone nearly full" notice arrives while the page's own files are still loading, before Home exists). */
let held: string[] = [];
export function notifyInfoInApp(msg: string) { if (listeners.length) emit(msg, "info"); else if (!held.includes(msg)) held.push(msg); }

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const on = (t: Toast) => {
      setToasts((prev) => (prev.some((x) => x.msg === t.msg) ? prev : [...prev, t]));   // 212.207: one failed screen says it once
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), 6000);
    };
    listeners.push(on);
    for (const msg of held.splice(0)) emit(msg, "info");   // notices that arrived before the app mounted
    return () => { listeners = listeners.filter((l) => l !== on); };
  }, []);
  if (!toasts.length) return null;
  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: 88, boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, zIndex: 99999, pointerEvents: "none", padding: "0 16px" }}>
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
          style={{ pointerEvents: "auto", cursor: "pointer", maxWidth: 440, width: "100%", boxSizing: "border-box", background: t.kind === "error" ? "#B83A2E" : "#16503D", color: "#FFFDF6", borderRadius: 12, padding: "12px 14px", fontSize: 13, fontWeight: 500, lineHeight: 1.4, boxShadow: "0 6px 24px rgba(0,0,0,0.28)" }}
        >
          {t.msg} <span style={{ opacity: 0.7, fontWeight: 500 }}>· tap to dismiss</span>
        </div>
      ))}
    </div>
  );
}
