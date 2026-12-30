"use client";
// 212.209 (owner, Dec 30): one year of a list that grows. The app's own section heading (Eyebrow) as a button, the same ▾ ▸ every other
// section that opens uses, and "Show 20 more" as a secondary button.
import React from "react";
import { C } from "@/lib/golf";
import { btn, Eyebrow } from "@/components/ui";

export function YearSection({ year, count, noun, open, onToggle, shown, onMore, children }: {
  year: number; count: number; noun: string; open: boolean; onToggle: () => void; shown: number; onMore: () => void; children: React.ReactNode;
}) {
  const left = count - shown;
  return (
    <section data-year={year}>
      <button type="button" aria-expanded={open} onClick={onToggle} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minHeight: 44, marginTop: 12, background: "none", border: "none", padding: "8px 0", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
        <Eyebrow style={{ marginTop: 0, marginBottom: 0, flex: 1 }}>{year ? String(year) : "NO DATE"}</Eyebrow>
        <span style={{ color: C.sage, fontSize: 12 }}>{count} {noun}{count === 1 ? "" : "s"}</span>
        <span aria-hidden style={{ color: C.sage, fontSize: 15 }}>{open ? "▾" : "▸"}</span>
      </button>
      {open ? <div style={{ marginTop: -8 }}>{children}</div> : null}
      {open && left > 0 ? <button type="button" data-year-more onClick={onMore} style={{ ...btn(false), width: "100%", minHeight: 44, marginTop: 12 }}>Show {Math.min(left, 20)} more</button> : null}
    </section>
  );
}
