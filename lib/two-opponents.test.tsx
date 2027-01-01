/** 212.202 (owner, Dec 28): "the single player should have 2 columns for their scorecard to reflect handicaps off each of their
 *  opponents … each of his gross scores will match but net scores will differ". Trifecta 2 v 1 (either side) and a singles
 *  player with a second match; five columns when a fourth player is in the group; every other shape is unchanged. */
import { renderScreen, eq, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { GroupScorecard } from "@/components/game/scorecard-views";
import { ScoreEntryCard } from "@/components/ui";
import { opponentCards } from "./two-opponents";
import { opponentsOf, strokeSets } from "./game-shape";
import { computeTrifecta } from "./golf";
import type { Game, Player } from "./game-types";

const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const P = (i: number, name: string, team: string, ch: number, g: (number | null)[]) => ({ id: `p${i}`, user_id: `u${i}`, display_name: name, handicap_index: ch, course_handicap: ch, course_handicap_source: "manual", tee_group: 1, team, no_show: false, scores: g, putts: [], fairways: [], penalties: [], sand: [] }) as unknown as Player;
const all = (n: number) => holes.map(() => n);
const amit = P(1, "Amit", "A", 10, all(5)), sam = P(2, "Sam", "B", 5, all(5)), vik = P(3, "Vikram", "B", 14, all(5)), probir = P(4, "Probir", "A", 8, all(5));
const base = { id: "g", status: "active", teams: [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }], foursomes: [], pairings: [], holes_meta: holes, course_par: 72, allowance_pct: 100 };
const G = (x: object) => ({ ...base, ...x }) as unknown as Game;
const noop = async () => {};
const card = (game: Game, ps: Player[], onSetHole: (...a: unknown[]) => unknown = noop, matchOf?: (p: Player) => number | null) => renderScreen(<GroupScorecard game={game} players={ps} allPlayers={ps} user={{ id: "u9" }} isMarker={true} markerName="Me" onTakeOver={noop} onRelease={noop} onSetHole={onSetHole as never} matchOf={matchOf} />);
type S = ReturnType<typeof renderScreen>;
const heads = (s: S) => [...s.el.querySelectorAll("[data-card-col]")].map((c) => c.getAttribute("data-card-col") + (c.getAttribute("data-card-vs") ? `>${c.getAttribute("data-card-vs")}` : "")).join(" | ");
const vsHeads = (s: S) => [...s.el.querySelectorAll("[data-vs-head]")].map((x) => [...x.children].map((c) => c.textContent).join(" ")).join(" | ");
const nets = (s: S, v: string) => [...s.el.querySelectorAll(`[data-net-v="${v}"]`)].map((x) => x.textContent).join("");

