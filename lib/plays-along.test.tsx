/** 212.186 (owner, Dec 27: "the ability to pick a player that will sit out and whose scores won't count, even though they
 * will play the round and keep their score on the group card") — PLAYS ALONG. The rules: in no unit, match or team
 * count; Review's planned-match line is a notice when short, a block when over; the editors carry the toggle. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { CompactTeamEditor } from "@/components/game/compact-team-editor";
import { plannedMatchesLine, groupsProblem, matchupsProblem, teamGroupLineupProblem } from "@/lib/one-step-create";
import { deriveTeamFoursomesFromGroups } from "@/lib/game-structure";
import { placeRiders } from "@/lib/grouping";
import { colosseumMatchCountFor, inField } from "@/lib/colosseum";
import { outOfPlay } from "@/lib/game-types";
import { decideSetupChange } from "@/lib/game-setup-policy";
import type { Game, Player } from "@/lib/game-types";
import { skinsTotals } from "@/lib/game-results"; import { buildRecap } from "@/lib/game-recap"; import { liveResults } from "@/lib/live-results"; import { SkinsView } from "@/components/game/scoring-views";

// --- the planned-match line -------------------------------------------------------------------------------------------
const short = plannedMatchesLine(6, 5, ["Vikram"]);
ok(short.ok && short.warn === true && short.value.includes("sets it to 5") && short.value.includes("Vikram plays along"), `fewer than planned: a notice that names who plays along (got ${short.value})`);
const over = plannedMatchesLine(6, 7);
ok(over.ok && over.warn === true && over.value.includes("sets it to 7"), "212.200: more than planned is told, never a block");
ok(plannedMatchesLine(6, 6).ok && !plannedMatchesLine(6, 6).warn && plannedMatchesLine(6, 6).value.includes("✓"), "exactly as planned: the tick");
ok(!plannedMatchesLine(6, 0).ok, "no matches at all still blocks");
ok(plannedMatchesLine(undefined, 3).ok && plannedMatchesLine(undefined, 3).value === "3 matches", "no plan: just the count");

// --- the checks skip a player who plays along ---------------------------------------------------------------------------
const pl = (i: number, team: string | null, g: number | null, along = false) => ({ id: `x${i}`, user_id: `u${i}`, display_name: `P${i}`, team, tee_group: g, plays_along: along, no_show: false });
// team singles 3 v 2 + one playing along: equal sides once they're left out, every match set
const singles = [pl(1, "A", 1), pl(2, "A", 2), pl(3, "B", 1), pl(4, "B", 2), pl(5, "A", 2, true)];
const keyOf = (p: { user_id: string | null; id: string }) => p.user_id ?? p.id;
const mp = matchupsProblem("match", { teamMode: true, players: singles as never, pairings: [{ a: "u1", b: "u3" }, { a: "u2", b: "u4" }], teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], keyOf: keyOf as never });
ok(mp === null, `team singles: 3 v 2 with one playing along is 2 v 2 and ready (got ${mp})`);
const mpOff = matchupsProblem("match", { teamMode: true, players: singles.map((p) => ({ ...p, plays_along: false })) as never, pairings: [{ a: "u1", b: "u3" }, { a: "u2", b: "u4" }], teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], keyOf: keyOf as never });
ok((mpOff || "").includes("3 v Blue 2") && (mpOff || "").includes("second match"), `the same field with nobody playing along is 3 v 2 and blocked, with both ways out named (got ${mpOff})`);
// groups: the plays-along player rides with any group (counts for the 4 cap) or none; never a lone group member
ok(groupsProblem([pl(1, "A", 1), pl(2, "B", 1), pl(3, "A", 1, true)]) === null, "a group of two plus one playing along is fine");
ok((groupsProblem([pl(1, "A", 1), pl(2, "B", 1), pl(3, "A", 1), pl(4, "B", 1), pl(5, "A", 1, true)]) || "").includes("5 players"), "five on a cart is still too many");
ok((groupsProblem([pl(1, "A", 1), pl(2, "B", 2), pl(3, "A", 2, true)]) || "").includes("only 1 player"), "a group whose only contestant is alone is still lone");
// four-ball family: the plays-along player is in no unit and needs no group
const fb = [pl(1, "A", 1), pl(2, "A", 1), pl(3, "B", 1), pl(4, "B", 1), pl(5, "A", null, true)];
const fs = [{ id: "g1", name: "Group 1", a: ["x1", "x2"], b: ["x3", "x4"], a_first: "x1", b_first: "x3" }];
// 212.189 (owner: a trifecta's plays-along player "in his own group" had no card): once groups exist, a rider needs one
ok((teamGroupLineupProblem("alt_shot", fb as never, fs) || "").includes("P5 plays along but isn't in a group"), `alternate shot: the fifth, playing along with no group, is flagged (got ${teamGroupLineupProblem("alt_shot", fb as never, fs)})`);
ok(teamGroupLineupProblem("alt_shot", fb.map((p) => (p.id === "x5" ? { ...p, tee_group: 2 } : p)) as never, fs) === null, "…and ready once they have a group of their own");
ok((groupsProblem([pl(1, "A", 1), pl(2, "B", 1), pl(3, "A", null, true)]) || "").includes("playing along isn't in a group"), "match play: a rider without a group is flagged once groups exist");
const placed = placeRiders([pl(1, "A", 1), pl(2, "B", 1), pl(3, "A", 1), pl(4, "B", 1), pl(5, "A", 2), pl(6, "B", 2), pl(7, "A", null, true), pl(8, "B", null, true)]);
ok(JSON.stringify(placed) === JSON.stringify([{ id: "x7", group: 2 }, { id: "x8", group: 2 }]), `riders go to the smallest group with room (got ${JSON.stringify(placed)})`);
const own = placeRiders([pl(1, "A", 1), pl(2, "B", 1), pl(3, "A", 1), pl(4, "B", 1), pl(5, "A", null, true)]);
ok(JSON.stringify(own) === JSON.stringify([{ id: "x5", group: 2 }]), `a full group → a group of their own (got ${JSON.stringify(own)})`);
ok(placeRiders([pl(1, "A", null), pl(2, "B", null, true)]).length === 0, "no groups yet → nothing to place");
// the derived foursomes leave them out even when they ride with the group
const rides = [pl(1, "A", 1), pl(2, "A", 1), pl(3, "B", 1), pl(4, "B", 1), pl(5, "A", 1, true)];
const derived = deriveTeamFoursomesFromGroups(rides as never, [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], null);
ok(derived.length === 1 && derived[0].a.length === 2 && derived[0].b.length === 2 && !derived[0].a.includes("u5"), `the unit is 2 v 2; the rider is in neither side (got ${JSON.stringify(derived[0])})`);
// Colosseum: out of the field even with scores on the card; the Cup count is A × B of the field
const cp = (i: number, team: string, along = false, scores: (number | null)[] = []) => ({ id: `c${i}`, user_id: `c${i}`, display_name: `C${i}`, team, plays_along: along, no_show: false, scores });
ok(!inField(cp(9, "A", true, [4, 5]) as never) && inField(cp(8, "A", false, [4]) as never), "a player playing along is never in the Colosseum field, scores or not");
const field = [cp(1, "A"), cp(2, "A"), cp(3, "B"), cp(4, "B"), cp(5, "B"), cp(6, "B", true)];
ok(colosseumMatchCountFor({ game_type: "colosseum", teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }] }, field as never) === 6, `Cup Colosseum 2 v 3 (+1 along) = 6 matches (got ${colosseumMatchCountFor({ game_type: "colosseum", teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }] }, field as never)})`);
ok(outOfPlay({ plays_along: true }) && outOfPlay({ no_show: true }) && !outOfPlay({ no_show: false, plays_along: false }) && !outOfPlay(null), "outOfPlay: no-show or plays along");

// --- the policy: on asks, off is one tap before scores ------------------------------------------------------------------
const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const game = { id: "g", game_type: "match", status: "in_progress", teams: [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }], holes_meta: holes, course_par: 72, allowance_pct: 100, pairings: [], foursomes: null } as unknown as Game;
const P = (i: number, name: string, team: string | null, along = false): Player => ({ id: `p${i}`, user_id: `u${i}`, display_name: name, course_handicap: 10, course_handicap_source: "manual", team, no_show: false, plays_along: along, scores: [], putts: [], fairways: [] } as unknown as Player);
const ps = [P(1, "Raj", "A"), P(2, "Sam", "B"), P(3, "Bo", "A"), P(4, "Lex", "B", true)];
const on = decideSetupChange({ game, players: ps, action: { type: "toggle_plays_along", player: ps[0], next: true } });
ok(on.decision === "confirm" && (on as { message?: string }).message?.includes("match is dropped"), `turning it on asks, and says the match is dropped (got ${on.decision})`);
ok(decideSetupChange({ game, players: ps, action: { type: "toggle_plays_along", player: ps[3], next: false } }).decision === "allow", "turning it off before any scores is one tap");

// --- the compact team editor: the toggle, the tag, the side totals -------------------------------------------------------
(async () => {
  const flips: [string, boolean][] = [];
  const t = renderScreen(<CompactTeamEditor game={{ ...game, game_type: "fourball" } as Game} players={ps} onSetTeam={async () => {}} onSetPlaysAlong={async (p, next) => { flips.push([p.display_name, next]); }} />);
  const sum = [...t.el.querySelectorAll("[data-team-summary]")].map((x) => x.textContent || "");
  ok(sum[1].includes("1 player"), `the side total leaves out the player playing along (got ${JSON.stringify(sum)})`);
  const lex = t.el.querySelector('[data-compact-player="Lex"]');
  ok(!!lex && (lex.textContent || "").includes("plays along") && (lex.querySelector("[data-plays-along]") as HTMLButtonElement).textContent === "Along ✓", "the row is tagged and the toggle is on");
  const btn = (who: string) => t.el.querySelector(`[data-plays-along="${who}"]`) as HTMLButtonElement;
  ok(btn("Raj").offsetHeight >= 0 && btn("Raj").style.width === "44px" && btn("Raj").style.height === "44px", "the toggle is a 44px square (tap target)");
  await act(async () => { btn("Raj").click(); });
  await act(async () => { btn("Lex").click(); });
  ok(JSON.stringify(flips) === JSON.stringify([["Raj", true], ["Lex", false]]), `tap = on, tap again = off (got ${JSON.stringify(flips)})`);
  const t2 = renderScreen(<CompactTeamEditor game={{ ...game, game_type: "fourball" } as Game} players={ps} onSetTeam={async () => {}} />);
  ok(!t2.el.querySelector("[data-plays-along]"), "no handler, no toggle (Manage Game's own card)");
  // 212.206 (owner, Dec 29: "playing along by definition is not a part of any game being played so they win nothing"): individual
  // skins on every surface. By hand: Raj takes every hole from Sam; Neil has the lowest card and only plays along.
  const hm = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), flat = (n: number) => Array(18).fill(n);
  const sk = (id: string, name: string, n: number, along = false) => ({ id, user_id: `u-${id}`, display_name: name, team: null, tee_group: 1, no_show: false, plays_along: along, start_hole: along ? 10 : null, course_handicap: 0, course_handicap_source: "manual", handicap_index: 0, scores: flat(n), putts: [], fairways: [], penalties: [], sand: [] });
  const field = [sk("r", "Raj", 4), sk("s", "Sam", 5), sk("n", "Neil", 3, true)] as unknown as Player[];
  for (const mode of ["carryover", "split"]) {
    const g = { id: "g", name: "G", course: "C", course_par: 72, game_type: "skins", skins_mode: mode, status: "ended", allowance_pct: 100, teams: null, foursomes: null, pairings: [], holes_meta: hm } as unknown as Game;
    const t3 = skinsTotals(g, field); ok(t3.byPlayer["u-r"] === 18 && !t3.byPlayer["u-n"], `${mode}: Raj has all 18 skins, whoever plays along none (${JSON.stringify(t3.byPlayer)})`);
    const rec = JSON.stringify(buildRecap(g, field)); ok(rec.includes("Raj won 18 skins") && !/Neil won|"name":"Neil"/.test(rec), `${mode}: the recap names Raj, and doesn't list Neil`);
    const live = liveResults({ game: { ...g, teams: [] } as never, players: field.map((p) => ({ ...p, ch: 0 })) as never, pairings: [], foursomes: [] });
    ok(live.skins["r"] === 18 && !live.skins["n"] && (live.carry?.carried.length ?? 0) === 0, `${mode}: the public link agrees`);
    const v = renderScreen(<SkinsView game={g} players={field} user={{ id: "u-s" }} isCreator={false} mode="play" onChanged={() => {}} />), txt = v.el.textContent || "";
    ok(txt.includes("Raj") && !txt.includes("Neil"), `${mode}: the Skins screen doesn't list him (${txt.slice(0, 160)})`);
  }
  report("plays along (212.186)");
})();
