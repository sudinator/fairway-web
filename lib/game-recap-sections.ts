import { scoreDescription } from "./recorded-stats";
// Format-specific sections of the game recap (207.2): the second line under the headline, the results
// table each format needs, and that format's highlight tiles. Built ONLY on the engines and the shared
// results library. Ordering rules agreed with the owner: team formats group results by winning team
// (the day's winner first), then largest margin; formats without teams by largest margin; halves and
// splits last; equal margins keep tee order.
import { unplayedLabel, matchStatus, fourballStatus, altShotStatus, computeTrifecta, computeSkins, computeHeadToHeadSkins, computeTeamBestBallSkins, type SkinPlayer, resultHoles, playOrder, skinHoles } from "@/lib/golf";
import { fmtSkins } from "@/lib/skins-format";
import { pkey, chBasis, shapeOf, skinsTieOf, altShotSides } from "@/lib/game-shape";
import * as PS from "@/lib/player-scoring";
import { membersOf, altShotInputsFor, playerLookup } from "@/lib/game-results";
import { rankTies, type Ranked, type Highlights } from "@/lib/game-highlights";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import { inTheGame, type Game, type Player } from "@/lib/game-types";
import { isFullCard } from "@/lib/round-rules";
import { scrambleResults } from "@/lib/scramble-game";
import { colosseumStandings } from "@/lib/colosseum";
import { lowdownResults, lowdownSubtitle, lowdownScoreText, lowdownCredits, lowdownCreditLine } from "@/lib/lowdown";
import { indivSegScheme, segRanges, segValues, segLeadersFor } from "@/lib/segments";

export type MatchRow = { winners: string[]; losers: string[]; result: string; team: string | null; halved: boolean; lead: number; thru: number };
export type SkinRow = { name: string; holes: { n: number; value: number }[]; skins: number };
export type SkinMatchRow = { a: string[]; b: string[]; aSkins: number; bSkins: number; winnerTeam: string | null };
export type Tile = { label: string; who: string; what: string };
export type RecapSections = {
  sub: string | null;
  matches?: { title: string; rows: MatchRow[] };
  skins?: SkinRow[];
  skinMatches?: { title: string; rows: SkinMatchRow[] };
  leaderboard?: { basis: "net" | "gross" | "points"; rows: Ranked<{ name: string; score: number; gross: number }> };
  flights?: { name: string; players: number; rows: Ranked<{ name: string; score: number }> }[];
  pairs?: { /** several matches: net is off each pair's full handicap */ full?: boolean; gross: Ranked<{ names: string[]; score: number }>; net: Ranked<{ names: string[]; score: number }> };
  individualStats: boolean;      // false for alternate shot (one ball per pair) and scramble (one per team)
  /** 211.1: a scramble's final leaderboard, or its matches. */
  scramble?: { mode: "field" | "match"; gross: boolean; rows: { pos: string; name: string; members: string; gross: number; handicap: number; net: number; toPar: number; thru: number; holes?: number }[]; matches: { name: string; line: string; a: string; b: string }[] };
  /** 212.136: the Colosseum's final table (every player) — pos, name, record, points, holes up. */
  colosseum?: { rows: { pos: string; name: string; won: number; lost: number; halved: number; points: number; holes: number }[]; matches: number };
  /** 212.141: the Lowdown — the team leaderboard (stroke play), the round-robin table, or its matches; "Best 2 of 3". */
  lowdown?: {
    mode: "stroke" | "match"; best: string;
    board: { pos: string; name: string; members: string; score: string }[];
    table: { pos: string; name: string; members: string; won: number; lost: number; halved: number; points: number; holes: number }[];
    matches: { name: string; line: string; a: string; b: string }[];
    /** 212.142: who counted — each team's members with their credit line and share, ★ for the one who carried it, and
     *  every hole (each member's net, counted / out, the team's counted nets to par) for "Show every hole". */
    credits: {
      team: string; teamShort: string; toPar: number | null;
      members: { name: string; line: string; share: number; star: boolean }[];
      holes: { n: number; par: number; cells: { net: number | null; counted: boolean; out: boolean }[]; toPar: number | null }[];
    }[];
  };
  tiles: Tile[];
  /** 212.71: the game's segments (sixes / nines) — each segment's winner(s) and value — when the game had a scheme. */
  segments?: { label: string; short: string; who: string[]; val: number; unit: "pts" | "net" }[];
  /** 212.71: stat and streak tiles, every one entered (the share image keeps the notable ones, two at most). */
  statTiles: (Tile & { notable: boolean })[];
};

