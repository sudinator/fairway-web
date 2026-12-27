/** 212.190 (owner, Dec 27: "an automated workflow test to go through each game type and ensure that in the event of
 *  uneven teams the game can be played and the code handles it properly — start with the Ryder Cup and follow it all
 *  the way through"). For every Cup session format, with UNEVEN sides, the chain the owner walks by hand:
 *    1 the captains' plan (lib/cup-pairings): the matches the field allows, the odd player playing along, the plan complete;
 *    2 the hand-off to Create Game (planToLineup): groups, pairings, who plays along;
 *    3 Create Game's line-up checks with the rider ticked (lib/one-step-create, lib/scramble-teams, lib/lowdown);
 *    4 the rider rides with a group (lib/grouping placeRiders) — a card for everyone;
 *    5 the Review line: matches made v planned (a notice, never a block, when short);
 *    6 the Cup scoring engine (lib/competition scoreCompetitionGame): the rider's scores count for nothing, the match
 *      count is what was made, and the side points come out right from real hole scores.
 *  The server leg (create_game_complete with plays_along rows, the session link, the planned-count drop) is
 *  ci/assert-uneven-cup-workflow.sql in the fresh-database chain. */
import { ok, report } from "./screen-harness";
import { checkPlan, matchesFor, planToLineup, emptyPlan, type PairingsPlan, type SessionFormat } from "@/lib/cup-pairings";
import { teamGroupLineupProblem, matchupsProblem, groupsProblem, plannedMatchesLine } from "@/lib/one-step-create";
import { deriveTeamFoursomesFromGroups } from "@/lib/game-structure";
import { placeRiders } from "@/lib/grouping";
import { scrambleSetupProblem, cupScrambleMatches } from "@/lib/scramble-teams";
import { lowdownSetupProblem } from "@/lib/lowdown";
import { scoreCompetitionGame } from "@/lib/competition";
import { colosseumMatchCountFor } from "@/lib/colosseum";
import type { Game, Player } from "@/lib/game-types";

const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const names: Record<string, string> = {};
const side = (t: "A" | "B", n: number) => Array.from({ length: n }, (_, i) => { const id = `${t.toLowerCase()}${i + 1}`; names[id] = id.toUpperCase(); return id; });
const TEAMS = [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }];
// a hole score per player: the rider (always the last A player) shoots 1s — if they ever counted, every result would flip
const scoresFor = (id: string, rider: string, n = 18) => Array.from({ length: n }, (_, h) => (id === rider ? 1 : id.startsWith("a") ? 4 : 5));

type Case = { format: SessionFormat; inA: number; inB: number; teamSize?: number; plan: (a: string[], b: string[]) => PairingsPlan["matches"]; expectMatches: number; planned: number };
const cases: Case[] = [
  // singles 3 v 2: two matches, the third Red plays along
  { format: "match", inA: 3, inB: 2, plan: (a, b) => [{ n: 1, a: [a[0]], b: [b[0]] }, { n: 2, a: [a[1]], b: [b[1]] }], expectMatches: 2, planned: 3 },
  // four-ball 5 v 4: two 2 v 2 groups, the fifth Red plays along (5 v 4 is no 2 v 1 shape)
  { format: "fourball", inA: 5, inB: 4, plan: (a, b) => [{ n: 1, a: [a[0], a[1]], b: [b[0], b[1]] }, { n: 2, a: [a[2], a[3]], b: [b[2], b[3]] }], expectMatches: 2, planned: 3 },
  // trifecta 5 v 4 (the owner's case): two foursomes = 6 matches, the fifth plays along
  { format: "trifecta", inA: 5, inB: 4, plan: (a, b) => [{ n: 1, a: [a[0], a[1]], b: [b[0], b[1]] }, { n: 2, a: [a[2], a[3]], b: [b[2], b[3]] }], expectMatches: 6, planned: 9 },
  // alternate shot 5 v 4: two pairs a side, the fifth plays along
  { format: "alt_shot", inA: 5, inB: 4, plan: (a, b) => [{ n: 1, a: [a[0], a[1]], b: [b[0], b[1]] }, { n: 2, a: [a[2], a[3]], b: [b[2], b[3]] }], expectMatches: 2, planned: 3 },
  // scramble, teams of 2, 5 v 4: two matches, the fifth plays along
  { format: "scramble", inA: 5, inB: 4, teamSize: 2, plan: (a, b) => [{ n: 1, a: [a[0], a[1]], b: [b[0], b[1]] }, { n: 2, a: [a[2], a[3]], b: [b[2], b[3]] }], expectMatches: 2, planned: 3 },
  // Lowdown, teams of 2, 5 v 4
  { format: "lowdown", inA: 5, inB: 4, teamSize: 2, plan: (a, b) => [{ n: 1, a: [a[0], a[1]], b: [b[0], b[1]] }, { n: 2, a: [a[2], a[3]], b: [b[2], b[3]] }], expectMatches: 2, planned: 3 },
];

