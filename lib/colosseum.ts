/**
 * The Colosseum (212.136, owner): everyone plays everyone. Every pair of players in the field is a match, read off
 * the scorecards everyone already keeps — one gross score per hole per player, nothing extra to enter. A hole in a
 * match goes to the lower NET, where net is the player's gross less the strokes on their OWN card: full course
 * handicap times the game's allowance, by stroke index (lib/game-shape fullStrokes — the Stableford basis, so the
 * dots on the card ARE the strokes in every match). The owner chose this over "strokes off the lower handicap per
 * pair": one card, one rule, the same in all 28 matches of an 8-player field (n(n−1)/2).
 *
 * Match state (thru, lead, 3 & 2, Halved) comes from the ONE closeout rule (lib/golf matchCloseoutStatus), so a
 * decided match freezes at its margin exactly as a singles match does. A match between players in different tee
 * groups counts through the hole BOTH have played.
 *
 * Standings: 1 point a win, ½ a halve; a match still in play counts as it stands ("if it ended now"). Ties on
 * points break by the points won in the matches between the tied players, then by aggregate holes up, then name.
 */
import { holesClosed, matchCloseoutStatus, holeOutcome, closedMask, mapInPlayOrder, playOrder, type MatchCloseoutStatus, type MatchHoleMeta, resultHoles } from "./golf";
import { fullStrokes, strokeSets, chBasis, pkey, type DotGame, type ShapePlayer } from "./game-shape";
import { applyAllowance } from "./golf";
import { matchStateLabel, type H2HSide } from "./head-to-head";
import { rankRoundRobin } from "./round-robin";

export type ColosseumPlayer = ShapePlayer & { display_name?: string | null; scores?: (number | null)[] | null; tee_group?: number | null };
/** A Ryder Cup Colosseum (owner, Nov 27): two sides, and only pairs on OPPOSITE sides are matches — 6 v 6 is 36. */
export const isCupColosseum = (game: { game_type: string; teams?: unknown }) => game.game_type === "colosseum" && Array.isArray(game.teams) && (game.teams as unknown[]).length === 2;
const paired = (game: ColosseumGame, a: ColosseumPlayer, b: ColosseumPlayer) => !isCupColosseum(game) || (!!a.team && !!b.team && a.team !== b.team);
export type ColosseumGame = DotGame & { holes_meta?: MatchHoleMeta[] | null };

export type ColosseumMatch = {
  a: string; b: string;
  /** running lead from a's perspective after each hole both have played (null = not yet) */
  progress: (number | null)[];
  status: MatchCloseoutStatus;
  /** playing-handicap difference, positive = a (the lower handicap) gives strokes to b (shown for the stakes; the strokes are on each card) */
  gives: number;
};
export type ColosseumRow = {
  key: string; name: string; ch: number | null; group: number | null; team: string | null;
  won: number; halved: number; lost: number; points: number;
  /** aggregate lead across all matches (frozen at closeout for decided ones) */
  holes: number;
  /** matches with at least one hole played / decided outright */
  played: number; decided: number;
  rank: number;
  /** "T2" when the place is shared, else "2" — the recap's and the leaderboard's convention */
  pos: string;
};
export type ColosseumStandings = { rows: ColosseumRow[]; matches: ColosseumMatch[]; matchCount: number; holeCount: number };

export const colosseumMatchCount = (players: number) => (players * (players - 1)) / 2;
/** A Cup Colosseum: every player on one side against every player on the other — |A| × |B|. */
export const cupColosseumMatchCount = (players: { team?: string | null }[]) =>
  players.filter((p) => p.team === "A").length * players.filter((p) => p.team === "B").length;

/** In the field: everyone who is playing, plus a player marked Out who has already scored — their matches stand on the
 *  holes played (the singles rule); a no-show who never scored is simply not in the field. */
export const inField = (p: ColosseumPlayer) => !p.plays_along && (!p.no_show || (p.scores || []).some((x) => x != null && x > 0));   // 212.186: plays along = never in the field
/** The ONE match-count rule (the header, the line-up, the view, the Cup): n(n−1)/2, or |A| × |B| with two sides. */
export function colosseumMatchCountFor(game: { game_type: string; teams?: unknown }, players: ColosseumPlayer[]): number {
  const field = players.filter(inField);
  return isCupColosseum(game) ? cupColosseumMatchCount(field) : colosseumMatchCount(field.length);
}
/** 212.195: a Cup Colosseum session stores its MATCHES (A × B); this reads the two sides back — the field's own sizes when
 *  they make that many, otherwise the closest pair of numbers that does (20 → 5 v 4), the bigger number on the bigger side. */
