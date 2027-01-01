"use client";
// 212.199 (owner, Dec 27): the Ryder Cup report — each player's record, the best pairs and every match behind them — and the
// Cup's ending: who won, by how much, and the top scorer. The numbers are lib/cup-report.
import React, { useState } from "react";
import { C } from "@/lib/golf";
import { noSplit } from "@/lib/no-split";
import { fmtCompetitionPoints as pts, competitionFormatLabel } from "@/lib/competition";
import { recordText, resultFor, type CupMatch, type CupState, type cupReport } from "@/lib/cup-report";
import { shortNamer } from "@/lib/short-names";
import { TeamHead } from "@/components/game/team-tag";

type Report = ReturnType<typeof cupReport>;
type Side = { name: string; color: string };
const eyebrow: React.CSSProperties = { color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1.2 };
const cell: React.CSSProperties = { padding: "8px 0", borderTop: `1px solid ${C.borderGreen}`, color: C.cream, fontSize: 13 };

/** The square status tag of a Cup: FINAL in gold, the rest outlined. */
export function CupTag({ state }: { state: CupState["state"] }) {
  const final = state === "final";
  return <span data-cup-tag={state} style={{ flex: "none", whiteSpace: "nowrap", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800, background: final ? C.gold : "transparent", color: final ? "#0E241B" : C.cream, border: `1px solid ${final ? C.gold : C.sage}` }}>
    {final ? "FINAL" : state === "not_started" ? "Not started" : state === "to_lock" ? "All played" : "In progress"}</span>;
}

/** The top of a finished Cup's page. */
export function CupFinalBanner({ st, top }: { st: CupState; top: Report["top"] }) {
  return (
    <div data-cup-final style={{ textAlign: "center", marginTop: 12 }}>
      <CupTag state="final" />
      <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, marginTop: 8, overflowWrap: "anywhere" }}>🏆 {st.headline}</div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>{st.matches} match{st.matches === 1 ? "" : "es"} over {st.sessions} session{st.sessions === 1 ? "" : "s"}</div>
      {top.length ? <div style={{ color: C.cream, fontSize: 13, marginTop: 4 }}>Top scorer{top.length === 1 ? "" : "s"}: <b>{top.slice(0, 3).map((t) => t.name).join(", ")}{top.length > 3 ? ` and ${top.length - 3} more` : ""}</b>, {pts(top[0].points)} point{top[0].points === 1 ? "" : "s"}</div> : null}
    </div>
  );
}

export function CupReport({ report, a, b, roster, meId }: { report: Report; a: Side; b: Side; roster: { user_id: string; display_name: string }[]; meId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [allPairs, setAllPairs] = useState(false);
  if (!report.decided) return null;
  const side = (t: "A" | "B") => (t === "A" ? a : b), short = shortNamer(roster), nm = (id: string) => short(roster.find((p) => p.user_id === id), "?");
  const num: React.CSSProperties = { ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const th: React.CSSProperties = { color: C.sage, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "8px 0" };
  const line = (m: CupMatch, id: string) => {
    const mine = m.a.includes(id) ? m.a : m.b, theirs = mine === m.a ? m.b : m.a, mates = mine.filter((x) => x !== id);
    return <div key={m.key} data-cup-match style={{ display: "flex", gap: 10, padding: "8px 0", borderTop: `1px solid ${C.borderGreen}` }}>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", color: C.cream, fontSize: 13, overflowWrap: "anywhere" }}>{mates.length ? `With ${mates.map(nm).join(" and ")} v ` : "v "}{theirs.map(nm).join(" and ")}</span>
        <span style={{ color: C.sage, fontSize: 11 }}>{m.session} · {competitionFormatLabel(m.format as never)}</span></span>
      <span style={{ color: C.cream, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>{noSplit(resultFor(m, id))}</span></div>;
  };
  const teams = ["A", "B"] as const, pairsOf = (t: "A" | "B") => report.pairs.filter((p) => p.team === t);
  return (
    <div data-cup-report>
      <div style={{ background: C.greenLight, borderRadius: 14, padding: "12px 14px" }}>
        <div style={eyebrow}>PLAYERS</div>
        <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Tap a player for their matches.</div>
        {/* 212.216 (owner, mockup B2): a table per team, best first — the team is said once, over its own players */}
        {teams.filter((t) => report.players.some((p) => p.team === t)).map((t) => <React.Fragment key={t}>
        <TeamHead team={{ name: side(t).name, colour: side(t).color }} style={{ fontSize: 14, marginTop: 14 }} />
        <table data-cup-team-table={t} style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <colgroup><col /><col style={{ width: 48 }} /><col style={{ width: 62 }} /><col style={{ width: 50 }} /></colgroup>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>Player</th><th style={th}>Played</th><th style={th}>W-L-H</th><th style={th}>Points</th></tr></thead>
          <tbody>{report.players.filter((p) => p.team === t).map((p) => {
            const on = open === p.userId, mine = report.matches.filter((m) => m.a.includes(p.userId) || m.b.includes(p.userId));
            return <React.Fragment key={p.userId}>
              <tr data-cup-player={p.name}>
                <td style={{ ...cell, paddingTop: 0, paddingBottom: 0 }}><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : p.userId)} style={{ width: "100%", minHeight: 44, background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", color: C.cream, fontSize: 13, fontWeight: p.userId === meId ? 800 : 600, overflowWrap: "anywhere" }}>
                  {p.name}</button></td>
                <td style={num}>{p.played}</td><td style={num}>{recordText(p)}</td><td style={{ ...num, fontWeight: 800 }}>{pts(p.points)}</td>
              </tr>
              {on ? <tr><td colSpan={4} style={{ padding: 0, paddingLeft: 12, paddingBottom: 8 }}>{mine.length ? mine.map((m) => line(m, p.userId)) : <div style={{ color: C.sage, fontSize: 12 }}>No matches yet.</div>}</td></tr> : null}
            </React.Fragment>;
          })}</tbody>
        </table></React.Fragment>)}
      </div>
      {report.pairs.length ? <div data-cup-pairs style={{ background: C.greenLight, borderRadius: 14, padding: "12px 14px", marginTop: 10 }}>
        <div style={eyebrow}>BEST PAIRS</div>
        {teams.filter((t) => pairsOf(t).length).map((t) => <React.Fragment key={t}>
          <TeamHead team={{ name: side(t).name, colour: side(t).color }} style={{ fontSize: 14, marginTop: 12 }} />
          {(allPairs ? pairsOf(t) : pairsOf(t).slice(0, 3)).map((p) => <div key={p.ids.join()} data-cup-pair style={{ display: "flex", gap: 10, ...cell }}><span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{p.name}</span><span style={{ whiteSpace: "nowrap" }}>{recordText(p)}</span><b style={{ whiteSpace: "nowrap", minWidth: 40, textAlign: "right" }}>{pts(p.points)}</b></div>)}
        </React.Fragment>)}
        {teams.some((t) => pairsOf(t).length > 3) ? <button type="button" onClick={() => setAllPairs((v) => !v)} style={{ background: "none", border: "none", color: C.gold, fontSize: 12, fontWeight: 800, minHeight: 44, padding: 0, cursor: "pointer" }}>{allPairs ? "Show each team's best three" : `Show all ${report.pairs.length} pairs`}</button> : null}
      </div> : null}
    </div>
  );
}
