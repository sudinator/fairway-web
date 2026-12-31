/** 212.213: nine-hole handicaps as the USGA / GHIN work them out, the estimate where a tee has no nine-hole ratings, the explanation, an
 *  18-hole round stopped after nine, and the tee editor's boxes. The TABLE is also in ci/assert-nine-hole-handicaps.sql: keep them the same. */
import "./screen-harness";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import React from "react";
import { halfIndex, handicapView, nineHandicapExact, partialHandicapInfo, roundDifferential, computeSkins, estimatedNineRating, ptsOf, roundCourseHandicap, withHistoricalRatingSlopeCorrection, type Round } from "./golf";
import { prepareRound } from "./round-prep";
import { chBasis, courseHandicapOf } from "./game-shape";
import { explainNine, isEstimatedNine, nineFor, nineRating, ninesProblem, providerNines, whichNine } from "./nine-holes";
import { normalizeCourse } from "./course-normalize";
import { courseChangeLines } from "./course-diff";
import { mergeSelected } from "./course-merge";
import { TeeEditor, TeeList } from "@/components/manage/tee-editor";
import { NineHandicapHelp } from "@/components/nine-handicap";
import type { Course } from "./courses";

let pass = 0, fail = 0;
const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log(`FAIL ${n}\n  expected ${JSON.stringify(b)}\n  got      ${JSON.stringify(a)}`); } };

// index, slope, rating, par, [the nine's rating, slope, par] or null, handicap
export const TABLE: [number, number, number, number, [number, number, number] | null, number][] = [
  [8.7, 121, 70.6, 72, [35.3, 121, 36], 4],        // the USGA's own example: 4.4 x 121 / 113 - 0.7 = 4.011
  [15, 128, 69.4, 72, [35.1, 132, 36], 8], [15, 128, 69.4, 72, [34.3, 123, 36], 6], [15, 128, 69.4, 72, null, 7],
  [14.7, 133, 72.3, 70, [36.3, 135, 35], 10], [20, 132, 70.7, 70, null, 12], [10.4, 133, 72.3, 70, null, 7], [-4.5, 133, 72.3, 70, null, -1],
  [0, 113, 72, 72, null, 0], [36, 113, 72, 72, null, 18], [15, 120, 35.2, 36, null, 7],   // the last: a nine-hole course's own rating is used whole
  [13, 113, 72, 72, null, 7], [-3, 113, 72, 72, null, -1],                                 // exactly a half goes up
];
for (const [i, s, r, p, n, want] of TABLE) { const nine = n ? { rating: n[0], slope: n[1], par: n[2] } : null;
  eq(`handicap ${i} ${s} ${r} ${p} ${n}`, courseHandicapOf({ handicap_index: i, slope: s, rating: r, course_handicap: 99, nine }, p, 9) || 0, want);
  eq(`the explanation says the same ${i} ${n}`, explainNine({ handicap_index: i, slope: s, rating: r, nine }, p, Array.from({ length: 9 }, (_, k) => ({ n: k + 1 })))?.result, String(want)); }
eq("half an index: .05 goes up, a plus one too", [8.7, 14.7, -4.5, 0.1].map(halfIndex), [4.4, 7.4, -2.2, 0.1]);
eq("18 holes ignore the nine", chBasis({ handicap_index: 15, slope: 128, rating: 69.4, course_handicap: null, nine: { rating: 35.1, slope: 132, par: 36 } }, 72, 18), chBasis({ handicap_index: 15, slope: 128, rating: 69.4, course_handicap: null }, 72, 18));
eq("a typed handicap is used as typed", chBasis({ handicap_index: 15, slope: 128, rating: 69.4, course_handicap: 9, course_handicap_source: "manual", nine: { rating: 35.1, slope: 132, par: 36 } }, 72, 9), 9);
eq("no index: half the stored figure", chBasis({ course_handicap: 15 }, 72, 9), 7.5);

const front = Array.from({ length: 9 }, (_, i) => ({ n: i + 1, par: i === 8 ? 5 : 4 })), back = front.map((h) => ({ ...h, n: h.n + 9 }));
const NINES = { front: { rating: 35.1, slope: 132 }, back: { rating: 34.3, slope: 123 } };
eq("which nine", [whichNine(front.map((h) => h.n)), whichNine(back.map((h) => h.n)), whichNine([1, 2, 3, 4, 5, 6, 7, 8, 10]), whichNine([1, 2, 3])], ["front", "back", null, null]);
eq("the nine of a game", [nineFor({ nines: NINES }, back), nineFor({ nines: { front: NINES.front } }, back), nineFor({}, front), nineFor({ nines: NINES }, [...front, ...back])], [{ rating: 34.3, slope: 123, par: 37 }, null, null, null]);
eq("only what could be a nine's", [nineRating("36.1", "130"), nineRating(72.1, 130), nineRating(36, 40), nineRating("", "")], [{ rating: 36.1, slope: 130 }, null, null, null]);
eq("estimated or not", [isEstimatedNine({ handicap_index: 9, slope: 120, rating: 71 }, 9), isEstimatedNine({ handicap_index: 9, slope: 120, rating: 71, nine: {} }, 9), isEstimatedNine({ handicap_index: 9, slope: 120, rating: 71 }, 18), isEstimatedNine({ handicap_index: 9, slope: 120, rating: 35 }, 9)], [true, false, false, false]);

