// The completed-game recap (207.2): one headline per format, built ONLY on the shared result functions
// (lib/game-results, lib/player-scoring) — so the Results screen, the recap and the completion
// notification cannot disagree. Unfinished matches are never described as settled.
import { matchStatus, resultHoles } from "@/lib/golf";
import { fmtSkins, skinsWord } from "@/lib/skins-format";
import { pkey, chBasis, shapeOf } from "@/lib/game-shape";
import * as PS from "@/lib/player-scoring";
import { singlesTeamStandings, foursomeTeamStandings, trifectaResults, skinsTotals, playerLookup, fmtPoints } from "@/lib/game-results";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import type { Game, Player } from "@/lib/game-types";

import { buildHighlights, type Highlights } from "@/lib/game-highlights";
import { buildRecapSections, andList, type RecapSections } from "@/lib/game-recap-sections";
import { scrambleResults, scrambleScoreText } from "@/lib/scramble-game";
import { colosseumStandings, colosseumSidePoints, isCupColosseum } from "@/lib/colosseum";
import { lowdownResults, lowdownOutcome, lowdownSidePoints } from "@/lib/lowdown";
import { cupSideNames } from "@/lib/scramble-teams";
import { scoreCompetitionGame } from "@/lib/competition";
import { earlyEndMatches, earlyEndNotes, gameMatches } from "@/lib/game-matches";

export type Recap = {
  highlights: Highlights;         // the shared sections (top 3, net birdies, group, course)
  sections: RecapSections;        // the format's own section, sub-line and tiles
  headline: string;               // e.g. "Red beat Blue 3–1"
  endedEarly: boolean;            // matches or scorecards unfinished when the game ended
  notes: string[];                // e.g. "2 matches unfinished — not counted"
  personal: Record<string, string>; // per player key: their own line ("Your team won", "you won 3 & 2 vs Karan")
  signature: string;              // the OUTCOME, stable — a re-end announces only if this changes
};

const pts = fmtPoints;
const ordinal = (n: number) => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");

function teamLine(teams: { key: string; name: string }[], a: number, b: number) {
  const [ta, tb] = teams;
  if (a === b) return { headline: `${ta.name} and ${tb.name} tied ${pts(a)}–${pts(b)}`, winner: null as string | null };
  return a > b ? { headline: `${ta.name} beat ${tb.name} ${pts(a)}–${pts(b)}`, winner: ta.key } : { headline: `${tb.name} beat ${ta.name} ${pts(b)}–${pts(a)}`, winner: tb.key };
}

