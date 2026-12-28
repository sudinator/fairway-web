"use client";

import { unplayedLabel, withPlayStart, sharedStartHole } from "@/lib/golf";   // 212.149: play order
import { noSplit } from "@/lib/no-split";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { fmtSkins } from "@/lib/skins-format";
import type { GameType } from "@/lib/game-shape";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Avatar, strokeGlyph } from "@/components/ui";
import {
  C, allocateStrokes, applyAllowance, stablefordPts,
  matchStatus, fourballStatus, computeTrifecta, clinchState, computeSkins, toParStr,
  type FourballMember, type SkinPlayer,
  trifectaRowState, resultHoles } from "@/lib/golf";
import { liveCh, liveLegs, liveStrokeSets, liveLowdownGame, liveLowdownPlayers, type LiveLeg, type LiveAltShotScore } from "@/lib/live-scoring";
import { lowdownResults, lowdownSubtitle } from "@/lib/lowdown";
import { LowdownMatchLedger } from "@/components/game/lowdown-ledger";   // 212.188
import { shortNamer } from "@/lib/short-names";
import { strokePace } from "@/lib/player-scoring";
import { liveSkins } from "@/lib/live-skins";
import { altShotSides } from "@/lib/game-shape";
import { readAltShotSideScores } from "@/lib/alt-shot-scores";
import { canonicalAltShotGross } from "@/lib/alt-shot-side-scores";
import { scrambleLeaderboard, scrambleMatch } from "@/lib/scramble";
import { colosseumStandings } from "@/lib/colosseum";
import { liveScrambleTeamHandicap } from "@/lib/live-scramble";
import { cupSideNames, scrambleTeamName } from "@/lib/scramble-teams";
import { scrambleMethodOf } from "@/lib/game-shape";
import type { TrifectaRowSide } from "@/lib/golf";

export const dynamic = "force-dynamic";
const supabase = createClient();

type LiveMeta = { n: number; par: number; si: number | null };
type LivePlayer = {
  id: string; display_name: string; avatar_url?: string | null; course_handicap: number | null; ch: number; course_handicap_source?: string | null;
  team: string | null; tee_group: number | null; no_show: boolean;
  scores: (number | null)[]; putts: (number | null)[]; fairways: ("hit" | "miss" | "left" | "right" | null)[];
  penalties: (number | null)[]; sand: (boolean | null)[];
  /** 212.149 (0247): the group's start hole — matches run in play order */
  start_hole?: number | null;
};
type LiveGame = {
  name: string; course: string; course_par: number | null;
  game_type: GameType;
  status: "active" | "ended"; allowance_pct: number | null;
  team_score_mode: "best_ball" | "aggregate" | null;
  /** 212.36 (0218): how a tied skins hole is settled — absent on older feeds (then carry over, as the app defaults). */
  skins_mode?: "carryover" | "split" | null;
  trifecta_scoring: "match" | null;
  stroke_basis: "gross" | "net" | null;
  teams: { key: string; name: string }[];
  holes_meta: LiveMeta[]; played_at: string | null; ended_at: string | null;
  /** 211.1 (0204): a scramble's competition and handicap — absent on older feeds. */
  scramble_mode?: "field" | "match" | null; scramble_handicap?: "usga" | "gross" | "agreed" | null; scramble_team_size?: number | null;
  /** 212.141 (0244): a Lowdown's scores that count, mode and rotation — absent on older feeds. */
  lowdown_count?: number | null; lowdown_mode?: "stroke" | "match" | null; lowdown_rotation?: boolean | null;
};
type LiveData = {
  game: LiveGame; players: LivePlayer[];
  pairings: { a: string | null; b: string | null }[];
  foursomes: { id: string; name: string; swap: boolean; a: (string | null)[]; b: (string | null)[]; a_hcp?: number | null; b_hcp?: number | null }[];
  /** Alternate Shot side-owned scores (0151). Absent on payloads from before that migration. */
  alt_shot_scores?: LiveAltShotScore[];
};

const TEAM_COLOR: Record<string, string> = {
  red: "#E0695B", blue: "#5AA9E6", green: "#5BD08A", black: "#9AA0A6", white: "#D9D4C7",
  yellow: "#E8C84A", gold: "#D8B24A", orange: "#E0915B", purple: "#B084E0", pink: "#E08AB8",
};
const teamColor = (name: string | null | undefined, i: number) =>
  TEAM_COLOR[(name || "").trim().toLowerCase()] || (i === 0 ? "#5AA9E6" : "#E0915B");
const fmtHalf = (n: number) => { const w = Math.floor(n + 1e-9); const half = (n - w) >= 0.5 - 1e-9; if (w === 0 && half) return "\u00bd"; return `${w}${half ? "\u00bd" : ""}`; };

type PStat = {
  gross: number; net: number; thru: number; toPar: number; points: number;
  perHole: { n: number; par: number; gross: number | null; recv: number; pts: number | null }[];
  fairways: string | null; gir: string | null; putts: number | null; penalties: number | null;
};

function computePlayer(p: LivePlayer, meta: LiveMeta[], allowance: number): PStat {
  const playing = applyAllowance(liveCh(p.ch, meta.length, p.course_handicap_source), allowance);
  const alloc = allocateStrokes(meta.map((m) => ({ hole_number: m.n, stroke_index: m.si })), playing);
  let gross = 0, parPlayed = 0, thru = 0, points = 0, net = 0, putts = 0, pen = 0, fwHit = 0, fwTot = 0, fwLeft = 0, fwRight = 0, girHit = 0, girTot = 0;
  let puttsT = false, penT = false, fwT = false;
  const perHole = meta.map((m, i) => {
    const s = p.scores?.[i] ?? null; const recv = alloc[m.n] || 0;
    const pts = stablefordPts(s, m.par, recv);
    if (s != null && s > 0) {
      gross += s; parPlayed += m.par; thru++; points += pts || 0; net += s - recv;
      const pt = p.putts?.[i]; if (pt != null) { puttsT = true; putts += pt; girTot++; if ((s - pt) <= (m.par - 2)) girHit++; }
      const pe = p.penalties?.[i]; if (pe != null) { pen += pe || 0; if (pe > 0) penT = true; }
      const fw = p.fairways?.[i]; if (m.par >= 4 && fw != null) { fwT = true; fwTot++; if (fw === "hit") fwHit++; else if (fw === "left") fwLeft++; else if (fw === "right") fwRight++; }
    }
    return { n: m.n, par: m.par, gross: s, recv, pts: (s != null && s > 0) ? pts : null };
  });
  return {
    gross, net, thru, toPar: gross - parPlayed, points, perHole,
    fairways: fwT ? `${fwHit}/${fwTot}${fwLeft || fwRight ? ` · ${fwLeft}L ${fwRight}R` : ""}` : null, gir: (puttsT && girTot > 0) ? `${girHit}/${girTot}` : null,
    putts: puttsT ? putts : null, penalties: penT ? pen : null,
  };
}

function addPts(m: Record<string, number>, k: string | null | undefined, v: number) { if (k) m[k] = (m[k] || 0) + v; }

type TeamRows = { rows: { key: string; name: string; color: string; members: string[]; scoreNum: number; scoreLabel: string }[]; out: number; unclaimed: number; isSkins: boolean };

