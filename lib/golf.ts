// Shared golf logic and styling — no React here, just functions and constants.
import { altShotMatchStrokes } from "./alt-shot";

export const C = {
  green: "#0E3B2E", greenMid: "#16503D", greenLight: "#1B5A46",
  cream: "#F7F3E8", card: "#FFFDF6", ink: "#26251F",
  // Scorecard cell: a shade off `card`, so an editable cell reads as a field. Was a literal in
  // three places, which is how a colour drifts — one gets adjusted and the others disagree.
  cell: "#FBFAF4",
  // Quiet chip on a scorecard cell — the Stableford points box. Named rather than a literal so the
  // palette stays closed (186.2); the same value already appears elsewhere as a legacy literal.
  cellChip: "#F4F0E1",
  // 212.142 (owner, Dec 2: "the green highlights are fine keeping with the format"): a score that COUNTED for its team
  // (the Lowdown) — a soft green tint with a green ring; the number stays in dark ink (C.ink on countedFill ~13:1).
  countedFill: "#D6EDD9", countedRing: "#3D8B5A",
  faint: "#676253", line: "#D8D2BE",
  birdie: "#B83A2E", bogey: "#2E5AB8", gold: "#C9A227", sage: "#B2CBBD",
  dot: "#E8730C", parBlue: "#1E3A8A", indivDot: "#8FC4EE",
  // STROKE-DOT BASES (185.0). Three bases exist in the system and each gets ONE colour, used the
  // same way on every surface, always named in words in the legend. Before this, orange meant
  // "whatever this format scores off" — the full course handicap in Stableford, the match basis in
  // a four-ball — so the same dot meant different things depending on the game.
  //   basisCourse   — your full course handicap (side games, low-net, posting; the scoring basis
  //                   itself in Stableford / stroke / individual skins)
  //   basisOpponent — strokes off the player you are playing (singles, team match, 1:1 skins, and
  //                   alternate shot, where the "opponent" is the other SIDE)
  //   basisGroupLow — strokes off the lowest handicap in the foursome (four-ball, 2v2 skins, and a
  //                   Trifecta's team leg)
  // Each is a PAIR. Dots render on the cream scorecard AND on dark green card rows, and no single
  // hex is legible on both — measured, not assumed. The `Dark` variants are for green grounds.
  // (This also names what was already true: the group card legend's #9A4A08 was the light-ground
  // orange all along, undocumented, and read as a second inconsistent orange.)
  // Chosen from the Okabe-Ito / IBM colour-blind-safe palettes. The cream-card variants are the
  // LIGHTEST weight of each hue that still clears the 3.0:1 non-text minimum (186.1, Amit's call):
  // same family as the dark-row pastels rather than a deep second set, so the two grounds look like
  // one scheme. Using the pastels themselves on cream was measured at 1.98-2.42:1 — below the floor,
  // and the same range as the C.indivDot dots that were found invisible on these cells in 185.0.
  // and ~5-6:1 on the dark rows. Mutual separation is dE 82 (cream) / 92 (green) — the earlier
  // purple sat at 39/32 against the blue, which is why three dots read as two.
  //
  // Colour is NOT the only channel. No trio of hues clears the bar for colour-blind readers at 6px
  // (best achievable was dE ~12 against the ~35 needed), so each basis also has its own SHAPE.
  // Shape survives greyscale, every CVD type, and a phone screen in sunlight.
  // 212.206 (DISPLAY_RULES): a notice someone has to read, on a card or on green; ink text (13:1), gold border
  noticeBg: "#FBF1D2",
  basisCourse: "#E37116", basisCourseDark: "#FF7F19",        // 3.02:1 cream / 4.93:1 green — circle
  basisOpponent: "#6F8EE2", basisOpponentDark: "#7DA1FF",    // 3.02:1 cream / 5.00:1 green — triangle
  basisGroupLow: "#10A47C", basisGroupLowDark: "#14CC9A",    // 3.03:1 cream / 6.02:1 green — square
  // The Stableford points box is deliberately NEUTRAL, not tinted with the course-handicap hue.
  // Points are always scored off the course handicap and the orange circle in the same cell already
  // says so, so the box repeating it in colour bought nothing — and it cost a fourth colour value,
  // because 11px TEXT needs 4.5:1 where a 6px dot needs 3.0. Six values, three bases, no exception.
  // APP_RULES #25 — EDITABLE FIELDS ONLY. C.cream was tried at 177.59 and measured
  // 1.09:1 against C.card: literally invisible as a field. This reads as a filled-in
  // slot. C.line on it is only 1.18:1, so fields get their own deeper border too.
  field: "#EBE3CC", fieldLine: "#C4BB9E",
  // Destructive actions. One fill everywhere — the app previously had five treatments
  // (two outline variants, bare red text, #7A2F28 and #5A1E1E) for one meaning.
  // dangerEdge is only needed when the button sits directly on C.green, where the fill
  // is 1.03:1 and the button shape would otherwise be lost.
  danger: "#5A1E1E", dangerEdge: "#A34438",
  // Borders. C.greenMid on C.greenLight measured 1.15:1 — not a faint edge, no edge.
  // C.line on C.card was 1.49:1. These are the values at which the boundary is visible.
  borderGreen: "#3C7A63", borderGreenDeep: "#2E6B55", borderCard: "#B5AB8A",
  // Scores on a GREEN surface. ptsColor/colorFor/relCol were tuned for cream and land
  // at 1.26-2.27:1 once their surfaces flipped. Same hues, lifted for a dark ground.
  underDark: "#7FD6A3", overDark: "#A3C6F5", overRedDark: "#F8BBB2",
};

// Color for a hole's Stableford points: >2 green, =2 blue, <2 red, none faint.
export function ptsColor(pts: number | null): string {
  if (pts == null) return C.faint;
  if (pts > 2) return "#1A7A3C";
  if (pts === 2) return C.bogey;
  return C.birdie;
}

export type Hole = {
  hole_number: number;
  par: number;
  stroke_index: number | null;
  strokes: number | null;
  putts: number | null;
  fairway: "hit" | "miss" | "left" | "right" | null;
  /** null = not recorded (see holeStatsRecorded); 0 = recorded, none. */
  penalties: number | null;
  sand?: boolean | null; // greenside bunker on this hole (for sand-save %); null = not recorded
  yardage?: number | null; // hole distance for the played tee
  recv?: number; // strokes received (computed, not stored)
};

export type Round = {
  id: string;
  /** Stable local identity before an in-progress round reaches the server. */
  draft_session_id?: string;
  group_id?: string | null;
  group_name?: string | null;
  course: string;
  tee_name: string | null;
  rating: number | null;
  slope: number | null;
  course_par: number | null;
  handicap_index: number | null;
  course_handicap: number | null;
  /** See game_players.course_handicap_source (0153/0154). "manual" is used as given and not halved. */
  course_handicap_source?: "derived" | "manual" | null;
  played_at: string;
  gross_score?: number | null; // for gross-only historical rounds (no per-hole detail)
  ai_analysis?: string | null; // saved AI coach summary, persists once generated
  game_id?: string | null; // set when this round was recorded from a finished game/match
  status?: string | null; // DB lifecycle state; final when omitted in legacy/historical objects
  /** 212.213: the tee's front and back nine ratings, saved by the server (0271); used when only one nine was played (handicapView) */
  nines?: { front?: { rating: number; slope: number } | null; back?: { rating: number; slope: number } | null } | null;
  holes: Hole[];
};

// World Handicap System course handicap
export function courseHandicap(index: number, slope: number, rating: number, par: number): number | null {
  const exact = courseHandicapExact(index, slope, rating, par);
  return exact == null ? null : Math.round(exact);
}

/** 212.212: a sum of decimals in the computer can land a hair under an exact half (67.8 - 67 is 0.7999999999999972), and a handicap of 6.5 then rounded
 *  down to 6. The hair is taken off before anything is rounded, so .5 goes up (owner's rule, and the Rules of Handicapping). */
export const exactly = (x: number): number => Math.round(x * 1e9) / 1e9;

// Unrounded course handicap. Since the April 2024 WHS revision, handicap
// allowances are applied to the UNROUNDED course handicap, with a single round
// at the end (Appendix C / USGA). Use this as the basis for playing-handicap and
// stroke math; use courseHandicap() only for display.
export function courseHandicapExact(index: number, slope: number, rating: number, par: number): number | null {
  if ([index, slope, rating, par].some((v) => v == null || isNaN(v as number))) return null;
  return exactly(index * (slope / 113) + (rating - par));
}

/** 212.213: a rating this low is of nine holes, never of eighteen (a nine is about 27 to 40; the shortest 18-hole courses are rated above 48). */
export const ratedForNine = (rating: number | null | undefined): boolean => rating != null && rating <= 45;
/** Half an index, to one decimal, .5 up: the first step of a nine-hole handicap (USGA Rule 6.1b). */
export const halfIndex = (index: number): number => Math.round(exactly(index * 5)) / 10;
/**
 * Nine-hole course handicap, unrounded: half the index times the slope over 113, plus rating less par, all of the nine played (USGA Rule 6.1b).
 * `nine` is that nine's own rating, slope and par. Without it this is an ESTIMATE from the 18-hole numbers: the same slope, and half of
 * (rating - par). Rounded once, by the caller, after the allowance. SQL twin: nine_handicap_exact (0271).
 */
export function nineHandicapExact(index: number, slope: number, rating: number, par: number, nine?: { rating: number; slope: number; par: number } | null): number {
  if (nine) return exactly(halfIndex(index) * (nine.slope / 113) + (nine.rating - nine.par));
  return exactly(halfIndex(index) * (slope / 113) + ((ratedForNine(rating) ? rating : rating / 2) - (par <= 50 ? par : par / 2)));
}

/** What to rate nine holes at when their own rating isn't known: their par, and half of what the 18-hole rating is above or below its par. SQL twin: nine_rating_estimate. */
export const estimatedNineRating = (rating: number, par: number | null | undefined, ninePar: number | null | undefined): number =>
  ratedForNine(rating) ? rating : par == null || ninePar == null ? rating / 2 : Math.round((ninePar + (rating - (par <= 50 ? 2 * par : par)) / 2) * 1000) / 1000;
/** The course handicap of a round of one's own: a nine-hole course by the nine-hole rule, every other as always. */
export const roundCourseHandicap = (index: number, slope: number, rating: number, par: number): number | null =>
  par > 0 && par <= 50 ? Math.round(nineHandicapExact(index, slope, rating, par)) || 0 : courseHandicap(index, slope, rating, par);

/**
 * 212.213 (owner, Dec 30: "if u start playing 18 but then abandon the round after 9 holes, does that count as a 9 hole round"): a finished
 * round with exactly one full nine scored IS a nine-hole round, whatever was planned (USGA Rule 2.2). It is saved with its tee's 18-hole
 * rating, so its rating, slope, par and course handicap are read through here as those of the nine; nine holes set against an 18-hole
 * rating gave a differential of -27. Anything already on a nine-hole rating, and every other round, comes back untouched.
 */
export function handicapView<R extends Round>(r: R): R {
  if (r.status === "in_progress" || r.rating == null || ratedForNine(r.rating) || roundHoleCount(r) !== 9) return r;
  const hs = played(r), nums = hs.map((h) => h.hole_number);
  if (hs.length && !(nums.every((n) => n <= 9) || nums.every((n) => n >= 10))) return r;   // nine holes, but not a nine: no rating fits them
  const own = hs.length ? (nums[0] <= 9 ? r.nines?.front : r.nines?.back) : null;
  const par = hs.length ? hs.reduce((s, h) => s + (h.par || 0), 0) : r.course_par;
  const ch = r.course_handicap_source === "manual" || r.handicap_index == null || r.slope == null || r.course_par == null
    ? (r.course_handicap == null ? null : Math.round(exactly(r.course_handicap / 2)))
    : Math.round(nineHandicapExact(r.handicap_index, r.slope, r.rating, r.course_par, own && par ? { ...own, par } : null));
  return { ...r, rating: own ? own.rating : estimatedNineRating(r.rating, r.course_par, par), slope: own ? own.slope : r.slope, course_par: par, course_handicap: ch };
}

// Rebuild a recorded round's handicap-dependent state after correcting the historical
// rating/slope snapshot. This deliberately uses the handicap index stored ON THAT ROUND,
// never today's profile index, and refreshes per-hole recv values so adjusted-gross /
// partial-round calculations reflect the corrected course handicap immediately.
export function withHistoricalRatingSlopeCorrection(r: Round, rating: number | null, slope: number | null): Round {
  const ch = r.handicap_index != null && r.course_par != null && rating != null && slope != null
    ? roundCourseHandicap(r.handicap_index, slope, rating, r.course_par)
    : null;
  const alloc = allocateStrokes(
    r.holes.map((h) => ({ hole_number: h.hole_number, stroke_index: h.stroke_index })),
    ch,
  );
  return {
    ...r,
    rating,
    slope,
    course_handicap: ch,
    holes: r.holes.map((h) => ({ ...h, recv: alloc[h.hole_number] || 0 })),
  };
}

