/**
 * 212.149 (owner, Dec 12): PLAY ORDER. Production game 795575 (a Colosseum, 4 players, one group) teed off on hole 10 and
 * played 10 → 18, 1 → 9. Every match was run and closed out in hole-number order, and the round clock stopped at the turn.
 * This is that game's real card (names anonymised) — the wrong answers it gave are pinned below next to the right ones.
 * The start hole comes from the server (lib/start-hole.ts, the same rule as migration 0247's compute_start_hole).
 */
import { matchProgress, matchCloseoutStatus, computeHeadToHeadSkins, computeSkins, resultHoles, withPlayStart, playOrder, sharedStartHole, playedThrough, cardComplete, roundFinished, fourballProgress } from "./golf";
import { colosseumMatches } from "./colosseum";
import { headToHead } from "./head-to-head";

let pass = 0, fail = 0; const fails: string[] = [];
const eq = (name: string, got: unknown, want: unknown) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else { fail++; fails.push(`FAIL ${name}\n   got  ${g}\n   want ${w}`); } };

// ---- the real game ----
const FX = {"game": {"game_type": "colosseum", "status": "ended", "allowance_pct": 80, "holes_meta": [{"n": 1, "si": 13, "par": 5, "yards": 519}, {"n": 2, "si": 9, "par": 4, "yards": 342}, {"n": 3, "si": 17, "par": 3, "yards": 181}, {"n": 4, "si": 5, "par": 4, "yards": 385}, {"n": 5, "si": 3, "par": 4, "yards": 400}, {"n": 6, "si": 15, "par": 3, "yards": 193}, {"n": 7, "si": 11, "par": 4, "yards": 377}, {"n": 8, "si": 1, "par": 4, "yards": 458}, {"n": 9, "si": 7, "par": 4, "yards": 347}, {"n": 10, "si": 12, "par": 3, "yards": 222}, {"n": 11, "si": 18, "par": 5, "yards": 508}, {"n": 12, "si": 16, "par": 3, "yards": 179}, {"n": 13, "si": 8, "par": 4, "yards": 378}, {"n": 14, "si": 6, "par": 4, "yards": 422}, {"n": 15, "si": 4, "par": 4, "yards": 453}, {"n": 16, "si": 2, "par": 4, "yards": 448}, {"n": 17, "si": 10, "par": 4, "yards": 363}, {"n": 18, "si": 14, "par": 4, "yards": 356}], "pairings": [], "teams": null, "foursomes": null, "course_par": 70, "leg_config": {"metric": "net", "points": {}, "scheme": "none"}, "skins_mode": null, "team_score_mode": "best_ball"}, "players": [{"id": "p1", "display_name": "A", "team": null, "tee_group": 1, "scores": [7, 4, 3, 4, 4, 3, 5, 6, 5, 4, 6, 3, 4, 6, 7, 6, 4, 4], "no_show": false, "handicap_index": 14.6, "course_handicap": 18, "course_handicap_source": "derived", "rating": 70.7, "slope": 133, "tee_name": "White", "clock_start": "2026-12-12T17:14:19.631+00:00", "clock_end": "2026-12-12T19:14:31.739+00:00", "user_id": "u1"}, {"id": "p2", "display_name": "B", "team": null, "tee_group": 1, "scores": [7, 6, 4, 4, 6, 4, 5, 5, 4, 4, 6, 4, 5, 6, 5, 6, 4, 4], "no_show": false, "handicap_index": 8.6, "course_handicap": 11, "course_handicap_source": "derived", "rating": 70.7, "slope": 133, "tee_name": "White", "clock_start": "2026-12-12T17:14:15.701+00:00", "clock_end": "2026-12-12T19:14:37.979+00:00", "user_id": "u2"}, {"id": "p3", "display_name": "C", "team": null, "tee_group": 1, "scores": [6, 6, 4, 6, 5, 3, 6, 7, 6, 5, 8, 5, 6, 6, 5, 6, 5, 7], "no_show": false, "handicap_index": 22.8, "course_handicap": 28, "course_handicap_source": "derived", "rating": 70.7, "slope": 133, "tee_name": "White", "clock_start": "2026-12-12T17:13:58.417+00:00", "clock_end": "2026-12-12T19:14:41.68+00:00", "user_id": "u3"}, {"id": "p4", "display_name": "D", "team": null, "tee_group": 1, "scores": [6, 5, 3, 4, 5, 4, 4, 5, 5, 5, 5, 4, 4, 5, 5, 5, 5, 3], "no_show": false, "handicap_index": 4.2, "course_handicap": 6, "course_handicap_source": "derived", "rating": 70.7, "slope": 133, "tee_name": "White", "clock_start": "2026-12-12T17:14:09.752+00:00", "clock_end": "2026-12-12T19:14:48.266+00:00", "user_id": "u4"}]} as any;
const game = FX.game, card = FX.players as any[];
const at10 = card.map((p) => ({ ...p, start_hole: 10 }));
const res = (ps: any[]) => colosseumMatches(game, ps).map((m) => `${ps.find((p) => p.user_id === m.a || p.id === m.a)!.display_name}-${ps.find((p) => p.user_id === m.b || p.id === m.b)!.display_name} ${m.status.result} thru ${m.status.thru}`);
// what production showed (hole order) — kept so a regression to it is obvious
eq("795575 in hole order (the old, wrong reading)", res(card).slice(0, 3), ["A-B 7 & 5 thru 13", "A-C 6 & 5 thru 13", "A-D 5 & 4 thru 14"]);
// what was played (start on 10)
eq("795575 in play order", res(at10), ["A-B 7 & 6 thru 12", "A-C 5 & 4 thru 14", "A-D 4 & 3 thru 15", "B-C Halved thru 18", "B-D 4 & 3 thru 15", "C-D Halved thru 18"]);
eq("795575: winners unchanged by the order", colosseumMatches(game, at10).map((m) => Math.sign(m.status.lead)), colosseumMatches(game, card).map((m) => Math.sign(m.status.lead)));