function teamScores(game: LiveGame, players: LivePlayer[], pairings: LiveData["pairings"], foursomes: LiveData["foursomes"], byId: Record<string, LivePlayer>, meta: LiveMeta[], allowance: number, altShotScores: LiveAltShotScore[] = []): TeamRows | null {
  const teams = (game.teams || []).filter((t) => t && t.key);
  const anyTeamed = players.some((p) => p.team);
  if (teams.length < 2 || !anyTeamed) return null;
  const pts: Record<string, number> = {}; teams.forEach((t) => { pts[t.key] = 0; });
  let out = 0;
  let unclaimed = 0;
  const teamOf = (id: string | null | undefined) => (id ? byId[id]?.team : null);
  const mkMembers = (ids: (string | null)[]): FourballMember[] =>
    ids.filter(Boolean).map((id) => { const q = byId[id as string]; return { id: id as string, gross: q?.scores || [], ch: liveCh(q?.ch ?? null, meta.length, q?.course_handicap_source), noShow: !!q?.no_show }; });

  // Match, Four-Ball and Alternate Shot standings all come from the SAME legs the matchups block
  // draws, via lib/live-scoring — not a second set of engine calls here. Alternate Shot had no branch
  // at all and fell through to summing per-player Stableford points; an Alternate Shot player has no
  // individual score, so a decided match showed 0-0 on the public standings (staging 248110).
  if (game.game_type === "match" || game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "colosseum" || game.game_type === "lowdown") {
    const legs = liveLegs(
      { game_type: game.game_type, status: game.status, allowance_pct: game.allowance_pct, team_score_mode: game.team_score_mode, course_par: game.course_par, teams,
        lowdown_count: game.lowdown_count, lowdown_mode: game.lowdown_mode, lowdown_rotation: game.lowdown_rotation },
      Object.fromEntries(Object.entries(byId).map(([k, v]) => [k, { id: v.id, ch: v.ch, course_handicap_source: v.course_handicap_source, team: v.team, no_show: v.no_show, scores: v.scores || [], start_hole: v.start_hole ?? null, tee_group: v.tee_group ?? null }])),
      pairings, foursomes, meta, allowance, altShotScores,
    );
    legs.forEach((leg) => {
      if (leg.noResult) return;   // 212.198
      if (!leg.settled) { out++; return; }
      const aT = teamOf(leg.aIds[0]), bT = teamOf(leg.bIds[0]);
      if (leg.lead === 0) { addPts(pts, aT, .5); addPts(pts, bT, .5); }
      else if (leg.lead > 0) addPts(pts, aT, 1);
      else addPts(pts, bT, 1);
    });
  } else if (game.game_type === "trifecta") {
    foursomes.forEach((f) => {
      const aIds = (f.a || []).filter(Boolean) as string[]; const bIds = (f.b || []).filter(Boolean) as string[];
      const tri = computeTrifecta(resultHoles({ status: game.status, holes_meta: meta } as never, [...aIds, ...bIds].map((id) => byId[id])), mkMembers([...aIds, ...bIds]), aIds, bIds, allowance, game.team_score_mode || "best_ball", !!f.swap);
      addPts(pts, teamOf(aIds[0]), tri.aPts); addPts(pts, teamOf(bIds[0]), tri.bPts);
      tri.contests.forEach((c) => {
        const aLive = c.aIds.some((id) => !players.find((p) => p.id === id)?.no_show);
        const bLive = c.bIds.some((id) => !players.find((p) => p.id === id)?.no_show);
        if (aLive && bLive) unclaimed += c.settled || c.noResult ? 0 : 1; // one point per contest, claimed at settle
      });
    });
  } else if (game.game_type === "skins") {
    // 212.36: the app's skins rules (lib/live-skins → lib/game-results skinsTotals) — halved or carry over, and 1:1 /
    // 2 v 2 team skins by their pairs. It used to count every skins game as individual carry-over across the field.
    const r = liveSkins({ ...game, holes_meta: meta }, players, pairings, foursomes);
    if (r.byTeam) Object.entries(r.byTeam).forEach(([k, n]) => addPts(pts, k, n));
    else players.forEach((p) => { if (p.team) addPts(pts, p.team, r.byPlayer[p.id] || 0); });
    unclaimed = r.stillInPlay;
  } else {
    players.forEach((p) => { if (p.team) addPts(pts, p.team, computePlayer(p, meta, allowance).points); });
  }
  const isSkins = game.game_type === "skins";
  const rows = teams.map((t, i) => ({
    key: t.key, name: t.name, color: teamColor(t.name, i),
    members: players.filter((p) => p.team === t.key).map((p) => p.display_name),
    scoreNum: pts[t.key] || 0, scoreLabel: isSkins ? fmtSkins(pts[t.key] || 0) : fmtHalf(pts[t.key] || 0),   // 212.37: the shared skins printer
  })).sort((x, y) => y.scoreNum - x.scoreNum);
  return { rows, out, unclaimed, isSkins };
}

function summaryText(game: LiveGame, teamRows?: TeamRows["rows"]): string {
  const a = game.allowance_pct ?? 100;
  const allow = a !== 100 ? ` Handicaps play at ${a}%.` : "";
  const named = teamRows && teamRows.length >= 2 ? `${teamRows.map((r) => r.name).join(" vs ")}` : null;
  switch (game.game_type) {
    case "stableford": return `Stableford — each hole scores points by net result vs par (par = 2 points, birdie = 3, bogey = 1, and so on). Most points wins.${allow}`;
    case "match": return named
      ? `Team match play — ${named}. Each pairing is its own match; winning earns a point for your team and a halved match is \u00bd each. Most team points wins.${allow}`
      : `Singles match play — win more holes than your opponent on net score. Each player's match status is shown below.${allow}`;
    case "fourball": return named
      ? `Four-ball — ${named}. Each foursome (2 v 2) is a match worth a point for the winning team, \u00bd for a halved match — Ryder-Cup style.${allow}`
      : `Four-ball match play — each 2-player side counts its better net ball on every hole; win more holes to win the match.${allow}`;
    case "alt_shot": return `Alternate Shot${named ? ` — ${named}` : ""} — one ball per side: partners alternate shots, so each side posts a single score per hole. Strokes are the difference between the two SIDES (each side plays off half its partners’ combined handicap), and the lower side plays scratch.${allow}`;
    case "trifecta": return `Trifecta${named ? ` — ${named}` : ""} — every 2-v-2 foursome plays three matches worth one point each: two singles (each player vs one opponent, strokes off that opponent) plus a team match (${game.team_score_mode === "aggregate" ? "both partners' nets added" : "the side's better net ball"}, off the foursome's lowest handicap). Points roll up to the team total.${allow}`;
    case "stroke": return `Stroke play — lowest ${game.stroke_basis === "gross" ? "gross" : "net"} total over the round wins.${allow}`;
    case "skins": return `Skins — the lowest net score on a hole wins the skin; a tied hole carries the pot forward to the next.${allow}`;
    case "lowdown": return `Lowdown — teams across the field, everyone playing their own ball; each hole a team counts its best ${game.lowdown_count ?? 2} net score${(game.lowdown_count ?? 2) === 1 ? "" : "s"}. ${game.lowdown_mode === "match" || (game.teams || []).length === 2 ? "Team v team: the lower team total wins the hole." : "Every team on one leaderboard, net to par."}${game.lowdown_rotation === false ? "" : " Uneven teams sit one player out a hole, in turn."}${allow}`;
    case "colosseum": return `Colosseum — everyone plays everyone: every pair of players is a match, read off the cards everyone keeps. A hole goes to the lower net score (each player's own strokes). 1 point a win, ½ a halve; the table decides.${allow}`;
    case "scramble": return `Scramble — every player hits, the team picks the best shot and everyone plays from there, so each team posts one score per hole. ${game.scramble_mode === "match" ? "Teams play team v team, hole by hole." : "Every team on one leaderboard."} ${game.scramble_handicap === "gross" ? "Gross — no handicap strokes." : "Team handicaps use the USGA scramble allowance, with strokes taken hole by hole."}`;
    default: return "";
  }
}

function statusFor(p: LivePlayer, game: LiveGame, pairings: LiveData["pairings"], foursomes: LiveData["foursomes"], byId: Record<string, LivePlayer>, meta: LiveMeta[], allowance: number): string {
  if (game.game_type === "match") {
    // 212.202: a player with a second match has a line for each
    const mine = pairings.filter((x) => x.a === p.id || x.b === p.id);
    if (mine.length > 1) return mine.map((x) => { const s = statusFor(p, game, [x], foursomes, byId, meta, allowance), o = byId[(x.a === p.id ? x.b : x.a) ?? ""]; return s && o ? `${s} v ${o.display_name}` : ""; }).filter(Boolean).join(" · ");
    const pr = mine[0]; if (!pr) return "";
    const a = pr.a ? byId[pr.a] : null, b = pr.b ? byId[pr.b] : null; if (!a || !b) return "";
    const st = matchStatus(resultHoles({ status: game.status, holes_meta: meta } as never, [a, b], Object.values(byId)), a.scores || [], b.scores || [], a.ch, b.ch, allowance);
    if (st.thru === 0) return unplayedLabel(st).toLowerCase();
    const lead = pr.a === p.id ? st.lead : -st.lead;
    if (st.result !== "") { if (st.lead === 0) return "halved"; return lead > 0 ? `won ${st.result}` : `lost ${st.result}`; }
    return lead > 0 ? `${lead} up` : lead < 0 ? `${-lead} dn` : "all square";
  }
  if (game.game_type === "fourball" || game.game_type === "trifecta") {
    const f = foursomes.find((x) => (x.a || []).includes(p.id) || (x.b || []).includes(p.id)); if (!f) return "";
    const aIds = (f.a || []).filter(Boolean) as string[]; const bIds = (f.b || []).filter(Boolean) as string[];
    const members = [...aIds, ...bIds].map((id) => { const q = byId[id]; return { id, gross: q?.scores || [], ch: liveCh(q?.ch ?? null, meta.length, q?.course_handicap_source), noShow: !!q?.no_show }; });
    const st = fourballStatus(resultHoles({ status: game.status, holes_meta: meta } as never, [...aIds, ...bIds].map((id) => byId[id])), members, aIds, bIds, allowance);
    if (st.thru === 0) return unplayedLabel(st).toLowerCase();
    const lead = aIds.includes(p.id) ? st.lead : -st.lead;
    if (st.decided) return lead === 0 ? "halved" : lead > 0 ? `team won ${st.result}` : `team lost ${st.result}`;
    if (lead === 0) return "all square";
    return lead > 0 ? `team ${lead} up` : `team ${-lead} dn`;
  }
  return "";
}