/**
 * Strokes received on the hole with stroke index `si`.
 *
 * THIS IS A WRAPPER, NOT A SECOND ALGORITHM. It used to be its own formula —
 * `floor(ch/18) + (si <= ch % 18)` — with 18 hardcoded, and it agreed with allocateStrokes on a
 * full round with a clean 1-18 index and diverged everywhere else. A nine-hole game holds every
 * second index, so it handed out roughly half the strokes owed while the rest of the app allocated
 * correctly, and the two disagreed on screen.
 *
 * Two implementations of one rule is the defect; this now delegates so there is exactly one.
 *
 * `holes` is optional only because a few callers pass a bare stroke index. Omitting it synthesises
 * a 1..18 index, which is precisely what the old formula assumed — so a full round behaves
 * identically by construction rather than by coincidence. Callers that HAVE the hole list should
 * pass it: that is the only way a nine, or a course with duplicate or missing indexes, comes out
 * right.
 */
export function strokesReceived(
  si: number | null,
  ch: number | null,
  holes?: { hole_number: number; stroke_index: number | null }[] | null,
): number {
  if (si == null || ch == null) return 0;
  const list =
    holes && holes.length
      ? holes
      : Array.from({ length: 18 }, (_, i) => ({ hole_number: i + 1, stroke_index: i + 1 }));
  const alloc = allocateStrokes(list, ch);
  const hole = list.find((h) => h.stroke_index === si);
  return hole ? alloc[hole.hole_number] ?? 0 : 0;
}

// Robust allocation: distribute exactly `ch` strokes across the given holes by
// their stroke-index *ranking* (hardest first). Immune to duplicate / missing /
// out-of-range S.I. values that would make the simple per-hole formula over-allocate.
// Returns a map of hole_number -> strokes received.
/**
 * 212.217 (owner, Dec 31) — THE rule for which holes get strokes when only part of a round is there. A round posted from a game has rows only for the
 * holes played; the whole course handicap used to be spread over those (15 strokes on 12 holes). A list of 10 to 17 holes is part of an 18-hole
 * round, so the holes left out are put back with the stroke indexes nobody has. Which of them sits on which missing hole doesn't matter.
 * Eighteen is complete; nine or fewer is a round of its own, with its own handicap (handicapView).
 */
function wholeRound(holes: { hole_number: number; stroke_index: number | null }[]): { hole_number: number; stroke_index: number | null }[] {
  if (holes.length < 10 || holes.length > 17) return holes;
  const have = new Set(holes.map((h) => h.hole_number));
  if (have.size !== holes.length || holes.some((h) => !Number.isInteger(h.hole_number) || h.hole_number < 1 || h.hole_number > 18)) return holes;
  const used = new Set(holes.map((h) => h.stroke_index)), indexed = holes.every((h) => h.stroke_index != null);
  const free = Array.from({ length: 18 }, (_, i) => i + 1).filter((n) => !used.has(n));
  return [...holes, ...Array.from({ length: 18 }, (_, i) => i + 1).filter((n) => !have.has(n)).map((n) => ({ hole_number: n, stroke_index: indexed ? free.shift() ?? null : null }))];
}

type StrokeHole = { hole_number: number; stroke_index: number | null };
export const allocateStrokes = (holes: StrokeHole[], ch: number | null): Record<number, number> => spreadStrokes(holes, ch, wholeRound(holes));

/** Every stroke on the holes listed, however few. Only the round email's fingerprint calls it by itself: that one must never change (212.150). */
export function spreadStrokes(listed: StrokeHole[], ch: number | null, holes: StrokeHole[] = listed): Record<number, number> {
  const out: Record<number, number> = {};
  for (const h of listed) out[h.hole_number] = 0;
  if (ch == null || listed.length === 0) return out;
  const n = holes.length;
  const ranked = [...holes].sort((a, b) => {
    const sa = a.stroke_index ?? 999, sb = b.stroke_index ?? 999;
    if (sa !== sb) return sa - sb;
    return a.hole_number - b.hole_number;
  });
  // A stroke is indivisible: a hole either carries a dot or it does not. The handicap arrives
  // UNROUNDED — chBasis keeps it exact so the nine-hole halving and the format allowance compose
  // without double rounding — so it is rounded once, here, at the last point in the chain.
  //
  // Without this the loop condition `k < total` makes 10.5 behave as a CEILING and hand out eleven
  // strokes. Not rounding, not truncation, and invisible on screen.
  // Half rounds up, matching the team-handicap and playing-handicap rules elsewhere.
  const total = Math.round(Math.abs(ch));
  const sign = ch >= 0 ? 1 : -1;
  for (let k = 0; k < total; k++) {
    const idx = sign > 0 ? (k % n) : (n - 1 - (k % n));
    const hole = ranked[idx].hole_number;
    if (hole in out) out[hole] += sign;   // a stroke on a hole that wasn't played goes nowhere
  }
  return out;
}

export function stablefordPts(strokes: number | null, par: number, recv: number): number | null {
  if (!strokes) return null;
  return Math.max(0, 2 - ((strokes - recv) - par));
}

export const played = (r: Round) => r.holes.filter((h) => h.strokes != null && h.strokes > 0);
// Collapse accidental duplicate hole rows (same hole_number) into one, preferring a row that
// actually has a score. Safety net so the UI never double-counts if a round somehow holds
// duplicate hole records (e.g. a concurrent double-post from before migrations 0076/0077).
export function dedupeHoles<T extends { hole_number: number; strokes?: number | null }>(holes: T[]): T[] {
  const byNum = new Map<number, T>();
  for (const h of holes) {
    const ex = byNum.get(h.hole_number);
    if (!ex || ((ex.strokes == null || ex.strokes <= 0) && h.strokes != null && h.strokes > 0)) byNum.set(h.hole_number, h);
  }
  return Array.from(byNum.values());
}
// A "gross-only" round has a recorded total but no per-hole detail.
export const isGrossOnly = (r: Round) => played(r).length === 0 && r.gross_score != null;
export const hasHoleDetail = (r: Round) => played(r).length > 0;
export const strokesOf = (r: Round) => isGrossOnly(r) ? (r.gross_score || 0) : played(r).reduce((s, h) => s + (h.strokes || 0), 0);
export const parOf = (r: Round) => isGrossOnly(r) ? (r.course_par || 0) : played(r).reduce((s, h) => s + h.par, 0);
export const diffOf = (r: Round) => strokesOf(r) - parOf(r);
export const puttsOf = (r: Round) => played(r).reduce((s, h) => s + (h.putts || 0), 0);
/**
 * 212.148 (owner, Dec 12) — THE hole-stats rule, mirrored by the holes trigger normalize_hole_stats (0246):
 * a hole has stats recorded once it has putts, a fairway result, a penalty or a greenside bunker. On such a hole an
 * untouched Sand/Pen means none (0 / no bunker); on a hole with no stats they are unknown (null), never zero.
 */
export const holeStatsRecorded = (h: Pick<Hole, "putts" | "fairway" | "penalties" | "sand">) =>
  h.putts != null || h.fairway != null || (h.penalties ?? 0) > 0 || !!h.sand;
/** Penalties on a hole under the rule: the number, 0 when stats are recorded and none was entered, else null. */
export const holePenalties = (h: Pick<Hole, "putts" | "fairway" | "penalties" | "sand">): number | null =>
  holeStatsRecorded(h) ? (h.penalties ?? 0) : null;
export const pensOf = (r: Round) => played(r).reduce((s, h) => s + (h.penalties || 0), 0);
export const ptsOf = (r: Round) =>
  played(r).reduce((s, h) => s + (stablefordPts(h.strokes, h.par, h.recv || 0) || 0), 0);

// When a round has missing hole-by-hole scores, Stableford cannot be exact.
// This estimate keeps dashboards useful:
// - Gross-only rounds: estimate points from total gross score, par, and course handicap.
//   A net-par round estimates to 36 points for 18 holes.
// - Partial hole detail: the points actually scored, on the holes played (212.217, owner Dec 31: "yes 22 pts, 12 holes is the way to go").
//   It added 2 points for every hole not played, so the same golf read "33 est pts" as a solo round and "22 pts" from a game.
// How many holes a round represents. Hole-by-hole rounds know it directly; a
// gross-only round stores no hole rows, so we infer from course par — a 9-hole
// course tops out around par 40 and an 18-hole course starts around par 54, so
// 50 cleanly separates them.
export function roundHoleCount(r: Round): number {
  const detail = played(r);
  if (detail.length) return detail.length;
  if (r.holes?.length) return r.holes.length;
  if (r.course_par != null && r.course_par <= 50) return 9;
  return 18;
}

/** 212.217: how many holes the round was OF. A round posted from an 18-hole game that stopped after 12 has 12 rows, a solo one 18: both are "12/18". */
export const holesOf = (r: Round): number => {
  const rows = r.holes?.length || 0;
  return rows >= 18 || r.course_par == null || r.course_par <= 50 ? rows : 18;
};

// We only show an estimated Stableford for rounds that represent a full 18.
// Hole-by-hole rounds always qualify; a 9-hole gross-only total is too thin to
// estimate comparably, so callers should show "—" instead of a misleading number.
export function stablefordEstimable(r: Round): boolean {
  if (!isGrossOnly(r)) return true;
  return roundHoleCount(r) >= 18;
}

export function estimatedStablefordPts(r: Round): number {
  let ch = r.course_handicap;
  if (ch == null && r.handicap_index != null && r.rating != null && r.slope != null && r.course_par != null) {
    ch = roundCourseHandicap(r.handicap_index, r.slope, r.rating, r.course_par);
  }

  if (isGrossOnly(r) && r.gross_score != null && r.course_par != null) {
    // course_par and course_handicap already correspond to the round's actual
    // holes, so no scaling is needed — just net the gross to par and compare to
    // the all-net-par baseline of 2 points per hole.
    const holes = roundHoleCount(r);
    const netToPar = r.gross_score - (ch ?? 0) - r.course_par;
    return Math.max(0, Math.round(holes * 2 - netToPar));
  }

  return ptsOf(r);
}

export function hasEstimatedStableford(r: Round): boolean {
  return isGrossOnly(r);
}

export const stablefordDisplay = (r: Round) =>
  !stablefordEstimable(r) ? "—" :
  hasEstimatedStableford(r) ? `${estimatedStablefordPts(r)} est pts` : `${ptsOf(r)} pts`;
export const toParStr = (d: number) => (d === 0 ? "E" : d > 0 ? `+${d}` : `${d}`);
// A plain "YYYY-MM-DD" (a DATE column like played_at) must be read as a LOCAL calendar day.
// new Date("2026-06-17") parses as UTC midnight, which renders as the day before in the Americas.
export const fmtDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

export const isGIR = (h: Hole) =>
  h.strokes != null && h.putts != null && h.strokes - h.putts <= h.par - 2;
export const girStats = (rs: Round[]) => {
  const hs = rs.flatMap(played).filter((h) => h.putts != null);
  return { hit: hs.filter(isGIR).length, total: hs.length };
};
export const firStats = (rs: Round[]) => {
  // A fairway is "attempted" on any par-4+ where a result was recorded. A miss is
  // stored as "left"/"right" (or legacy "miss"); only "hit" counts as a hit. The
  // old denominator excluded left/right, so L/R misses vanished and the % inflated.
  const hs = rs.flatMap(played).filter((h) => h.par >= 4 && h.fairway != null);
  return { hit: hs.filter((h) => h.fairway === "hit").length, total: hs.length };
};
// Scrambling: of the holes where the green was MISSED in regulation, how often
// the player still made par or better. Needs both strokes and putts recorded
// (putts are what let us know whether the green was hit in regulation).
export const scrambleStats = (rs: Round[]) => {
  const hs = rs.flatMap(played).filter((h) => h.strokes != null && h.putts != null);
  const missed = hs.filter((h) => !isGIR(h)); // missed green in regulation
  return { hit: missed.filter((h) => (h.strokes as number) <= h.par).length, total: missed.length };
};
// Sand saves: of the holes flagged as a greenside bunker (sand), how often the
// player still made par or better (got up-and-down).
export const sandSaveStats = (rs: Round[]) => {
  const hs = rs.flatMap(played).filter((h) => !!h.sand && h.strokes != null);
  return { hit: hs.filter((h) => (h.strokes as number) <= h.par).length, total: hs.length };
};
export const pct = (s: { hit: number; total: number }) =>
  s.total ? Math.round((100 * s.hit) / s.total) + "%" : "—";

// "12/18 (66%)" style — fraction plus percentage.
export const fracPct = (s: { hit: number; total: number }) =>
  s.total ? `${s.hit}/${s.total} (${Math.round((100 * s.hit) / s.total)}%)` : "—";

/** Shared gross/net category; zero or negative NET scores remain real scoring outcomes. */
export function scoringCategory(strokes: number, par: number): "eagle" | "birdie" | "par" | "bogey" | "double" {
  const d = strokes - par;
  return d <= -2 ? "eagle" : d === -1 ? "birdie" : d === 0 ? "par" : d === 1 ? "bogey" : "double";
}

export function holeBuckets(rounds: Round[]) {
  const b = { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 };
  rounds.forEach((r) =>
    played(r).forEach((h) => {
      b[scoringCategory(h.strokes || 0, h.par)]++;
    })
  );
  return b;
}

