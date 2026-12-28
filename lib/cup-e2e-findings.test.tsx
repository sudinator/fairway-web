/** 212.196 — what the run on the real database (lib/cup-e2e.tsx) found, pinned here so `npm test` catches each one. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { scoreCompetitionGame } from "@/lib/competition";
import { GroupScorecard } from "@/components/game/scorecard-views";
import type { Game, Player } from "@/lib/game-types";

const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const teams = [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }];
const P = (n: string, team: string | null, score: number | null, x: Record<string, unknown> = {}) => ({ id: `p-${n}`, user_id: `u-${n}`, display_name: n, team, tee_group: 1, course_handicap: 0, course_handicap_source: "manual", no_show: false, scores: Array(18).fill(score), ...x }) as unknown as Player;
const G = (game_type: string, foursomes: unknown, x: Record<string, unknown> = {}) => ({ id: "g", game_type, teams, holes_meta: holes, course_par: 72, allowance_pct: 100, pairings: [], foursomes, status: "active", ...x }) as unknown as Game;

// 1. a Trifecta's 2 v 1 group: two singles (the lone player plays each opponent) and the best ball — all three reach the Cup
for (const flip of [false, true]) {
  const pair = ["Amit", "Raj"].map((n, i) => P(n, flip ? "B" : "A", 4 + i)), lone = P("Karan", flip ? "A" : "B", 5);
  const f = { id: "g1", name: "Group 1", a: flip ? ["u-Karan"] : ["u-Amit", "u-Raj"], b: flip ? ["u-Amit", "u-Raj"] : ["u-Karan"] };
  const sc = scoreCompetitionGame(G("trifecta", [f]), [...pair, lone], [], 1);
  const [mine, theirs] = flip ? [sc.projectedB, sc.projectedA] : [sc.projectedA, sc.projectedB];
  ok(sc.matchCount === 3 && sc.decidedCount === 3 && mine === 2.5 && theirs === 0.5, `trifecta ${flip ? "1 v 2" : "2 v 1"}: three matches, 2½–½ (got ${sc.matchCount}, ${mine}–${theirs})`);
}
(async () => {
  // 2. a scramble's player who plays along: a card with a score box on every hole — alone in a group, or riding with teams
  const rider = P("Sam", "A", null, { plays_along: true });
  const field = ["Amit", "Raj"].map((n) => P(n, "A", null)).concat(["Karan", "Bo"].map((n) => P(n, "B", null)));
  const game = G("scramble", [{ id: "m1", name: "Match 1", a: ["u-Amit", "u-Raj"], b: ["u-Karan", "u-Bo"] }], { scramble_mode: "match", scramble_team_size: 2, scramble_handicap: "usga" });
  for (const [label, on] of [["alone in a group", [rider]], ["riding with the teams", [...field, rider]]] as const) {
    const sets: unknown[] = [];
    const s = renderScreen(<GroupScorecard game={game} players={[...on]} allPlayers={[...field, rider]} user={{ id: "u-Sam" }} isMarker markerName={null} onTakeOver={() => {}} onRelease={() => {}} onSetHole={(...a) => { sets.push(a); }} onSetScrambleScore={() => { sets.push("team"); }} teeMode groupLabel="Group 1" />);
    const mine = [...s.el.querySelectorAll<HTMLElement>("[data-hole-cell]")];
    ok(mine.length === 18 && mine.every((c) => c.getAttribute("data-hole-cell")!.endsWith(":Sam")), `scramble, ${label}: Sam has 18 boxes of his own (${mine.length})`);
    ok(s.el.querySelectorAll("[data-scramble-cell]").length === (on.length > 1 ? 36 : 0), `scramble, ${label}: the teams keep their own table`);
    await act(async () => { mine[0].click(); });
    const four = [...document.querySelectorAll<HTMLButtonElement>("[data-hole-editor] button")].find((b) => b.textContent === "4")!; await act(async () => { four.click(); });
    ok(JSON.stringify(sets) === JSON.stringify([["p-Sam", 0, { strokes: 4 }]]), `scramble, ${label}: the score goes on Sam's card, not a team's (${JSON.stringify(sets)})`);
    s.unmount();
  }
  report("found by the real-database run (212.196)");
})();