export default function LiveScorecardPage() {
  // Next 16: the params prop is async; useParams() returns it synchronously in a client component.
  const params = useParams();
  const token = String((params as any)?.token || "");
  const [data, setData] = useState<LiveData | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");

  const load = useCallback(async () => {
    try {
      const { data: res, error } = await supabase.rpc("get_live_scorecard", { p_token: token });
      if (error) { setState("error"); return; }
      if (!res) { setState("missing"); return; }
      setData(res as LiveData); setState("ok");
    } catch { setState("error"); }
  }, [token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 25000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  return (
    // The public route renders OUTSIDE .app-shell, and globals.css locks the document for iOS bounce
    // prevention (html{overflow:hidden}; body{position:fixed;overflow:hidden}) — so this page had no
    // scrolling element at all and anything below the fold was unreachable on every share link.
    // It establishes its own scroll container instead of relaxing the global rules, which would
    // reintroduce rubber-banding in the installed app. overscroll-behavior stops it chaining to body.
    <div className="live-scroll" style={{ position: "fixed", inset: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", background: C.green, color: C.cream, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}>
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "20px 14px 60px" }}>
        <div style={{ textAlign: "center", paddingTop: 8 }}>
          <span style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.cream }}>Birdie</span>
          <span style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.gold }}> Num Num</span>
        </div>
        {state === "loading" && <Centered text="Loading the live scorecard…" />}
        {state === "missing" && <Centered text="This live scorecard isn't available. The link may have been turned off, or the game ended more than 3 days ago." />}
        {state === "error" && <Centered text="Couldn't load this scorecard. Please try again in a moment." />}
        {state === "ok" && data && <Scorecard data={data} />}
        <div style={{ textAlign: "center", color: C.sage, fontSize: 11, marginTop: 28, opacity: 0.7 }}>Read-only live view · refreshes automatically</div>
      </div>
    </div>
  );
}

function Centered({ text }: { text: string }) {
  return <div style={{ background: C.greenLight, borderRadius: 14, padding: 28, marginTop: 40, textAlign: "center", color: C.sage, fontSize: 15, lineHeight: 1.5 }}>{text}</div>;
}
function SectionTitle({ children }: { children: string }) {
  return <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2, fontWeight: 800, margin: "24px 4px 10px" }}>{children.toUpperCase()}</div>;
}

