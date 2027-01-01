// Achievements / badges. This module is PURE: `evaluateRound` takes a finished
// round + the player's prior badge state and returns the awards that round earns.
// No I/O here — the caller (compute-on-finish / backfill) persists to member_badges.
import { completePenaltyRound } from "./round-penalties";
import { Round, Hole, played, isGrossOnly, isGIR, roundDifferential, roundCourseHandicap } from "./golf";
import { prepareRound } from "./round-prep";

export type BadgeKind = "once" | "count" | "best" | "milestone";
export type BadgeTier = "common" | "rare" | "elite";
export type BadgeCategory = "scoring" | "streaks" | "ballstriking" | "milestones";

export type BadgeDef = {
  key: string;
  label: string;
  icon: string;        // emoji for the disc
  tier: BadgeTier;
  kind: BadgeKind;
  category: BadgeCategory;
  dir?: 1 | -1;        // for "best" badges: +1 higher is better, -1 lower is better
  desc: string;        // one-line explainer
};

// The full catalog. `key` is the stable id stored in member_badges.badge_key.
export const BADGES: BadgeDef[] = [
  // --- Scoring ---
  { key: "best_vs_par", label: "Best round vs par", icon: "🏆", tier: "elite", kind: "best", dir: -1, category: "scoring", desc: "Your lowest 18-hole score relative to par." },
  { key: "best_differential", label: "Best differential", icon: "🎯", tier: "elite", kind: "best", dir: -1, category: "scoring", desc: "Your lowest handicap differential." },
  { key: "first_birdie", label: "First birdie", icon: "🐦", tier: "common", kind: "once", category: "scoring", desc: "Made your first birdie." },
  { key: "birdie", label: "Birdie", icon: "🐤", tier: "common", kind: "count", category: "scoring", desc: "Holes played one under par." },
  { key: "birdie_par3", label: "Birdie on a par 3", icon: "🪶", tier: "rare", kind: "count", category: "scoring", desc: "The hardest birdie to make." },
  { key: "eagle", label: "Eagle or better", icon: "🦅", tier: "rare", kind: "count", category: "scoring", desc: "Two or more under par on a hole." },
  { key: "first_eagle", label: "First eagle", icon: "✨", tier: "rare", kind: "once", category: "scoring", desc: "Made your first eagle." },
  { key: "par_train", label: "Par train", icon: "🚂", tier: "common", kind: "count", category: "scoring", desc: "Four or more pars in a row." },
  { key: "even_par_nine", label: "Even-par nine", icon: "⚖️", tier: "rare", kind: "count", category: "scoring", desc: "Level par or better over a nine." },
  { key: "broke_100", label: "Broke 100", icon: "💯", tier: "common", kind: "count", category: "scoring", desc: "Rounds you've shot under 100." },
  { key: "broke_90", label: "Broke 90", icon: "9️⃣", tier: "common", kind: "count", category: "scoring", desc: "Rounds you've shot under 90." },
  { key: "broke_85", label: "Broke 85", icon: "🥇", tier: "rare", kind: "count", category: "scoring", desc: "Rounds you've shot under 85." },
  { key: "broke_80", label: "Broke 80", icon: "8️⃣", tier: "rare", kind: "count", category: "scoring", desc: "Rounds you've shot under 80." },
  { key: "broke_par", label: "Broke par", icon: "👑", tier: "elite", kind: "count", category: "scoring", desc: "Rounds you've shot at par or better." },

  // --- Streaks & consistency ---
  { key: "bogey_free_3", label: "Net bogey-free 3+", icon: "✅", tier: "common", kind: "count", category: "streaks", desc: "Three or more holes in a row at net par or better (your handicap strokes count)." },
  { key: "bogey_free_5", label: "Net bogey-free 5+", icon: "🔗", tier: "rare", kind: "count", category: "streaks", desc: "Five or more holes in a row at net par or better (your handicap strokes count)." },
  { key: "bogey_free_9", label: "Net bogey-free nine", icon: "🔥", tier: "rare", kind: "count", category: "streaks", desc: "A full front or back nine at net par or better." },
  { key: "bogey_free_round", label: "Net bogey-free round", icon: "🧊", tier: "elite", kind: "count", category: "streaks", desc: "Eighteen holes with no net bogey — a round played to your handicap or better." },
  { key: "bounce_back", label: "Bounce-back", icon: "↩️", tier: "common", kind: "count", category: "streaks", desc: "A birdie on the hole right after a bogey." },
  { key: "no_blowups", label: "No blow-ups", icon: "🛡️", tier: "rare", kind: "count", category: "streaks", desc: "A full round with no double bogey or worse." },

  // --- Ball-striking & short game ---
  { key: "best_fairways", label: "Best fairways", icon: "🎯", tier: "common", kind: "best", dir: 1, category: "ballstriking", desc: "Most fairways hit in a round." },
  { key: "best_gir", label: "Best greens", icon: "🟢", tier: "common", kind: "best", dir: 1, category: "ballstriking", desc: "Most greens in regulation in a round." },
  { key: "fewest_putts", label: "Fewest putts", icon: "⛳", tier: "rare", kind: "best", dir: -1, category: "ballstriking", desc: "Fewest total putts in a round." },
  { key: "no_three_putts", label: "No 3-putts", icon: "🚫", tier: "common", kind: "count", category: "ballstriking", desc: "A full round without a three-putt." },
  { key: "no_penalties", label: "Penalty-free round", icon: "🧼", tier: "common", kind: "count", category: "ballstriking", desc: "A full round with no penalty strokes." },
  { key: "sand_save", label: "Sand save", icon: "🏖️", tier: "rare", kind: "count", category: "ballstriking", desc: "Up-and-down for par from a greenside bunker." },
  { key: "scramble_master", label: "Scramble master", icon: "🎩", tier: "elite", kind: "count", category: "ballstriking", desc: "Four or more up-and-downs in a round." },

  // --- Milestones ---
  { key: "first_round", label: "First round", icon: "🏁", tier: "common", kind: "once", category: "milestones", desc: "Logged your first round." },
  { key: "rounds_5", label: "5 rounds", icon: "🖐️", tier: "common", kind: "milestone", category: "milestones", desc: "Played five rounds." },
  { key: "rounds_10", label: "10 rounds", icon: "📅", tier: "common", kind: "milestone", category: "milestones", desc: "Played ten rounds." },
  { key: "rounds_25", label: "25 rounds", icon: "🎖️", tier: "rare", kind: "milestone", category: "milestones", desc: "Played twenty-five rounds." },
  { key: "rounds_50", label: "50 rounds", icon: "🏅", tier: "rare", kind: "milestone", category: "milestones", desc: "Played fifty rounds." },
  { key: "rounds_100", label: "100 rounds", icon: "💠", tier: "elite", kind: "milestone", category: "milestones", desc: "Played one hundred rounds." },
];

