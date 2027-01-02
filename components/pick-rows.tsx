"use client";
// One choice from a few, each with more to say than a name (212.224, owner, Jan 1: the phone's own dropdown cuts a long line off and can't be
// laid out). DISPLAY_RULES: a native dropdown is for short names and numbers; two or more facts a choice are rows like these.
import React from "react";
import { C } from "@/lib/golf";

export type PickRow = { id: string; title: string; line?: string | null; note?: string | null };

export function PickRows({ rows, value, onPick, disabled, label }: { rows: PickRow[]; value: string; onPick: (id: string) => void; disabled?: boolean; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "grid", gap: 8, marginTop: 6, opacity: disabled ? 0.6 : 1 }}>
      {rows.map((r) => {
        const on = r.id === value;
        return (
          <button key={r.id} type="button" role="radio" aria-checked={on} data-pick={r.id} disabled={disabled} onClick={() => { if (!on) onPick(r.id); }}
            style={{ display: "flex", gap: 12, alignItems: "center", width: "100%", minWidth: 0, minHeight: 44, textAlign: "left", padding: "8px 12px", borderRadius: 12, background: C.green, border: `1.5px solid ${on ? C.gold : C.green}`, cursor: disabled ? "default" : "pointer", fontFamily: "inherit" }}>
            <span aria-hidden style={{ width: 20, height: 20, flex: "none", borderRadius: 6, border: `1.5px solid ${on ? C.gold : C.cream}`, color: C.gold, fontSize: 14, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>{on ? "✓" : ""}</span>
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <span style={{ display: "block", color: C.cream, fontSize: 15, fontWeight: 800, lineHeight: 1.3 }}>{r.title}</span>
              {r.line ? <span style={{ display: "block", color: C.cream, fontSize: 13, lineHeight: 1.4 }}>{r.line}</span> : null}
              {r.note ? <span style={{ display: "block", color: C.sage, fontSize: 12, lineHeight: 1.4 }}>{r.note}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
