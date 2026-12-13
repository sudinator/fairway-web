// 212.150: the putts-keyed-as-penalties check, on game 155630's real group-2 cards and the cards that must NOT trip it.
import { puttsKeyedAsPenalties, movePenaltiesToPutts } from "./putts-as-penalties";
let pass = 0, fail = 0; const fails: string[] = [];
const eq = (name: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) pass++; else { fail++; fails.push(`FAIL ${name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); } };
const N = Array(18).fill(null);
// 155630, Probir (group 2): every putt in the penalty box
const probirPen = [2, 2, 2, 3, 2, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2];
eq("155630 Probir: flagged, all 18 holes", puttsKeyedAsPenalties(N, probirPen, 18)?.length, 18);
// 155630, H Parikh after two holes — the prompt fires at hole 2
eq("two in a row trips it", puttsKeyedAsPenalties(N, [3, 2, ...Array(16).fill(null)], 18), [0, 1]);
// 155630 group 1 (real penalties, real putts): never
eq("155630 Masud: real penalties with putts", puttsKeyedAsPenalties([2, 2, 2, 2, 2, 2, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2], [null, null, null, null, null, null, 1, null, 1, ...Array(9).fill(null)], 18), null);
eq("one penalty, no putts tracked: not two in a row", puttsKeyedAsPenalties(N, [null, null, 1, null, 1, ...Array(13).fill(null)], 18), null);
eq("two penalties in a row WITH putts: real", puttsKeyedAsPenalties([2, 2, ...Array(16).fill(null)], [1, 1, ...Array(16).fill(null)], 18), null);
eq("zeros never count", puttsKeyedAsPenalties(N, Array(18).fill(0), 18), null);
eq("4+ penalties are real, not putts", puttsKeyedAsPenalties(N, [4, 4, ...Array(16).fill(null)], 18), null);
eq("start on 10: holes 18 and 1 are in a row", puttsKeyedAsPenalties(N, [2, ...Array(16).fill(null), 2], 18, true), [0, 17]);
eq("start on 1: holes 18 and 1 are NOT in a row", puttsKeyedAsPenalties(N, [2, ...Array(16).fill(null), 2], 18), null);
eq("a lone real penalty elsewhere is not moved with the run", puttsKeyedAsPenalties(N, [2, 2, ...Array(9).fill(null), 1, ...Array(6).fill(null)], 18), [0, 1]);
eq("a 9-hole card", puttsKeyedAsPenalties(Array(9).fill(null), [null, 2, 2, null, null, null, null, null, null], 9), [1, 2]);
const moved = movePenaltiesToPutts(N, probirPen, puttsKeyedAsPenalties(N, probirPen, 18)!);
eq("move: putts take the numbers", moved.putts, probirPen);
eq("move: penalties become none", moved.penalties.every((x) => x == null), true);
const mixed = movePenaltiesToPutts([null, null, 2], [2, 2, 1], [0, 1]);
eq("move: other holes untouched", [mixed.putts, mixed.penalties], [[2, 2, 2], [null, null, 1]]);
console.log(`putts as penalties: PASS ${pass}  FAIL ${fail}`);
if (fail) { console.log(fails.join("\n")); process.exit(1); }
