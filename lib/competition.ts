import type { Game, Player } from "./game-types";
import { scrambleMatchProgress, scrambleMatchHoles } from "./scramble";
import { colosseumMatches } from "./colosseum";
import { lowdownCards, lowdownMatches } from "./lowdown";
import { holesClosed, type MatchCloseoutStatus, altShotProgress, computeTrifecta, fourballProgress, matchCloseoutStatus, matchProgress, type FourballMember, resultHoles, playOrder, mapInPlayOrder } from "./golf";
import { pkey, chBasis, altShotSides, scrambleTeamHandicapFor } from "./game-shape";
import { readAltShotSideScores } from "./alt-shot-scores";
import { canonicalAltShotGross, type AltShotScoreRow } from "./alt-shot-side-scores";

export type Competition = {
  id: string;
  group_id: string;
  name: string;
  location?: string | null;
  start_date: string;
  status: "draft" | "active" | "complete";
  team_a_name: string;
  team_b_name: string;
  created_by: string;
  created_at: string;
  completed_at?: string | null;
  schedule_status: "draft" | "locked";
  schedule_locked_at?: string | null;
  schedule_locked_by?: string | null;
  schedule_revision: number;
  tie_rule: "shared" | "team_a_retains" | "team_b_retains";
  /** Public live-link token (0152). Null when the Cup is not shared. */
  share_token?: string | null;
  share_slug?: string | null; // readable public link (0178): name-date-6chars; minted with share_token
};

export type CompetitionPlayer = {
  competition_id: string;
  user_id: string;
  team_key: "A" | "B";
  display_name: string;
  avatar_url?: string | null;
  handicap_index?: number | null;
  /** 212.177 (0258): one captain per team, named on the Cup */
  is_captain?: boolean;
};

export type CompetitionSession = {
  id: string;
  competition_id: string;
  name: string;
  format: "fourball" | "alt_shot" | "match" | "trifecta" | "scramble" | "colosseum" | "lowdown";
  /** 212.3 (0212): a scramble session's team size — both teams in every match have this many players.
   *  212.141 (0244): a Lowdown session's team size too. */
  scramble_team_size?: number | null;
  /** 212.141 (0244): a Lowdown session's scores that count per hole (1–4). */
  lowdown_count?: number | null;
  /** 212.177 (0258): the tee time this session was made from — its RSVPs are the session's field */
  tee_time_id?: string | null;
  session_order: number;
  play_date: string;
  points_per_match: number;
  planned_match_count: number;
  game_id?: string | null;
  created_at: string;
};

export type CompetitionSchedule = {
  totalPoints: number;
  scoringUnit: number;
  teamATarget: number;
  teamBTarget: number;
};

export type CompetitionTeamOutcome = {
  clinched: boolean;
  canWin: boolean;
  canShare: boolean;
  pointsNeeded: number;
  maxPoints: number;
};

export type CompetitionOutcome = {
  remainingPoints: number;
  teamA: CompetitionTeamOutcome;
  teamB: CompetitionTeamOutcome;
};

export type CompetitionMatchState = {
  key: string;
  leftNames: string;
  rightNames: string;
  thru: number;
  lead: number;
  result: string;
  started: boolean;
  decided: boolean;
  winnerTeam: "A" | "B" | null;
  /** 212.198: the game ended before this match had 9 holes — its points leave the Cup total */
  noResult?: boolean; holesPlayed?: number;
};

export type CompetitionSessionScore = {
  projectedA: number;
  projectedB: number;
  decidedA: number;
  decidedB: number;
  matchCount: number;
  decidedCount: number;
  /** 212.198: matches the end of the game left without a result (under 9 holes) — competitionSchedule takes them out */
  voidCount?: number;
  matches: CompetitionMatchState[];
};

const emptyScore = (): CompetitionSessionScore => ({ projectedA: 0, projectedB: 0, decidedA: 0, decidedB: 0, matchCount: 0, decidedCount: 0, matches: [] });