export function cupColosseumSides(matches: number, fieldA = 0, fieldB = 0): [number, number] {
  if (fieldA > 0 && fieldB > 0 && fieldA * fieldB === matches) return [fieldA, fieldB];
  let small = Math.max(1, Math.floor(Math.sqrt(matches)));
  while (small > 1 && matches % small !== 0) small--;
  const big = matches / small;
  return fieldB > fieldA ? [small, big] : [big, small];
}
export const cupColosseumSidesLabel = ([a, b]: [number, number]) => (a === b ? `${a} a side` : `${a} v ${b}`);
/** "5½", "½", "3" — the one printer for Colosseum points (view, live page, recap, game list). */
export const fmtHalf = (n: number) => (n % 1 === 0 ? String(n) : `${Math.floor(n) || ""}½`);

/** Each player's net on each hole off their own card; null where no gross score yet. */
function netRows(game: ColosseumGame, players: ColosseumPlayer[]): Map<string, (number | null)[]> {
  const holes = game.holes_meta || [];
  const out = new Map<string, (number | null)[]>();
  for (const p of players) {
    out.set(pkey(p), holes.map((h, i) => {
      const g = p.scores?.[i];
      return g == null || g <= 0 ? null : g - fullStrokes(game, p, h.si);
    }));
  }
  return out;
}

export function colosseumMatches(game: ColosseumGame, players: ColosseumPlayer[]): ColosseumMatch[] {
  const field = players.filter(inField);
  const nets = netRows(game, field);
  const holeCount = game.holes_meta?.length || 18;
  const ph = (p: ColosseumPlayer) => Math.round(applyAllowance(chBasis(p, game.course_par, holeCount), game.allowance_pct ?? 100));
  const out: ColosseumMatch[] = [];
  for (let i = 0; i < field.length; i++) {
    for (let j = i + 1; j < field.length; j++) {
      const a = field[i], b = field[j];
      if (!paired(game, a, b)) continue;
      const na = nets.get(pkey(a))!, nb = nets.get(pkey(b))!;
      let lead = 0;
      const rh = resultHoles(game as never, [a, b], players) as { closed?: boolean; pos?: number }[];   // 212.149: the pair's shared start hole
      // 212.212: by the scores, not the nets: a net of 0 or less read as no score, and a match lost its last hole or its result
      const closed = closedMask(rh, [a.scores || []], [b.scores || []]);
      const progress = mapInPlayOrder(rh, (_h, k) => {
        const x = na[k];
        const r = holeOutcome(x, nb[k], closed[k]);   // 212.143: once ended, a missing score loses the hole
        if (r == null) return null;
        lead += r;
        return lead;
      });
      out.push({ a: pkey(a), b: pkey(b), progress, status: matchCloseoutStatus(progress, holeCount, playOrder(rh), holesClosed(rh)), gives: ph(b) - ph(a) });   // the lower handicap GIVES strokes
    }
  }
  return out;
}

export function colosseumStandings(game: ColosseumGame, players: ColosseumPlayer[]): ColosseumStandings {
  const field = players.filter(inField);
  const holeCount = game.holes_meta?.length || 18;
  const matches = colosseumMatches(game, field);
  const rows = new Map<string, ColosseumRow>();
  for (const p of field) {
    rows.set(pkey(p), {
      key: pkey(p), name: p.display_name || "—", ch: chBasis(p, game.course_par, holeCount), group: p.tee_group ?? null, team: p.team ?? null,
      won: 0, halved: 0, lost: 0, points: 0, holes: 0, played: 0, decided: 0, rank: 0, pos: "",
    });
  }
  const credit = (key: string, lead: number, started: boolean, decided: boolean) => {
    const r = rows.get(key)!;
    if (!started) return;
    r.played++; if (decided) r.decided++;
    r.holes += lead;
    if (lead > 0) { r.won++; r.points += 1; } else if (lead < 0) r.lost++; else { r.halved++; r.points += 0.5; }
  };
  for (const m of matches) {
    const started = m.status.thru > 0;
    credit(m.a, m.status.lead, started, m.status.decided);
    credit(m.b, -m.status.lead, started, m.status.decided);
  }
  // order: points, then the matches among the tied, then aggregate holes, then name — the one rule (lib/round-robin)
  const list = rankRoundRobin(Array.from(rows.values()), matches);
  return { rows: list, matches, matchCount: colosseumMatchCountFor(game, field), holeCount };
}

/** A Cup / team Colosseum: each side's points from the cross-side matches (1 a win, ½ a halve). `A`/`B` count every
 *  started match as it stands (the projection); `decidedA`/`decidedB` only finished ones; `open` = matches not yet
 *  decided, started or not (the "still out" count the team score block shows). */