for (const c of cases) {
  const A = side("A", c.inA), B = side("B", c.inB), rider = A[A.length - 1];
  const tag = `${c.format} ${c.inA} v ${c.inB}`;
  // 1 · the captains' plan
  ok(matchesFor(c.format, c.inA, c.inB, c.teamSize) === (c.format === "trifecta" ? 2 : c.expectMatches), `${tag}: the field allows ${c.format === "trifecta" ? 2 : c.expectMatches} match(es)`);
  const bare: PairingsPlan = { ...emptyPlan(), matches: c.plan(A, B) };
  const before = checkPlan(bare, c.format, A, B, names, c.teamSize);
  ok(!before.ok && before.problems.some((p) => p.includes("playing along")), `${tag}: the odd player unplaced → the plan says pair them or mark them as playing along`);
  const plan: PairingsPlan = { ...bare, play_along: [rider] };
  const after = checkPlan(plan, c.format, A, B, names, c.teamSize);
  ok(after.ok, `${tag}: with the rider marked, the plan is complete (${after.problems.join(" | ") || "no problems"})`);
  // 2 · the hand-off
  const lineup = planToLineup(plan, c.format, A, B);
  ok(lineup.exclude.length === 1 && lineup.exclude[0] === rider, `${tag}: the hand-off names the rider`);
  // 3 · Create Game's rows: team from the Cup, group from the plan, the rider ticked "Along"
  let players = [...A, ...B].map((id) => ({ id, user_id: id, display_name: names[id], team: id.startsWith("a") ? "A" : "B", tee_group: lineup.groups[id] ?? null, plays_along: id === rider, no_show: false,
    course_handicap: 0, course_handicap_source: "manual", scores: [] as (number | null)[], putts: [], fairways: [] }));
  // 4 · the rider rides with a group — never a fifth on a cart
  const rides = placeRiders(players as never);
  players = players.map((p) => { const r = rides.find((x) => x.id === p.id); return r ? { ...p, tee_group: r.group } : p; });
  const riderRow = players.find((p) => p.id === rider)!;
  ok(riderRow.tee_group != null && players.filter((p) => p.tee_group === riderRow.tee_group).length <= 4, `${tag}: the rider is in group ${riderRow.tee_group} (${players.filter((p) => p.tee_group === riderRow.tee_group).length} on the cart)`);
  // the line-up checks pass with the rider ticked
  let problem: string | null = null;
  let foursomes: { id: string; name: string; a: string[]; b: string[]; a_first?: string | null; b_first?: string | null }[] = [];
  if (c.format === "match") {
    problem = matchupsProblem("match", { teamMode: true, players: players as never, pairings: lineup.pairs, teams: TEAMS, keyOf: ((p: { user_id: string }) => p.user_id) as never }) ?? groupsProblem(players as never);
  } else if (c.format === "scramble" || c.format === "lowdown") {
    const field = players.filter((p) => !p.plays_along);
    foursomes = cupScrambleMatches(field.filter((p) => p.team === "A").map((p) => ({ key: p.id, ch: 0 })), field.filter((p) => p.team === "B").map((p) => ({ key: p.id, ch: 0 })), c.teamSize as 2);
    const keys = field.map((p) => p.id), along = [{ key: rider, name: names[rider], along: true }];
    problem = c.format === "lowdown" ? lowdownSetupProblem(foursomes as never, keys, { count: 1, exact: c.teamSize, sideNames: ["Red", "Blue"], noShows: along })
      : scrambleSetupProblem(foursomes as never, keys, "match", { exact: c.teamSize, sideNames: ["Red", "Blue"], noShows: along, method: "usga" });
  } else {
    foursomes = deriveTeamFoursomesFromGroups(players as never, TEAMS, null).map((f) => ({ ...f, a_first: f.a[0] ?? null, b_first: f.b[0] ?? null }));
    problem = teamGroupLineupProblem(c.format as never, players as never, foursomes);
  }
  ok(problem === null, `${tag}: Create Game's line-up check passes (${problem ?? "ready"})`);
  // 5 · the Review line: made v planned — a notice, not a block
  const made = c.format === "match" ? lineup.pairs.length : c.format === "scramble" || c.format === "lowdown" ? foursomes.filter((f) => f.a.length && f.b.length).length
    : foursomes.filter((f) => f.a.length > 0 && f.b.length > 0).length * (c.format === "trifecta" ? 3 : 1);
  const line = plannedMatchesLine(c.planned, made, [names[rider]]);
  ok(made === c.expectMatches && line.ok && line.warn === true && line.value.includes(`sets it to ${made}`), `${tag}: ${made} of ${c.planned} planned → a gold notice, Create enabled (${line.value})`);
  // 6 · the Cup scoring engine with real scores: the rider's 1s count for nothing
  const scored = players.map((p) => ({ ...p, scores: scoresFor(p.id, rider) }));
  const game = { id: "g", game_type: c.format, course_par: 72, allowance_pct: 100, holes_meta: holes, teams: TEAMS, pairings: c.format === "match" ? lineup.pairs : [], foursomes: c.format === "match" ? null : foursomes,
    scramble_team_size: c.teamSize ?? null, lowdown_team_size: c.teamSize ?? null, lowdown_count: 1, lowdown_mode: "match", scramble_mode: "match", status: "in_progress" } as unknown as Game;
  const withRider = scoreCompetitionGame(game, scored as unknown as Player[], [], 1);
  const without = scoreCompetitionGame(game, scored.filter((p) => p.id !== rider) as unknown as Player[], [], 1);
  ok(withRider.matchCount === c.expectMatches, `${tag}: the engine scores ${withRider.matchCount} match(es) (expected ${c.expectMatches})`);
  ok(withRider.projectedA === without.projectedA && withRider.projectedB === without.projectedB && withRider.decidedA === without.decidedA, `${tag}: the rider's scores change nothing (${withRider.projectedA}–${withRider.projectedB} either way)`);
  if (c.format !== "scramble" && c.format !== "alt_shot") ok(withRider.projectedA > withRider.projectedB, `${tag}: Red (4s) beats Blue (5s) on real scores — ${withRider.projectedA}–${withRider.projectedB}`);
}

