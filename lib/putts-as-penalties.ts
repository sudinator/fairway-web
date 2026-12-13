/**
 * 212.150 (owner, Dec 13 — production game 155630: a marker keyed every putt count into the penalty box for a whole
 * group): a card that looks like putts keyed as penalties. Owner: "even 2 holes in a row is fine".
 *
 * Suspect hole: a penalty of 1–3 and no putts. The card is flagged once TWO consecutive holes are suspect (consecutive on
 * the card, wrapping 18 → 1 only for a group that started after hole 1). The answer lists the holes in such runs, so
 * "Move to putts" fixes them at once and never a lone real penalty. Null when the card doesn't look like it.
 */
export function puttsKeyedAsPenalties(putts: (number | null | undefined)[], penalties: (number | null | undefined)[], holes: number, wrap = false): number[] | null {
  // review (212.150): only holes in a RUN of 2+ are listed — a lone real penalty elsewhere is never moved; 18 → 1 counts
  // as consecutive only for a group that teed off after hole 1 (wrap)
  const sus = (i: number) => { const p = penalties[i]; return p != null && p >= 1 && p <= 3 && putts[i] == null; };
  const next = (i: number) => (i + 1 < holes ? i + 1 : wrap ? 0 : -1);
  const prev = (i: number) => (i > 0 ? i - 1 : wrap ? holes - 1 : -1);
  if (holes < 2) return null;
  const inRun = Array.from({ length: holes }, (_, i) => i).filter((i) => sus(i) && ((next(i) >= 0 && next(i) !== i && sus(next(i))) || (prev(i) >= 0 && prev(i) !== i && sus(prev(i)))));
  return inRun.length ? inRun : null;
}

/** The fix: the suspect holes' numbers become putts and their penalties none. Other holes are untouched. */
export function movePenaltiesToPutts(putts: (number | null)[], penalties: (number | null)[], idx: number[]): { putts: (number | null)[]; penalties: (number | null)[] } {
  const p = [...putts], q = [...penalties];
  for (const i of idx) { p[i] = q[i] ?? null; q[i] = null; }
  return { putts: p, penalties: q };
}