/** 212.76 audit 7: a Cup session's points per match — the Cup page and the email score with it; the recap must too. */
export type RecapOptions = { pointsPerMatch?: number };
function buildRecapCore(game: Game, players: Player[], altShotScores: AltShotScoreRow[], opts: RecapOptions = {}): ReturnType<typeof buildRecapFormat> {
  const core = buildRecapFormat(game, players, altShotScores, opts);
  // 212.198: which matches the end of the game cut short, and how they counted — the same list for every format
  const early = game.status === "ended" ? earlyEndMatches(game, players, altShotScores) : [];
  const lines = earlyEndNotes(early);
  const all = early.length ? gameMatches(game, players, altShotScores) : [];
  if (all.length && all.every((m) => m.status.noResult)) {   // nobody won and nobody tied: say so, never "tied 0–0"
    const played = all.some((m) => m.status.holesPlayed);
    return { ...core, headline: played ? "No result — the game ended before 9 holes" : "No matches were played", winner: null, endedEarly: true, notes: lines,
      personal: Object.fromEntries(Object.keys(core.personal).map((k) => [k, played ? "your match had no result" : "your match wasn't played"])) };
  }
  return lines.length ? { ...core, endedEarly: true, notes: [...core.notes, ...lines] } : core;
}
function buildRecapFormat(game: Game, players: Player[], altShotScores: AltShotScoreRow[], opts: RecapOptions = {}): Omit<Recap, "highlights" | "sections"> & { winner: string | null } {
  const shape = shapeOf(game);
  const teams = (Array.isArray(game.teams) && game.teams.length === 2 ? game.teams : null) as { key: string; name: string }[] | null;
  const holes = game.holes_meta?.length ?? 18;
  const live = players.filter((p) => !p.no_show && !p.plays_along);
  const personal: Record<string, string> = {};
  const notes: string[] = [];
  const teamPersonal = (winner: string | null) => live.forEach((p) => {
    if (!p.team) return;
    const name = teams?.find((t) => t.key === p.team)?.name ?? "Your team";
    personal[pkey(p)] = winner == null ? `${name} tied` : winner === p.team ? `${name} won` : `${name} lost`;
  });

  // SCRAMBLE (211.1): one score per team — the results are lib/scramble-game's, the same as the game screen.
  if (game.game_type === "scramble") {
    const r = scrambleResults(game, players, altShotScores);
    const sig = r.mode === "match" ? `scramble:match:${r.matches.map((m) => m.line).join("|")}` : `scramble:field:${r.board.map((b) => `${b.key}=${b.thru}/${b.gross}/${b.net}`).join("|")}`;
    const teamOf = (p: Player) => r.teams.find((t) => (game.foursomes || []).some((f) => f.id === t.groupId && (f[t.side] as string[]).includes(pkey(p))));
    if (r.mode === "match") {
      const done = r.matches.filter((m) => m.status.thru > 0);
      let headline = !done.length ? "Scramble — no scores yet" : r.matches.length === 1 ? r.matches[0].line : `${r.matches.length} matches: ${r.matches.map((m) => m.line).join(" · ")}`;
      // 212.20 (owner, #17): a RYDER CUP scramble's headline is the session score — the Cup standings' own scoring
      // (scoreCompetitionGame: DECIDED matches only), leader first, "Blues 1½ – ½ Reds"; an unfinished match is said.
      const cup = cupSideNames(game);
      if (cup && done.length) {
        const sc = scoreCompetitionGame(game, players, altShotScores, opts.pointsPerMatch ?? 1);   // 212.76: the session's points, as the Cup page scores it
        const a = { name: cup[0], pts: sc.decidedA }, b = { name: cup[1], pts: sc.decidedB };
        const [x, y] = b.pts > a.pts ? [b, a] : [a, b];
        const open = sc.matchCount - sc.decidedCount - (sc.voidCount ?? 0);
        headline = `${x.name} ${fmtPoints(x.pts)} – ${fmtPoints(y.pts)} ${y.name}`;
        // an unfinished match in a smaller line under the score (the recap's notes) — it scores once it's completed
        if (open > 0) notes.push(`${open} match${open === 1 ? "" : "es"} unfinished — not in the score until completed, as in the Cup standings.`);
      }
      live.forEach((p) => { const t = teamOf(p); const m = t && r.matches.find((x) => x.groupId === t.groupId); if (m) personal[pkey(p)] = `Your team (${t!.name}): ${m.line}`; });
      return { headline, endedEarly: false, notes, personal, signature: sig, winner: null };
    }
    const scored = r.board.filter((b) => b.thru > 0);
    const lead = scored.filter((b) => b.rank === 1);
    // 212.10: to par, with "thru N" for an unfinished round — the leaderboard's own basis (raw net totals can't be
    // compared between teams that played different numbers of holes)
    const nhAll = Array.isArray(game.holes_meta) ? game.holes_meta.length : 18;
    const scoreOf = (b: { grossToPar: number; netToPar: number; thru: number; net: number; gross: number }) => scrambleScoreText(r.gross ? b.grossToPar : b.netToPar, b.thru, nhAll, r.gross, { net: b.net, gross: b.gross });
    const headline = !scored.length ? "Scramble — no scores yet"
      : lead.length > 1 ? `${andList(lead.map((b) => b.name))} tie — ${scoreOf(lead[0])}`
      : `${lead[0].name} wins the scramble — ${scoreOf(lead[0])}`;
    const ord = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);
    live.forEach((p) => { const t = teamOf(p); const b = t && r.board.find((x) => x.key === t.key); if (b && b.thru > 0) personal[pkey(p)] = `Your team (${b.name}) finished ${b.pos.startsWith("T") ? "tied " : ""}${ord(b.rank)}, ${scoreOf(b)}`; });
    return { headline, endedEarly: false, notes, personal, signature: sig, winner: lead.length === 1 ? lead[0].name : null };
  }

  // Team formats: decided points only — an unfinished match is never counted as settled.
  if (teams && (game.game_type === "match" || game.game_type === "fourball" || game.game_type === "alt_shot") && shape.usesTeams) {
    const st = game.game_type === "match" ? singlesTeamStandings(game, players) : foursomeTeamStandings(game, players, altShotScores);
    // 212.76 audit 7: a Cup session scores each match at the SESSION's points (as the Cup page and email do); a club game at 1
    const ppm = opts.pointsPerMatch ?? 1;
    const a = (st.decidedPts[teams[0].key] ?? 0) * ppm, b = (st.decidedPts[teams[1].key] ?? 0) * ppm;
    const t = teamLine(teams, a, b);
    if (st.out > 0) notes.push(`${st.out} match${st.out === 1 ? "" : "es"} unfinished — not counted`);
    teamPersonal(t.winner);
    return { headline: t.headline, endedEarly: st.out > 0, notes, personal, signature: `team:${a}:${b}:${st.out}`, winner: t.winner };
  }
  if (teams && game.game_type === "trifecta") {
    const r = trifectaResults(game, players, [teams[0].key, teams[1].key]);
    const o = r.outlook;
    const ppm = opts.pointsPerMatch ?? 1;   // 212.76 audit 7
    const t = teamLine(teams, o.decidedA * ppm, o.decidedB * ppm);
    if (o.open > 0) notes.push(`${pts(o.open)} point${o.open === 1 ? "" : "s"} from unfinished contests — not counted`);
    teamPersonal(t.winner);
    return { headline: t.headline, endedEarly: o.open > 0, notes, personal, signature: `trifecta:${o.decidedA}:${o.decidedB}:${o.open}`, winner: t.winner };
  }
  // Individual singles: each player's own match; no invented overall winner.
  if (game.game_type === "match") {
    const playerOf = playerLookup(players);
    let unfinished = 0; const sig: string[] = [];
    (game.pairings || []).forEach((pr) => {
      const pa = playerOf(pr.a), pb = playerOf(pr.b); if (!pa || !pb) return;
      const s = matchStatus(resultHoles(game, [pa, pb], players), pa.scores || [], pb.scores || [], chBasis(pa, game.course_par, holes), chBasis(pb, game.course_par, holes), game.allowance_pct ?? 100);
      if (!s.decided) { if (!s.noResult) unfinished++; const w = s.noResult ? "had no result" : "was unfinished"; personal[pkey(pa)] = `your match with ${pb.display_name} ${w}`; personal[pkey(pb)] = `your match with ${pa.display_name} ${w}`; sig.push(`${pr.a}-${pr.b}:open`); return; }
      sig.push(`${pr.a}-${pr.b}:${s.lead}:${s.result}`);
      if (s.lead === 0) { personal[pkey(pa)] = `you halved with ${pb.display_name}`; personal[pkey(pb)] = `you halved with ${pa.display_name}`; return; }
      const [w, l] = s.lead > 0 ? [pa, pb] : [pb, pa];
      personal[pkey(w)] = `you beat ${l.display_name} ${s.result}`; personal[pkey(l)] = `${w.display_name} beat you ${s.result}`;
    });
    if (unfinished) notes.push(`${unfinished} match${unfinished === 1 ? "" : "es"} unfinished`);
    const n = (game.pairings || []).length;
    return { headline: `${n} singles match${n === 1 ? "" : "es"}`, endedEarly: unfinished > 0, notes, personal, signature: `singles:${sig.join(",")}`, winner: null };
  }
  // COLOSSEUM (212.136): the table decides — the same engine as the game screen. Headline is the winner (or the tie);
  // each player's line is their place and record. An unfinished match counts as it stands and is noted.
  if (game.game_type === "colosseum") {
    const st = colosseumStandings(game, players);
    // a Cup / team Colosseum: the sides' score is the headline (a Cup session scores exactly this, lib/competition)
    if (teams && isCupColosseum(game)) {
      const sp = colosseumSidePoints(st, (k) => st.rows.find((r) => r.key === k)?.team);
      const t = teamLine(teams, sp.A, sp.B);
      teamPersonal(t.winner);
      // 212.142 (owner: "Champion of the Colosseum"): the Cup keeps the sides' headline and names the top player
      const champ = colosseumChampionLine(st.rows);
      if (champ) notes.unshift(champ);
      if (sp.open) notes.push(`${sp.open} match${sp.open === 1 ? "" : "es"} unfinished — counted as they stood`);
      return { headline: t.headline, endedEarly: sp.open > 0, notes, personal, signature: `colosseum-sides:${sp.A}:${sp.B}:${sp.open}`, winner: t.winner };
    }
    const open = st.matches.filter((m) => m.status.thru > 0 && !m.status.decided).length;
    const never = st.matches.filter((m) => m.status.thru === 0 && !m.status.holesPlayed).length;
    st.rows.forEach((r) => {
      const tied = st.rows.some((x) => x !== r && x.rank === r.rank);
      personal[r.key] = `you finished ${tied ? "tied " : ""}${ordinal(r.rank)} of ${st.rows.length} — ${r.won} won, ${r.lost} lost, ${r.halved} halved (${pts(r.points)} pt${r.points === 1 ? "" : "s"})`;
    });
    if (open) notes.push(`${open} match${open === 1 ? "" : "es"} unfinished — counted as they stood`);
    if (never) notes.push(`${never} match${never === 1 ? "" : "es"} never started`);
    const top = st.rows[0];
    const leaders = top ? st.rows.filter((r) => r.rank === top.rank) : [];
    // 212.142 (owner: "XYZ won the Colosseum seems a bit odd … use Champion of the Colosseum instead")
    const headline = !top || !top.played ? "Colosseum — no matches played" : leaders.length > 1
      ? `${joinAnd(leaders.map((r) => r.name))} share the Colosseum crown on ${pts(top.points)} point${top.points === 1 ? "" : "s"}`
      : `${top.name} is Champion of the Colosseum — ${pts(top.points)} point${top.points === 1 ? "" : "s"} (${top.won}-${top.lost}-${top.halved})`;
    return { headline, endedEarly: open > 0, notes, personal, winner: null, signature: `colosseum:${st.rows.map((r) => `${r.key}=${r.points}/${r.holes}`).join(",")}:${open}` };
  }
  // LOWDOWN (212.141): the same engine as the game screen — the team leaderboard, the round robin, the one match, or a
  // Ryder Cup session's matches (the sides' score is the headline, as every Cup session). Each player's line is their
  // TEAM's place and score.
  if (game.game_type === "lowdown") {
    const r = lowdownResults(game as never, players as never);
    if (teams && r.cup) {
      lowdownMissingNotes(game, players, r, notes);   // 212.143 (cold review): the Cup session says so too
      const sp = lowdownSidePoints(r.matches, r.cards);
      const t = teamLine(teams, sp.A, sp.B);
      teamPersonal(t.winner);
      if (sp.open) notes.push(`${sp.open} match${sp.open === 1 ? "" : "es"} unfinished — counted as they stood`);
      return { headline: t.headline, endedEarly: sp.open > 0, notes, personal, signature: `lowdown-sides:${sp.A}:${sp.B}:${sp.open}`, winner: t.winner };
    }
    const o = lowdownOutcome(game as never, r);
    for (const [k, team] of Object.entries(o.teamOf)) {
      const line = o.teamLine[team];
      if (line) personal[k] = `your team — ${line}`;
    }
    if (o.open) notes.push(r.mode === "stroke" ? `${o.open} team${o.open === 1 ? "" : "s"} didn't complete every hole — ranked on the holes they did` : `${o.open} match${o.open === 1 ? "" : "es"} unfinished — counted as they stood`);
    lowdownMissingNotes(game, players, r, notes);
    return { headline: o.headline, endedEarly: o.open > 0, notes, personal, signature: o.signature, winner: null };
  }
  if ((game.game_type === "fourball" || game.game_type === "alt_shot") && !teams) {
    const n = (game.foursomes || []).filter((f: any) => f.a?.length && f.b?.length).length;
    return { headline: `${n} ${game.game_type === "alt_shot" ? "alternate-shot" : "four-ball"} match${n === 1 ? "" : "es"}`, endedEarly: false, notes, personal, signature: `pairs:${n}`, winner: null };
  }
  if (game.game_type === "skins") {
    const s = skinsTotals(game, players);
    if (s.byTeam && teams) {
      const t = teamLine(teams, s.byTeam[teams[0].key] ?? 0, s.byTeam[teams[1].key] ?? 0);
      teamPersonal(t.winner);
      const [ta, tb] = teams; const sa = s.byTeam[ta.key] ?? 0, sb = s.byTeam[tb.key] ?? 0;
      const A = fmtSkins(sa), B = fmtSkins(sb);   // 212.37: one printer for skins counts
      const head = sa === sb ? `${ta.name} and ${tb.name} split the skins ${A}–${B}` : sa > sb ? `${ta.name} won the skins ${A}–${B}` : `${tb.name} won the skins ${B}–${A}`;
      return { headline: head, endedEarly: false, notes, personal, signature: `skins-team:${s.byTeam.A}:${s.byTeam.B}`, winner: t.winner };
    }
    const ranked = live.map((p) => ({ p, n: s.byPlayer[pkey(p)] || 0 })).sort((x, y) => y.n - x.n);
    live.forEach((p) => { const n = s.byPlayer[pkey(p)] || 0; personal[pkey(p)] = `you won ${skinsWord(n)}`; });
    const top = ranked[0];
    const tied = ranked.filter((r) => r.n === top?.n);
    const headline = !top || top.n === 0 ? "No skins won" : tied.length > 1 ? `${tied.map((r) => r.p.display_name).join(" and ")} shared the lead with ${fmtSkins(top.n)} skins each` : `${top.p.display_name} won ${skinsWord(top.n)}`;
    if (s.carry > 0) notes.push(`${s.carry} skin${s.carry === 1 ? "" : "s"} carried with no winner`);
    return { headline, endedEarly: false, notes, personal, signature: `skins:${ranked.map((r) => `${pkey(r.p)}=${r.n}`).join(",")}`, winner: null };
  }
  // Stroke play / Stableford: the game's own ranking (lib/player-scoring), finishers only.
  const isStroke = game.game_type === "stroke";
  const finished = live.filter((p) => PS.playerThru(p) >= holes);
  const unfinished = live.filter((p) => PS.playerThru(p) > 0 && PS.playerThru(p) < holes);
  const board = PS.sortLeaderboard(finished, game);
  const score = (p: Player) => isStroke ? `${game.stroke_basis === "gross" ? "" : "net "}${PS.strokeTotal(p, game)}` : `${PS.playerPoints(p, game)} points`;
  board.forEach((p) => {
    const pos = PS.posWithin(p, board, game);
    personal[pkey(p)] = `you finished ${ordinal(pos)} of ${board.length} with ${score(p)}`;
  });
  unfinished.forEach((p) => { personal[pkey(p)] = `your card was unfinished (thru ${PS.playerThru(p)})`; });
  if (unfinished.length) notes.push(`${unfinished.length} card${unfinished.length === 1 ? "" : "s"} unfinished — not ranked`);
  const top = board[0];
  const leaders = top ? board.filter((p) => PS.rankVal(p, game) === PS.rankVal(top, game) && (isStroke || PS.playerPoints(p, game) === PS.playerPoints(top, game))) : [];
  const headline = !top ? "No completed scorecards" : leaders.length > 1 ? `${leaders.map((p) => p.display_name).join(" and ")} tied with ${score(top)}` : `${top.display_name} won with ${score(top)}`;
  return { headline, endedEarly: unfinished.length > 0, notes, personal, winner: null, signature: `${game.game_type}:${board.map((p) => `${pkey(p)}=${isStroke ? PS.strokeTotal(p, game) : PS.playerPoints(p, game)}`).join(",")}:${unfinished.length}` };
}