// 212.191 — singles 3 v 2 the other way: the captains agree that b1 plays two matches; nobody plays along
{
  const A = side("A", 3), B = side("B", 2);
  const plan: PairingsPlan = { ...emptyPlan(), matches: [{ n: 1, a: [A[0]], b: [B[0]] }, { n: 2, a: [A[1]], b: [B[1]] }, { n: 3, a: [A[2]], b: [B[0]] }] };
  ok(checkPlan(plan, "match", A, B, names).ok, "singles 3 v 2 doubled: the plan is complete");
  const lineup = planToLineup(plan, "match", A, B);
  const players = [...A, ...B].map((id) => ({ id, user_id: id, display_name: names[id], team: id.startsWith("a") ? "A" : "B", tee_group: lineup.groups[id] ?? null, plays_along: false, no_show: false, course_handicap: 0, course_handicap_source: "manual", scores: [] as (number | null)[], putts: [], fairways: [] }));
  const mp = matchupsProblem("match", { teamMode: true, players: players as never, pairings: lineup.pairs, teams: TEAMS, keyOf: ((p: { user_id: string }) => p.user_id) as never });
  ok(mp === null, `singles 3 v 2 doubled: Create Game accepts three matchups (${mp ?? "ready"})`);
  ok(plannedMatchesLine(3, lineup.pairs.length).ok && !plannedMatchesLine(3, lineup.pairs.length).warn, "3 of 3 planned ✓");
  const game = { id: "g", game_type: "match", course_par: 72, allowance_pct: 100, holes_meta: holes, teams: TEAMS, pairings: lineup.pairs, foursomes: null, status: "in_progress" } as unknown as Game;
  const scored = players.map((p) => ({ ...p, scores: Array.from({ length: 18 }, () => (p.id === B[0] ? 3 : p.id.startsWith("a") ? 4 : 5)) }));
  const sc = scoreCompetitionGame(game, scored as unknown as Player[], [], 1);
  ok(sc.matchCount === 3 && sc.projectedB === 2 && sc.projectedA === 1, `b1 (3s) wins both of his matches, a2 beats b2: Blue 2–1 (got ${sc.matchCount} matches, ${sc.projectedA}–${sc.projectedB})`);
}

// Colosseum 4 v 3: no plan — every A plays every B; a rider is out of the field entirely
{
  const A = side("A", 4), B = side("B", 3), rider = A[3];
  const players = [...A, ...B].map((id) => ({ id, user_id: id, display_name: names[id], team: id.startsWith("a") ? "A" : "B", tee_group: 1, plays_along: id === rider, no_show: false, course_handicap: 0, course_handicap_source: "manual", scores: scoresFor(id, rider), putts: [], fairways: [] }));
  const game = { id: "g", game_type: "colosseum", course_par: 72, allowance_pct: 100, holes_meta: holes, teams: TEAMS, pairings: [], foursomes: null, status: "in_progress" } as unknown as Game;
  ok(colosseumMatchCountFor(game, players as never) === 9, `colosseum 4 v 3 (+1 along): 3 × 3 = 9 matches (got ${colosseumMatchCountFor(game, players as never)})`);
  const s = scoreCompetitionGame(game, players as unknown as Player[], [], 1);
  ok(s.matchCount === 9 && s.projectedA === 9 && s.projectedB === 0, `colosseum: the rider's 1s count for nothing — Red 9–0 (got ${s.matchCount} matches, ${s.projectedA}–${s.projectedB})`);
  ok(plannedMatchesLine(16, 9).warn === true, "colosseum: 9 of 16 planned is a notice, not a block");
}
report("uneven Cup workflow — every session format (212.190)");
