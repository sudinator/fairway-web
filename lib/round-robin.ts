/**
 * Round-robin ranking (212.141) — the ONE ordering rule for "everyone plays everyone" tables: the Colosseum (players)
 * and the Lowdown in match play with three or more teams. Points (1 a win, ½ a halve; a match in play counts as it
 * stands), then the points won in the matches BETWEEN the tied entries, then aggregate holes up, then name. Entries
 * equal on every criterion share the place ("T2"). Mutates and returns the rows in order, with rank and pos set.
 */
import type { MatchCloseoutStatus } from "./golf";

export type RoundRobinRow = { key: string; name: string; points: number; holes: number; rank: number; pos: string };
export function rankRoundRobin<R extends RoundRobinRow>(rows: R[], matches: { a: string; b: string; status: MatchCloseoutStatus }[]): R[] {
  const pointsBetween = (keys: Set<string>) => {
    const pts = new Map<string, number>(); keys.forEach((k) => pts.set(k, 0));
    for (const m of matches) {
      if (!keys.has(m.a) || !keys.has(m.b) || m.status.thru === 0) continue;
      if (m.status.lead > 0) pts.set(m.a, pts.get(m.a)! + 1);
      else if (m.status.lead < 0) pts.set(m.b, pts.get(m.b)! + 1);
      else { pts.set(m.a, pts.get(m.a)! + 0.5); pts.set(m.b, pts.get(m.b)! + 0.5); }
    }
    return pts;
  };
  const list = [...rows];
  const byPoints = new Map<number, string[]>();
  for (const r of list) byPoints.set(r.points, [...(byPoints.get(r.points) || []), r.key]);
  const h2h = new Map<string, number>();
  for (const keys of byPoints.values()) {
    if (keys.length < 2) { h2h.set(keys[0], 0); continue; }
    const pts = pointsBetween(new Set(keys));
    keys.forEach((k) => h2h.set(k, pts.get(k) || 0));
  }
  list.sort((x, y) => y.points - x.points || (h2h.get(y.key)! - h2h.get(x.key)!) || y.holes - x.holes || x.name.localeCompare(y.name));
  list.forEach((r, i) => {
    const prev = list[i - 1];
    r.rank = prev && prev.points === r.points && h2h.get(prev.key) === h2h.get(r.key) && prev.holes === r.holes ? prev.rank : i + 1;
  });
  list.forEach((r) => { r.pos = `${list.filter((x) => x.rank === r.rank).length > 1 ? "T" : ""}${r.rank}`; });
  return list;
}
