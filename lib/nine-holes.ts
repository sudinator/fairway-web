// 212.213 (owner, Dec 30: "How does GHIN do it? shouldnt we do this the same way?"): nine-hole handicaps the official way (USGA Rule
// 6.1b), from the rating and slope of the nine being played. A tee without them, which is any course typed in from a scorecard, is
// ESTIMATED from its 18-hole numbers (lib/golf nineHandicapExact). The database keeps the same rule for saved rounds (0271).
import { halfIndex, nineHandicapExact, ratedForNine } from "./golf";
import { courseHandicapOf, hasCourseHandicap } from "./game-shape";

export type NineRating = { rating: number; slope: number };
export type TeeNines = { front?: NineRating | null; back?: NineRating | null };
export type GameNine = NineRating & { par: number };

const num = (v: unknown) => (v == null || v === "" ? NaN : Number(v));
/** A nine's rating and slope, or null when they can't be those of nine holes. */
export function nineRating(rating: unknown, slope: unknown): NineRating | null {
  const r = num(rating), s = num(slope);
  return r >= 20 && r <= 45 && s >= 55 && s <= 155 ? { rating: r, slope: s } : null;
}
/**
 * 212.213 (owner, Dec 30: "given we know 18, we should have some sort of error checking … no typo's or fat fingers"): the two nines' ratings add up to
 * the 18-hole rating and their slopes average its slope; a nine by itself has to be near half of one and near the other. What is wrong,
 * in words, or null. Nines that fail are never used (SQL twin: checked_nines, 0271).
 */
export function ninesProblem(nines: TeeNines | null | undefined, rating: number | null | undefined, slope: number | null | undefined): string | null {
  const f = nines?.front, b = nines?.back; if ((!f && !b) || !rating || !slope || ratedForNine(rating)) return null;
  const r1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
  for (const [name, x] of [["front", f], ["back", b]] as const) {
    if (x && Math.abs(x.rating - rating / 2) > 4.0001) return `A ${name} nine rating of ${r1(x.rating)} is too far from half of the 18-hole rating (${r1(rating / 2)}).`;
    if (x && Math.abs(x.slope - slope) > 20) return `A ${name} nine slope of ${x.slope} is too far from the 18-hole slope (${slope}).`;
  }
  if (f && b && Math.abs(f.rating + b.rating - rating) > 0.2001) return `The two ratings add up to ${r1(f.rating + b.rating)}, but the 18-hole rating is ${r1(rating)}.`;
  if (f && b && Math.abs((f.slope + b.slope) / 2 - slope) > 1.5) return `The two slopes average ${(f.slope + b.slope) / 2}, but the 18-hole slope is ${slope}.`;
  return null;
}
/** The provider's front and back ratings for a tee; undefined when it has neither. */
export function providerNines(t: { front_course_rating?: unknown; front_slope_rating?: unknown; back_course_rating?: unknown; back_slope_rating?: unknown }): TeeNines | undefined {
  const front = nineRating(t.front_course_rating, t.front_slope_rating), back = nineRating(t.back_course_rating, t.back_slope_rating);
  return front || back ? { ...(front ? { front } : {}), ...(back ? { back } : {}) } : undefined;
}
/** Which nine these holes are; null when they aren't one. */
export function whichNine(holes: readonly number[]): "front" | "back" | null {
  if (new Set(holes).size !== 9) return null;
  return holes.every((n) => n >= 1 && n <= 9) ? "front" : holes.every((n) => n >= 10 && n <= 18) ? "back" : null;
}
/** The rating, slope and par of the nine a game is played over, from its tee; null = estimate. */
export function nineFor(tee: { nines?: TeeNines | null; rating?: number | null; slope?: number | null } | null | undefined, holes: readonly { n: number; par: number }[] | null | undefined): GameNine | null {
  const w = holes && !ninesProblem(tee?.nines, tee?.rating, tee?.slope) ? whichNine(holes.map((h) => h.n)) : null, x = w ? tee?.nines?.[w] : null, ok = x ? nineRating(x.rating, x.slope) : null;
  return ok ? { ...ok, par: holes!.reduce((s, h) => s + (h.par || 0), 0) } : null;
}
/** A nine-hole handicap worked out from 18-hole numbers, to be marked as such. */
export const isEstimatedNine = (p: { handicap_index?: number | null; slope?: number | null; rating?: number | null; course_handicap_source?: string | null; nine?: unknown }, holes: number | null | undefined): boolean =>
  !!holes && holes <= 9 && p.course_handicap_source !== "manual" && p.handicap_index != null && p.slope != null && p.rating != null && !p.nine && !ratedForNine(p.rating);

