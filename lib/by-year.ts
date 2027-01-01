/** Lists that grow: newest first, under the year they were played (owner, Dec 30: "first by year and then by the most recent first"). */
export const LIST_PAGE = 20;
export const yearOf = (date: string | null | undefined): number => { const y = Number(String(date ?? "").slice(0, 4)); return y > 1900 ? y : 0; };
export function byYear<T>(items: T[], dateOf: (x: T) => string | null | undefined): { year: number; items: T[] }[] {
  const m = new Map<number, T[]>();
  for (const x of [...items].sort((a, b) => String(dateOf(b) ?? "").localeCompare(String(dateOf(a) ?? "")))) { const y = yearOf(dateOf(x)); m.set(y, [...(m.get(y) ?? []), x]); }
  return [...m].sort((a, b) => b[0] - a[0]).map(([year, list]) => ({ year, items: list }));
}
/** Which years start open: the newest that has anything in it (on Jan 2 that is still last year). */
export const openAtFirst = (years: { year: number }[]) => new Set(years.slice(0, 1).map((y) => y.year));
