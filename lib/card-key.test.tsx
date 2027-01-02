/** 212.223 (owner, Jan 1). 1. The key above a card's scores. 2. "purple triangle top left, green square middle left and orange dot bottom left
 *  in ALL scorecards … if we only show a purple triangle and orange dot then the space where the green square would be is blank". 3. A team v
 *  team scramble gives the difference (USGA Appendix C); a leaderboard gives everyone his team's full handicap. The games are the four the owner opened. */
import { renderScreen, eq, ok, report } from "./screen-harness";
import * as React from "react";
import { readFileSync } from "fs";
import { join } from "path";
import { GroupScorecard } from "@/components/game/scorecard-views";
import { StrokesSummary } from "@/components/game/scoring-views";
import { ScrambleView } from "@/components/game/scramble-view";
import { HeadToHeadCard } from "@/components/game/head-to-head-card";
import { ScoreEntryCard, StrokeMarks } from "@/components/ui";
import { scrambleResults } from "./scramble-game";
import { scoreCompetitionGame } from "./competition";
import { dotStrokes, strokeSets, strokeKeyLabel } from "./game-shape";
import type { Game, Player } from "./game-types";

const par = [4, 3, 4, 4, 3, 4, 4, 4, 4, 4, 4, 4, 4, 3, 5, 4, 3, 5], si = [5, 11, 7, 13, 17, 1, 15, 9, 3, 10, 8, 2, 6, 18, 16, 4, 12, 14], holes = par.map((p, i) => ({ n: i + 1, par: p, si: si[i] }));
type Raw = { id: string; name: string; type: string; pct: number; x: object; foursomes: { id: string; a: string[]; b: string[] }[]; players: { id: string; name: string; idx: number; ch: number; team: string; group: number; scores: (number | null)[] }[]; sides: { a: number[]; b: number[] } | null };
const raw = JSON.parse(readFileSync(join(process.cwd(), "lib/test-fixtures/four-check-games.json"), "utf8")) as Raw[];
const make = (r: Raw, more: object = {}) => {
  const game = { id: r.id, name: r.name, game_type: r.type, status: "ended", teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], foursomes: r.foursomes, pairings: [], holes_meta: holes, course_par: 70, allowance_pct: r.pct, team_score_mode: "best_ball", ...r.x, ...more } as unknown as Game;
  const players = r.players.map((p) => ({ id: p.id, user_id: p.id, display_name: p.name, handicap_index: p.idx, rating: 72.9, slope: 137, course_handicap: p.ch, course_handicap_source: "derived", team: p.team, tee_group: p.group, scores: p.scores, putts: [], fairways: [], penalties: [], sand: [], tee_name: "Blue", no_show: false })) as unknown as Player[];
  const rows = r.sides ? (["a", "b"] as const).flatMap((s) => r.sides![s].map((v, h) => ({ game_id: r.id, foursome_id: "match-1", side: s, hole_index: h, strokes: v }))) : [];
  return { game, players, rows: rows as never[] };
};
const card = (m: ReturnType<typeof make>, ps = m.players) => renderScreen(<GroupScorecard {...({ game: m.game, players: ps, allPlayers: m.players, user: { id: "x" }, isMarker: false, markerName: null, altShotScores: m.rows, teeMode: true, groupLocked: true, groupLabel: "Group 1", onTakeOver() {}, onRelease() {}, onSetHole() {} } as any)} />);
const keyOf = (s: ReturnType<typeof renderScreen>) => s.el.querySelector("[data-card-key]")?.textContent ?? "(no key)";
const [four, scr, alt, low] = raw;

