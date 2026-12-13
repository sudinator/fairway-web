/**
 * 212.149 (owner, Dec 12 — production game 795575 teed off on 10): WHICH HOLE A GROUP STARTED ON, from when its holes
 * were scored. The owner: "I could mistakenly start scoring hole 10 first instead of hole 1 — you would recognize the
 * mistake if the next hole scored was 2, 3, 4 … be smart and recognize which 9 the group teed off on by looking at the
 * pattern of holes scored and the timestamps thereof."
 *
 * THE RULE (one definition — the server runs the same steps in SQL, public.compute_start_hole, migration 0247;
 * ci/test-start-hole-parity.cjs holds the two together):
 *   1. Each hole's time is the MIDDLE (lower median) of the times the group's players first scored it, so one player's
 *      stray entry doesn't move it.
 *   2. Try every scored hole as the start. Walking the holes in play order from that start (10, 11 … 18, 1 … 9):
 *        fit  = the longest run of holes whose times keep increasing (a stray, out-of-place hole just drops out)
 *        gaps = holes passed over without a score inside the span played so far (real play doesn't skip holes)
 *      score = fit − gaps.
 *   3. Highest score wins; a tie goes to the first hole of a nine (1 or 10 — the owner: "which 9 the group teed off on"),
 *      then to the start scored earliest, then to the earlier hole on the card.
 *   4. If the hole just before the winner has no score and a hole was scored before the winner, the start is that empty
 *      hole (its score was keyed onto the wrong hole: "10, then 2, 3, 4" started on 1; "1, then 11, 12, 13" on 10).
 * Nothing scored → null (the app keeps hole order).
 */
export function computeStartHole(holes: number[], times: (number | null | undefined)[]): number | null {
  const n = holes.length;
  const scored = holes.map((_, i) => i).filter((i) => times[i] != null);
  if (!scored.length) return null;
  let best: { idx: number; score: number; t: number } | null = null;
  for (const s of scored) {
    // scored holes in play order from s
    const seq = scored.map((i) => ({ pos: (i - s + n) % n, t: times[i] as number })).sort((a, b) => a.pos - b.pos);
    // longest strictly increasing run of times (O(k²), k ≤ 18)
    const lis = seq.map(() => 1);
    for (let j = 0; j < seq.length; j++) for (let k = 0; k < j; k++) if (seq[k].t < seq[j].t && lis[k] + 1 > lis[j]) lis[j] = lis[k] + 1;
    const fit = Math.max(...lis);
    const gaps = seq[seq.length - 1].pos + 1 - seq.length;
    const score = fit - gaps, t = times[s] as number;
    // a tie goes to the first hole of a nine (groups tee off on 1 or 10), then the start scored earliest; candidates run
    // in card order, so an exact tie keeps the earlier hole on the card
    const nine = (i: number) => i === 0 || (n === 18 && i === 9);
    if (!best || score > best.score || (score === best.score && (nine(s) && !nine(best.idx) || (nine(s) === nine(best.idx) && t < best.t)))) best = { idx: s, score, t };
  }
  // 4. A misplaced first entry: the hole just before the winner has no score yet AND something was scored before the
  //    winner — that early entry was the missed hole's score keyed onto another hole ("10, then 2, 3, 4" started on 1).
  const prev = (best!.idx - 1 + n) % n;
  if (times[prev] == null && scored.some((i) => i !== best!.idx && (times[i] as number) < best!.t)) return holes[prev];
  return holes[best!.idx];
}

/** Step 1: the lower median of a hole's first-entry times across the group's players. */
export function medianTime(ts: number[]): number | null {
  if (!ts.length) return null;
  const s = [...ts].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}
