// 212.144 — the no-split helper (lib/no-split): every score token held whole, the text unchanged
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { noSplit, noSplitHtml, TEXT_WRAP_CSS, tailStart } from "./no-split";
import * as fs from "fs";
let pass = 0, fail = 0;
const ok = (name: string, c: boolean, got?: unknown) => { if (c) pass++; else { fail++; console.log("FAIL " + name + (got === undefined ? "" : " — got " + JSON.stringify(got))); } };
const html = (s: string) => renderToStaticMarkup(<div>{noSplit(s)}</div>);
const text = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
const held = (s: string) => [...html(s).matchAll(/<span data-no-split="true" style="white-space:nowrap">([^<]*)<\/span>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
for (const [s, want] of [
  ["Sud/Srinivasan won 9&7", ["9&7"]], ["Raj won 9 & 7", ["9 & 7"]], ["Reds 3 up thru 14", ["3 up"]], ["2 UP", ["2 UP"]],
  ["Net −4 · gross +12", ["−4", "+12"]], ["A/S thru 9", ["A/S"]], ["T3 Raj", ["T3"]], ["Eagles need 3½ more", ["3½"]], ["Hawks ½", ["½"]],
  ["Blues 1½ – ½ Reds", ["1½ – ½"]], ["Eagles won 2½–½", ["2½–½"]],
  ["par-3/4/5 averages", []], ["Sud/Rathore/Patel", []], ["Hole 5: no score for Raj", []], ["", []],
] as [string, string[]][]) {
  ok(`holds ${JSON.stringify(s)}`, JSON.stringify(held(s)) === JSON.stringify(want), held(s));
  ok(`text unchanged ${JSON.stringify(s)}`, text(html(s)) === s, text(html(s)));
}
ok("email: 9 &amp; 7 held", noSplitHtml("Raj won 9 &amp; 7") === 'Raj won <span style="white-space:nowrap"><span style="white-space:nowrap">9 &amp; 7</span></span>', noSplitHtml("Raj won 9 &amp; 7"));
ok("email: 3 up held", noSplitHtml("Reds 3 up").includes('<span style="white-space:nowrap">3 up</span>'), noSplitHtml("Reds 3 up"));
ok("email: &lt; kept as text", noSplitHtml("a &lt; b").replace(/<span[^>]*>|<\/span>/g, "") === "a &lt; b", noSplitHtml("a &lt; b"));
// 212.145 (owner): the last line carries a phrase — the last two words ride together
const tailOf = (x: string) => (html(x).match(/<span data-no-split-tail="true" style="display:inline-block;max-width:100%;overflow-wrap:normal">(.*)<\/span><\/div>$/)?.[1] || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
for (const [x, want] of [
  ["8 points left · Eagles need 3½ more to win, Hawks need 4½", "need 4½"],
  ["The field averaged -1.1 over its handicaps (a normal day is about 3).", "about 3)."],
  ["Raj won 9 & 7", "9 & 7"], ["Most pars or better", "or better"], ["Sud/Rao/Das/Parikh", "Das/Parikh"],
  ["Birdies", ""], ["Two words", ""],
] as [string, string][]) ok(`tail ${JSON.stringify(x)}`, tailOf(x) === want, tailOf(x));
ok("a long last phrase is not held (it could run off a narrow phone)", tailStart("one two Supercalifragilistic expialidocious") === -1);
ok("a badge rides with the last word", /<span data-no-split-tail="true" style="display:inline-block;max-width:100%;overflow-wrap:normal">streak<b>NEW<\/b><\/span>/.test(renderToStaticMarkup(<div>{noSplit("Longest streak", <b>NEW</b>)}</div>)), renderToStaticMarkup(<div>{noSplit("Longest streak", <b>NEW</b>)}</div>));
ok("with a follower and a short limit, a score that ends the text stays whole", /data-no-split-tail="true" style="display:inline-block;max-width:100%;overflow-wrap:normal"><span data-no-split="true" style="white-space:nowrap">9 &amp; 7<\/span><b>NEW<\/b>/.test(renderToStaticMarkup(<div>{noSplit("Raj won 9 & 7", <b>NEW</b>, 0)}</div>)), renderToStaticMarkup(<div>{noSplit("Raj won 9 & 7", <b>NEW</b>, 0)}</div>));
ok("email: last two words held", noSplitHtml("Hawks need 4½").endsWith('<span style="white-space:nowrap">need <span style="white-space:nowrap">4½</span></span>'), noSplitHtml("Hawks need 4½"));
ok("a player-named team may break after a slash before its held tail", renderToStaticMarkup(<div>{noSplit("Sud/Rao/Das/Parikh")}</div>).includes("Sud/<wbr/>Rao/<wbr/>"), renderToStaticMarkup(<div>{noSplit("Sud/Rao/Das/Parikh")}</div>));
ok("email: a slash name may break, A/S is held whole", noSplitHtml("Sud/Rao won, A/S thru 9").includes("Sud/<wbr>Rao") && noSplitHtml("Sud/Rao won, A/S thru 9").includes('<span style="white-space:nowrap">A/S</span>'), noSplitHtml("Sud/Rao won, A/S thru 9"));
const css = fs.readFileSync("app/globals.css", "utf8").replace(/\s+/g, "");
ok("app/globals.css carries the same wrap rule", css.includes(TEXT_WRAP_CSS.replace(/\s+/g, "")));
console.log(`no split: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