{ const s = card(make(four)); eq(keyOf(s), "Net scoreunder parparover parStrokes off the low handicap course handicap (90%)Boxpoints, off course handicap (90%)", "four-ball's key"); ok(!/● under|dots = /.test(s.text), "the three colour dots are gone"); s.unmount(); }
{ const s = card(make(alt)); eq(keyOf(s), "Net scoreunder parparover parStrokes vs opponent", "alternate shot's key"); s.unmount(); }
{ const m = make(low), s = card(m, m.players.filter((p) => p.tee_group === 1)); eq(keyOf(s), "Net scoreunder parparover parStrokes course handicap (90%)Boxnet score; light green = counted", "Lowdown's key"); s.unmount(); }
{ const s = card(make(scr)); eq(keyOf(s), "Net scoreunder parparover parStrokes vs opponent", "a scramble match's key");
  const w = [...s.el.querySelectorAll("[data-scramble-working]")].map((x) => x.textContent);
  eq(w[0], "Adam14.3 × 35% 5.0Ben23.8 × 15% 3.6Total8.6 → 9In the matchgets 1", "Red's working"); eq(w[1], "Carl10.3 × 35% 3.6Dan29.0 × 15% 4.3Total7.9 → 8In the matchplays off 0", "Blue's working");
  ok(/USGA allowance/.test(s.text) && /lower team plays off 0/.test(s.text), "the method is said"); ok(!/posted to each player/.test(s.text) && /A Scramble does not post/.test(s.text), "it doesn't claim the scores were posted"); s.unmount(); }
{ const r = make(scr, { scramble_mode: "field", teams: null, foursomes: [{ id: "match-1", name: "T1", a: scr.foursomes[0].a, b: [] }] }), s = card(r, r.players.filter((p) => p.team === "A")); ok(keyOf(s).includes("team strokes") && !/vs opponent/.test(s.text), "on a leaderboard there is no opponent"); ok(!/In the match/.test(s.text), "…and no match line"); s.unmount(); }

// strokes in a scramble match: the difference, on the hardest holes; a leaderboard: all of them
{ const m = make(scr), red = m.players.find((p) => p.team === "A")!, blue = m.players.find((p) => p.team === "B")!, at = (g: Game, p: Player) => holes.filter((h) => dotStrokes(g as never, p as never, h.si, m.players as never)).map((h) => h.n).join();
  eq(at(m.game, red), "6", "9 v 8: one stroke, on stroke index 1"); eq(at(m.game, blue), "", "the lower team gets none");
  eq(scrambleResults(m.game, m.players, m.rows).matches[0].line, "Red won 3&1", "the match"); const c = scoreCompetitionGame(m.game as never, m.players as never, m.rows, 1); eq(`${c.decidedA}-${c.decidedB} ${c.matches[0].result}`, "1-0 3 & 1", "the Ryder Cup agrees");
  eq(holes.filter((h) => dotStrokes({ ...m.game, scramble_mode: "field" } as never, red as never, h.si, m.players as never)).length, 9, "on a leaderboard all nine");
  const v = renderScreen(<ScrambleView game={m.game} players={m.players} altShotScores={m.rows} />); ok(/team hcp 9 · gets 1/.test(v.text) && /team hcp 8 · plays off 0/.test(v.text), "the results say who gets what"); v.unmount(); }

// the strokes panel with two named teams
for (const [r, want] of [[four, "Adam"], [alt, "receive 7 strokes"]] as const) { const m = make(r), s = renderScreen(<StrokesSummary game={m.game} players={m.players} />); ok(!/Set the matchups/.test(s.text) && s.text.includes(want), `${r.name}: the strokes panel shows the strokes (${s.text.slice(0, 120)})`); s.unmount(); }

// where the marks sit
const slots = (el: Element) => ["top", "middle", "bottom"].map((n) => [...el.querySelectorAll(`[data-slot=${n}] [data-mark]`)].map((x) => x.getAttribute("data-mark")).join("+") || "-").join("|");
const one = (k: string) => ({ key: k, strokes: 1, gives: 0 });
for (const [sets, want] of [[["opponent", "group_low", "course"], "opponent|group_low|course"], [["opponent", "course"], "opponent|-|course"], [["course"], "-|-|course"], [["group_low"], "-|group_low|-"], [["alt_side"], "alt_side|-|-"], [["team"], "team|-|-"], [["course", "opponent", "opponent2"], "opponent+opponent2|-|course"], [[], "-|-|-"]] as const) {
  const s = renderScreen(<StrokeMarks sets={sets.map(one)} />); eq(slots(s.el), want, `marks: ${sets.join(", ") || "none"}`); s.unmount(); }
