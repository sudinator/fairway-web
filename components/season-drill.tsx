"use client";
// The rounds behind a Season Wrapped figure (212.171, owner Dec 25: "every data point can be clickable and shows the
// underlying data"). A panel over the story: the figure's title, then one row per round (date · course · gross · to par ·
// differential), per hole (eagle/birdie, hole, course, date) or per game; a row opens the round (RoundDetail) or the game.
// 212.173 (owner, option D): a card's row opens a "sections" drill — one section per figure on the card. The back button is a
// labelled pill ("‹ Story"); opening a round keeps the story, so the round's back returns here and ‹ again returns to the card.
import React from "react";
import { C, isGrossOnly, played, handicapView, roundDifferential, strokesOf, type Round } from "@/lib/golf";
import { fmtMatchDate } from "@/lib/lineup-meta";
import type { SeasonDrill } from "@/lib/season-summary";

const day = (iso: string) => fmtMatchDate((iso || "").slice(0, 10))?.replace(/, \d{4}$/, "") || iso;

function RoundRow({ r, onOpen, extra }: { r: Round; onOpen?: (r: Round) => void; extra?: string }) {
  const gross = strokesOf(r);
  const par = handicapView(r).course_par ?? (played(r).length >= 18 ? played(r).reduce((n, h) => n + h.par, 0) : null);
  const diff = roundDifferential(r);
  const holes = isGrossOnly(r) ? null : played(r).length;
  return (
    <button type="button" data-drill-round={r.id} onClick={onOpen ? () => onOpen(r) : undefined} disabled={!onOpen}
      style={{ width: "100%", textAlign: "left", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "8px 0", cursor: onOpen ? "pointer" : "default", color: C.cream, display: "flex", alignItems: "baseline", gap: 10 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 800, overflowWrap: "anywhere" }}>{r.course}{r.tee_name ? <span style={{ color: C.sage, fontWeight: 500 }}> · {r.tee_name}</span> : null}</div>
        <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{day(r.played_at)}{holes != null && holes < 18 ? ` · ${holes} holes` : ""}{r.group_name ? ` · ${r.group_name}` : ""}{extra ? ` · ${extra}` : ""}</div>
      </div>
      <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 800 }}>{gross || "—"}{par != null && gross ? <span style={{ color: C.sage, fontSize: 13, marginLeft: 6 }}>{gross - par >= 0 ? "+" : ""}{gross - par}</span> : null}</div>
        <div style={{ color: C.sage, fontSize: 12 }}>{diff != null ? `diff ${Math.round(diff * 10) / 10}` : isGrossOnly(r) ? "gross only" : ""}</div>
      </div>
      {onOpen ? <span style={{ color: C.gold }}>›</span> : null}
    </button>
  );
}