for (const [label, f] of [["lone player on side A", { a: ["u1"], b: ["u2", "u3"] }], ["lone player on side B", { a: ["u2", "u3"], b: ["u1"] }]] as const) {
  const game = G({ game_type: "trifecta", foursomes: [{ id: "f", name: "F", ...f }] });
  const s = card(game, [amit, sam, vik]);
  const mine = "Amit>Sam | Amit>Vikram", theirs = "Sam | Vikram";
  eq(heads(s), label.endsWith("A") ? `${mine} | ${theirs}` : `${theirs} | ${mine}`, `trifecta, ${label}: four columns, two of them his`);
  // 10 v 5: he gives nothing and gets 5 (S.I. 1–5). 10 v 14: he gives 4.
  eq(vsHeads(s), "v Sam gets 5 | v Vikram gives 4", `trifecta, ${label}: each column has its own strokes`);
  eq(nets(s, "Sam"), "444445555" + "555555555", `trifecta, ${label}: net v Sam takes his 5 strokes`);
  eq(nets(s, "Vikram"), "5".repeat(18), `trifecta, ${label}: net v Vikram takes none`);
  // the strokes and the running score are the engine's own
  const members = [amit, sam, vik].map((p) => ({ id: p.user_id!, gross: p.scores as number[], ch: p.course_handicap as number, noShow: false }));
  const singles = computeTrifecta(holes as never, members, [...f.a], [...f.b], 100, "best_ball", false).contests.filter((c) => c.kind === "single");
  eq(singles.length, 2, "the engine scores two singles for him");
  const cards = opponentCards(game, amit, [amit, sam, vik]);
  eq(cards.map((c) => `${c.name} ${c.run[4]} ${c.run[17]}`).join(" | "), "Sam 5UP 5UP | Vikram 4DN 4DN", `${label}: a running score for each match, from his side`);
  for (const c of singles) {
    const onA = c.aIds[0] === "u1", opp = onA ? c.bIds[0] : c.aIds[0], mineCard = cards.find((x) => x.key === opp)!;
    ok(c.perHole.every((h, i) => (onA ? h.aNet : h.bNet)! - (onA ? h.bNet : h.aNet)! === -(mineCard.strokes[i] - mineCard.gives[i])), `${label}: the strokes on the card are the ones the match v ${mineCard.name} is scored with`);
  }
  s.unmount();
}
{ // a fourth player in the group: five columns
  const game = G({ game_type: "trifecta", foursomes: [{ id: "f", name: "F", a: ["u1"], b: ["u2", "u3"] }] });
  const s = card(game, [amit, sam, vik, { ...probir, plays_along: true } as Player]);
  eq(heads(s), "Amit>Sam | Amit>Vikram | Sam | Vikram | Probir", "a foursome with a 2 v 1: five columns");
  const rider = s.el.querySelector('[data-card-col="Probir"]')!.textContent!;
  ok(!/opponent|low/.test(rider) && rider.includes("hcp 8"), `somebody playing along shows only his own handicap (${rider})`);
  ok(s.text.includes("green = net score v that opponent"), "the key explains the green box"); s.unmount();
}
{ // one score, entered once: tapping either column writes the same player and hole, and he is asked for once
  const blank = { ...amit, scores: all(5).map((g, i) => (i === 0 ? null : g)) } as unknown as Player;
  const game = G({ game_type: "trifecta", foursomes: [{ id: "f", name: "F", a: ["u1"], b: ["u2", "u3"] }] });
  for (const v of ["Sam", "Vikram"]) {
    const got: unknown[][] = []; const s = card(game, [blank, sam, vik], (...a) => { got.push(a); });
    const cell = s.el.querySelector(`[data-vs="${v}"][data-hole-cell]`) as HTMLElement; ok(!!cell, `his column v ${v} has a cell to tap`);
    act(() => cell.click());
    const five = [...document.querySelectorAll("button")].find((b) => b.textContent!.trim().startsWith("5")) as HTMLElement;
    ok(!!five, "the score picker opens"); act(() => five.click());
    ok(got.length > 0 && got.every((a) => JSON.stringify(a).includes("p1")), `the score entered v ${v} is saved once, on his one card (${JSON.stringify(got).slice(0, 90)})`);
    s.unmount();
  }
}
{ // singles: the short side's player plays twice
  const game = G({ game_type: "match", pairings: [{ a: "u1", b: "u2" }, { a: "u1", b: "u3" }] });
  const s = card(game, [amit, sam, vik], noop, (p) => { const i = game.pairings.findIndex((x) => x.a === p.user_id || x.b === p.user_id); return i < 0 ? null : i + 1; });
  eq(heads(s), "Amit>Sam | Sam | Amit>Vikram | Vikram", "singles: his column sits beside each opponent");
  eq([...s.el.querySelectorAll("[data-match-col]")].map((c) => c.getAttribute("data-match-col")).join(""), "1122", "…and under the right match number");
  eq(vsHeads(s), "v Sam gets 5 | v Vikram gives 4", "singles: each match has its own strokes"); s.unmount();
  eq(opponentCards(game, amit, [amit, sam, vik]).map((c) => c.run[17]).join(), "5UP,4DN", "singles: a running score for each match");
}
{ // his own scorecard, in both layouts
  for (const [gt, extra] of [["trifecta", { foursomes: [{ id: "f", name: "F", a: ["u1"], b: ["u2", "u3"] }] }], ["match", { pairings: [{ a: "u1", b: "u2" }, { a: "u1", b: "u3" }] }]] as const) {
    const game = G({ game_type: gt, ...extra }), ps = [amit, sam, vik];
    const s = renderScreen(<ScoreEntryCard holes={holes.map((h, i) => ({ ...h, strokes: 5, putts: 2, fairway: "hit", penalties: 0, sand: false, recv: 0, sets: strokeSets(game, amit, h.si, ps), i })) as never} hasHandicap onSet={() => {}} opponents={opponentCards(game, amit, ps)} matchMode={gt === "match"} matchRun={all(0).map(() => "9UP")} opp={sam.scores as number[]} showPenalties />);
    const h1 = s.el.querySelector("#sehole-0 [data-two-opponents]") as HTMLElement;
    eq([...h1.children].map((c) => c.textContent).join(" | "), "v Sam●net 41UP | v Vikram○net 51DN".replace(/[●○]/g, "") , `${gt}: own card, hole 1 has both opponents`);
    ok(!s.text.includes("9UP") && !s.text.includes("opponent plays scratch"), `${gt}: the single-match column is gone from his card`);
    ok(s.text.includes("v Sam: you get 5") && s.text.includes("v Vikram: Vikram gets 4"), `${gt}: the strokes summary names both`);
    s.unmount();
  }
}
{ // everything else is as it was
  const four = { a: ["u1", "u4"], b: ["u2", "u3"] }, ps = [amit, probir, sam, vik];
  const t = card(G({ game_type: "trifecta", foursomes: [{ id: "f", name: "F", ...four }] }), ps); eq(heads(t), "Amit | Probir | Sam | Vikram", "a normal trifecta: one column each"); eq(t.el.querySelectorAll("[data-net-v]").length, 0, "…with no opponent boxes"); t.unmount();
  for (const gt of ["fourball", "stableford", "stroke", "colosseum"]) {
    const g = G({ game_type: gt, foursomes: gt === "fourball" ? [{ id: "f", name: "F", a: ["u1"], b: ["u2", "u3"] }] : [] });
    eq(opponentsOf(g as never, amit, [amit, sam, vik]).length, 0, `${gt}: no 1 v 1 opponents, so no second column`);
    eq(opponentCards(g, amit, [amit, sam, vik]).length, 0, `${gt}: own card unchanged`);
  }
  const m = G({ game_type: "match", pairings: [{ a: "u1", b: "u2" }] }); eq(opponentCards(m, amit, [amit, sam]).length, 0, "a normal singles match: own card unchanged");
}
report("two opponents");
