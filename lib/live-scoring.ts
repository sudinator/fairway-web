/**
 * The public live-share page's SCORING, extracted from app/live/[token]/page.tsx so it can be held
 * against the app's own answers in CI (lib/live-parity.diff.test.ts).
 *
 * The share page keeps its own DISPLAY on purpose — it is an unauthenticated route with a different
 * palette, a flattened RPC payload and no access to auth, drafts or the offline snapshot. What it
 * must NOT keep is its own arithmetic. This module is the seam: the page renders, this computes,
 * and the parity test proves this agrees with the app for every format we have real data for.
 *
 * Behaviour here is a faithful extraction of what the page did at 183.1 — including the places it
 * disagrees with the app. Those disagreements are findings for the parity test to report, not
 * things to quietly fix during an extraction.
 */
import { scrambleMatchProgress } from "./scramble";
import { colosseumMatches } from "./colosseum";
import { lowdownCards, lowdownMatches } from "./lowdown";
import { liveScrambleTeamHandicap } from "./live-scramble";
import { strokeSets } from "./game-shape";
import { altShotSides } from "./game-shape";
import { readAltShotSideScores } from "./alt-shot-scores";
import { canonicalAltShotGross } from "./alt-shot-side-scores";
import { holesClosed, resultHoles,
  altShotProgress,
  matchProgress,
  fourballProgress,
  computeTrifecta,
  matchCloseoutStatus,
  type FourballMember,
  type MatchHoleMeta,
  withPlayStart,
  sharedStartHole,
  playOrder,
} from "./golf";

export type LiveScoringMeta = { n: number; par: number; si: number | null };
export type LiveScoringPlayer = {
  id: string;
  ch: number;
  course_handicap_source?: string | null;
  team: string | null;
  no_show: boolean;
  plays_along?: boolean;   // 0261
  scores: (number | null)[];
  /** 212.149: the group's start hole (game_players.start_hole on the feed) */
  start_hole?: number | null;
  /** 212.198: a match between two groups counts the holes both played (lib/golf resultHoles) */
  tee_group?: number | null;
};
export type LiveScoringGame = {
  game_type: string;
  /** 212.143: once "ended", a hole with a missing score is decided (lib/golf holeOutcome) */
  status?: string | null;
  allowance_pct: number | null;
  team_score_mode: "best_ball" | "aggregate" | null;
  course_par?: number | null;
  /** 212.136: a Cup / team Colosseum's two sides — with them only cross-side pairs are matches */
  teams?: unknown;
  /** 212.141 (0244): a Lowdown's scores that count, mode and sit-out rotation */
  lowdown_count?: number | null;
  lowdown_mode?: string | null;
  lowdown_rotation?: boolean | null;
};

/**
 * One row of game_alt_shot_scores as get_live_scorecard returns it (0151). The RPC omits game_id —
 * the token already scopes the payload to one game — so it is optional here; canonicalAltShotGross
 * only ever reads foursome_id / side / hole_index / strokes.
 */
export type LiveAltShotScore = {
  game_id?: string;
  foursome_id: string;
  side: "a" | "b";
  hole_index: number;
  /** NULL is a deliberate clear tombstone (0141), not "no score". */
  strokes: number | null;
};

/** One matchup leg, in the same vocabulary computeTrifecta uses, so the two paths are comparable. */
export type LiveLeg = {
  noResult?: boolean; holesPlayed?: number;   // 212.198: see lib/golf MatchCloseoutStatus
  kind: "single" | "fourball" | "team";
  aIds: string[];
  bIds: string[];
  thru: number;
  lead: number;
  settled: boolean;
  result: string;
};

/**
 * The handicap the share page scores a player off.
 * `ch` is manual for the selected length, otherwise an eighteen-hole figure; only calculated nines halve (matching
 * chBasis). computePlayer on the page does this; the matchup helpers historically did not, which is
 * exactly the kind of gap the parity test exists to catch.
 */
export function liveCh(ch: number | null, holes: number, source?: string | null): number | null {
  if (ch == null) return null;
  return holes === 9 && source !== "manual" ? ch / 2 : ch;
}

