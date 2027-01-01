// 212.222: the bet and split a game's winnings were posted at. Until now they lived only on the screen, so a game posted at $150 opened at $75, said the scores had
// changed and offered to halve everybody's winnings. They are kept with the posted expense (expenses.bet_terms, 0277).
import { DEFAULT_BET_SPLIT, type BetSplit } from "./golf";

export type BetTerms = { bet: number; split: BetSplit };
export type MemberNets = Record<string, number>;   // member → cents, + won

export const sameNets = (a: MemberNets, b: MemberNets): boolean => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));
export const sameTerms = (a: BetTerms, b: BetTerms): boolean => a.bet === b.bet && (["segPct", "secondPct", "firstPct"] as const).every((k) => Math.abs(a.split[k] - b.split[k]) < 1e-9);

/** What the database kept, or null (posted before 212.222, or not readable as a bet). */
export function readTerms(raw: unknown): BetTerms | null {
  const t = raw as { bet?: unknown; split?: Record<string, unknown> } | null, n = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0;
  return t && n(t.bet) && (t.bet as number) > 0 && t.split && n(t.split.segPct) && n(t.split.secondPct) && n(t.split.firstPct)
    ? { bet: t.bet as number, split: { segPct: t.split.segPct as number, secondPct: t.split.secondPct as number, firstPct: t.split.firstPct as number } } : null;
}

/** For a posting from before that: the amount at the usual split that gives exactly what was posted. Null when none does (a score, a bettor or the split has changed since).
 *  With only two members in it any amount fits some result, so $75 is the only one taken: saying "check the bet" is better than a wrong guess. */
export function inferTerms(posted: MemberNets, netsAt: (t: BetTerms) => MemberNets): BetTerms | null {
  const base = netsAt({ bet: 75, split: DEFAULT_BET_SPLIT }), k = Object.keys(base).sort((a, b) => Math.abs(base[b]) - Math.abs(base[a]))[0];
  if (!k || !base[k] || !posted[k]) return null;
  const usual = { bet: 75, split: DEFAULT_BET_SPLIT }; if (sameNets(posted, base)) return usual;
  if (Object.values(posted).filter(Boolean).length < 3) return null;
  const t = { bet: Math.round((75 * posted[k]) / base[k]), split: DEFAULT_BET_SPLIT }; return t.bet > 0 && sameNets(posted, netsAt(t)) ? t : null;
}
