/**
 * 212.148 (owner, Dec 12) — penalty stats from the card itself; replaces the 212.108 confirmation.
 *
 * A hole COUNTS for penalties when it has stats recorded (lib/golf holeStatsRecorded: putts, a fairway, a penalty or
 * a bunker) — an untouched penalty there is 0. Par-3 rule: a par 3 has no fairway, so a stat-less par 3 also counts
 * (as its recorded penalties, else 0) when every non-par-3 hole of the round has stats. Every other hole is unknown
 * and is left out — never scored as zero.
 *
 *   penaltyHoles(r)        the counted holes' penalties (final, not deleted rounds only)
 *   penaltyRate(rounds)    { pens, holes, per18 } — the Summary's "Penalties / round" is per18
 *   completePenaltyRound   every hole of a complete 9/18 card counts — what the penalty-free badge, the round email's
 *                          count, round detail and Season Wrapped's best-round comparison need
 */
import { played, roundHoleCount, holeStatsRecorded, pensOf, type Hole, type Round } from './golf';

const live = (r: Round) => (!r.status || r.status === 'final') && !(r as Round & { deleted_at?: string | null }).deleted_at;
const validPen = (h: Hole) => h.penalties == null || (Number.isInteger(h.penalties) && h.penalties >= 0);

export function penaltyHoles(r: Round): number[] {
  if (!live(r)) return [];
  const hs = played(r);
  const others = hs.filter(h => h.par !== 3);
  const par3Inferred = others.length > 0 && others.every(holeStatsRecorded);
  return hs.filter(h => validPen(h) && (holeStatsRecorded(h) || (h.par === 3 && par3Inferred))).map(h => h.penalties ?? 0);
}

export function penaltyRate(rounds: Round[]): { pens: number; holes: number; per18: number | null } {
  let pens = 0, holes = 0;
  for (const r of rounds) { const p = penaltyHoles(r); holes += p.length; pens += p.reduce((s, n) => s + n, 0); }
  return { pens, holes, per18: holes ? (pens / holes) * 18 : null };
}

export function completePenaltyRound(r: Round, holes: 9 | 18): boolean {
  const hs = played(r);
  return live(r) && roundHoleCount(r) === holes && r.holes.length === holes && hs.length === holes
    && hs.every(validPen) && penaltyHoles(r).length === holes;
}

/**
 * ONE wording for a single round's penalties (round detail, Rounds list, round email; rounds.csv uses the complete flag):
 * every hole counts → the count ("0 pen" only where showZero); some holes have stats and penalties > 0 → "N+ pen";
 * otherwise nothing (a partial zero is not evidence of a clean round).
 */
export function penaltyLabel(r: Round, showZero = true): string | null {
  const n = pensOf(r);
  if (completePenaltyRound(r, roundHoleCount(r) === 9 ? 9 : 18)) return n || showZero ? `${n} pen` : null;
  return n > 0 && penaltyHoles(r).length ? `${n}+ pen` : null;
}