function Scorecard({ data }: { data: LiveData }) {
  const { game, players, pairings, foursomes } = data;
  const altShotScores = data.alt_shot_scores || [];
  const meta = game.holes_meta || [];
  const allowance = game.allowance_pct ?? 100;
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  const ended = game.status === "ended";
  const ts = useMemo(() => teamScores(game, players, pairings, foursomes, byId, meta, allowance, altShotScores), [game, players, pairings, foursomes, byId, meta, allowance]);
  const stats = useMemo(() => { const m: Record<string, PStat> = {}; players.forEach((p) => { m[p.id] = computePlayer(p, meta, allowance); }); return m; }, [players, meta, allowance]);

  const isStab = game.game_type === "stableford";
  const isSkins = game.game_type === "skins";
  const isStroke = game.game_type === "stroke";
  const strokeNet = isStroke && game.stroke_basis !== "gross"; // null/"net" => net
  const skinsByPlayer = useMemo(() => {
    if (!isSkins) return {} as Record<string, number>;
    return liveSkins({ ...game, holes_meta: meta }, players, pairings, foursomes).byPlayer;   // 212.36: the app's rules
  }, [isSkins, game, players, pairings, foursomes, meta]);

  // 212.31: stroke play ranks on par pace (lib/player-scoring strokePace) — the app's rule, not raw totals.
  const strokeMetric = (p: LivePlayer) => { const s = stats[p.id]; return -strokePace(strokeNet ? s.net : s.gross, s.gross - s.toPar, s.thru); };
  const metricOf = (p: LivePlayer) => isStab ? stats[p.id].points : isSkins ? (skinsByPlayer[p.id] || 0) : isStroke ? strokeMetric(p) : -stats[p.id].toPar;
  const sortPlayers = (arr: LivePlayer[]) => [...arr].sort((a, b) => {
    const at = stats[a.id].thru, bt = stats[b.id].thru;
    if ((at > 0) !== (bt > 0)) return at > 0 ? -1 : 1;
    if (at === 0 && bt === 0) return a.display_name.localeCompare(b.display_name);
    const d = metricOf(b) - metricOf(a); if (d !== 0) return d;
    if (isStroke && at !== bt) return bt - at;   // same pace: further round first, as in the app
    return a.display_name.localeCompare(b.display_name);
  });

  const fmtLabel: Record<string, string> = { stableford: "Stableford", stroke: "Stroke play", match: "Singles match play", fourball: "Four-ball match play", skins: "Skins", trifecta: "Trifecta" };
  const teamFmt: Record<string, string> = { match: "Team match play", fourball: "Four-ball", trifecta: "Trifecta", skins: "Team skins", stableford: "Team Stableford", stroke: "Stroke play" };
  const label = ts ? teamFmt[game.game_type] : fmtLabel[game.game_type];

  // ALTERNATE SHOT: one card per SIDE. A per-player card is empty by construction here — there is no
  // individual ball — which is why the public page showed every player as "not started" (248110).
  const altSides = useMemo(() => {
    if (game.game_type !== "alt_shot") return [];
    const holes = meta.length;
    const allocHoles = meta.map((m) => ({ hole_number: m.n, stroke_index: m.si }));
    const shapeGame = { game_type: "alt_shot", course_par: game.course_par, allowance_pct: game.allowance_pct, holes_meta: meta, foursomes } as never;
    const shapePlayers = players.map((q) => ({ id: q.id, user_id: q.id, course_handicap: q.ch, course_handicap_source: q.course_handicap_source, team: q.team, no_show: q.no_show })) as never;
    const out: { key: string; title: string; color: string | null; stat: PStat; ch: number | null }[] = [];
    for (const f of foursomes) {
      for (const side of ["a", "b"] as const) {
        const ids = ((side === "a" ? f.a : f.b) || []).filter(Boolean) as string[];
        if (ids.length !== 2) continue;
        const sides = altShotSides(shapeGame, shapePlayers, { id: f.id, a: (f.a || []).filter(Boolean), b: (f.b || []).filter(Boolean) } as never);
        const legacy = readAltShotSideScores(byId[ids[0]]?.scores || [], byId[ids[1]]?.scores || [], holes);
        const gross = canonicalAltShotGross(altShotScores as never, f.id, side, holes, legacy.gross);
        // Only the side that receives gets strokes, on the hardest holes — the other plays scratch.
        const receiving = sides.receiving === side;
        const alloc = receiving && sides.strokes > 0 ? allocateStrokes(allocHoles, sides.strokes) : {};
        const recvPerHole = meta.map((m) => (alloc as Record<number, number>)[m.n] || 0);
        out.push({
          key: `${f.id}:${side}`,
          title: ids.map((id) => byId[id]?.display_name || "\u2014").join(" & "),
          color: byId[ids[0]]?.team ? (ts?.rows.find((r) => r.key === byId[ids[0]].team)?.color ?? null) : null,
          stat: computeSideStat(gross, recvPerHole, meta),
          ch: side === "a" ? sides.aCh : sides.bCh,
        });
      }
    }
    return out;
  }, [game, meta, foursomes, players, byId, altShotScores, ts]);

  const groups = ts
    ? ts.rows.map((r) => ({ title: r.name, color: r.color, players: sortPlayers(players.filter((p) => p.team === r.key)) }))
    : [{ title: null as string | null, color: null as string | null, players: sortPlayers(players) }];

  const rightOf = (p: LivePlayer) => isStab ? `${stats[p.id].points} pts` : isSkins ? `${fmtSkins(skinsByPlayer[p.id] || 0)} skins` : isStroke ? (stats[p.id].thru ? String(Math.round(strokeNet ? stats[p.id].net : stats[p.id].gross)) : "—") : (stats[p.id].thru ? toParStr(stats[p.id].toPar) : "—");

  return (
    <div>
      <div style={{ background: C.greenLight, borderRadius: 14, padding: "18px 18px 16px", marginTop: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.5, padding: "3px 8px", borderRadius: 999, background: ended ? "#3F3414" : "#1f7a52", color: ended ? "#E4CF86" : "#CFF5E2" }}>{ended ? "FINAL" : "\u25cf LIVE"}</span>
          <span style={{ color: C.gold, fontSize: 11, letterSpacing: 1.5, fontWeight: 700 }}>{(label || game.game_type).toUpperCase()}</span>
        </div>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.cream, marginTop: 10 }}>{game.name}</div>
        <div style={{ color: C.sage, fontSize: 13, marginTop: 4 }}>{game.course}{game.played_at ? ` · ${game.played_at}` : ""}</div>
      </div>

      <SectionTitle>How it works</SectionTitle>
      <div style={{ background: "rgba(201,162,39,0.10)", border: "1px solid rgba(201,162,39,0.45)", borderRadius: 12, padding: "12px 14px", color: "#EFE6CD", fontSize: 13, lineHeight: 1.55 }}>
        {summaryText(game, ts?.rows)}
      </div>

      {game.game_type === "scramble" && <LiveScramble data={data!} />}
      {game.game_type === "colosseum" && <LiveColosseum data={data!} />}
      {game.game_type === "lowdown" && <LiveLowdown data={data!} />}

      {ts && (
        <>
          <SectionTitle>Team scores</SectionTitle>
          <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: 14 }}>
            {ts.rows.map((r, i) => (
              <div key={r.key}>
                {i > 0 && <div style={{ height: 1, background: "#E8E2CE", margin: "12px 0" }} />}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 800, fontSize: 15 }}>
                      <span style={{ width: 11, height: 11, borderRadius: 6, background: r.color, display: "inline-block" }} />{r.name}
                    </div>
                    <div style={{ color: C.faint, fontSize: 12, marginTop: 3 }}>{r.members.join(" · ")}</div>
                  </div>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 28, fontWeight: 800, color: i === 0 ? C.green : C.faint }}>{r.scoreLabel}</div>
                </div>
              </div>
            ))}
            {(() => {
              const gt = game.game_type;
              if ((gt === "trifecta" || gt === "match" || gt === "fourball") && ts.rows.length >= 2) {
                const top = ts.rows[0], bot = ts.rows[1];
                const unclaimed = gt === "trifecta" ? ts.unclaimed : ts.out;
                const cs = clinchState(top.scoreNum, bot.scoreNum, unclaimed);
                const noun = (n: number) => `match${n === 1 ? "" : "es"}`;
                const tail = "still out";
                return (
                  <>
                    <div style={{ borderTop: "1px solid #E8E2CE", marginTop: 12, paddingTop: 10, textAlign: "center", color: C.faint, fontSize: 12 }}>
                      {unclaimed > 0 ? <><b style={{ color: C.ink }}>{unclaimed}</b> {noun(unclaimed)} {tail}</> : "All matches in"}
                    </div>
                    {(cs.clinched || cs.canTie || cs.decided) && (
                      <div style={{ marginTop: 10, background: cs.canTie ? "#FBF1D2" : cs.decided && !cs.leader ? "#F1EFE6" : "#E2F3E8", border: `1px solid ${cs.canTie ? C.gold : cs.decided && !cs.leader ? C.borderCard : "#5BB98A"}`, borderRadius: 10, padding: "9px 12px", textAlign: "center" }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: cs.canTie ? "#7A5A12" : cs.decided && !cs.leader ? C.ink : "#1A7A3C" }}>
                          {cs.decided ? (cs.leader ? `${top.name} wins, ${fmtHalf(top.scoreNum)}–${fmtHalf(bot.scoreNum)}` : "Match tied") : cs.canTie ? `${top.name} can’t be caught` : `${top.name} has won`}
                        </div>
                        {cs.clinched && !cs.decided && <div style={{ color: C.faint, fontSize: 11, marginTop: 2 }}>{fmtHalf(cs.lead)} ahead with {unclaimed} {tail} — unbeatable</div>}
                      </div>
                    )}
                    {!cs.clinched && !cs.canTie && !cs.decided && (
                      <div style={{ color: "#8A6D12", fontSize: 12, fontWeight: 700, textAlign: "center", marginTop: 8 }}>{top.name} wins it with {cs.needToClinch} more {noun(cs.needToClinch)}</div>
                    )}
                  </>
                );
              }
              if (gt === "skins") {
                return ts.unclaimed > 0
                  ? <div style={{ borderTop: "1px solid #E8E2CE", marginTop: 12, paddingTop: 10, textAlign: "center", color: C.faint, fontSize: 12 }}>{ts.unclaimed} skin{ts.unclaimed === 1 ? "" : "s"} still in play</div>
                  : null;
              }
              return (!ts.isSkins && ts.out > 0) ? <div style={{ textAlign: "center", color: C.faint, fontSize: 12, marginTop: 10 }}>{ts.out} match{ts.out === 1 ? "" : "es"} still out</div> : null;
            })()}
          </div>
        </>
      )}

      <MatchupsBlock game={game} byId={byId} pairings={pairings} foursomes={foursomes} meta={meta} allowance={allowance} altShotScores={altShotScores} />
      <SkinsCarry game={game} players={players} meta={meta} allowance={allowance} />

      <SectionTitle>Scorecards</SectionTitle>
      {game.game_type === "scramble" ? liveScrambleTeams(data).map((t) => {
        // 212.1: one card per TEAM — players record no score of their own in a scramble. The team's strokes come
        // from its team handicap, allotted by stroke index (lib/golf allocateStrokes), never a player's own.
        const alloc = allocateStrokes(meta.map((m) => ({ hole_number: m.n, stroke_index: m.si ?? null, par: m.par })), t.handicap);
        const st = computeSideStat(t.scores, meta.map((m) => alloc[m.n] || 0), meta);
        return <SideRow key={t.key} title={`${t.name} · ${t.members.join(", ")}`} colorDot={C.sage} stat={st} meta={meta}
          right={st.thru ? String(st.gross) : "\u2014"} status={game.scramble_handicap === "gross" ? "gross" : `team hcp ${t.handicap}`} />;
      }) : game.game_type === "alt_shot" ? altSides.map((sd) => (
        <SideRow key={sd.key} title={sd.title} colorDot={sd.color} stat={sd.stat} meta={meta}
          right={sd.stat.thru ? String(sd.stat.gross) : "\u2014"}
          status={sd.ch != null ? `side hcp ${Math.round(sd.ch)}` : ""} />
      )) : groups.map((g, gi) => (
        <div key={gi}>
          {g.title && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "14px 2px 4px" }}>
              <span style={{ width: 11, height: 11, borderRadius: 6, background: g.color || C.sage, display: "inline-block" }} />
              <span style={{ color: C.cream, fontSize: 13, fontWeight: 800, letterSpacing: 1 }}>{g.title.toUpperCase()}</span>
            </div>
          )}
          {g.players.map((p, idx) => (
            <PlayerRow key={p.id} p={p} pos={idx + 1} stat={stats[p.id]} meta={meta} right={rightOf(p)} status={statusFor(p, game, pairings, foursomes, byId, meta, allowance)} gameType={game.game_type} strokeNet={strokeNet} setsFor={(si) => liveStrokeSets({ game_type: game.game_type, allowance_pct: game.allowance_pct, team_score_mode: game.team_score_mode, course_par: game.course_par }, Object.fromEntries(Object.entries(byId).map(([k2, v]) => [k2, { id: v.id, ch: v.ch, course_handicap_source: v.course_handicap_source, team: v.team, no_show: v.no_show, scores: v.scores || [], display_name: v.display_name }])), pairings, foursomes, meta, p.id, si)} />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * ALTERNATE SHOT scorecards are per SIDE, not per player. One ball per side means a player row has
 * no score in it — by construction, not because the data is stale — so the public page listed every
 * player as "not started" (staging 248110). This builds a PStat-shaped card for a side: the side's
 * gross from the canonical store, the side's strokes from altShotSides (only the receiving side gets
 * any), and net. Stableford points are meaningless for a one-ball match and are suppressed.
 */
function computeSideStat(gross: (number | null)[], recvPerHole: number[], meta: LiveMeta[]): PStat {
  let g = 0, parPlayed = 0, thru = 0, net = 0;
  const perHole = meta.map((m, i) => {
    const v = gross[i] ?? null;
    const recv = recvPerHole[i] || 0;
    if (v != null && v > 0) { g += v; parPlayed += m.par; thru++; net += v - recv; }
    return { n: m.n, par: m.par, gross: v, recv, pts: null };
  });
  return { gross: g, net, thru, toPar: g - parPlayed, points: 0, perHole, fairways: null, gir: null, putts: null, penalties: null };
}

/** One expandable scorecard row on the public page. Shared by the per-player and per-SIDE rows so
 *  the two look identical and the padding literal exists once, not once per component. */
const SCORE_ROW_CARD: React.CSSProperties = { background: C.card, borderRadius: 12, padding: "12px 14px", marginBottom: 8, cursor: "pointer" };

function SideRow({ title, colorDot, stat, meta, right, status, setsFor }: {
  title: string; colorDot: string | null; stat: PStat; meta: LiveMeta[]; right: string; status: string;
  setsFor?: (si: number | null) => { key: string; strokes: number; gives: number; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div onClick={() => setOpen((o) => !o)} style={SCORE_ROW_CARD}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {colorDot ? <span style={{ width: 11, height: 11, borderRadius: 6, background: colorDot, display: "inline-block", flex: "none" }} /> : null}
        <span style={{ flex: 1, color: C.ink, fontWeight: 800, fontSize: 15, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{title}</span>
        <span style={{ color: C.ink, fontWeight: 800, fontSize: 15 }}>{right}</span>
        <span style={{ color: C.faint }}>{open ? "\u25b4" : "\u25be"}</span>
      </div>
      <div style={{ color: C.faint, fontSize: 11, marginTop: 4, marginLeft: colorDot ? 21 : 0 }}>
        {stat.thru ? `thru ${stat.thru} \u00b7 gross ${stat.gross}` : "not started"}{status ? ` \u00b7 ${status}` : ""}
      </div>
      {open && <PlayerDetail stat={stat} meta={meta} gameType="alt_shot" strokeNet={false} setsFor={setsFor} />}
    </div>
  );
}

function PlayerRow({ p, pos, stat, meta, right, status, gameType, strokeNet, setsFor }: { p: LivePlayer; pos: number; stat: PStat; meta: LiveMeta[]; right: string; status: string; gameType: string; strokeNet: boolean; setsFor?: (si: number | null) => { key: string; strokes: number; gives: number; label: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div onClick={() => setOpen((o) => !o)} style={{ ...SCORE_ROW_CARD, borderRadius: 14, color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 16, color: C.faint, fontWeight: 700 }}>{pos}</span>
        <Avatar src={p.avatar_url} name={p.display_name} size={28} />
        <span style={{ flex: 1, fontWeight: 800, fontSize: 15 }}>{p.display_name}{p.no_show ? " (out)" : ""}</span>
        <span style={{ fontWeight: 800, color: C.green, marginRight: 8 }}>{right}</span>
        <span style={{ color: C.faint }}>{open ? "\u25b4" : "\u25be"}</span>
      </div>
      <div style={{ color: C.faint, fontSize: 11, marginTop: 4, marginLeft: 26 }}>
        {stat.thru ? `thru ${stat.thru} · gross ${stat.gross}` : "not started"}{status ? ` · ${status}` : ""}
      </div>
      {open && <PlayerDetail stat={stat} meta={meta} gameType={gameType} strokeNet={strokeNet} setsFor={setsFor} />}
    </div>
  );
}

function PlayerDetail({ stat, meta, gameType, strokeNet, setsFor }: { stat: PStat; meta: LiveMeta[]; gameType: string; strokeNet: boolean; setsFor?: (si: number | null) => { key: string; strokes: number; gives: number; label: string }[] }) {
  // Same three bases, same colours and the same labels as the app's cards (185.0). This card sits on
  // a cream panel, so the light-ground variants. Before this it drew ONE hardcoded orange row off the
  // full course handicap and never showed the basis the match was scored on.
  const BASIS_COLOR: Record<string, string> = {
    course: C.basisCourse, opponent: C.basisOpponent, group_low: C.basisGroupLow, alt_side: C.basisOpponent,
  };
  const lblCell: React.CSSProperties = { textAlign: "left", padding: "3px 6px", fontWeight: 700 };
  const cCell: React.CSSProperties = { textAlign: "center", padding: "3px 4px" };
  const totCell: React.CSSProperties = { textAlign: "center", padding: "3px 6px", fontWeight: 800, color: C.green };
  // Only an eighteen-hole card splits. A nine renders as a single row of nine: the old
  // Math.ceil(9/2) gave a 5/4 break labelled OUT and IN, which is wrong on both counts for a
  // back nine (holes 10-18). "TOT" is the honest label for a single-table card.
  const splits: [number, number, string][] = meta.length > 9
    ? [[0, Math.ceil(meta.length / 2), "OUT"], [Math.ceil(meta.length / 2), meta.length, "IN"]]
    : [[0, meta.length, "TOT"]];

  const grid = (from: number, to: number, label: string) => {
    const hs = stat.perHole.slice(from, to);
    const parSum = hs.reduce((a, h) => a + h.par, 0);
    const grossSum = hs.reduce((a, h) => a + (h.gross && h.gross > 0 ? h.gross : 0), 0);
    const ptsSum = hs.reduce((a, h) => a + (h.pts || 0), 0);
    return (
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12, minWidth: hs.length * 30 + 72 }}>
          <tbody>
            <tr style={{ color: C.faint }}><td style={lblCell}>Hole</td>{hs.map((h) => <td key={h.n} style={cCell}>{h.n}</td>)}<td style={totCell}>{label}</td></tr>
            <tr style={{ color: C.faint }}><td style={lblCell}>Par</td>{hs.map((h) => <td key={h.n} style={cCell}>{h.par}</td>)}<td style={cCell}>{parSum}</td></tr>
            <tr><td style={lblCell}>Score</td>{hs.map((h) => {
              const c = h.gross == null ? C.faint : h.gross < h.par ? "#1B7A4B" : h.gross === h.par ? "#1E5B8A" : "#C0392B";
              return (
                <td key={h.n} style={cCell}>
                  <div style={{ lineHeight: 0, textAlign: "center" }}>{(setsFor ? setsFor(meta[stat.perHole.indexOf(h)]?.si ?? null).filter((r) => r.strokes > 0) : (h.recv > 0 ? [{ key: "course", strokes: h.recv, gives: 0, label: "course hcp" }] : [])).map((r) => (
                    <div key={r.key} style={{ display: "flex", gap: 2, justifyContent: "center", height: 8 }}>{Array.from({ length: Math.min(r.strokes, 2) }).map((_, d) => strokeGlyph(r.key, BASIS_COLOR[r.key], false, d))}</div>
                  ))}</div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: c }}>{h.gross && h.gross > 0 ? h.gross : "\u00b7"}</div>
                </td>
              );
            })}<td style={totCell}>{grossSum || "\u00b7"}</td></tr>
            {gameType !== "stroke" && gameType !== "alt_shot" && (
            <tr style={{ background: "#F4F0E1" }}><td style={{ ...lblCell, background: "transparent" }}>Points</td>{hs.map((h) => <td key={h.n} style={{ ...cCell, color: C.green, fontWeight: 700 }}>{h.gross && h.gross > 0 ? (h.pts ?? 0) : "\u00b7"}</td>)}<td style={{ ...cCell, color: C.green, fontWeight: 800 }}>{ptsSum}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  const chips: [string, string][] = [];
  if (stat.fairways != null) chips.push(["Fairways", stat.fairways]);
  if (stat.gir != null) chips.push(["GIR", stat.gir]);
  if (stat.putts != null) chips.push(["Putts", String(stat.putts)]);
  if (stat.penalties != null) chips.push(["Penalties", String(stat.penalties)]);

  return (
    <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 10, borderTop: `1px solid ${C.borderCard}`, paddingTop: 6 }}>
      {splits.map(([from, to, label]) => <React.Fragment key={label}>{grid(from, to, label)}</React.Fragment>)}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 13 }}>
        <span style={{ color: C.faint }}>Gross <b style={{ color: C.ink }}>{stat.gross || "\u00b7"}</b>{stat.thru ? <> · Net <b style={{ color: C.ink }}>{Math.round(stat.net)}</b></> : null}</span>
        {gameType === "alt_shot"
          ? <span style={{ color: C.faint }}>One ball per side</span>
          : gameType === "stroke"
          ? <span style={{ color: C.faint }}>Counts <b style={{ color: C.green }}>{strokeNet ? "net" : "gross"}</b></span>
          : <span style={{ color: C.faint }}>Stableford <b style={{ color: C.green }}>{stat.points} pts</b></span>}
      </div>
      {chips.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>{chips.map(([k, v]) => <div key={k} style={{ background: "#F2EEDF", borderRadius: 8, padding: "7px 11px", fontSize: 12 }}>{k} <b style={{ color: C.green }}>{v}</b></div>)}</div>}
      <div style={{ color: C.faint, fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>{(() => {
        const seen = new Map<string, string>();
        for (const m of meta) for (const r of (setsFor ? setsFor(m.si) : [])) if (!seen.has(r.key)) seen.set(r.key, r.label);
        if (!seen.size) seen.set("course", "course hcp");
        return <>{Array.from(seen.entries()).map(([key, label]) => (
          <span key={key} style={{ marginRight: 10, display: "inline-flex", alignItems: "center", gap: 4 }}>{strokeGlyph(key, BASIS_COLOR[key], false, key)} {label}</span>
        ))}<span>(two dots = two strokes). Score colour: under / par / over.</span></>;
      })()}</div>
    </div>
  );
}


function matchLabel(st: { thru: number; lead: number; result: string; noResult?: boolean; holesPlayed?: number }): { text: string; color: string } {
  const WIN = "#1B7A4B", LOSE = "#C0392B", TIE = "#1E5B8A", NEU = "#8B8775";
  if (st.thru === 0) return { text: unplayedLabel(st).toLowerCase(), color: NEU };
  if (st.result !== "") {
    if (st.lead === 0 || st.result === "AS") return { text: "halved", color: TIE };
    return st.lead > 0 ? { text: `won ${st.result}`, color: WIN } : { text: `lost ${st.result}`, color: LOSE };
  }
  if (st.lead === 0) return { text: "all square", color: TIE };
  return st.lead > 0 ? { text: `${st.lead} up`, color: WIN } : { text: `${-st.lead} dn`, color: LOSE };
}

// Every Trifecta leg on this page is labelled from the engine's own contest via the shared
// trifectaRowState, so the public page can never drift from Results (183.1). Before 183.1 the
// singles were recomputed here with matchStatus, which is count-based: a match won 4 & 2 on the
// 16th kept counting and rendered "won 4 UP" at 18 while Results said "4 & 2".
function contestLabel(c: { thru: number; lead: number; settled: boolean; result: string; noResult?: boolean; holesPlayed?: number }): { text: string; color: string; aSide: TrifectaRowSide; bSide: TrifectaRowSide } {
  const WIN = "#1B7A4B", TIE = "#1E5B8A", NEU = "#8B8775";
  const st = trifectaRowState(c);
  if (!c.thru) return { text: unplayedLabel(c).toLowerCase(), color: NEU, aSide: st.aSide, bSide: st.bSide };
  if (st.aSide === "level") return { text: c.settled ? "halved" : "all square", color: TIE, aSide: st.aSide, bSide: st.bSide };
  // Read from the WINNING/LEADING side, never the left player's. 184.0 highlighted the winner's name
  // but kept the old left-player wording, so a row could show Christopher's name in bold green next
  // to "lost 4 & 3" — two opposite signals. The highlight says WHO; this says what.
  const text = c.settled ? `won ${st.label}` : `${st.label.replace(" UP", "")} up`;
  return { text, color: WIN, aSide: st.aSide, bSide: st.bSide };
}

function teamLegLabel(st: { lead: number; thru: number; result: string; settled: boolean; noResult?: boolean; holesPlayed?: number }, teamA: string, teamB: string): { text: string; color: string } {
  const WIN = "#1B7A4B", TIE = "#1E5B8A", NEU = "#8B8775";
  const { lead, thru } = st, result = st.settled ? st.result || "" : "";
  if (thru === 0) return { text: unplayedLabel(st).toLowerCase(), color: NEU };
  if (result === "Halved") return { text: "halved", color: TIE };
  if (result && result !== "") return { text: `${(lead > 0 ? teamA : teamB) || "Team"} won ${result}`, color: WIN };
  if (lead === 0) return { text: "all square", color: TIE };
  return { text: `${(lead > 0 ? teamA : teamB) || "Team"} ${Math.abs(lead)} up`, color: WIN };
}

function MatchupsBlock({ game, byId, pairings, foursomes, meta, allowance, altShotScores }: {
  game: LiveGame; byId: Record<string, LivePlayer>;
  pairings: LiveData["pairings"]; foursomes: LiveData["foursomes"];
  meta: LiveMeta[]; allowance: number; altShotScores: LiveAltShotScore[];
}) {
  const gt = game.game_type;
  if (gt !== "match" && gt !== "fourball" && gt !== "trifecta" && gt !== "alt_shot") return null;
  const teams = game.teams || [];
  const tColor: Record<string, string> = {}; const tName: Record<string, string> = {};
  teams.forEach((t, i) => { tColor[t.key] = teamColor(t.name, i); tName[t.key] = t.name; });
  const colorOf = (id?: string | null) => { const k = id ? byId[id]?.team : null; return k ? tColor[k] : null; };
  const teamNameOf = (id?: string | null) => { const k = id ? byId[id]?.team : null; return k ? (tName[k] || k) : ""; };
  const mem = (ids: (string | null)[]): FourballMember[] => ids.filter(Boolean).map((id) => { const q = byId[id as string]; return { id: id as string, gross: q?.scores || [], ch: liveCh(q?.ch ?? null, meta.length, q?.course_handicap_source), noShow: !!q?.no_show }; });
  const nm = (id?: string | null) => (id ? (byId[id]?.display_name || "\u2014") : "\u2014");
  const sq = (color: string | null) => color ? <span style={{ width: 9, height: 9, borderRadius: 6, background: color, display: "inline-block", flex: "none" }} /> : null;
  const nameStyle: React.CSSProperties = { fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  const cardStyle: React.CSSProperties = { background: C.card, borderRadius: 14, color: C.ink, padding: "12px 14px", marginTop: 8 };

  const SIDE_EMPHASIS: Record<TrifectaRowSide, React.CSSProperties> = {
    won: { fontWeight: 800, color: "#1B7A4B" },
    leads: { fontWeight: 700, color: "#1B7A4B" },
    lost: { fontWeight: 500, color: "#8B8775" },
    trails: { fontWeight: 700 },
    level: { fontWeight: 700 },
  };
  const Leg = (key: string, first: boolean, leftIds: string[], rightIds: string[], label: { text: string; color: string }, tag?: string, sides?: { aSide: TrifectaRowSide; bSide: TrifectaRowSide }) => (
    <div key={key} style={{ display: "flex", alignItems: "center", padding: "8px 0", borderTop: first ? "none" : `1px solid ${C.line}` }}>
      {tag && <span style={{ color: C.faint, fontSize: 11, fontWeight: 700, width: 48, flex: "none" }}>{tag}</span>}
      <span style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>{sq(colorOf(leftIds[0]))}<span style={{ ...nameStyle, ...(sides ? SIDE_EMPHASIS[sides.aSide] : null) }}>{leftIds.map(nm).join(" & ")}</span></span>
      <span style={{ color: "#B8B19A", fontSize: 11, fontWeight: 700, padding: "0 6px", flex: "none" }}>vs</span>
      <span style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0, justifyContent: "flex-end" }}><span style={{ ...nameStyle, textAlign: "right", ...(sides ? SIDE_EMPHASIS[sides.bSide] : null) }}>{rightIds.map(nm).join(" & ")}</span>{sq(colorOf(rightIds[0]))}</span>
      <span style={{ fontWeight: 800, fontSize: 13, minWidth: 64, textAlign: "right", flex: "none", color: label.color }}>{label.text}</span>
    </div>
  );

  // Every matchup number on this page comes from lib/live-scoring, which CI holds against the app's
  // own answers (lib/live-parity.diff.test.ts). Display stays local to this route; arithmetic does not.
  const legs: LiveLeg[] = liveLegs(
    { game_type: gt, status: game.status, allowance_pct: game.allowance_pct, team_score_mode: game.team_score_mode },
    Object.fromEntries(Object.entries(byId).map(([k, v]) => [k, { id: v.id, ch: v.ch, course_handicap_source: v.course_handicap_source, team: v.team, no_show: v.no_show, scores: v.scores || [], start_hole: v.start_hole ?? null, tee_group: v.tee_group ?? null }])),
    pairings,
    foursomes,
    meta,
    allowance,
    altShotScores,
  );

  let body: React.ReactNode = null;

  if (gt === "match") {
    const prs = pairings.filter((pr) => pr.a && pr.b);
    if (!prs.length) return null;
    body = (
      <div style={cardStyle}>
        {prs.map((pr, i) => {
          const leg = legs.find((l) => l.aIds[0] === pr.a && l.bIds[0] === pr.b);
          const lbl = leg ? contestLabel(leg) : { text: "not started", color: "#8B8775", aSide: "level" as TrifectaRowSide, bSide: "level" as TrifectaRowSide };
          return Leg(`m${i}`, i === 0, [pr.a as string], [pr.b as string], lbl, undefined, lbl);
        })}
      </div>
    );
  } else if (gt === "fourball") {
    if (!foursomes.length) return null;
    body = <>{foursomes.map((f, i) => {
      const aIds = (f.a || []).filter(Boolean) as string[]; const bIds = (f.b || []).filter(Boolean) as string[];
      if (!aIds.length || !bIds.length) return null;
      const leg = legs.find((l) => l.kind === "fourball" && l.aIds.join() === aIds.join() && l.bIds.join() === bIds.join());
      const st: Pick<LiveLeg, "lead" | "thru" | "result" | "settled" | "noResult" | "holesPlayed"> = leg || { lead: 0, thru: 0, result: "", settled: false };
      const lbl = teamLegLabel(st, teamNameOf(aIds[0]), teamNameOf(bIds[0]));
      return (
        <div key={`f${i}`} style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontWeight: 800, fontSize: 14 }}><span>{f.name || `Foursome ${i + 1}`}</span><span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{st.thru ? `thru ${st.thru}` : unplayedLabel(st).toLowerCase()}</span></div>
          {Leg(`f${i}r`, true, aIds, bIds, lbl)}
        </div>
      );
    })}</>;
  } else if (gt === "alt_shot") {
    // One ball per SIDE: no individual matchups to draw and no per-player strokes. The side handicap
    // is the difference between the two sides and both partners share it. The leg comes from
    // lib/live-scoring, which reads the side-owned store (0140/0141) exposed to this page by 0151 —
    // before that the format could not be shown publicly at all.
    if (!foursomes.length) return null;
    body = <>{foursomes.map((f, i) => {
      const aIds = (f.a || []).filter(Boolean) as string[]; const bIds = (f.b || []).filter(Boolean) as string[];
      if (!aIds.length || !bIds.length) return null;
      const leg = legs.find((l) => l.kind === "team" && l.aIds.join() === aIds.join() && l.bIds.join() === bIds.join());
      const st: Pick<LiveLeg, "lead" | "thru" | "result" | "settled" | "noResult" | "holesPlayed"> = leg || { lead: 0, thru: 0, result: "", settled: false };
      const lbl = teamLegLabel(st, teamNameOf(aIds[0]), teamNameOf(bIds[0]));
      return (
        <div key={`as${i}`} style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontWeight: 800, fontSize: 14 }}><span>{f.name || `Foursome ${i + 1}`}</span><span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{st.thru ? `thru ${st.thru}` : unplayedLabel(st).toLowerCase()}</span></div>
          {Leg(`as${i}r`, true, aIds, bIds, lbl)}
        </div>
      );
    })}</>;
  } else {
    if (!foursomes.length) return null;
    const mode = game.team_score_mode || "best_ball";
    body = <>{foursomes.map((f, i) => {
      const aIds = (f.a || []).filter(Boolean) as string[]; const bIds = (f.b || []).filter(Boolean) as string[];
      if (!aIds.length || !bIds.length) return null;
      const mine = legs.filter((l) => l.aIds.every((x) => aIds.includes(x)) && l.bIds.every((x) => bIds.includes(x)));
      const singles = mine.filter((c) => c.kind === "single");
      const team = mine.find((c) => c.kind === "team");
      const tri = { thru: Math.max(0, ...mine.map((c) => c.thru)), noResult: mine.some((c) => c.noResult), holesPlayed: Math.max(0, ...mine.map((c) => c.holesPlayed ?? 0)) };
      return (
        <div key={`t${i}`} style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontWeight: 800, fontSize: 14 }}><span>{f.name || `Foursome ${i + 1}`}</span><span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{tri.thru ? `thru ${tri.thru}` : unplayedLabel(tri).toLowerCase()}</span></div>
          {singles.map((c, si) => {
            const lbl = contestLabel(c);
            return Leg(`t${i}s${si}`, si === 0, [c.aIds[0]], [c.bIds[0]], lbl, "Single", lbl);
          })}
          {team && (() => {
            const lbl = teamLegLabel(team, teamNameOf(aIds[0]), teamNameOf(bIds[0]));
            return (
              <div style={{ background: "#F4F0E1", borderRadius: 8, padding: "8px 10px", marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Team point <span style={{ color: C.faint, fontWeight: 500 }}>({mode === "aggregate" ? "aggregate" : "better ball"})</span></span>
                <span style={{ fontWeight: 800, fontSize: 13, color: lbl.color }}>{lbl.text}</span>
              </div>
            );
          })()}
        </div>
      );
    })}</>;
  }

  return (<><SectionTitle>Matchups</SectionTitle>{body}</>);
}

