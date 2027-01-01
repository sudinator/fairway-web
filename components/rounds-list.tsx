"use client";

import { YearSection } from "@/components/year-section";
import { byYear, openAtFirst, LIST_PAGE } from "@/lib/by-year";
import React, { useEffect, useState, useCallback } from "react";
import {
  C, Round, Hole, courseHandicap, strokesReceived, allocateStrokes, stablefordPts, validateStrokeIndexes,
  played, strokesOf, diffOf, puttsOf, pensOf, ptsOf, toParStr, fmtDate, isGrossOnly, hasHoleDetail,
  girStats, firStats, pct, fracPct, holeBuckets, avgByPar, roundDifferential, handicapView, runningHandicap, threePuttsPerRound, estimatedStablefordPts, hasEstimatedStableford, stablefordDisplay, holesOf, partialHandicapInfo,
} from "@/lib/golf";
import { penaltyLabel } from "@/lib/round-penalties";
import { btn, inputStyle, Eyebrow, StatCard, NumPicker, ScoreEntryCard, ScoreViewCard, Wordmark } from "@/components/ui";
import { roundStatCompleteness, statHoleList } from "@/lib/round-stats";
import type { TeamRound } from "@/lib/team-rounds";

export function RoundsList({ rounds, onOpen }: { rounds: Round[]; onOpen: (r: Round) => void }) {
  if (!rounds.length)
    return (
      <div style={{ background: C.greenLight, borderRadius: 14, padding: 28, color: C.sage, textAlign: "center" }}>
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, marginBottom: 6 }}>No rounds yet</div>
        <div style={{ fontSize: 13, lineHeight: 1.5 }}>Tap <b style={{ color: C.cream }}>＋ New round</b> at the top to log your first one — go hole-by-hole for full stats, or enter a quick total for a past round. Games you finish show up here automatically too.</div>
      </div>
    );
  return <RoundsByYear rounds={rounds} onOpen={onOpen} />;
}

/** 212.209 (owner, Dec 30; mockup 23): under the year they were played, newest first; the newest year open, 20 at a time. An unfinished round is
 *  above the tabs already (RoundRecovery), with Resume, so it isn't listed twice. */
function RoundsByYear({ rounds, onOpen }: { rounds: Round[]; onOpen: (r: Round) => void }) {
  const years = React.useMemo(() => byYear(rounds, (r) => r.played_at), [rounds]);
  const [openYears, setOpenYears] = React.useState<Set<number> | null>(null), [shown, setShown] = React.useState<Record<number, number>>({});
  const open = openYears ?? openAtFirst(years);
  return <div>{years.map((y) => { const limit = shown[y.year] ?? LIST_PAGE; return (
    <YearSection key={y.year} year={y.year} noun="round" count={y.items.length} open={open.has(y.year)} shown={Math.min(limit, y.items.length)}
      onToggle={() => { const next = new Set(open); if (next.has(y.year)) next.delete(y.year); else next.add(y.year); setOpenYears(next); }} onMore={() => setShown((m) => ({ ...m, [y.year]: limit + LIST_PAGE }))}>
      {y.items.slice(0, limit).map((r) => <RoundRow key={r.id} r={r} onOpen={onOpen} />)}
    </YearSection>); })}</div>;
}

