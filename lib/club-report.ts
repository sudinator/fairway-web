// The club report (210.0, owner-approved mock). Pure: a club's finished games in a period → the report.
// Owner decisions (Oct 2026): two reports a year — July 1 (January–June) and October 1 (July–September); the
// whole year is Season Wrapped. Celebration only — no "worst" lists. Reuses the shared code: net on the FULL
// course handicap via chBasis (the recap's rule); standouts and course difficulty from lib/game-highlights;
// rivalries from lib/match-outcomes; "most improved" from the index recorded at each game.
// Best gross / best net include guest rounds (owner, Oct 19 2026); member lists (most rounds, most improved,
// streaks, rivalries, most net birdies) are members only.
import type { Game, Player } from "@/lib/game-types";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import type { ClubRoundsExtras } from "@/lib/club-year-rounds";
import { gameTypeLabel } from "@/lib/game-create";
import { allocateStrokes } from "@/lib/golf";
import { clubIndividualHandicap } from "./club-net-scoring";
import { pkey } from "@/lib/game-shape";
import { canonicalAltShotGross } from "@/lib/alt-shot-side-scores";
import { buildHighlights } from "@/lib/game-highlights";
import { seasonStandings, rankBy } from "@/lib/season-standings";
import { matchOutcomes } from "@/lib/match-outcomes";
import { isValidRound, isFull18 as isFull18Card, isFullCard, handicapReading, countsForIndividualStats, holeScore } from "@/lib/round-rules";

export type ReportPeriod = { key: string; label: string; from: string; to: string };   // dates YYYY-MM-DD inclusive
export type ReportGame = { game: Game; players: Player[]; altScores?: AltShotScoreRow[] };
type Who = { name: string; userId: string | null };
export type ClubReport = {
  club: string; period: ReportPeriod;
  games: number; rounds: number; members: number;
  bestGross: (Who & { score: number; course: string; date: string }) | null;
  bestNet: (Who & { score: number; course: string; date: string; gross?: number }) | null;   // gross: 212.170, shown in brackets
  standouts: { count: number; best: (Who & { better: number; date: string }) | null };
  mostNetBirdies: (Who & { count: number; rounds?: number }) | null;          // rounds: the basis (210.7)
  mostImproved: (Who & { from: number; to: number; readings?: number }) | null; // readings: handicap readings in the period
  mostRounds: (Who & { count: number }) | null;
  toughestCourse: { course: string; fieldGap: number; games?: number } | null;
  nemesisHole: { course: string; hole: number; par: number; vsPar: number; rounds?: number } | null;
  mostBirdiedHole: { course: string; hole: number; birdies: number; rounds?: number } | null;
  closestRivalry: { a: string; b: string; aWins: number; bWins: number; halved: number; matches?: number } | null;
  /** 210.7 (owner): awards held back for lack of play — said once, plainly. */
  waiting?: { rivalry: boolean; improved: boolean; toughest: boolean };
  /** 210.6 (owner): valid rounds that stopped early — counted as rounds, never toward best scores or standouts. */
  shortenedRounds: number;
  longestStreak: (Who & { weeks: number }) | null;
  /** Nov 2026 (owner): the period's standings snapshot from the ONE standings engine (lib/season-standings) — top five by
   *  wins with their record, so the report and the live table never disagree. Only players with 5+ games in the period. */
  standings?: { name: string; wins: number; games: number; avgPts: number | null; matchRecord: string }[];
  /** 212.168 (owner, Dec 24): the year edition ("Club 2026" story) carries the shape of the season as well —
   *  filled only for a `<year>-YEAR` period. Games per month, courses, the regulars, gross birdies club-wide. */
  year?: ClubYearExtras;
};
export type ClubYearExtras = {
  year: number;
  gamesByMonth: number[];                                   // 12 entries, January first
  courses: number;                                          // distinct courses the club played
  mostPlayedCourse: { course: string; games: number } | null;
  regulars: number;                                         // members with 5+ rounds in the year
  grossBirdies: number;                                     // birdies or better on members' own-ball cards
  holesPlayed: number;                                      // holes with a score, club-wide
  busiestMonth: { month: number; games: number } | null;    // 1–12
  firstGame: string | null; lastGame: string | null;       // dates YYYY-MM-DD
  rounds?: ClubRoundsExtras;                                // 212.169: every member round of the year (lib/club-year-rounds)
  // 212.170 (owner, Dec 25): the story lists runners-up — top five by club rounds and by streak, top three improvers and rivalries
  topRounds?: { name: string; count: number }[];
  topStreaks?: { name: string; weeks: number }[];
  topImproved?: { name: string; from: number; to: number; readings: number; pct: number }[];   // pct: 212.172, % of the starting index
  formats?: { format: string; games: number }[];                                              // 212.172: "6 Stableford, 4 Trifecta…"
  topRivalries?: { a: string; b: string; aWins: number; bWins: number; halved: number; matches: number }[];
};