/** 212.141: the live feed as a Lowdown game for lib/lowdown (players keyed by their game_players id). */
export function liveLowdownGame(game: LiveScoringGame, foursomes: { id: string; name: string; a: (string | null)[]; b: (string | null)[] }[], meta: LiveScoringMeta[]) {
  return {
    game_type: "lowdown", course_par: game.course_par ?? null, allowance_pct: game.allowance_pct, holes_meta: asMeta(meta), pairings: [], status: game.status ?? null,
    teams: Array.isArray(game.teams) && (game.teams as unknown[]).length === 2 ? game.teams : null,
    foursomes: foursomes.map((f) => ({ id: f.id, name: f.name, a: f.a.filter(Boolean) as string[], b: f.b.filter(Boolean) as string[] })),
    lowdown_count: game.lowdown_count ?? null, lowdown_mode: game.lowdown_mode ?? null, lowdown_rotation: game.lowdown_rotation ?? null,
  } as never as import("./lowdown").LowdownGame;
}
export function liveLowdownPlayers(byId: Record<string, LiveScoringPlayer>, holes: number) {
  return Object.values(byId).map((p) => ({ id: p.id, user_id: p.id, display_name: (p as { display_name?: string }).display_name ?? "", course_handicap: liveCh(p.ch ?? null, holes, p.course_handicap_source), course_handicap_source: "manual" as const, scores: p.scores || [], team: p.team, no_show: p.no_show, plays_along: p.plays_along, start_hole: p.start_hole ?? null, tee_group: p.tee_group ?? null }));
}

const asMeta = (meta: LiveScoringMeta[], closed = false): MatchHoleMeta[] =>
  meta.map((m) => ({ n: m.n, par: m.par, si: m.si, ...(closed ? { closed: true } : {}) }));

const memberOf = (p: LiveScoringPlayer | undefined, id: string, holes: number): FourballMember => ({
  id,
  gross: p?.scores || [],
  ch: liveCh(p?.ch ?? null, holes, p?.course_handicap_source),
  noShow: !!p?.no_show || !!p?.plays_along,
});

/**
 * Every matchup leg the share page can draw, computed the way the app computes it.
 * Singles and four-balls go through matchCloseoutStatus so a decided match freezes at its margin
 * (a 4 & 2 stays 4 & 2 through 18); Trifecta legs come straight from computeTrifecta's contests.
 */