export function RoundRow({ r, onOpen }: { r: Round; onOpen: (r: Round) => void }) {
  const completeness = roundStatCompleteness(r.holes);
  const puttNudge = completeness.shouldNudgePutts;
  const fwNudge = completeness.shouldNudgeFairways;
  const hasNudge = puttNudge || fwNudge;
  // 212.129 (owner: "show the score 90 +19 on the right and then the stableford points below it, so we have more room
  // for the round description on the left"): the same two-column grid as the Games list — the description on the
  // left, a fixed results column on the right (score and to-par, then the points beneath); the stats nudge runs the
  // full width underneath.
  const partial = !isGrossOnly(r) && played(r).length > 0 && played(r).length < 18;
  return (
    <div onClick={() => onOpen(r)} data-round-row={r.id}
      style={{ background: C.greenLight, borderRadius: 12, padding: "13px 16px", marginTop: 10, cursor: "pointer",
        display: "grid", gridTemplateColumns: "minmax(0, 1fr) 96px", columnGap: 12, rowGap: 6, alignItems: "start" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: C.cream, fontWeight: 700, fontSize: 15 }}>
          {r.course}{r.tee_name ? ` · ${r.tee_name}` : ""}
          {r.game_id ? <span style={{ background: C.greenLight, color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 0.5, padding: "2px 7px", borderRadius: 6, marginLeft: 8, verticalAlign: "middle" }}>🏆 GAME</span> : null}
        </div>
        <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>
          {r.group_name ? `${r.group_name} · ` : ""}{fmtDate(r.played_at)}{(() => { const v = handicapView(r); return v.rating != null && v.slope != null ? ` · ${v.rating}/${v.slope}` : ""; })()} · {played(r).length}/{holesOf(r)} holes{(() => { const i = partialHandicapInfo(r); return i ? ` · ${i.filled} estimated for index` : ""; })()} · GIR {pct(girStats([r]))} · FW {pct(firStats([r]))} · {puttsOf(r)} putts{penaltyLabel(r, false) ? ` · ${penaltyLabel(r, false)}` : ""}
        </div>
      </div>
      <div data-round-result style={{ textAlign: "right" }}>
        <div style={{ whiteSpace: "nowrap" }}>
          <span style={{ color: C.cream, fontSize: 20, fontWeight: 800, fontFamily: "Georgia, serif" }}>{strokesOf(r)}</span>
          <span style={{ color: C.cream, fontSize: 14, fontWeight: 700, marginLeft: 6 }}>{toParStr(diffOf(r))}</span>
        </div>
        {partial ? <div style={{ color: C.sage, fontSize: 11, fontWeight: 700 }}>thru {played(r).length}</div> : null}
        <div style={{ marginTop: 6 }}>
          <span data-round-points style={{ display: "inline-block", background: C.cream, borderRadius: 8, padding: "4px 10px", color: C.green, fontWeight: 800, fontSize: 12 }}>{stablefordDisplay(r)}</span>
        </div>
      </div>
        {hasNudge && (
          <div style={{ gridColumn: "1 / -1", color: C.gold, fontSize: 12, fontWeight: 700, lineHeight: 1.45 }}>
            {puttNudge && <>Putts not recorded on {completeness.missingPutts.length === 1 ? "hole" : "holes"} {statHoleList(completeness.missingPutts)}. </>}
            {fwNudge && <>Fairways not recorded on {completeness.missingFairways.length === 1 ? "hole" : "holes"} {statHoleList(completeness.missingFairways)}. </>}
            {puttNudge && <>Complete these stats so this round can be included in your Putts / round dashboard trend.</>}
            {!puttNudge && fwNudge && <>Complete the missing stats while the round is still fresh.</>}
          </div>
        )}
    </div>
  );
}


/**
 * 212.7: team rounds (scramble / alternate shot) — played, but never a personal round, so listed separately and
 * never in the Dashboard's statistics. Tapping one opens its game.
 */
export function TeamRoundsList({ items, onOpenGame }: { items: TeamRound[]; onOpenGame: (gameId: string) => void }) {
  if (!items.length) return null;
  return (
    <div data-team-rounds style={{ marginTop: 18 }}>
      <Eyebrow>TEAM ROUNDS</Eyebrow>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>One score per team or side — they count as rounds played, not in your personal stats.</div>
      {items.map((t) => (
        <div key={t.gameId} onClick={() => onOpenGame(t.gameId)} data-team-round
          style={{ background: C.greenLight, borderRadius: 12, padding: "13px 16px", marginTop: 10, cursor: "pointer" }}>
          {/* 212.16: the result — what people look for — bold on the right */}
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ color: C.cream, fontWeight: 700, fontSize: 15, flex: 1, minWidth: 0 }}>
              {t.course}
              <span style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 0.5, marginLeft: 8 }}>{t.format === "scramble" ? "SCRAMBLE" : "ALT SHOT"}</span>
            </span>
            {t.result ? <span data-team-round-result style={{ color: C.cream, fontWeight: 700, fontSize: 14, whiteSpace: "nowrap" }}>{t.result}</span> : null}
          </div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{fmtDate(t.date)} · {t.team} · {t.holes} holes</div>
        </div>
      ))}
    </div>
  );
}