function SkinsCarry({ game, players, meta, allowance }: { game: LiveGame; players: LivePlayer[]; meta: LiveMeta[]; allowance: number }) {
  if (game.game_type !== "skins") return null;
  // 212.36: carry-overs across the whole field exist only in INDIVIDUAL skins with ties carried. A halved game carries
  // nothing; team skins (1:1, 2 v 2) are scored match by match (lib/live-skins), so a field-wide pot is not their game.
  if (game.skins_mode === "split" || (game.teams || []).length === 2) return null;
  const sp: SkinPlayer[] = players.map((p) => ({ id: p.id, name: p.display_name, gross: p.scores || [], ch: liveCh(p.ch, meta.length, p.course_handicap_source) }));
  const res = computeSkins(withPlayStart(meta, sharedStartHole(players)), sp, allowance);   // 212.149: play order
  const carried = res.holes.filter((h) => h.decided && h.winnerId === null).map((h) => h.hole);
  const bigWins = res.holes.filter((h) => h.decided && h.winnerId && h.value > 1).map((h) => ({ hole: h.hole, value: h.value, who: players.find((p) => p.id === h.winnerId)?.display_name || "" }));
  if (!carried.length && !bigWins.length && res.carryAtEnd <= 0) return null;
  return (
    <>
      <SectionTitle>Carryovers</SectionTitle>
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "12px 14px", fontSize: 13, lineHeight: 1.5 }}>
        {carried.length > 0 && <div>Holes tied and carried: <b>{carried.join(", ")}</b>.</div>}
        {bigWins.map((b) => <div key={b.hole} style={{ marginTop: 4 }}>{b.who} took a <b>{b.value}-skin</b> pot on hole {b.hole}.</div>)}
        {res.carryAtEnd > 0 && <div style={{ marginTop: 4, color: C.faint }}>{res.carryAtEnd} skin{res.carryAtEnd === 1 ? "" : "s"} still in the pot.</div>}
      </div>
    </>
  );
}


