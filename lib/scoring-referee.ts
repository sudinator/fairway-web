/**
 * THE REFEREE (owner, Dec 30: "the scoring engine is obviously the most important and cannot fail"). A second scorekeeper, written from the
 * rules as agreed (USGA Rules of Handicapping, APP_RULES, DISPLAY notes) and NOT from the app's calculations. It imports nothing from
 * the app, on purpose: never "simplify" it by calling lib/golf. Handicaps are worked in whole-number fractions, so a half is exactly a half.
 */
export type H = { n: number; par: number; si: number };
export type RP = { key: string; name: string; idx10: number; slope: number; rating10: number; manual: number | null; out: boolean; scores: (number | null)[]; start: number | null; group: number; team: "A" | "B" | null; nine?: { rating10: number; slope: number; par: number } | null };
export type Outcome = { thru: number; lead: number; text: string; decided: boolean; none: boolean };
type Frac = { n: bigint; d: bigint };                                   // d > 0; whole numbers of any size, so nothing is ever approximate

const ZERO = BigInt(0), ONE = BigInt(1), TWO = BigInt(2);
const fr = (n: number, d = 1): Frac => ({ n: BigInt(n), d: BigInt(d) });
const plus = (x: Frac, y: Frac): Frac => ({ n: x.n * y.d + y.n * x.d, d: x.d * y.d });
const times = (x: Frac, n: number, d: number): Frac => ({ n: x.n * BigInt(n), d: x.d * BigInt(d) });
const lower = (x: Frac, y: Frac) => { const z = x.n * y.d - y.n * x.d; return z < ZERO ? -1 : z > ZERO ? 1 : 0; };
/** nearest whole number, a half going up (Rules of Handicapping: .5 rounds upwards; -2.5 is -2) */
export const nearest = (x: Frac): number => { const n = TWO * x.n + x.d, d = TWO * x.d, q = n / d; return Number(n % d < ZERO ? q - ONE : q); };
/** a half going away from zero (the scramble team total) */
const nearestAway = (x: Frac): number => (x.n < ZERO ? -nearest({ n: -x.n, d: x.d }) : nearest(x)) || 0;

/** Course handicap, unrounded: the index times slope over 113, plus rating less par. A number typed by the organizer is used as it is. */
export function courseHcp(p: RP, coursePar: number, holes: number): Frac {
  if (p.manual != null) return fr(p.manual);
  if (holes === 9) {   // Rule 6.1b: half the index to a tenth, then the nine's own slope, rating and par; without them, the 18-hole slope and half the rest
    const half = nearest(fr(p.idx10, 2));
    return p.nine ? plus(fr(half * p.nine.slope, 1130), fr(p.nine.rating10 - p.nine.par * 10, 10)) : plus(fr(half * p.slope, 1130), fr(p.rating10 - coursePar * 10, 20));
  }
  return plus(fr(p.idx10 * p.slope, 1130), fr(p.rating10 - coursePar * 10, 10));
}
export const playing = (p: RP, par: number, holes: number, pct: number) => nearest(times(courseHcp(p, par, holes), pct, 100));

/** Shots on each hole. Given one at a time to the hardest hole first, round and round; a plus player gives them back from the easiest. */
export function shots(hs: H[], count: number): number[] {
  const hard = hs.map((_, i) => i).sort((x, y) => hs[x].si - hs[y].si), got = hs.map(() => 0);
  for (let left = Math.abs(count), at = 0; left > 0; left--, at = (at + 1) % hs.length) count > 0 ? got[hard[at]]++ : got[hard[hs.length - 1 - at]]--;
  return got;
}
const has = (x: number | null | undefined): x is number => x != null && x > 0;
export const nets = (p: Pick<RP, "scores">, got: number[]) => got.map((s, i) => (has(p.scores[i]) ? (p.scores[i] as number) - s : null));

/** the holes in the order played */
export const order = (hs: H[], start: number | null) => { const k = Math.max(0, hs.findIndex((h) => h.n === start)); return hs.map((_, i) => (i + k) % hs.length); };
/** which holes these people have got to: from their first to the furthest one with a score */
export function reached(rows: (number | null)[][], ord: number[]): boolean[] {
  let far = -1; ord.forEach((h, at) => { if (rows.some((r) => has(r[h]))) far = at; });
  const out = ord.map(() => false); ord.forEach((h, at) => { out[h] = at <= far; }); return out;
}

