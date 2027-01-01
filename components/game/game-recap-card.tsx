"use client";
// The completed-game recap on a finished game's Play screen (207.2), with "Share with the group":
// every player can send the 9:16 image (RecapBody in share mode) through the phone's share sheet.
// One recap (lib/game-recap) drives both, so the in-app recap and the image never disagree.
import { notifyError } from "@/components/toast";
import { applyAllowance } from "@/lib/golf";   // 212.150
import React, { useEffect, useMemo, useRef, useState } from "react";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";
import { createClient } from "@/lib/supabase";
import { loadCupForGame } from "@/lib/cup-load";
import { cupStandingAfter, type CupLine } from "@/lib/cup-standing";
import { pkey, chBasis } from "@/lib/game-shape";
import { buildRecap } from "@/lib/game-recap";
import { loadContestLines } from "@/lib/contests";
import { newBestsForGame } from "@/lib/personal-bests-load";
import { beatLine, type Best, bestLabelBesideGame } from "@/lib/personal-bests";
import { useCardExport } from "@/components/share-card";
import { RecapBody, type RecapContest } from "@/components/game/recap-body";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import type { Game, Player } from "@/lib/game-types";

/** 212.207: one message however many parts fail; the recap itself comes from the scores already on screen */
const PART = "Part of this recap couldn't be loaded. Open the game again to see all of it.";
export function GameRecapCard({ game, players, altShotScores, userId, betStale, competition, onOpenCompetition }: {
  game: Game; players: Player[]; altShotScores: AltShotScoreRow[]; userId: string; betStale: boolean;
  competition?: { competition_id: string; name: string } | null; onOpenCompetition?: (id: string) => void;
}) {
  const [pointsPerMatch, setPointsPerMatch] = useState<number | undefined>(undefined);   // 212.76: a Cup session's points per match
  const recap = useMemo(() => buildRecap(game, players, altShotScores, { pointsPerMatch }), [game, players, altShotScores, pointsPerMatch]);
  const supabase = useMemo(() => createClient(), []);
  const [contests, setContests] = useState<RecapContest[]>([]);
  const [newBests, setNewBests] = useState<Best[]>([]);   // personal bests this game's round set for the viewer
  useEffect(() => {
    let live = true;
    if (game.status !== "ended" || !userId) { setNewBests([]); return; }
    (async () => { try { const out = await newBestsForGame(supabase, userId, game.id); if (live) setNewBests(out); } catch { if (live) { setNewBests([]); notifyError(PART); } } })();
    return () => { live = false; };
  }, [game.id, game.status, userId]);
  useEffect(() => {
    let live = true;
    loadContestLines(supabase, game.id).then((out) => { if (live) setContests(out); }).catch(() => { if (live) notifyError(PART); });   // 212.71: the shared loader
    return () => { live = false; };
  }, [supabase, game.id]);
  // 209.5: a Cup session shows the Cup's standing after it (shared loader + lib/cup-standing — the Cup page's numbers).
  const [cup, setCup] = useState<CupLine | null>(null);
  const competitionId = competition?.competition_id ?? null;
  useEffect(() => {
    if (!competitionId) { setCup(null); return; }
    let live = true;
    // A failed load shows no Cup box (rather than partial numbers); the recap itself is unaffected.
    loadCupForGame(supabase, game.id).then((c) => { if (live) { const ses = c?.sessions.find((x) => x.game_id === game.id); setPointsPerMatch(ses ? Number(ses.points_per_match) || 1 : undefined); } if (live) setCup(c ? cupStandingAfter(c.competition, c.sessions, game.id) : null); })
      .catch(() => { if (live) { setCup(null); notifyError(PART); } });
    return () => { live = false; };
  }, [supabase, game.id, competitionId, players]);

  const me = players.find((p) => p.user_id === userId);
  const myLine = me ? recap.personal[pkey(me)] ?? null : null;
  const myScore = (() => {
    if (!me || !recap.sections.individualStats) return null;
    const holes = game.holes_meta?.length ?? 18;
    const sc = (me.scores || []).filter((x): x is number => typeof x === "number" && x > 0);
    if (sc.length < holes) return null;
    // 212.150: the recap's net — at the game's allowance (lib/game-highlights)
    const gross = sc.reduce((s, x) => s + x, 0), net = gross - applyAllowance(Number(chBasis(me, game.course_par, holes) ?? 0), game.allowance_pct ?? 100);
    const nb = recap.highlights.netBirdies.all.find((r) => r.key === pkey(me));
    return `You shot ${gross} (net ${net})${nb ? ` · ${nb.birdies} net birdie${nb.birdies === 1 ? "" : "s"}${nb.eagles ? `, ${nb.eagles} net eagle${nb.eagles === 1 ? "" : "s"}` : ""}` : ""}.`;
  })();
  const changed = (game as any).recap_signature && (game as any).recap_signature !== recap.signature;
  const shown = { ...game, players_count: players.filter((p) => !p.no_show && !p.plays_along).length } as Game;

  const shareRef = useRef<HTMLDivElement>(null);
  const caption = `${game.name || game.course || "Game"} — ${recap.headline} 🏆`;
  const { busy, msg, shareImage } = useCardExport(shareRef, `recap-${(game as any).code || game.id}`, caption, () => caption);

  return (
    <div data-game-recap style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginBottom: 12 }}>
      {newBests.length ? (
        <div data-recap-personal-bests style={{ border: `1px solid ${C.gold}`, background: C.greenMid, borderRadius: 12, padding: "8px 12px", marginBottom: 10 }}>
          <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1.2 }}>⭐ NEW PERSONAL {newBests.length === 1 ? "BEST" : "BESTS"}</div>
          {newBests.map((b) => <div key={b.key} style={{ color: C.cream, fontSize: 13, marginTop: 4 }}><b>{bestLabelBesideGame(b, game.allowance_pct)}</b> · {b.display} — {beatLine(b)}</div>)}
        </div>
      ) : null}
      <RecapBody game={shown} recap={recap} mode="app" contests={contests} myLine={myLine} myScore={myScore} cup={cup} />
      {changed ? <div data-recap-changed style={{ color: C.gold, fontSize: 12.5, marginTop: 8, fontWeight: 700 }}>Results changed since they were announced — scores were corrected.</div> : null}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button type="button" data-recap-share onClick={shareImage} disabled={busy} style={{ ...btn(true), flex: 1, fontSize: 14 }}>{busy ? "Preparing…" : "📤 Share with the group"}</button>
        {competition && onOpenCompetition ? <button type="button" style={{ ...btn(false), fontSize: 13 }} onClick={() => onOpenCompetition(competition.competition_id)}>{competition.name} standings</button> : null}
      </div>
      {msg ? <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>{msg}</div> : null}
      {/* The share image: the same recap in share mode, 9:16, rendered off-screen and exported as a picture. */}
      <div aria-hidden style={{ position: "absolute", left: -10000, top: 0 }}>
        <div ref={shareRef} data-recap-share-image style={{ width: 402, minHeight: 715, boxSizing: "border-box", background: C.green, padding: 16, display: "flex", flexDirection: "column" }}>
          <RecapBody game={shown} recap={recap} mode="share" contests={contests} cup={cup} netBirdiesTop={3} />   {/* 212.71: one phone screen — net birdies top 3 (or standouts in their place) */}
        </div>
      </div>
    </div>
  );
}
