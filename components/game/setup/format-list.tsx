"use client";
/**
 * 212.142 — the game picker, Option A (owner, Dec 2: "your original recommendation was better"). Step 1 is the family
 * (FormatFamilySelector, kept with its icons); step 2, under Match play only, is WHO'S PLAYING — two large cards,
 * Individual and Team, styled unlike the format choices (owner: "these choices … just blend in as if they were a
 * format"); step 3 is the games as a list, one row each: a name, one line on what it is, and a radio. The chosen game's
 * settings sit below the list. Shared by Create and Manage Game's Format tab.
 */
import { GameIcon } from "@/components/game/game-icon";
import React from "react";
import { C } from "@/lib/golf";

export type MatchKind = "ind" | "team";

export function WhoIsPlaying({ value, onChange }: { value: MatchKind; onChange: (k: MatchKind) => void }) {
  const card = (on: boolean): React.CSSProperties => ({
    flex: 1, textAlign: "left", background: on ? C.green : C.greenLight, border: `1.5px solid ${on ? C.gold : C.borderGreen}`,
    borderRadius: 12, padding: "12px 14px", cursor: "pointer", minHeight: 64,
  });
  const opt = (k: MatchKind, title: string, sub: string, icon: React.ReactNode) => (
    <button type="button" data-who-playing={k} aria-pressed={value === k} onClick={() => { if (value !== k) onChange(k); }} style={card(value === k)}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span aria-hidden style={{ color: value === k ? C.gold : C.sage, display: "flex" }}>{icon}</span>
        <span>
          <span style={{ display: "block", color: C.cream, fontWeight: 800, fontSize: 15 }}>{title}</span>
          <span style={{ display: "block", color: C.sage, fontSize: 12, marginTop: 2 }}>{sub}</span>
        </span>
      </div>
    </button>
  );
  const person = (x: number) => <g key={x}><circle cx={x} cy="8" r="3" stroke="currentColor" strokeWidth="1.6" fill="none" /><path d={`M${x - 5} 19c0-3 2.2-5 5-5s5 2 5 5`} stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></g>;
  return (
    <div data-who-is-playing style={{ marginTop: 12 }}>
      <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>WHO&apos;S PLAYING?</div>
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        {opt("ind", "Individual", "Every player for themselves", <svg width="22" height="22" viewBox="0 0 24 24">{person(12)}</svg>)}
        {opt("team", "Team", "Partners or teams, one result", <svg width="22" height="22" viewBox="0 0 24 24">{[person(7), person(17)]}</svg>)}
      </div>
    </div>
  );
}

export type FormatRow = { key: string; name: string; desc: string; selected: boolean; onSelect: () => void; disabled?: boolean; reason?: string };

/** The games as a list — one row each, a radio on the right. A blocked row is greyed WITH its reason, never hidden. */
export function FormatList({ rows, label }: { rows: FormatRow[]; label?: string }) {
  return (
    <div data-format-list style={{ marginTop: 12 }}>
      {label ? <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>{label}</div> : null}
      <div role="radiogroup" style={{ background: C.greenLight, borderRadius: 12, marginTop: label ? 6 : 0, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <button key={r.key} type="button" role="radio" aria-checked={r.selected} data-format-row={r.key} disabled={r.disabled} title={r.disabled ? r.reason : undefined}
            onClick={() => { if (!r.disabled && !r.selected) r.onSelect(); }}
            style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", background: r.selected ? C.green : "transparent", border: "none",
              borderTop: i ? `1px solid ${r.selected ? "transparent" : C.borderGreen}` : "none", padding: "12px 14px", minHeight: 48, cursor: r.disabled ? "not-allowed" : "pointer", opacity: r.disabled ? 0.45 : 1,
              // 212.147 (owner: every selection has a gold border): the chosen game carries the same 1.5px gold border as the
              // Match play / Stroke play and Individual / Team cards — drawn inside the row, so nothing moves or widens
              ...(r.selected ? { boxShadow: `inset 0 0 0 1.5px ${C.gold}`, borderRadius: 12 } : null) }}>
            {/* 212.147: the game's icon (components/game/game-icon), gold when chosen, sage when not */}
            <GameIcon type={r.key} size={20} color={r.selected ? C.gold : C.sage} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", color: C.cream, fontWeight: 800, fontSize: 14 }}>{r.name}</span>
              <span style={{ display: "block", color: C.sage, fontSize: 12, marginTop: 2, lineHeight: 1.35 }}>{r.disabled && r.reason ? r.reason : r.desc}</span>
            </span>
            <span aria-hidden style={{ width: 20, height: 20, borderRadius: 999, border: `2px solid ${r.selected ? C.gold : C.sage}`, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
              {r.selected ? <span style={{ width: 10, height: 10, borderRadius: 999, background: C.gold }} /> : null}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** One line on each game — the list's descriptions (Create and Manage Game read the same words). */
export const FORMAT_DESC: Record<string, string> = {
  stableford: "Points for each hole against par — one leaderboard, kindest to a mixed field",
  stroke: "Lowest total wins, gross or net — every stroke counts",
  skins: "Each hole is its own prize; ties carry over or split",
  match: "1 v 1 matches you set up",
  colosseum: "Everyone plays everyone, a race to the top",
  team_singles: "Team v team: each player plays an opponent 1 v 1, every match won is a point for the team",
  fourball: "2 v 2, the better ball of each pair wins the hole",
  alt_shot: "Partners share one ball, taking turns",
  trifecta: "Four-ball plus the two singles — three points a hole",
  lowdown: "Teams of 2–4, own ball; each hole the best net scores count",
  scramble: "Everyone hits, the team plays the best shot — one score",
  team_skins: "Skins between two teams — 1 v 1 or 2 v 2 best ball",
};