/** The recap: headline, personal lines and signature (core), plus the shared highlights and the format's
 *  own section. Flighted Stableford / stroke play name each flight's winner in the headline. */
const joinAnd = (xs: string[]) => xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
/** 212.142: a Ryder Cup Colosseum's individual line — "Champion of the Colosseum: Raj (4-0)" (a tie shares it). */
/** 212.143 (owner): a missing score is never silent — which hole, whose, and what the team counted instead. At most four
 *  lines, then a count (cold review: a long list buried the recap). */
function lowdownMissingNotes(game: Game, players: Player[], r: ReturnType<typeof lowdownResults>, notes: string[]) {
  const nameOfK = (k: string) => players.find((p) => pkey(p) === k)?.display_name ?? "?";
  const lines: string[] = [];
  for (const c of r.cards) c.holes.forEach((h, i) => {
    if (!h.missing.length) return;
    const n = (game.holes_meta ?? [])[i]?.n ?? i + 1;
    lines.push(`${c.name}, hole ${n}: no score for ${h.missing.map(nameOfK).join(" and ")} — ${h.complete ? `counted the best ${h.counted.length} of the rest` : "not counted (too few scores)"}`);
  });
  notes.push(...lines.slice(0, 4));
  if (lines.length > 4) notes.push(`…and ${lines.length - 4} more hole${lines.length - 4 === 1 ? "" : "s"} with a missing score`);
}

