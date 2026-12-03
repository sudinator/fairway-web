/** 212.143 (owner, Dec 2): recap tiles — a heavy tile or an odd one out takes the whole row; short tiles pair up. */
import { tileSpans, tileRows, isHeavyTile, topThreeSideBySide } from "./recap-tiles";
let pass = 0, fail = 0; const fails: string[] = [];
const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; fails.push(`FAIL ${n} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); } };
const short = (label: string) => ({ label, who: "Raj", what: "3 putts" });
const heavy = { label: "Most pars or better", who: "Raj · Dev · Sam", what: "11" };
eq("all short, even: two across", tileSpans([short("a"), short("b"), short("c"), short("d")]), [1, 1, 1, 1]);
eq("odd count: the last one takes the row", tileSpans([short("a"), short("b"), short("c")]), [1, 1, 2]);
eq("a heavy tile in the middle spans; the shorts around it still pair", tileSpans([short("a"), heavy, short("b")]), [1, 2, 1]);
eq("a heavy tile and an odd short", tileSpans([short("a"), heavy, short("b"), short("c")]), [1, 2, 1, 2]);
eq("heavy: a tie, a pair, a long line", [isHeavyTile(heavy), isHeavyTile({ who: "Sud & Rathore", what: "4 & 3" }), isHeavyTile({ who: "Christopher Alexander Reed", what: "birdie on 7" }), isHeavyTile(short("x"))], [true, true, true, false]);
eq("top 3 side by side only with short names and no tie at the cut", [topThreeSideBySide([{ names: ["Raj", "Dev", "Sam"] }, { names: ["Bo", "Li", "Al"] }]), topThreeSideBySide([{ names: ["Raj", "Dev", "Sam", "Kai"] }]), topThreeSideBySide([{ names: ["Christopher Alexander Reed"] }])], [true, false, false]);
eq("rows: a heavy tile goes ahead of a waiting short; shorts pair in order", tileRows([short("a"), heavy, short("b")]), [[1], [0, 2]]);
eq("rows: odd short left over takes a row", tileRows([short("a"), short("b"), short("c")]), [[0, 1], [2]]);
eq("rows: none", tileRows([]), []);
console.log(`recap tiles: PASS ${pass}  FAIL ${fail}`);
if (fail) { console.log(fails.join("\n")); process.exit(1); }