/** The two report periods (owner): January–June (sent July 1) and July–September (sent October 1) — and, third,
 *  the whole year (212.168: the "Club <year>" story, queued December 31 at noon Eastern; never emailed). */
export function reportPeriods(year: number): ReportPeriod[] {
  return [
    { key: `${year}-H1`, label: `January–June ${year}`, from: `${year}-01-01`, to: `${year}-06-30` },
    { key: `${year}-Q3`, label: `July–September ${year}`, from: `${year}-07-01`, to: `${year}-09-30` },
    yearPeriod(year),
  ];
}
export function yearPeriod(year: number): ReportPeriod { return { key: `${year}-YEAR`, label: `${year}`, from: `${year}-01-01`, to: `${year}-12-31` }; }
export const isYearPeriod = (p: Pick<ReportPeriod, "key">) => /^\d{4}-YEAR$/.test(p.key);

// 210.2 — what counts as a round (owner, Oct 19; BNN's handicap rule, lib/golf adjustedGross):
//   fewer than 9 holes with real scores → not a round (never scored / abandoned); 9+ → a valid round, even if it
//   was marked complete early. Best gross / best net: complete 18-hole rounds only (owner: option A).
// (210.5: the rules themselves live in lib/round-rules — one definition for every statistic.)
const isRound = (p: Player, nh: number) => !p.no_show && isValidRound(p.scores, nh);
const isFull18 = (p: Player, nh: number) => isFull18Card(p.scores, nh);
const indexOf = (p: Player): number | null => handicapReading((p as { handicap_index?: unknown }).handicap_index);
const weekOf = (d: string) => Math.floor((Date.parse(d + "T12:00:00Z") / 86400000 + 3) / 7);   // Monday-based week number

/** Minimum samples before an award appears (owner-approved, Oct 20 2026). */
export const MIN = { rivalryMatches: 3, improvedReadings: 4, toughestGames: 3, holeRounds: 8, streakWeeks: 3 };