const other = (t: string) => (t === "A" ? "B" : "A");
const byMargin = (a: { lead: number; thru: number }, b: { lead: number; thru: number }) => Math.abs(b.lead) - Math.abs(a.lead) || a.thru - b.thru;
/** Team results: the day's winner first, then the other side, then halves; largest margin first in each. */
export function orderTeamRows<T extends { team: string | null; halved: boolean; lead: number; thru: number }>(rows: T[], dayWinner: string): T[] {
  const s = (t: string | null) => rows.filter((r) => !r.halved && r.team === t).sort(byMargin);
  return [...s(dayWinner), ...s(other(dayWinner)), ...rows.filter((r) => r.halved)];
}
export function orderByMargin<T extends { halved: boolean; lead: number; thru: number }>(rows: T[]): T[] {
  return [...rows.filter((r) => !r.halved).sort(byMargin), ...rows.filter((r) => r.halved)];
}
const toRow = (aNames: string[], bNames: string[], teamA: string | null, lead: number, thru: number, result: string): MatchRow =>
  lead === 0 ? { winners: aNames, losers: bNames, result: "AS", team: null, halved: true, lead, thru }
  : lead > 0 ? { winners: aNames, losers: bNames, result, team: teamA, halved: false, lead, thru }
  : { winners: bNames, losers: aNames, result, team: teamA ? other(teamA) : null, halved: false, lead, thru };