// Stableford points for each six-hole segment: holes 1-6, 7-12, 13-18.
// Returns [first, middle, last] — used to score the classic "three sixes" game.
export function stablefordBySix(holes: Hole[]): [number, number, number] {
  const seg = (from: number, to: number) =>
    holes.slice(from, to).reduce((s, h) => s + (stablefordPts(h.strokes, h.par, h.recv || 0) || 0), 0);
  return [seg(0, 6), seg(6, 12), seg(12, 18)];
}

// Net strokes per six-hole segment (for stroke-play segments — lowest wins).
export function netBySix(holes: Hole[]): [number, number, number] {
  const seg = (from: number, to: number) =>
    holes.slice(from, to).reduce((s, h) => s + (h.strokes && h.strokes > 0 ? h.strokes - (h.recv || 0) : 0), 0);
  return [seg(0, 6), seg(6, 12), seg(12, 18)];
}

// ---------------- Singles match play ----------------
// Relative allowance: the lower course handicap plays off scratch; the opponent
// receives the difference in strokes, allocated by stroke index.
// 212.143: `closed` — the game has ended, so a hole is decided even with a score missing (resultHoles)
export type MatchHoleMeta = { n: number; par: number; si: number | null; closed?: boolean; pos?: number };

/**
 * 212.149 (owner, Dec 12 — production game 795575 started on 10): PLAY ORDER. A hole may carry `pos`, its position in
 * the order the group played (a start on 10 gives hole 10 pos 0 … hole 9 pos 17). Every order-dependent loop — the running
 * match lead, the close-out, skins carry-overs, the "played through" span — walks holes by `pos`; with no `pos` the order
 * is the hole order, exactly as before. Totals, nines and sixes never read `pos` (owner: segments stay by hole number).
 * The start hole comes from the server (game_players.start_hole, migration 0247 — lib/start-hole.ts is the same rule).
 */
export function withPlayStart<H extends { n: number }>(holes: H[], startHole: number | null | undefined): (H & { pos?: number })[] {
  const k = startHole == null ? -1 : holes.findIndex((h) => h.n === startHole);
  if (k < 0) return holes;   // unknown: hole order. 212.212: a start on the card's first hole is known too, so a hole nobody in the match scored there still counts
  return holes.map((h, i) => ({ ...h, pos: (i - k + holes.length) % holes.length }));
}
/** 212.149: the round clock's finish — every hole of the card has a score (hole 18 is only the last hole when the group
 *  started on 1; game 795575 started on 10 and its clock stopped at the turn). */
export function cardComplete(scores: (number | null | undefined)[], n: number): boolean {
  if (n <= 0) return false;
  for (let i = 0; i < n; i++) { const v = scores[i]; if (v == null || v <= 0) return false; }
  return true;
}
/** 212.149: the round clock stops when the card is complete OR the group's last hole as played (the one before its start
 *  hole: 18 from a start on 1, 9 from a start on 10) is scored — a picked-up hole mustn't keep the clock running. With
 *  no known start, only a complete card stops it (hole 18 isn't the last hole for a group that started on 10). */
export function roundFinished(scores: (number | null | undefined)[], holes: { n: number }[], startHole?: number | null): boolean {
  const n = holes.length;
  if (cardComplete(scores, n)) return true;
  const k = startHole == null ? -1 : holes.findIndex((h) => h.n === startHole);
  if (k < 0) return false;
  const v = scores[(k - 1 + n) % n];
  return v != null && v > 0;
}
/** Hole indices in play order (`pos`, else hole order). */
export function playOrder(holes: { pos?: number }[]): number[] {
  const idx = holes.map((_, i) => i);
  return holes.some((h) => h.pos != null) ? idx.sort((a, b) => (holes[a].pos ?? a) - (holes[b].pos ?? b)) : idx;
}
/** `holes.map` walked in play order — each result stays at its hole's index, so running totals follow play. */
export function mapInPlayOrder<H extends { pos?: number }, T>(holes: H[], fn: (h: H, i: number) => T): T[] {
  const out = new Array<T>(holes.length);
  for (const i of playOrder(holes)) out[i] = fn(holes[i], i);
  return out;
}
/** 212.149: a match's per-hole rows listed in play order; with `thru`, only up to the hole that decided it (counted by
 *  holes both sides played, so a skipped hole doesn't shift the cut). */
export function rowsInPlayOrder<T extends { r: number | null }>(rows: T[], holes: { pos?: number }[], thru?: number): T[] {
  const seq = playOrder(holes).map((i) => rows[i]).filter((x): x is T => x != null);
  if (thru == null) return seq;
  let seen = 0;
  const k = seq.findIndex((x) => x.r != null && ++seen === thru);
  return k < 0 ? seq : seq.slice(0, k + 1);
}
/** The start hole a set of players share (game_players.start_hole), or null when unknown or different. */
export function sharedStartHole(players: readonly unknown[]): number | null {
  const s = players.map((p) => (p as { start_hole?: number | null } | null | undefined)?.start_hole ?? null);
  return s.length && s[0] != null && s.every((x) => x === s[0]) ? s[0] : null;
}

/**
 * 212.143 (owner, Dec 2: "If the organizer still ends it then that hole is lost to the team that didn't enter the
 * scores"): ONE rule for a hole in every match format. Both sides' values in → the lower wins (1 = A, -1 = B, 0 halved).
 * A value missing while the game is live → null (the hole stays open, and the card flags it). Once the game has ended
 * (`closed`) → the side with no score loses the hole; neither side scored → halved.
 */
export function holeOutcome(a: number | null | undefined, b: number | null | undefined, closed?: boolean): number | null {
  if (a != null && b != null) return a < b ? 1 : b < a ? -1 : 0;
  if (!closed) return null;
  return a == null && b == null ? 0 : a == null ? -1 : 1;
}
/**
 * 212.143 (cold review): the holes a group or match has played THROUGH, in play order — a shotgun start on 10 runs
 * 10..18 then 1..9 — from the start of its run up to the furthest hole anyone scored (`last`). A hole after `last` is
 * still to play: never "missing", never decided by the end-of-game rule. Nothing scored → nothing played.
 */
export function playedThrough(rows: (number | null | undefined)[][], n: number, preferFirst = false, knownStart?: number | null): { through: boolean[]; last: number } {
  const g = Array.from({ length: n }, (_, i) => rows.some((r) => (r?.[i] ?? 0) > 0));
  if (!g.some(Boolean)) return { through: g.map(() => false), last: -1 };
  // 212.212: the last hole is the one before the start hole, not the last on the card
  if (g.every(Boolean)) return { through: g.map(() => true), last: knownStart != null && knownStart > 0 && knownStart < n ? knownStart - 1 : n - 1 };
  // the run starts: a scored hole whose previous hole (in play order) wasn't; the longest run is where play began
  // `preferFirst` (the game has ended): a round that has hole 1 began there — a hole the whole group skipped is then
  // passed, not "a shotgun start on the hole after it" (the same scores read either way; an ended game takes hole 1)
  let start = -1, best = -1;
  // 212.149: the server knows where the group started (an index here) — that wins over any guess
  if (knownStart != null && knownStart >= 0 && knownStart < n) start = knownStart;
  // …unless the "gap" is a stretch of 4+ holes: that is a shotgun group that ended early (15–18, 1–3), not a skip
  let gap = 0, run = 0; const lastG = g.lastIndexOf(true);
  for (let i = 0; i <= lastG; i++) { run = g[i] ? 0 : run + 1; gap = Math.max(gap, run); }
  if (start >= 0) { /* known */ }
  else if (preferFirst && g[0] && gap <= 3) start = 0;
  else for (let i = 0; i < n; i++) {
    if (!g[i] || g[(i - 1 + n) % n]) continue;
    let len = 0; while (len < n && g[(i + len) % n]) len++;
    if (len > best) { best = len; start = i; }
  }
  let reach = 0;
  for (let k = 0; k < n; k++) if (g[(start + k) % n]) reach = k;
  const through = g.map(() => false);
  for (let k = 0; k <= reach; k++) through[(start + k) % n] = true;
  return { through, last: (start + reach) % n };
}
/** 212.143: which holes the end-of-game rule may decide for one match — closed (the game has ended) AND played through
 *  by the match (a game ended early leaves the unplayed holes unplayed). A side that never scored at all (a no-show)
 *  means the match never happened: nothing is decided for it. */
export function closedMask(holes: { closed?: boolean }[], sideA: (number | null | undefined)[][], sideB: (number | null | undefined)[][]): boolean[] {
  const none = holes.map(() => false);
  if (!holes.some((h) => h.closed)) return none;
  const any = (rows: (number | null | undefined)[][]) => rows.some((r) => (r || []).some((v) => (v ?? 0) > 0));
  if (!any(sideA) || !any(sideB)) return none;
  const order = playOrder(holes as { pos?: number }[]);
  const known = (holes as { pos?: number }[]).some((h) => h.pos != null) ? order[0] : null;
  const { through } = playedThrough([...sideA, ...sideB], holes.length, true, known);
  return holes.map((h, i) => !!h.closed && through[i]);
}
/** 212.143: the holes a game's RESULTS are computed on — each marked closed once the game has ended. */
export function resultHoles<H extends { n: number; par: number; si?: number | null }>(
  game: { status?: string | null; holes_meta?: H[] | null },
  // 212.149: the players of THIS match/contest — their shared start hole puts the holes in play order (none → hole order)
  players?: readonly unknown[],
  /** 212.198: everyone in the game — a match between two GROUPS is played only over the holes both groups got to */
  field?: readonly unknown[],
): (H & { closed?: boolean; ended?: boolean; pos?: number })[] {
  const hs = withPlayStart((game.holes_meta || []) as H[], players ? sharedStartHole(players) : null);
  if (game.status !== "ended") return hs;
  // 212.198 (owner, Dec 27): group 1 finished and group 2 was rained off after 11 — a match between them (a Colosseum's, or
  // singles across groups) is those 11 holes. Without this the player who stopped lost every hole the other group played on
  // for. Within one group nothing changes: a score left out on a hole the group played still loses it (212.143).
  type P = { tee_group?: number | null; scores?: (number | null)[] | null };
  const groups = [...new Set((players ?? []).map((p) => (p as P | null)?.tee_group).filter((g): g is number => g != null))];
  if (groups.length < 2) return hs.map((h) => ({ ...h, closed: true, ended: true }));
  const reach = groups.map((g) => {
    const inG = (field ?? players!).filter((p) => (p as P | null)?.tee_group === g), start = sharedStartHole(inG);
    return playedThrough(inG.map((p) => (p as P).scores || []), hs.length, true, start == null ? null : hs.findIndex((h) => h.n === start)).through;
  });
  return hs.map((h, i) => ({ ...h, closed: reach.every((r) => r[i]), ended: true }));
}

/** 212.212: the holes of individual skins (the whole field plays for each one): closed, once the game has ended, where every group that played had got to. */
export function skinHoles<H extends { n: number; par: number; si?: number | null }>(game: { status?: string | null; holes_meta?: H[] | null }, field: readonly unknown[], all: readonly unknown[]) {
  const on = field.filter((p) => ((p as { scores?: (number | null)[] | null }).scores || []).some((v) => (v ?? 0) > 0));
  return resultHoles(game, on.length ? on : field, all);
}

/**
 * Strokes received on the hole with stroke index `si`, given a match-play DIFFERENCE.
 *
 * THIS IS A WRAPPER, NOT A THIRD ALGORITHM. It used to carry its own copy of
 * `floor(diff/18) + (si <= diff % 18)` — the same formula as strokesReceived, the same hardcoded
 * 18, and the same failure on a nine: a back nine holds every second index, so a 7.5-stroke
 * difference matched only si <= 7.5 and gave three strokes where eight were owed.
 *
 * `holes` is optional with a 1..18 fallback, exactly as in strokesReceived, so a full round is
 * unchanged by construction. Callers with a hole list must pass it.
 */

/** `{ n, si }` holes in the allocator's shape. Mapped once per call, never per hole. */
const asAllocHoles = (hs: { n?: number | null; si?: number | null }[]) =>
  hs.map((h, i) => ({ hole_number: h.n ?? i + 1, stroke_index: h.si ?? null }));

export function matchStrokesFor(
  diff: number,
  si: number | null,
  holes?: { hole_number: number; stroke_index: number | null }[] | null,
): number {
  if (si == null || diff <= 0) return 0;
  // A fractional difference is whole strokes plus at most a half. The whole strokes allocate
  // exactly as always; the half goes on the NEXT ranked stroke index after them — the next one
  // PRESENT on the holes being played, so a back nine runs SI 2, 4, 6 rather than 1, 2, 3.
  const whole = Math.floor(diff + 1e-9);
  const half = diff - whole > 1e-9;
  const base = strokesReceived(si, whole, holes);
  if (!half) return base;
  const list = holes && holes.length
    ? holes
    : Array.from({ length: 18 }, (_, i) => ({ hole_number: i + 1, stroke_index: i + 1 }));
  const ranked = list
    .filter((h) => h.stroke_index != null)
    .slice()
    .sort((x, y) => (x.stroke_index as number) - (y.stroke_index as number));
  // Holes already carrying a full stroke are skipped; the half lands on the first that does not.
  const target = ranked[whole % ranked.length];
  return base + (target && target.stroke_index === si ? 0.5 : 0);
}