// ---- typos (the same cases as the SQL) ----
const N = (fr: number | null, fs: number | null, br: number | null, bs: number | null) => ({ ...(fr ? { front: { rating: fr, slope: fs! } } : {}), ...(br ? { back: { rating: br, slope: bs! } } : {}) });
eq("figures that fit", [ninesProblem(N(36, 131, 36.3, 135), 72.3, 133), ninesProblem(N(38.1, 144, 38.7, 148), 76.8, 146), ninesProblem(N(35.1, 132, 34.3, 123), 69.4, 128), ninesProblem(N(32.8, 121, 35.5, 131), 68.3, 126), ninesProblem(N(36, 131, null, null), 72.3, 133), ninesProblem(null, 72.3, 133)], [null, null, null, null, null, null]);
eq("swapped digits in a rating", ninesProblem(N(36, 131, 33.6, 135), 72.3, 133), "The two ratings add up to 69.6, but the 18-hole rating is 72.3.");
eq("swapped digits in a slope", [ninesProblem(N(36, 131, 36.3, 153), 72.3, 133), ninesProblem(N(36, 131, 36.3, 139), 72.3, 133)], ["The two slopes average 142, but the 18-hole slope is 133.", "The two slopes average 135, but the 18-hole slope is 133."]);
eq("one nine alone, wrong", [ninesProblem(N(26, 131, null, null), 72.3, 133), ninesProblem(N(36, 101, null, null), 72.3, 133)], ["A front nine rating of 26.0 is too far from half of the 18-hole rating (36.2).", "A front nine slope of 101 is too far from the 18-hole slope (133)."]);
eq("and wrong ones are never used", nineFor({ rating: 72.3, slope: 133, nines: N(36, 131, 33.6, 135) }, front), null);

// ---- the provider (its own answer for Francis Byrne, Dec 30) ----
const api = normalizeCourse({ id: "5wng1nrq", club_name: "Francis Byrne", course_name: "Francis Byrne", tees: { female: [{ tee_name: "White", course_rating: 76.8, slope_rating: 146, front_course_rating: 38.1, front_slope_rating: 144, front_bogey_rating: 55.1, back_course_rating: 38.7, back_slope_rating: 148, par_total: 70, holes: [] }], male: [{ tee_name: "White", course_rating: 70.7, slope_rating: 132, par_total: 70, holes: [] }] } }) as unknown as Course;
eq("the provider's nines are read", api.tees.map((t) => [t.name, t.nines ?? null]), [["White", null], ["White (W)", { front: { rating: 38.1, slope: 144 }, back: { rating: 38.7, slope: 148 } }]]);
eq("half an answer is no answer", providerNines({ front_course_rating: 36 }), undefined);
const stored = { name: "C", tees: [{ name: "Blue", rating: 72, slope: 130, par: 72, nines: NINES }], holes: [] } as unknown as Course, rerated = { name: "C", tees: [{ name: "Blue", rating: 73, slope: 131, par: 72, nines: { front: { rating: 36.5, slope: 130 } } }], holes: [] } as unknown as Course;
eq("a new 18-hole rating brings its nines", mergeSelected(stored, rerated, ["rating:blue", "slope:blue"]).tees[0].nines, { front: { rating: 36.5, slope: 130 } });
eq("taken by half, it keeps neither", mergeSelected(stored, rerated, ["rating:blue"]).tees[0].nines, null);
eq("an edit of a nine is shown to whoever approves it", courseChangeLines(stored, { ...stored, tees: [{ ...stored.tees[0], nines: { ...NINES, front: { rating: 35.4, slope: 132 } } }] }).some((l) => /Blue front nine rating \/ slope/.test(l)), true);

