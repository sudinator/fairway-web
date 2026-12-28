/** 212.199 (owner, Dec 27: "so a Ryder Cup report" — "show captains who has already played whom" and "player records for the
 * Cup … Build it"). Every match of the Cup from the one list (lib/game-matches), as records: who won what for whom, the pairs,
 * and what the captains see while they choose. Points are the session's per match; partners are each credited with the match.
 * A match counts once it is decided; one with no result (under 9 holes) is listed and counts for nobody. Pure. */
import { gameMatches } from "@/lib/game-matches";
import { pkey } from "@/lib/game-shape";
import { scoreCompetitionGame, combineCompetitionScores, competitionSchedule, competitionOutcome, fmtCompetitionPoints, type Competition } from "@/lib/competition";
import type { CupSession } from "@/lib/cup-standing";
import { shortNamer } from "@/lib/short-names";

export type CupRosterPlayer = { user_id: string; display_name: string; team_key: "A" | "B"; avatar_url?: string | null };
export type CupMatch = { key: string; sessionId: string; session: string; order: number; format: string; gameId: string; kind: "singles" | "sides"; a: string[]; b: string[];
  /** "" while it is still being played or not started */ winner: "A" | "B" | "H" | "none" | ""; /** "3 & 2", "2 up", "Halved", "No result" */ result: string; points: number };
export type CupRecord = { won: number; lost: number; halved: number; points: number; played: number };
export type CupPlayerRow = CupRecord & { userId: string; name: string; team: "A" | "B" };
export type CupPairRow = CupRecord & { ids: [string, string]; name: string; team: "A" | "B" };

const tidy = (r: string) => r.replace(/\s*UP$/i, " up");
export function cupMatches(sessions: CupSession[]): CupMatch[] {
  const out: CupMatch[] = [];
  for (const s of [...sessions].sort((x, y) => x.session_order - y.session_order)) {
    if (!s.game) continue;
    const teamOf = new Map(s.players.map((p) => [pkey(p), p.team]));
    for (const m of gameMatches(s.game, s.players, s.altScores)) {
      const ta = teamOf.get(m.a[0]), tb = teamOf.get(m.b[0]);
      if ((ta !== "A" && ta !== "B") || (tb !== "A" && tb !== "B") || ta === tb) continue;   // a Cup match is between the sides
      const flip = ta === "B", lead = flip ? -m.status.lead : m.status.lead, st = m.status;
      out.push({ key: `${s.id}:${m.key}`, sessionId: s.id, session: s.name, order: s.session_order, format: s.game.game_type, gameId: s.game.id, kind: m.kind, a: flip ? m.b : m.a, b: flip ? m.a : m.b,
        winner: st.decided ? (lead > 0 ? "A" : lead < 0 ? "B" : "H") : st.noResult ? "none" : "", result: st.decided ? (lead === 0 ? "Halved" : tidy(st.result)) : st.noResult ? "No result" : "", points: Number(s.points_per_match || 1) });
    }
  }
  return out;
}
const blank = (): CupRecord => ({ won: 0, lost: 0, halved: 0, points: 0, played: 0 });
const credit = (r: CupRecord, m: CupMatch, side: "A" | "B") => { r.played++; if (m.winner === "H") { r.halved++; r.points += m.points / 2; } else if (m.winner === side) { r.won++; r.points += m.points; } else r.lost++; };
const better = (x: CupRecord & { name: string }, y: CupRecord & { name: string }) => y.points - x.points || x.lost - y.lost || y.won - x.won || x.name.localeCompare(y.name);

