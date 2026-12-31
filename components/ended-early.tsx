"use client";
/** 212.214 (owner, Dec 30 and 31: "the method of estimating … should be clearly shown in the round summary and when the round is ended early"; mockups
 *  approved): how a round of fewer than 18 holes counts toward the index. Every number comes from lib/golf differentialParts, in strokes over par. */
import React from "react";
import { C, Round, differentialParts, diffOf, handicapView, overPar, played, roundHoleCount, signed, strokesOf, toParStr } from "@/lib/golf";
import { holeRanges } from "@/lib/finish-gaps";

const rowStyle: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 10px", paddingLeft: 0, paddingRight: 0, color: C.cream, fontSize: 14, lineHeight: 1.45 };
export function PartRow({ what, value, total }: { what: string; value: string; total?: boolean }) {
  return <div style={{ ...rowStyle, ...(total ? { color: C.gold, borderTop: "1px solid rgba(255,255,255,.18)", marginTop: 4, paddingTop: 8 } : {}) }}><span>{what}</span><b style={{ whiteSpace: "nowrap" }}>{value}</b></div>;
}
const isOneNine = (hs: { hole_number: number }[]) => hs.every((h) => h.hole_number <= 9) || hs.every((h) => h.hole_number >= 10);
const parts2 = (x: number) => String(Math.round(Math.abs(x) * 100) / 100);   // a nine's parts keep two decimals, so they add up to the total
const note: React.CSSProperties = { color: C.sage, fontSize: 13, lineHeight: 1.5, marginTop: 6 };
export const holesLabel = (h: number[]) => `Hole${h.length === 1 ? "" : "s"} ${holeRanges(h)}`;

