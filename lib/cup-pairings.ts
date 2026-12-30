// lib/cup-pairings.ts — 212.178 (owner, Dec 26, the January trip): the captains' pairings plan for a Cup session, before
// its game exists. One row per session (0259): matches [{n, a: [user ids], b: [user ids]}], play_along, and when each side
// confirmed. This file is the arithmetic: how many a side the format wants, what is still wrong with a plan, and how a
// finished plan becomes the game's line-up (tee groups, and singles pairings) for the Create Game flow.
import type { CompetitionPlayer, CompetitionSession } from "@/lib/competition";
import { waitingInMatches } from "@/lib/tee-field";
import { groupShapesOk, teamSizesFitGroups } from "@/lib/grouping";

export type PlanMatch = { n: number; a: string[]; b: string[] };
export type PairingsPlan = { matches: PlanMatch[]; play_along: string[]; /** 212.187: not playing this round (a session with no tee time) */ absent?: string[]; a_confirmed_at: string | null; b_confirmed_at: string | null;
  /** 212.200 (0266): how many matchups the captains keep; null = as many as the field makes */ row_count?: number | null };
export type SessionFormat = CompetitionSession["format"];

export const emptyPlan = (): PairingsPlan => ({ matches: [], play_along: [], absent: [], a_confirmed_at: null, b_confirmed_at: null });

/** How many a side one match of this format wants (scramble / Lowdown: the session's team size). */
export function sideSize(format: SessionFormat, teamSize?: number | null): number {
  switch (format) {
    case "match": return 1;
    case "scramble": case "lowdown": return Math.max(1, Math.min(4, Number(teamSize ?? 2)));
    case "colosseum": return 0;   // everyone plays everyone: no pairings to plan
    default: return 2;            // fourball, alt_shot, trifecta
  }
}

/** Owner's rules for sides that don't match: four-ball (and trifecta) take 2 v 1; alternate shot needs pairs, the extra
 *  player plays along unscored; singles need equal sides, the odd player sits out. */
export function unevenRule(format: SessionFormat): "one_v_two" | "play_along" | "sit_out" | "none" {
  if (format === "fourball" || format === "trifecta") return "one_v_two";
  if (format === "alt_shot") return "play_along";
  if (format === "match") return "sit_out";
  return "none";
}

/** The matches a side's field allows. Four-ball family: Create Game takes 2 v 2 groups with at most ONE 2 v 1
 *  (lib/grouping teamSizesFitGroups: 4 v 3, 6 v 5 …), so when the sides fit, ceil(bigger / 2); otherwise as many 2 v 2
 *  as the smaller side gives and someone sits out. Other formats: floor(smaller side / size). */
export function matchesFor(format: SessionFormat, inA: number, inB: number, teamSize?: number | null): number {
  const n = sideSize(format, teamSize);
  if (!n) return 0;
  if (!inA || !inB) return 0;
  if (unevenRule(format) === "one_v_two") return teamSizesFitGroups(format, inA, inB) ? Math.ceil(Math.max(inA, inB) / n) : Math.floor(Math.min(inA, inB) / n);
  return Math.floor(Math.min(inA, inB) / n);
}

/** 212.192: the rows the pairings panel shows — inA/inB are the players actually in matches (plays-along removed).
 *  Singles with uneven sides: one row per player on the bigger side (the smaller side's player doubles up). */
export function suggestedMatches(format: SessionFormat, inA: number, inB: number, teamSize?: number | null): number {
  if (format === "match" && inA && inB && inA !== inB) return Math.max(inA, inB);
  return matchesFor(format, inA, inB, teamSize);
}

/** 212.200: matches one matchup makes — a trifecta foursome is three. */
export const matchesEach = (format: SessionFormat): number => (format === "trifecta" ? 3 : 1);

/** 212.200 (owner, Dec 28): what a session is worth before anyone is paired — nobody types it. A Colosseum is A × B. */
export function fieldWorth(format: SessionFormat, inA: number, inB: number, teamSize?: number | null): { rows: number; matches: number } {
  if (format === "colosseum") return { rows: 0, matches: inA * inB };
  const rows = suggestedMatches(format, inA, inB, teamSize);
  return { rows, matches: rows * matchesEach(format) };
}

/** 212.200: the matchups a session shows: what the captains keep (after a Remove), else what the field makes; never fewer
 *  than are filled. The database keeps the session's count by the same rule (0266 session_matches_follow_pairings). */