export const BADGE_BY_KEY: Record<string, BadgeDef> = Object.fromEntries(BADGES.map((b) => [b.key, b]));

export type Award = { key: string; kind: BadgeKind; value?: number; isRecord?: boolean };

// Prior state = what member_badges holds for this player BEFORE this round.
export type PriorBadges = {
  priorRounds: number;                 // count of finished rounds before this one
  bests: Record<string, number>;       // key -> current best_value
  earned: Set<string>;                 // keys already earned (for once/milestone gating)
};

/** 212.217: the strokes the round's own page gives (nine holes of eighteen, stopped rounds). It used to put the whole handicap on the holes played. */
const strokesOnHoles = (r: Round): Record<number, number> => {
  const ch = r.course_handicap ?? (r.handicap_index != null && r.rating != null && r.slope != null && r.course_par != null ? roundCourseHandicap(r.handicap_index, r.slope, r.rating, r.course_par) : null);
  return Object.fromEntries(prepareRound({ ...r, course_handicap: ch }).holes.map((h) => [h.hole_number, h.recv || 0]));
};

// Evaluate a single finished round. Returns the awards it produces. Pure.
export function evaluateRound(r: Round, prior: PriorBadges): Award[] {
  const awards: Award[] = [];
  const add = (key: string, kind: BadgeKind, value?: number, isRecord?: boolean) => awards.push({ key, kind, value, isRecord });
  const considerBest = (key: string, value: number, dir: 1 | -1) => {
    const prev = prior.bests[key];
    if (prev == null) add(key, "best", value, false);
    else if (dir === 1 ? value > prev : value < prev) add(key, "best", value, true);
  };

  // Milestones (rounds played, this round inclusive)
  const n = prior.priorRounds + 1;
  if (n === 1 && !prior.earned.has("first_round")) add("first_round", "once");
  for (const t of [5, 10, 25, 50, 100]) if (n >= t && !prior.earned.has(`rounds_${t}`)) add(`rounds_${t}`, "milestone");

  // Best differential (works for gross-only too)
  const diff = roundDifferential(r);
  if (diff != null) considerBest("best_differential", diff, -1);

  const holes = played(r).slice().sort((a, b) => a.hole_number - b.hole_number);
  const grossOnly = isGrossOnly(r);
  const gross = grossOnly ? (r.gross_score as number) : (holes.length ? holes.reduce((s, h) => s + (h.strokes || 0), 0) : null);
  const par = r.course_par ?? (holes.length ? holes.reduce((s, h) => s + h.par, 0) : null);
  const fullRound = holes.length >= 18 || (grossOnly && gross != null);

  // Round vs par + gross thresholds
  if (fullRound && gross != null && par != null) {
    const vsPar = gross - par;
    considerBest("best_vs_par", vsPar, -1);
    // Count how many rounds clear each gross threshold (not just the first). A round under
    // 85 also counts toward 90 and 100 — the peer card collapses to the best one earned.
    for (const [key, thr] of [["broke_100", 100], ["broke_90", 90], ["broke_85", 85], ["broke_80", 80]] as const)
      if (gross < thr) add(key, "count");
    if (vsPar <= 0) add("broke_par", "count");
  }

  // Everything below needs per-hole detail
  if (holes.length) {
    // Birdies / eagles
    let birdies = 0, eagles = 0, par3birdie = 0;
    for (const h of holes) {
      if (h.strokes == null) continue;
      const tp = h.strokes - h.par;
      if (tp <= -2) eagles++;
      else if (tp === -1) { birdies++; if (h.par === 3) par3birdie++; }
    }
    if (birdies + eagles > 0 && !prior.earned.has("first_birdie")) add("first_birdie", "once");
    if (birdies + eagles > 0) add("birdie", "count", birdies + eagles);
    if (par3birdie > 0) add("birdie_par3", "count", par3birdie);
    if (eagles > 0) { add("eagle", "count", eagles); if (!prior.earned.has("first_eagle")) add("first_eagle", "once"); }

    // Streaks over consecutive played holes
    const toPar = holes.map((h) => (h.strokes != null ? h.strokes - h.par : null));
    // Bogey-free is measured NET: a hole counts when the player is at net par or better —
    // gross-to-par minus the strokes their course handicap allocates to that hole. This lets a
    // mid/high handicapper earn the streak by playing to their handicap, and levels low vs high.
    // Par-train, bounce-back and blow-ups stay gross (they're absolute scoring feats).
    const recv = strokesOnHoles(r);
    const netToPar = holes.map((h) => (h.strokes != null ? h.strokes - h.par - (recv[h.hole_number] || 0) : null));
    const netFree = (h: Hole) => h.strokes != null && (h.strokes - h.par - (recv[h.hole_number] || 0)) <= 0;

    let curBF = 0, curPar = 0, maxPar = 0, bounce = 0, blowup = false;
    let runsBF3 = 0, runsBF5 = 0;
    const closeRun = (len: number) => { if (len >= 5) runsBF5++; if (len >= 3) runsBF3++; };
    for (let i = 0; i < holes.length; i++) {
      const tp = toPar[i];
      const ntp = netToPar[i];
      if (ntp != null && ntp <= 0) { curBF++; } else { closeRun(curBF); curBF = 0; }
      if (tp == null) { curPar = 0; continue; }
      if (tp === 0) { curPar++; if (curPar > maxPar) maxPar = curPar; } else curPar = 0;
      if (tp >= 2) blowup = true;
      const prev = toPar[i - 1];
      if (i > 0 && prev != null && prev >= 1 && tp <= -1) bounce++;
    }
    closeRun(curBF); // close a run that reaches the last hole
    // Count each distinct qualifying streak (a 3+ run shows ×N for N separate runs; a 5+ run counts in both).
    if (runsBF3 > 0) add("bogey_free_3", "count", runsBF3);
    if (runsBF5 > 0) add("bogey_free_5", "count", runsBF5);
    if (maxPar >= 4) add("par_train", "count");
    if (bounce > 0) add("bounce_back", "count", bounce);

    // Nines / full round
    const front = holes.filter((h) => h.hole_number >= 1 && h.hole_number <= 9);
    const back = holes.filter((h) => h.hole_number >= 10 && h.hole_number <= 18);
    const nineClean = (hs: Hole[]) => hs.length >= 9 && hs.every(netFree);
    if (nineClean(front) || nineClean(back)) add("bogey_free_9", "count");
    if (holes.length >= 18 && holes.every(netFree)) add("bogey_free_round", "count");
    const nineSum = (hs: Hole[]) => hs.reduce((s, h) => s + ((h.strokes || 0) - h.par), 0);
    if ((front.length >= 9 && nineSum(front) <= 0) || (back.length >= 9 && nineSum(back) <= 0)) add("even_par_nine", "count");
    if (holes.length >= 18 && !blowup) add("no_blowups", "count");

    // Putts
    const puttHoles = holes.filter((h) => h.putts != null);
    if (holes.length >= 18 && puttHoles.length >= 18) {
      considerBest("fewest_putts", puttHoles.reduce((s, h) => s + (h.putts as number), 0), -1);
      if (!holes.some((h) => h.putts != null && (h.putts as number) >= 3)) add("no_three_putts", "count");
    }

    // Penalties
    if (holes.length >= 18 && holes.every((h) => h.strokes != null)) {
      if (completePenaltyRound(r,18) && holes.reduce((s, h) => s + (h.penalties || 0), 0) === 0) add("no_penalties", "count");
    }

    // Fairways / greens (best in a round)
    const firHoles = holes.filter((h) => h.par >= 4 && h.fairway != null);
    if (firHoles.length > 0) considerBest("best_fairways", firHoles.filter((h) => h.fairway === "hit").length, 1);
    const girHoles = holes.filter((h) => h.strokes != null && h.putts != null);
    if (girHoles.length > 0) considerBest("best_gir", girHoles.filter((h) => isGIR(h)).length, 1);

    // Short game: sand saves + scrambles (need strokes & putts to know GIR)
    const scoredWithPutts = holes.filter((h) => h.strokes != null && h.putts != null);
    const sand = scoredWithPutts.filter((h) => h.sand && !isGIR(h) && (h.strokes as number) <= h.par).length;
    if (sand > 0) add("sand_save", "count", sand);
    const scrambles = scoredWithPutts.filter((h) => !isGIR(h) && (h.strokes as number) <= h.par).length;
    if (scrambles >= 4) add("scramble_master", "count");
  }

  return awards;
}