// ---- an 18-hole round stopped after nine ----
const holes = (from: number, n: number, s: number) => Array.from({ length: n }, (_, i) => ({ hole_number: from + i, par: 4, stroke_index: from + i, strokes: s, putts: null, fairway: null, penalties: 0, recv: 1 }));
const R = (o: Partial<Round>) => ({ id: "r", course: "Banks", tee_name: "Blue", rating: 70.2, slope: 134, course_par: 71, handicap_index: 7, course_handicap: 8, played_at: "2026-06-12", status: "final", holes: holes(1, 9, 5), ...o }) as unknown as Round;
const d = (r: Round) => { const x = roundDifferential(r); return x == null ? null : Math.round(x * 10) / 10; };
eq("read on half the rating, the nine's par and handicap", (({ rating, slope, course_par, course_handicap }) => [rating, slope, course_par, course_handicap])(handicapView(R({}))), [35.6, 134, 36, 4]);
eq("its differential is a sensible one (it was about -16)", d(R({})), Math.round(((113 / 134) * (45 - 35.6) + 5) * 10) / 10);
eq("the same as the round saved on nine-hole numbers", d(R({})), d(R({ rating: 35.6, course_par: 36, course_handicap: 4 })));
eq("with the back nine's own rating", d(R({ holes: holes(10, 9, 5), nines: NINES })), Math.round(((113 / 123) * (45 - 34.3) + 5) * 10) / 10);
eq("nine holes that aren't a nine don't count", d(R({ holes: holes(5, 9, 5) })), null);
eq("still being played: no differential yet", d(R({ status: "in_progress" })), null);
eq("a typed 18-hole handicap is halved", handicapView(R({ course_handicap: 9, course_handicap_source: "manual" })).course_handicap, 5);
eq("nothing is filled in for a nine", partialHandicapInfo(R({})), null);
for (const n of [8, 10, 15, 18]) eq(`${n} holes are left alone`, handicapView(R({ holes: holes(1, n, 5) })).rating, 70.2);
{ const nine = R({}); eq("read twice is read once", handicapView(handicapView(nine)), handicapView(nine)); }

eq("the estimate, against published nines (32.8 and 35.5)", [estimatedNineRating(68.3, 69, 33), estimatedNineRating(68.3, 69, 36), estimatedNineRating(35.2, 36, 36)], [32.65, 35.65, 35.2]);
{ const card = [5, 9, 4, 8, 5, 8, 4, 5, 6].map((s, i) => ({ ...holes(1, 9, 5)[i], strokes: s, stroke_index: 2 * i + 1 })), of18 = prepareRound(R({ rating: 72, slope: 130, course_par: 72, handicap_index: 15.6, course_handicap: 18, holes: card as never })), posted = prepareRound(R({ rating: 36, slope: 130, course_par: 36, handicap_index: 15.6, course_handicap: 9, holes: card as never }));
  eq("strokes, points and differential as for a nine-hole game", [of18.holes.map((h) => h.recv), ptsOf(of18), d(of18)], [posted.holes.map((h) => h.recv), ptsOf(posted), d(posted)]); }
eq("a round of one's own on a nine-hole course", [roundCourseHandicap(15.6, 130, 35.2, 36), roundCourseHandicap(15.6, 130, 72, 72)], [8, 18]);
eq("correcting its rating doesn't double it", withHistoricalRatingSlopeCorrection(R({ rating: 36.1, slope: 130, course_par: 36, handicap_index: 15.6, course_handicap: 9 }), 36, 130).course_handicap, 9);

// ---- individual skins: nobody waits for a no-show ----
{ const hs = [1, 2, 3].map((n) => ({ n, par: 4, si: n })), p = (id: string, gross: (number | null)[], noShow = false) => ({ id, name: id, gross, ch: 0, noShow }), won = (ps: ReturnType<typeof p>[]) => { const r = computeSkins(hs as never, ps); return [r.holes.filter((h) => h.decided).length, ...ps.map((x) => r.skinsByPlayer[x.id])]; };
  eq("a no-show who never played: the others' skins count at once", won([p("a", [4, 4, null]), p("b", [5, 4, null]), p("c", [null, null, null], true)]), [2, 1, 0, 0]);
  eq("someone who is only behind is still waited for", won([p("a", [4, 4, null]), p("b", [5, 4, null]), p("c", [null, null, null])]), [0, 0, 0, 0]);
  eq("one who left after a hole keeps what he won", won([p("a", [5, 4, 4]), p("b", [5, 5, 5]), p("c", [4, null, null], true)]), [3, 2, 0, 1]);
  eq("one player left against a no-show wins nothing", won([p("a", [4, 4, 4]), p("b", [null, null, null], true)]), [0, 0, 0]); }