export function colosseumSidePoints(st: ColosseumStandings, teamOf: (key: string) => string | null | undefined): { A: number; B: number; decidedA: number; decidedB: number; open: number } {
  const out = { A: 0, B: 0, decidedA: 0, decidedB: 0, open: 0 };
  for (const m of st.matches) {
    const ta = teamOf(m.a), tb = teamOf(m.b);
    if ((ta !== "A" && ta !== "B") || (tb !== "A" && tb !== "B") || ta === tb) continue;
    if (!m.status.decided && !m.status.noResult) out.open++;
    if (m.status.thru === 0) continue;
    const add = (side: "A" | "B", v: number) => { out[side] += v; if (m.status.decided) out[side === "A" ? "decidedA" : "decidedB"] += v; };
    if (m.status.lead > 0) add(ta, 1); else if (m.status.lead < 0) add(tb, 1); else { add(ta, 0.5); add(tb, 0.5); }
  }
  return out;
}

/** The two sides of one Colosseum match for the head-to-head card: gross per hole and each player's OWN strokes. */
export function colosseumSides(game: ColosseumGame, players: ColosseumPlayer[], aKey: string, bKey: string): { a: H2HSide; b: H2HSide } | null {
  const holes = game.holes_meta || [];
  const side = (key: string): H2HSide | null => {
    const p = players.find((x) => pkey(x) === key); if (!p) return null;
    // the course set from strokeSets — the one source for every dot (185.0); a Colosseum is the course basis
    return { name: p.display_name || "—", gross: holes.map((_, i) => p.scores?.[i] ?? null), strokes: holes.map((h) => strokeSets(game, p, h.si, players).find((x) => x.key === "course")?.strokes ?? 0) };
  };
  const a = side(aKey), b = side(bKey);
  return a && b ? { a, b } : null;
}
/** "You give 9 · net v net" / "Raj gives you 3 · net v net" — the stakes line for the card, from a's side. */
export function colosseumStakes(game: ColosseumGame, players: ColosseumPlayer[], aKey: string, bKey: string, aIsViewer: boolean): string {
  const holeCount = game.holes_meta?.length || 18;
  const ph = (k: string) => { const p = players.find((x) => pkey(x) === k); return p ? Math.round(applyAllowance(chBasis(p, game.course_par, holeCount), game.allowance_pct ?? 100)) : 0; };
  const d = ph(bKey) - ph(aKey);   // positive: a (the lower handicap) gives strokes
  const aName = players.find((x) => pkey(x) === aKey)?.display_name || "—", bName = players.find((x) => pkey(x) === bKey)?.display_name || "—";
  const who = aIsViewer ? "You" : aName;
  return `${d > 0 ? `${who} give${aIsViewer ? "" : "s"} ${d}` : d < 0 ? `${bName} gives ${aIsViewer ? "you" : aName} ${-d}` : "Level handicaps"} · net v net`;
}

export type ColosseumOpponentLine = {
  opponent: string; opponentName: string; group: number | null;
  /** from this player's perspective */
  lead: number; thru: number; result: string; decided: boolean; started: boolean; noResult?: boolean; holesPlayed?: number;
  gives: number;
};
/** One player's matches, best-standing first, for the tap-through screen. */
export function colosseumPlayerMatches(st: ColosseumStandings, key: string): ColosseumOpponentLine[] {
  const nameOf = (k: string) => st.rows.find((r) => r.key === k);
  const out: ColosseumOpponentLine[] = [];
  for (const m of st.matches) {
    if (m.a !== key && m.b !== key) continue;
    const mine = m.a === key;
    const opp = mine ? m.b : m.a, r = nameOf(opp);
    const lead = mine ? m.status.lead : -m.status.lead;
    out.push({ opponent: opp, opponentName: r?.name || "—", group: r?.group ?? null, lead, thru: m.status.thru, result: resultFor(m.status, lead), decided: m.status.decided, started: m.status.thru > 0, noResult: m.status.noResult, holesPlayed: m.status.holesPlayed, gives: mine ? m.gives : -m.gives });
  }
  return out.sort((x, y) => y.lead - x.lead || x.opponentName.localeCompare(y.opponentName));
}

/** The match's state from one side — the one printer (lib/head-to-head matchStateLabel). */
export const resultFor = (status: MatchCloseoutStatus, lead: number): string => matchStateLabel(status, lead);

/** "4 up · 1 down · 2 halved so far" — the strip above the standings. */
export function colosseumSummaryLine(st: ColosseumStandings, key: string): string {
  const r = st.rows.find((x) => x.key === key);
  if (!r || !r.played) return "No matches under way yet";
  const mine = st.matches.filter((m) => (m.a === key || m.b === key) && !m.status.noResult).length;
  return `${r.won} up · ${r.lost} down · ${r.halved} halved${r.decided === mine ? "" : " so far"}`;
}