// A fully-reconciled badge row for one (user, badge_key), derived purely from the
// player's finished rounds. Deterministic: same rounds -> same rows.
export type BadgeRow = {
  badge_key: string;
  count: number;
  best_value: number | null;
  best_round_id: string | null;
  first_earned_at: string;  // the played_at of the round that first earned it
  last_earned_at: string;   // the played_at of the round that most recently earned/updated it
};

// Replay all finished rounds in chronological order, accumulating badge state.
// This is the single source of truth for both compute-on-finish and backfill —
// running it over the current finished-rounds list always yields the correct
// full set, so persistence is just a diff/upsert against these rows.
export function computeBadgeState(finished: Round[]): Record<string, BadgeRow> {
  const sorted = finished.slice().sort((a, b) => {
    const d = (a.played_at || "").localeCompare(b.played_at || "");
    return d !== 0 ? d : (a.id || "").localeCompare(b.id || "");
  });
  const state: PriorBadges = { priorRounds: 0, bests: {}, earned: new Set() };
  const rows: Record<string, BadgeRow> = {};
  for (const r of sorted) {
    const awards = evaluateRound(r, state);
    for (const a of awards) {
      const when = r.played_at;
      let row = rows[a.key];
      if (!row) row = rows[a.key] = { badge_key: a.key, count: 0, best_value: null, best_round_id: null, first_earned_at: when, last_earned_at: when };
      if (a.kind === "count") row.count += a.value ?? 1;
      else if (row.count < 1) row.count = 1;         // once / milestone / best => held at 1
      if (a.kind === "best") { row.best_value = a.value ?? null; state.bests[a.key] = a.value as number; }
      // Representative round: the record round for "best", the most recent
      // occurrence for "count", the (only) earning round for once/milestone.
      row.best_round_id = r.id;
      row.last_earned_at = when;
      state.earned.add(a.key);
    }
    state.priorRounds++;
  }
  return rows;
}

