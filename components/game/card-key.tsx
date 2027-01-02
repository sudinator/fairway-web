"use client";
// The key above a card's scores (212.223, owner, Jan 1; mockup "Group card key"). Words in the scores' own colours instead of three
// dots that read as more stroke marks; then each stroke mark by name; then what the small box is.
import React from "react";
import { C } from "@/lib/golf";
import { strokeKeyLabel } from "@/lib/game-shape";
import { strokeGlyph } from "@/components/ui";

const DARK: Record<string, string> = { course: C.basisCourseDark, opponent: C.basisOpponentDark, group_low: C.basisGroupLowDark, alt_side: C.basisOpponentDark, team: C.basisOpponentDark };

export function CardKey({ sets, allowance, box, initials, teamMatch }: { /** a team v team scramble */ teamMatch?: boolean; /** the strokeSets keys the card draws */ sets: string[]; allowance: number; box?: string | null; initials?: boolean }) {
  const row = (label: string, body: React.ReactNode) => (
    <div style={{ display: "flex", gap: 10, alignItems: "baseline", fontSize: 12, lineHeight: 1.45 }}>
      <span style={{ width: 66, flex: "none", color: C.cream, fontWeight: 700 }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexWrap: "wrap", columnGap: 10, color: "#CFE3D8" }}>{body}</span>
    </div>
  );
  return (
    <div data-card-key style={{ display: "grid", gap: 2, marginBottom: 10 }}>
      {row("Net score", <><b style={{ color: "#7FD0A0" }}>under par</b><b style={{ color: "#7FB6EC" }}>par</b><b style={{ color: "#F08A7C" }}>over par</b></>)}
      {sets.length ? row("Strokes", sets.map((k) => <span key={k} data-key-basis={k} style={{ color: DARK[k], display: "inline-flex", alignItems: "center", gap: 4 }}>{strokeGlyph(k, DARK[k], false, k)} {strokeKeyLabel(k, allowance, k === "team" && teamMatch ? "vs opponent" : null)}</span>)) : null}
      {box ? row("Box", box) : null}
      {initials ? row("Initials", "whose drive") : null}
    </div>
  );
}