export function buildClubReport(club: string, period: ReportPeriod, input: ReportGame[], yearRounds?: ClubRoundsExtras): ClubReport {
  const games = input.filter(({ game }) => { const d = String((game as { played_at?: string }).played_at || "").slice(0, 10); return d >= period.from && d <= period.to; });
  let rounds = 0, shortenedRounds = 0;
  const members = new Set<string>();
  let bestGross: ClubReport["bestGross"] = null, bestNet: ClubReport["bestNet"] = null;
  let standoutCount = 0; let bestStandout: ClubReport["standouts"]["best"] = null;
  const netBirdies = new Map<string, Who & { count: number; rounds?: number }>(), roundsBy = new Map<string, Who & { count: number }>();
  const indexBy = new Map<string, Who & { first: { d: string; v: number }; last: { d: string; v: number }; readings: number; all: { d: string; v: number }[] }>();
  const weeksBy = new Map<string, Who & { weeks: Set<number> }>();
  const courseGaps = new Map<string, number[]>();
  const holeStats = new Map<string, { course: string; hole: number; par: number; over: number; n: number; birdies: number }>();
  const rivalries = new Map<string, { a: string; b: string; aId: string; aWins: number; bWins: number; halved: number }>();

  // 212.168: the year edition's extras, gathered on the same pass
  const yr: ClubYearExtras | null = isYearPeriod(period) ? { year: Number(period.key.slice(0, 4)), gamesByMonth: Array(12).fill(0), courses: 0, mostPlayedCourse: null, regulars: 0, grossBirdies: 0, holesPlayed: 0, busiestMonth: null, firstGame: null, lastGame: null } : null;
  const courseGames = new Map<string, number>();
  for (const { game, players, altScores = [] } of games) {
    const nh = game.holes_meta?.length ?? 18;
    const date = String((game as { played_at?: string }).played_at || "").slice(0, 10);
    const course = game.course || "";
    if (yr) {
      const m = Number(date.slice(5, 7)); if (m >= 1 && m <= 12) yr.gamesByMonth[m - 1]++;
      if (course) courseGames.set(course, (courseGames.get(course) || 0) + 1);
      if (!yr.firstGame || date < yr.firstGame) yr.firstGame = date;
      if (!yr.lastGame || date > yr.lastGame) yr.lastGame = date;
    }
    const holes = (game.holes_meta || []).map((h: { n?: number; par: number; si?: number | null }, i: number) => ({ hole_number: h.n ?? i + 1, par: h.par, stroke_index: h.si ?? null }));
    // Alternate shot: the scores belong to the PAIR — the round counts (games, rounds, attendance, rivalries)
    // but feeds no individual scoring statistic. (210.2)
    const individual = countsForIndividualStats(game.game_type);
    // 212.2: in a one-ball format (alternate shot, scramble) the score lives with the side / team (canonical store),
    // and players' own cards are empty — so each player carries their side's card. The round then counts (games,
    // rounds, attendance) but feeds no individual statistic (`individual` is false for these formats).
    const oneBall = game.game_type === "alt_shot" || game.game_type === "scramble";
    const cardOf = (p: Player): (number | null)[] => {
      if (!oneBall) return p.scores as (number | null)[];
      const k = pkey(p);
      const f = (game.foursomes || []).find((x) => x.a.includes(k) || x.b.includes(k));
      const side = f ? canonicalAltShotGross(altScores, f.id, f.a.includes(k) ? "a" : "b", nh, null) : [];
      // older alternate-shot games (before the canonical store, 0140) kept the scores on the players' own cards
      return side.some((x) => x != null) ? side : (p.scores as (number | null)[]);
    };
    const sideKey = (p: Player): string => { const k = pkey(p); const f = (game.foursomes || []).find((x) => x.a.includes(k) || x.b.includes(k)); return f ? `${f.id}${f.a.includes(k) ? "a" : "b"}` : k; };
    const sidesCounted = new Set<string>();
    for (const p0 of players) {
      const p = oneBall ? ({ ...p0, scores: cardOf(p0) } as Player) : p0;
      if (!isRound(p, nh)) continue;
      rounds++;
      if (!isFullCard(p.scores, nh)) shortenedRounds++;
      const uid = (p as { user_id?: string | null }).user_id ?? null;
      const who: Who = { name: p.display_name, userId: uid };
      const raw = (p.scores as (number | null)[]).slice(0, nh);
      const scores = raw.map(holeScore);
      const gross = scores.reduce<number>((a, b) => a + (b ?? 0), 0);
      // Whole-number course handicap — the recap's own rule (lib/game-highlights: Math.round(chBasis)).
      const basis = clubIndividualHandicap(p, game.course_par, nh);
      const ch = basis == null ? null : Math.round(basis);
      const net = ch == null ? null : gross - ch;
      if (individual && isFull18(p, nh)) {
        if (!bestGross || gross < bestGross.score) bestGross = { ...who, score: gross, course, date };
        if (net != null && (!bestNet || net < bestNet.score)) bestNet = { ...who, score: net, course, date, gross };
      }
      const alloc = ch == null ? null : allocateStrokes(holes, ch);
      // holes scored: a shared card (scramble / alternate shot) counts once per side, not once per player on it
      if (yr && (!oneBall || !sidesCounted.has(`${game.id}#${sideKey(p0)}`))) { yr.holesPlayed += scores.filter((s) => s != null).length; if (oneBall) sidesCounted.add(`${game.id}#${sideKey(p0)}`); }
      if (individual) scores.forEach((s, i) => {
        const h = holes[i]; if (!h || s == null) return;
        if (yr && uid && s <= h.par - 1) yr.grossBirdies++;   // members' own cards only (guests have no account)
        const key = `${course}#${h.hole_number}`;
        const hs = holeStats.get(key) || { course, hole: h.hole_number, par: h.par, over: 0, n: 0, birdies: 0 };
        hs.over += s - h.par; hs.n++; if (s <= h.par - 1) hs.birdies++;
        holeStats.set(key, hs);
      });
      if (!uid) continue;   // per-member lists: members only (guests have no account)
      members.add(uid);
      if (individual && alloc) {
        const nb = scores.filter((s, i) => s != null && holes[i] && s - (alloc[holes[i].hole_number] || 0) <= holes[i].par - 1).length;
        const b = netBirdies.get(uid) || { ...who, count: 0, rounds: 0 }; b.count += nb; b.rounds = (b.rounds || 0) + 1; netBirdies.set(uid, b);
      }
      const r = roundsBy.get(uid) || { ...who, count: 0 }; r.count++; roundsBy.set(uid, r);
      const hi = indexOf(p);
      if (hi != null) {
        const x = indexBy.get(uid) || { ...who, first: { d: date, v: hi }, last: { d: date, v: hi }, readings: 0, all: [] };
        x.readings++; x.all.push({ d: date, v: hi });
        if (date < x.first.d) x.first = { d: date, v: hi }; if (date >= x.last.d) x.last = { d: date, v: hi };
        indexBy.set(uid, x);
      }
      const w = weeksBy.get(uid) || { ...who, weeks: new Set<number>() }; w.weeks.add(weekOf(date)); weeksBy.set(uid, w);
    }
    // standouts and how hard the course played — the recap's own measure
    try {
      const h = buildHighlights(game, players);
      if (h.standouts?.basis === "field") {
        standoutCount += h.standouts.rows.length;
        for (const s of h.standouts.rows) if (!bestStandout || s.better > bestStandout.better) bestStandout = { name: s.name, userId: null, better: s.better, date };
        if (h.standouts.fieldGap != null) { const g = courseGaps.get(course) || []; g.push(h.standouts.fieldGap); courseGaps.set(course, g); }
      }   // under 8 players there's no field measure, so nothing is counted
    } catch { /* a malformed game never breaks the report */ }
    // rivalries — singles between members
    try {
      for (const o of matchOutcomes(game, players, altScores)) {
        if (o.kind !== "singles" || !o.a[0]?.userId || !o.b[0]?.userId) continue;
        const [x, y] = [o.a[0], o.b[0]].sort((m, n) => (m.userId! < n.userId! ? -1 : 1));
        const key = `${x.userId}|${y.userId}`;
        const rv = rivalries.get(key) || { a: x.name, b: y.name, aId: x.userId!, aWins: 0, bWins: 0, halved: 0 };
        if (o.winner === "halved") rv.halved++;
        else { const winnerId = (o.winner === "a" ? o.a : o.b)[0].userId; if (winnerId === rv.aId) rv.aWins++; else rv.bWins++; }
        rivalries.set(key, rv);
      }
    } catch { /* ignore */ }
  }

  const top = <T extends { count: number; name: string }>(m: Map<string, T>) => [...m.values()].filter((x) => x.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0] ?? null;
  // 212.172 (owner, Dec 25): improvement is the PERCENTAGE drop between the average index over a member's first half of
  // club rounds and their second half — three strokes off an 8 is a bigger feat than off a 24, and two averages are
  // steadier than two single readings. A 3.0 floor on the first-half average keeps a scratch golfer's half a stroke from
  // reading as 50%. `first`/`last` on the card are those two averages.
  const halfAvg = (xs: { d: string; v: number }[]): [number, number] => { const s = xs.slice().sort((a, b) => a.d.localeCompare(b.d)); /* same-day readings keep load order (by game id) */ const m = Math.floor(s.length / 2); const avg = (y: typeof s) => y.reduce((t, z) => t + z.v, 0) / y.length; return [Math.round(avg(s.slice(0, m)) * 10) / 10, Math.round(avg(s.slice(m)) * 10) / 10]; };
  const improvers = [...indexBy.values()].filter((x) => x.readings >= MIN.improvedReadings).map((x) => { const [a, b] = halfAvg(x.all); return { ...x, first: { d: x.first.d, v: a }, last: { d: x.last.d, v: b } }; })
    .filter((x) => x.last.v < x.first.v - 0.05 && x.first.v >= 3);
  const pctOf = (x: { first: { v: number }; last: { v: number } }) => (x.first.v - x.last.v) / x.first.v;
  const improvedAll = improvers.sort((a, b) => pctOf(b) - pctOf(a) || (b.first.v - b.last.v) - (a.first.v - a.last.v) || a.name.localeCompare(b.name));
  const improved = improvedAll[0];
  const toughest = [...courseGaps.entries()].filter(([, g]) => g.length >= MIN.toughestGames)
    .map(([course, g]) => ({ course, fieldGap: Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 10) / 10, games: g.length }))
    .sort((a, b) => b.fieldGap - a.fieldGap)[0] ?? null;
  const holesRanked = [...holeStats.values()].filter((h) => h.n >= MIN.holeRounds);   // enough rounds to mean something
  const nemesis = holesRanked.map((h) => ({ course: h.course, hole: h.hole, par: h.par, vsPar: Math.round((h.over / h.n) * 10) / 10, rounds: h.n })).sort((a, b) => b.vsPar - a.vsPar)[0] ?? null;
  const birdied = holesRanked.filter((h) => h.birdies > 0).sort((a, b) => b.birdies - a.birdies)[0];
  const pairs = [...rivalries.values()].map((r) => ({ ...r, played: r.aWins + r.bWins + r.halved, gap: Math.abs(r.aWins - r.bWins) }));
  const rivalryAll = pairs.filter((r) => r.played >= MIN.rivalryMatches).sort((x, y) => x.gap - y.gap || y.played - x.played || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  const rivalry = rivalryAll[0];
  const streakAll = [...weeksBy.values()].map((w) => {
    const ws = [...w.weeks].sort((a, b) => a - b); let best = 0, run = 0, prev = -9;
    for (const x of ws) { run = x === prev + 1 ? run + 1 : 1; prev = x; best = Math.max(best, run); }
    return { name: w.name, userId: w.userId, weeks: best };
  }).filter((x) => x.weeks >= MIN.streakWeeks).sort((a, b) => b.weeks - a.weeks || a.name.localeCompare(b.name));
  const streak = streakAll[0] ?? null;

  if (yr) {
    yr.courses = courseGames.size;
    const mp = [...courseGames.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    yr.mostPlayedCourse = mp ? { course: mp[0], games: mp[1] } : null;
    yr.regulars = [...roundsBy.values()].filter((r) => r.count >= 5).length;
    yr.topRounds = [...roundsBy.values()].filter((r) => r.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5).map((r) => ({ name: r.name, count: r.count }));
    yr.topStreaks = streakAll.slice(0, 5).map((s) => ({ name: s.name, weeks: s.weeks }));
    yr.topImproved = improvedAll.slice(0, 3).map((x) => ({ name: x.name, from: x.first.v, to: x.last.v, readings: x.readings, pct: Math.round(pctOf(x) * 100) }));
    const fmt = new Map<string, number>(); for (const { game } of games) { const l = gameTypeLabel(game.game_type as never); fmt.set(l, (fmt.get(l) || 0) + 1); }
    yr.formats = [...fmt.entries()].map(([format, games]) => ({ format, games })).sort((a, b) => b.games - a.games || a.format.localeCompare(b.format));
    yr.topRivalries = rivalryAll.slice(0, 3).map((r) => ({ a: r.a, b: r.b, aWins: r.aWins, bWins: r.bWins, halved: r.halved, matches: r.played }));
    const bm = yr.gamesByMonth.reduce((best, n, i) => (n > best.games ? { month: i + 1, games: n } : best), { month: 0, games: 0 });
    yr.busiestMonth = bm.games > 0 ? bm : null;
  }
  return {
    ...(yr ? { year: yearRounds ? { ...yr, rounds: yearRounds } : yr } : {}),
    club, period, games: games.length, rounds, members: members.size, bestGross, bestNet, shortenedRounds,
    standouts: { count: standoutCount, best: bestStandout },
    mostNetBirdies: top(netBirdies), mostRounds: top(roundsBy),
    mostImproved: improved ? { name: improved.name, userId: improved.userId, from: improved.first.v, to: improved.last.v, readings: improved.readings } : null,
    toughestCourse: toughest, nemesisHole: nemesis,
    mostBirdiedHole: birdied ? { course: birdied.course, hole: birdied.hole, birdies: birdied.birdies, rounds: birdied.n } : null,
    closestRivalry: rivalry ? { a: rivalry.a, b: rivalry.b, aWins: rivalry.aWins, bWins: rivalry.bWins, halved: rivalry.halved, matches: rivalry.played } : null,
    waiting: { rivalry: !rivalry && pairs.length > 0, improved: !improved && [...indexBy.values()].some((x) => x.readings > 0 && x.readings < MIN.improvedReadings), toughest: !toughest && courseGaps.size > 0 },
    longestStreak: streak,
    standings: rankBy(seasonStandings(input.map((x) => x.game), Object.fromEntries(input.map((x) => [x.game.id, x.players]))), "wins")
      .filter((x) => x.place != null).slice(0, 5).map(({ row }) => ({ name: row.name, wins: row.wins, games: row.games, avgPts: row.avgPts, matchRecord: `${row.matchW}–${row.matchL}–${row.matchH}` })),
  };
}

/** The club report's statement of the rule (210.6, owner) — on the club page and in the email, word for word. */
export function completedRoundsNote(r: Pick<ClubReport, "shortenedRounds">): string {
  return `Best scores and standout rounds count completed 18-hole rounds only${r.shortenedRounds ? ` — ${r.shortenedRounds} shortened round${r.shortenedRounds === 1 ? "" : "s"} this period ${r.shortenedRounds === 1 ? "wasn't" : "weren't"} counted.` : "."}`;
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** The basis under each award (210.7, owner-approved mock) — club page and email, word for word. */
export const basis = {
  improved: (r: ClubReport) => (r.mostImproved?.readings ? `over ${plural(r.mostImproved.readings, "round")}` : null),
  netBirdies: (r: ClubReport) => (r.mostNetBirdies?.rounds ? `in ${plural(r.mostNetBirdies.rounds, "round")}` : null),
  toughest: (r: ClubReport) => (r.toughestCourse?.games ? `over ${plural(r.toughestCourse.games, "game")}` : null),
  hole: (h: { rounds?: number } | null) => (h?.rounds ? `${plural(h.rounds, "round")} played` : null),
  rivalry: (r: ClubReport) => (r.closestRivalry?.matches ? plural(r.closestRivalry.matches, "match", "matches") : null),
};
/** What the report is waiting for (said once): the rivalry sentence, and the rest. */
export function rivalryWaiting(r: ClubReport): string | null {
  return r.waiting?.rivalry ? `Not enough matches yet for a rivalry — it needs ${MIN.rivalryMatches} between the same two players.` : null;
}
export function waitingNote(r: ClubReport): string | null {
  const parts = [r.waiting?.improved ? `Most improved needs ${MIN.improvedReadings} handicap readings in the period` : null,
    r.waiting?.toughest ? `the toughest course, ${MIN.toughestGames} games there` : null].filter(Boolean) as string[];
  if (!parts.length) return null;
  const t = parts.join("; ");
  return t.charAt(0).toUpperCase() + t.slice(1) + ".";
}