// your own card, every format; then the head-to-head card
const P = (i: number, t: string, ch: number) => ({ id: `u${i}`, user_id: `u${i}`, display_name: `P${i}`, handicap_index: ch, course_handicap: ch, course_handicap_source: "manual", team: t, scores: holes.map((h) => h.par), no_show: false }) as unknown as Player;
const ps = [P(1, "A", 20), P(2, "B", 8), P(3, "A", 5), P(4, "B", 12)], fs = [{ id: "f", name: "F", a: ["u1", "u3"], b: ["u2", "u4"] }];
for (const [type, x, want] of [["match", { pairings: [{ a: "u1", b: "u2" }] }, /^opponent\|-\|course$/], ["trifecta", { foursomes: fs }, /^opponent\|group_low\|course$/], ["fourball", { foursomes: fs }, /^-\|group_low\|course$/], ["stableford", {}, /^-\|-\|course$/]] as const) for (const matchMode of [false, true]) {
  const game = { game_type: type, holes_meta: holes, course_par: 70, allowance_pct: 100, teams: [{ key: "A" }, { key: "B" }], foursomes: [], ...x } as never;
  const hs = holes.map((h) => { const sets = strokeSets(game, ps[0] as never, h.si, ps as never); return { ...h, strokes: h.par, putts: null, recv: sets[0].strokes, gives: sets[0].gives, sets }; });
  const s = renderScreen(<ScoreEntryCard {...({ holes: hs, hasHandicap: true, matchMode, onSet() {} } as any)} />), all = [...s.el.querySelectorAll("[data-stroke-marks]")].map(slots), hardest = all[5];
  eq(all.length, 18, `own card, ${type}${matchMode ? " (match card)" : ""}: marks on every hole`); ok(want.test(hardest), `…hole 6 has each mark in its place (${hardest})`); ok(all.every((m) => m.split("|")[1].replace("-", "") !== "course" && !m.split("|")[2].includes("opponent")), "…and none moves up when another is missing"); s.unmount(); }
{ const side = (n: string, k: number) => ({ name: n, gross: par, strokes: si.map((x) => (x <= k ? 1 : 0)) }); for (const basis of ["opponent", "course"] as const) { const s = renderScreen(<HeadToHeadCard holes={holes as never} a={side("Ann", 3) as never} b={side("Bob", 0) as never} basis={basis} />), got = new Set([...s.el.querySelectorAll("[data-stroke-marks]")].map(slots)); eq([...got].sort().join(" "), ["-|-|-", basis === "opponent" ? "opponent|-|-" : "-|-|course"].sort().join(" "), `head-to-head, ${basis}`); s.unmount(); } }
eq(["opponent", "alt_side"].map((k) => strokeKeyLabel(k, 90)).join(), "vs opponent,vs opponent", "one name for the triangle in a match"); eq(strokeKeyLabel("opponent", 100, "v Sam"), "vs opponent (Sam)", "…with his name on your own card"); eq(strokeKeyLabel("course", 100), "course handicap", "no percentage at 100");
// found by the review of 212.223
const sum = (g: unknown, p: Player, all: Player[], key: string) => holes.reduce((t, h) => t + (strokeSets(g as never, p as never, h.si, all as never).find((x) => x.key === key)?.strokes ?? 0), 0);
{ const g = { game_type: "skins", holes_meta: holes, course_par: 70, allowance_pct: 100, teams: [{ key: "A" }, { key: "B" }], foursomes: null, pairings: [{ a: "u1", b: "u2" }] };
  eq(`${sum(g, ps[0], ps, "opponent")}/${sum(g, ps[1], ps, "opponent")}/${sum(g, ps[0], ps, "course")}`, "12/0/20", "1 v 1 team skins, 20 v 8: 12 off the opponent, his own 20 beside them"); }