export type NineExplained = { method: "official" | "estimated" | "typed"; label: string; why: string; steps: { what: string; value: string }[]; result: string; total: string };
const asRow = (p: object) => p as Parameters<typeof courseHandicapOf>[0];
const two = (x: number) => (Math.round(x * 100) / 100).toFixed(2), signed = (x: number) => (x < 0 ? `\u2212${two(-x)}` : `+${two(x)}`), n1 = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(Math.round(x * 100) / 100));
/**
 * 212.213 (owner, Dec 30: "explain which method was used and why … for transparency"; both sheets approved as mockups): how a nine-hole
 * handicap was worked out, in words and numbers. Null when it isn't one, or there is no handicap at all.
 */
export function explainNine(p: { handicap_index?: number | null; slope?: number | null; rating?: number | null; course_handicap?: number | null; course_handicap_source?: string | null; nine?: GameNine | null; tee_name?: string | null },
  coursePar: number | null | undefined, holes: readonly { n: number }[] | null | undefined): NineExplained | null {
  if (!holes || holes.length !== 9) return null;
  const w = whichNine(holes.map((h) => h.n)), nineName = w ? `${w} nine` : "nine holes", tee = p.tee_name ? `The ${p.tee_name} tees` : "This tee";
  if (p.course_handicap_source === "manual" && hasCourseHandicap(asRow(p), coursePar)) return { method: "typed", label: "Typed in", steps: [], result: String(courseHandicapOf(asRow(p), coursePar, 9)), total: "Used as typed",
    why: "The organizer typed this nine-hole course handicap, so it is used as it is and nothing is worked out." };
  if (p.handicap_index == null || p.slope == null || p.rating == null || coursePar == null) return null;
  const idx = Number(p.handicap_index), half = halfIndex(idx), exact = nineHandicapExact(idx, Number(p.slope), Number(p.rating), coursePar, p.nine), official = !!p.nine || ratedForNine(Number(p.rating));
  const slope = p.nine ? p.nine.slope : Number(p.slope), rating = p.nine ? p.nine.rating : Number(p.rating), par = p.nine ? p.nine.par : coursePar;
  const steps = [{ what: `Half the index (${n1(idx)})`, value: n1(half) }, { what: `\u00d7 ${official ? `${nineName} slope` : "18-hole slope"} ${slope} \u00f7 113`, value: two(half * slope / 113) },
    { what: official ? `+ rating ${n1(rating)} \u2212 par ${par}` : `+ half of (${n1(rating)} \u2212 ${par})`, value: signed(official ? rating - par : (rating - par) / 2) }];
  return { method: official ? "official" : "estimated", label: official ? "Official method" : "Estimated", steps, result: String(Math.round(exact) || 0), total: `${two(exact).replace("-", "\u2212")}, rounded once`,
    why: official ? `The USGA rule that GHIN uses. ${tee} ${p.tee_name ? "have their" : "has its"} own rating and slope for the ${nineName}.`
      : `${tee} ${p.tee_name ? "have" : "has"} no nine-hole rating or slope, so BNN uses the same rule with ${p.tee_name ? "their" : "its"} 18-hole slope and half of ${p.tee_name ? "their" : "its"} 18-hole rating and par.` };
}
