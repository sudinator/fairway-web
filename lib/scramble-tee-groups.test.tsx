/** 212.210 (owner, Dec 30: "creating tee groups is separate from creating teams - sometimes it lines up perfectly and sometimes it
 *  doesnt") — a team v team scramble's matches and its tee groups are set apart; two teams in different groups each keep their own
 *  score, and the match counts the holes both have played, wherever each started. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { matchTeeGroups, currentMatchTees, teeChoices, moveTeamToGroup, matchTitle, type ScrambleGroup } from "@/lib/scramble-teams";
import { scrambleTeeAssignments, teamPlayFoursomesAfter, groupsWithRiders } from "@/lib/structure-ops";
import { scrambleResults } from "@/lib/scramble-game";
import { scoreCompetitionGame } from "@/lib/competition";
import { GroupsBuilder, GroupScorecard } from "@/components/game/scorecard-views";
import { ScrambleTeamsBuilder } from "@/components/game/scramble-teams-builder";
import type { Game, Player } from "@/lib/game-types";

const eq = <V,>(actual: V, expected: V, label: string) => ok(JSON.stringify(actual) === JSON.stringify(expected), `${label} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
const K = (s: string, m: number, n: number) => Array.from({ length: n }, (_, i) => `${s}${m}${i + 1}`);
const M = (m: number, n: number, x: Partial<ScrambleGroup> = {}): ScrambleGroup => ({ id: `match-${m}`, name: `Match ${m}`, a: K("r", m, n), b: K("b", m, n), ...x });
const tg = (ms: ScrambleGroup[], size = 0) => { const t = matchTeeGroups(ms, size); return ms.flatMap((m) => [t.get(`${m.id}:a`), t.get(`${m.id}:b`)]); };

// --- the rules ---
eq(tg([M(1, 2), M(2, 2)]), [1, 1, 2, 2], "2 v 2: each match shares a foursome, as before");
eq(tg([M(1, 3), M(2, 3)]), [1, 2, 3, 4], "3 v 3: each team its own group");
eq(tg([M(1, 4)]), [1, 2], "4 v 4: each team its own group");
eq(tg([M(1, 3, { b: ["b11"] }), M(2, 3)], 3), [1, 2, 3, 4], "a 3 v 3 still being filled already has the groups it will need");
eq(tg([M(1, 2, { b_tee: 3, a_tee: 1 }), M(2, 2, { a_tee: 2, b_tee: 2 })]), [1, 3, 2, 2], "picked groups are kept");
eq(tg([M(1, 3, { a_tee: 2, b_tee: 1 })]), [2, 1], "the Blue team can go out first");
eq(tg([M(1, 3, { a_tee: 1, b_tee: 1 })]), [1, 2], "a pick that would put six in one group isn't kept");
eq(tg([M(1, 2, { a_tee: 3, b_tee: 7 })]), [1, 2], "groups are numbered 1..n, in the order picked");
{
  const ms = [M(1, 3), M(2, 3)], tees = matchTeeGroups(ms);
  eq(teeChoices(ms, tees, "match-1:a").map((c) => [c.group, c.swap]), [[1, []], [2, ["match-1:b"]], [3, ["match-2:a"]], [4, ["match-2:b"]]] as never, "3 v 3: every other group is full, so picking it swaps the two teams");
  const next = moveTeamToGroup(ms, tees, "match-1:a", 2);
  eq(tg(next), [2, 1, 3, 4], "Red and Blue of match 1 trade places");
  eq(next.map((m) => [m.a, m.b]), ms.map((m) => [m.a, m.b]), "and nobody's match changes");
  const two = [M(1, 2), M(2, 2)], t2 = matchTeeGroups(two);
  eq(teeChoices(two, t2, "match-1:b").map((c) => [c.group, c.swap.length, !!c.fresh]), [[1, 0, false], [3, 0, true]] as never, "2 v 2: a foursome that is full isn't offered; a new last group is");
  eq(tg(moveTeamToGroup(two, t2, "match-1:b", 3)), [1, 3, 2, 2], "one team split off on its own");
  eq(moveTeamToGroup(two, t2, "match-1:b", 2), two, "a group that wasn't offered changes nothing");
}
eq([matchTitle({ name: "Group 2" }, 1), matchTitle({ name: "Match 1" }, 0), matchTitle({ name: "Sharks v Jets" }, 0)], ["Match 2", "Match 1", "Sharks v Jets"], "a match saved as \"Group 2\" by an older app reads \"Match 2\"");

// --- what is saved ---
const holes = Array.from({ length: 18 }, (_, k) => ({ n: k + 1, par: 4, si: k + 1 }));
const mk = (ms: ScrambleGroup[], tee: (k: string) => number | null, x: (k: string) => Record<string, unknown> = () => ({})) => ms.flatMap((m) => [...m.a, ...m.b]).map((k) => ({ id: `id-${k}`, user_id: k, display_name: k.toUpperCase(), team: k[0] === "r" ? "A" : "B", course_handicap: 0, course_handicap_source: "manual", scores: [], no_show: false, plays_along: false, tee_group: tee(k), ...x(k) })) as unknown as Player[];
const G = (ms: ScrambleGroup[], x: Record<string, unknown> = {}) => ({ id: "g", game_type: "scramble", scramble_mode: "match", scramble_handicap: "gross", scramble_team_size: ms[0].a.length, holes_meta: holes, course_par: 72, status: "active", teams: [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }], foursomes: ms, ...x }) as unknown as Game;
{
  const ms = [M(1, 3)], g = G(ms), ps = mk(ms, () => null);
  eq(scrambleTeeAssignments(g as never, ps, ms).map((a) => a.group), [1, 1, 1, 2, 2, 2], "saving a 3 v 3 puts each team in its own group");
  ok(teamPlayFoursomesAfter(g as never, ps) === null, "a tee-group change never works the matches out again");
}

{ // whoever plays along: with the people they ride with, never a fifth, whatever the teams' groups are numbered now (cold review)
  const after = (ms: ScrambleGroup[], next: ScrambleGroup[], tee: (k: string) => number | null, rider: number | null) => {
    const g = G(ms), ps = [...mk(next, tee), { ...mk([M(9, 1)], () => rider)[0], id: "rider", user_id: "rider", plays_along: true }] as Player[];
    const out = groupsWithRiders(ps, scrambleTeeAssignments(g as never, ps, next)), n = new Map<number, number>(); out.forEach((a) => a.group != null && n.set(a.group, (n.get(a.group) ?? 0) + 1));
    ok([...n.values()].every((x) => x <= 4), `never five in a group (${JSON.stringify([...n])})`); return out.find((a) => a.player === "rider")!.group; };
  const one = [M(1, 4)], two = [M(1, 4), M(2, 4)];
  eq(after(one, one, () => 1, 2), 3, "an older 4 v 4 in one group, the rider alone in 2: the teams take 1 and 2, the rider's own group is 3");
  eq(after(one, two, (k) => (k[1] === "1" ? (k[0] === "r" ? 1 : 2) : null), 3), 5, "a second match added: the rider's own group stays after the teams'");
  const mix = [M(1, 2), M(2, 3)], tee = (k: string) => (k[1] === "1" ? (k[0] === "r" ? 1 : 2) : k[0] === "r" ? 3 : 4);
  eq(after(mix, moveTeamToGroup(mix, currentMatchTees(mix, tee), "match-1:a", 2), tee, 1), 2, "Red 1 joins Blue 1: that group is full, so their rider goes to the smallest with room, not to a full one");
  const lone = [M(1, 1), M(2, 3)], t2 = (k: string) => (k[1] === "1" ? (k[0] === "r" ? 1 : 2) : k[0] === "r" ? 3 : 4);
  eq(after(lone, moveTeamToGroup(lone, currentMatchTees(lone, t2), "match-1:b", 1), t2, 2), 1, "Blue 1 joins Red 1 and its rider comes too");
  eq(teeChoices([M(1, 2)], new Map([["match-1:a", 1], ["match-1:b", 2]]), "match-1:b", [1]).map((c) => [c.group, c.swap.length]), [[1, 1], [2, 0]] as never, "a group with two players and a rider has no room for two more: the teams can only trade places");
}

// --- results: the holes both teams have played ---
const rows = (side: "a" | "b", s: Record<number, number>) => Object.entries(s).map(([h, v]) => ({ game_id: "g", foursome_id: "match-1", side, hole_index: Number(h) - 1, strokes: v }));
const run = (from: number, n: number, v: (h: number) => number) => Object.fromEntries(Array.from({ length: n }, (_, i) => ((from - 1 + i) % 18) + 1).map((h) => [h, v(h)]));
const both = (g: Game, ps: Player[], r: unknown[]) => { const m = scrambleResults(g, ps, r as never).matches[0], c = scoreCompetitionGame(g, ps, r as never, 1).matches[0] as { thru: number; lead: number; decided: boolean; noResult?: boolean }; ok(m.status.thru === c.thru && m.status.lead === c.lead && m.status.decided === c.decided && !!m.status.noResult === !!c.noResult, `the game and the Cup agree (${JSON.stringify(m.status)} / ${JSON.stringify(c)})`); return m; };
{
  const ms = [M(1, 3)], split = (k: string) => (k[0] === "r" ? 1 : 2);
  const from = (a: number | null, b: number | null) => mk(ms, split, (k) => ({ start_hole: k[0] === "r" ? a : b }));
  // both from 1, Reds three holes ahead on the course
  let m = both(G(ms), from(1, 1), [...rows("a", run(1, 12, (h) => (h <= 2 ? 3 : 4))), ...rows("b", run(1, 9, () => 4))]);
  eq([m.line, m.split], ["Reds 2 UP thru 9", true] as never, "thru 12 against thru 9: nine holes count");
  // Reds from 1, Blues from 10: nothing in common for nine holes, then two at a time
  m = both(G(ms), from(1, 10), [...rows("a", run(1, 9, () => 3)), ...rows("b", run(10, 9, () => 4))]);
  eq(m.status.thru, 0, "1–9 against 10–18: no hole both have played");
  m = both(G(ms), from(1, 10), [...rows("a", run(1, 12, () => 3)), ...rows("b", run(10, 11, () => 4))]);
  eq([m.status.thru, m.status.lead, m.status.decided], [5, 5, false] as never, "Reds 1–12, Blues 10–2: holes 1, 2, 10, 11 and 12 count");
  m = both(G(ms), from(1, 10), [...rows("a", run(1, 18, () => 3)), ...rows("b", run(10, 18, () => 4))]);
  eq([m.status.result, m.line], ["10&8", "Reds won 10&8"] as never, "a lead that can't be caught ends the match, by holes both have played");
  m = both(G(ms), from(1, 10), [...rows("a", run(1, 18, (h) => (h === 5 ? 3 : 4))), ...rows("b", run(10, 18, (h) => (h === 14 ? 3 : 4)))]);
  eq([m.status.thru, m.line], [18, "Halved"] as never, "one hole each over eighteen: halved");
  // ended
  const end = (a: number, b: number, ra: unknown[], rb: unknown[]) => both(G(ms, { status: "ended" }), from(a, b), [...ra, ...rb]);
  m = end(1, 1, rows("a", run(1, 12, () => 3)), rows("b", run(1, 9, () => 4)));
  eq([m.status.decided, m.status.lead, m.status.thru], [true, 9, 9] as never, "ended with Reds thru 12 and Blues thru 9: it stands on nine, and Blues don't lose the three they never reached");
  m = end(1, 1, rows("a", run(1, 12, () => 3)), rows("b", run(1, 8, () => 4)));
  ok(!!m.status.noResult, "ended with eight in common: no result");
  const gap = run(1, 18, () => 4); delete (gap as Record<number, number>)[7];
  m = end(1, 10, rows("a", gap), rows("b", run(10, 18, () => 4)));
  eq([m.status.lead, m.status.thru], [-1, 18] as never, "ended: a score Reds left out on a hole they passed still loses it");
  // one group: exactly as before — an unfilled hole stops the count
  m = both(G([M(1, 2)]), mk([M(1, 2)], () => 1), [...rows("a", { 1: 3, 2: 3, 4: 3 }), ...rows("b", { 1: 4, 2: 4 })]);
  eq([m.line, m.split], ["Reds 2 UP thru 2", false] as never, "both teams in one group: as before");
}

// --- the screens ---
const pick = async (el: HTMLElement, label: string, value: string) => { const s = el.querySelector(`[aria-label="${label}"]`) as HTMLSelectElement; await act(async () => { s.value = value; s.dispatchEvent(new Event("change", { bubbles: true })); }); };
const opts = (el: HTMLElement, label: string) => [...(el.querySelector(`[aria-label="${label}"]`) as HTMLSelectElement).options].map((o) => o.textContent);
void (async () => {
{
  const ms = [M(1, 3), M(2, 3)], at = matchTeeGroups(ms), tee = (k: string) => at.get(`match-${k[1]}:${k[0] === "r" ? "a" : "b"}`)!;
  let saved: ScrambleGroup[] | null = null; const S = () => saved!;
  const t = renderScreen(<GroupsBuilder game={G(ms)} players={mk(ms, tee)} onSetTeeGroup={async () => {}} onSaveScramble={(g) => { saved = g; }} onRandomize={async () => {}} onClearGroups={async () => {}} canRandomize />);
  ok(t.el.querySelectorAll("[data-scramble-match-card]").length === 2 && t.el.querySelectorAll("[data-split-teams]").length === 2 && (t.el.textContent || "").includes("2 of 2 matches ready"), "two matches, ready, each saying its teams keep their own score");
  eq([...t.el.querySelectorAll("[data-goes-out]")].map((x) => x.textContent), ["Group 1Reds · Match 1 · R11, R12, R13", "Group 2Blues · Match 1 · B11, B12, B13", "Group 3Reds · Match 2 · R21, R22, R23", "Group 4Blues · Match 2 · B21, B22, B23"], "who goes out together");
  eq(opts(t.el, "Tee group for Reds, Match 1"), ["Group 1", "Group 2 · swap with Blues (Match 1)", "Group 3 · swap with Reds (Match 2)", "Group 4 · swap with Blues (Match 2)"], "the choices say who trades places");
  await pick(t.el, "Tee group for Reds, Match 1", "2");
  eq([tg(S()), S().map((m) => m.a.join() + "/" + m.b.join())], [[2, 1, 3, 4], ms.map((m) => m.a.join() + "/" + m.b.join())] as never, "saved: the groups changed, the matches didn't");
  saved = null; await pick(t.el, "Match 1 Reds player 2", "r22");
  eq(S().map((m) => m.a), [["r11", "r22", "r13"], ["r21", "r12", "r23"]], "picking a player from the other match swaps the two");
  eq(tg(S()), [1, 2, 3, 4], "and the groups stay with the teams");
  saved = null; await pick(t.el, "Match 2 Blues player 1", "");
  eq(S().map((m) => m.b.length), [3, 2], "taking a player out leaves a gap");
  t.unmount();
  const started = renderScreen(<GroupsBuilder game={G(ms, { alt_shot_scoring_started_at: "2027-01-28" })} players={mk(ms, tee)} onSetTeeGroup={async () => {}} onSaveScramble={() => {}} />);
  ok([...started.el.querySelectorAll("select")].every((s) => (s as HTMLSelectElement).disabled) && (started.el.textContent || "").includes("locked because scoring has started"), "locked once there are scores");
  started.unmount();
}
{ // a club game's Teams step (and Create): the same choice on each team
  const ms = [M(1, 3)]; let saved: ScrambleGroup[] | null = null;
  const t = renderScreen(<ScrambleTeamsBuilder game={G(ms, { teams: null })} players={mk(ms, (k) => (k[0] === "r" ? 1 : 2))} readOnly={false} onSave={(g) => { saved = g; }} />);
  const label = [...t.el.querySelectorAll("[data-team-tee-group]")].map((x) => x.getAttribute("data-team-tee-group")!);
  ok(label.length === 2 && !!t.el.querySelector("[data-split-teams]") && t.el.querySelectorAll("[data-goes-out]").length === 2, `each team has its tee group (${label})`);
  await pick(t.el, `Tee group for ${label[0]}`, "2"); eq(tg(saved!), [2, 1], "and can go out second");
  t.unmount();
}
{ // the card: my team is scored here, theirs is shown
  const ms = [M(1, 3)], ps = mk(ms, (k) => (k[0] === "r" ? 1 : 2)), sent: string[] = [];
  const r = [...rows("a", run(1, 12, () => 4)), ...rows("b", run(1, 9, () => 4))];
  const card = (inGroup: Player[], extra: unknown[] = r) => renderScreen(<GroupScorecard game={G(ms)} players={inGroup} allPlayers={ps} user={{ id: inGroup[0].user_id } as never} isMarker markerName={null} teeMode groupLabel="Group 1" onTakeOver={() => {}} onRelease={() => {}} onSetHole={() => {}} onSetScrambleScore={(f, s, h) => { sent.push(`${f}:${s}:${h}`); }} altShotScores={extra as never} />);
  let t = card(ps.slice(0, 3));
  const says = t.el.textContent || "";
  ok(says.includes("You're keeping score for Reds") && says.includes("Blues · view only") && says.includes("Group 1 · thru 12") && says.includes("Group 2 · thru 9"), "it says whose score this card takes, and where each team is");
  ok(says.includes("Counts the 9 holes both teams have played") && !t.el.querySelector("[data-missing-scores]") && !t.el.querySelector("[data-missing]"), "the team behind isn't \"missing scores\"");
  ok(t.el.querySelectorAll("[data-scramble-cell]").length === 18 && t.el.querySelectorAll("[data-scramble-theirs]").length === 18, "one column to score, one to look at");
  act(() => { (t.el.querySelector("[data-scramble-theirs]") as HTMLElement).click(); });
  ok(!document.querySelector("[data-hole-editor]"), "tapping theirs opens nothing, even for the group's scorer");
  act(() => { (t.el.querySelector("#grphole-12 [data-scramble-cell]") as HTMLElement).click(); });
  ok(!!document.querySelector("[data-hole-editor]"), "tapping ours opens the score pad"); t.unmount();
  t = card(ps.slice(0, 3), [...rows("a", { 1: 4, 3: 4 }), ...rows("b", run(1, 9, () => 4))]);
  ok((t.el.querySelector("[data-missing-scores]")?.textContent || "").includes("Hole 2: no score for Reds"), "a hole OUR team skipped is still flagged"); t.unmount();
  const one = mk([M(1, 2)], () => 1), u = renderScreen(<GroupScorecard game={G([M(1, 2)])} players={one} allPlayers={one} user={{ id: "r11" } as never} isMarker markerName={null} teeMode groupLabel="Group 1" onTakeOver={() => {}} onRelease={() => {}} onSetHole={() => {}} altShotScores={[] as never} />);
  ok(u.el.querySelectorAll("[data-scramble-cell]").length === 36 && !(u.el.textContent || "").includes("view only") && (u.el.textContent || "").includes("You're scoring Group 1"), "both teams in one group: one card for both, as before"); u.unmount();
}
report("scramble tee groups");
})();