/** Comeback: the largest deficit a match winner (or halver) overturned, replaying the engine hole by hole. */
function comeback(game: Game, statusAt: (k: number) => number, final: number, aNames: string[], bNames: string[]) {
  const n = game.holes_meta?.length ?? 18; let minA = 0, maxA = 0;
  for (let k = 1; k <= n; k++) { const l = statusAt(k); minA = Math.min(minA, l); maxA = Math.max(maxA, l); }
  // Either side may have come back to a halve; the larger deficit is the story.
  const a = final >= 0 && minA <= -2 ? { who: aNames, down: -minA, vs: bNames, halved: final === 0 } : null;
  const b = final <= 0 && maxA >= 2 ? { who: bNames, down: maxA, vs: aNames, halved: final === 0 } : null;
  return a && b ? (a.down >= b.down ? a : b) : a ?? b;
}
/** 212.149: each hole's position in play order (the match's start hole), so "after k holes" means the first k PLAYED. */
const rankOf = (hs: { pos?: number }[]) => { const r: number[] = hs.map((_, i) => i); playOrder(hs).forEach((i, k) => { r[i] = k; }); return r; };
const truncate = (players: Player[], k: number, rank: number[] = []) => players.map((p) => ({ ...p, scores: (p.scores || []).map((x, i) => ((rank[i] ?? i) < k ? x : null)) })) as Player[];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : w.endsWith("h") ? "es" : "s"}`;
/** "6 of 10 singles went to the last hole" — or "none of the 4 singles…" when none did. 212.151: "the last hole", not "the
 *  18th" — a group that teed off on 10 finishes on 9 (212.149 play order). */
const toLast = (k: number, of: number, what: string, _holes: number) => of === 1 ? `the ${what} match ${k ? "went to" : "was over before"} the last hole` : k === 0 ? `none of the ${of} ${what} went to the last hole` : `${k} of ${of} ${what} went to the last hole`;
/** "A", "A and B", "A, B and C". */
export const andList = (xs: string[]) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

export function buildRecapSections(game: Game, players: Player[], altShotScores: AltShotScoreRow[], h: Highlights, teamResult: { winner: string | null } | null): RecapSections {
  const shape = shapeOf(game);
  const holes = game.holes_meta?.length ?? 18;
  const playerOf = playerLookup(players);
  const nm = (k: string) => playerOf(k)?.display_name ?? "?";
  const teamName = (k: string | null) => (Array.isArray(game.teams) ? game.teams.find((t: any) => t.key === k)?.name : null) ?? k ?? "";
  const ch = (p: Player) => chBasis(p, game.course_par, holes);
  const tiles: Tile[] = [];
  const common = () => {
    if (h.bestNetHole) tiles.push({ label: "Best net hole", who: h.bestNetHole.name, what: `${scoreDescription(h.bestNetHole.grossVsPar)} on ${h.bestNetHole.n} · net ${scoreDescription(h.bestNetHole.netVsPar)}` });
    if (h.mostParsOrBetter) tiles.push({ label: "Most pars or better", who: h.mostParsOrBetter.names.join(" · "), what: String(h.mostParsOrBetter.count) });
  };
  const out: RecapSections = { sub: null, individualStats: true, tiles, statTiles: [] };
  if (game.game_type === "scramble") {
    // 211.1: team scores only — no individual stats; the same results as the game screen.
    const r = scrambleResults(game, players, altShotScores);
    out.individualStats = false;
    out.scramble = { mode: r.mode, gross: r.gross, matches: r.matches.map((m) => ({ name: m.name, line: m.line, a: `${m.a.name}: ${m.a.memberNames.join(" & ")}`, b: `${m.b.name}: ${m.b.memberNames.join(" & ")}` })),
      rows: r.board.filter((b) => b.thru > 0).map((b) => ({ pos: b.pos, name: b.name, members: (r.teams.find((x) => x.key === b.key)?.memberNames || []).join(", "),
        gross: b.gross, handicap: b.handicap, net: b.net, toPar: r.gross ? b.grossToPar : b.netToPar, thru: b.thru, holes: Array.isArray(game.holes_meta) ? game.holes_meta.length : 18 })) };
    out.sub = r.mode === "match" ? `Team v team scramble · ${r.matches.length} match${r.matches.length === 1 ? "" : "es"}` : `${r.teams.length} teams · ${r.gross ? "gross" : "net, USGA scramble allowance"}`;
    return out;
  }
  const dayWinner = teamResult?.winner ?? "A";
  let best: { who: string[]; down: number; vs: string[]; halved: boolean } | null = null;
  const consider = (c: typeof best) => { if (c && (!best || c.down > best.down)) best = c; };

  // ---- Singles match play (with or without teams) ----
  if (game.game_type === "match") {
    const rows: MatchRow[] = [];
    (game.pairings || []).forEach((pr) => {
      const pa = playerOf(pr.a), pb = playerOf(pr.b); if (!pa || !pb) return;
      const rh = resultHoles(game, [pa, pb], players), rk = rankOf(rh);   // 212.149: play order
      const st = matchStatus(rh, pa.scores || [], pb.scores || [], ch(pa), ch(pb), game.allowance_pct ?? 100);
      if (!st.result) return;
      rows.push(toRow([pa.display_name], [pb.display_name], shape.usesTeams ? pa.team ?? null : null, st.lead, st.thru, st.result));
      consider(comeback(game, (k) => matchStatus(rh, (pa.scores || []).map((x, i) => (rk[i] < k ? x : null)), (pb.scores || []).map((x, i) => (rk[i] < k ? x : null)), ch(pa), ch(pb), game.allowance_pct ?? 100).lead, st.lead, [pa.display_name], [pb.display_name]));
    });
    const to18 = rows.filter((r) => r.thru === holes).length, halves = rows.filter((r) => r.halved).length;
    out.matches = { title: shape.usesTeams ? "THE SINGLES" : "THE RESULTS", rows: shape.usesTeams ? orderTeamRows(rows, dayWinner) : orderByMargin(rows) };
    out.sub = `${toLast(to18, rows.length, "singles", holes)}${!shape.usesTeams && halves ? ` · ${halves === 1 ? "one" : halves} halved` : ""}`;
    out.sub = out.sub.charAt(0).toUpperCase() + out.sub.slice(1);
    const big = orderByMargin(rows)[0];
    if (big && !big.halved) { const ties = rows.filter((r) => !r.halved && r.lead !== 0 && Math.abs(r.lead) === Math.abs(big.lead) && r.thru === big.thru); tiles.push({ label: ties.length > 1 ? "Biggest wins" : "Biggest win", who: ties.map((r) => r.winners.join(" & ")).join(" · "), what: big.result + (ties.length > 1 ? " each" : "") }); }
    if (shape.usesTeams && teamResult?.winner) {
      const lose = rows.filter((r) => !r.halved && r.team === other(teamResult.winner!));
      if (lose.length === 1) tiles.push({ label: `${teamName(other(teamResult.winner))}'s only win`, who: lose[0].winners.join(" & "), what: `${lose[0].result} over ${lose[0].losers.join(" & ")}` });
    }
  }
  // ---- Lowdown (212.141): the team leaderboard, the round robin, or the matches — own ball, so player stats stay ----
  if (game.game_type === "lowdown") {
    const r = lowdownResults(game as never, players as never);
    const nh = game.holes_meta?.length ?? 18;
    const nameOfP = (k: string) => players.find((p) => pkey(p) === k)?.display_name ?? "?";
    const members = (keys: string[]) => keys.map(nameOfP).join(" · ");
    const best = lowdownSubtitle(r.count, r.pool);
    const memOf = (k: string) => r.cards.find((c) => c.key === k)?.members ?? [];
    out.lowdown = {
      mode: r.mode, best,
      board: r.board.map((x) => ({ pos: x.pos, name: x.name, members: members(x.members), score: x.thru ? lowdownScoreText(x, nh) : "—" })),
      table: r.standings.map((x) => ({ pos: x.pos, name: x.name, members: members(x.members), won: x.won, lost: x.lost, halved: x.halved, points: x.points, holes: x.holes })),
      matches: r.standings.length ? [] : r.matches.map((m) => {
        const st = m.status, lead = st.lead;
        const line = st.thru === 0 ? unplayedLabel(st) : st.decided ? (lead === 0 ? "Halved" : `${lead > 0 ? m.aName : m.bName} won ${st.result}`) : lead === 0 ? `All square thru ${st.thru}` : `${lead > 0 ? m.aName : m.bName} ${Math.abs(lead)} UP thru ${st.thru}`;
        return { name: m.name ?? `${m.aName} v ${m.bName}`, line, a: `${m.aName}: ${members(memOf(m.a))}`, b: `${m.bName}: ${members(memOf(m.b))}` };
      }),
      // 212.142 (cold review): only where scores were chosen — when every score counts there is nothing to credit (and
      // everyone would share the ★); a member who played no complete hole (a no-show) is left out
      credits: r.cards.filter((c) => c.thru > 0).flatMap((c) => {
        const cr = lowdownCredits(c, game.holes_meta ?? []).filter((x) => x.played > 0);
        if (!cr.length || cr.every((x) => x.counted === x.played)) return [];
        const allStar = cr.every((x) => x.star);
        return [{
          team: c.matchName && r.cup ? `${c.name} · ${c.matchName}` : c.name, toPar: c.thru ? c.toPar : null,
          teamShort: c.matchName && r.cup ? `${c.short} · ${c.matchName}` : c.members.length >= 3 ? c.short : c.name,
          members: cr.map((x) => ({ name: nameOfP(x.key), line: lowdownCreditLine(x, nh, r.rotation), share: x.played ? x.counted / x.played : 0, star: x.star && !allStar })),
          holes: (game.holes_meta ?? []).map((h, i) => {
            const hole = c.holes[i];
            return { n: h.n, par: h.par, toPar: hole?.complete && hole.net != null ? hole.net - hole.par : null,
              cells: cr.map((x) => x.key).map((k) => ({ net: hole?.nets[k] ?? null, counted: !!hole?.complete && hole.counted.includes(k), out: !!hole?.sitting.includes(k) })) };
          }),
        }];
      }),
    };
    out.sub = `${r.cards.length} teams · ${best} · ${r.mode === "stroke" ? "net, one leaderboard" : "team v team"}${r.rotation ? " · sit-outs rotated" : ""}`;
  }
  // ---- Colosseum (212.136): the table, and the biggest win among the decided matches ----
  if (game.game_type === "colosseum") {
    const st = colosseumStandings(game, players);
    const tiedAt = (r: { rank: number }) => st.rows.filter((x) => x.rank === r.rank).length > 1;
    out.colosseum = { rows: st.rows.map((r) => ({ pos: `${tiedAt(r) ? "T" : ""}${r.rank}`, name: r.name, won: r.won, lost: r.lost, halved: r.halved, points: r.points, holes: r.holes })), matches: st.matchCount };
    const decided = st.matches.filter((m) => m.status.decided && m.status.lead !== 0);
    const nameOf = (k: string) => st.rows.find((r) => r.key === k)?.name || "?";
    const rows: MatchRow[] = decided.map((m) => toRow([nameOf(m.a)], [nameOf(m.b)], null, m.status.lead, m.status.thru, m.status.result));
    const big = orderByMargin(rows)[0];
    if (big) { const ties = rows.filter((r) => Math.abs(r.lead) === Math.abs(big.lead) && r.thru === big.thru); tiles.push({ label: ties.length > 1 ? "Biggest wins" : "Biggest win", who: ties.map((r) => r.winners.join(" & ")).join(" · "), what: big.result + (ties.length > 1 ? " each" : "") }); }
    const unbeaten = st.rows.filter((r) => r.played > 0 && r.lost === 0 && r.played === st.rows.length - 1);
    if (unbeaten.length) tiles.push({ label: unbeaten.length > 1 ? "Unbeaten" : "Unbeaten", who: unbeaten.map((r) => r.name).join(" · "), what: unbeaten.map((r) => `${r.won}-0-${r.halved}`).join(" · ") });
    const dec = st.matches.filter((m) => m.status.decided).length;
    out.sub = `${st.rows.length} players · ${dec} of ${st.matchCount} matches decided`;
  }
  // ---- Four-ball / alternate shot (with or without teams) ----
  if (game.game_type === "fourball" || game.game_type === "alt_shot") {
    const isAlt = game.game_type === "alt_shot";
    const rows: MatchRow[] = [];
    const pairScores: { names: string[]; gross: number; net: number }[] = [];
    (game.foursomes || []).forEach((f: any) => {
      if (!f.a?.length || !f.b?.length) return;
      const teamA = shape.usesTeams ? playerOf(f.a[0])?.team ?? null : null;
      const aN = f.a.map(nm), bN = f.b.map(nm);
      if (isAlt) {
        const alt = altShotInputsFor(game, players, altShotScores, f); if (!alt) return;
        const st = altShotStatus(resultHoles(game, [...f.a, ...f.b].map(playerOf)), alt.a as never, alt.b as never);
        if (!st.thru) return;
        const res = st.result;
        rows.push(toRow(aN, bN, teamA, st.lead, st.thru, res));
        const g = (x: (number | null)[]) => isFullCard(x, x.length) ? (x as number[]).reduce((s, v) => s + v, 0) : null;
        // 212.223 (owner): one match reads as its card does — the strokes given in the match. Several matches are ranked against each
        // other, where each pair's match strokes come off a different opponent: there the pair's full handicap is the fair basis, and it's labelled.
        const sd = altShotSides(game as never, players as never, f), one = (game.foursomes || []).length === 1;
        const netOff = (s: "a" | "b") => one ? (sd.receiving === s ? sd.strokes : 0) : Math.round(alt[s].chs[0] as number);
        const ag = g(alt.a.gross as never), bg = g(alt.b.gross as never);
        if (ag != null) pairScores.push({ names: aN, gross: ag, net: ag - netOff("a") });
        if (bg != null) pairScores.push({ names: bN, gross: bg, net: bg - netOff("b") });
      } else {
        const mode = game.team_score_mode === "aggregate" ? "aggregate" : "best_ball";
        const rh = resultHoles(game, [...f.a, ...f.b].map(playerOf)), rk = rankOf(rh);   // 212.149
        const st = fourballStatus(rh, membersOf(game, players, f), f.a, f.b, game.allowance_pct ?? 100, mode);
        if (!st.decided) return;
        const res = st.lead === 0 ? "AS" : st.result;   // 212.198: "2 UP" when the game ended after 14, never "2 & 4"
        rows.push(toRow(aN, bN, teamA, st.lead, st.thru, res));
        consider(comeback(game, (k) => fourballStatus(rh, membersOf(game, truncate(players, k, rk), f), f.a, f.b, game.allowance_pct ?? 100, mode).lead, st.lead, aN, bN));
      }
    });
    const label = isAlt ? "alternate-shot" : "four-ball";
    out.matches = { title: shape.usesTeams ? "THE MATCHES" : "THE RESULTS", rows: shape.usesTeams ? orderTeamRows(rows, dayWinner) : orderByMargin(rows) };
    const to18 = rows.filter((r) => r.thru === holes).length;
    if (shape.usesTeams && teamResult?.winner) { const w = rows.filter((r) => r.team === teamResult.winner).length; out.sub = w === rows.length ? rows.length === 1 ? `${teamName(teamResult.winner)} won the ${label} match` : `${teamName(teamResult.winner)} swept all ${rows.length} ${label} matches` : `${teamName(teamResult.winner)} won ${w} of the ${rows.length} ${label} matches`; }
    else if (shape.usesTeams) { const a = rows.filter((r) => r.team === "A").length, b = rows.filter((r) => r.team === "B").length, hv = rows.filter((r) => r.halved).length;
      out.sub = `${teamName("A")} won ${a}, ${teamName("B")} won ${b}${hv ? `, ${hv} halved` : ""} — the ${label} matches were shared`; }
    else out.sub = `Pair against pair · ${to18 === 0 ? "none" : to18 === 1 ? "one" : to18} went to the ${holes}th`;
    const big = orderByMargin(rows)[0]; if (big && !big.halved) tiles.push({ label: "Biggest win", who: big.winners.join(" & "), what: big.result });
    const dist = rows.filter((r) => r.thru === holes && !r.halved); if (dist.length === 1) tiles.push({ label: "Went the distance", who: dist[0].winners.join(" & "), what: `${dist[0].result} on ${holes}` });
    if (isAlt) {
      out.individualStats = false;
      const gross = [...pairScores].sort((a, b) => a.gross - b.gross), net = [...pairScores].sort((a, b) => a.net - b.net);
      out.pairs = { full: (game.foursomes || []).length > 1, gross: rankTies(gross.map((p) => ({ names: p.names, score: p.gross })), (x) => x.score, 3), net: rankTies(net.map((p) => ({ names: p.names, score: p.net })), (x) => x.score, 3) };
    }
  }
  // ---- Trifecta (team): the singles count; tiles from the singles ----
  if (game.game_type === "trifecta") {
    let singles = 0, to18 = 0;
    const rows: MatchRow[] = [];   // 212.71 (owner): the trifecta had no results table — each foursome's two singles and its four-ball
    (game.foursomes || []).forEach((f: any) => {
      if (!f.a?.length || !f.b?.length) return;
      const mode = game.team_score_mode === "aggregate" ? "aggregate" : "best_ball";
      const teamA = playerOf(f.a[0])?.team ?? null;
      const rh = resultHoles(game, [...f.a, ...f.b].map(playerOf)), rk = rankOf(rh);   // 212.149
      const r = computeTrifecta(rh, membersOf(game, players, f), f.a, f.b, game.allowance_pct ?? 100, mode, !!f.swap);
      (r.contests as any[]).forEach((c, ci) => {
        if (!c.settled) return;
        const aN = c.aIds.map(nm), bN = c.bIds.map(nm);
        rows.push(toRow(aN, bN, teamA, c.lead, c.thru, c.result || (c.lead === 0 ? "AS" : `${Math.abs(c.lead)} UP`)));
        if (c.kind !== "single") return;
        singles++; if (c.thru === holes) to18++;
        consider(comeback(game, (k) => (computeTrifecta(rh, membersOf(game, truncate(players, k, rk), f), f.a, f.b, game.allowance_pct ?? 100, mode, !!f.swap).contests as any[])[ci].lead, c.lead, aN, bN));
      });
    });
    if (rows.length) out.matches = { title: "THE MATCHES · 2 SINGLES + A FOUR-BALL PER FOURSOME", rows: orderTeamRows(rows, dayWinner) };
    out.sub = toLast(to18, singles, "singles", holes); out.sub = out.sub.charAt(0).toUpperCase() + out.sub.slice(1);
  }
  // ---- Skins ----
  if (game.game_type === "skins") {
    const sp = (k: string): SkinPlayer | null => { const p = playerOf(k); return p ? { id: k, name: p.display_name, gross: p.scores || [], ch: ch(p), noShow: !!p.no_show || !!p.plays_along } : null; };
    if (shape.skinsStyle === "team_2v2" || (shape.skinsStyle === "team_11" && (game.pairings || []).length)) {
      const rows: SkinMatchRow[] = [];
      if (shape.skinsStyle === "team_2v2") (game.foursomes || []).forEach((f: any) => {
        if (!f.a?.length || !f.b?.length) return;
        const r = computeTeamBestBallSkins(resultHoles(game, [...f.a, ...f.b].map(playerOf)), membersOf(game, players, f), f.a, f.b, game.allowance_pct ?? 100, game.team_score_mode === "aggregate" ? "aggregate" : "best_ball", skinsTieOf(game));
        const ta = playerOf(f.a[0])?.team ?? "A"; const a = r.skinsBySide.a || 0, b = r.skinsBySide.b || 0;
        rows.push({ a: f.a.map(nm), b: f.b.map(nm), aSkins: a, bSkins: b, winnerTeam: a === b ? null : a > b ? ta : other(ta) });
      });
      else (game.pairings || []).forEach((pr) => {
        const pa = sp(pr.a), pb = sp(pr.b); if (!pa || !pb) return;
        const r = computeHeadToHeadSkins(resultHoles(game, [playerOf(pr.a), playerOf(pr.b)]), pa, pb, game.allowance_pct ?? 100, skinsTieOf(game));
        const ta = playerOf(pr.a)?.team ?? "A"; const a = r.skinsBySide[pr.a] || 0, b = r.skinsBySide[pr.b] || 0;
        rows.push({ a: [pa.name], b: [pb.name], aSkins: a, bSkins: b, winnerTeam: a === b ? null : a > b ? ta : other(ta) });
      });
      const won = (t: string) => rows.filter((r) => r.winnerTeam === t).length, split = rows.filter((r) => !r.winnerTeam).length;
      const mg = (r: SkinMatchRow) => -Math.abs(r.aSkins - r.bSkins);
      const ord = [...rows.filter((r) => r.winnerTeam === dayWinner).sort((x, y) => mg(x) - mg(y)), ...rows.filter((r) => r.winnerTeam === other(dayWinner)).sort((x, y) => mg(x) - mg(y)), ...rows.filter((r) => !r.winnerTeam)];
      out.skinMatches = { title: shape.skinsStyle === "team_2v2" ? "THE GROUPS · SKINS" : "THE HEAD-TO-HEADS · SKINS", rows: ord };
      out.sub = shape.skinsStyle === "team_2v2" ? `Groups: ${teamName("A")} ${won("A")} · ${teamName("B")} ${won("B")}${split ? ` · ${split} split` : ""}`
        : `${teamName(dayWinner)} won ${won(dayWinner)} of ${rows.length} head-to-heads · ${teamName(other(dayWinner))} ${won(other(dayWinner))}${split ? ` · ${split} split` : ""}`;
      const top = ord[0]; if (top && top.winnerTeam) { const w = top.aSkins > top.bSkins; tiles.push({ label: shape.skinsStyle === "team_2v2" ? "Biggest group win" : "Most skins in a match", who: (w ? top.a : top.b).join(" & "), what: `${fmtSkins(Math.max(top.aSkins, top.bSkins))}–${fmtSkins(Math.min(top.aSkins, top.bSkins))}` }); }
    } else {
      const field = inTheGame(players), sh = skinHoles(game, field, players);   // 212.149: the field's shared start hole, if any
      const r = computeSkins(sh, field.map((p) => ({ id: pkey(p), name: p.display_name, gross: p.scores || [], ch: ch(p), noShow: !!p.no_show })), game.allowance_pct ?? 100, game.skins_mode === "split" ? "split" : "carryover");
      const byWinner = new Map<string, SkinRow>();
      // 212.37: with ties halved a tied hole has no single winner — it is SHARED (splitIds), each taking an equal part.
      // Only outright winners were credited, so the body said "Raj 1 skin" under a headline of "Raj won 6⅔ skins".
      const credit = (id: string, n: number, value: number) => { const row = byWinner.get(id) || { name: nm(id), holes: [], skins: 0 }; row.holes.push({ n, value }); row.skins += value; byWinner.set(id, row); };
      (r.holes as any[]).forEach((hh) => {
        if (hh.winnerId) credit(hh.winnerId, hh.hole, hh.value);
        else if (Array.isArray(hh.splitIds) && hh.splitIds.length) hh.splitIds.forEach((id: string) => credit(id, hh.hole, hh.value / hh.splitIds.length));
      });
      out.skins = Array.from(byWinner.values()).sort((a, b) => b.skins - a.skins || a.name.localeCompare(b.name));
      const pot = (r.holes as any[]).filter((x) => x.winnerId).sort((a, b) => b.value - a.value)[0];
      // longest run of carried holes
      // (212.37: a shared hole is settled, not carried — and halved skins never carry)
      // 212.149: walked in play order; the run is named by its first and last hole (a run can wrap 17–2)
      let run = 0, bestRun = 0, endAt = 0, runFrom = 0, startAt = 0; playOrder(sh).map((i) => (r.holes as any[])[i]).forEach((x) => { if (game.skins_mode === "split" || !x.decided || x.winnerId || (x.splitIds && x.splitIds.length)) run = 0; else { if (run === 0) runFrom = x.hole; run += 1; } if (run > bestRun) { bestRun = run; endAt = x.hole; startAt = runFrom; } });
      if (pot && pot.value >= 3) out.sub = `A ${pot.value}-skin pot on ${pot.hole}${pot.carriedIn >= 2 ? ` after ${plural(pot.carriedIn, "straight hole")} carried` : ""}`;
      if (pot && pot.value >= 2) tiles.push({ label: "Biggest pot", who: nm(pot.winnerId), what: `${pot.value} skins on #${pot.hole}` });
      if (bestRun >= 3) tiles.push({ label: "Longest carry", who: `Holes ${startAt}–${endAt}`, what: `${bestRun} holes in a row` });
    }
  }
  // ---- Stroke play / Stableford: leaderboard by the game's own basis; flights ----
  if (game.game_type === "stroke" || game.game_type === "stableford") {
    const isStroke = game.game_type === "stroke";
    const basis: "net" | "gross" | "points" = isStroke ? (game.stroke_basis === "gross" ? "gross" : "net") : "points";
    const fin = players.filter((p) => !p.no_show && !p.plays_along && PS.playerThru(p) >= holes);
    const score = (p: Player) => (isStroke ? PS.strokeTotal(p, game) : PS.playerPoints(p, game));
    const gross = (p: Player): number => (p.scores || []).reduce<number>((s, x) => s + (Number(x) || 0), 0);
    const board = PS.sortLeaderboard(fin, game);
    out.leaderboard = { basis, rows: rankTies(board.map((p) => ({ name: p.display_name, score: score(p), gross: gross(p) })), (x) => x.score, 5) };
    const flightDefs: { key: string; name: string; hi: number | null }[] = Array.isArray((game as any).flights) ? (game as any).flights : [];
    if ((game as any).flight_mode === "oneoff" && flightDefs.length) {
      out.flights = flightDefs.map((b) => { const inF = board.filter((p) => (p as any).flight === b.key); return { name: b.name, players: inF.length, rows: rankTies(inF.map((p) => ({ name: p.display_name, score: score(p) })), (x) => x.score, 3) }; }).filter((f) => f.players > 0);
    }
    const lb = out.leaderboard!.rows;
    if (lb.length >= 2 && !out.flights) { const gap = Math.abs(lb[1].item.score - lb[0].item.score); out.sub = gap === 0 ? "Tied at the top" : isStroke ? `${gap === 1 ? "one shot" : `${gap} shots`} clear` : `${gap === 1 ? "one point" : `${gap} points`} clear`; }
    if (out.flights && lb[0]) out.sub = `${lb[0].item.name}'s ${lb[0].item.score} ${isStroke ? "" : "points "}was the best in the field`.replace("  ", " ");
    if (h.topGross[0] && basis !== "gross") tiles.push({ label: "Best gross", who: h.topGross.filter((r) => r.pos === h.topGross[0].pos).map((r) => r.item.name).join(" · "), what: String(h.topGross[0].item.score) });
  }
  if (best && (best as { down: number }).down >= 2) { const b = best as { who: string[]; down: number; vs: string[]; halved: boolean }; tiles.push({ label: "Comeback", who: b.who.join(" & "), what: b.halved ? `halved from ${b.down} down` : `won from ${b.down} down` }); }
  if (out.individualStats) common();
  if (h.bestGroup && tiles.length < 4) tiles.push({ label: "Best group", who: `Group ${h.bestGroup.group}`, what: `net ${h.bestGroup.avgNet.toFixed(1)} avg` });
  out.tiles = tiles.slice(0, 4);
  // ── 212.71 (owner, Oct 29): the pieces the recap was missing ──
  if (out.individualStats) {
    const names = (xs: string[]) => xs.join(" · ");
    const st = h.stats;
    if (st.fewestPutts) out.statTiles.push({ label: "Fewest putts", who: names(st.fewestPutts.names), what: `${st.fewestPutts.putts} putts`, notable: st.fewestPutts.notable });
    if (st.parStreak) out.statTiles.push({ label: "Longest par-or-better streak", who: names(st.parStreak.names), what: `${st.parStreak.holes} holes`, notable: st.parStreak.notable });
    if (st.mostFairways) out.statTiles.push({ label: "Most fairways", who: names(st.mostFairways.names), what: `${st.mostFairways.hit} of ${st.mostFairways.of}`, notable: st.mostFairways.notable });
    if (st.bounceBack) {
      const events = st.bounceBack.events;
      out.statTiles.push({ label: events?.some(e => e.currentVsPar !== -1) ? "Bounce-back" : "Bounce-back birdie", who: names(st.bounceBack.names),
        what: events?.length ? events.map(e => `${events.length > 1 ? `${e.name}: ` : ""}${scoreDescription(e.currentVsPar)} on ${e.hole} after ${scoreDescription(e.previousOverPar)} on ${e.hole - 1}`).join("; ") : `after double bogey or worse on ${st.bounceBack.hole - 1}`, notable: true });
    }
    // segments: Stableford and stroke play with a scheme (a money game is always three sixes — never money here, points only)
    if (game.game_type === "stableford" || game.game_type === "stroke") {
      const scheme = indivSegScheme(game, false);
      if (scheme !== "none") {
        const ranges = segRanges(scheme, holes);
        const live = players.filter((p) => !p.no_show && !p.plays_along && isFullCard(p.scores as never, holes));
        const leaders = segLeadersFor(live.map((p) => ({ p, seg: segValues(p, game, ranges) })), game, ranges);
        if (leaders.some((l) => l.complete && l.val != null)) out.segments = leaders.filter((l) => l.complete && l.val != null).map((l, i) => ({ label: l.label, short: ranges[i].short, who: l.who, val: l.val as number, unit: game.game_type === "stableford" ? "pts" : "net" }));
      }
    }
  }
  return out;
}