/**
 * A match. `va`/`vb`: each side's number on each hole, lower wins, null when it has none. While the game is on, a hole waits for both. When
 * the game has been ended, a side with no number on a hole the match had got to loses it (neither has one: halved). Over when the lead
 * is more than the holes left. Ended early: nine holes count as they stand, fewer are no result; a nine-hole match needs all nine.
 */
export function match(va: (number | null)[], vb: (number | null)[], ord: number[], ended: boolean, gotTo: boolean[], anyA: boolean, anyB: boolean): Outcome {
  const N = ord.length; let up = 0, thru = 0;
  for (const h of ord) {
    const x = va[h], y = vb[h];
    if (x == null || y == null) { if (!ended || !gotTo[h] || !anyA || !anyB) continue; if (x == null && y != null) up--; else if (y == null && x != null) up++; }
    else if (x < y) up++; else if (y < x) up--;
    thru++;
    const left = N - thru;
    if (left > 0 && Math.abs(up) > left) return { thru, lead: up, text: `${Math.abs(up)}&${left}`, decided: true, none: false };
  }
  const finished = thru === N, stands = ended && thru >= 9;
  if (ended && !finished && !stands) return { thru: 0, lead: 0, text: "", decided: false, none: true };
  if (finished || stands) return { thru, lead: up, text: up === 0 ? "halved" : `${Math.abs(up)}up`, decided: true, none: false };
  return { thru, lead: up, text: "", decided: false, none: false };
}