// Awards a specific round produced, by replaying the player's finished rounds
// chronologically up to (and including) it. `finished` must contain the target.
export function badgesForRound(finished: Round[], roundId: string): Award[] {
  const sorted = finished.slice().sort((a, b) => (a.played_at || "").localeCompare(b.played_at || "") || (a.id || "").localeCompare(b.id || ""));
  const state: PriorBadges = { priorRounds: 0, bests: {}, earned: new Set() };
  for (const r of sorted) {
    const awards = evaluateRound(r, state);
    if (r.id === roundId) return awards;
    for (const a of awards) { state.earned.add(a.key); if (a.kind === "best") state.bests[a.key] = a.value as number; }
    state.priorRounds++;
  }
  return [];
}

// For ONE round's badge display: the gross-threshold ladder is cumulative (breaking 90 implies breaking
// 100), so show only the best one earned — and broke_par supersedes them all. Keeps every other award.
const SCORE_LADDER = ["broke_100", "broke_90", "broke_85", "broke_80", "broke_par"];
export function collapseRoundAwards(awards: Award[]): Award[] {
  const present = new Set(awards.map((a) => a.key));
  const best = [...SCORE_LADDER].reverse().find((k) => present.has(k)); // hardest earned
  if (!best) return awards;
  const drop = new Set(SCORE_LADDER.filter((k) => k !== best));
  return awards.filter((a) => !drop.has(a.key));
}

