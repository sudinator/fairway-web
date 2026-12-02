"use client";
/** 212.142 (owner, Dec 2): the "counted" highlight — a score that counted for its team gets a soft green tint and a green
 *  ring, the number in dark ink. One component for the Lowdown team card, the recap's every-hole view and the group
 *  scorecard, so the three read the same. Replaces 212.141's bold + underline. */
import React from "react";
import { C } from "@/lib/golf";

export const countedStyle: React.CSSProperties = {
  display: "inline-block", minWidth: 26, height: 22, lineHeight: "22px", borderRadius: 6, textAlign: "center",
  background: C.countedFill, boxShadow: `inset 0 0 0 1.5px ${C.countedRing}`, color: C.ink, fontWeight: 700,
};

export function CountedMark({ children }: { children: React.ReactNode }) {
  return <span data-counted style={countedStyle}>{children}</span>;
}