export function planRows(plan: PairingsPlan | null | undefined, format: SessionFormat, inA: number, inB: number, teamSize?: number | null): number {
  const filled = Math.max(0, ...(plan?.matches ?? []).filter((m) => m.a.length || m.b.length).map((m) => m.n));
  return Math.max(filled, plan?.row_count ?? suggestedMatches(format, inA, inB, teamSize), 1);
}

/** 212.200: matchups with only one side in them — finished or removed before the game is made, never dropped by accident. */
export const halfFilled = (plan: PairingsPlan | null | undefined): number[] => (plan?.matches ?? []).filter((m) => !!m.a.length !== !!m.b.length).map((m) => m.n);

export type PlanCheck = {
  /** the plan is complete for both sides */
  ok: boolean;
  /** what is still wrong, in order */
  problems: string[];
  /** players in the field a side hasn't placed */
  unplacedA: string[]; unplacedB: string[];
  /** matches that will be seeded 1 v 2 (four-ball family) */
  oneVTwo: number[];
};

export function checkPlan(plan: PairingsPlan, format: SessionFormat, inA: string[], inB: string[], names: Record<string, string>, teamSize?: number | null, /** 212.206: signed up, but on the waitlist */ waiting: Iterable<string> = []): PlanCheck {
  const size = sideSize(format, teamSize);
  const rule = unevenRule(format);
  const nm = (id: string) => names[id] || "a player";
  const placedA = new Set(plan.matches.flatMap((m) => m.a)), placedB = new Set(plan.matches.flatMap((m) => m.b));
  const along = new Set(plan.play_along);
  const field = new Set([...inA, ...inB]);
  // a placed player who has since gone out (or left the roster) must be replaced
  const wait = new Set(waiting), queued = waitingInMatches(plan.matches, wait);
  const dropped = plan.matches.flatMap((m) => [...m.a, ...m.b]).filter((id) => !field.has(id) && !wait.has(id));
  const overlap = plan.play_along.filter((id) => placedA.has(id) || placedB.has(id));
  // 212.191 (owner, Dec 27): singles — ONE player of the smaller side may play two matches, so nobody sits out; the
  // captains agree by confirming. Anyone else twice, or a bigger-side player twice, is a problem.
  const times = new Map<string, number>();
  plan.matches.flatMap((m) => [...m.a, ...m.b]).forEach((id) => times.set(id, (times.get(id) ?? 0) + 1));
  const doubled = [...times.entries()].filter(([, n]) => n > 1).map(([id]) => id);
  const smaller = inA.length === inB.length ? [] : inA.length < inB.length ? inA : inB;
  const unplacedA = inA.filter((id) => !placedA.has(id) && !along.has(id)), unplacedB = inB.filter((id) => !placedB.has(id) && !along.has(id));
  const problems: string[] = [];
  const oneVTwo: number[] = [];
  if (!size) return { ok: true, problems, unplacedA, unplacedB, oneVTwo };
  const matches = plan.matches.filter((m) => m.a.length || m.b.length);
  if (!matches.length) problems.push("No matches yet.");
  if (queued.length) problems.push(`On the waitlist: ${queued.map((q) => nm(q.id)).join(", ")} — pick someone else, or make room on the tee time.`);
  if (dropped.length) problems.push(`Dropped out: ${dropped.map(nm).join(", ")} — replace them.`);
  if (overlap.length) problems.push(`In a match and playing along: ${overlap.map(nm).join(", ")} — one or the other.`);
  if (doubled.length) {
    if (format !== "match") problems.push(`In two matches: ${doubled.map(nm).join(", ")} — only singles lets a player double up.`);
    else if (doubled.length > 1) problems.push(`In two matches: ${doubled.map(nm).join(", ")} — only one player may double up.`);
    else if (!smaller.includes(doubled[0])) problems.push(`${nm(doubled[0])} is in two matches — only a player on the smaller side may double up.`);
    else if ((times.get(doubled[0]) ?? 0) > 2) problems.push(`${nm(doubled[0])} is in ${times.get(doubled[0])} matches — two at most.`);
  }
  for (const m of matches) {
    const a = m.a.length, b = m.b.length;
    if (!a || !b) { problems.push(`Match ${m.n}: ${!a ? "no one" : "only one side"} set.`); continue; }
    if (a > size || b > size) problems.push(`Match ${m.n}: at most ${size} a side.`);
    if (a !== b) {
      if (rule === "one_v_two" && Math.max(a, b) === 2 && Math.min(a, b) === 1) oneVTwo.push(m.n);
      else if (rule === "one_v_two") problems.push(`Match ${m.n}: ${a} v ${b} — four-ball groups are 2 v 2, or one 2 v 1.`);
      else problems.push(`Match ${m.n}: ${a} v ${b} — ${rule === "play_along" ? "alternate shot needs pairs; the extra player plays along" : rule === "sit_out" ? "singles are one against one; the odd player plays along" : "sides must match"}.`);
    } else if (a < size) problems.push(`Match ${m.n}: ${a} v ${b} — this format plays ${size} v ${size}${rule === "one_v_two" ? ", or one 2 v 1" : ""}.`);
  }
  // the four-ball family: Create Game allows at most ONE 2 v 1 group (lib/grouping) — a second odd player sits out
  if (rule === "one_v_two" && matches.length && matches.every((m) => m.a.length && m.b.length) && !groupShapesOk(format, matches.map((m) => [m.a.length, m.b.length] as [number, number]))) {
    problems.push("Only one match can be 2 v 1; the other odd player sits out this round.");
  }
  // 212.187 (owner, Dec 27: plays along for every format, as the game has): anyone in the field who isn't placed must be
  // marked as playing along — on the course on their own card, in no match — or the plan isn't finished
  if (unplacedA.length || unplacedB.length) problems.push(`Not placed: ${[...unplacedA, ...unplacedB].map(nm).join(", ")} — pair them or mark them as playing along.`);
  return { ok: problems.length === 0, problems, unplacedA, unplacedB, oneVTwo };
}

