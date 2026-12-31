"use client";

import { write } from "@/lib/db-write";
import { hit } from "@/lib/db-read";
import { askConfirm } from "@/components/confirm";
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { HScroll } from "@/components/hscroll";
import {
  C, Round, Hole, courseHandicap, strokesReceived, allocateStrokes, stablefordPts, validateStrokeIndexes,
  played, roundHoleCount, strokesOf, diffOf, puttsOf, pensOf, ptsOf, toParStr, fmtDate, isGrossOnly, hasHoleDetail,
  girStats, firStats, pct, fracPct, holeBuckets, avgByPar, roundDifferential, handicapView, runningHandicap, threePuttsPerRound, estimatedStablefordPts, hasEstimatedStableford, stablefordDisplay, adjustedHoleScore, puttDistribution, partialHandicapInfo,
} from "@/lib/golf";
import { aiUsesLeft, recordAiUse, AI_DAILY_LIMIT_VALUE } from "@/lib/draft";
import { createClient } from "@/lib/supabase";

const supabase = createClient();
import { btn, inputStyle, Eyebrow, StatCard, NumPicker, ScoreEntryCard, ScoreViewCard, Wordmark, DifferentialSheet, BottomSheet } from "@/components/ui";
import { ShareRoundModal } from "@/components/share-card";
import { badgesForRound, BADGE_BY_KEY, badgeEvidence, collapseRoundAwards, type Award } from "@/lib/badges";
import { roundStatCompleteness, statHoleList } from "@/lib/round-stats";
import { penaltyLabel } from "@/lib/round-penalties";

const ROUND_TIER_COLOR: Record<string, string> = { common: C.sage, rare: "#7FB8FF", elite: C.gold };

