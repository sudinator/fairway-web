/**
 * The club's year in ROUNDS (212.169, owner Dec 24): "how much golf we played collectively" — every 18-hole round
 * logged in BNN this year by club members who share rounds with the club (profiles.share_rounds_with_club, on by
 * default), club games and solo rounds alike. The same rules as Season standings › Rounds (lib/season-rounds):
 *  - complete 18-hole rounds only; a member's rounds on the same course and day collapse to one;
 *  - net off the round's course handicap, strokes allocated by stroke index (allocateStrokes);
 *  - putts, penalties, sand and fairways count only holes where stats were recorded (lib/golf holeStatsRecorded);
 *  - club-wide totals carry no names; only the best gross and best net rounds name their player.
 * Pure arithmetic over rows: the server (publishing) and the admin preview both call buildClubRounds().
 */
import { allocateStrokes, holeStatsRecorded } from "@/lib/golf";

export type YearRoundRow = { id: string; user_id: string; display_name: string; played_at: string; course: string | null; course_handicap: number | null; game_id?: string | null; group_id?: string | null };
export type YearHoleRow = {
  round_id: string; hole_number: number; par: number | null; stroke_index: number | null; strokes: number | null;
  putts: number | null; penalties: number | null; sand: boolean | null; fairway: string | null;
};

export type ClubRoundsExtras = {
  rounds: number; holes: number; strokes: number;
  members: number;                                             // distinct members with a counted round
  ladder: { atLeast1: number; atLeast2: number; atLeast10: number; atLeast50: number };
  /** 212.170 (owner): the ladder's rungs chosen for THIS club — "played a round", then up to three "N or more" rungs that
   *  are all non-zero and each smaller than the last, picked from 2/3/5/10/20/30/50/100 to best describe the club. */
  rungs: { atLeast: number; members: number }[];
  perMember: number | null;                                    // rounds per member, one decimal
  solo: { rounds: number; members: number };                   // 212.172: rounds outside any club game, and who logged them
  firstRound: string | null; lastRound: string | null;        // YYYY-MM-DD
  roundsByMonth: number[];                                     // 12 entries, January first
  busiestMonth: { month: number; rounds: number; members: number } | null;
  busiestDay: { date: string; rounds: number } | null;
  winterRounds: number;                                        // December, January, February
  daysPlayed: number;
  stats: {                                                     // each over the holes where it was recorded
    putts: { total: number; holes: number };
    penalties: { total: number; holes: number };
    sand: { total: number; holes: number };
    fairways: { hit: number; holes: number };                  // par 4s and 5s with a fairway result
  };
  gross: {
    avg: number | null; avgToPar: number | null; median: number | null;
    bands: { under80: number; eighties: number; nineties: number; hundredPlus: number };
    best: { score: number; name: string; course: string | null; date: string } | null;
  };
  net: {
    avgToPar: number | null;
    bands: { underPar: number; levelTo4: number; five2nine: number; tenPlus: number };
    best: { toPar: number; name: string; course: string | null; date: string; gross?: number } | null;   // gross: 212.170, in brackets
    birdies: number;                                           // net birdies or better, club-wide
  };
  holeResults: { eagle: number; birdie: number; par: number; bogey: number; double: number; worse: number }; // gross
  parOrBetterPct: number | null;
  year: number;
  friendliest: { course: string; hole: number; birdies: number; plays: number; pct: number } | null;   // highest birdie-or-better rate, ≥ 20 plays
  nemesis: { course: string; hole: number; overPar: number; plays: number; vsPar: number } | null;     // most over par on average, ≥ 20 plays
  friendliestHoles: { course: string; hole: number; birdies: number; plays: number; pct: number }[];   // 212.170: the top three
  nemesisHoles: { course: string; hole: number; overPar: number; plays: number; vsPar: number }[];
};

const dateOf = (iso: string) => String(iso).slice(0, 10);
const r1 = (x: number) => Math.round(x * 10) / 10;