export function colosseumChampionLine(rows: { name: string; rank: number; played: number; won: number; lost: number; halved: number }[]): string | null {
  const top = rows[0];
  if (!top || !top.played) return null;
  const leaders = rows.filter((r) => r.rank === top.rank);
  const rec = (r: typeof top) => `${r.won}-${r.lost}${r.halved ? `-${r.halved}` : ""}`;
  return leaders.length > 1 ? `Champions of the Colosseum: ${joinAnd(leaders.map((r) => r.name))} (${rec(top)})` : `Champion of the Colosseum: ${top.name} (${rec(top)})`;
}

export function buildRecap(game: Game, players: Player[], altShotScores: AltShotScoreRow[] = [], opts: RecapOptions = {}): Recap {
  const core = buildRecapCore(game, players, altShotScores, opts);
  const highlights = buildHighlights(game, players);
  const sections = buildRecapSections(game, players, altShotScores, highlights, core.winner != null || Array.isArray(game.teams) ? { winner: core.winner } : null);
  let headline = core.headline;
  if (sections.flights?.length) {
    const winners = sections.flights.map((f) => `${andList(f.rows.filter((r) => r.pos === f.rows[0]?.pos).map((r) => r.item.name))} (${f.name.replace(/^Flight\s*/i, "")})`);
    headline = `Flight winners: ${winners.join(", ")}`;
  }
  const { winner: _w, ...rest } = core; void _w;
  return { ...rest, headline, highlights, sections };
}
