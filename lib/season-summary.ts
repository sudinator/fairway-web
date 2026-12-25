import { completePenaltyRound, penaltyRate } from "./round-penalties";
// Year-end season summary (205.0). Pure; every figure comes from the engine's own functions
// (roundDifferential, runningHandicap, adjustedGross, badgesForRound) applied to the golfer's rounds
// for a calendar year, Jan 1 – Dec 31. Cards are built only where the data supports them; a season
// under the floor (5 rounds) gets the short version. No money anywhere (owner, Oct 13). Club comparisons: totals for everyone, YOUR rank only when
// it is top three, never on the share card.
import { roundDifferential, runningHandicap, adjustedGross, handicapRounds, girStats, firStats, scrambleStats, sandSaveStats, puttsOf, pensOf, ptsOf, played, type Round } from "./golf";
import { prepareRounds } from "./round-prep";
import { badgesForRound, BADGES } from "./badges";

export const SEASON_FLOOR = 5;

export type SeasonInput = {
  year: number;
  name: string;
  rounds: Round[];                       // the golfer's finished rounds, any year (filtered here)
  /** Match results this year, from games the golfer played: opponent name and whether they won / lost / halved. */
  matches?: { opponentId?: string; opponent: string; result: "won" | "lost" | "halved"; played_at: string; gameId?: string }[];
  /** Club-wide context (optional). */
  /** Every club the golfer belongs to, with the club's rounds that year and the golfer's own (205.2). */
  clubs?: { id?: string; name: string; totalRounds: number; members: number; myRounds: number; myRank: number | null }[];
  /** 212.172 (owner, Dec 25): which club each of the golfer's GAMES belongs to — a game round counts for the game's club;
   *  a solo round is "on your own", filed under whatever club was selected when it was logged, and says so. */
  gameClubs?: Record<string, string>;
  playedWithMost?: { name: string; rounds: number; gameIds?: string[] } | null;
  /** 212.7: scramble / alternate-shot rounds (lib/team-rounds) — counted as PLAYED, never in a personal statistic. */
  teamRounds?: { date: string; course: string; holes: number; gameId?: string; groupId?: string | null }[];
  /** 212.151 (owner, Dec 13): the GHIN index the golfer entered in their profile — shown beside BNN's own ("BNN calculated
   *  handicap: x and GHIN: y"); GHIN is the source of truth, BNN's index converges with it over time. */
  ghinIndex?: number | null;
};

/** 212.171 (owner, Dec 25): "every data point can be clickable and shows the underlying data" — a drill is the rounds
 *  (or holes, or games) behind a figure, by id, in the order the list should show them. */
export type SeasonDrill =
  | { kind: "rounds"; title: string; roundIds: string[]; note?: string }
  | { kind: "holes"; title: string; holes: { roundId: string; hole: number; par: number; strokes: number; date: string; course: string }[] }
  | { kind: "games"; title: string; games: { gameId: string; date: string; label: string }[] }
  | { kind: "courses"; title: string; courses: { course: string; roundIds: string[]; teamRounds: number }[] }
  /** 212.173: a card's list — one section per figure on the card */
  | { kind: "sections"; title: string; sections: SeasonDrill[] };