// A "first X" badge is superseded once its counting sibling has been earned more than once.
// The pairs are explicit rather than derived from the key, because first_round has no counting
// sibling and must never be hidden — it is a milestone, not a duplicate.
export const FIRST_SUPERSEDED_BY: Record<string, string> = {
  first_birdie: "birdie",
  first_eagle: "eagle",
};

/**
 * Which badges to SHOW on the achievements wall, given what has been earned.
 *
 * Hides only what a better badge already tells you:
 *   - score-ladder entries below the hardest one earned (broke_85 x9 makes broke_100 x9 noise)
 *   - "first X" once its counting sibling is above 1
 *
 * Locked badges are always kept: they show what is still achievable, which is the point of a wall.
 * Counts are not modified — this is a display rule, not a scoring change.
 */
export function visibleWallBadges<T extends { key: string }>(
  defs: T[],
  earned: Record<string, { count?: number | null }> | null | undefined,
): T[] {
  if (!earned) return defs;
  const has = (k: string) => !!earned[k];
  const countOf = (k: string) => earned[k]?.count ?? 0;

  const bestScore = [...SCORE_LADDER].reverse().find(has);
  const hiddenScore = new Set(bestScore ? SCORE_LADDER.filter((k) => k !== bestScore) : []);

  return defs.filter((d) => {
    if (!has(d.key)) return true;                       // locked: always show what is achievable
    if (hiddenScore.has(d.key)) return false;           // a harder threshold is already shown
    const sib = FIRST_SUPERSEDED_BY[d.key];
    if (sib && countOf(sib) > 1) return false;          // "First birdie" once there are several
    return true;
  });
}

