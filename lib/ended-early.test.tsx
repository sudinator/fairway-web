/** 212.214: rounds of 9 to 17 holes, on every screen that explains them. The owner's own round (Francis Byrne, Jul 10 2026): 75 after 15, handicap 19. */
import "./screen-harness";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import React from "react";
import { differentialParts, overPar, roundDifferential, signed, typicalFinish, type Round } from "./golf";
import { indexEffect, type FinishGap } from "./finish-gaps";
import { EndedEarlyCard, FinishEarlyBody } from "@/components/ended-early";
import { DifferentialSheet } from "@/components/ui";

let pass = 0, fail = 0;
const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log(`FAIL ${n}\n  expected ${JSON.stringify(b)}\n  got      ${JSON.stringify(a)}`); } };
const ok = (n: string, c: boolean, got = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${n} ${got}`); } };
const see = (el: React.ReactElement) => { cleanup(); const t = render(el); return (t.baseElement.textContent || "").replace(/\s+/g, " "); };

// par 58 for the first 15 (two par 3s), 70 for the course
const PAR = [4, 3, 4, 4, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const card = (n: number, total: number, from = 0) => { const pars = PAR.slice(from, from + n), over = total - pars.reduce((a, b) => a + b, 0);
  return pars.map((par, i) => ({ hole_number: from + i + 1, par, stroke_index: from + i + 1, strokes: par + Math.floor(over / n) + (i < ((over % n) + n) % n ? 1 : 0), putts: null, fairway: null, penalties: null, recv: 1 })); };
const R = (o: Partial<Round> = {}) => ({ id: "fb", course: "Francis Byrne", tee_name: "Blue", rating: 72.9, slope: 137, course_par: 70, handicap_index: 13.6, course_handicap: 19, played_at: "2026-07-10", status: "final", holes: card(15, 75), ...o }) as unknown as Round;
const d = (r: Round) => { const x = roundDifferential(r); return x == null ? null : Math.round(x * 10) / 10; };

eq("the worked example the owner approved", [d(R()), Math.round(typicalFinish(R())!.over * 10) / 10, Math.round(differentialParts(R())!.score * 10) / 10, typicalFinish(R())!.par], [14.7, 3.7, 90.7, 12]);
eq("a great day still counts in full", d(R({ holes: card(15, 65) as never })), 6.4);
eq("how strokes are written", [signed(3.6667), signed(-0.1667), signed(0.01), overPar(3.6667), overPar(-0.1667), overPar(0), overPar(22)], ["+3.7", "−0.2", "0", "3.7 over par", "0.2 under par", "level par", "22 over par"]);
eq("18 holes: no typical finish", [typicalFinish(R({ holes: card(18, 90) as never })), d(R({ holes: card(18, 90) as never }))], [null, 14.1]);
eq("8 holes don't count", d(R({ holes: card(8, 40) as never })), null);

{ const t = see(<FinishEarlyBody round={R({ status: "in_progress" } as never)} />);
  ok("finishing early: what it means, in strokes over par", /still counts toward your BNN index/.test(t) && /Your 15 holes75/.test(t) && /Holes 16–18, a typical finish3\.7 over par/.test(t), t); }
ok("one hole short", /Hole 18, a typical finish1\.2 over par/.test(see(<FinishEarlyBody round={R({ holes: card(17, 85) as never })} />)));
ok("nine, on a card already backed up (in progress)", /counts as a nine-hole round/.test(see(<FinishEarlyBody round={R({ status: "in_progress", holes: card(9, 45) as never } as never)} />)));
{ const t = see(<FinishEarlyBody round={R({ holes: card(18, 90).filter((h) => h.hole_number >= 14 || h.hole_number <= 4) as never })} />); ok("nine holes across both nines: the real reason", /won’t count/.test(t) && /front nine or the back nine\. Your scores are still saved/.test(t), t); }
ok("fewer than nine", /won’t count.*at least 9 holes/.test(see(<FinishEarlyBody round={R({ holes: card(8, 40) as never })} />)));
ok("no rating", /won’t count.*rating, slope, par or your handicap is missing/.test(see(<FinishEarlyBody round={R({ rating: null } as never)} />)));

{ let opened = 0; const t = see(<EndedEarlyCard round={R()} onHow={() => { opened++; }} />);
  ok("the round summary", /Ended early: 15 of 18 holes/.test(t) && /Your 15 holes75 · \+17/.test(t) && /Holes 16–18, a typical finish\+3\.7/.test(t) && /For your index, 18 holes\+20\.7/.test(t) && /Your card stays 75\. Games never use this/.test(t), t);
  act(() => { fireEvent.click(document.querySelector("[data-ended-how]")!); }); eq("opens the explanation", opened, 1); }
{ const holes = card(15, 75); holes[0].strokes += 4;   // a 9 on a par 4 with one stroke counts as 7
  const cap = holes[0].strokes - 7, gross = holes.reduce((s, h) => s + h.strokes, 0), t = see(<EndedEarlyCard round={R({ holes: holes as never })} onHow={() => {}} />);
  ok("a capped hole has its own line, so the sum adds up", t.includes(`the most a hole counts−${cap}`) && t.includes(`18 holes+${(gross - 58 - cap + 3.7).toFixed(1)}`), t); }
ok("a hole missed in the middle isn't called an early end", /17 of 18 holes have a score/.test(see(<EndedEarlyCard round={R({ holes: card(18, 90).filter((h) => h.hole_number !== 7) as never })} onHow={() => {}} />)));
eq("nothing on a full round", see(<EndedEarlyCard round={R({ holes: card(18, 90) as never })} onHow={() => {}} />), "");
{ const t = see(<DifferentialSheet round={R()} onClose={() => {}} />);
  ok("how it's calculated", /Your handicap here19/.test(t) && /worse by\+ 3/.test(t) && /over 18 holes22 over par/.test(t) && /\(22 ÷ 18 × 3\)3\.7 over par/.test(t) && /par 12, plus 3\.715\.7/.test(t) && /18-hole score90\.7/.test(t) && /differential of 14\.7/.test(t) && /BNN’s estimate/.test(t), t); }
{ const nine = R({ holes: card(9, 45) as never }), p = differentialParts(nine)!, c = see(<EndedEarlyCard round={nine} onHow={() => {}} />), t = see(<DifferentialSheet round={nine} onClose={() => {}} />);
  eq("a nine: half of index + 3", p.expected, 8.3);
  ok("a nine on its page", /Ended early|Nine-hole round/.test(c) && c.includes(`half a typical round+8.3`) && c.includes(`18 holes${p.total.toFixed(1)}`), c);
  ok("and explained, with where its rating comes from", /Your index13\.6/.test(t) && /nine not played8\.3/.test(t) && /estimated from the 18-hole rating, 72\.9/.test(t), t); }
{ const p = differentialParts(R({ handicap_index: 14.1, holes: card(9, 45) as never }))!, t = see(<EndedEarlyCard round={R({ handicap_index: 14.1, holes: card(9, 45) as never })} onHow={() => {}} />), m = t.match(/differential([\d.]+)The nine not played, half a typical round\+([\d.]+)Differential, 18 holes([\d.]+)/)!;
  ok("a nine's parts add up to its total", !!m && (Number(m[1]) + Number(m[2])).toFixed(1) === m[3] && m[3] === p.total.toFixed(1), t); }
ok("posted by a game with only its nine holes: still an early end", /Ended early: 9 of 18/.test(see(<EndedEarlyCard round={R({ holes: card(9, 45) as never })} onHow={() => {}} />)));
ok("a plus handicap is written the app's way", /handicap here\+4/.test(see(<DifferentialSheet round={R({ course_handicap: -4 })} onClose={() => {}} />)));
ok("18 holes keep the usual steps", /Step by step/.test(see(<DifferentialSheet round={R({ holes: card(18, 90) as never })} onClose={() => {}} />)));

const g = (name: string, miss: number[], noScores = false): FinishGap => ({ name, noScores, missScores: miss, missPutts: [], missFw: [] });
const from = (a: number) => Array.from({ length: 19 - a }, (_, i) => a + i);
eq("ending a game: one line for all", indexEffect([g("Al", from(16)), g("Bo", from(16))], 18, "stableford"), ["Holes 16–18 count as a typical finish: 3 strokes worse than their handicap over 18 holes, or a sixth of a stroke a hole."]);
eq("different positions are named", indexEffect([g("Al", from(16)), g("Bo", from(10)), g("Cy", from(5)), g("Di", [], true)], 18, "match").map((x) => x.slice(0, 32)), ["Al: Holes 16–18 count as a typic", "Bo: Nine holes count as a nine-h", "Cy: Fewer than 9 holes don't cou"]);
eq("nine across both nines", indexEffect([g("Al", [5, 6, 7, 8, 9, 10, 11, 12, 13])], 18, "stableford"), ["Nine holes count toward an index only when they're the front nine or the back nine."]);
eq("a nine-hole game cut short doesn't count", indexEffect([g("Al", [8, 9])], 9, "stableford"), ["Fewer than 9 holes don't count toward an index."]);
eq("one ball a side: no rounds are posted", [indexEffect([g("A", from(16))], 18, "scramble"), indexEffect([g("A", from(16))], 18, "alt_shot")], [[], []]);
eq("only putts missing", indexEffect([{ ...g("Al", []), missPutts: [3] }], 18, "stableford"), []);

cleanup();
console.log(`ended early: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