// Playing handicap after a match-play allowance (e.g. 85% for four-ball). WHS
// applies the % to each player's course handicap, then strokes come from the
// difference. allowancePct defaults to 100 (full handicap) = no change.
export const applyAllowance = (ch: number | null | undefined, allowancePct: number = 100) =>
  Math.round(exactly(((ch ?? 0) * (allowancePct ?? 100)) / 100));

/**
 * How a match's handicap DIFFERENCE is resolved.
 *
 *   "whole" — the Rules of Handicapping order, and the default: each side's Playing Handicap is
 *             rounded to a whole number first (Rule 6.2a, .5 upwards), then subtracted. The
 *             difference is therefore always whole and a half stroke cannot arise.
 *   "half"  — a house option. The allowance is applied UNROUNDED to both sides, the difference is
 *             taken, and only THAT is rounded — to the nearest 0.5. Rounding the difference rather
 *             than each side is what keeps it to a clean half: leaving it unrounded at 85% gives
 *             figures like 5.95, not 1.5.
 *
 * A half stroke can only ever turn a halved hole into a win. It cannot change any other outcome,
 * which is why it is a more exact expression of "one and a half strokes better" than rounding up.
 */
export type HandicapRounding = "whole" | "half";

/** Allowance applied WITHOUT rounding — the input to a half-stroke difference. */
export const applyAllowanceExact = (ch: number | null | undefined, allowancePct: number = 100) =>
  ((ch ?? 0) * (allowancePct ?? 100)) / 100;

const toNearestHalf = (n: number) => Math.round(n * 2) / 2;

// Given two players' course handicaps, returns the per-player match allowance.
export function matchAllowance(
  chA: number | null,
  chB: number | null,
  allowancePct: number = 100,
  rounding: HandicapRounding = "whole",
): { a: number; b: number } {
  if (rounding === "half") {
    // ADDITIVE, not a different rounding philosophy. The Rules' whole-stroke answer is kept exactly
    // as it is, and a half is added only when the EXACT difference justifies one.
    //
    // The obvious alternative — round the difference instead of each side — was built first and the
    // simulation rejected it: measured over 200,000 pairs it moved 4.6% of matches by a FULL stroke
    // with no half involved at all, because course handicaps are exact to several decimals (index 14
    // off 134/70.4 is 15.0018, not 15). That is a different method, not extra precision, and it would
    // have changed ordinary singles matches rather than the alternate-shot case this exists for.
    const base = matchAllowance(chA, chB, allowancePct, "whole");
    const exact = Math.abs(applyAllowanceExact(chA, allowancePct) - applyAllowanceExact(chB, allowancePct));
    const whole = Math.max(base.a, base.b);
    // Add the half only when the exact difference is at least a half beyond the Rules figure, and
    // never enough to have been a full stroke — that case already rounded up.
    const add = exact - whole >= 0.5 - 1e-9 && exact - whole < 1 - 1e-9 ? 0.5 : 0;
    if (!add) return base;
    return base.a >= base.b ? { a: base.a + add, b: 0 } : { a: 0, b: base.b + add };
  }
  const A = applyAllowance(chA, allowancePct), B = applyAllowance(chB, allowancePct);
  const low = Math.min(A, B);
  return { a: A - low, b: B - low };
}

// Compute the match status from each player's gross scores.
// Returns holes played, A's lead (positive = A up), and a settled result string.
// Per-hole running match lead from player A's perspective.
// Returns an array aligned to holes: cumulative lead after each *played* hole
// (positive = A up, negative = A down, 0 = all square), or null for holes not yet played by both.
export function matchProgress(
  holes: MatchHoleMeta[],
  grossA: (number | null)[],
  grossB: (number | null)[],
  chA: number | null,
  chB: number | null,
  allowancePct: number = 100
): (number | null)[] {
  const allow = matchAllowance(chA, chB, allowancePct);
  let lead = 0;
  const ah = asAllocHoles(holes);
  const closed = closedMask(holes, [grossA], [grossB]);
  return mapInPlayOrder(holes, (h, i) => {   // 212.149: the lead runs in play order
    const ga = grossA[i], gb = grossB[i];
    const netA = ga != null && ga > 0 ? ga - matchStrokesFor(allow.a, h.si, ah) : null;
    const netB = gb != null && gb > 0 ? gb - matchStrokesFor(allow.b, h.si, ah) : null;
    const r = holeOutcome(netA, netB, closed[i]);   // 212.143: a missing score loses the hole once the game has ended
    if (r == null) return null;
    lead += r;
    return lead;
  });
}

// Short label for a running lead from the scorer's perspective.
export function matchLeadLabel(lead: number | null): string {
  if (lead == null) return "";
  if (lead === 0) return "AS";
  return `${Math.abs(lead)}${lead > 0 ? "UP" : "DN"}`;
}

export type MatchCloseoutStatus = {
  thru: number;
  lead: number;
  result: string;
  decided: boolean;
  /** 212.198: the game ended before this match had MIN_MATCH_HOLES holes (or before it was played at all) — nobody wins,
   *  nothing is halved, and a Cup takes its points out of the total. thru and lead read 0, so no tally can count it. */
  noResult?: boolean;
  /** 212.198: with noResult, how many holes had been played */
  holesPlayed?: number;
};
/** 212.198 (owner, Dec 27: "you need a minimum of 9 holes to count the results of an unfinished match"): once the game has
 *  ENDED, a match with this many holes played counts as it stands; fewer has no result. A shorter game needs all of its
 *  holes (or a lead that can't be caught), as lib/round-rules isValidRound. */
export const MIN_MATCH_HOLES = 9;
/** Whether these holes belong to a game that has ended (resultHoles marks them). */
export const holesClosed = (holes: readonly unknown[]): boolean => holes.some((h) => { const x = h as { closed?: boolean; ended?: boolean } | null; return !!(x?.ended || x?.closed); });
/** "Not started", or for a match the end of the game left without a result "No result · 7 holes". */
export const unplayedLabel = (st: { noResult?: boolean; holesPlayed?: number }): string =>
  !st.noResult ? "Not started" : st.holesPlayed ? `No result · ${st.holesPlayed} hole${st.holesPlayed === 1 ? "" : "s"}` : "No result";

// Resolve a running match at the instant it becomes mathematically final. Scores
// entered after that point remain stored for the round, but cannot rewrite the
// match margin (for example, 5 & 3 must never later render as 2 UP or 8 DN).
export function matchCloseoutStatus(
  progress: (number | null)[],
  holeCount: number = progress.length,
  // 212.149: hole indices in play order (playOrder(holes)) — the margin freezes at the hole that decided it AS PLAYED
  order?: number[],
  // 212.198: the game has ended — a match short of its last hole is settled as it stands (9+ holes) or has no result
  closed = false,
): MatchCloseoutStatus {
  const played = (order ? order.map((i) => progress[i]) : progress).filter((lead): lead is number => lead != null);
  if (!played.length) return closed ? { thru: 0, lead: 0, result: "", decided: false, noResult: true, holesPlayed: 0 } : { thru: 0, lead: 0, result: "", decided: false };
  for (let i = 0; i < played.length; i++) {
    const thru = i + 1;
    const lead = played[i];
    const remaining = holeCount - thru;
    if (remaining > 0 && Math.abs(lead) > remaining) {
      return { thru, lead, result: `${Math.abs(lead)} & ${remaining}`, decided: true };
    }
  }
  const thru = played.length;
  const lead = played[played.length - 1];
  if (closed && thru < Math.min(MIN_MATCH_HOLES, holeCount)) return { thru: 0, lead: 0, result: "", decided: false, noResult: true, holesPlayed: thru };
  return thru === holeCount || closed
    ? { thru, lead, result: lead === 0 ? "Halved" : `${Math.abs(lead)} UP`, decided: true }
    : { thru, lead, result: "", decided: false };
}

export function matchStatus(
  holes: MatchHoleMeta[],
  grossA: (number | null)[],
  grossB: (number | null)[],
  chA: number | null,
  chB: number | null,
  allowancePct: number = 100
): { thru: number; lead: number; aWins: number; bWins: number; halves: number; result: string; decided: boolean; noResult?: boolean; holesPlayed?: number } {
  const allow = matchAllowance(chA, chB, allowancePct);
  let aWins = 0, bWins = 0, halves = 0;
  holes.forEach((h, i) => {
    const ga = grossA[i], gb = grossB[i];
    if (ga == null || gb == null || ga <= 0 || gb <= 0) return;
    const ah = asAllocHoles(holes);
    const netA = ga - matchStrokesFor(allow.a, h.si, ah);
    const netB = gb - matchStrokesFor(allow.b, h.si, ah);
    if (netA < netB) aWins++;
    else if (netB < netA) bWins++;
    else halves++;
  });
  // thru/lead/result come from the ONE close-out rule, so a decided match freezes at its margin:
  // 5 & 3 stays 5 & 3 even if the remaining holes are scored. Before 184.1 this counted every played
  // hole, so the in-game card showed "8 UP" on a match won 5 & 3 at the 6th (staging 571157).
  // aWins/bWins/halves stay full-round counts — they are hole statistics, not match state.
  const c = matchCloseoutStatus(
    matchProgress(holes, grossA, grossB, chA, chB, allowancePct),
    holes.length,
    playOrder(holes),
    holesClosed(holes),
  );
  return { ...c, aWins, bWins, halves };
}

// ---------------- Dashboard analytics ----------------
// Average strokes by par (3/4/5), across all completed holes in the given rounds.
export function avgByPar(rounds: Round[]): { par3: number | null; par4: number | null; par5: number | null } {
  const buckets: Record<number, number[]> = { 3: [], 4: [], 5: [] };
  rounds.forEach((r) =>
    played(r).forEach((h) => {
      if (buckets[h.par] && h.strokes != null) buckets[h.par].push(h.strokes);
    })
  );
  const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  return { par3: avg(buckets[3]), par4: avg(buckets[4]), par5: avg(buckets[5]) };
}

// Net double bogey cap for a hole: par + 2 + strokes received on that hole.
export function adjustedHoleScore(h: Hole): number | null {
  if (h.strokes == null || h.strokes <= 0) return null;
  const cap = h.par + 2 + (h.recv || 0);
  return Math.min(h.strokes, cap);
}

// WHS-style score differential for one round (needs full 18 with rating & slope):
//   (113 / slope) * (adjusted gross - course rating)
export function adjustedGross(r: Round): number | null {
  if (r.rating == null || r.slope == null) return null;
  // Gross-only round: the recorded total is the adjusted gross (no per-hole cap available).
  if (isGrossOnly(r)) return r.gross_score ?? null;
  const holes = played(r);
  if (holes.length < 9) return null; // WHS: at least 9 holes played to be acceptable
  let adjusted = 0;
  for (const h of holes) {
    const a = adjustedHoleScore(h);
    if (a == null) return null;
    adjusted += a;
  }
  // 9-17 holes: only what was played. The holes not played are added in differentialParts, never here.
  return adjusted;
}

/**
 * The holes not played of a round of 10 to 17, as a TYPICAL FINISH (212.214, owner, Dec 31: "typical round played is 3 strokes worse than your handicap -
 * so 3/18 or 1/6th of a stroke over your handicap for a hole not played"): their par, plus (course handicap + 3) / 18 a hole. GHIN has used an expected
 * score since 2024 too, but the USGA doesn't publish its figures, so this is BNN's estimate and says so on screen. It moves the differential and the index
 * only, never a game, and it doesn't look at how the holes played went.
 */
export const TYPICAL_OVER_HANDICAP = 3;
export type TypicalFinish = { holes: number[]; par: number; handicap: number; over: number };
export function typicalFinish(r: Round): TypicalFinish | null {
  const p = played(r), ch = r.course_handicap ?? courseHandicap(r.handicap_index as number, r.slope as number, r.rating as number, r.course_par as number);
  if (p.length < 10 || p.length > 17 || r.course_par == null || ch == null || !Number.isFinite(ch)) return null;
  const have = new Set(p.map((h) => h.hole_number)), holes = Array.from({ length: 18 }, (_, i) => i + 1).filter((n) => !have.has(n));
  const par = r.course_par - p.reduce((s, h) => s + h.par, 0);
  if (par < 0) return null;   // the card and the course don't agree: not counted
  return { holes, par, handicap: ch, over: ((ch + TYPICAL_OVER_HANDICAP) * (18 - p.length)) / 18 };
}

/** "+3.7", "−0.2", "0": strokes, a tenth at most. */
export const signed = (x: number, places = 1): string => { const v = Number(Math.abs(x).toFixed(places)); return v === 0 ? "0" : `${x < 0 ? "−" : "+"}${v.toFixed(places)}`; };
export const overPar = (x: number): string => { const v = Number(Math.abs(x).toFixed(1)); return v === 0 ? "level par" : `${v} ${x < 0 ? "under" : "over"} par`; };

/** A round's Score Differential in the parts it is made of (every screen that explains it shows exactly these). `finish`: 10 to 17 holes. `expected`: a
 *  nine, whose other nine is half of a typical round (expectedNineDifferential).
 *  `total` is to a tenth, a half going up (so -1.55 is -1.5), as GHIN has it BEFORE the best ones are averaged (Rules of Handicapping 5.1; owner, Dec 31: "match
 *  GHIN"). A nine is rounded once, after its other nine is added (5.1b). Every screen, the index and the trends use this one number. */