export function fmtCompetitionPoints(n: number): string {
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  const whole = Math.floor(n);
  const fraction = n - whole;
  const glyph = Math.abs(fraction - 0.25) < 1e-9 ? "¼" : Math.abs(fraction - 0.5) < 1e-9 ? "½" : Math.abs(fraction - 0.75) < 1e-9 ? "¾"
    // 212.136: a Colosseum session at ¼ a match halves to an eighth
    : Math.abs(fraction - 0.125) < 1e-9 ? "⅛" : Math.abs(fraction - 0.375) < 1e-9 ? "⅜" : Math.abs(fraction - 0.625) < 1e-9 ? "⅝" : Math.abs(fraction - 0.875) < 1e-9 ? "⅞" : null;
  if (glyph) return whole ? `${whole}${glyph}` : glyph;
  return Number(n.toFixed(2)).toString();
}

export function competitionFormatLabel(format: CompetitionSession["format"]): string {
  return format === "fourball" ? "Four-Ball" : format === "alt_shot" ? "Alternate Shot" : format === "trifecta" ? "Trifecta" : format === "scramble" ? "Scramble" : format === "colosseum" ? "Colosseum" : format === "lowdown" ? "Lowdown" : "Singles";
}

/** The matches a session is played for: those planned, less any the end of its game left without a result (212.198, owner:
 *  "it would be a wash unless 9 holes were played, we take it out of the Cup total"). Nothing is stored — reopening the
 *  game and finishing the match puts its points back. */
export const matchesInPlay = (s: { planned_match_count?: number | null; void_match_count?: number | null }): number =>
  Math.max(0, Number(s.planned_match_count ?? 0) - Number(s.void_match_count ?? 0));

export function competitionSchedule(sessions: (CompetitionSession & { void_match_count?: number | null })[], tieRule: Competition["tie_rule"] = "shared"): CompetitionSchedule {
  const scheduled = sessions.filter((s) => matchesInPlay(s) > 0 && Number(s.points_per_match) > 0);
  const totalPoints = scheduled.reduce((sum, s) => sum + matchesInPlay(s) * Number(s.points_per_match), 0);
  const units = scheduled.map((s) => Number(s.points_per_match) / 2).filter((n) => n > 0);
  const scoringUnit = units.length ? Math.min(...units) : 0.5;
  const half = totalPoints / 2;
  const outright = Math.floor((half + 1e-9) / scoringUnit) * scoringUnit + scoringUnit;
  return {
    totalPoints,
    scoringUnit,
    teamATarget: tieRule === "team_a_retains" ? half : outright,
    teamBTarget: tieRule === "team_b_retains" ? half : outright,
  };
}

export function competitionPointsNeeded(current: number, target: number): number {
  return Math.max(0, target - current);
}

export function competitionOutcome(
  currentA: number,
  currentB: number,
  schedule: CompetitionSchedule,
  tieRule: Competition["tie_rule"] = "shared",
): CompetitionOutcome {
  const remainingPoints = Math.max(0, schedule.totalPoints - currentA - currentB);
  const half = schedule.totalPoints / 2;
  const path = (current: number, opponent: number, target: number): CompetitionTeamOutcome => {
    const maxPoints = current + remainingPoints;
    const clinched = current + 1e-9 >= target;
    const canWin = clinched || maxPoints + 1e-9 >= target;
    const canShare = tieRule === "shared" && !canWin && maxPoints + 1e-9 >= half && opponent <= half + 1e-9;
    return { clinched, canWin, canShare, pointsNeeded: competitionPointsNeeded(current, target), maxPoints };
  };
  return {
    remainingPoints,
    teamA: path(currentA, currentB, schedule.teamATarget),
    teamB: path(currentB, currentA, schedule.teamBTarget),
  };
}

function award(out: CompetitionSessionScore, lead: number, decided: boolean, aTeam: "A" | "B", bTeam: "A" | "B", scale = 1) {
  if (lead === 0) {
    out.projectedA += 0.5 * scale;
    out.projectedB += 0.5 * scale;
    if (decided) { out.decidedA += 0.5 * scale; out.decidedB += 0.5 * scale; }
  } else {
    const winner = lead > 0 ? aTeam : bTeam;
    if (winner === "A") out.projectedA += scale;
    else out.projectedB += scale;
    if (decided) {
      if (winner === "A") out.decidedA += scale;
      else out.decidedB += scale;
    }
  }
}