function DrillBody({ drill, byId, onOpenRound, onOpenGame }: { drill: SeasonDrill; byId: Map<string, Round>; onOpenRound?: (r: Round) => void; onOpenGame?: (gameId: string) => void }) {
  const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((r): r is Round => !!r).sort((a, b) => b.played_at.localeCompare(a.played_at));
  const head = (n: number, what: string) => <div style={{ color: C.sage, fontSize: 12, marginTop: 4, marginBottom: 8 }}>{n} {what}{n === 1 ? "" : "s"}{"note" in drill && drill.note ? ` · ${drill.note}` : ""}</div>;
  switch (drill.kind) {
    case "rounds": { const rs = pick(drill.roundIds); return (<>{head(rs.length, "round")}{rs.map((r) => <RoundRow key={r.id} r={r} onOpen={onOpenRound} />)}{rs.length < drill.roundIds.length && <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>{drill.roundIds.length - rs.length} not shown — no longer in your rounds.</div>}</>); }
    case "holes": return (<>{head(drill.holes.length, "hole")}{drill.holes.map((h, i) => { const r = byId.get(h.roundId); return (
      <button key={`${h.roundId}:${h.hole}:${i}`} type="button" data-drill-hole={`${h.roundId}:${h.hole}`} onClick={r && onOpenRound ? () => onOpenRound(r) : undefined} disabled={!r || !onOpenRound}
        style={{ width: "100%", textAlign: "left", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "8px 0", cursor: r && onOpenRound ? "pointer" : "default", color: C.cream, display: "flex", alignItems: "baseline", gap: 10 }}>
        <span style={{ color: C.gold, fontSize: 15, fontWeight: 800, fontFamily: "Georgia, serif", width: 54 }}>{h.strokes <= h.par - 2 ? "Eagle" : "Birdie"}</span>
        <span style={{ flex: 1, fontSize: 14 }}>Hole {h.hole} · par {h.par} · {h.course}</span>
        <span style={{ color: C.sage, fontSize: 12, whiteSpace: "nowrap" }}>{day(h.date)}</span>
        {r && onOpenRound ? <span style={{ color: C.gold }}>›</span> : null}
      </button>); })}</>);
    case "games": return (<>{head(drill.games.length, "game")}{drill.games.map((g, i) => (
      <button key={`${g.gameId}:${i}`} type="button" data-drill-game={g.gameId} onClick={onOpenGame ? () => onOpenGame(g.gameId) : undefined} disabled={!onOpenGame}
        style={{ width: "100%", textAlign: "left", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "8px 0", cursor: onOpenGame ? "pointer" : "default", color: C.cream, display: "flex", alignItems: "baseline", gap: 10 }}>
        <span style={{ flex: 1, fontSize: 15, fontWeight: 800, overflowWrap: "anywhere" }}>{g.label}</span>
        <span style={{ color: C.sage, fontSize: 12, whiteSpace: "nowrap" }}>{day(g.date)}</span>
        {onOpenGame ? <span style={{ color: C.gold }}>›</span> : null}
      </button>))}</>);
    case "courses": return (<>{drill.courses.map((c) => { const rs = pick(c.roundIds); return (
      <div key={c.course} style={{ marginTop: 14 }}>
        <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{c.course.toUpperCase()}</div>
        <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{rs.length} round{rs.length === 1 ? "" : "s"}{c.teamRounds ? ` + ${c.teamRounds} team round${c.teamRounds === 1 ? "" : "s"}` : ""}</div>
        {rs.map((r) => <RoundRow key={r.id} r={r} onOpen={onOpenRound} />)}
      </div>); })}</>);
    case "sections": return (<>{drill.sections.map((d, i) => (
      <div key={`${d.title}:${i}`} data-drill-section={d.title} style={{ marginTop: i ? 22 : 0 }}>
        <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{d.title.toUpperCase()}</div>
        <DrillBody drill={d} byId={byId} onOpenRound={onOpenRound} onOpenGame={onOpenGame} />
      </div>))}</>);
  }
}

export function SeasonDrillPanel({ drill, rounds, onBack, backLabel = "Story", onOpenRound, onOpenGame }: {
  drill: SeasonDrill; rounds: Round[]; onBack: () => void; backLabel?: string; onOpenRound?: (r: Round) => void; onOpenGame?: (gameId: string) => void;
}) {
  const byId = new Map(rounds.map((r) => [r.id, r]));
  return (
    <div data-season-drill style={{ position: "absolute", inset: 0, zIndex: 2, background: C.green, color: C.cream, display: "flex", flexDirection: "column" }}
      onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", paddingRight: 48, flexShrink: 0 }}>
        <BackPill label={backLabel} onBack={onBack} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2.4, fontWeight: 800 }}>BEHIND THE NUMBER</div>
          <div style={{ fontSize: 15, fontWeight: 800, overflowWrap: "anywhere" }}>{drill.title}</div>
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "16px" }}>
        <DrillBody drill={drill} byId={byId} onOpenRound={onOpenRound} onOpenGame={onOpenGame} />
      </div>
    </div>
  );
}

/** 212.173: the back button, one shape everywhere, always saying where it goes */
export function BackPill({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <button type="button" data-back-pill aria-label={`Back to ${label.toLowerCase()}`} onClick={onBack}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.1)", color: C.cream, border: "1px solid rgba(255,255,255,0.18)", borderRadius: 999, minHeight: 44, padding: "6px 12px", fontSize: 13, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
      <span aria-hidden style={{ fontSize: 20, lineHeight: 1 }}>‹</span>{label}
    </button>
  );
}
