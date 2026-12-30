/** 212.206 (owner, Dec 29): tees are listed in two groups, Men's and Women's, "ranked by difficulty and yardage": course rating
 * first, "then by slope, then yardage if either are missing".
 *
 * Every screen picks a tee by its POSITION in the course's list (games and rounds are made from it), so the saved list is
 * never reordered: each row here carries `i`, the position to pick, edit or delete. */
export type OrderableTee = { name: string; rating?: number | null; slope?: number | null; yardages?: (number | null)[] | null };
export type TeeRow<T> = { tee: T; i: number };
export type TeeGroup<T> = { key: "men" | "women"; label: string; rows: TeeRow<T>[] };

const W = / ?\(W\)\s*$/i;   // one space only: a space being typed before it is the name's own
/** The course directory (lib/course-normalize) and the scorecard scan mark a women's rating with "(W)" after the name. */
export const isWomensTee = (name: string | null | undefined): boolean => W.test(name || "");
/** The name under a MEN'S / WOMEN'S heading. Anywhere without the heading, show the full name. */
export const teeBaseName = (name: string | null | undefined): string => (name || "").replace(W, "");
/** `base` as typed (a trailing space survives while typing) */
export const teeNameFor = (base: string, womens: boolean): string => (womens ? `${base} (W)` : base);

const n = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };
export type TeeYards = { out: number; in: number; total: number; blanks: number };
export function teeYards(yardages: (number | null)[] | null | undefined, holes: number): TeeYards {
  const v = Array.from({ length: holes }, (_, i) => n(yardages?.[i])), sum = (a: number, b: number) => v.slice(a, b).reduce((s, x) => s + x, 0);
  return { out: sum(0, 9), in: sum(9, holes), total: sum(0, holes), blanks: v.filter((x) => !x).length };
}

/** Hardest first. One list never mixes measures: if a tee in the group has no rating the whole group goes by slope, if one has
 * no slope either, by yardage. A tie goes to the next measure, then to the saved order. */
export function teeGroups<T extends OrderableTee>(tees: T[] | null | undefined): TeeGroup<T>[] {
  const rows = (tees || []).map((tee, i) => ({ tee, i }));
  const by = [(t: T) => n(t.rating), (t: T) => n(t.slope), (t: T) => (t.yardages || []).reduce<number>((s, y) => s + n(y), 0)];
  const rank = (g: TeeRow<T>[]) => {
    const from = g.every((r) => by[0](r.tee)) ? 0 : g.every((r) => by[1](r.tee)) ? 1 : 2, use = by.slice(from);
    return [...g].sort((a, b) => { for (const f of use) { const d = f(b.tee) - f(a.tee); if (d) return d; } return a.i - b.i; });
  };
  return ([["men", "MEN\u2019S", false], ["women", "WOMEN\u2019S", true]] as const)
    .map(([key, label, w]) => ({ key, label, rows: rank(rows.filter((r) => isWomensTee(r.tee.name) === w)) })).filter((g) => g.rows.length);
}

/** Text kept beside each tee by position (the rating as typed), after the tee at `i` is deleted: without this the next tee showed
 * the deleted one's rating. */
export function dropPosition<V>(byPos: Record<number, V>, i: number): Record<number, V> {
  return Object.fromEntries(Object.entries(byPos).filter(([k]) => Number(k) !== i).map(([k, v]) => [Number(k) > i ? Number(k) - 1 : Number(k), v]));
}