export type SeasonCard =
  | { kind: "headline"; rounds: number; holes: number; hours: number | null; courses: number; teamRounds?: number;
      /** 212.151 (owner): rounds scored hole by hole in BNN — a round entered as a gross score only wasn't "played" using BNN */
      scoredInBnn?: number;
      drills?: { rounds: SeasonDrill; holes: SeasonDrill; courses: SeasonDrill; scoredInBnn: SeasonDrill; teamRounds?: SeasonDrill } }
  | { kind: "index"; start: number | null; end: number | null; low: number | null; lowDate: string | null; series: { date: string; index: number }[];
      /** Build-up year: the index became "established" (20 differentials) on this date; start is null and the trend runs from here. */
      establishedOn: string | null; establishedAt: number | null;
      /** 212.151: the GHIN index from the golfer's profile, shown beside BNN's calculated one; null when not entered. */
      ghin?: number | null;
      /** Every season round with a differential, in date order — the Dashboard's Scoring Form, for the season. */
      diffs: { date: string; course: string; value: number; roundId?: string }[];
      drills?: { low?: SeasonDrill; series: SeasonDrill; diffs: SeasonDrill } }
  | { kind: "best"; course: string; tee: string | null; par: number | null; date: string; gross: number | null; differential: number; indexAfter: number | null; roundId?: string;
      /** That round's stats beside the season's — "what you can do when…". Each null when not recorded. */
      stats: { label: string; day: string; season: string; better: boolean }[] }
  | { kind: "birdies"; birdies: number; eaglesOrBetter: number; favouriteHole: { course: string; hole: number; count: number } | null;
      /** The most recent five birdies-or-better, newest first. */
      recent: { date: string; course: string; hole: number; par: number; strokes: number; roundId?: string }[];
      drills?: { all: SeasonDrill; eagles: SeasonDrill; favouriteHole?: SeasonDrill } }
  | { kind: "grind"; puttsPerRound: { first: number; last: number } | null; fairwayPct: number | null; mostImproved: string | null;
      /** Putts per full round in date order (rounds with putts on all 18). */
      putts: { date: string; course: string; value: number; roundId?: string }[];
      drills?: { firstFive?: SeasonDrill; lastFive?: SeasonDrill; fairways?: SeasonDrill; improved?: SeasonDrill } }
  | { kind: "headToHead"; won: number; lost: number; halved: number; rival: { name: string; won: number; lost: number; halved: number } | null;
      drills?: { won: SeasonDrill; lost: SeasonDrill; halved: SeasonDrill; rival?: SeasonDrill } }
  | { kind: "badges"; earned: { key: string; label: string; icon: string; tier: string; roundId?: string }[]; rarest: { key: string; label: string; icon: string; tier: string; roundId?: string } | null }
  | { kind: "club"; clubs: { name: string; totalRounds: number; members: number; myRounds: number; topThree: number | null; drill?: SeasonDrill;
      /** 212.172: rounds in this club's games, and solo rounds filed here, told apart */
      gameRounds?: number; soloRounds?: number; gameDrill?: SeasonDrill; soloDrill?: SeasonDrill }[]; playedWithMost: { name: string; rounds: number; drill?: SeasonDrill } | null }
  | { kind: "closing"; target: string }
  | { kind: "short"; rounds: number; drill?: SeasonDrill };

export type SeasonSummary = {
  year: number; name: string; rounds: number; cards: SeasonCard[];
  /** The share card's facts — never money, never rank. */
  share: { rounds: number; courses: number; indexStart: number | null; indexEnd: number | null; ghin?: number | null; bestDifferential: number | null; birdies: number; favouriteCourse: string | null; badges: number };
};