export function cupReport(sessions: CupSession[], roster: CupRosterPlayer[]): { matches: CupMatch[]; players: CupPlayerRow[]; pairs: CupPairRow[]; top: CupPlayerRow[]; decided: number } {
  const matches = cupMatches(sessions), short = shortNamer(roster), nameOf = (id: string) => short(roster.find((p) => p.user_id === id), "?");
  const players = new Map<string, CupPlayerRow>(roster.map((p) => [p.user_id, { ...blank(), userId: p.user_id, name: p.display_name, team: p.team_key }]));
  const pairs = new Map<string, CupPairRow>();
  const done = matches.filter((m) => m.winner === "A" || m.winner === "B" || m.winner === "H");
  for (const m of done) for (const side of ["A", "B"] as const) {
    const ids = side === "A" ? m.a : m.b;
    for (const id of ids) { const r = players.get(id); if (r) credit(r, m, side); }
    if (m.kind === "sides" && ids.length === 2) {
      const k = [...ids].sort(); const key = k.join("+");
      if (!pairs.has(key)) { const by = [...ids].sort((x, y) => nameOf(x).localeCompare(nameOf(y))) as [string, string]; pairs.set(key, { ...blank(), ids: by, name: by.map(nameOf).join(" and "), team: side }); }
      credit(pairs.get(key)!, m, side);
    }
  }
  const rows = [...players.values()].sort(better), best = Math.max(0, ...rows.map((r) => r.points));
  return { matches, players: rows, pairs: [...pairs.values()].sort(better), top: best > 0 ? rows.filter((r) => Math.abs(r.points - best) < 1e-9) : [], decided: done.length };
}
/** "3-1-1" won-lost-halved */
export const recordText = (r: CupRecord) => `${r.won}-${r.lost}-${r.halved}`;
/** "You won 3, lost 1 and halved 1." — or "" for someone who played no decided match */
export function yourRecord(r: CupRecord | undefined): string {
  if (!r?.played) return "";
  const bits = [r.won ? `won ${r.won}` : "", r.lost ? `lost ${r.lost}` : "", r.halved ? `halved ${r.halved}` : ""].filter(Boolean);
  return `You ${bits.length > 1 ? `${bits.slice(0, -1).join(", ")} and ${bits.at(-1)}` : bits[0]}.`;
}
/** One match from one player's side: "Won 3 & 2", "Lost 2 up", "Halved", "No result", "Not finished". */
export function resultFor(m: CupMatch, userId: string): string {
  if (m.winner === "H" || m.winner === "none") return m.result;
  if (!m.winner) return "Not finished";
  return `${(m.winner === "A" ? m.a : m.b).includes(userId) ? "Won" : "Lost"} ${m.result}`;
}

// ── what the captains see ──
/** Whether two players have been partners, or met, in an earlier match — the latest one. A Colosseum is left out of "met": there
 *  everyone plays everyone. A single is preferred to a pairs match of the same day (it is the closer meeting). */
export function pastPairing(matches: CupMatch[], x: string, y: string): { kind: "partners" | "met"; match: CupMatch } | null {
  const same = (m: CupMatch) => (m.a.includes(x) && m.a.includes(y)) || (m.b.includes(x) && m.b.includes(y));
  const across = (m: CupMatch) => (m.a.includes(x) && m.b.includes(y)) || (m.b.includes(x) && m.a.includes(y));
  const latest = (f: (m: CupMatch) => boolean) => matches.filter(f).sort((p, q) => q.order - p.order || (p.kind === "singles" ? -1 : 1) - (q.kind === "singles" ? -1 : 1))[0];
  const p = latest(same); if (p) return { kind: "partners", match: p };
  const m = latest((z) => z.format !== "colosseum" && across(z)); return m ? { kind: "met", match: m } : null;
}
/** The lines under a match being picked: "Amit and Raj: partners, Day 1 (won 3 & 2)", "Amit played Vikram, Day 2 (won 2 up)". */
export function pairingHints(matches: CupMatch[], a: string[], b: string[], name: (id: string) => string): string[] {
  const out: string[] = [], how = (m: CupMatch, id: string) => { const r = resultFor(m, id); return r === "Not finished" ? "" : ` (${r.charAt(0).toLowerCase()}${r.slice(1)})`; };
  for (const side of [a, b]) for (let i = 0; i < side.length; i++) for (let j = i + 1; j < side.length; j++) {
    const p = pastPairing(matches, side[i], side[j]); if (p?.kind === "partners") out.push(`${name(side[i])} and ${name(side[j])}: partners, ${p.match.session}${how(p.match, side[i])}`);
  }
  for (const x of a) for (const y of b) { const p = pastPairing(matches, x, y); if (p?.kind === "met") out.push(`${name(x)} played ${name(y)}, ${p.match.session}${how(p.match, x)}`); }
  return out;
}
/** The words after a name in the captain's list: partner of someone already in the side first, then who they'd meet again. */
export function pickHint(matches: CupMatch[], id: string, mates: string[], opponents: string[], name: (id: string) => string): string {
  for (const m of mates) if (m && m !== id) { const p = pastPairing(matches, id, m); if (p?.kind === "partners") return ` · partners, ${p.match.session}`; }
  for (const o of opponents) if (o) { const p = pastPairing(matches, id, o); if (p?.kind === "met") return ` · played ${name(o)}, ${p.match.session}`; }
  return "";
}