// Human-readable evidence for how a badge was earned in a given round, recomputed
// from the round's holes. `holes` (when present) is the qualifying stretch to
// highlight. Pure — the wall/card fetch the round and call this on tap.
export type Evidence = { text: string; holes?: number[] };

export function badgeEvidence(key: string, r: Round): Evidence {
  const hs = played(r).slice().sort((a, b) => a.hole_number - b.hole_number);
  const toPar = (h: Hole) => (h.strokes != null ? h.strokes - h.par : null);
  const gross = isGrossOnly(r) ? (r.gross_score as number) : hs.reduce((s, h) => s + (h.strokes || 0), 0);
  const par = r.course_par ?? hs.reduce((s, h) => s + h.par, 0);
  const front = hs.filter((h) => h.hole_number <= 9);
  const back = hs.filter((h) => h.hole_number >= 10 && h.hole_number <= 18);

  const longestRun = (pred: (h: Hole) => boolean): number[] => {
    let bS = -1, bE = -2, cS = -1;
    for (let i = 0; i < hs.length; i++) {
      if (hs[i].strokes != null && pred(hs[i])) { if (cS < 0) cS = i; if (i - cS > bE - bS) { bS = cS; bE = i; } }
      else cS = -1;
    }
    return bS >= 0 ? hs.slice(bS, bE + 1).map((h) => h.hole_number) : [];
  };
  const nums = (hh: Hole[]) => hh.map((h) => h.hole_number);
  const list = (a: number[]) => a.join(", ");
  const s = (a: number[]) => (a.length > 1 ? "s" : "");

  // Net bogey-free uses the player's allocated handicap strokes (same as the award), not gross.
  const recv = strokesOnHoles(r);
  const netFree = (h: Hole) => h.strokes != null && (h.strokes - h.par - (recv[h.hole_number] || 0)) <= 0;
  const allRuns = (minLen: number, pred: (h: Hole) => boolean): number[][] => {
    const runs: number[][] = []; let cur: number[] = [];
    for (const h of hs) {
      if (h.strokes != null && pred(h)) cur.push(h.hole_number);
      else { if (cur.length >= minLen) runs.push(cur); cur = []; }
    }
    if (cur.length >= minLen) runs.push(cur);
    return runs;
  };
  const rangeStr = (run: number[]) => (run.length ? `${run[0]}\u2013${run[run.length - 1]}` : "");

  switch (key) {
    case "bogey_free_round": return { text: "All 18 holes at net par or better — no net bogeys.", holes: nums(hs) };
    case "bogey_free_9": {
      if (front.length >= 9 && front.every(netFree)) return { text: "Front nine — no net bogeys.", holes: nums(front) };
      if (back.length >= 9 && back.every(netFree)) return { text: "Back nine — no net bogeys.", holes: nums(back) };
      return { text: "A full nine at net par or better." };
    }
    case "bogey_free_5":
    case "bogey_free_3": {
      const minLen = key === "bogey_free_5" ? 5 : 3;
      const runs = allRuns(minLen, netFree);
      if (!runs.length) return { text: "A run at net par or better." };
      if (runs.length === 1) return { text: `Holes ${rangeStr(runs[0])} — ${runs[0].length} in a row at net par or better (your handicap strokes count).`, holes: runs[0] };
      return { text: `${runs.length} separate runs at net par or better: ${runs.map(rangeStr).join(", ")}.`, holes: runs.flat() };
    }
    case "par_train": {
      const run = longestRun((h) => (h.strokes as number) - h.par === 0);
      return run.length ? { text: `Holes ${run[0]}–${run[run.length - 1]} — ${run.length} pars in a row.`, holes: run } : { text: "Four pars in a row." };
    }
    case "even_par_nine": {
      const sum = (x: Hole[]) => x.reduce((a, h) => a + ((h.strokes || 0) - h.par), 0);
      if (front.length >= 9 && sum(front) <= 0) return { text: `Front nine — ${sum(front) === 0 ? "even par" : "under par"}.`, holes: nums(front) };
      if (back.length >= 9 && sum(back) <= 0) return { text: `Back nine — ${sum(back) === 0 ? "even par" : "under par"}.`, holes: nums(back) };
      return { text: "A nine at even par or better." };
    }
    case "bounce_back": {
      const h: number[] = [];
      for (let i = 1; i < hs.length; i++) { const p = toPar(hs[i - 1]), c = toPar(hs[i]); if (p != null && c != null && p >= 1 && c <= -1) h.push(hs[i].hole_number); }
      return h.length ? { text: `Birdie right after a bogey — hole${s(h)} ${list(h)}.`, holes: h } : { text: "A birdie right after a bogey." };
    }
    case "no_blowups": return { text: "No double bogey or worse all round." };
    case "no_three_putts": return { text: "No three-putts all round." };
    case "no_penalties": return { text: "No penalty strokes all round." };
    case "eagle": { const h = nums(hs.filter((x) => x.strokes != null && x.strokes - x.par <= -2)); return { text: `Eagle or better on hole${s(h)} ${list(h)}.`, holes: h }; }
    case "birdie_par3": { const h = nums(hs.filter((x) => x.par === 3 && x.strokes != null && x.strokes - x.par === -1)); return { text: `Birdie on par-3 hole${s(h)} ${list(h)}.`, holes: h }; }
    case "first_birdie":
    case "birdie": { const h = nums(hs.filter((x) => x.strokes != null && x.strokes - x.par <= -1)); return h.length ? { text: `Birdie on hole${s(h)} ${list(h)}.`, holes: h } : { text: "A birdie." }; }
    case "best_fairways": { const fh = hs.filter((h) => h.par >= 4 && h.fairway != null); return { text: `${fh.filter((h) => h.fairway === "hit").length} of ${fh.length} fairways hit.` }; }
    case "best_gir": { const gh = hs.filter((h) => h.strokes != null && h.putts != null); return { text: `${gh.filter((h) => isGIR(h)).length} of ${gh.length} greens in regulation.` }; }
    case "fewest_putts": { const p = hs.filter((h) => h.putts != null).reduce((a, h) => a + (h.putts || 0), 0); return { text: `${p} putts on the round.` }; }
    case "best_vs_par": { const v = gross - par; return { text: `Shot ${gross} — ${v === 0 ? "even par" : v > 0 ? `+${v}` : `${v}`}.` }; }
    case "best_differential": { const d = roundDifferential(r); return { text: d != null ? `${d.toFixed(1)} handicap differential.` : "Your best differential." }; }
    case "broke_100": case "broke_90": case "broke_85": case "broke_80": return { text: `Shot ${gross}.` };
    case "broke_par": { const v = gross - par; return { text: `Shot ${gross} — ${v === 0 ? "even par" : v < 0 ? `${v}` : `+${v}`}.` }; }
    case "sand_save": { const h = nums(hs.filter((x) => x.sand && x.strokes != null && x.putts != null && !isGIR(x) && (x.strokes as number) <= x.par)); return h.length ? { text: `Up-and-down from a bunker — hole${s(h)} ${list(h)}.`, holes: h } : { text: "An up-and-down from a greenside bunker." }; }
    case "scramble_master": { const h = nums(hs.filter((x) => x.strokes != null && x.putts != null && !isGIR(x) && (x.strokes as number) <= x.par)); return { text: `${h.length} up-and-downs saved par.`, holes: h }; }
    case "first_round": return { text: "Your very first round logged." };
    case "rounds_5": return { text: "Five rounds played." };
    case "rounds_10": return { text: "Ten rounds played." };
    case "rounds_25": return { text: "Twenty-five rounds played." };
    case "rounds_50": return { text: "Fifty rounds played." };
    case "rounds_100": return { text: "One hundred rounds played." };
    default: return { text: BADGE_BY_KEY[key]?.desc || "" };
  }
}