export function liveLegs(
  game: LiveScoringGame,
  byId: Record<string, LiveScoringPlayer>,
  pairings: { a: string | null; b: string | null }[],
  foursomes: { id: string; name: string; swap: boolean; a: (string | null)[]; b: (string | null)[]; a_hcp?: number | null; b_hcp?: number | null }[],
  meta: LiveScoringMeta[],
  allowance: number,
  altShotScores: LiveAltShotScore[] = [],
): LiveLeg[] {
  const holes = meta.length;
  const m = asMeta(meta, game.status === "ended");   // 212.143
  const mem = (ids: (string | null)[]): FourballMember[] =>
    ids.filter(Boolean).map((id) => memberOf(byId[id as string], id as string, holes));

  // 212.149: a leg's holes in its players' play order (their shared start hole)
  const legHoles = (ids: (string | null)[]) => resultHoles({ status: game.status, holes_meta: asMeta(meta) }, ids.filter(Boolean).map((id) => byId[id as string]), Object.values(byId));
  const fromProgress = (progress: (number | null)[], aIds: string[], bIds: string[], kind: LiveLeg["kind"]): LiveLeg => {
    const c = matchCloseoutStatus(progress, holes, playOrder(legHoles([...aIds, ...bIds])), holesClosed(m));
    return { kind, aIds, bIds, thru: c.thru, lead: c.lead, settled: c.decided, result: c.result, noResult: c.noResult, holesPlayed: c.holesPlayed };
  };

  if (game.game_type === "match") {
    return pairings
      .filter((pr) => pr.a && pr.b)
      .map((pr) => {
        const a = byId[pr.a as string], b = byId[pr.b as string];
        const progress = matchProgress(legHoles([pr.a, pr.b]), a?.scores || [], b?.scores || [], liveCh(a?.ch ?? null, holes, a?.course_handicap_source), liveCh(b?.ch ?? null, holes, b?.course_handicap_source), allowance);
        return fromProgress(progress, [pr.a as string], [pr.b as string], "single");
      });
  }

  // COLOSSEUM (212.136): every pair (or, with two Cup teams, every cross-side pair) off the same cards — lib/colosseum,
  // the app's engine, on the live feed's players (course handicap as the feed carries it; nine-hole halving already done).
  if (game.game_type === "colosseum") {
    const shapeGame = { game_type: "colosseum", status: game.status ?? null, course_par: game.course_par ?? null, allowance_pct: game.allowance_pct, holes_meta: meta, pairings: [], teams: (game as { teams?: unknown }).teams ?? null, foursomes: null } as never;
    const field = Object.values(byId).map((p) => ({ id: p.id, user_id: p.id, display_name: "", course_handicap: liveCh(p.ch ?? null, holes, p.course_handicap_source), course_handicap_source: "manual" as const, scores: p.scores || [], team: p.team, no_show: p.no_show, plays_along: p.plays_along, start_hole: p.start_hole ?? null, tee_group: p.tee_group ?? null }));
    return colosseumMatches(shapeGame, field as never).map((m) => ({ kind: "single" as const, aIds: [m.a], bIds: [m.b], thru: m.status.thru, lead: m.status.lead, settled: m.status.decided, result: m.status.result, noResult: m.status.noResult, holesPlayed: m.status.holesPlayed }));
  }

  // LOWDOWN (212.141): own-ball teams, best N nets per hole off each player's own card — lib/lowdown, the app's engine,
  // on the live feed's players. Its matches (match play) are team v team: a Ryder Cup session's one per group,
  // otherwise every pair of teams. A stroke-play Lowdown has no legs (the live page draws its leaderboard).
  if (game.game_type === "lowdown") {
    const lg = liveLowdownGame(game, foursomes, meta);
    const field = liveLowdownPlayers(byId, holes);
    if (lg.lowdown_mode !== "match" && !(Array.isArray(lg.teams) && lg.teams.length === 2)) return [];
    const cards = lowdownCards(lg, field as never);
    const membersOf = (key: string) => cards.find((c) => c.key === key)?.members ?? [];
    return lowdownMatches(lg, cards).map((x) => ({ kind: "team" as const, aIds: membersOf(x.a), bIds: membersOf(x.b), thru: x.status.thru, lead: x.status.lead, settled: x.status.decided, result: x.status.result, noResult: x.status.noResult, holesPlayed: x.status.holesPlayed }));
  }

  if (game.game_type === "fourball") {
    const mode = game.team_score_mode === "aggregate" ? "aggregate" : "best_ball";
    return foursomes
      .filter((f) => f.a.filter(Boolean).length && f.b.filter(Boolean).length)
      .map((f) => {
        const aIds = f.a.filter(Boolean) as string[], bIds = f.b.filter(Boolean) as string[];
        const progress = fourballProgress(legHoles([...aIds, ...bIds]), mem([...aIds, ...bIds]), aIds, bIds, allowance, mode);
        return fromProgress(progress, aIds, bIds, "fourball");
      });
  }

  // ALTERNATE SHOT: one ball per SIDE. The side handicap and the canonical gross both come from the
  // same helpers the app uses — altShotSides is the single source for the side handicap, and
  // canonicalAltShotGross prefers the side-owned store (0140/0141) over the legacy fan-out onto the
  // player rows. Before 0151 the share page had no side scores at all and could not draw this format.
  if (game.game_type === "alt_shot") {
    return foursomes
      .filter((f) => f.a.filter(Boolean).length === 2 && f.b.filter(Boolean).length === 2)
      .map((f) => {
        const aIds = f.a.filter(Boolean) as string[], bIds = f.b.filter(Boolean) as string[];
        const rows = [...aIds, ...bIds].map((id) => byId[id]);
        if (rows.some((r) => !r)) return null;
        const shapeGame = { game_type: "alt_shot", course_par: game.course_par ?? null, allowance_pct: game.allowance_pct, holes_meta: meta, foursomes } as never;
        const shapePlayers = Object.values(byId).map((p) => ({ id: p.id, user_id: p.id, course_handicap: p.ch, course_handicap_source: p.course_handicap_source, team: p.team, no_show: p.no_show, plays_along: p.plays_along })) as never;
        const sides = altShotSides(shapeGame, shapePlayers, { id: f.id, a: aIds, b: bIds } as never);
        const aLegacy = readAltShotSideScores(byId[aIds[0]].scores, byId[aIds[1]].scores, holes);
        const bLegacy = readAltShotSideScores(byId[bIds[0]].scores, byId[bIds[1]].scores, holes);
        const aGross = canonicalAltShotGross(altShotScores as never, f.id, "a", holes, aLegacy.gross);
        const bGross = canonicalAltShotGross(altShotScores as never, f.id, "b", holes, bLegacy.gross);
        const progress = altShotProgress(legHoles([...aIds, ...bIds]), { ids: aIds, chs: [sides.aCh, 0], gross: aGross } as never, { ids: bIds, chs: [sides.bCh, 0], gross: bGross } as never);
        return fromProgress(progress, aIds, bIds, "team");
      })
      .filter((x): x is LiveLeg => x != null);
  }

  // SCRAMBLE (212.3): one ball per TEAM — each team's handicap by the game's method (lib/live-scramble, the app's
  // rule), its canonical team scores, and the scramble engine's running lead through the shared closeout.
  if (game.game_type === "scramble") {
    return foursomes
      .filter((f) => f.a.filter(Boolean).length && f.b.filter(Boolean).length)
      .map((f) => {
        const aIds = f.a.filter(Boolean) as string[], bIds = f.b.filter(Boolean) as string[];
        const chs = (ids: string[]) => ids.map((id) => byId[id]?.ch ?? 0);
        const aH = liveScrambleTeamHandicap(game as never, chs(aIds), f.a_hcp), bH = liveScrambleTeamHandicap(game as never, chs(bIds), f.b_hcp);
        const progress = scrambleMatchProgress(legHoles([...aIds, ...bIds]) as never,   // 212.152: the group's play order (0250)
          { scores: canonicalAltShotGross(altShotScores as never, f.id, "a", holes, null), handicap: aH },
          { scores: canonicalAltShotGross(altShotScores as never, f.id, "b", holes, null), handicap: bH });
        return fromProgress(progress, aIds, bIds, "team");
      });
  }

  if (game.game_type === "trifecta") {
    const mode = game.team_score_mode === "aggregate" ? "aggregate" : "best_ball";
    const out: LiveLeg[] = [];
    for (const f of foursomes) {
      const aIds = f.a.filter(Boolean) as string[], bIds = f.b.filter(Boolean) as string[];
      if (!aIds.length || !bIds.length) continue;
      const tri = computeTrifecta(legHoles([...aIds, ...bIds]), mem([...aIds, ...bIds]), aIds, bIds, allowance, mode, !!f.swap);
      for (const c of tri.contests) {
        out.push({ kind: c.kind, aIds: c.aIds, bIds: c.bIds, thru: c.thru, lead: c.lead, settled: c.settled, result: c.result, noResult: c.noResult, holesPlayed: c.holesPlayed });
      }
    }
    return out;
  }

  return [];
}