const inYear = (iso: string, year: number) => (iso || "").slice(0, 4) === String(year);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function buildSeasonSummary(input: SeasonInput): SeasonSummary {
  const { year, name } = input;
  // Same rounds, prepared the same way, as the Dashboard: recv allocated, then handicapRounds().
  const all = handicapRounds(prepareRounds(input.rounds.filter((r) => (r.status ?? "final") === "final")));
  const season = all.filter((r) => inYear(r.played_at, year)).sort((a, b) => a.played_at.localeCompare(b.played_at));
  const cards: SeasonCard[] = [];
  const birdieCount = (rs: Round[]) => rs.reduce((n, r) => n + r.holes.filter((h) => h.strokes != null && h.strokes > 0 && h.strokes === h.par - 1).length, 0);
  // 212.7: team rounds (scramble / alternate shot) this year — played, so they count in rounds, holes and courses
  const team = (input.teamRounds || []).filter((t) => inYear(t.date, year));
  const courses = Array.from(new Set([...season.map((r) => r.course), ...team.map((t) => t.course)]));
  const byCourse = new Map<string, number>(); for (const r of season) byCourse.set(r.course, (byCourse.get(r.course) || 0) + 1);
  const favouriteCourse = Array.from(byCourse.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // 212.171: the rounds behind a figure, as a drill
  const ids = (rs: Round[]) => rs.map((r) => r.id);
  const roundsDrill = (title: string, rs: Round[], note?: string): SeasonDrill => ({ kind: "rounds", title, roundIds: ids(rs), ...(note ? { note } : {}) });
  const teamNote = team.length ? `${team.length} team round${team.length === 1 ? "" : "s"} (scramble / alternate shot) counted too — opened from the game` : undefined;
  const teamDrill: SeasonDrill | undefined = team.length ? { kind: "games", title: "Team rounds", games: team.map((t) => ({ gameId: t.gameId || "", date: t.date, label: `${t.course} · ${t.holes} holes` })).filter((g) => g.gameId) } : undefined;
  // The floor gates the PERSONAL statistics — they need personal rounds; the totals include team rounds.
  if (season.length < SEASON_FLOOR) {
    cards.push({ kind: "short", rounds: season.length + team.length, drill: roundsDrill("Your rounds this year", season, teamNote) });
    return { year, name, rounds: season.length + team.length, cards, share: { rounds: season.length + team.length, courses: courses.length, indexStart: null, indexEnd: null, bestDifferential: null, birdies: birdieCount(season), favouriteCourse, badges: 0 } };
  }

  // Headline
  const holes = season.reduce((n, r) => n + r.holes.filter((h) => h.strokes != null && h.strokes > 0).length, 0) + team.reduce((n, t) => n + t.holes, 0);
  // 212.151: hole-by-hole rounds (9+ holes scored) are the ones "scored using BNN"; team rounds are scored in BNN too
  const scoredInBnn = season.filter((r) => r.holes.filter((h) => h.strokes != null && h.strokes > 0).length >= 9).length + team.length;
  const byCourseRounds = new Map<string, Round[]>(); for (const r of season) byCourseRounds.set(r.course, [...(byCourseRounds.get(r.course) || []), r]);
  const teamByCourse = new Map<string, number>(); for (const t of team) teamByCourse.set(t.course, (teamByCourse.get(t.course) || 0) + 1);
  cards.push({ kind: "headline", rounds: season.length + team.length, holes, hours: null, courses: courses.length, scoredInBnn, ...(team.length ? { teamRounds: team.length } : {}),
    drills: {
      rounds: roundsDrill("Your rounds this year", season, teamNote),
      holes: roundsDrill("Every hole you scored, by round", season, teamNote),
      courses: { kind: "courses", title: "Where you played", courses: courses.map((c) => ({ course: c, roundIds: ids(byCourseRounds.get(c) || []), teamRounds: teamByCourse.get(c) || 0 })).sort((a, b) => (b.roundIds.length + b.teamRounds) - (a.roundIds.length + a.teamRounds) || a.course.localeCompare(b.course)) },
      scoredInBnn: roundsDrill("Scored hole by hole in BNN", season.filter((r) => r.holes.filter((h) => h.strokes != null && h.strokes > 0).length >= 9), teamNote),
      ...(teamDrill ? { teamRounds: teamDrill } : {}),
    } });

  // Index journey: the running index after each round of the season, using every round to date
  // (the best-8-of-20 window can reach back into the prior year — that is the rule, not a leak).
  const before = all.filter((r) => r.played_at < `${year}-01-01`);
  const diffCount = (rs: Round[]) => rs.filter((r) => roundDifferential(r) != null).length;
  const establishedBefore = diffCount(before) >= 20;
  const start = establishedBefore ? runningHandicap(before).index : null;
  let establishedOn: string | null = null, establishedAt: number | null = null;
  const full: { date: string; index: number; id: string }[] = [];
  for (let i = 0; i < season.length; i++) {
    const upTo = [...before, ...season.slice(0, i + 1)];
    const idx = runningHandicap(upTo).index;
    if (idx != null) full.push({ date: season[i].played_at, index: idx, id: season[i].id });
    if (!establishedBefore && establishedOn == null && diffCount(upTo) >= 20) { establishedOn = season[i].played_at; establishedAt = idx; }
  }
  // Trend only from establishment: below 20 differentials the WHS table deliberately starts low and
  // rises as rounds arrive, which is the sample filling in, not the golfer getting worse.
  const series = establishedBefore ? full : establishedOn ? full.filter((s) => s.date >= establishedOn!) : [];
  const end = full.length ? full[full.length - 1].index : null;
  const lowPt = series.length ? series.reduce((a, b) => (b.index < a.index ? b : a)) : null;
  const diffs = season.map((r) => ({ date: r.played_at, course: r.course, d: roundDifferential(r), roundId: r.id })).filter((x): x is { date: string; course: string; d: number; roundId: string } => x.d != null).map((x) => ({ date: x.date, course: x.course, value: r1(x.d), roundId: x.roundId }));
  const ghin = input.ghinIndex ?? null;
  const lowRound = lowPt ? season.find((r) => r.id === lowPt.id) ?? null : null;   // by id: two rounds on one day are told apart
  cards.push({ kind: "index", start, end, low: lowPt?.index ?? null, lowDate: lowPt?.date ?? null, series, establishedOn, establishedAt, diffs, ghin,
    drills: {
      ...(lowRound ? { low: roundsDrill(`Your season low — ${lowPt!.index} after this round`, [lowRound]) } : {}),
      series: roundsDrill("The rounds that moved your index", season.filter((r) => series.some((s) => s.date === r.played_at)), "your index after each of these rounds is the line on the card"),
      diffs: roundsDrill("Every round with a differential", season.filter((r) => roundDifferential(r) != null)),
    } });

  // Best day: lowest differential
  const withDiff = season.map((r) => ({ r, d: roundDifferential(r) })).filter((x): x is { r: Round; d: number } => x.d != null);
  if (withDiff.length) {
    const best = withDiff.reduce((a, b) => (b.d < a.d ? b : a));
    // 212.151: BNN's index after the best day only once it was established (20 differentials) — before that it is the WHS
    // build-up table, which starts low (a 3-round 5.5 for a golfer whose GHIN index was 9), and reads as a real index
    const establishedBy = establishedBefore ? "" : establishedOn;
    const after = establishedBy != null && best.r.played_at >= establishedBy ? full.find((s) => s.date === best.r.played_at)?.index ?? null : null;
    // The engine's own stat functions, on the best round and on the whole season, so the card shows
    // the gap. A stat is shown only when the best round recorded it.
    const frac = (x: { hit: number; total: number }) => (x.total ? x.hit / x.total : null);
    const pctS = (v: number | null) => (v == null ? "" : `${Math.round(v * 100)}%`);
    const statRows: { label: string; day: string; season: string; better: boolean }[] = [];
    // Net score and Stableford points, on 18-hole rounds with hole scores (the engine's ptsOf uses the
    // allocated strokes from prepareRounds). Season figures are the averages over the same kind of round.
    const full18 = (r: Round) => played(r).length >= 18;
    const netOf = (r: Round) => (r.course_handicap != null ? played(r).reduce((n, h) => n + (h.strokes || 0), 0) - r.course_handicap : null);
    const avgOf = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    if (full18(best.r)) {
      const s18 = season.filter(full18);
      const bn = netOf(best.r), an = avgOf(s18.map(netOf));
      if (bn != null && an != null) statRows.push({ label: "Net score", day: String(bn), season: String(r1(an)), better: bn < an });
      const bs = ptsOf(best.r), as = avgOf(s18.map(ptsOf));
      if (as != null) statRows.push({ label: "Stableford points", day: String(bs), season: String(r1(as)), better: bs > as });
    }
    // Percentages where the samples are large (fairways, greens); counts where they are small
    // (scrambling, sand saves) — "0 of 1" is honest where "0%" misleads (owner, Oct 13).
    const pair = (label: string, f: (rs: Round[]) => { hit: number; total: number }, asCount = false) => {
      const day = f([best.r]), all = f(season);
      const d1 = frac(day), sAll = frac(all);
      if (d1 == null || sAll == null) return;
      statRows.push({ label, day: asCount ? `${day.hit} of ${day.total}` : pctS(d1), season: asCount && all.total < 50 ? `${all.hit} of ${all.total}` : pctS(sAll), better: d1 > sAll });
    };
    pair("Fairways", firStats); pair("Greens in regulation", girStats); pair("Scrambling", scrambleStats, true); pair("Sand saves", sandSaveStats, true);
    const fullPutts = (r: Round) => (played(r).length >= 18 && played(r).every((h) => h.putts != null) ? puttsOf(r) : null);
    const bp = fullPutts(best.r); const sp = season.map(fullPutts).filter((x): x is number => x != null);
    if (bp != null && sp.length) { const avgP = sp.reduce((a, b) => a + b, 0) / sp.length; statRows.push({ label: "Putts", day: String(bp), season: String(r1(avgP)), better: bp < avgP }); }
    const bpen = completePenaltyRound(best.r,18) ? pensOf(best.r) : null;
    // 212.148: the season side is the per-hole rate across every hole with stats, per 18 holes
    if (bpen != null) { const avgPen = penaltyRate(season).per18; if (avgPen != null) statRows.push({ label: "Penalties", day: String(bpen), season: String(r1(avgPen)), better: bpen < avgPen }); }
    cards.push({ kind: "best", roundId: best.r.id, course: best.r.course, tee: best.r.tee_name ?? null, par: best.r.course_par ?? (played(best.r).length >= 18 ? played(best.r).reduce((n, h) => n + h.par, 0) : null), date: best.r.played_at, gross: best.r.gross_score ?? played(best.r).reduce((n, h) => n + (h.strokes || 0), 0), differential: r1(best.d), indexAfter: after, stats: statRows });
  }

  // Birdies and better
  const birdies = birdieCount(season);
  const eagles = season.reduce((n, r) => n + r.holes.filter((h) => h.strokes != null && h.strokes > 0 && h.strokes <= h.par - 2).length, 0);
  const holeCounts = new Map<string, number>();
  for (const r of season) for (const h of r.holes) if (h.strokes != null && h.strokes > 0 && h.strokes <= h.par - 1) { const k = `${r.course}|${h.hole_number}`; holeCounts.set(k, (holeCounts.get(k) || 0) + 1); }
  const fav = Array.from(holeCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  const allBob = season.flatMap((r) => r.holes.filter((h) => h.strokes != null && h.strokes > 0 && h.strokes <= h.par - 1).map((h) => ({ date: r.played_at, course: r.course, hole: h.hole_number, par: h.par, strokes: h.strokes as number, roundId: r.id })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.hole - a.hole);
  const recent = allBob.slice(0, 5);
  const favKey = fav && fav[1] >= 2 ? fav[0] : null;
  if (birdies + eagles > 0) cards.push({ kind: "birdies", birdies, eaglesOrBetter: eagles, favouriteHole: fav && fav[1] >= 2 ? { course: fav[0].split("|")[0], hole: Number(fav[0].split("|")[1]), count: fav[1] } : null, recent,
    drills: {
      all: { kind: "holes", title: "Every birdie or better", holes: allBob },
      eagles: { kind: "holes", title: "Eagles or better", holes: allBob.filter((h) => h.strokes <= h.par - 2) },
      ...(favKey ? { favouriteHole: { kind: "holes", title: `Hole ${favKey.split("|")[1]} at ${favKey.split("|")[0]}`, holes: allBob.filter((h) => `${h.course}|${h.hole}` === favKey) } } : {}),
    } });

  // The grind: putts per round, first five vs last five; fairway %; most improved
  const roundPutts = (r: Round) => { const hs = r.holes.filter((h) => h.putts != null); return hs.length >= 18 ? hs.reduce((n, h) => n + (h.putts || 0), 0) : null; };
  const puttsSeries = season.map((r) => ({ date: r.played_at, course: r.course, value: roundPutts(r), roundId: r.id })).filter((x): x is { date: string; course: string; value: number; roundId: string } => x.value != null);
  const pr = puttsSeries.map((x) => x.value);
  const puttsPerRound = pr.length >= 10 ? { first: r1(pr.slice(0, 5).reduce((a, b) => a + b, 0) / 5), last: r1(pr.slice(-5).reduce((a, b) => a + b, 0) / 5) } : null;
  const fwS = firStats(season);
  const fairwayPct = fwS.total >= 50 ? Math.round((fwS.hit / fwS.total) * 100) : null;
  const halves = [withDiff.slice(0, Math.floor(withDiff.length / 2)), withDiff.slice(Math.floor(withDiff.length / 2))];
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const d1 = mean(halves[0].map((x) => x.d)), d2 = mean(halves[1].map((x) => x.d));
  const mostImproved = d1 != null && d2 != null && d2 < d1 - 0.5 ? `Your average differential fell from ${r1(d1)} to ${r1(d2)} over the season` : puttsPerRound && puttsPerRound.last < puttsPerRound.first - 0.5 ? `Putting: ${puttsPerRound.first} → ${puttsPerRound.last} per round` : null;
  if (puttsPerRound || fairwayPct != null || mostImproved) {
    const byId = (xs: { roundId: string }[]) => xs.map((x) => x.roundId);
    const fwRounds = season.filter((r) => firStats([r]).total > 0);
    cards.push({ kind: "grind", puttsPerRound, fairwayPct, mostImproved, putts: puttsSeries, drills: {
      ...(puttsPerRound ? { firstFive: { kind: "rounds", title: "Your first five rounds with putts", roundIds: byId(puttsSeries.slice(0, 5)) }, lastFive: { kind: "rounds", title: "Your last five rounds with putts", roundIds: byId(puttsSeries.slice(-5)) } } : {}),
      ...(fairwayPct != null ? { fairways: roundsDrill("Rounds with fairways recorded", fwRounds) } : {}),
      ...(mostImproved && d1 != null && d2 != null && d2 < d1 - 0.5 ? { improved: { kind: "rounds", title: "First half → second half of the season", roundIds: [...halves[0], ...halves[1]].map((x) => x.r.id), note: `average differential ${r1(d1)} in the first ${halves[0].length}, ${r1(d2)} in the last ${halves[1].length}` } } : {}),
    } });
  }

  // Head to head
  const ms = (input.matches || []).filter((m) => inYear(m.played_at, year));
  if (ms.length) {
    const tally = (xs: typeof ms) => ({ won: xs.filter((m) => m.result === "won").length, lost: xs.filter((m) => m.result === "lost").length, halved: xs.filter((m) => m.result === "halved").length });
    const byOpp = new Map<string, typeof ms>(); for (const m of ms) byOpp.set(m.opponentId ?? m.opponent, [...(byOpp.get(m.opponentId ?? m.opponent) || []), m]);
    const rivalEntry = Array.from(byOpp.entries()).sort((a, b) => b[1].length - a[1].length)[0];
    const rival = rivalEntry && rivalEntry[1].length >= 2 ? { name: rivalEntry[1][rivalEntry[1].length - 1].opponent, ...tally(rivalEntry[1]) } : null;
    const gamesOf = (title: string, xs: typeof ms): SeasonDrill => ({ kind: "games", title, games: xs.filter((m) => m.gameId).map((m) => ({ gameId: m.gameId!, date: m.played_at, label: `${m.result === "won" ? "Won" : m.result === "lost" ? "Lost" : "Halved"} v ${m.opponent}` })).sort((a, b) => b.date.localeCompare(a.date)) });
    cards.push({ kind: "headToHead", ...tally(ms), rival, drills: {
      won: gamesOf("Matches won", ms.filter((m) => m.result === "won")), lost: gamesOf("Matches lost", ms.filter((m) => m.result === "lost")), halved: gamesOf("Matches halved", ms.filter((m) => m.result === "halved")),
      ...(rivalEntry && rival ? { rival: gamesOf(`You v ${rival.name}`, rivalEntry[1]) } : {}),
    } });
  }

  // Badges earned this season (replaying the engine's awards in order)
  const earnedKeys = new Map<string, string>();   // badge → the round that earned it first (212.171)
  for (const r of season) for (const a of badgesForRound(all, r.id)) if (a.kind !== "count" && !earnedKeys.has(a.key)) earnedKeys.set(a.key, r.id);
  const tierRank: Record<string, number> = { common: 0, uncommon: 1, rare: 2, elite: 3, epic: 3, legendary: 4 };
  const earned = BADGES.filter((b) => earnedKeys.has(b.key)).map((b) => ({ key: b.key, label: b.label, icon: b.icon, tier: b.tier, roundId: earnedKeys.get(b.key)! }));
  const rarest = earned.length ? earned.reduce((a, b) => ((tierRank[b.tier] ?? 0) > (tierRank[a.tier] ?? 0) ? b : a)) : null;
  if (earned.length) cards.push({ kind: "badges", earned, rarest });

  // Club
  // Clubs: every club the golfer played rounds in that year; the rank only when top three.
  const clubs = (input.clubs || []).filter((c) => c.myRounds > 0).sort((a, b) => b.myRounds - a.myRounds || b.totalRounds - a.totalRounds)
    .map((c) => ({ name: c.name, totalRounds: c.totalRounds, members: c.members, myRounds: c.myRounds, topThree: c.myRank != null && c.myRank <= 3 ? c.myRank : null,
      ...(c.id ? (() => {
        const gc = input.gameClubs || {};
        const inGames = season.filter((r) => (r as any).game_id && gc[(r as any).game_id as string] === c.id);
        const solo = season.filter((r) => !(r as any).game_id && r.group_id === c.id);
        const teamHere = team.filter((t) => t.groupId === c.id).length;
        const teamNoteHere = teamHere ? `plus ${teamHere} team round${teamHere === 1 ? "" : "s"} (scramble / alternate shot), opened from the game` : undefined;
        return {
          drill: roundsDrill(`Your rounds in ${c.name}`, season.filter((r) => r.group_id === c.id), teamNoteHere),
          gameRounds: inGames.length + teamHere, soloRounds: solo.length,
          gameDrill: roundsDrill(`Your rounds in ${c.name} games`, inGames, teamNoteHere),
          soloDrill: roundsDrill(`On your own, filed under ${c.name}`, solo, "a solo round is filed under the club selected when it was logged"),
        };
      })() : {}) }));
  const pwm = input.playedWithMost ? { name: input.playedWithMost.name, rounds: input.playedWithMost.rounds,
    ...(input.playedWithMost.gameIds?.length ? { drill: { kind: "games", title: `Games with ${input.playedWithMost.name}`, games: input.playedWithMost.gameIds.map((id) => { const r = season.find((x) => (x as any).game_id === id); const t = r ? null : team.find((x) => x.gameId === id); return { gameId: id, date: r?.played_at || t?.date || "", label: r?.course || t?.course || "Game" }; }).sort((a, b) => b.date.localeCompare(a.date)) } as SeasonDrill } : {}) } : null;
  if (clubs.length || pwm) cards.push({ kind: "club", clubs, playedWithMost: pwm });

  // Closing: the one number to beat
  const target = lowPt ? `Beat your season low index of ${lowPt.index}` : withDiff.length ? `Beat your best differential of ${r1(withDiff.reduce((a, b) => (b.d < a.d ? b : a)).d)}` : `Play more than ${season.length} rounds`;
  cards.push({ kind: "closing", target });

  return {
    year, name, rounds: season.length + team.length, cards,
    share: { rounds: season.length + team.length, courses: courses.length, indexStart: start, indexEnd: end, ghin: input.ghinIndex ?? null, bestDifferential: withDiff.length ? r1(withDiff.reduce((a, b) => (b.d < a.d ? b : a)).d) : null, birdies, favouriteCourse, badges: earned.length },
  };
}