/** 212.136: the Colosseum on the live page — the same engine as the app (lib/colosseum): the table, one row a player. */
function LiveColosseum({ data }: { data: LiveData }) {
  const { game, players } = data;
  const meta = game.holes_meta || [];
  // the sides travel with the game so a Cup / team Colosseum counts cross-side pairs only — the same as the team standings above it
  const shapeGame = { game_type: "colosseum", status: game.status, course_par: game.course_par ?? null, allowance_pct: game.allowance_pct, holes_meta: meta, pairings: [], teams: game.teams ?? null, foursomes: null } as never;
  const field = players.map((p) => ({ id: p.id, user_id: p.id, display_name: p.display_name, course_handicap: liveCh(p.ch ?? null, meta.length, p.course_handicap_source), course_handicap_source: "manual" as const, scores: p.scores || [], tee_group: p.tee_group, team: p.team, no_show: p.no_show }));
  const st = colosseumStandings(shapeGame, field as never);
  if (st.rows.length < 2) return null;
  const half = fmtHalf;   // the page's own half printer (the same rule as lib/colosseum fmtHalf)
  const decided = st.matches.filter((m) => m.status.decided).length;
  const th: React.CSSProperties = { color: C.faint, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "4px 10px" };
  const td: React.CSSProperties = { borderTop: `1px solid ${C.line}`, padding: "6px 12px", textAlign: "right", fontSize: 13, fontVariantNumeric: "tabular-nums" };
  return (
    <>
      <SectionTitle>{`Colosseum${game.teams && game.teams.length === 2 ? " · side v side" : ""} · ${st.rows.length} players · ${decided} of ${st.matchCount} matches decided`}</SectionTitle>
      {/* 212.142: once the game is over, the top of the table is named — "Champion of the Colosseum" */}
      {game.status === "ended" && st.rows[0]?.played ? (
        <div data-live-colosseum-champion style={{ color: C.cream, fontSize: 14, fontWeight: 800, margin: "4px 0 8px" }}>
          {(() => { const lead = st.rows.filter((r) => r.rank === st.rows[0].rank); return lead.length > 1 ? `${lead.map((r) => r.name).join(" and ")} share the Colosseum crown` : `${lead[0].name} is Champion of the Colosseum`; })()}
        </div>
      ) : null}
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "8px 12px" }} data-live-colosseum>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Player</th><th style={th}>W</th><th style={th}>L</th><th style={th}>H</th><th style={th}>Pts</th><th style={th}>Holes</th></tr></thead>
          <tbody>{st.rows.map((r) => (
            <tr key={r.key}>
              <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>{r.pos}</td>
              <td style={{ ...td, textAlign: "left", fontWeight: 700 }}>{r.name}</td>
              <td style={td}>{r.won}</td><td style={td}>{r.lost}</td><td style={td}>{r.halved}</td>
              <td style={{ ...td, fontWeight: 800 }}>{half(r.points)}</td>
              <td style={td}>{r.holes > 0 ? `+${r.holes}` : r.holes}</td>
            </tr>
          ))}</tbody>
        </table>
        <div style={{ color: C.faint, fontSize: 11, marginTop: 6, lineHeight: 1.5 }}>1 point a win, ½ a halve; a match still in play counts as it stands. Ties: the matches between the tied players, then holes up.</div>
      </div>
    </>
  );
}