export type DifferentialParts = { adjusted: number; rating: number; slope: number; played: number; finish: TypicalFinish | null; score: number; raw: number; expected: number; index: number | null; total: number };
export function differentialParts(round: Round): DifferentialParts | null {
  const r = handicapView(round), adjusted = adjustedGross(r), n = roundHoleCount(r), index = r.handicap_index ?? null;   // 212.213: nine holes of an eighteen are read on the nine's rating
  if (adjusted == null || r.rating == null || r.slope == null) return null;
  if (n === 9 && !ratedForNine(r.rating)) return null;   // nine holes are never set against an 18-hole rating
  const short = n > 9 && n < 18 && !isGrossOnly(r), finish = short ? typicalFinish(r) : null, expected = n === 9 ? expectedNineDifferential(index) : 0;
  if ((short && !finish) || expected == null) return null;
  // The stored rating ALREADY matches the holes played: never halved here (migration 0139 halves at write time).
  const score = adjusted + (finish ? finish.par + finish.over : 0), raw = (113 / r.slope) * (score - r.rating);
  return { adjusted, rating: Number(r.rating), slope: r.slope, played: n, finish, score, raw, expected, index, total: toTenth(raw + expected) };
}
export const roundDifferential = (round: Round): number | null => differentialParts(round)?.total ?? null;

// For a 10-17 hole round that counts toward the handicap, what the UI says about the holes not played.
// Returns null for full 18s, gross-only rounds, or rounds too short to count. `missing` lists
// the unplayed hole numbers (1-18 minus the holes that have a score).
export function partialHandicapInfo(r: Round): { played: number; filled: number; missing: number[] } | null {
  if (isGrossOnly(r)) return null;
  const p = played(r);
  const n = p.length;
  if (n < 10 || n >= 18) return null;   // 212.213: nine holes are a nine-hole round, with nothing filled in
  if (roundDifferential(r) == null) return null; // only when it actually forms a differential
  const missing = typicalFinish(r)?.holes ?? [];
  return { played: n, filled: 18 - n, missing };
}

// ---------------- Running handicap index (WHS) ----------------
// WHS uses the best N of your most recent 20 differentials, where N and any
// adjustment depend on how many scores you have. Below ~3 rounds there's no
// official index yet. This is a faithful approximation of the WHS table.
const WHS_TABLE: { upTo: number; best: number; adj: number }[] = [
  { upTo: 3, best: 1, adj: -2.0 },
  { upTo: 4, best: 1, adj: -1.0 },
  { upTo: 5, best: 1, adj: 0 },
  { upTo: 6, best: 2, adj: -1.0 },
  { upTo: 8, best: 2, adj: 0 },
  { upTo: 11, best: 3, adj: 0 },
  { upTo: 14, best: 4, adj: 0 },
  { upTo: 16, best: 5, adj: 0 },
  { upTo: 18, best: 6, adj: 0 },
  { upTo: 19, best: 7, adj: 0 },
  { upTo: 20, best: 8, adj: 0 },
];

// The exact set of rounds that feed the handicap/differential views — any round with
// hole detail OR a gross-only total. Dashboard and Profile MUST share this so their
// index can never diverge from each other.
export function handicapRounds(rounds: Round[]): Round[] {
  return rounds.filter((r) => played(r).length > 0 || isGrossOnly(r));
}

/** To a tenth, a half going up. 212.217: an average of exactly 5.65 is stored a hair under it, and read 5.6. */
const toTenth = (x: number): number => Math.round(Number((x * 10).toFixed(6))) / 10;
// rounds should be newest-first or any order; we sort by date inside.
export function runningHandicap(rounds: Round[]): { index: number | null; used: number; total: number; usedDiffs: number[]; allDiffs: number[]; adj: number; recentDetail: { d: number; used: boolean }[] } {
  // Collect valid 18-hole differentials, most recent first.
  const withDiff = rounds
    .map((r) => ({ d: roundDifferential(r), date: r.played_at }))
    .filter((x): x is { d: number; date: string } => x.d != null)
    .sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const total = withDiff.length;
  if (total < 3) return { index: null, used: 0, total, usedDiffs: [], allDiffs: withDiff.map((x) => x.d), adj: 0, recentDetail: withDiff.slice(0, 20).map((x) => ({ d: x.d, used: false })) };

  const recentObjs = withDiff.slice(0, 20);            // {d, date}, most recent first
  const recent = recentObjs.map((x) => x.d);
  const row = WHS_TABLE.find((t) => recent.length <= t.upTo) || WHS_TABLE[WHS_TABLE.length - 1];
  const best = [...recent].sort((a, b) => a - b).slice(0, row.best);
  const avg = best.reduce((s, x) => s + x, 0) / best.length;
  // Index is rounded to one decimal; the table adjustment nudges small samples.
  const index = toTenth(avg + row.adj);
  // Mark which of the recent (newest-first) differentials are the best-N actually counted.
  // Rank by value, tie-break by recency-index, so exactly row.best are flagged (matches `best`).
  const rank = recentObjs.map((o, i) => ({ i, d: o.d })).sort((a, b) => a.d - b.d || a.i - b.i);
  const usedSet = new Set(rank.slice(0, row.best).map((o) => o.i));
  const recentDetail = recentObjs.map((o, i) => ({ d: o.d, used: usedSet.has(i) }));
  return { index, used: row.best, total, usedDiffs: best, allDiffs: recent, adj: row.adj, recentDetail };
}

// Preview what your NEXT posted round does, once you already have more than 20 acceptable rounds: posting
// another rolls the OLDEST of the current 20 out of the window. `rollOff` is that oldest round; `threshold`
// is the differential the next round must beat (be under) to make the counting best 8; `indexIfHigher` is
// the index if the next round's differential lands at/above the threshold (i.e. the best 8 of the 19 that
// stay — which can already differ from `current` if the round rolling off was one of the counting 8).
// Returns null at 20 or fewer acceptable rounds (nothing rolls off yet).
export function nextRoundOutlook(rounds: Round[]): { rollOff: Round; threshold: number; indexIfHigher: number; current: number } | null {
  const hcp = runningHandicap(handicapRounds(rounds));
  if (hcp.total <= 20 || hcp.index == null) return null;
  const window20 = handicapRounds(rounds)
    .filter((r) => roundDifferential(r) != null)
    .sort((a, b) => +new Date(b.played_at) - +new Date(a.played_at))
    .slice(0, 20);
  if (window20.length < 20) return null;
  const rollOff = window20[window20.length - 1]; // oldest of the current 20
  const carried = window20.slice(0, 19).map((r) => roundDifferential(r) as number).sort((a, b) => a - b);
  if (carried.length < 8) return null;
  const threshold = carried[7]; // 8th lowest of the 19 that stay
  const indexIfHigher = toTenth(carried.slice(0, 8).reduce((s, x) => s + x, 0) / 8);
  return { rollOff, threshold, indexIfHigher, current: hcp.index };
}

// Average number of three-or-more-putt holes per round (only counts rounds with putts recorded).
export function threePuttsPerRound(rounds: Round[]): number | null {
  const withPutts = rounds.filter((r) => played(r).length === 18 && played(r).every((h) => Number.isInteger(h.putts) && h.putts! >= 0));
  if (!withPutts.length) return null;
  const total = withPutts.reduce((s, r) => s + played(r).filter((h) => (h.putts || 0) >= 3).length, 0);
  return total / withPutts.length;
}

// Validate that a course's stroke indexes are a clean set of 1..N with no dupes/gaps.
// Returns an error string if invalid, or null if OK.
export function validateStrokeIndexes(holes: { n: number; si: number | null }[]): string | null {
  const n = holes.length;
  if (n === 0) return "This course has no holes.";
  const sis = holes.map((h) => h.si);
  if (sis.some((s) => s == null)) return "Every hole needs a stroke index (1–" + n + ").";
  const nums = sis as number[];
  const seen = new Set<number>();
  for (const s of nums) {
    if (s < 1 || s > n) return `Stroke index ${s} is out of range (must be 1–${n}).`;
    if (seen.has(s)) return `Stroke index ${s} is used more than once — each must be unique (1–${n}).`;
    seen.add(s);
  }
  // Confirm full coverage 1..n
  for (let i = 1; i <= n; i++) if (!seen.has(i)) return `Stroke index ${i} is missing — indexes must be 1–${n} with none skipped.`;
  return null;
}

// ---------------- Four-ball (better net ball) match play ----------------
// Two pairs play a hole; each team's hole score is the BETTER (lowest) net of its
// two players. The lower team net wins the hole. Strokes are allocated relative to
// the lowest course handicap among the four players (that player plays off scratch;
// the others get the full difference by stroke index).

export type FourballMember = { id: string; gross: (number | null)[]; ch: number | null; noShow?: boolean };

// Net score per player per hole, strokes relative to the lowest CH among the group.
function fourballNets(holes: MatchHoleMeta[], members: FourballMember[], allowancePct: number = 100): Record<string, (number | null)[]> {
  // The low-handicap reference excludes no-shows so they don't drag the basis.
  const adj = (ch: number | null) => applyAllowance(ch, allowancePct);
  const active = members.filter((m) => !m.noShow);
  const low = Math.min(...(active.length ? active : members).map((m) => adj(m.ch)));
  const out: Record<string, (number | null)[]> = {};
  for (const m of members) {
    const diff = adj(m.ch) - low;
    out[m.id] = holes.map((h, i) => {
      const g = m.gross[i];
      const played = g != null && g > 0;
      if (m.noShow) {
        // A flagged player keeps the real net on holes they actually played, and
        // takes net double bogey (par + 2) on holes they didn't. This handles a
        // mid-round departure: holes 1–8 count as played, 9–18 become net dbl bogey.
        return played ? g - matchStrokesFor(diff, h.si, asAllocHoles(holes)) : h.par + 2;
      }
      if (!played) return null;
      return g - matchStrokesFor(diff, h.si, asAllocHoles(holes));
    });
  }
  return out;
}

// Running lead from pair A's perspective after each hole (positive = A up).
// A hole counts once BOTH teams have at least one net score on it.
export function fourballProgress(
  holes: MatchHoleMeta[],
  members: FourballMember[],
  aIds: string[],
  bIds: string[],
  allowancePct: number = 100,
  mode: "best_ball" | "aggregate" = "best_ball",
): (number | null)[] {
  const nets = fourballNets(holes, members, allowancePct);
  // Aggregate ("shootout") only applies with two full sides; a short-handed
  // side falls back to best-ball (one ball can't fairly face two).
  const useAgg = mode === "aggregate" && aIds.length >= 2 && bIds.length >= 2;
  const grossOf = (ids: string[]) => ids.map((id) => members.find((m) => m.id === id)?.gross || []);
  const closed = closedMask(holes, grossOf(aIds), grossOf(bIds));
  let lead = 0;
  return mapInPlayOrder(holes, (h, i) => {   // 212.149: play order
    let a: number | null, b: number | null;
    if (useAgg) {
      // Both partners' nets must be in before the hole is decided.
      const aAll = aIds.map((id) => nets[id]?.[i] ?? null);
      const bAll = bIds.map((id) => nets[id]?.[i] ?? null);
      a = aAll.some((n) => n == null) ? null : (aAll as number[]).reduce((acc, n) => acc + n, 0);
      b = bAll.some((n) => n == null) ? null : (bAll as number[]).reduce((acc, n) => acc + n, 0);
    } else {
      const aN = aIds.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
      const bN = bIds.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
      a = aN.length ? Math.min(...aN) : null; b = bN.length ? Math.min(...bN) : null;
    }
    const r = holeOutcome(a, b, closed[i]);   // 212.143
    if (r == null) return null;
    lead += r;
    return lead;
  });
}

// Summary: holes played (both teams), current lead, and a result/status label.
export function fourballStatus(
  holes: MatchHoleMeta[],
  members: FourballMember[],
  aIds: string[],
  bIds: string[],
  allowancePct: number = 100,
  mode: "best_ball" | "aggregate" = "best_ball",
): MatchCloseoutStatus {
  const prog = fourballProgress(holes, members, aIds, bIds, allowancePct, mode);
  // One close-out rule, shared with singles, Trifecta, the Cup tally and the public share page.
  const c = matchCloseoutStatus(prog, holes.length, playOrder(holes), holesClosed(holes));
  const { thru, lead } = c;
  let result = c.result;
  if (thru === 0) result = unplayedLabel(c);
  else if (!result) result = lead === 0 ? "All square" : `${Math.abs(lead)} UP`; // still in progress
  return { ...c, result };
}

// ---------------- Trifecta (2-v-2: two singles + a team point, per hole) ----------------
// Three contests per hole, all net, scored from side A's perspective:
//   - two singles (each A-side player vs an assigned B-side player)
//   - one team point: best-ball (low net of the side) or aggregate (both nets added)
// In a 2-v-1 group the lone player contests a single vs EACH opponent (still two
// singles), and the team leg always uses best-ball — aggregate would pit one ball
// against two. Halved holes split a point (½ each). A contest's hole stays pending
// (null) until the scores it needs are in; under aggregate the team point needs
// BOTH partners' nets. Points: win = 1, halve = ½.

export type TrifectaMode = "best_ball" | "aggregate";