// ── how the Cup stands ──
export type CupState = { state: "not_started" | "in_progress" | "to_lock" | "final"; a: number; b: number; played: number; sessions: number; matches: number; winner: "A" | "B" | null; early: "A" | "B" | null; left: number; headline: string };
/** 212.199: final when the schedule is locked and every session's game has ended — the same rule the database keeps
 *  (0265 refresh_cup_status), worked out here so the page never waits for it. */
export function cupState(c: Pick<Competition, "name" | "team_a_name" | "team_b_name" | "tie_rule" | "schedule_status">, sessions: CupSession[]): CupState {
  const tie = c.tie_rule || "shared", scores = sessions.map((s) => (s.game ? scoreCompetitionGame(s.game, s.players, s.altScores, Number(s.points_per_match || 1)) : null));
  const total = combineCompetitionScores(scores.map((s) => s ?? { projectedA: 0, projectedB: 0, decidedA: 0, decidedB: 0, matchCount: 0, decidedCount: 0, matches: [] }));
  const a = total.decidedA, b = total.decidedB, played = sessions.filter((s) => s.game?.status === "ended").length, locked = c.schedule_status === "locked";
  const all = sessions.length > 0 && played === sessions.length, begun = scores.some((s) => s?.matches.some((m) => m.started)) || played > 0;
  const state = all ? (locked ? "final" : "to_lock") : begun ? "in_progress" : "not_started";
  const A = c.team_a_name, B = c.team_b_name, level = Math.abs(a - b) < 1e-9;
  const out = competitionOutcome(a, b, competitionSchedule(sessions.map((s, i) => ({ ...s, void_match_count: scores[i]?.voidCount ?? 0 })), tie), tie);
  const winner = level ? (tie === "team_a_retains" ? "A" : tie === "team_b_retains" ? "B" : null) : a > b ? "A" : "B";
  const early = locked && state !== "final" ? (out.teamA.clinched ? "A" : out.teamB.clinched ? "B" : null) : null;
  const said = level && tie !== "shared" ? "retained" : "won";
  const headline = state !== "final" ? "" : winner ? `${winner === "A" ? A : B} ${said} the ${c.name.replace(/^the\s+/i, "")}` : `The ${c.name.replace(/^the\s+/i, "")} is shared`;
  return { state, a, b, played, sessions: sessions.length, matches: total.decidedCount, winner: state === "final" ? winner : null, early, left: out.remainingPoints, headline };
}
/** "Red won 14½ to 9½" / "Shared, 12 all" — for the list and the notice. */
export function cupScoreLine(c: Pick<Competition, "team_a_name" | "team_b_name">, s: CupState): string {
  const f = fmtCompetitionPoints, hi = f(Math.max(s.a, s.b)), lo = f(Math.min(s.a, s.b));
  if (!s.winner) return `Shared, ${hi} all`;
  const name = s.winner === "A" ? c.team_a_name : c.team_b_name;
  return Math.abs(s.a - s.b) < 1e-9 ? `${name} retained it, ${hi} all` : `${name} won ${hi} to ${lo}`;
}
