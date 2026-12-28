"use client";
/**
 * 212.188 (owner, Dec 27: "In the 3 v 3 Lowdown I cannot see the scores for the opposing team — even though it shows the
 * match play score I cannot follow how we got there"): a Lowdown match's ledger. Hole by hole, each team's playing
 * members' net scores with the counted ones highlighted (best N), who won the hole, and the running state — the same
 * idea as the singles and Colosseum match views. Pure: the app's Lowdown board and the live page both render it from
 * lib/lowdown's cards and match (one engine), so the two can't disagree.
 */
import React from "react";
import { C, withPlayStart, playOrder } from "@/lib/golf";
import { CountedMark } from "@/components/game/counted-mark";
import type { LowdownTeamCard, LowdownMatch } from "@/lib/lowdown";

export type LedgerRow = {
  n: number; par: number;
  a: { key: string; net: number | null; counted: boolean; out: boolean }[];
  b: { key: string; net: number | null; counted: boolean; out: boolean }[];
  /** +1 a won the hole, -1 b won, 0 halved, null not decided yet */
  won: 1 | -1 | 0 | null;
  /** the running lead from a's side after this hole (null = not yet) */
  lead: number | null;
};

/** The ledger's rows in PLAY order (212.149: a shotgun start on 10 reads 10…18, 1…9 — the match's progress is kept at each
 *  hole's index by lib/lowdown, so "who won the hole" is the lead's change from the hole played BEFORE it): a's and b's
 *  members' nets, the hole's result and the running lead. */
export function ledgerRows(a: LowdownTeamCard, b: LowdownTeamCard, m: LowdownMatch, holes: { n: number; par: number }[]): LedgerRow[] {
  const cell = (c: LowdownTeamCard, i: number) => c.members.map((k) => {
    const h = c.holes[i];
    return { key: k, net: h?.nets[k] ?? null, counted: !!h?.counted.includes(k), out: !!h?.sitting.includes(k) };
  });
  const hm = withPlayStart(holes, a.start != null && a.start === b.start ? a.start : null);
  let prev = 0;
  return playOrder(hm).map((i) => {
    const h = holes[i];
    const lead = m.progress[i] ?? null;
    let won: LedgerRow["won"] = null;
    if (lead != null) { won = lead > prev ? 1 : lead < prev ? -1 : 0; prev = lead; }
    return { n: h.n, par: h.par, a: cell(a, i), b: cell(b, i), won, lead };
  });
}

/** "AS", or "2 UP" — the leader is the column's colour, so no name is needed */
export const leadText = (lead: number) => (lead === 0 ? "AS" : `${Math.abs(lead)} UP`);

export function LowdownMatchLedger({ a, b, match, holes, nameOf, aColor, bColor }: {
  a: LowdownTeamCard; b: LowdownTeamCard; match: LowdownMatch; holes: { n: number; par: number }[];
  nameOf: (k: string) => string; aColor?: string; bColor?: string;
}) {
  const rows = ledgerRows(a, b, match, holes);
  const ac = aColor ?? C.birdie, bc = bColor ?? C.bogey;
  const w = Math.max(1, a.members.length + b.members.length);
  const memberW = Math.floor(62 / w);
  const th: React.CSSProperties = { color: C.faint, fontSize: 11, fontWeight: 700, textAlign: "center", padding: "8px 0", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.2, verticalAlign: "bottom" };
  const td: React.CSSProperties = { borderTop: `1px solid ${C.line}`, padding: "8px 0", textAlign: "center", fontSize: 13, fontVariantNumeric: "tabular-nums", color: C.ink };
  const net = (x: { net: number | null; counted: boolean; out: boolean }) => x.out ? <span style={{ color: C.faint, fontSize: 11 }}>out</span> : x.net == null ? <span style={{ color: C.faint }}>–</span>
    : x.counted ? <CountedMark>{x.net}</CountedMark> : <span>{x.net}</span>;
  return (
    <div data-lowdown-ledger style={{ background: C.card, color: C.ink, borderRadius: 12, padding: "8px 0" }}>
      <table data-lowdown-ledger-table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
        <colgroup>
          <col style={{ width: "10%" }} />
          {a.members.map((k) => <col key={k} style={{ width: `${memberW}%` }} />)}
          <col style={{ width: "8%" }} />
          {b.members.map((k) => <col key={k} style={{ width: `${memberW}%` }} />)}
          <col style={{ width: `${82 - memberW * w}%` }} />
        </colgroup>
        <thead>
          <tr>
            <th style={th}>HOLE</th>
            {a.members.map((k) => <th key={k} data-ledger-member={k} style={{ ...th, color: ac }}>{nameOf(k)}</th>)}
            <th style={th}>&nbsp;</th>
            {b.members.map((k) => <th key={k} data-ledger-member={k} style={{ ...th, color: bc }}>{nameOf(k)}</th>)}
            <th style={th}>MATCH</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} data-ledger-hole={r.n} data-ledger-won={r.won == null ? undefined : r.won === 1 ? "a" : r.won === -1 ? "b" : "halved"}>
              <td style={{ ...td, fontWeight: 800 }}>{r.n}<span style={{ display: "block", color: C.faint, fontSize: 11, fontWeight: 500 }}>par {r.par}</span></td>
              {r.a.map((x) => <td key={x.key} style={td}>{net(x)}</td>)}
              <td style={{ ...td, fontWeight: 800, color: r.won === 1 ? ac : r.won === -1 ? bc : C.faint }}>{r.won === 1 ? "◀" : r.won === -1 ? "▶" : r.won === 0 ? "–" : ""}</td>
              {r.b.map((x) => <td key={x.key} style={td}>{net(x)}</td>)}
              <td style={{ ...td, fontWeight: 800, fontSize: 12, color: r.lead == null ? C.faint : r.lead > 0 ? ac : r.lead < 0 ? bc : C.ink, whiteSpace: "nowrap" }}>{r.lead == null ? "" : leadText(r.lead)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ color: C.faint, fontSize: 11, margin: "8px 12px 0", lineHeight: 1.5 }}>Net scores; the ones that counted for the team are highlighted. ◀ ▶ who won the hole; the last column is the match after it, in the leader's colour.</div>
    </div>
  );
}