function scoreCompetitionGameCore(game: Game, players: Player[], altShotScores: AltShotScoreRow[] = [], pointsPerMatch = 1): CompetitionSessionScore {
  const out = emptyScore();
  const playerOf = (key: string) => players.find((p) => pkey(p) === key) || null;
  const teamOf = (key: string): "A" | "B" | null => {
    const t = playerOf(key)?.team;
    return t === "A" || t === "B" ? t : null;
  };
  const nameOf = (key: string) => playerOf(key)?.display_name || "—";
  const holesCount = game.holes_meta?.length || 18;

  if (game.game_type === "match") {
    for (let i = 0; i < (game.pairings || []).length; i++) {
      const pr = game.pairings[i];
      const pa = playerOf(pr.a), pb = playerOf(pr.b);
      const ta = teamOf(pr.a), tb = teamOf(pr.b);
      if (!pa || !pb || !ta || !tb || ta === tb) continue;
      const rh = resultHoles(game, [pa, pb], players);   // 212.149: the pair's start hole sets play order
      const st = matchCloseoutStatus(matchProgress(rh, pa.scores || [], pb.scores || [], chBasis(pa, game.course_par, holesCount), chBasis(pb, game.course_par, holesCount), game.allowance_pct ?? 100), holesCount, playOrder(rh), holesClosed(rh));
      const started = st.thru > 0;
      const decided = st.decided;
      const reversed = ta === "B" && tb === "A";
      const displayLead = reversed ? -st.lead : st.lead;
      const leftKey = reversed ? pr.b : pr.a;
      const rightKey = reversed ? pr.a : pr.b;
      out.matchCount++;
      if (decided) out.decidedCount++;
      if (started) award(out, st.lead, decided, ta, tb, pointsPerMatch);
      out.matches.push({ key: `pair-${i}`, leftNames: nameOf(leftKey), rightNames: nameOf(rightKey), thru: st.thru, noResult: st.noResult, holesPlayed: st.holesPlayed, lead: displayLead, result: st.result === "AS" ? "Halved" : st.result, started, decided, winnerTeam: displayLead === 0 ? null : (displayLead > 0 ? "A" : "B") });
    }
    return out;
  }

  // COLOSSEUM (212.136, owner): every player on one side against every player on the other, off the same cards —
  // lib/colosseum with the Cup filter; each match worth the session's points.
  if (game.game_type === "colosseum") {
    for (const m of colosseumMatches(game as never, players as never)) {
      const ta = teamOf(m.a), tb = teamOf(m.b);
      if (!ta || !tb || ta === tb) continue;
      const st = m.status, started = st.thru > 0, decided = st.decided;
      const reversed = ta === "B" && tb === "A";
      const displayLead = reversed ? -st.lead : st.lead;
      out.matchCount++;
      if (decided) out.decidedCount++;
      if (started) award(out, st.lead, decided, ta, tb, pointsPerMatch);
      out.matches.push({ key: `${m.a}-${m.b}`, leftNames: nameOf(reversed ? m.b : m.a), rightNames: nameOf(reversed ? m.a : m.b), thru: st.thru, noResult: st.noResult, holesPlayed: st.holesPlayed, lead: displayLead, result: decided ? (st.result === "AS" ? "Halved" : st.result) : "", started, decided, winnerTeam: displayLead === 0 ? null : (displayLead > 0 ? "A" : "B") });
    }
    return out;
  }
  // LOWDOWN (212.141): each group is one match — side A's team v side B's, best N nets per hole off the players' own
  // cards (lib/lowdown); each match worth the session's points.
  if (game.game_type === "lowdown") {
    const cards = lowdownCards(game as never, players as never);
    for (const m of lowdownMatches(game as never, cards)) {
      const ca = cards.find((c) => c.key === m.a), cb = cards.find((c) => c.key === m.b);
      const ta = ca?.cupSide ?? null, tb = cb?.cupSide ?? null;
      if (!ca || !cb || !ta || !tb || ta === tb) continue;
      const st = m.status, started = st.thru > 0, decided = st.decided;
      const reversed = ta === "B" && tb === "A";
      const displayLead = reversed ? -st.lead : st.lead;
      const names = (k: string[]) => k.map(nameOf).join(" & ");
      out.matchCount++;
      if (decided) out.decidedCount++;
      if (started) award(out, st.lead, decided, ta, tb, pointsPerMatch);
      out.matches.push({ key: m.a, leftNames: names(reversed ? cb.members : ca.members), rightNames: names(reversed ? ca.members : cb.members), thru: st.thru, noResult: st.noResult, holesPlayed: st.holesPlayed, lead: displayLead, result: decided ? (st.result === "AS" ? "Halved" : st.result) : "", started, decided, winnerTeam: displayLead === 0 ? null : (displayLead > 0 ? "A" : "B") });
    }
    return out;
  }
  if (game.game_type !== "fourball" && game.game_type !== "alt_shot" && game.game_type !== "trifecta" && game.game_type !== "scramble") return out;
  for (const f of game.foursomes || []) {
    if (!f.a.length || !f.b.length) continue;
    const ta = teamOf(f.a[0]), tb = teamOf(f.b[0]);
    if (!ta || !tb || ta === tb) continue;
    let st: MatchCloseoutStatus | null = null;
    // 212.149: the foursome's shared start hole (every player row in it) sets play order
    const scA = game.game_type === "scramble" ? canonicalAltShotGross(altShotScores, f.id, "a", holesCount, null) : [], scB = game.game_type === "scramble" ? canonicalAltShotGross(altShotScores, f.id, "b", holesCount, null) : [];
    // 212.210: a scramble's two teams may be out in different tee groups (lib/scramble scrambleMatchHoles)
    const rh = game.game_type === "scramble" ? scrambleMatchHoles(game, f.a.map(playerOf).filter(Boolean), f.b.map(playerOf).filter(Boolean), scA, scB) : resultHoles(game, [...f.a, ...f.b].map(playerOf).filter(Boolean));
    const ord = playOrder(rh);
    if (game.game_type === "scramble") {
      // 212.3: team v team — each team's handicap by the game's method (the one rule, lib/game-shape), its canonical
      // team scores, and the scramble engine's running lead through the shared closeout, as every other session.
      const aH = scrambleTeamHandicapFor(game as never, players as never, f.a[0]) ?? 0;
      const bH = scrambleTeamHandicapFor(game as never, players as never, f.b[0]) ?? 0;
      st = matchCloseoutStatus(scrambleMatchProgress(rh as never,   // 212.143: closed once ended
        { scores: scA, handicap: aH },
        { scores: scB, handicap: bH }), holesCount, ord, holesClosed(rh));
    } else if (game.game_type === "alt_shot") {
      if (f.a.length !== 2 || f.b.length !== 2) continue;
      const aRows = f.a.map(playerOf), bRows = f.b.map(playerOf);
      if (aRows.some((p) => !p) || bRows.some((p) => !p)) continue;
      const sides = altShotSides(game as never, players as never, f as never);
      const aLegacy = readAltShotSideScores(aRows[0]!.scores, aRows[1]!.scores, holesCount);
      const bLegacy = readAltShotSideScores(bRows[0]!.scores, bRows[1]!.scores, holesCount);
      const aGross = canonicalAltShotGross(altShotScores, f.id, "a", holesCount, aLegacy.gross);
      const bGross = canonicalAltShotGross(altShotScores, f.id, "b", holesCount, bLegacy.gross);
      st = matchCloseoutStatus(altShotProgress(rh, { ids: f.a, chs: [sides.aCh, 0], gross: aGross } as never, { ids: f.b, chs: [sides.bCh, 0], gross: bGross } as never), holesCount, ord, holesClosed(rh));
    } else {
      const members: FourballMember[] = [...f.a, ...f.b].map((id) => {
        const p = playerOf(id);
        return { id, gross: p?.scores || [], ch: p ? chBasis(p, game.course_par, holesCount) : null, noShow: !!p?.no_show || !!p?.plays_along };
      });
      if (game.game_type === "trifecta") {
        // 212.196: the one 2 v 1 group an uneven field plays (212.45) counts too — it was skipped here, so its three points
        // never reached the Cup though the game itself scored them. The lone player plays a single against each opponent.
        if (f.a.length > 2 || f.b.length > 2 || f.a.length + f.b.length < 3) continue;
        const tri = computeTrifecta(rh, members, f.a, f.b, game.allowance_pct ?? 100, "best_ball", !!f.swap);
        for (let contestIndex = 0; contestIndex < tri.contests.length; contestIndex++) {
          const contest = tri.contests[contestIndex];
          let runningLead = 0;
          const progress = mapInPlayOrder(rh, (_h, hi) => {   // 212.149
            const hole = contest.perHole[hi];
            if (hole.r == null) return null;
            if (hole.r > 0) runningLead++;
            else if (hole.r < 0) runningLead--;
            return runningLead;
          });
          const contestStatus = matchCloseoutStatus(progress, holesCount, ord, holesClosed(rh));
          const started = contestStatus.thru > 0;
          const decided = contestStatus.decided;
          const reversed = ta === "B" && tb === "A";
          const displayLead = reversed ? -contestStatus.lead : contestStatus.lead;
          const leftIds = reversed ? contest.bIds : contest.aIds;
          const rightIds = reversed ? contest.aIds : contest.bIds;
          out.matchCount++;
          if (decided) out.decidedCount++;
          if (started) award(out, contestStatus.lead, decided, ta, tb, pointsPerMatch);
          out.matches.push({
            key: `${f.id}-${contest.kind}-${contestIndex}`,
            leftNames: leftIds.map(nameOf).join(" / "), rightNames: rightIds.map(nameOf).join(" / "),
            thru: contestStatus.thru, noResult: contestStatus.noResult, holesPlayed: contestStatus.holesPlayed, lead: displayLead,
            result: decided ? contestStatus.result : "", started, decided,
            winnerTeam: displayLead === 0 ? null : (displayLead > 0 ? "A" : "B"),
          });
        }
        continue;
      }
      st = matchCloseoutStatus(fourballProgress(rh, members, f.a, f.b, game.allowance_pct ?? 100, game.team_score_mode === "aggregate" ? "aggregate" : "best_ball"), holesCount, ord, holesClosed(rh));
    }
    const started = st.thru > 0;
    const decided = st.decided;
    const reversed = ta === "B" && tb === "A";
    const displayLead = reversed ? -st.lead : st.lead;
    const leftIds = reversed ? f.b : f.a;
    const rightIds = reversed ? f.a : f.b;
    out.matchCount++;
    if (decided) out.decidedCount++;
    if (started) award(out, st.lead, decided, ta, tb, pointsPerMatch);
    out.matches.push({ key: f.id, leftNames: leftIds.map(nameOf).join(" / "), rightNames: rightIds.map(nameOf).join(" / "), thru: st.thru, noResult: st.noResult, holesPlayed: st.holesPlayed, lead: displayLead, result: decided ? (st.result === "AS" ? "Halved" : (st.result || "")) : "", started, decided, winnerTeam: displayLead === 0 ? null : (displayLead > 0 ? "A" : "B") });
  }
  return out;
}

/** Every match of a Cup session's game, and the points each side has from them. */
export function scoreCompetitionGame(game: Game, players: Player[], altShotScores: AltShotScoreRow[] = [], pointsPerMatch = 1): CompetitionSessionScore {
  const out = scoreCompetitionGameCore(game, players, altShotScores, pointsPerMatch);
  return { ...out, voidCount: out.matches.filter((m) => m.noResult).length };
}

export function combineCompetitionScores(scores: CompetitionSessionScore[]) {
  return scores.reduce((acc, s) => ({
    projectedA: acc.projectedA + s.projectedA,
    projectedB: acc.projectedB + s.projectedB,
    decidedA: acc.decidedA + s.decidedA,
    decidedB: acc.decidedB + s.decidedB,
    matchCount: acc.matchCount + s.matchCount,
    decidedCount: acc.decidedCount + s.decidedCount,
  }), { projectedA: 0, projectedB: 0, decidedA: 0, decidedB: 0, matchCount: 0, decidedCount: 0 });
}