export type G = { holes: H[]; par: number; pct: number; ended: boolean; players: RP[] };
const lowest = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? Math.min(...v) : null; };
const total = (xs: (number | null)[]) => (xs.some((x) => x == null) ? null : (xs as number[]).reduce((s, x) => s + x, 0));
const sharedStart = (ps: RP[]) => (ps.length && ps.every((p) => p.start === ps[0].start) ? ps[0].start : null);
/** the holes a match had got to; between two tee groups, only those both groups had */
export function gotTo(g: G, inMatch: RP[], ord: number[]): boolean[] {
  const mine = reached(inMatch.map((p) => p.scores), ord), groups = [...new Set(inMatch.map((p) => p.group))];
  if (groups.length < 2) return mine;
  const each = groups.map((n) => { const ps = g.players.filter((p) => p.group === n); return reached(ps.map((p) => p.scores), order(g.holes, sharedStart(ps))); });
  return mine.map((m, i) => m && each.every((e) => e[i]));
}
const played = (ps: RP[]) => ps.some((p) => p.scores.some(has));
function run(g: G, a: RP[], b: RP[], va: (number | null)[], vb: (number | null)[]): Outcome {
  const ps = [...a, ...b], ord = order(g.holes, sharedStart(ps));
  return match(va, vb, ord, g.ended, gotTo(g, ps, ord), played(a), played(b));
}
/** Shots off the lowest playing handicap among `among`; someone who has dropped out isn't the one the others play off. A player who dropped out has net double bogey on holes not played. */
function offTheLow(g: G, among: RP[], p: RP): (number | null)[] {
  const hc = (q: RP) => playing(q, g.par, g.holes.length, g.pct), here = among.filter((q) => !q.out);
  const n = nets(p, shots(g.holes, Math.max(0, hc(p) - Math.min(...(here.length ? here : among).map(hc)))));
  return p.out ? n.map((x, i) => x ?? g.holes[i].par + 2) : n;
}
export const singles = (g: G, a: RP, b: RP): Outcome => { const hc = [a, b].map((p) => playing(p, g.par, g.holes.length, g.pct)), low = Math.min(...hc); return run(g, [a], [b], nets(a, shots(g.holes, hc[0] - low)), nets(b, shots(g.holes, hc[1] - low))); };
export function sideNumbers(g: G, a: RP[], b: RP[], both: boolean): [(number | null)[], (number | null)[]] {
  const all = [...a, ...b], of = (s: RP[]) => { const ns = s.map((p) => offTheLow(g, all, p)); return g.holes.map((_, i) => (both ? total : lowest)(ns.map((n) => n[i]))); };
  return [of(a), of(b)];
}
export const fourBall = (g: G, a: RP[], b: RP[], both: boolean): Outcome => { const [x, y] = sideNumbers(g, a, b, both && a.length > 1 && b.length > 1); return run(g, a, b, x, y); };
/** two singles, each off the other player, and the four-ball: a point each */
export function trifecta(g: G, a: RP[], b: RP[], both: boolean, cross: boolean): Outcome[] {
  const pairs: [RP, RP][] = a.length === 1 ? b.map((y) => [a[0], y]) : b.length === 1 ? a.map((x) => [x, b[0]]) : cross ? [[a[0], b[1]], [a[1], b[0]]] : [[a[0], b[0]], [a[1], b[1]]];
  return [...pairs.map(([x, y]) => run(g, [x], [y], offTheLow(g, [x, y], x), offTheLow(g, [x, y], y))), fourBall(g, a, b, both)];
}
/** one ball a side: the two course handicaps added, the allowance once, the difference rounded once */
export function alternateShot(g: G, a: RP[], b: RP[], ballA: (number | null)[], ballB: (number | null)[]): Outcome {
  const side = (s: RP[]) => times(s.map((p) => courseHcp(p, g.par, g.holes.length)).reduce(plus), g.pct, 100), x = side(a), y = side(b), d = plus(x, times(y, -1, 1));
  const gives = nearest({ n: d.n < ZERO ? -d.n : d.n, d: d.d }), sa = shots(g.holes, d.n > ZERO ? gives : 0), sb = shots(g.holes, d.n < ZERO ? gives : 0), ord = order(g.holes, sharedStart([...a, ...b]));
  return match(nets({ scores: ballA }, sa), nets({ scores: ballB }, sb), ord, g.ended, reached([ballA, ballB], ord), ballA.some(has), ballB.some(has));
}
/** USGA Appendix C, lowest course handicap first */
export const SCRAMBLE: Record<number, number[]> = { 2: [35, 15], 3: [30, 20, 10], 4: [25, 20, 15, 10] };
export function scrambleHcp(g: G, team: RP[], own?: number[] | null): number {
  const c = team.map((p) => courseHcp(p, g.par, g.holes.length)).sort(lower);
  return nearestAway(c.map((x, i) => times(x, (own ?? SCRAMBLE[team.length])[i], 100)).reduce(plus));
}
export function scrambleMatch(g: G, a: RP[], b: RP[], ballA: (number | null)[], ballB: (number | null)[], ha: number, hb: number): Outcome {
  // the weaker side is given the gap, the stronger nothing (USGA App. C, match play)
  const gap = ha - hb, va = nets({ scores: ballA }, shots(g.holes, gap > 0 ? gap : 0)), vb = nets({ scores: ballB }, shots(g.holes, gap < 0 ? -gap : 0)), sa = sharedStart(a), sb = sharedStart(b);
  if (a[0].group === b[0].group) { const ord = order(g.holes, sharedStart([...a, ...b])); return match(va, vb, ord, g.ended, reached([ballA, ballB], ord), ballA.some(has), ballB.some(has)); }
  // apart: only holes both have played, in the order the later of the two gets to them
  const oa = order(g.holes, sa), ob = order(g.holes, sb), at = g.holes.map((_, i) => Math.max(oa.indexOf(i), ob.indexOf(i)));
  const ord = g.holes.map((_, i) => i).sort((x, y) => at[x] - at[y] || x - y), ra = reached([ballA], oa), rb = reached([ballB], ob);
  return match(va, vb, ord, g.ended, ra.map((r, i) => r && rb[i]), ballA.some(has), ballB.some(has));
}
/** own shots, not the difference: the lower net wins the hole */
export const ownNets = (g: G, p: RP) => nets(p, shots(g.holes, playing(p, g.par, g.holes.length, g.pct)));
export const colosseumMatch = (g: G, a: RP, b: RP): Outcome => run(g, [a], [b], ownNets(g, a), ownNets(g, b));