// ---- the mechanics ----
const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
eq("withPlayStart 10: pos", withPlayStart(holes, 10).map((h) => h.pos).slice(8, 11), [17, 0, 1]);
eq("withPlayStart unknown: unchanged", [withPlayStart(holes, null) === holes, withPlayStart(holes, 99) === holes], [true, true]);
eq("withPlayStart 1: a known start, same order (212.212)", [withPlayStart(holes, 1).map((h) => h.pos), playOrder(withPlayStart(holes, 1))], [holes.map((_, i) => i), holes.map((_, i) => i)]);
eq("playOrder", playOrder(withPlayStart(holes, 10)).map((i) => i + 1).join(","), "10,11,12,13,14,15,16,17,18,1,2,3,4,5,6,7,8,9");
eq("sharedStartHole: same / mixed / unknown", [sharedStartHole([{ start_hole: 10 }, { start_hole: 10 }]), sharedStartHole([{ start_hole: 10 }, { start_hole: 1 }]), sharedStartHole([{ start_hole: null }, { start_hole: 10 }])], [10, null, null]);
eq("resultHoles: mixed starts keep hole order", resultHoles({ holes_meta: holes }, [{ start_hole: 10 }, { start_hole: 1 }]).some((h) => h.pos != null), false);
// A wins holes 10–18 and 1, B wins 2–9. In play order (start 10) A is 10 up after 10 played: "10 & 8". In hole order
// the same card reads A 2 UP after 18 — the difference the owner saw.
const a = holes.map((h) => (h.n >= 10 || h.n === 1 ? 3 : 5)), b = holes.map(() => 4);
const hpo = withPlayStart(holes, 10);
eq("singles in play order: 10 & 8 after 10 played", (() => { const c = matchCloseoutStatus(matchProgress(hpo, a, b, 0, 0), 18, playOrder(hpo)); return [c.result, c.thru]; })(), ["10 & 8", 10]);
eq("singles in hole order: 2 UP after 18", (() => { const c = matchCloseoutStatus(matchProgress(holes, a, b, 0, 0), 18); return [c.result, c.thru]; })(), ["2 UP", 18]);
eq("progress stays aligned to holes (hole 10 is the first result, hole 1 the tenth)", [matchProgress(hpo, a, b, 0, 0)[9], matchProgress(hpo, a, b, 0, 0)[0]], [1, 10]);
eq("head-to-head card: decided on hole 1, holes 2–9 blank", (() => { const h = headToHead(hpo as never, { gross: a, strokes: [] } as never, { gross: b, strokes: [] } as never); return [h.status.result, h.rows[0].lead, h.rows[1].lead, h.rows[17].lead]; })(), ["10 & 8", 10, null, 9]);
// skins: a tie on 18 carries to hole 1 (the next hole PLAYED) when the group started on 10
const s1 = holes.map((h) => (h.n === 1 ? 3 : 4)), s2 = holes.map(() => 4);
const sk = computeHeadToHeadSkins(hpo, { id: "x", name: "x", gross: s1, ch: 0 }, { id: "y", name: "y", gross: s2, ch: 0 }, 100, "carryover");
eq("skins carry 10 → 18 → 1 in play order", [sk.holes[0].value, sk.holes[0].hole, sk.carryAtEnd], [10, 1, 8]);
const fieldSk = computeSkins(hpo, [{ id: "x", name: "x", gross: s1, ch: 0 }, { id: "y", name: "y", gross: s2, ch: 0 }], 100, "carryover");
eq("individual skins in play order", [fieldSk.holes[0].value, fieldSk.skinsByPlayer.x], [10, 10]);
// four-ball uses the same order
const fb = fourballProgress(hpo, [{ id: "a", gross: a, ch: 0 }, { id: "b", gross: b, ch: 0 }] as never, ["a"], ["b"]);
eq("four-ball in play order", matchCloseoutStatus(fb, 18, playOrder(hpo)).result, "10 & 8");
// played-through: the known start wins over the guess
const partial = holes.map((h) => (h.n >= 10 && h.n <= 12 ? 4 : null));
eq("playedThrough with a known start", playedThrough([partial], 18, true, 9).through.filter(Boolean).length, 3);
// the clock: complete card, not hole 18
eq("cardComplete", [cardComplete(a, 18), cardComplete(partial as never, 18), cardComplete([...a.slice(0, 17), null] as never, 18), cardComplete([4], 0)], [true, false, false, false]);

eq("roundFinished: start 10 stops on hole 9 even with a blank; start 1 on 18; unknown start needs a full card",
  [roundFinished(holes.map((h) => (h.n === 5 ? null : 4)) as never, holes, 10), roundFinished(holes.map((h) => (h.n <= 9 && h.n !== 9 ? 4 : h.n >= 10 ? 4 : null)) as never, holes, 10),
   roundFinished(holes.map((h) => (h.n === 18 ? 4 : null)) as never, holes, 1), roundFinished(holes.map((h) => (h.n === 18 ? 4 : null)) as never, holes, null), roundFinished(a, holes, null)],
  [true, false, true, false, true]);
console.log(`play order: PASS ${pass}  FAIL ${fail}`);
if (fail) { console.log(fails.join("\n")); process.exit(1); }
