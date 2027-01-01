"use client";
/** 212.206 (owner, Dec 29; mockup screen 8): picking a tee, the same everywhere — MEN'S and WOMEN'S, hardest first (lib/tee-order).
 * `onPick` / option values are the tee's position in the course's own list, which never changes order. */
import React from "react";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";
import { teeBaseName, teeGroups, type OrderableTee } from "@/lib/tee-order";

export const teeLabelStyle: React.CSSProperties = { color: C.gold, fontSize: 11, letterSpacing: 1.5, fontWeight: 800 };

export function TeeButtons({ tees, value, onPick }: { tees: OrderableTee[]; value: number; onPick: (i: number) => void }) {
  return <>{teeGroups(tees).map((g) => (
    <div key={g.key} role="group" aria-label={`${g.label} tees`} data-tee-group={g.key} style={{ marginTop: 10 }}>
      <div style={teeLabelStyle}>{g.label}</div>
      {g.rows.map(({ tee, i }) => {
        const yd = (tee.yardages || []).reduce<number>((s, v) => s + (v || 0), 0), on = i === value;
        return <button key={i} type="button" data-tee-pick={i} aria-pressed={on} onClick={() => onPick(i)}
          style={{ ...btn(on), width: "100%", minHeight: 52, marginTop: 8, padding: "8px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, textAlign: "left", lineHeight: 1.3 }}>
          <span style={{ minWidth: 0 }}><span style={{ display: "block", fontSize: 15, fontWeight: 800, overflowWrap: "anywhere" }}>{teeBaseName(tee.name)}</span>
            <span style={{ display: "block", fontSize: 12, fontWeight: 500 }}>Rating {tee.rating || "—"} · Slope {tee.slope || "—"}</span></span>
          {yd > 0 ? <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap" }}>{yd.toLocaleString()} yds</span> : null}
        </button>;
      })}
    </div>
  ))}</>;
}

/** Options for a player's or flight's tee. The full name stays on each: a closed dropdown doesn't show its heading. */
export function TeeOptions({ tees, ratings = true, byName = false }: { tees: OrderableTee[]; ratings?: boolean; byName?: boolean }) {
  const groups = teeGroups(tees);
  const opts = (g: (typeof groups)[number]) => g.rows.map(({ tee, i }) => <option key={i} value={byName ? tee.name : String(i)}>{tee.name}{ratings ? ` · ${tee.rating || "—"}/${tee.slope || "—"}` : ""}</option>);
  return <>{groups.length < 2 ? groups.flatMap(opts) : groups.map((g) => <optgroup key={g.key} label={g.label}>{opts(g)}</optgroup>)}</>;
}