for (const [type, x] of [["scramble", { scramble_mode: "match", scramble_handicap: "usga" }], ["scramble", { scramble_mode: "field", scramble_handicap: "usga" }], ["alt_shot", {}], ["fourball", {}], ["trifecta", {}]] as const) {
  const g = { game_type: type, holes_meta: holes, course_par: 70, allowance_pct: 100, teams: [{ key: "A" }, { key: "B" }], foursomes: fs, pairings: [], ...x }, rider = { ...P(9, "", 18), plays_along: true } as Player, all = [...ps, rider];
  eq(`${strokeSets(g as never, rider as never, 1, all as never).map((q) => q.key).join()} ${sum(g, rider, all, "course")} ${holes.reduce((t, h) => t + dotStrokes(g as never, rider as never, h.si, all as never), 0)}`, "course 18 18", `playing along in ${type}: his own 18, marks and colours`); }
{ const cap = (i: number, t: string) => ({ ...P(i, t, 10), tee_group: 1 }) as Player, four4 = [cap(1, "A"), cap(2, "B"), cap(3, "A"), cap(4, "B")];   // two captains' matches in one tee group: 12 v 8 and 5 v 9
  const game = { ...make(scr).game, scramble_team_size: 1, scramble_handicap: "agreed", status: "active", foursomes: [{ id: "x", name: "Match 1", a: ["u1"], b: ["u2"], a_hcp: 12, b_hcp: 8 }, { id: "y", name: "Match 2", a: ["u3"], b: ["u4"], a_hcp: 5, b_hcp: 9 }] } as unknown as Game;
  const rows = [["x", "a", 4], ["x", "b", 5], ["y", "a", 4], ["y", "b", 4]].map(([f, side, v]) => ({ game_id: "g", foursome_id: f, side, hole_index: 1, strokes: v })) as never[];
  const s = card({ game, players: four4, rows }); ok(keyOf(s).includes("vs opponent"), "two matches on one card: still vs opponent"); eq([...s.el.querySelectorAll("[data-scramble-working]")].map((x) => (x.textContent || "").split("In the match")[1]).join(" | "), "gets 4 | plays off 0 | plays off 0 | gets 4", "…and who gets what, in each"); eq(s.el.querySelectorAll("[data-scramble-match-status]").length, 2, "…and both matches' scores"); s.unmount(); }
{ const quit = { ...P(4, "B", 2), no_show: true } as Player, all = [ps[0], ps[1], ps[2], quit]; const s = renderScreen(<StrokesSummary game={{ game_type: "fourball", holes_meta: holes, course_par: 70, allowance_pct: 100, teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], foursomes: fs, pairings: [] } as never} players={all} />); ok(/P4 \(out\)/.test(s.text) && !/2nd/.test(s.text) && /P3[^P]*scratch/.test(s.text), `the strokes panel: a no-show isn't the low player (${s.text.slice(0, 260)})`); s.unmount(); }
// 212.224 (owner, Jan 1): a scramble match opens to its holes, like every other match
{ const m = make(scr), act2 = (React as any).act as (f: () => void) => void, s = renderScreen(<ScrambleView game={m.game} players={m.players} altShotScores={m.rows} />), tap = () => act2(() => { (s.el.querySelector("[data-scramble-open]") as HTMLElement).click(); });
  ok(!s.el.querySelector("[data-h2h-card]") && /Red1–Blue0/.test(s.el.querySelector("[data-team-running-score]")!.textContent!.replace("SCRAMBLE · RUNNING SCORE", "")), "closed at first, under the team score"); tap();
  const rows = [...s.el.querySelectorAll("[data-h2h-row]")].map((x) => [...x.querySelectorAll("td")].map((c) => c.textContent).slice(1).join(" ")); eq(rows.length, 18, "all 18 holes"); eq(rows[5], "4 3 4 4 W AS", "hole 6, stroke index 1: Red's 4 is a net 3 and wins it"); eq(rows[16], rows[16].replace(/\S+$/, "3UP"), `over after 17: ${rows[16]}`); eq(rows[17].endsWith("·"), true, "the 18th changes nothing");
  ok(/Won 3 & 1/.test(s.el.querySelector("[data-h2h-state]")!.textContent!) && /Adam & Ben v Carl & Dan · Red gets 1/.test(s.text + s.el.textContent), "the same result, and who gets what"); tap(); ok(!s.el.querySelector("[data-h2h-card]"), "and closes"); s.unmount();
  const b = m.players.find((p) => p.team === "B")!, v = renderScreen(<ScrambleView game={m.game} players={m.players} altShotScores={m.rows} meKey={b.user_id} />); act2(() => { (v.el.querySelector("[data-scramble-open]") as HTMLElement).click(); }); ok(v.el.querySelector("[data-h2h-name=a]")!.textContent === "Blue" && /Lost 3 & 1/.test(v.el.querySelector("[data-h2h-state]")!.textContent!), "his own team first"); v.unmount(); }
report("card key and stroke marks");