export function RoundDetail({ round, ghinNumber, playerName, priorRounds, userEmail, onBack, backLabel = "‹ Back", onEdit, onDelete, onRoundUpdated }: {
  round: Round; ghinNumber?: string | null; playerName?: string; priorRounds?: Round[]; userEmail?: string | null; onBack: () => void;
  /** 212.173: says where back goes when the round was opened from somewhere other than the list ("‹ Back to the list") */
  backLabel?: string; onEdit: () => void; onDelete: () => void; onRoundUpdated?: (round: Round) => void;
}) {
  const hv = handicapView(round);   // 212.213: nine holes of an eighteen show the nine's rating and handicap
  const gross = isGrossOnly(round);
  const [showGhin, setShowGhin] = useState(false);
  const roundBadges = useMemo(() => {
    const full = [...(priorRounds || []), round];
    const rank: Record<string, number> = { elite: 0, rare: 1, common: 2 };
    return collapseRoundAwards(badgesForRound(full, round.id))
      .map((a) => ({ a, def: BADGE_BY_KEY[a.key] }))
      .filter((x) => x.def)
      .sort((x, y) => rank[x.def.tier] - rank[y.def.tier]);
  }, [priorRounds, round]);
  const [badgeInfo, setBadgeInfo] = useState<{ a: Award; def: typeof BADGE_BY_KEY[string] } | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  return (
    <div>
      {/* Top row: Back on the left, title fills the rest */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <button style={{ ...btn(false), whiteSpace: "nowrap" }} onClick={onBack}>{backLabel}</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 700 }}>
            {round.course}{round.tee_name ? ` · ${round.tee_name}` : ""}
          </div>
          <div style={{ color: C.sage, fontSize: 13 }}>
            {fmtDate(round.played_at)}{hv.rating != null && hv.slope != null ? ` · ${hv.rating}/${hv.slope}` : ""} · {strokesOf(round)}{!gross && played(round).length > 0 && played(round).length < 18 ? ` thru ${played(round).length}` : ""} ({toParStr(diffOf(round))})
            {gross ? ` · ${stablefordDisplay(round)} · total score only${hv.course_handicap != null ? ` · CH ${hv.course_handicap}` : ""}` : ` · ${stablefordDisplay(round)}${hv.course_handicap != null ? ` · CH ${hv.course_handicap}` : ""} · GIR ${fracPct(girStats([round]))} · FW ${fracPct(firStats([round]))} · ${puttsOf(round)} putts${penaltyLabel(round) ? ` · ${penaltyLabel(round)}` : ""}`}
          </div>
        </div>
      </div>
      {/* Action row: Post to GHIN / Share / Edit round / Delete — all on one line,
          flexed so they share the width and stay on a single row on any phone. */}
      <div style={{ display: "flex", gap: 6, flexWrap: "nowrap", alignItems: "center", marginTop: 12 }}>
        <button style={{ ...btn(true), fontSize: 12.5, padding: "8px 8px", whiteSpace: "nowrap", flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
          onClick={() => setShowGhin((v) => !v)}>{showGhin ? "Hide GHIN" : "Post to GHIN"}</button>
        {!gross && <button style={{ ...btn(false), fontSize: 12.5, padding: "8px 8px", whiteSpace: "nowrap", flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
          onClick={() => setShowShare(true)}>📤 Share</button>}
        <button style={{ ...btn(false), fontSize: 12.5, padding: "8px 8px", whiteSpace: "nowrap", flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
          onClick={onEdit}>Edit round</button>
        <button style={{ ...btn(false), background: C.danger, fontSize: 12.5, padding: "8px 8px", whiteSpace: "nowrap", flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
          onClick={async () => { if ((await askConfirm("Delete this round? This can't be undone."))) onDelete(); }}>Delete</button>
      </div>


      {showGhin && <GhinPanel round={round} ghinNumber={ghinNumber} playerName={playerName} />}

      {roundDifferential(round) != null && (
        <button onClick={() => setShowDiff(true)}
          style={{ marginTop: 12, background: C.greenLight, border: `1px solid ${C.borderGreen}`, borderRadius: 10, padding: "9px 13px", display: "flex", alignItems: "center", gap: 8, cursor: "pointer", width: "100%", textAlign: "left" }}>
          <span style={{ color: C.sage, fontSize: 12.5 }}>Differential</span>
          <span style={{ color: C.cream, fontWeight: 800, fontFamily: "Georgia, serif", fontSize: 16 }}>{roundDifferential(round)!.toFixed(1)}</span>
          {round.rating != null && round.slope != null && <span style={{ color: C.sage, fontSize: 12 }}>· {hv.rating}/{hv.slope}</span>}
          <span style={{ flex: 1 }} />
          <span style={{ color: C.gold, fontSize: 12.5, fontWeight: 700 }}>How it’s calculated ›</span>
        </button>
      )}
      {showDiff && <DifferentialSheet round={round} onClose={() => setShowDiff(false)} />}

      {roundBadges.length > 0 && (
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 14, marginTop: 14 }}>
          <Eyebrow>BADGES EARNED THIS ROUND</Eyebrow>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12,
            alignItems: "start", marginTop: 10 }}>
            {roundBadges.map(({ a, def }) => (
              <button key={a.key} onClick={() => setBadgeInfo({ a, def })} aria-label={`${def.label} — how it was earned`}
                style={{ width: "100%", textAlign: "center", background: "none", border: "none",
                  padding: 0, cursor: "pointer", display: "flex", flexDirection: "column",
                  alignItems: "center", gap: 6 }}>
                <div style={{ position: "relative", width: 46, height: 46, margin: "0 auto" }}>
                  <div style={{ width: 46, height: 46, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, background: "radial-gradient(circle at 50% 32%, #20624a, #0e3a2c)", border: `2px solid ${ROUND_TIER_COLOR[def.tier]}`, boxShadow: def.tier !== "common" ? `0 0 12px -4px ${ROUND_TIER_COLOR[def.tier]}` : "none" }}>{def.icon}</div>
                  {a.kind === "count" && (a.value ?? 1) > 1 && (
                    <div style={{ position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, padding: "0 4px", borderRadius: 8, background: C.gold, color: "#1B140A", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 4px rgba(0,0,0,.4)" }}>×{a.value}</div>
                  )}
                </div>
                <div style={{ fontSize: 11, color: C.cream, lineHeight: 1.25, fontWeight: 700 }}>{def.label}</div>
                {a.kind === "best" && a.isRecord && <div style={{ fontSize: 11, color: C.gold, fontWeight: 800, marginTop: 1 }}>new record</div>}
              </button>
            ))}
          </div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 10 }}>Tap a badge to see how you earned it.</div>
        </div>
      )}

      {badgeInfo && (() => {
        const ev = badgeEvidence(badgeInfo.a.key, round);
        const count = badgeInfo.a.kind === "count" ? (badgeInfo.a.value ?? 1) : 0;
        return (
          <BottomSheet onClose={() => setBadgeInfo(null)} maxWidth={420} panelStyle={{ background: C.greenMid }}
            header={
              <div style={{ padding: "16px 44px 12px 16px", borderBottom: "1px solid rgba(255,255,255,0.10)", display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 44, height: 44, flexShrink: 0, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, background: "radial-gradient(circle at 50% 32%, #20624a, #0e3a2c)", border: `2px solid ${ROUND_TIER_COLOR[badgeInfo.def.tier]}` }}>{badgeInfo.def.icon}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: C.cream, fontSize: 16, fontWeight: 800 }}>{badgeInfo.def.label}{count > 1 ? ` ×${count}` : ""}</div>
                  <div style={{ color: C.sage, fontSize: 11, textTransform: "capitalize" }}>{badgeInfo.def.tier} · {badgeInfo.def.category}</div>
                </div>
              </div>
            }>
            <div style={{ color: C.cream, fontSize: 14, lineHeight: 1.6 }}>{ev.text}</div>
            {ev.holes && ev.holes.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
                {ev.holes.map((h) => (
                  <span key={h} style={{ background: C.greenLight, color: C.cream, fontSize: 12, fontWeight: 700, borderRadius: 8, padding: "4px 9px" }}>#{h}</span>
                ))}
              </div>
            )}
            <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.6, marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)" }}>{badgeInfo.def.desc}</div>
          </BottomSheet>
        );
      })()}

      {gross ? (
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 20, marginTop: 14 }}>
          <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 40, fontWeight: 800 }}>{round.gross_score}</div>
          <div style={{ color: C.sage, fontSize: 13, marginTop: 4 }}>
            Total score · {toParStr(diffOf(round))} vs par{round.rating != null && round.slope != null ? ` · differential ${roundDifferential(round)?.toFixed(1) ?? "—"}` : ""}
          </div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 12 }}>
            This round was logged as a total only — it counts toward your handicap and scoring average. Stableford is estimated from total score, par, and course handicap. Add hole-by-hole detail to get exact Stableford, GIR, putts, and par-type stats.
          </div>
          <button style={{ ...btn(true), marginTop: 12 }} onClick={onEdit}>＋ Add hole-by-hole detail</button>
        </div>
      ) : (
        <>
          <StatsReminder round={round} onEdit={onEdit} />
          {(() => {
            const info = partialHandicapInfo(round);
            if (!info) return null;
            const ms = info.missing;
            const contiguous = ms.length > 1 && ms.every((v, i) => i === 0 || v === ms[i - 1] + 1);
            const where = ms.length === 0 ? `${info.filled} holes`
              : contiguous ? `holes ${ms[0]}–${ms[ms.length - 1]}`
              : ms.length === 1 ? `hole ${ms[0]}`
              : ms.length <= 4 ? `holes ${ms.join(", ")}`
              : `${info.filled} holes`;
            return (
              <div style={{ background: C.greenLight, borderRadius: 12, padding: "12px 14px", marginTop: 14, border: `1.5px solid ${C.gold}`, boxShadow: "0 0 0 3px rgba(201,162,39,0.12)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ fontSize: 14 }}>⛳</span>
                  <span style={{ color: "#F4E4B0", fontSize: 13, fontWeight: 800, letterSpacing: 0.3 }}>Partial round — counts toward your handicap</span>
                </div>
                <div style={{ color: "#CFE3D6", fontSize: 12, lineHeight: 1.55, marginTop: 6 }}>
                  {info.played} holes scored · {where} counted as <b style={{ color: C.cream }}>net par</b>. Under WHS a 9–17-hole round still counts, with unplayed holes filled at net par.
                </div>
              </div>
            );
          })()}
          <RoundStats round={round} />
          <AiAnalysis round={round} priorRounds={priorRounds || []} userEmail={userEmail} onRoundUpdated={onRoundUpdated} />
          <div style={{ marginTop: 14 }}><ScoreViewCard round={round} /></div>
        </>
      )}
      {showShare && <ShareRoundModal round={round} playerName={playerName} onClose={() => setShowShare(false)} />}
    </div>
  );
}

