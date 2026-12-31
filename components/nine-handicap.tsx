"use client";
/** 212.213 (owner, Dec 30: "explain which method was used and why … for transparency"; mockup approved): how each nine-hole handicap in a
 *  game was worked out. Opened from the game by anyone in it, and from Manage Game → Players for one player. */
import React, { useState } from "react";
import { C } from "@/lib/golf";
import { BottomSheet } from "@/components/ui";
import { explainNine, type GameNine } from "@/lib/nine-holes";

export type NinePlayer = { id: string; display_name: string; handicap_index?: number | null; slope?: number | null; rating?: number | null; course_handicap?: number | null; course_handicap_source?: string | null; nine?: GameNine | null; tee_name?: string | null };
type Props = { players: NinePlayer[]; coursePar: number | null | undefined; holes: { n: number }[] | null | undefined; allowance?: number | null };
const tagStyle: React.CSSProperties = { display: "inline-block", border: `1px solid ${C.gold}`, color: C.gold, borderRadius: 6, padding: "4px 10px", fontSize: 12 };

function One({ p, coursePar, holes }: { p: NinePlayer } & Pick<Props, "coursePar" | "holes">) {
  const x = explainNine(p, coursePar, holes);
  return <div data-nine-explained={x?.method ?? "none"} style={{ marginTop: 16 }}>
    <div style={{ color: C.cream, fontSize: 15, fontWeight: 800, overflowWrap: "anywhere" }}>{p.display_name}{x ? ` · ${x.result}` : ""}</div>
    {p.tee_name ? <div style={{ color: C.sage, fontSize: 13 }}>{p.tee_name} tees</div> : null}
    {!x ? <div style={{ color: C.sage, fontSize: 13, marginTop: 6 }}>No handicap yet.</div> : <>
      <div style={{ marginTop: 8 }}><span style={tagStyle}>{x.label}</span></div>
      <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.5, marginTop: 8 }}>{x.why}</div>
      {x.steps.length ? <div style={{ background: C.greenLight, borderRadius: 12, padding: "12px 14px", marginTop: 10, color: C.cream, fontSize: 14 }}>
        {x.steps.map((s) => <div key={s.what} style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 8 }}><span>{s.what}</span><b style={{ whiteSpace: "nowrap" }}>{s.value}</b></div>)}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderTop: "1px solid rgba(255,255,255,.15)", marginTop: 4, paddingTop: 9, color: C.gold }}><span>{x.total}</span><b>{x.result}</b></div>
      </div> : null}
    </>}
  </div>;
}

/** The link that opens it. Nothing at all in an 18-hole game. */
export function NineHandicapHelp({ players, coursePar, holes, allowance, style }: Props & { style?: React.CSSProperties }) {
  const [open, setOpen] = useState(false);
  const known = players.map((p) => explainNine(p, coursePar, holes)).filter((x) => !!x), kinds = new Set(known.map((x) => x!.method));
  if (!known.length) return null;
  const word = kinds.size > 1 ? "how each was worked out" : kinds.has("official") ? "official method" : kinds.has("estimated") ? "estimated" : "typed in";
  return <>
    <button type="button" data-nine-help onClick={() => setOpen(true)} style={{ background: "none", border: "none", padding: "8px 0", minHeight: 44, color: C.sage, fontSize: 13, cursor: "pointer", textAlign: "left", ...style }}>
      Nine-hole handicap{players.length > 1 ? "s" : ""}: {word} <span style={{ color: C.gold, fontWeight: 700 }}>· How?</span></button>
    {open ? <BottomSheet onClose={() => setOpen(false)} maxWidth={460} panelStyle={{ background: C.greenMid }} header={<div style={{ padding: "12px 14px", paddingRight: 44, borderBottom: "1px solid rgba(255,255,255,0.12)", color: C.gold, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", fontWeight: 700 }}>How {players.length > 1 ? "these handicaps are" : "this handicap is"} calculated</div>}>
      <div data-nine-sheet>
        {players.map((p) => <One key={p.id} p={p} coursePar={coursePar} holes={holes} />)}
        {allowance != null && allowance !== 100 ? <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.5, marginTop: 16 }}>These are course handicaps. The game&apos;s {allowance}% allowance is taken from the unrounded number.</div> : null}
      </div>
    </BottomSheet> : null}
  </>;
}
