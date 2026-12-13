"use client";
/**
 * The head-to-head card (212.137, owner): one match, hole by hole — "how am I 1 up thru 11". Both players' gross and
 * net, each player's own stroke glyphs, who won the hole, the running state after it; above it what is needed from here;
 * below it the strokes still to come and the swing. One component for a Colosseum match and a singles match: the
 * numbers come from lib/head-to-head, which takes gross and strokes per hole — whatever basis the format uses — and
 * `basis` names that basis so the glyph is the scorecard's (185.0: circle = course handicap, triangle = off the opponent).
 * The viewer's own pair of columns is shaded; "a" is always the viewer when they are in the match.
 */
import React from "react";
import { C } from "@/lib/golf";
import { btn, strokeGlyph } from "@/components/ui";
import { headToHead, h2hStateLabel, h2hNeededLine, runningLabel, type H2HSide } from "@/lib/head-to-head";
import type { MatchHoleMeta } from "@/lib/golf";

export function HeadToHeadCard({ holes, a, b, aIsViewer = true, basis, stakes, onBack, backLabel = "‹ Back", host = "green" }: {
  holes: MatchHoleMeta[]; a: H2HSide; b: H2HSide; aIsViewer?: boolean;
  /** which strokes these are: "course" (a Colosseum — each player's own card) or "opponent" (singles — off the difference) */
  basis: "course" | "opponent";
  /** "You give 9 · net v net" — the format's own words for the strokes */
  stakes?: string | null;
  onBack?: () => void; backLabel?: string;
  /** the ground the card sits on: the green page, or a greenLight panel (singles' Details) — the boxes keep contrast either way */
  host?: "green" | "greenLight";
}) {
  // the strokes are the callers' strokeSets (the course set for a Colosseum, the opponent set for singles), consumed as data
  const sets = { a: a.strokes, b: b.strokes };
  const h = headToHead(holes, { ...a, strokes: sets.a }, { ...b, strokes: sets.b });
  const label = h2hStateLabel(h);
  const needed = h2hNeededLine(h, b.name);
  const color = h.status.thru === 0 ? C.sage : h.status.lead > 0 ? C.underDark : h.status.lead < 0 ? C.overRedDark : C.cream;
  const box: React.CSSProperties = { background: host === "greenLight" ? C.green : C.greenLight, borderRadius: 12, padding: "8px 12px", marginTop: 10, fontSize: 12 };
  // cells carry vertical padding only (the scale's "8px 0"); the fixed columns do the horizontal spacing
  // 212.142 (owner: "see how we show this with other scorecards"): four-ball's hole detail convention — uppercase faint
  // headers, the hole winner's net in bold green, the running state as the app's short "2UP" / "1DN" / "AS"
  const th: React.CSSProperties = { color: C.faint, fontSize: 11, padding: "8px 0", textAlign: "center", borderBottom: `1px solid ${C.line}`, fontWeight: 700, letterSpacing: 0.5 };
  const td: React.CSSProperties = { padding: "8px 0", textAlign: "center", borderBottom: `1px solid ${C.line}`, fontVariantNumeric: "tabular-nums", fontSize: 12 };
  // a long name takes two lines rather than an ellipsis (owner: "instead of cutting off Chris' name display it on 2 lines")
  const wrap: React.CSSProperties = { whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.25, verticalAlign: "bottom" };
  const WIN = "#1A7A3C";
  const mine: React.CSSProperties = { background: C.cellChip };
  const glyphColor = basis === "opponent" ? C.basisOpponent : C.basisCourse;
  const dash = <span style={{ color: C.faint }}>–</span>;
  // the scorecard's glyph for this basis, up to three — the same shape and colour as on the card
  const g = (v: number | null, strokes: number) => v == null ? dash : (
    <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", lineHeight: 1.2 }}>
      <span>{v}</span>
      {strokes > 0 ? <span style={{ display: "inline-flex", gap: 1, marginTop: 2 }}>{Array.from({ length: Math.min(strokes, 3) }).map((_, i) => strokeGlyph(basis, glyphColor, false, i))}</span> : null}
    </span>
  );
  const sum = (rows: typeof h.rows) => rows.reduce((acc, r) => ({ ag: acc.ag + (r.aGross || 0), an: acc.an + (r.aNet || 0), bg: acc.bg + (r.bGross || 0), bn: acc.bn + (r.bNet || 0) }), { ag: 0, an: 0, bg: 0, bn: 0 });
  const nine = holes.length === 18 ? sum(h.rows.slice(0, 9)) : null;
  const back = holes.length === 18 ? sum(h.rows.slice(9)) : null;
  const tot = sum(h.rows);
  // 212.149: a span's state is the lead after its LAST hole AS PLAYED (a start on 10 plays 10–18 first, so OUT ends the round)
  const lastLead = (idx: number[]) => { for (let k = h.order.length - 1; k >= 0; k--) { const i = h.order[k]; if (idx.includes(i) && h.rows[i].lead != null) return h.rows[i].lead; } return null; };
  const span = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => from + k);
  const totalRow = (key: string, name: string, t: typeof tot, lead: number | null) => (
    <tr {...{ [key]: "" }}><td style={{ ...td, textAlign: "left", paddingLeft: 12, fontWeight: 800, background: C.cellChip, fontSize: 11, letterSpacing: 0.5 }}>{name}</td>
      <td style={{ ...td, fontWeight: 800, background: C.cellChip }}>{t.ag || ""}</td><td style={{ ...td, fontWeight: 800, background: C.cellChip }}>{t.an || ""}</td>
      <td style={{ ...td, fontWeight: 800, background: C.cellChip }}>{t.bg || ""}</td><td style={{ ...td, fontWeight: 800, background: C.cellChip }}>{t.bn || ""}</td>
      <td style={{ ...td, background: C.cellChip }} /><td style={{ ...td, textAlign: "right", paddingRight: 12, fontWeight: 800, background: C.cellChip, color: C.faint }}>{runningLabel(lead)}</td></tr>
  );
  return (
    <div data-h2h-card style={{ marginTop: 10 }}>
      {onBack && <button type="button" data-h2h-back onClick={onBack} style={{ ...btn(false), fontSize: 12 }}>{backLabel}</button>}
      {/* the names wrap; the match state never does (owner, Dec 1: results on three lines read poorly) */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginTop: onBack ? 8 : 0 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: C.cream, fontSize: 20, fontWeight: 800, overflowWrap: "anywhere" }}>{a.name} v {b.name}</div>
          {stakes && <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{stakes}</div>}
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div data-h2h-state style={{ color, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, whiteSpace: "nowrap" }}>{label}</div>
          <div style={{ color: C.sage, fontSize: 11, whiteSpace: "nowrap" }}>{h.status.thru === 0 ? "" : h.status.decided ? `final · thru ${h.status.thru}` : `thru ${h.status.thru} · ${h.needed.remaining} to play`}</div>
        </div>
      </div>
      {(needed.mine || needed.theirs) && (
        <div data-h2h-needed style={{ ...box, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span><b style={{ color: C.cream }}>{aIsViewer ? "To win: " : `${a.name}: `}</b><span style={{ color: C.cream }}>{needed.mine}</span></span>
          <span style={{ color: C.sage, textAlign: "right" }}>{needed.theirs}</span>
        </div>
      )}
      <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>MATCH PROGRESSION</div>
      {/* 212.140 (owner, Dec 1: "make it fit the width of the phone, I don't want to scroll left to right"): a fixed-layout
          table at 100% — percentage columns, each player's name spanning their gross / net pair, par · index under the
          hole number — so it fits a 320px phone with no horizontal scroll */}
      <div style={{ background: C.card, color: C.ink, borderRadius: 12, padding: "8px 0", marginTop: 6 }}>
        <table data-h2h-table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
          <colgroup>
            <col style={{ width: "17%" }} /><col style={{ width: "16%" }} /><col style={{ width: "12%" }} />
            <col style={{ width: "16%" }} /><col style={{ width: "12%" }} /><col style={{ width: "11%" }} /><col style={{ width: "16%" }} />
          </colgroup>
          <thead>
            <tr>
              <th style={th} />
              <th colSpan={2} data-h2h-name="a" style={{ ...th, ...(aIsViewer ? mine : {}), ...wrap, letterSpacing: 0 }}>{a.name}</th>
              <th colSpan={2} data-h2h-name="b" style={{ ...th, ...wrap, letterSpacing: 0 }}>{b.name}</th>
              <th style={th} /><th style={th} />
            </tr>
            <tr>
              <th style={{ ...th, textAlign: "left", paddingLeft: 10, letterSpacing: 0 }}>HOLE</th>
              <th style={{ ...th, ...(aIsViewer ? mine : {}), letterSpacing: 0 }}>GROSS</th><th style={{ ...th, ...(aIsViewer ? mine : {}), letterSpacing: 0 }}>NET</th>
              <th style={{ ...th, letterSpacing: 0 }}>GROSS</th><th style={{ ...th, letterSpacing: 0 }}>NET</th>
              <th style={{ ...th, letterSpacing: 0 }}>WON</th><th style={{ ...th, textAlign: "right", paddingRight: 10, letterSpacing: 0 }}>MATCH</th>
            </tr>
          </thead>
          <tbody>
            {h.rows.map((r, i) => (
              <React.Fragment key={r.hole}>
                <tr data-h2h-row={r.hole}>
                  <td style={{ ...td, textAlign: "left", paddingLeft: 12 }}>
                    <div style={{ color: C.ink, fontWeight: 800, fontSize: 12 }}>{r.hole}</div>
                    <div style={{ color: C.faint, fontSize: 11, whiteSpace: "nowrap" }}>{r.par}{r.si != null ? ` · ${r.si}` : ""}</div>
                  </td>
                  <td style={{ ...td, ...(aIsViewer ? mine : {}) }}>{g(r.aGross, r.aStrokes)}</td><td style={{ ...td, ...(aIsViewer ? mine : {}), fontWeight: r.result === "a" ? 800 : 400, color: r.result === "a" ? WIN : C.ink }}>{r.aNet ?? dash}</td>
                  <td style={td}>{g(r.bGross, r.bStrokes)}</td><td style={{ ...td, fontWeight: r.result === "b" ? 800 : 400, color: r.result === "b" ? WIN : C.ink }}>{r.bNet ?? dash}</td>
                  {/* won = green, lost = ink (never the scorecard's under-par red), halved = faint */}
                  <td style={{ ...td, fontWeight: 800, color: r.result === "a" ? WIN : r.result === "b" ? C.ink : C.faint }}>{r.result === "a" ? "W" : r.result === "b" ? "L" : r.result === "half" ? "½" : ""}</td>
                  <td style={{ ...td, textAlign: "right", paddingRight: 12, fontWeight: 800, whiteSpace: "nowrap", color: r.lead == null || r.lead === 0 ? C.faint : r.lead > 0 ? WIN : C.ink }}>{runningLabel(r.lead)}</td>
                </tr>
                {nine && i === 8 && totalRow("data-h2h-out", "OUT", nine, lastLead(span(0, 9)))}
                {back && i === 17 && totalRow("data-h2h-in", "IN", back, lastLead(span(9, 18)))}
                {i === h.rows.length - 1 && totalRow("data-h2h-tot", "TOT", tot, h.status.thru ? h.status.lead : null)}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {(h.strokesToCome.a.length || h.strokesToCome.b.length || h.swing.aBest || h.swing.bBest) ? (
        <div data-h2h-extras style={{ ...box, lineHeight: 1.6 }}>
          {(h.strokesToCome.a.length || h.strokesToCome.b.length) ? (
            <div><b style={{ color: C.cream }}>Strokes to come</b> <span style={{ color: C.sage }}>· {a.name}: {h.strokesToCome.a.join(", ") || "none"} · {b.name}: {h.strokesToCome.b.join(", ") || "none"}</span></div>
          ) : null}
          {(h.swing.aBest || h.swing.bBest) ? (
            <div><b style={{ color: C.cream }}>The swing</b> <span style={{ color: C.sage }}>· {[h.swing.aBest ? `${a.name}'s best ${h.swing.aBest.lead} up (after ${h.swing.aBest.after})` : null, h.swing.bBest ? `${b.name}'s best ${h.swing.bBest.lead} up (after ${h.swing.bBest.after})` : null].filter(Boolean).join(" · ")}</span></div>
          ) : null}
        </div>
      ) : null}
      <div style={{ color: C.sage, fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>Net scores drive the running match position. {basis === "opponent" ? "Triangles are strokes off your opponent" : "Circles are each player's own strokes"}; "Won" is who took each hole on net (W / L / ½), "Match" the state after it — UP, DN or AS (all square).</div>
    </div>
  );
}
