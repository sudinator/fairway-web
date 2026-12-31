"use client";
// 212.216 (owner, Dec 31: "2 columns with the team names as headers"; "just do a gold border and check mark"; "checkboxes are okay"): players to tick, a
// column per team. The whole tile is the checkbox; ticked = a gold border and a gold box, never a gold tile.
import React from "react";
import { C } from "@/lib/golf";

export type TickSide = { key: string; name: string; colour: string; ids: string[] };

export function TeamTicks({ attr, sides, name, fullName, on, disabled, onToggle, empty }: {
  /** the data attribute each tile carries (its value is the player's id) */ attr: "data-in-round" | "data-play-along";
  sides: TickSide[]; name: (id: string) => string; fullName: (id: string) => string;
  on: (id: string) => boolean; disabled: (id: string) => boolean; onToggle: (id: string) => void;
  /** said in a column with nobody in it */ empty?: (side: string) => string;
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, marginTop: 8 }}>
      {sides.map((t) => { const n = t.ids.filter(on).length; return (
        <div key={t.key} role="group" aria-label={t.name} data-tick-side={t.key} style={{ minWidth: 0 }}>
          <div style={{ color: t.colour, fontSize: 12, fontWeight: 800, overflowWrap: "anywhere" }}>{t.name} · {n}</div>
          {t.ids.map((id) => { const is = on(id), off = disabled(id); return (
            <button key={id} type="button" role="checkbox" aria-checked={is} aria-label={fullName(id)} {...{ [attr]: id }} disabled={off} onClick={() => onToggle(id)}
              style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 44, marginTop: 6, padding: "6px 12px", background: "transparent", border: `1px solid ${is ? C.gold : C.borderGreen}`, borderRadius: 10, color: is ? C.cream : C.sage, fontSize: 14, fontWeight: 700, textAlign: "left", cursor: off ? "default" : "pointer", opacity: 1 }}>
              <span aria-hidden="true" style={{ flex: "none", width: 20, height: 20, boxSizing: "border-box", borderRadius: 6, border: `2px solid ${is ? C.gold : C.sage}`, background: is ? C.gold : "transparent", color: "#0E241B", fontSize: 13, fontWeight: 800, lineHeight: "16px", textAlign: "center" }}>{is ? "✓" : ""}</span>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{name(id)}</span>
            </button>); })}
          {!t.ids.length && empty ? <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>{empty(t.key)}</div> : null}
        </div>); })}
    </div>
  );
}