/**
 * The stroke sets the share page should draw for one player, from the SAME source the app uses
 * (lib/game-shape.strokeSets). The share page's own per-player scorecard drew a single hardcoded
 * orange dot row off the full course handicap: right colour by luck under the 185.0 scheme, but it
 * never showed the basis the match is actually scored on — a four-ball card showed "team 3 up" in
 * the header and none of the team-leg strokes that produced it.
 *
 * `ch` from get_live_scorecard is the exact EIGHTEEN-hole figure, so it is passed as
 * course_handicap with its source, so chBasis preserves manual values, matching liveCh.
 */
export function liveStrokeSets(
  game: LiveScoringGame & { course_par: number | null },
  byId: Record<string, LiveScoringPlayer & { display_name?: string | null }>,
  pairings: { a: string | null; b: string | null }[],
  foursomes: { id: string; name: string; swap: boolean; a: (string | null)[]; b: (string | null)[]; a_hcp?: number | null; b_hcp?: number | null }[],
  meta: LiveScoringMeta[],
  playerId: string,
  si: number | null,
) {
  const shapeGame = {
    game_type: game.game_type,
    course_par: game.course_par,
    allowance_pct: game.allowance_pct,
    team_score_mode: game.team_score_mode,
    holes_meta: meta,
    pairings: pairings.map((p) => ({ a: p.a, b: p.b })),
    foursomes: foursomes.map((f) => ({ id: f.id, name: f.name, swap: f.swap, a: f.a.filter(Boolean), b: f.b.filter(Boolean) })),
    teams: [{ key: "A" }, { key: "B" }],
  } as unknown as Parameters<typeof strokeSets>[0];
  const asShape = (p: LiveScoringPlayer & { display_name?: string | null }) => ({
    id: p.id, user_id: p.id, display_name: p.display_name ?? null,
    course_handicap: p.ch, course_handicap_source: p.course_handicap_source, team: p.team, no_show: p.no_show, plays_along: p.plays_along,
  }) as unknown as Parameters<typeof strokeSets>[1];
  const me = byId[playerId];
  if (!me) return [];
  return strokeSets(shapeGame, asShape(me), si, Object.values(byId).map(asShape));
}