// ---- the explanation ----
const PL = [{ id: "a", display_name: "Player A", handicap_index: 14.7, slope: 133, rating: 72.3, course_handicap: 20, tee_name: "Blue", nine: { rating: 36.3, slope: 135, par: 35 } }, { id: "b", display_name: "Player B", handicap_index: 20, slope: 132, rating: 70.7, course_handicap: 24, tee_name: "White" }, { id: "c", display_name: "Player C", handicap_index: 9, slope: 132, rating: 70.7, course_handicap: 6, course_handicap_source: "manual" }];
eq("official, step by step", explainNine(PL[0], 70, back), { method: "official", label: "Official method", steps: [{ what: "Half the index (14.7)", value: "7.4" }, { what: "\u00d7 back nine slope 135 \u00f7 113", value: "8.84" }, { what: "+ rating 36.3 \u2212 par 35", value: "+1.30" }], result: "10", total: "10.14, rounded once", why: "The USGA rule that GHIN uses. The Blue tees have their own rating and slope for the back nine." });
eq("estimated, step by step", explainNine(PL[1], 70, back)?.steps, [{ what: "Half the index (20.0)", value: "10.0" }, { what: "\u00d7 18-hole slope 132 \u00f7 113", value: "11.68" }, { what: "+ half of (70.7 \u2212 70)", value: "+0.35" }]);
eq("nothing to explain over 18", explainNine(PL[0], 70, [...front, ...back]), null);
const txt = () => document.body.textContent || "", tap = (el: Element | null) => act(() => { fireEvent.click(el!); });
render(<NineHandicapHelp players={PL as never} coursePar={70} holes={back} allowance={85} />); eq("the line in the game", /Nine-hole handicaps: how each was worked out · How\?/.test(txt()), true);
tap(document.querySelector("[data-nine-help]")); eq("every player, each with his method", Array.from(document.querySelectorAll("[data-nine-explained]")).map((x) => x.getAttribute("data-nine-explained")), ["official", "estimated", "typed"]);
eq("the allowance is mentioned", /85% allowance/.test(txt()), true); cleanup();
render(<NineHandicapHelp players={PL as never} coursePar={70} holes={[...front, ...back]} />); eq("not there over 18 holes", document.querySelector("[data-nine-help]"), null); cleanup();

// ---- the tee editor ----
const course = { name: "C", tees: [{ name: "Blue", rating: 72.3, slope: 133, par: 72 }, { name: "White", rating: 70, slope: 130, par: 72, nines: { front: NINES.front } }], holes: [...front, ...back].map((h) => ({ ...h, si: h.n })) } as unknown as Course;
render(<TeeList course={course} onAdd={() => {}} onEdit={() => {}} onDelete={() => {}} />);
eq("the list says which", [0, 1].map((i) => document.querySelector(`[data-tee-nines="${i}"]`)?.textContent), ["Nine-hole handicaps are estimated", "Front 35.1 / 132 · Back estimated"]); cleanup();
let tee = course.tees[0]; const Ed = () => { const [c, setC] = React.useState(course); tee = c.tees[0]; return <TeeEditor course={c} i={0} ratingText="72.3" onPatch={(p) => setC({ ...c, tees: [{ ...c.tees[0], ...p }, c.tees[1]] })} onRating={() => {}} onYard={() => {}} onDone={() => {}} onDelete={() => {}} />; };
render(<Ed />); eq("empty boxes are folded away", [document.querySelector("[data-nine-fields]"), /Nine-hole handicaps are estimated/.test(txt())], [null, true]);
tap(document.querySelector("[data-nines-add]")); const type = (k: string, v: string) => act(() => { fireEvent.change(document.querySelector(`[data-nine="${k}"]`)!, { target: { value: v } }); });
const bad = () => document.querySelector("[data-nine-bad]")?.textContent ?? null;
type("fr", "36."); eq("half typed: said so, and not used", [/needs both numbers/.test(bad() || ""), tee.nines ?? null], [true, null]);
type("fr", "36.0"); type("fs", "131"); eq("a full pair counts", [bad(), tee.nines], [null, { front: { rating: 36, slope: 131 } }]);
type("br", "33.6"); type("bs", "135"); eq("a typo: said in words, and neither is used", [/add up to 69\.6, but the 18-hole rating is 72\.3\. Check for a typo/.test(bad() || ""), tee.nines], [true, null]);
type("br", "36.3"); eq("put right", [bad(), !!document.querySelector("[data-nine-ok]"), tee.nines], [null, true, { front: { rating: 36, slope: 131 }, back: { rating: 36.3, slope: 135 } }]);
type("fr", ""); type("fs", ""); type("br", ""); type("bs", ""); eq("emptied: estimated again", tee.nines, null); cleanup();

console.log(`nine holes: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