// Per-hole detail for a contest, so the UI can show "how we got there".
// aNet/bNet are the contest-relevant nets (single: the two players; team
// best-ball: each side's counting low net; team aggregate: each side's summed
// net). r = +1 A won, -1 B won, 0 halve, null pending. aRun/bRun = running points.
export type ContestHole = { hole: number; aNet: number | null; bNet: number | null; r: number | null; aRun: number; bRun: number };

export type TrifectaContest = {
  noResult?: boolean; holesPlayed?: number;   // 212.198: see MatchCloseoutStatus
  kind: "single" | "team";
  aIds: string[];
  bIds: string[];
  lead: number; // running A-perspective lead in points (aPts - bPts as integers won)
  aPts: number;
  bPts: number;
  thru: number;
  settled: boolean; // contest decided (mathematical close-out) or finished
  result: string; // close-out label ("4 & 2", "1 UP", "Halved"); empty until settled
  perHole: ContestHole[];
};
export type TrifectaResult = {
  contests: TrifectaContest[];
  aPts: number;
  bPts: number;
  thru: number;
};

// The two singles pairings for an A-vs-B group.
// 2v2: index pairing, optionally swapped. 2v1 / 1v2: lone player vs each opponent.
export function trifectaSingles(aIds: string[], bIds: string[], swap = false): [string, string][] {
  if (aIds.length === 2 && bIds.length === 2) {
    return swap
      ? [[aIds[0], bIds[1]], [aIds[1], bIds[0]]]
      : [[aIds[0], bIds[0]], [aIds[1], bIds[1]]];
  }
  if (aIds.length === 1 && bIds.length === 2) return [[aIds[0], bIds[0]], [aIds[0], bIds[1]]];
  if (aIds.length === 2 && bIds.length === 1) return [[aIds[0], bIds[0]], [aIds[1], bIds[0]]];
  if (aIds.length === 1 && bIds.length === 1) return [[aIds[0], bIds[0]]];
  return [];
}

/**
 * Who is ahead in a Trifecta contest, and by what margin, as a display-ready state.
 * ONE source for every renderer: the in-game Results row and the public live share row have
 * different layouts but must agree on who is winning and what the margin is. `result` is the
 * close-out label ("4 & 2") once settled; before that the margin is reported from the LEADER's
 * side so no renderer has to show a "DN" the reader must attribute (183.1).
 */
export type TrifectaRowSide = "won" | "lost" | "leads" | "trails" | "level";
export function trifectaRowState(c: { thru: number; lead: number; settled: boolean; result: string }): { aSide: TrifectaRowSide; bSide: TrifectaRowSide; label: string } {
  if (!c.thru) return { aSide: "level", bSide: "level", label: "" };
  if (c.settled) {
    if (c.lead > 0) return { aSide: "won", bSide: "lost", label: c.result || matchLeadLabel(c.lead) };
    if (c.lead < 0) return { aSide: "lost", bSide: "won", label: c.result || matchLeadLabel(-c.lead) };
    return { aSide: "level", bSide: "level", label: c.result || "Halved" };
  }
  if (c.lead > 0) return { aSide: "leads", bSide: "trails", label: `${c.lead} UP` };
  if (c.lead < 0) return { aSide: "trails", bSide: "leads", label: `${-c.lead} UP` };
  return { aSide: "level", bSide: "level", label: "AS" };
}

export function computeTrifecta(
  holes: MatchHoleMeta[],
  members: FourballMember[],
  aIds: string[],
  bIds: string[],
  allowancePct: number = 100,
  mode: TrifectaMode = "best_ball",
  swap = false,
): TrifectaResult {
  // ONE Trifecta rule (confirmed with the organizer, Sep 2026): two genuine 1-v-1 singles plus a
  // four-ball. Each contest is worth one point, decided as a match. There is no per-hole variant;
  // the former "per_hole" scoring (one net per player off the foursome low, three points a hole)
  // was never played in production and was removed in 183.0.
  //
  // Team-leg nets: every player relative to the foursome's low (the four-ball rule).
  const nets = fourballNets(holes, members, allowancePct);
  const singles = trifectaSingles(aIds, bIds, swap);
  // A short-handed side forces best-ball on the team leg.
  const teamMode: TrifectaMode = aIds.length === 1 || bIds.length === 1 ? "best_ball" : mode;

  const contests: TrifectaContest[] = [];

  // Build a contest from per-hole (aNet, bNet) pairs, carrying running points.
  const grossOf = (ids: string[]) => ids.map((id) => members.find((m) => m.id === id)?.gross || []);
  const buildContest = (kind: "single" | "team", aIdsC: string[], bIdsC: string[], pairs: { aNet: number | null; bNet: number | null }[]): TrifectaContest => {
    let aRun = 0, bRun = 0;
    const closed = closedMask(holes, grossOf(aIdsC), grossOf(bIdsC));
    const perHole: ContestHole[] = mapInPlayOrder(holes, (h, i) => {   // 212.149: running points in play order
      const { aNet, bNet } = pairs[i];
      const r = holeOutcome(aNet, bNet, closed[i]);   // 212.143
      if (r != null) { if (r > 0) aRun += 1; else if (r < 0) bRun += 1; else { aRun += 0.5; bRun += 0.5; } }
      return { hole: h.n, aNet, bNet, r, aRun, bRun };
    });
    // The contest is worth ONE point, decided by the match over the round (½ each if halved).
    // No points until the match is settled; the margin freezes at the mathematical close-out.
    let runningLead = 0;
    const progress = mapInPlayOrder(holes, (_h, i) => {
      const d = perHole[i];
      if (d.r == null) return null;
      if (d.r > 0) runningLead++;
      else if (d.r < 0) runningLead--;
      return runningLead;
    });
    const { lead, thru, decided: settled, result, noResult, holesPlayed } = matchCloseoutStatus(progress, holes.length, playOrder(holes), holesClosed(holes));
    let aPts = 0, bPts = 0;
    if (settled) { if (lead > 0) aPts = 1; else if (lead < 0) bPts = 1; else { aPts = 0.5; bPts = 0.5; } }
    return { kind, aIds: aIdsC, bIds: bIdsC, aPts, bPts, thru, lead, settled, result, noResult, holesPlayed, perHole };
  };

  for (const [aId, bId] of singles) {
    // A Trifecta single is a genuine 1-v-1 match: strokes are the difference between THESE TWO
    // players, allocated on the hardest holes — not the foursome basis the team leg uses.
    const singlesNets = fourballNets(holes, members.filter((m) => m.id === aId || m.id === bId), allowancePct);
    const pairs = holes.map((_, i) => ({ aNet: singlesNets[aId]?.[i] ?? null, bNet: singlesNets[bId]?.[i] ?? null }));
    contests.push(buildContest("single", [aId], [bId], pairs));
  }

  const teamPairs = holes.map((_, i) => {
    const aN = aIds.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
    const bN = bIds.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
    // each side's value on its own (null = not in); the hole rule (holeOutcome) decides what a missing side means
    if (teamMode === "aggregate") {
      return { aNet: aN.length < aIds.length ? null : aN.reduce((s, x) => s + x, 0), bNet: bN.length < bIds.length ? null : bN.reduce((s, x) => s + x, 0) };
    }
    return { aNet: aN.length ? Math.min(...aN) : null, bNet: bN.length ? Math.min(...bN) : null };
  });
  contests.push(buildContest("team", aIds, bIds, teamPairs));

  const aPts = contests.reduce((s, c) => s + c.aPts, 0);
  const bPts = contests.reduce((s, c) => s + c.bPts, 0);
  const thru = contests.reduce((m, c) => Math.max(m, c.thru), 0);
  return { contests, aPts, bPts, thru };
}

// Per-hole detail for a plain four-ball best-ball match (each side's low net),
// so the four-ball foursome line can expand the same way the Trifecta lines do.
// aRun/bRun here are holes won (running), to match the match-play framing.
export function fourballHoleDetail(
  holes: MatchHoleMeta[],
  members: FourballMember[],
  aIds: string[],
  bIds: string[],
  allowancePct: number = 100,
): ContestHole[] {
  const nets = fourballNets(holes, members, allowancePct);
  const grossOf = (ids: string[]) => ids.map((id) => members.find((m) => m.id === id)?.gross || []);
  const closed = closedMask(holes, grossOf(aIds), grossOf(bIds));
  let aRun = 0, bRun = 0;
  return mapInPlayOrder(holes, (h, i) => {   // 212.149: play order
    const aN = aIds.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
    const bN = bIds.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
    const aNet = aN.length ? Math.min(...aN) : null, bNet = bN.length ? Math.min(...bN) : null;
    const r = holeOutcome(aNet, bNet, closed[i]);   // 212.143
    if (r != null) { if (r > 0) aRun += 1; else if (r < 0) bRun += 1; else { aRun += 0.5; bRun += 0.5; } }
    return { hole: h.n, aNet, bNet, r, aRun, bRun };
  });
}

// ---------------- Skins (net, with carryovers) ----------------
export type SkinPlayer = { id: string; name: string; gross: (number | null)[]; ch: number | null; noShow?: boolean };
export type SkinSide = { id: string; name: string; playerIds: string[] };
export type SkinHole = {
  hole: number;
  winnerId: string | null; // player id for individual skins, side id for match/team skins; null = halved/carried/not ready
  carriedIn: number;        // skins carried into this hole from prior ties
  value: number;            // skins at stake on this hole (carriedIn + 1)
  decided: boolean;         // every required side has a score on this hole
  netById: Record<string, number | null>;
  splitIds?: string[];      // split mode: the tied players who share this hole's skin
};
export type SkinResult = {
  holes: SkinHole[];
  skinsByPlayer: Record<string, number>; // total skins won by player id
  carryAtEnd: number;                     // unresolved skins still carrying
};
export type SkinMatchResult = {
  holes: SkinHole[];
  skinsBySide: Record<string, number>;    // total skins won by side id
  carryAtEnd: number;
};

// Legacy individual net skins: on each fully-played hole the lowest UNIQUE net wins
// 1 skin plus any carried over from immediately preceding tied holes. A tie carries
// the skins forward. Kept as a fallback for old/unconfigured skins games.
export function computeSkins(
  holes: MatchHoleMeta[],
  players: SkinPlayer[],
  allowancePct: number = 100,
  mode: "carryover" | "split" = "carryover",
): SkinResult {
  const skinsByPlayer: Record<string, number> = {};
  players.forEach((p) => (skinsByPlayer[p.id] = 0));
  const out: SkinHole[] = new Array(holes.length);
  let carry = 0;
  const split = mode === "split";
  // The allocator wants { hole_number, stroke_index }; these carry { n, si }. Mapped ONCE, not per
  // hole per player — this loop runs for every player on every hole.
  const betHoles = holes.map((h, i) => ({ hole_number: h.n ?? i + 1, stroke_index: h.si ?? null }));
  // 212.212 (owner, Dec 30): once the game has ended, a player with no score on a hole the field got to is out of that hole's skin, as a
  // missing score loses the hole in a match; the others play for it. Someone who never scored at all isn't waited for.
  const order0 = playOrder(holes), known = holes.some((h) => (h as { pos?: number }).pos != null) ? order0[0] : null;
  const through = playedThrough(players.map((p) => p.gross), holes.length, true, known).through, ever = new Set(players.filter((p) => p.gross.some((v) => (v ?? 0) > 0)).map((p) => p.id));
  const inIt = players.filter((p) => !p.noShow || ever.has(p.id)).length;   // a no-show who never played leaves the skins to the others
  order0.forEach((i) => { const h = holes[i];   // 212.149: carry-overs follow play order
    const netById: Record<string, number | null> = {};
    let allPlayed = true;
    for (const p of players) {
      const g = p.gross[i];
      if (g == null || g <= 0) { netById[p.id] = null; if (!p.noShow) allPlayed = false; }   // 212.213 (owner, Dec 30): nobody waits for a no-show
      else netById[p.id] = g - strokesReceived(h.si, applyAllowance(p.ch, allowancePct), betHoles);
    }
    const over = ever.size >= 2 && through[i] && !!(h as { closed?: boolean }).closed;
    if (!(allPlayed && inIt >= 2 && players.some((p) => netById[p.id] != null)) && !over) {
      // In split mode every hole is worth exactly 1 (no pot); carryover builds the pot.
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: split ? 0 : carry, value: split ? 1 : carry + 1, decided: false, netById });
      return; // not yet resolvable
    }
    const nets = players.map((p) => netById[p.id]).filter((x): x is number => x != null);
    const min = Math.min(...nets);
    const winners = players.filter((p) => netById[p.id] === min);   // nobody scored it: nobody wins it, and the skin carries
    if (split) {
      // Each hole is its own 1-skin prize; a tie splits it evenly. Nothing carries.
      if (winners.length === 1) {
        skinsByPlayer[winners[0].id] += 1;
        out[i] = ({ hole: h.n, winnerId: winners[0].id, carriedIn: 0, value: 1, decided: true, netById });
      } else {
        const share = 1 / Math.max(1, winners.length);
        winners.forEach((w) => (skinsByPlayer[w.id] += share));
        out[i] = ({ hole: h.n, winnerId: null, carriedIn: 0, value: 1, decided: true, netById, splitIds: winners.map((w) => w.id) });
      }
      return;
    }
    const value = carry + 1;
    if (winners.length === 1) {
      skinsByPlayer[winners[0].id] += value;
      out[i] = ({ hole: h.n, winnerId: winners[0].id, carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else {
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: true, netById });
      carry = value;
    }
  });
  return { holes: out, skinsByPlayer, carryAtEnd: split ? 0 : carry };
}