/** 212.141: the Lowdown on the live page — the same engine as the app (lib/lowdown): the team leaderboard, the round-robin
 *  table, or the matches. Fixed-layout tables at full width (no sideways scroll on a phone). */
function LiveLowdown({ data }: { data: LiveData }) {
  const { game, players, foursomes } = data;
  const meta = game.holes_meta || [];
  const lg = liveLowdownGame(game as never, foursomes, meta);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const r = lowdownResults(lg, liveLowdownPlayers(byId as never, meta.length) as never);
  if (!r.cards.length) return null;
  const short = shortNamer(players);   // first names unless two share one (lib/short-names)
  const name = (id: string) => short(byId[id]?.display_name, "?");
  const toPar = (x: number) => (x === 0 ? "E" : x > 0 ? `+${x}` : String(x));
  const th: React.CSSProperties = { color: C.faint, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "8px 0" };
  const td: React.CSSProperties = { borderTop: `1px solid ${C.line}`, padding: "8px 0", textAlign: "right", fontSize: 13, fontVariantNumeric: "tabular-nums" };
  const clip: React.CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  const best = lowdownSubtitle(r.count, r.pool);
  return (
    <>
      <SectionTitle>{`Lowdown · ${best} · ${r.cards.length} teams`}</SectionTitle>
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "8px 12px" }} data-live-lowdown>
        {r.mode === "stroke" ? (
          <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
            <colgroup><col style={{ width: "12%" }} /><col style={{ width: "52%" }} /><col style={{ width: "14%" }} /><col style={{ width: "22%" }} /></colgroup>
            <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>Thru</th><th style={th}>Net</th></tr></thead>
            <tbody>{r.board.map((c) => (
              <tr key={c.key}>
                <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>{c.pos}</td>
                <td style={{ ...td, textAlign: "left", ...clip }}><b>{c.name}</b><span style={{ display: "block", color: C.faint, fontSize: 11, ...clip }}>{c.members.map(name).join(" · ")}</span></td>
                <td style={td}>{c.thru || "—"}</td>
                <td style={{ ...td, fontWeight: 800 }}>{c.thru ? toPar(c.toPar) : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : r.standings.length ? (
          <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
            <colgroup><col style={{ width: "11%" }} /><col style={{ width: "41%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "10%" }} /><col style={{ width: "11%" }} /></colgroup>
            <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>W</th><th style={th}>L</th><th style={th}>H</th><th style={th}>Pts</th><th style={th}>Holes</th></tr></thead>
            <tbody>{r.standings.map((s) => (
              <tr key={s.key}>
                <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>{s.pos}</td>
                <td style={{ ...td, textAlign: "left", ...clip }}><b>{s.name}</b><span style={{ display: "block", color: C.faint, fontSize: 11, ...clip }}>{s.members.map(name).join(" · ")}</span></td>
                <td style={td}>{s.won}</td><td style={td}>{s.lost}</td><td style={td}>{s.halved}</td>
                <td style={{ ...td, fontWeight: 800 }}>{fmtHalf(s.points)}</td>
                <td style={td}>{s.holes > 0 ? `+${s.holes}` : s.holes}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : (
          r.matches.map((m) => (
            <div key={`${m.a}-${m.b}`} style={{ borderTop: `1px solid ${C.line}`, padding: "8px 0" }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{m.name ? `${m.name} · ` : ""}{m.aName} v {m.bName}</div>
              {/* 212.188: the match's ledger — both teams hole by hole, as in the app */}
              {m.status.thru > 0 ? <div style={{ marginTop: 6 }}><LowdownMatchLedger a={r.cards.find((c) => c.key === m.a)!} b={r.cards.find((c) => c.key === m.b)!} match={m} holes={meta as { n: number; par: number }[]} nameOf={(k) => name(k)} /></div> : null}
              <div style={{ color: C.faint, fontSize: 12 }}>{noSplit(m.status.thru === 0 ? unplayedLabel(m.status) : m.status.decided ? (m.status.lead === 0 ? "Halved" : `${m.status.lead > 0 ? m.aName : m.bName} won ${m.status.result}`) : m.status.lead === 0 ? `All square thru ${m.status.thru}` : `${m.status.lead > 0 ? m.aName : m.bName} ${Math.abs(m.status.lead)} UP thru ${m.status.thru}`)}</div>
            </div>
          ))
        )}
        <div style={{ color: C.faint, fontSize: 11, marginTop: 6, lineHeight: 1.5 }}>Own ball, net; each hole a team counts its best {r.count}.{r.rotation ? " Uneven teams sit one player out a hole, in turn." : ""}</div>
      </div>
    </>
  );
}

/** 211.1: a scramble on the live page — the same engine as the app (lib/scramble): the leaderboard or the matches. */
/** 212.1: a scramble's teams on the live page — ONE calculation for the leaderboard and the team cards. */
function liveScrambleTeams(data: LiveData) {
  const { game, players, foursomes } = data;
  const meta = game.holes_meta || [];
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  let n = 0;
  return foursomes.flatMap((f) => (["a", "b"] as const).flatMap((side) => {
    const ids = (f[side] || []).filter(Boolean) as string[];
    if (!ids.length) return [];
    n++;
    // 212.3: the shared live rule (lib/live-scramble) — the Cup live page uses the same one
    const handicap = liveScrambleTeamHandicap(game as never, ids.map((id) => byId[id]?.ch ?? 0), f[side === "a" ? "a_hcp" : "b_hcp"]);
    const cup = cupSideNames(game as never);   // 212.5: a Ryder Cup scramble's sides are the Cup's teams
    return [{ key: `${f.id}:${side}`, groupId: f.id, side, name: scrambleTeamName(f as never, side, n, cup, (id) => byId[id]?.display_name), members: ids.map((id) => byId[id]?.display_name ?? "?"), handicap,
      scores: canonicalAltShotGross((data.alt_shot_scores || []) as never, f.id, side, meta.length, null) }];
  }));
}

function LiveScramble({ data }: { data: LiveData }) {
  const { game, foursomes } = data;
  const meta = game.holes_meta || [];
  const gross = game.scramble_handicap === "gross";
  const teams = liveScrambleTeams(data);
  const toPar = (x: number) => (x === 0 ? "E" : x > 0 ? `+${x}` : String(x));
  if (!teams.length) return null;
  if (game.scramble_mode === "match") {
    return (
      <>
        <SectionTitle>Scramble matches</SectionTitle>
        <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: 14 }} data-live-scramble>
          {foursomes.map((f) => {
            const a = teams.find((t) => t.groupId === f.id && t.side === "a"), b = teams.find((t) => t.groupId === f.id && t.side === "b");
            if (!a || !b) return null;
            // 212.152: the group's play order — its players' start hole (0250), as the app's scramble results
            const groupPlayers = [...(f.a || []), ...(f.b || [])].filter(Boolean).map((id) => data.players.find((p) => p.id === id)).filter(Boolean);
            const st = scrambleMatch(resultHoles({ status: game.status, holes_meta: meta } as never, groupPlayers) as never, a, b);   // 212.143
            const leader = st.lead > 0 ? a.name : b.name;
            const line = st.thru === 0 ? unplayedLabel(st) : st.decided ? (st.lead === 0 ? "Halved" : `${leader} won ${st.result}`) : st.lead === 0 ? `All square thru ${st.thru}` : `${leader} ${Math.abs(st.lead)} UP thru ${st.thru}`;
            return <div key={f.id} style={{ marginBottom: 10 }}><div style={{ fontWeight: 800, fontSize: 15 }}>{noSplit(line)}</div>
              <div style={{ color: C.faint, fontSize: 12, marginTop: 3 }}>{a.name}: {a.members.join(" · ")} — {b.name}: {b.members.join(" · ")}</div></div>;
          })}
        </div>
      </>
    );
  }
  const board = scrambleLeaderboard(meta as never, teams, gross ? "gross" : "net");
  return (
    <>
      <SectionTitle>{`Scramble leaderboard · ${gross ? "gross" : "net"}`}</SectionTitle>
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: 14 }} data-live-scramble>
        {board.map((r, i) => {
          const t = teams.find((x) => x.key === r.key)!;
          return (
            <div key={r.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: i ? "1px solid #E8E2CE" : "none", padding: "8px 12px" }}>
              <div><div style={{ fontWeight: 800, fontSize: 15 }}>{r.pos} · {r.name}</div><div style={{ color: C.faint, fontSize: 12, marginTop: 2 }}>{t.members.join(" · ")}{r.thru ? ` · thru ${r.thru}` : ""}</div></div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800, color: i === 0 && r.thru ? C.green : C.faint }}>{r.thru ? toPar(gross ? r.grossToPar : r.netToPar) : "—"}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