/** Points table where everyone plays everyone: points, then points among those level, then holes up. Same on all three: same place. */
export function table(keys: string[], ms: { a: string; b: string; o: Outcome }[]): { key: string; pts: number; holes: number; place: number }[] {
  const pts = (k: string, only: (m: { a: string; b: string }) => boolean) => ms.filter((m) => m.o.thru > 0 && (m.a === k || m.b === k) && only(m)).reduce((s, m) => { const up = m.a === k ? m.o.lead : -m.o.lead; return s + (up > 0 ? 1 : up < 0 ? 0 : 0.5); }, 0);
  const rows = keys.map((k) => ({ key: k, pts: pts(k, () => true), holes: ms.reduce((s, m) => s + (m.a === k ? m.o.lead : m.b === k ? -m.o.lead : 0), 0), place: 0 }));
  const among = (r: { key: string; pts: number }) => { const level = new Set(rows.filter((x) => x.pts === r.pts).map((x) => x.key)); return pts(r.key, (m) => level.has(m.a) && level.has(m.b)); };
  const better = (x: (typeof rows)[number], y: (typeof rows)[number]) => x.pts !== y.pts ? x.pts > y.pts : among(x) !== among(y) ? among(x) > among(y) : x.holes > y.holes;
  rows.forEach((r) => { r.place = 1 + rows.filter((x) => better(x, r)).length; });
  return rows;
}

/** Lowdown: the best `count` nets of a team on each hole, against par for the scores that count */
export function lowdownTeam(g: G, members: RP[], count: number, pool: number, rotate: boolean): { value: (number | null)[]; toPar: number; thru: number } {
  const team = members.filter((p) => !p.out || p.scores.some(has)), ord = order(g.holes, sharedStart(team)), got = reached(team.map((p) => p.scores), ord), last = Math.max(-1, ...ord.map((h, at) => (got[h] ? at : -1)));
  const mine = new Map(team.map((p) => [p.key, ownNets(g, p)])), extra = rotate ? Math.max(0, team.length - pool) : 0;
  const value = g.holes.map((h, i) => {
    const sits = new Set(Array.from({ length: extra }, (_, j) => team[(i * extra + j) % team.length].key));
    const on = team.filter((p) => !sits.has(p.key) && (!p.out || has(p.scores[i]))), in_ = on.map((p) => mine.get(p.key)![i]).filter((x): x is number => x != null).sort((x, y) => x - y);
    const need = Math.min(count, on.length), past = got[i] && (g.ended || ord.indexOf(i) < last);
    if (!on.length || (in_.length < on.length && !(past && in_.length >= need))) return null;
    return in_.slice(0, need).reduce((s, x) => s + x, 0) - need * h.par;
  });
  const done = value.filter((x): x is number => x != null);
  return { value, toPar: done.reduce((s, x) => s + x, 0), thru: done.length };
}
export function lowdownMatch(g: G, a: RP[], b: RP[], va: (number | null)[], vb: (number | null)[]): Outcome {
  const live = (s: RP[]) => s.filter((p) => !p.out || p.scores.some(has)), A = live(a), B = live(b); return run(g, A, B, va, vb);
}

export const stableford = (g: G, p: RP) => ownNets(g, p).reduce<number>((s, n, i) => s + (n == null ? 0 : Math.max(0, g.holes[i].par + 2 - n)), 0);
/** Lowest net alone takes the hole; a tie carries it over, or (split) is shared. While the game is on a hole waits for everyone. Once it has been ended,
 *  a hole every group got to is played for by those who have a score (212.212, owner); nobody has one: it carries. */