// After a hole-by-hole round, gently flag stats the player started tracking but
// left blank. Only shows for players who track stats at all (never nags the rest);
// par 3s are excluded from the fairway check.
function StatsReminder({ round, onEdit }: { round: Round; onEdit: () => void }) {
  const info = roundStatCompleteness(round.holes);
  const tracks = info.puttHoles > 0 || info.fairwayHoles > 0;
  if (!tracks) return null;
  const noPutts = info.missingPutts;
  const noFw = info.missingFairways;
  if (noPutts.length === 0 && noFw.length === 0) return null;
  const list = (a: number[]) => (a.length > 8 ? `${a.length} holes` : statHoleList(a));
  return (
    <div style={{ background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 14, padding: "14px 16px", marginTop: 14 }}>
      <div style={{ color: C.gold, fontWeight: 800, fontSize: 13, letterSpacing: ".04em", textTransform: "uppercase" }}>A few stats are blank</div>
      <div style={{ color: C.sage, fontSize: 13, marginTop: 8, lineHeight: 1.5 }}>
        You tracked stats this round but left some holes empty:
        <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
          {noPutts.length > 0 && <li style={{ marginBottom: 3 }}>Putts not recorded on {noPutts.length === 1 ? "hole" : "holes"} {list(noPutts)}</li>}
          {noFw.length > 0 && <li>Fairways not recorded on {noFw.length === 1 ? "hole" : "holes"} {list(noFw)} (par 3s don&apos;t count)</li>}
        </ul>
      </div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 8, lineHeight: 1.45 }}>
        If someone else kept the group&apos;s card, your score is here but your own putts and fairways won&apos;t be &mdash; add them on your own round.
      </div>
      <button style={{ ...btn(true), marginTop: 12 }} onClick={onEdit}>Add the missing stats</button>
    </div>
  );
}