export function buildClubRounds(year: number, rounds: YearRoundRow[], holes: YearHoleRow[]): ClubRoundsExtras {
  const byRound = new Map<string, YearHoleRow[]>();
  for (const h of holes) { const l = byRound.get(h.round_id); if (l) l.push(h); else byRound.set(h.round_id, [h]); }
  // complete 18-hole rounds, one per member/course/day (the first by id)
  const seen = new Set<string>();
  const kept: { r: YearRoundRow; hs: YearHoleRow[]; par: number; gross: number; ch: number }[] = [];
  for (const r of [...rounds].sort((a, b) => a.id.localeCompare(b.id))) {
    const hs = (byRound.get(r.id) || []).slice().sort((a, b) => a.hole_number - b.hole_number);
    if (hs.length !== 18 || hs.some((h) => h.strokes == null || h.strokes <= 0 || h.par == null)) continue;
    const k = `${r.user_id}|${(r.course || "").toLowerCase()}|${dateOf(r.played_at)}`;
    if (seen.has(k)) continue; seen.add(k);
    kept.push({ r, hs, par: hs.reduce((t, h) => t + (h.par || 0), 0), gross: hs.reduce((t, h) => t + (h.strokes || 0), 0), ch: Math.round(Number(r.course_handicap ?? 0)) });
  }
  const out: ClubRoundsExtras = {
    year, rounds: kept.length, holes: kept.length * 18, strokes: 0, members: 0, ladder: { atLeast1: 0, atLeast2: 0, atLeast10: 0, atLeast50: 0 }, rungs: [], perMember: null, solo: { rounds: 0, members: 0 },
    firstRound: null, lastRound: null, roundsByMonth: Array(12).fill(0), busiestMonth: null, busiestDay: null, winterRounds: 0, daysPlayed: 0,
    stats: { putts: { total: 0, holes: 0 }, penalties: { total: 0, holes: 0 }, sand: { total: 0, holes: 0 }, fairways: { hit: 0, holes: 0 } },
    gross: { avg: null, avgToPar: null, median: null, bands: { under80: 0, eighties: 0, nineties: 0, hundredPlus: 0 }, best: null },
    net: { avgToPar: null, bands: { underPar: 0, levelTo4: 0, five2nine: 0, tenPlus: 0 }, best: null, birdies: 0 },
    holeResults: { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0, worse: 0 }, parOrBetterPct: null, friendliest: null, nemesis: null, friendliestHoles: [], nemesisHoles: [],
  };
  if (kept.length === 0) return out;

  const perUser = new Map<string, number>();
  const perMonthMembers = Array.from({ length: 12 }, () => new Set<string>());
  const perDay = new Map<string, number>();
  const holeKey = new Map<string, { course: string; hole: number; plays: number; birdies: number; overPar: number }>();
  const grossList: number[] = []; let grossToPar = 0, netToPar = 0;
  for (const { r, hs, par, gross, ch } of kept) {
    perUser.set(r.user_id, (perUser.get(r.user_id) || 0) + 1);
    const d = dateOf(r.played_at); const m = Number(d.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) { out.roundsByMonth[m]++; perMonthMembers[m].add(r.user_id); if (m === 11 || m <= 1) out.winterRounds++; }
    perDay.set(d, (perDay.get(d) || 0) + 1);
    if (!out.firstRound || d < out.firstRound) out.firstRound = d;
    if (!out.lastRound || d > out.lastRound) out.lastRound = d;
    out.strokes += gross; grossList.push(gross); grossToPar += gross - par;
    const net = gross - ch - par; netToPar += net;
    if (gross < 80) out.gross.bands.under80++; else if (gross < 90) out.gross.bands.eighties++; else if (gross < 100) out.gross.bands.nineties++; else out.gross.bands.hundredPlus++;
    if (net < 0) out.net.bands.underPar++; else if (net <= 4) out.net.bands.levelTo4++; else if (net <= 9) out.net.bands.five2nine++; else out.net.bands.tenPlus++;
    if (!out.gross.best || gross < out.gross.best.score || (gross === out.gross.best.score && d < out.gross.best.date)) out.gross.best = { score: gross, name: r.display_name, course: r.course, date: d };
    if (!out.net.best || net < out.net.best.toPar || (net === out.net.best.toPar && d < out.net.best.date)) out.net.best = { toPar: net, name: r.display_name, course: r.course, date: d, gross };
    const alloc = allocateStrokes(hs.map((h) => ({ hole_number: h.hole_number, stroke_index: h.stroke_index })), ch);
    for (const h of hs) {
      const diff = (h.strokes || 0) - (h.par || 0);
      if (diff <= -2) out.holeResults.eagle++; else if (diff === -1) out.holeResults.birdie++; else if (diff === 0) out.holeResults.par++;
      else if (diff === 1) out.holeResults.bogey++; else if (diff === 2) out.holeResults.double++; else out.holeResults.worse++;
      if ((h.strokes || 0) - (alloc[h.hole_number] || 0) - (h.par || 0) <= -1) out.net.birdies++;
      if (holeStatsRecorded({ putts: h.putts, fairway: h.fairway as never, penalties: h.penalties, sand: h.sand })) {
        if (h.putts != null) { out.stats.putts.total += h.putts; out.stats.putts.holes++; }
        out.stats.penalties.total += h.penalties ?? 0; out.stats.penalties.holes++;
        out.stats.sand.total += h.sand ? 1 : 0; out.stats.sand.holes++;
        if ((h.par || 0) >= 4 && h.fairway != null) { out.stats.fairways.holes++; if (h.fairway === "hit") out.stats.fairways.hit++; }
      }
      if (r.course) {
        const k = `${r.course.toLowerCase()}#${h.hole_number}`;
        const e = holeKey.get(k) || { course: r.course, hole: h.hole_number, plays: 0, birdies: 0, overPar: 0 };
        e.plays++; if (diff <= -1) e.birdies++; if (diff > 0) e.overPar += diff; holeKey.set(k, e);
      }
    }
  }
  out.members = perUser.size;
  const soloUsers = new Set<string>(); for (const { r } of kept) if (!r.game_id) { out.solo.rounds++; soloUsers.add(r.user_id); } out.solo.members = soloUsers.size;
  for (const n of perUser.values()) { out.ladder.atLeast1++; if (n >= 2) out.ladder.atLeast2++; if (n >= 10) out.ladder.atLeast10++; if (n >= 50) out.ladder.atLeast50++; }
  out.perMember = r1(kept.length / perUser.size);
  // rungs for this club: walk the candidate thresholds, keep those with a strictly smaller non-zero count than the rung before
  const counts = [...perUser.values()];
  const rungs: { atLeast: number; members: number }[] = [{ atLeast: 1, members: counts.length }];
  for (const t of [2, 3, 5, 10, 20, 30, 50, 100]) {
    const n = counts.filter((c) => c >= t).length;
    if (n > 0 && n < rungs[rungs.length - 1].members) rungs.push({ atLeast: t, members: n });
  }
  // at most four rows: the first, the last, and two spread evenly between them
  const L = rungs.length;
  out.rungs = L <= 4 ? rungs : [rungs[0], rungs[Math.round((L - 1) / 3)], rungs[Math.round((2 * (L - 1)) / 3)], rungs[L - 1]];
  const bm = out.roundsByMonth.reduce((best, n, i) => (n > out.roundsByMonth[best] ? i : best), 0);
  if (out.roundsByMonth[bm] > 0) out.busiestMonth = { month: bm + 1, rounds: out.roundsByMonth[bm], members: perMonthMembers[bm].size };
  out.daysPlayed = perDay.size;
  for (const [date, n] of [...perDay.entries()].sort((a, b) => a[0].localeCompare(b[0]))) if (!out.busiestDay || n > out.busiestDay.rounds) out.busiestDay = { date, rounds: n };
  out.gross.avg = r1(out.strokes / kept.length); out.gross.avgToPar = r1(grossToPar / kept.length);
  const sorted = grossList.slice().sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2);
  out.gross.median = sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  out.net.avgToPar = r1(netToPar / kept.length);
  const hr = out.holeResults; out.parOrBetterPct = Math.round(((hr.eagle + hr.birdie + hr.par) / out.holes) * 100);
  const enough = [...holeKey.values()].filter((e) => e.plays >= 20);
  // rates, not totals: a home-course hole played 300 times must not win on volume alone (the club-games engine ranks the same way)
  out.friendliestHoles = enough.slice().sort((a, b) => b.birdies / b.plays - a.birdies / a.plays || a.course.localeCompare(b.course) || a.hole - b.hole)
    .filter((f) => f.birdies > 0).slice(0, 3).map((f) => ({ course: f.course, hole: f.hole, birdies: f.birdies, plays: f.plays, pct: Math.round((f.birdies / f.plays) * 100) }));
  out.nemesisHoles = enough.slice().sort((a, b) => b.overPar / b.plays - a.overPar / a.plays || a.course.localeCompare(b.course) || a.hole - b.hole)
    .filter((n) => n.overPar > 0).slice(0, 3).map((n) => ({ course: n.course, hole: n.hole, overPar: n.overPar, plays: n.plays, vsPar: r1(n.overPar / n.plays) }));
  out.friendliest = out.friendliestHoles[0] ?? null;
  out.nemesis = out.nemesisHoles[0] ?? null;
  return out;
}