/** What the Create Game flow is seeded with: a tee group per match for both sides (the four-ball family's foursomes
 *  follow from the groups), singles pairings by user id, and who is left out of the game (plays along, or sits out). */
export type SeedLineup = { groups: Record<string, number>; pairs: { a: string; b: string }[]; /** 212.211: the matches as the captains set them — a scramble's and a Lowdown's teams */ matches: { a: string[]; b: string[] }[]; exclude: string[] };
export function planToLineup(plan: PairingsPlan, format: SessionFormat, inA: string[], inB: string[]): SeedLineup {
  const groups: Record<string, number> = {};
  const pairs: { a: string; b: string }[] = [];
  const field = new Set([...inA, ...inB]);
  const matches = plan.matches.map((m) => ({ n: m.n, a: m.a.filter((id) => field.has(id)), b: m.b.filter((id) => field.has(id)) })).filter((m) => m.a.length && m.b.length).sort((x, y) => x.n - y.n);
  const groupOf: number[] = [];   // 212.191: a doubled player's two matches share a group (a threesome)
  matches.forEach((m, i) => {
    const earlier = [...m.a, ...m.b].map((id) => groups[id]).find((g) => g != null);
    groupOf[i] = earlier ?? (Math.max(0, ...groupOf) + 1);
    for (const id of [...m.a, ...m.b]) if (groups[id] == null) groups[id] = groupOf[i];
    if (format === "match") for (let k = 0; k < Math.min(m.a.length, m.b.length); k++) pairs.push({ a: m.a[k], b: m.b[k] });
  });
  const placed = new Set(Object.keys(groups));
  const along = plan.play_along.filter((id) => field.has(id));   // 212.206: not somebody who has since lost their spot or gone out
  const exclude = [...along, ...inA.filter((id) => !placed.has(id) && !plan.play_along.includes(id)), ...inB.filter((id) => !placed.has(id) && !plan.play_along.includes(id))];
  return { groups, pairs, matches: matches.map((m) => ({ a: m.a, b: m.b })), exclude: Array.from(new Set(exclude)) };
}

/** "Red confirmed · Blue pending" */
export function planStatus(plan: PairingsPlan | null, teamA: string, teamB: string): string {
  if (!plan || !plan.matches.some((m) => m.a.length || m.b.length)) return "Pairings not started";
  const a = plan.a_confirmed_at ? "confirmed" : "pending", b = plan.b_confirmed_at ? "confirmed" : "pending";
  return `${teamA} ${a} · ${teamB} ${b}`;
}

export const rosterNames = (roster: CompetitionPlayer[]): Record<string, string> => Object.fromEntries(roster.map((p) => [p.user_id, p.display_name]));