// Match-play skins: exactly two sides compete on each hole. If one side has the
// lower net score, that side wins the current skin pot. A tied hole either carries
// the pot to the next hole ("carryover") or, with ties halved, is worth 1 and split
// ½ each with nothing carried — the same rule as 2 v 2 skins (computeTeamBestBallSkins).
// 212.35 (Oct 24): the tie setting was missing here, so 1:1 skins set to "Halved" carried.
export function computeHeadToHeadSkins(
  holes: MatchHoleMeta[],
  a: SkinPlayer,
  b: SkinPlayer,
  allowancePct: number = 100,
  tie: "carryover" | "halved" = "carryover",
): SkinMatchResult {
  const allow = matchAllowance(a.ch, b.ch, allowancePct);
  const skinsBySide: Record<string, number> = { [a.id]: 0, [b.id]: 0 };
  const out: SkinHole[] = new Array(holes.length);
  let carry = 0;
  const closed = closedMask(holes, [a.gross], [b.gross]);
  playOrder(holes).forEach((i) => { const h = holes[i];   // 212.149: carry-overs follow play order
    const ga = a.gross[i], gb = b.gross[i];
    const ah = asAllocHoles(holes);
    const netA = ga != null && ga > 0 ? ga - matchStrokesFor(allow.a, h.si, ah) : null;
    const netB = gb != null && gb > 0 ? gb - matchStrokesFor(allow.b, h.si, ah) : null;
    const netById: Record<string, number | null> = { [a.id]: netA, [b.id]: netB };
    const value = tie === "carryover" ? carry + 1 : 1;
    const r = holeOutcome(netA, netB, closed[i]);   // 212.143: once ended, a missing score loses the skin
    if (r == null) {
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: false, netById });
      return;
    }
    if (r > 0) {
      skinsBySide[a.id] += value;
      out[i] = ({ hole: h.n, winnerId: a.id, carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else if (r < 0) {
      skinsBySide[b.id] += value;
      out[i] = ({ hole: h.n, winnerId: b.id, carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else if (tie === "halved") {
      // Tie is split half a skin to each side; nothing carries.
      skinsBySide[a.id] += value / 2;
      skinsBySide[b.id] += value / 2;
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else {
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: true, netById });
      carry = value;
    }
  });
  return { holes: out, skinsBySide, carryAtEnd: carry };
}

// Team best-ball skins: each side can have one or more players; the side's hole
// score is its best/lowest net ball. A lower team net wins the pot; equal best
// balls halve the hole and carry the pot forward.
export function computeTeamBestBallSkins(
  holes: MatchHoleMeta[],
  members: FourballMember[],
  aIds: string[],
  bIds: string[],
  allowancePct: number = 100,
  mode: "best_ball" | "aggregate" = "best_ball",
  tie: "carryover" | "halved" = "carryover",
): SkinMatchResult {
  const sides: SkinSide[] = [
    { id: "a", name: "Pair 1", playerIds: aIds },
    { id: "b", name: "Pair 2", playerIds: bIds },
  ];
  const skinsBySide: Record<string, number> = { a: 0, b: 0 };
  const nets = fourballNets(holes, members, allowancePct);
  const out: SkinHole[] = new Array(holes.length);
  let carry = 0;
  // The side's hole score: best ball = lowest net of the side; aggregate = the
  // sum of every member's net (so the side must have ALL its nets to count).
  const sideNet = (ids: string[], i: number): number | null => {
    const vals = ids.map((id) => nets[id]?.[i]).filter((n): n is number => n != null);
    if (!ids.length) return null;
    if (mode === "aggregate") return vals.length === ids.length ? vals.reduce((a, b) => a + b, 0) : null;
    return vals.length ? Math.min(...vals) : null;
  };
  const grossOfT = (ids: string[]) => ids.map((id) => members.find((m) => m.id === id)?.gross || []);
  const closedT = closedMask(holes, grossOfT(aIds), grossOfT(bIds));
  playOrder(holes).forEach((i) => { const h = holes[i];   // 212.149: carry-overs follow play order
    const netById: Record<string, number | null> = {};
    members.forEach((m) => (netById[m.id] = nets[m.id]?.[i] ?? null));
    // Carry mode builds the pot; halved mode never carries (each hole = 1 skin).
    const value = tie === "carryover" ? carry + 1 : 1;
    const aNet = sideNet(aIds, i), bNet = sideNet(bIds, i);
    const r = !aIds.length || !bIds.length ? null : holeOutcome(aNet, bNet, closedT[i]);   // 212.143
    if (r == null) {
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: false, netById });
      return;
    }
    if (r > 0) {
      skinsBySide.a += value;
      out[i] = ({ hole: h.n, winnerId: "a", carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else if (r < 0) {
      skinsBySide.b += value;
      out[i] = ({ hole: h.n, winnerId: "b", carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else if (tie === "halved") {
      // Tie is split half a skin to each side; nothing carries.
      skinsBySide.a += value / 2;
      skinsBySide.b += value / 2;
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: true, netById });
      carry = 0;
    } else {
      out[i] = ({ hole: h.n, winnerId: null, carriedIn: carry, value, decided: true, netById });
      carry = value;
    }
  });
  return { holes: out, skinsBySide, carryAtEnd: carry };
}

// Putt distribution for a set of rounds: counts of 1-putts and 3+-putts, plus
// holes that have a recorded putt value (so percentages are honest).
export function puttDistribution(rounds: Round[]) {
  let one = 0, three = 0, withPutts = 0, total = 0;
  rounds.forEach((r) =>
    played(r).forEach((h) => {
      if (h.putts == null) return;
      withPutts++;
      total += h.putts;
      if (h.putts === 1) one++;
      else if (h.putts >= 3) three++;
    })
  );
  return { one, three, withPutts, total };
}

// ---------------- Stableford betting (TGC group) ----------------
// The betting calculator and (later) the season money ledger are gated to one
// group by ID, not name — so renaming the group never breaks the gate. If TGC's
// group id ever changes, update this single constant.
export const TGC_GROUP_ID = "640fb606-1a78-4a7f-a632-22446bc934c1";
// The App Testing club can "assume" another club's feature set for QA without touching that club's data.
// effectiveGroupId() maps App Testing -> a mirror target (localStorage), defaulting to TGC so the full
// TGC workflow (tee times, money-game betting, clean-sweep posting, six-hole subtotals) is available for
// testing. Set the mirror to any club id to test that club's features, or to "__self__" to turn it off.
export const APP_TESTING_GROUP_ID = "41935c40-282b-4c61-8887-5d4554b764f7";
export const MIRROR_KEY = "bnn_apptest_mirror";
export function effectiveGroupId(groupId: string | null | undefined): string | null {
  if (!groupId) return groupId ?? null;
  if (groupId !== APP_TESTING_GROUP_ID) return groupId;
  if (typeof window === "undefined") return TGC_GROUP_ID;
  try {
    const v = window.localStorage.getItem(MIRROR_KEY);
    if (v === "__self__") return APP_TESTING_GROUP_ID;
    return v || TGC_GROUP_ID;
  } catch { return TGC_GROUP_ID; }
}
// Pot = bet * number of bettors. Prizes are PERCENTAGES of the pot:
//   - each of the 3 six-hole segments: segPct (default 10/75)
//   - overall 2nd place (18-hole): secondPct (default 15/75)
//   - overall 1st place (18-hole): firstPct (default 30/75)
// Rules:
//   - Segment ties split that segment's share equally.
//   - All players tied for 1st split (first+second) equally; no second paid.
//   - One outright 1st but multiple tied 2nd: second's share splits equally.
//   - Clean sweep: one player wins all 3 segments OUTRIGHT and is OUTRIGHT 1st
//     overall -> bets double; that player takes the entire doubled pot (everyone
//     else owes double their ante).
export type BetPlayer = { id: string; name: string; total: number; seg: [number, number, number]; segPlayed: [boolean, boolean, boolean] };
export type BetSplit = { segPct: number; secondPct: number; firstPct: number };
export const DEFAULT_BET_SPLIT: BetSplit = { segPct: 10 / 75, secondPct: 15 / 75, firstPct: 30 / 75 };

export type BetResult = {
  pot: number;
  perPlayer: { id: string; name: string; won: number; net: number; notes: string[] }[];
  lines: string[]; // human-readable explanation of each payout
  cleanSweep: boolean;
};

export function computeBetting(
  players: BetPlayer[],
  bet: number,
  split: BetSplit = DEFAULT_BET_SPLIT,
): BetResult {
  const n = players.length;
  const basePot = bet * n;
  const won: Record<string, number> = {};
  const notes: Record<string, string[]> = {};
  players.forEach((p) => { won[p.id] = 0; notes[p.id] = []; });
  const lines: string[] = [];
  // A payout only settles once every bettor has completed the holes it depends on
  // (consistent with the sixes: "not all scores in — no payout yet"). Overall 1st/2nd
  // therefore waits until all 18 are in for all bettors; the leaderboard shows who leads.
  const allIn = players.every((p) => p.segPlayed.every(Boolean));

  if (n < 2) {
    return { pot: basePot, perPlayer: players.map((p) => ({ id: p.id, name: p.name, won: 0, net: 0, notes: ["Need at least 2 bettors."] })), lines: ["Need at least 2 bettors to calculate a pot."], cleanSweep: false };
  }

  // Overall standings by 18-hole total.
  const maxTotal = Math.max(...players.map((p) => p.total));
  const firsts = players.filter((p) => p.total === maxTotal);
  const rest = players.filter((p) => p.total < maxTotal);
  const secondVal = rest.length ? Math.max(...rest.map((p) => p.total)) : null;
  const seconds = secondVal == null ? [] : rest.filter((p) => p.total === secondVal);

  // Segment winners — a six only settles once EVERY bettor has all 6 of its holes in.
  const segWinnerIds: string[][] = [];
  for (let si = 0; si < 3; si++) {
    const allPlayed = players.every((p) => p.segPlayed[si]);
    if (!allPlayed) { segWinnerIds.push([]); continue; }
    const top = Math.max(...players.map((p) => p.seg[si]));
    segWinnerIds.push(players.filter((p) => p.seg[si] === top).map((p) => p.id));
  }

  // Clean sweep check: one player wins ALL three segments outright AND is the
  // sole overall leader.
  const sweepCandidate =
    allIn &&
    firsts.length === 1 &&
    segWinnerIds.every((w) => w.length === 1 && w[0] === firsts[0].id);

  if (sweepCandidate) {
    const winner = firsts[0];
    const doubledPot = basePot * 2;
    won[winner.id] = doubledPot;
    notes[winner.id].push("CLEAN SWEEP — won all 3 sixes outright and 1st overall");
    lines.push(`🧹 CLEAN SWEEP by ${winner.name}: bets double. Pot = $${doubledPot.toFixed(2)} (everyone owes double their $${bet} ante).`);
    const perPlayer = players.map((p) => ({
      id: p.id, name: p.name, won: won[p.id],
      net: p.id === winner.id ? doubledPot - bet * 2 : -(bet * 2),
      notes: notes[p.id],
    }));
    return { pot: doubledPot, perPlayer, lines, cleanSweep: true };
  }

  // Segment payouts.
  const segShare = basePot * split.segPct;
  for (let si = 0; si < 3; si++) {
    const winners = segWinnerIds[si];
    if (!winners.length) { lines.push(`Holes ${si * 6 + 1}–${si * 6 + 6}: not all scores in — no payout yet.`); continue; }
    const each = segShare / winners.length;
    winners.forEach((id) => { won[id] += each; notes[id].push(`Won holes ${si * 6 + 1}–${si * 6 + 6} (+$${each.toFixed(2)})`); });
    const names = winners.map((id) => players.find((p) => p.id === id)?.name).join(", ");
    lines.push(`Holes ${si * 6 + 1}–${si * 6 + 6}: ${names} — $${segShare.toFixed(2)}${winners.length > 1 ? ` split ${winners.length} ways ($${each.toFixed(2)} each)` : ""}.`);
  }

  // Overall first/second — only once all 18 are in for everyone; otherwise no payout yet.
  const firstShare = basePot * split.firstPct;
  const secondShare = basePot * split.secondPct;
  if (!allIn) {
    lines.push("Overall 1st/2nd: not all scores in — no payout yet.");
  } else if (firsts.length > 1) {
    // All tied for first split first+second combined; no second paid.
    const combined = firstShare + secondShare;
    const each = combined / firsts.length;
    firsts.forEach((p) => { won[p.id] += each; notes[p.id].push(`Tied 1st — split 1st+2nd (+$${each.toFixed(2)})`); });
    lines.push(`Overall: ${firsts.map((p) => p.name).join(", ")} tied for 1st — split 1st+2nd ($${combined.toFixed(2)}) = $${each.toFixed(2)} each. No separate 2nd.`);
  } else {
    const winner = firsts[0];
    won[winner.id] += firstShare;
    notes[winner.id].push(`1st overall (+$${firstShare.toFixed(2)})`);
    lines.push(`Overall 1st: ${winner.name} — $${firstShare.toFixed(2)}.`);
    if (seconds.length) {
      const each = secondShare / seconds.length;
      seconds.forEach((p) => { won[p.id] += each; notes[p.id].push(`2nd overall (+$${each.toFixed(2)})`); });
      lines.push(`Overall 2nd: ${seconds.map((p) => p.name).join(", ")} — $${secondShare.toFixed(2)}${seconds.length > 1 ? ` split ${seconds.length} ways ($${each.toFixed(2)} each)` : ""}.`);
    }
  }

  const perPlayer = players.map((p) => ({
    id: p.id, name: p.name, won: won[p.id], net: won[p.id] - bet, notes: notes[p.id],
  }));
  return { pot: basePot, perPlayer, lines, cleanSweep: false };
}

// ---------------- Multi-device scoring sync helpers ----------------
// These guard the marker model against stale-write data loss. Pure functions so
// they can be unit-tested without a live database.

// True when a marker OTHER than this player is responsible for scoring this
// player's row — so this device must NOT write its own row (the marker owns it,
// and a stale background flush would clobber the marker's latest entry). Covers
// both the per-tee-group marker (is_marker on a group peer) and the whole-game
// marker (marker_user_id).
export function markerOwnsMyRow(opts: {
  teeGroupsInUse: boolean;
  myUserId: string | null | undefined;
  myTeeGroup: number | null | undefined;
  myIsMarker: boolean | null | undefined;
  gameMarkerUserId: string | null | undefined;
  players: { tee_group?: number | null; is_marker?: boolean | null }[];
}): boolean {
  const { teeGroupsInUse, myUserId, myTeeGroup, myIsMarker, gameMarkerUserId, players } = opts;
  if (myIsMarker) return false;                       // I'm the marker — I own rows
  if (gameMarkerUserId && gameMarkerUserId === myUserId) return false; // I'm the whole-game marker
  if (teeGroupsInUse && myTeeGroup != null) {
    if (players.some((p) => p.tee_group === myTeeGroup && p.is_marker)) return true;
  }
  if (gameMarkerUserId && gameMarkerUserId !== myUserId) return true; // someone else marks the whole game
  return false;
}


// Three-way recovery: only local changes since the last confirmed server snapshot
// override remote cells, including deliberate nulls. Legacy backups without a
// watermark can safely fill gaps only; their prior value cannot be inferred.
export function mergeBackupRow(
  db: { scores?: any[]; putts?: any[]; fairways?: any[]; penalties?: any[]; sand?: any[] },
  backup: { scores?: any[]; putts?: any[]; fairways?: any[]; penalties?: any[]; sand?: any[] },
  n: number,
  watermark?: { scores?: any[]; putts?: any[]; fairways?: any[]; penalties?: any[]; sand?: any[] } | null,
): { merged: { scores: any[]; putts: any[]; fairways: any[]; penalties: any[]; sand: any[] }; changed: boolean } {
  let changed = false;
  const mergeArr = (col: "scores" | "putts" | "fairways" | "penalties" | "sand") =>
    Array.from({ length: n }, (_, i) => {
      const remote = db[col]?.[i] ?? null;
      const local = backup[col]?.[i] ?? null;
      const base = watermark?.[col]?.[i] ?? null;
      const value = watermark ? (local !== base ? local : remote) : (remote ?? local);
      if (value !== remote) changed = true;
      return value;
    });
  const merged = {
    scores: mergeArr("scores"), putts: mergeArr("putts"), fairways: mergeArr("fairways"),
    penalties: mergeArr("penalties"), sand: mergeArr("sand"),
  };
  return { merged, changed };
}


// Team-match clinch math (trifecta/team formats). Given each team's points and
// the points still up for grabs (unclaimed), determine whether the lead is
// already unbeatable. A team has WON once its lead strictly exceeds unclaimed;
// if lead exactly equals unclaimed it can't lose but a tie is still possible.
export function clinchState(aPts: number, bPts: number, unclaimed: number): {
  lead: number; leader: "A" | "B" | null; clinched: boolean; canTie: boolean; decided: boolean; needToClinch: number;
} {
  const e = 1e-9;
  const lead = Math.abs(aPts - bPts);
  const leader: "A" | "B" | null = aPts > bPts + e ? "A" : bPts > aPts + e ? "B" : null;
  const decided = unclaimed <= e;
  const clinched = leader != null && lead > unclaimed + e;
  const canTie = leader != null && !clinched && Math.abs(lead - unclaimed) <= e;
  const needToClinch = leader != null && !clinched ? Math.floor((unclaimed - lead) / 2) + 1 : 0;
  return { lead, leader, clinched, canTie, decided, needToClinch };
}

// Capitalize the first letter of each name part (after start, space, hyphen or apostrophe),
// leaving the rest as typed — so "amit sud" -> "Amit Sud", "o'brien" -> "O'Brien",
// while preserving intentional caps like "McDonald". Used when saving profile names.
export function titleCaseName(s: string): string {
  return (s || "").replace(/(^|[\s'\-])([a-z])/g, (_m, sep, ch) => sep + ch.toUpperCase());
}


// NOTE: a nineHoleBasis() helper lived here and was removed at 177.96.
// The nine-hole halving happens ONCE, at WRITE time, in migration 0139_nine_hole_round_basis.sql:
// a posted nine stores rating and derived course_handicap already halved (manual CH preserved),
// and par summed from selected holes (0161). Slope is untouched — it is a
// ratio, not a stroke count). Every reader therefore uses round.rating as-is.
// An exported helper that halves a rating, sitting beside code that must not halve, is a trap: it
// looks like the sanctioned way and reintroduces the double halve. It did exactly that — a 2.43
// differential displayed as 17.7.


/**
 * The EXPECTED 9-hole Score Differential for a player of this Handicap Index.
 *
 * Used to convert a nine into an 18-hole equivalent, which is the only form the Handicap Index can
 * average. A player's average differential runs about 3 strokes above their index — the index is
 * the best 8 of 20, not the mean — and a nine is half of that.
 *
 * APPROXIMATION. USGA does not publish the expected-score table. This is calibrated to their
 * worked example: a 14.0 index posting a 9-hole differential of 7.2 receives 15.7, implying an
 * expected 8.5. (14 + 3) / 2 = 8.5 exactly. A second published example (14 index, 6.96 -> 15.4)
 * implies 8.44, within a rounding step.
 */
export function expectedNineDifferential(index: number | null): number | null {
  if (index == null || !Number.isFinite(index)) return null;
  // A plus handicap's expectation floors at zero rather than going negative: a nine cannot be
  // expected to beat the rating by more than the player's own ability implies.
  return Math.max(0, (index + 3) / 2);
}

/**
 * An 18-hole Score Differential from a nine, so it can sit alongside eighteens in the index.
 *
 * Returns null when the index is unknown — a nine with no conversion must NOT be averaged as-is.
 * Its raw differential is on a nine-hole scale and would look like the best round of the player's
 * life: around 2.4 where their eighteens sit around 14.
 */
export function nineToEighteenDifferential(
  nineDifferential: number | null,
  index: number | null,
): number | null {
  const expected = expectedNineDifferential(index);
  if (nineDifferential == null || expected == null) return null;
  return nineDifferential + expected;
}

// ---------------- Alternate shot (foursomes) ----------------
// One ball per side. The SIDE has a single handicap — the sum of its two partners' allowanced
// figures, which for the WHS 50% foursomes allowance is the same as half their combined — and
// strokes are the DIFFERENCE between the two sides, the lower side playing scratch.
//
// This cannot reuse fourballNets. That function is best-ball: it takes min() across a side's two
// players, each carrying their own handicap relative to the foursome's lowest INDIVIDUAL. With one
// shared ball both partners record the same gross, so min() silently returns whichever partner
// happens to receive more strokes — a number with no meaning in this format.
//
// Measured on a real staging game: side A should have received 7 strokes over 9 holes and received
// 5, because best-ball resolved to its higher-handicapped partner's 5 rather than the side
// difference of 7. Two holes lost a stroke; one of them (both sides on 5) turned a win into a half.

export type AltShotSideInput = {
  /** The side's two players, in the order the foursome lists them. */
  ids: string[];
  /** Each player's allowanced course handicap. Already halved for a nine by chBasis. */
  chs: (number | null)[];
  /** The side's gross per hole. Both partners hold the same value after the score fan-out. */
  gross: (number | null)[];
};

/**
 * The side handicaps and the strokes given, EXACT and unrounded.
 *
 * Rounding happens once, at the difference: sides of 14 and 7.5 differ by 6.5 and round to 7,
 * where rounding each side first gives 14 and 8 — a difference of 6, and one stroke decides matches.
 */
export function altShotSideStrokes(
  a: AltShotSideInput,
  b: AltShotSideInput,
): { aCh: number | null; bCh: number | null; receiving: "a" | "b" | null; strokes: number } {
  const sum = (chs: (number | null)[]) =>
    chs.some((c) => c == null) ? null : chs.reduce((s, c) => (s as number) + (c as number), 0) as number;
  const aCh = sum(a.chs);
  const bCh = sum(b.chs);
  if (aCh == null || bCh == null) return { aCh, bCh, receiving: null, strokes: 0 };
  const match = altShotMatchStrokes(aCh, bCh);
  return { aCh, bCh, receiving: match.receiving, strokes: match.strokes };
}

/**
 * Hole-by-hole detail for an alternate shot match: each side's gross, strokes received, net, and
 * who won. `r` is 1 for side A, -1 for B, 0 halved, null when a hole is not yet complete —
 * matching fourballHoleDetail so the display layer needs no special case.
 */
export function altShotHoleDetail(
  holes: MatchHoleMeta[],
  a: AltShotSideInput,
  b: AltShotSideInput,
): { hole: number; aNet: number | null; bNet: number | null; r: number | null; aRun: number; bRun: number; aRecv: number; bRecv: number }[] {
  const { receiving, strokes } = altShotSideStrokes(a, b);
  const alloc = allocateStrokes(
    holes.map((h, i) => ({ hole_number: h.n ?? i + 1, stroke_index: h.si ?? null })),
    strokes,
  );
  let aRun = 0, bRun = 0;
  const closed = closedMask(holes, [a.gross], [b.gross]);
  return mapInPlayOrder(holes, (h, i) => {   // 212.149: running points in play order
    const n = h.n ?? i + 1;
    const got = alloc[n] ?? 0;
    const aRecv = receiving === "a" ? got : 0;
    const bRecv = receiving === "b" ? got : 0;
    const ag = a.gross[i];
    const bg = b.gross[i];
    const aNet = ag != null && ag > 0 ? ag - aRecv : null;
    const bNet = bg != null && bg > 0 ? bg - bRecv : null;
    const r = holeOutcome(aNet, bNet, closed[i]);   // 212.143
    if (r != null) { if (r > 0) aRun += 1; else if (r < 0) bRun += 1; else { aRun += 0.5; bRun += 0.5; } }
    return { hole: n, aNet, bNet, r, aRun, bRun, aRecv, bRecv };
  });
}

/** Running match lead from side A's perspective, aligned to holes. Null until a hole is complete. */
export function altShotProgress(
  holes: MatchHoleMeta[],
  a: AltShotSideInput,
  b: AltShotSideInput,
): (number | null)[] {
  let lead = 0;
  const detail = altShotHoleDetail(holes, a, b);
  return mapInPlayOrder(holes, (_h, i) => {   // 212.149: play order
    const d = detail[i];
    if (d.r == null) return null;
    lead += d.r;
    return lead;
  });
}

/** Match summary for alternate shot, using the same side scores and side handicap basis as the hole detail. */
export function altShotStatus(
  holes: MatchHoleMeta[],
  a: AltShotSideInput,
  b: AltShotSideInput,
): MatchCloseoutStatus {
  // ONE close-out rule, shared with singles, four-ball, Trifecta, the Cup tally and the public share
  // page. 184.1 unified matchStatus and fourballStatus and MISSED this one, so an Alternate Shot card
  // kept counting past the decision: staging 248110 read "4 UP" in the app on a match won 3 & 2,
  // while the share page (which goes through matchCloseoutStatus) read it correctly.
  const c = matchCloseoutStatus(altShotProgress(holes, a, b), holes.length, playOrder(holes), holesClosed(holes));
  const { thru, lead } = c;
  let result = c.result;
  if (thru === 0) result = unplayedLabel(c);
  else if (!result) result = lead === 0 ? "All square" : `${Math.abs(lead)} UP`; // still in progress
  return { ...c, result };
}

/**
 * 212.21 (owner): the highest score a player can ENTER on a hole — par + 8, on every screen and in every format, so the
 * real score is always recorded (a quad bogey included). The caps belong in the calculations, which apply them: the
 * handicap index takes each hole at most net double bogey (WHS), Stableford gives 0 points. Entry used to stop at net
 * double bogey (or double par) outside stroke play, and the round editor at double par — losing the real score.
 */
export const maxHoleScore = (par: number) => par + 8;

/** The course handicap of a round as handicapView gives it: for nine holes of an eighteen, already the nine's. */
export const viewHandicap = (view: Round): number => Number(view.course_handicap ?? 0);