export function fieldSkins(g: G, ps: RP[], split: boolean): { won: Map<string, number>; left: number } {
  const n = ps.map((p) => ownNets(g, p)), won = new Map(ps.map((p) => [p.key, 0])), came = ps.filter((p) => p.scores.some(has)); let pot = 1;
  const groups = [...new Set(came.map((p) => p.group))].map((k) => { const q = ps.filter((p) => p.group === k); return reached(q.map((p) => p.scores), order(g.holes, sharedStart(q))); });
  for (const h of order(g.holes, sharedStart(ps))) {
    const all = n.every((x, i) => x[h] != null || ps[i].out) && n.some((x) => x[h] != null) && ps.filter((p) => !p.out || p.scores.some(has)).length > 1; if (!all && !(g.ended && came.length > 1 && groups.every((r) => r[h]))) continue;
    const lo = lowest(n.map((x) => x[h])), who = ps.filter((_, i) => lo != null && n[i][h] === lo);
    if (split) who.forEach((p) => won.set(p.key, won.get(p.key)! + 1 / who.length)); else if (who.length === 1) { won.set(who[0].key, won.get(who[0].key)! + pot); pot = 1; } else pot++;
  }
  return { won, left: pot - 1 };
}
/** two sides: a skin a hole */
export function sideSkins(g: G, a: RP[], b: RP[], va: (number | null)[], vb: (number | null)[], share: boolean): [number, number, number] {
  const ps = [...a, ...b], ord = order(g.holes, sharedStart(ps)), got = gotTo(g, ps, ord), both = played(a) && played(b); let x = 0, y = 0, pot = 1;
  for (const h of ord) {
    let p = va[h], q = vb[h];
    if (p == null || q == null) { if (!g.ended || !got[h] || !both) continue; const none = p == null && q == null; if (none) p = q = 0; else if (p == null) p = 99; else q = 99; }
    if (p === q) { if (share) { x += 0.5; y += 0.5; } else pot++; } else { if (p < q!) x += pot; else y += pot; pot = 1; }
  }
  return [x, y, pot - 1];
}
/** Cup points for one session */
export function cupPoints(ms: { o: Outcome; aTeam: "A" | "B" }[], each: number): { A: number; B: number } {
  const out = { A: 0, B: 0 };
  for (const { o, aTeam } of ms) if (o.decided) { const other = aTeam === "A" ? "B" : "A"; if (o.lead === 0) { out.A += each / 2; out.B += each / 2; } else out[o.lead > 0 ? aTeam : other] += each; }
  return out;
}

// ---------------- 212.217 (owner, Dec 31: "what else could be out there that causes inconsistencies"): what is worked out AFTER the games ----------------
/** sixes or nines won: against the pace of the holes played (net par, or two points a hole); everybody level shares it. Won once all who play have finished it. */
export function stretches(g: G, ps: RP[], size: number, stroke: boolean): { won: string[]; done: boolean }[] {
  const on = ps.filter((p) => p.scores.some(has)), n = new Map(on.map((p) => [p.key, ownNets(g, p)]));
  return Array.from({ length: Math.ceil(g.holes.length / size) }, (_, k) => {
    const idx = g.holes.map((_, i) => i).filter((i) => Math.floor(i / size) === k), over = (p: RP) => { const v = idx.filter((i) => n.get(p.key)![i] != null); if (!v.length) return null;
      return v.reduce((s, i) => { const d = n.get(p.key)![i]! - g.holes[i].par; return s + (stroke ? d : Math.min(d, 2)); }, 0); };
    const all = on.map(over).filter((x): x is number => x != null), lo = all.length ? Math.min(...all) : null;
    return { won: lo == null ? [] : on.filter((p) => over(p) === lo).map((p) => p.key), done: on.length > 0 && on.every((p) => idx.every((i) => has(p.scores[i]))) };
  });
}
/** A score differential to a tenth, a half going up, so a minus one goes towards 0 (Rule 5.1a, 5.1c). Millionths in, tenths out. */
export const diff10 = (millionths: number): number => nearest(fr(millionths, 100000));
/** Handicap index from score differentials, newest first (Rule 5.2a): each to a tenth, the best of the last 20, by how many there are; a tenth, a half going up. Millionths in. */
export const BEST_OF: [number, number, number][] = [[3, 1, 20], [4, 1, 10], [5, 1, 0], [6, 2, 10], [8, 2, 0], [11, 3, 0], [14, 4, 0], [16, 5, 0], [18, 6, 0], [19, 7, 0], [20, 8, 0]];
export function indexFrom(millionths: number[]): { index10: number; best: number } | null {
  const last = millionths.slice(0, 20).map(diff10); if (last.length < 3) return null;
  const [, best, off] = BEST_OF.find(([upTo]) => last.length <= upTo)!, low = [...last].sort((x, y) => x - y).slice(0, best);
  return { index10: nearest(plus(fr(low.reduce((s, x) => s + x, 0), best), fr(-off))), best };
}