/** In the question before a round is finished short of its holes. */
export function FinishEarlyBody({ round: open }: { round: Round }) {
  const round = { ...open, status: "final" };   // what it will be once finished: a round still in progress has no nine-hole rating (handicapView)
  const p = differentialParts(round), n = played(round).length;
  return <div data-finish-early={p?.finish ? "typical" : p ? "nine" : "no"} style={{ background: C.green, border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px" }}>
    <div style={{ color: C.cream, fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{p?.finish ? "It still counts toward your BNN index" : p ? "It counts as a nine-hole round" : "It won’t count toward your BNN index"}</div>
    {p?.finish ? <>
      <PartRow what={`Your ${n} holes`} value={String(strokesOf(round))} />
      <PartRow what={`${holesLabel(p.finish.holes)}, a typical finish`} value={overPar(p.finish.over)} />
      <div style={note}>A typical round is about 3 strokes worse than your handicap. We share that over the holes you didn’t play.</div>
    </> : p ? <>
      <PartRow what="Your nine holes" value={String(strokesOf(round))} />
      <div style={note}>For your index, the nine you didn’t play counts as half of a typical round, which is about 3 strokes worse than your index.</div>
    </> : <div style={note}>{n < 9 ? "A round needs at least 9 holes." : n === 9 && !isOneNine(played(round)) ? "Nine holes count only when they’re the front nine or the back nine." : "The course rating, slope, par or your handicap is missing."} Your scores are still saved.</div>}
  </div>;
}

/** On the round's own page. Nothing for 18 holes, a total only, or a round that doesn't count. */
export function EndedEarlyCard({ round, onHow }: { round: Round; onHow: () => void }) {
  const p = differentialParts(round), n = roundHoleCount(round);
  if (!p || n < 9 || n > 17) return null;
  const f = p.finish, gross = strokesOf(round), cap = p.adjusted - gross;
  const tail = f ? f.holes[f.holes.length - 1] === 18 && f.holes[0] === 18 - f.holes.length + 1 : (round.holes?.length ?? 0) === 18 || handicapView(round) !== round;   // a game posts only the holes with a score
  return <div data-ended-early={f ? "typical" : "nine"} style={{ background: C.greenLight, borderRadius: 12, padding: "12px 14px", marginTop: 14, border: `1px solid ${C.gold}` }}>
    <div style={{ color: C.cream, fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{f ? (tail ? `Ended early: ${n} of 18 holes` : `${n} of 18 holes have a score`) : tail ? "Ended early: 9 of 18 holes" : "Nine-hole round"}</div>
    <PartRow what={f ? `Your ${n} holes` : "Your nine holes"} value={`${gross} · ${toParStr(diffOf(round))}`} />
    {cap ? <PartRow what="Net double bogey, the most a hole counts" value={signed(cap, 0)} /> : null}
    {f ? <>
      <PartRow what={`${holesLabel(f.holes)}, a typical finish`} value={signed(f.over)} />
      <PartRow total what="For your index, 18 holes" value={signed(diffOf(round) + cap + f.over)} />
    </> : <>
      <PartRow what="As a differential" value={(p.raw < 0 ? "−" : "") + parts2(p.raw)} />
      <PartRow what="The nine not played, half a typical round" value={`+${parts2(p.expected)}`} />
      <PartRow total what="Differential, 18 holes" value={p.total.toFixed(1)} />
    </>}
    <div style={note}>Your card stays {gross}. Games never use this.</div>
    <button type="button" data-ended-how onClick={onHow} style={{ background: "none", border: "none", padding: "8px 0", minHeight: 44, color: C.gold, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>How it’s calculated ›</button>
  </div>;
}

const box: React.CSSProperties = { background: C.greenLight, borderRadius: 12, padding: "12px 14px", marginTop: 12 };
const head: React.CSSProperties = { color: C.cream, fontSize: 14, fontWeight: 700, marginBottom: 4 };
/** "How it's calculated" for 9 to 17 holes: what a typical finish is, then the round. */
export function ShortRoundSteps({ round }: { round: Round }) {
  const p = differentialParts(round); if (!p) return null;
  const v = handicapView(round), ownNine = !!round.nines && v !== round && (round.nines.front?.rating === v.rating || round.nines.back?.rating === v.rating);
  const f = p.finish, one = (x: number) => String(Math.round(x * 10) / 10).replace("-", "−"), hcp = (x: number) => (x < 0 ? `+${one(-x)}` : one(x)), capped = p.adjusted !== strokesOf(round), n = f?.holes.length ?? 9;
  return <div data-short-steps={f ? "typical" : "nine"}>
    <div style={{ ...box, marginTop: 0 }}>
      <div style={head}>{f ? "What’s a typical finish?" : "What’s a typical nine?"}</div>
      <PartRow what={f ? "Your handicap here" : "Your index"} value={hcp(f ? f.handicap : (p.index as number))} />
      <PartRow what="A typical round is worse by" value="+ 3" />
      {f ? <PartRow what="So over 18 holes" value={overPar(f.handicap + 3)} /> : null}
      {f ? <PartRow total what={`For ${n} hole${n === 1 ? "" : "s"} (${one(f.handicap + 3)} ÷ 18${n === 1 ? "" : ` × ${n}`})`} value={overPar(f.over)} />
        : <PartRow total what="Half, for the nine not played" value={parts2(p.expected)} />}
      {!f && (p.index as number) < -3 ? <div style={note}>It never goes below 0.</div> : null}
    </div>
    <div style={box}>
      <div style={head}>Your round</div>
      <PartRow what={f ? `${p.played} holes played` : "Nine holes played"} value={one(p.adjusted)} />
      {f ? <>
        <PartRow what={`${holesLabel(f.holes)}: par ${f.par}, ${f.over < 0 ? "less" : "plus"} ${Math.abs(f.over).toFixed(1)}`} value={(f.par + f.over).toFixed(1)} />
        <PartRow total what="18-hole score" value={p.score.toFixed(1)} />
        <div style={note}>Against this course ({p.rating} / {p.slope}), {p.score.toFixed(1)} is a differential of <b style={{ color: C.cream }}>{p.total.toFixed(1)}</b>.</div>
      </> : <>
        <PartRow what={`Against this nine (${p.rating} / ${p.slope})`} value={(p.raw < 0 ? "−" : "") + parts2(p.raw)} />
        <PartRow what="The nine not played" value={`+${parts2(p.expected)}`} />
        <PartRow total what="Differential, 18 holes" value={p.total.toFixed(1)} />
      </>}
      {!f && v !== round ? <div style={note}>{ownNine ? "The rating and slope are this nine’s own." : `This nine has no rating of its own, so it’s estimated from the 18-hole rating, ${round.rating}.`}</div> : null}
      {capped ? <div style={note}>Your card says {strokesOf(round)}. No hole counts for more than a net double bogey.</div> : null}
    </div>
    <div style={{ ...note, marginTop: 12 }}>GHIN also uses an expected score for holes not played. The USGA doesn’t publish its figures, so this is BNN’s estimate. It’s used only for your differential and index, never in a game.</div>
  </div>;
}