// Assisted GHIN posting (Tier 2): formats the round for quick manual entry in the GHIN app/site.
// Posting hole-by-hole lets GHIN apply net double bogey automatically; for a total-only round we
// supply the already-adjusted total so the user doesn't have to do the math.
function GhinPanel({ round, ghinNumber, playerName }: { round: Round; ghinNumber?: string | null; playerName?: string }) {
  const hv = handicapView(round);   // 212.213: nine holes of an eighteen show the nine's rating and handicap
  const [copied, setCopied] = useState<string | null>(null);
  const detail = hasHoleDetail(round);

  // Per-hole gross + net-double-bogey-adjusted figures (only for hole-by-hole rounds).
  const holeRows = detail
    ? played(round).map((h) => ({ n: h.hole_number, par: h.par, gross: h.strokes ?? 0, adj: adjustedHoleScore(h) ?? h.strokes ?? 0 }))
    : [];
  const grossTotal = detail ? holeRows.reduce((s, r) => s + r.gross, 0) : (round.gross_score || 0);
  const adjTotal = detail ? holeRows.reduce((s, r) => s + r.adj, 0) : (round.gross_score || 0);

  const holesLine = detail ? holeRows.map((r) => r.gross).join(", ") : "";
  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => { setCopied(key); setTimeout(() => setCopied(null), 1500); }).catch(() => {});
  };

  const summary = [
    playerName ? `Player: ${playerName}` : "",
    ghinNumber ? `GHIN #: ${ghinNumber}` : "",
    `Course: ${round.course}${round.tee_name ? ` (${round.tee_name})` : ""}`,
    round.rating != null && round.slope != null ? `Rating/Slope: ${hv.rating} / ${hv.slope}` : "",
    `Date: ${fmtDate(round.played_at)}`,
    `Holes: ${detail ? holeRows.length : 18}`,
    detail ? `Hole-by-hole: ${holesLine}` : "",
    detail ? `Gross total: ${grossTotal}` : `Total score: ${grossTotal}`,
    `Adjusted gross (net dbl bogey): ${adjTotal}`,
  ].filter(Boolean).join("\n");

  const field = (label: string, value: string, key: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: `1px solid ${C.borderCard}` }}>
      <div style={{ color: "#5A6B62", fontSize: 13, width: 120 }}>{label}</div>
      <div style={{ color: "#16201C", fontSize: 15, fontWeight: 800, flex: 1 }}>{value}</div>
      <button style={{ ...btn(false), fontSize: 11, padding: "9px 10px" }} onClick={() => copy(key, value)}>{copied === key ? "✓ Copied" : "Copy"}</button>
    </div>
  );

  return (
    <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 14 }}>
      <Eyebrow>POST THIS ROUND TO GHIN</Eyebrow>

      {/* Recommended: one-number total post — fastest, no hole-by-hole typing. */}
      <div style={{ background: C.green, borderRadius: 12, padding: 16, marginTop: 10 }}>
        <div style={{ color: "#FFE08A", fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>FASTEST · POST AS A TOTAL SCORE</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
          <div style={{ color: "#FFFFFF", fontFamily: "Georgia, serif", fontSize: 46, fontWeight: 800, lineHeight: 1 }}>{adjTotal}</div>
          <div style={{ color: C.cream, fontSize: 13 }}>adjusted gross<br/>(net double bogey applied)</div>
          <div style={{ flex: 1 }} />
          <button style={{ ...btn(true), fontSize: 14 }} onClick={() => copy("adj", String(adjTotal))}>{copied === "adj" ? "✓ Copied" : "Copy number"}</button>
        </div>
        <div style={{ color: C.cream, fontSize: 12, marginTop: 10, lineHeight: 1.5 }}>
          In the GHIN app, choose <b>Post Score → Total Score</b>, pick the course/date, and enter this one number. That's it — one field, no hole-by-hole entry.
        </div>
      </div>

      {/* Round details, all high-contrast. */}
      <div style={{ background: C.card, borderRadius: 10, padding: "4px 14px", marginTop: 12 }}>
        {playerName ? field("Player", playerName, "name") : null}
        {ghinNumber ? field("GHIN #", String(ghinNumber), "ghin") : null}
        {field("Course", `${round.course}${round.tee_name ? ` (${round.tee_name})` : ""}`, "course")}
        {round.rating != null && round.slope != null ? field("Rating / Slope", `${hv.rating} / ${hv.slope}`, "rs") : null}
        {field("Date", fmtDate(round.played_at), "date")}
        {detail ? field("Gross total", String(grossTotal), "gross") : null}
      </div>

      {!ghinNumber && (
        <div style={{ color: "#FFC9C2", fontSize: 12, marginTop: 10 }}>
          Tip: add your GHIN number in your Profile and it'll show here for easy reference.
        </div>
      )}

      {detail && (
        <div style={{ marginTop: 14 }}>
          <div style={{ color: C.cream, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginBottom: 6 }}>
            PREFER HOLE-BY-HOLE? READ THESE OFF AS YOU TYPE
          </div>
          <HScroll>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${holeRows.length}, 1fr)`, gap: 4, minWidth: holeRows.length * 34 }}>
              {holeRows.map((r) => <div key={r.n} style={{ color: C.cream, opacity: 0.8, fontSize: 11, textAlign: "center", fontWeight: 700 }}>{r.n}</div>)}
              {holeRows.map((r) => <div key={r.n} style={{ color: "#16201C", background: C.cream, fontSize: 17, fontWeight: 800, textAlign: "center", borderRadius: 6, padding: "6px 0" }}>{r.gross}</div>)}
            </div>
          </HScroll>
          <div style={{ color: C.cream, fontSize: 11, marginTop: 6, opacity: 0.85 }}>
            GHIN's hole-by-hole screen has a separate box per hole, so these are typed in one at a time — the big numbers above are easy to read while you do. (No app can paste all 18 into GHIN at once; only the Total Score above is a single field.)
          </div>
        </div>
      )}

      <button style={{ ...btn(false), marginTop: 14, fontSize: 12 }} onClick={() => copy("all", summary)}>{copied === "all" ? "✓ Copied full summary" : "Copy full summary (for notes/text)"}</button>
    </div>
  );
}

// Per-round stats summary: putt distribution (1-putts, 3+-putts) and scoring
// breakdown (pars, bogeys, doubles-or-worse), shown above the scorecard.
function RoundStats({ round }: { round: Round }) {
  const b = holeBuckets([round]);
  const pd = puttDistribution([round]);
  const gir = girStats([round]);
  const fir = firStats([round]);

  // Round summary: differential + Out / In / Total for gross, net, and Stableford.
  const holes = round.holes || [], view = handicapView(round);   // 212.213: nine holes of an eighteen get the strokes of a nine
  const alloc = allocateStrokes(view === round ? holes : played(round), view.course_handicap ?? null);
  const nine = (lo: number, hi: number) => {
    let g = 0, net = 0, pts = 0, played = false;
    for (const h of holes) {
      if (h.hole_number < lo || h.hole_number > hi) continue;
      const sc = h.strokes;
      if (sc == null || sc <= 0) continue;
      played = true;
      const recv = alloc[h.hole_number] || 0;
      g += sc;
      net += sc - recv;
      pts += stablefordPts(sc, h.par, recv) ?? 0;
    }
    return { g, net, pts, played };
  };
  const outN = nine(1, 9), inN = nine(10, 18);
  const totN = { g: outN.g + inN.g, net: outN.net + inN.net, pts: outN.pts + inN.pts, played: outN.played || inN.played };
  const diff = roundDifferential(round);
  const parPlayed = holes.filter((h) => h.strokes != null && (h.strokes as number) > 0).reduce((sum, h) => sum + h.par, 0);
  const vsPar = (g: number) => { const d = g - parPlayed; return d === 0 ? "E" : d > 0 ? `+${d}` : `${d}`; };

  const cellTd: React.CSSProperties = { padding: "8px 6px", textAlign: "center" };
  const th: React.CSSProperties = { ...cellTd, color: C.sage, fontSize: 11, letterSpacing: 1, fontWeight: 700, borderBottom: "1px solid rgba(169,196,181,.25)" };
  const sumV = (val: number | string, color: string) => <span style={{ fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 18, color }}>{val}</span>;
  const cellVal = (played: boolean, val: number) => (played ? val : "—");
  const sumRow = (label: string, o: number | string, i: number | string, t: number | string, color: string, top?: boolean) => {
    const tb: React.CSSProperties = top ? { borderTop: "1px solid rgba(169,196,181,.25)" } : {};
    return (
      <tr>
        <td style={{ ...cellTd, textAlign: "left", color: C.sage, fontSize: 12, fontWeight: 700, ...tb }}>{label}</td>
        <td style={{ ...cellTd, ...tb }}>{sumV(o, color)}</td>
        <td style={{ ...cellTd, ...tb }}>{sumV(i, color)}</td>
        <td style={{ ...cellTd, background: "rgba(255,253,246,.06)", ...tb }}>{sumV(t, color)}</td>
      </tr>
    );
  };

  const stat = (label: string, value: string | number, hint?: string, size = 22) => (
    <div style={{ flex: "1 1 80px", background: C.greenLight, borderRadius: 10, padding: "10px 12px", minWidth: 80 }}>
      <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: size, fontWeight: 800 }}>{value}</div>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>{label}</div>
      {hint ? <div style={{ color: C.sage, fontSize: 11, marginTop: 1 }}>{hint}</div> : null}
    </div>
  );
  return (
    <div style={{ marginTop: 14 }}>
      {holes.length > 0 && (
        <>
          <Eyebrow>ROUND SUMMARY</Eyebrow>
          <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 36, fontWeight: 800, lineHeight: 1, color: C.gold }}>{diff != null ? diff.toFixed(1) : "—"}</div>
                <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>Differential</div>
              </div>
              <div style={{ flex: 1, textAlign: "right" }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 36, fontWeight: 800, lineHeight: 1, color: C.cream }}>{totN.g} <span style={{ fontSize: 18, color: C.sage }}>({vsPar(totN.g)})</span></div>
                <div style={{ color: C.sage, fontSize: 11, marginTop: 2 }}>Gross · vs par</div>
              </div>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 14 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: "left" }}>&nbsp;</th>
                  <th style={th}>Out</th>
                  <th style={th}>In</th>
                  <th style={{ ...th, background: "rgba(255,253,246,.06)" }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {sumRow("Gross", cellVal(outN.played, outN.g), cellVal(inN.played, inN.g), cellVal(totN.played, totN.g), C.cream)}
                {sumRow("Net", cellVal(outN.played, outN.net), cellVal(inN.played, inN.net), cellVal(totN.played, totN.net), C.cream)}
                {sumRow("Stableford", cellVal(outN.played, outN.pts), cellVal(inN.played, inN.pts), cellVal(totN.played, totN.pts), C.gold, true)}
              </tbody>
            </table>
            <div style={{ color: C.sage, fontSize: 11, marginTop: 10, lineHeight: 1.4 }}>
              Differential uses adjusted gross (net double bogey cap) × 113 / slope{round.rating == null || round.slope == null ? " — needs rating + slope" : ""}. Net and Stableford use your {view === round ? "full" : "nine-hole"} course handicap{view.course_handicap != null ? ` (${view.course_handicap})` : ""}, allocated by stroke index.
            </div>
          </div>
          <div style={{ marginTop: 14 }} />
        </>
      )}
      <Eyebrow>GREENS & FAIRWAYS</Eyebrow>
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        {stat("Greens in reg.", gir.total ? `${gir.hit}/${gir.total} · ${pct(gir)}` : "—", undefined, 19)}
        {stat("Fairways hit", fir.total ? `${fir.hit}/${fir.total} · ${pct(fir)}` : "—", undefined, 19)}
      </div>
      <div style={{ marginTop: 14 }}><Eyebrow>PUTTING</Eyebrow></div>
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        {stat("Total putts", pd.withPutts ? pd.total : "—")}
        {stat("1-putts", pd.withPutts ? pd.one : "—", pd.withPutts ? `of ${pd.withPutts} holes` : "")}
        {stat("3+ putts", pd.withPutts ? pd.three : "—", pd.withPutts ? `of ${pd.withPutts} holes` : "")}
      </div>
      <div style={{ marginTop: 14 }}><Eyebrow>SCORING</Eyebrow></div>
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        {stat("Eagles+", b.eagle)}
        {stat("Birdies", b.birdie)}
        {stat("Pars", b.par)}
        {stat("Bogeys", b.bogey)}
        {stat("Double+", b.double, "dbl bogey or worse")}
      </div>
    </div>
  );
}

// Compact, numbers-only summary of a round for the AI coach (keeps the payload
// small and the analysis grounded in real stats).
function roundSummary(r: Round) {
  const b = holeBuckets([r]);
  const pd = puttDistribution([r]);
  return {
    date: fmtDate(r.played_at),
    course: r.course,
    handicapIndex: r.handicap_index ?? null,
    score: strokesOf(r),
    toPar: toParStr(diffOf(r)),
    putts: pd.withPutts ? pd.total : null,
    onePutts: pd.withPutts ? pd.one : null,
    threePuttsPlus: pd.withPutts ? pd.three : null,
    gir: fracPct(girStats([r])),
    fairways: fracPct(firStats([r])),
    eagles: b.eagle, birdies: b.birdie, pars: b.par, bogeys: b.bogey, doublesOrWorse: b.double,
  };
}

// AI coach: analyzes this round vs. prior rounds. Calls our server route, which
// keeps the API key secret. Opt-in (button) so it only runs when the user wants it.
function AiAnalysis({ round, priorRounds, userEmail, onRoundUpdated }: { round: Round; priorRounds: Round[]; userEmail?: string | null; onRoundUpdated?: (round: Round) => void }) {
  // The app owner's account is exempt from the daily cap (for testing).
  const UNLIMITED_EMAIL = "amitsud@gmail.com";
  const unlimited = (userEmail || "").trim().toLowerCase() === UNLIMITED_EMAIL;
  // If this round already has a saved analysis, show it straight away.
  const saved = (round.ai_analysis || "").trim();
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">(saved ? "done" : "idle");
  const [text, setText] = useState(saved);
  const [err, setErr] = useState("");
  const [left, setLeft] = useState<number>(AI_DAILY_LIMIT_VALUE);
  useEffect(() => { setLeft(aiUsesLeft()); }, []);

  const run = async () => {
    if (!unlimited && aiUsesLeft() <= 0) { setErr(`You've used your ${AI_DAILY_LIMIT_VALUE} AI analyses for today. Try again tomorrow.`); setState("error"); return; }
    setState("loading"); setErr("");
    try {
      const history = priorRounds
        .filter((r) => hasHoleDetail(r))
        .slice(0, 10)
        .map(roundSummary);
      const resp = await fetch("/api/analyze-round", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: roundSummary(round), history }),
      });
      const data = await resp.json();
      if (!resp.ok) { setErr(data.error || "Couldn't analyze this round."); setState("error"); return; }
      if (!unlimited) { recordAiUse(); setLeft(aiUsesLeft()); }
      const analysis = data.analysis || "";
      setText(analysis); setState("done");
      // Persist on the round so it survives navigating away / reopening / other devices.
      if (analysis && round.id) {
        void write(hit(supabase.from("rounds").update({ ai_analysis: analysis }, { count: "exact" }).eq("id", round.id)), "This analysis couldn't be saved, so it won't be here next time");
        onRoundUpdated?.({ ...round, ai_analysis: analysis }); // immutable parent/session synchronization
      }
    } catch {
      setErr("Couldn't reach the analysis service. Check your connection and try again.");
      setState("error");
    }
  };

  const noneLeft = !unlimited && left <= 0;
  return (
    <div style={{ marginTop: 16, background: C.greenLight, borderRadius: 14, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Eyebrow>AI COACH</Eyebrow>
        <div style={{ flex: 1 }} />
        {state !== "loading" && !noneLeft && (
          <button style={{ ...btn(true), fontSize: 12 }} onClick={run}>
            {state === "done" ? "↻ Re-analyze" : "✦ Analyze this round"}
          </button>
        )}
      </div>
      {state === "idle" && !noneLeft && (
        <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>
          Get a quick read on what went well and what to work on — compared to your recent rounds and your handicap level.{unlimited ? " (unlimited)" : ` (${left} left today)`}
        </div>
      )}
      {noneLeft && state !== "done" && (
        <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>
          You've used your {AI_DAILY_LIMIT_VALUE} AI analyses for today. Come back tomorrow for more.
        </div>
      )}
      {state === "loading" && (
        <div style={{ color: C.gold, fontSize: 13, marginTop: 10 }}>Analyzing your round…</div>
      )}
      {state === "error" && (
        <div style={{ color: C.overRedDark, fontSize: 13, marginTop: 10 }}>{err}</div>
      )}
      {state === "done" && (
        <>
          <div style={{ color: C.cream, fontSize: 14, marginTop: 10, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{text}</div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 10 }}>AI-generated from your round stats{unlimited ? "" : ` · ${left} analyses left today`}</div>
        </>
      )}
    </div>
  );
}
