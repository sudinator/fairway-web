/** 212.180 (owner, Dec 26): a scorecard photo/PDF becomes a course. Fixture: the Oak Quarry Golf Club card (Jurupa
 *  Valley, CA) the owner sent — four tees, two with men's/women's ratings, a separate forward stroke index. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ok, report } from "./screen-harness";
import { checkScan, parseScan, scanToCourse, type ScanResult } from "@/lib/scorecard-scan";
import { ScanReview } from "@/components/scorecard-scan";

const oakQuarry = {
  facility: "Oak Quarry Golf Club", layout: "", location: "Jurupa Valley, CA",
  pars: [4,4,4,5,3,4,3,4,4,5,4,3,4,5,4,3,4,5],
  stroke_index: [3,11,17,15,5,13,1,7,9,18,6,12,8,14,2,10,16,4],
  stroke_index_forward: [7,11,1,5,17,15,13,3,9,14,6,18,10,8,2,16,12,4],
  printed_par_out: 35, printed_par_in: 37, printed_par_total: 72,
  tees: [
    { name: "Tournament", rating: 73.8, slope: 137, rating_w: null, slope_w: null, yardages: [391,383,303,572,164,352,216,419,403,572,440,235,416,575,429,214,346,572], printed_out: 3203, printed_in: 3799, printed_total: 7002 },
    { name: "Championship", rating: 71.8, slope: 131, rating_w: 78.3, slope_w: 138, yardages: [367,352,274,520,158,325,197,406,380,550,417,216,400,555,403,195,329,556], printed_out: 2979, printed_in: 3621, printed_total: 6600 },
    { name: "Regular", rating: 69.3, slope: 125, rating_w: 75.3, slope_w: 130, yardages: [337,323,258,477,152,292,158,377,360,500,353,186,345,531,366,179,309,525], printed_out: 2734, printed_in: 3294, printed_total: 6028 },
    { name: "Forward", rating: 71.9, slope: 122, rating_w: null, slope_w: null, yardages: [305,293,194,463,115,267,143,352,316,459,308,160,311,477,322,136,287,500], printed_out: 2448, printed_in: 2960, printed_total: 5408 },
  ],
  unsure: [], notes: "The card says this routing (starting on the old 17th) is temporary.",
};

const s = parseScan(oakQuarry)!;
ok(!!s && s.tees.length === 4 && s.pars[3] === 5 && s.stroke_index_forward?.[0] === 7, "the reader's JSON parses into a scan");
ok(parseScan({ facility: "", tees: [] }) === null && parseScan("x") === null && parseScan(null) === null, "not a scorecard → null");
{ // bounds: a slope of 900 or a par of 9 is dropped (becomes a missing cell), strings are trimmed
  const p = parseScan({ ...oakQuarry, facility: "  Oak   Quarry ", pars: [...oakQuarry.pars.slice(0, 17), 9], tees: [{ ...oakQuarry.tees[0], slope: 900 }] })!;
  ok(p.facility === "Oak Quarry" && p.pars[17] === null && p.tees[0].slope === null, "out-of-range values are dropped, not kept");
}
{ // the real card: every check passes; the note is a warning, not a block
  const c = checkScan(s);
  ok(c.ok && c.missing.length === 0 && c.mismatches.length === 0, "Oak Quarry: pars 35+37=72, four tees' totals match, both indexes 1–18");
  ok(c.warnings.length === 1 && c.warnings[0].includes("temporary"), "the card's note is surfaced as a warning");
}
{ // a par read wrong: the printed total catches it
  const c = checkScan({ ...s, pars: s.pars.map((p, i) => (i === 13 ? 4 : p)) });
  ok(!c.ok && c.mismatches.some((m) => m.includes("Back nine par adds to 36; the card prints 37")) && c.mismatches.some((m) => m.includes("Par adds to 71; the card prints 72")), "a wrong par is caught by the printed nine and total");
}
{ // a missing stroke index and a duplicated one
  const miss = checkScan({ ...s, stroke_index: s.stroke_index.map((v, i) => (i === 16 ? null : v)) });
  ok(!miss.ok && miss.missing.some((m) => m === "Stroke index on hole 17"), "a missing stroke index blocks saving and names the hole");
  const dup = checkScan({ ...s, stroke_index: s.stroke_index.map((v, i) => (i === 16 ? 3 : v)) });
  ok(!dup.ok && dup.mismatches.some((m) => m.includes("1–18 once each") && m.includes("3 repeated")), "a repeated stroke index is refused");
}
{ // a yardage read wrong on one tee
  const c = checkScan({ ...s, tees: s.tees.map((t, i) => (i === 2 ? { ...t, yardages: t.yardages.map((y, j) => (j === 4 ? 162 : y)) } : t)) });
  ok(!c.ok && c.mismatches.some((m) => m.startsWith("Regular front nine adds to 2744; the card prints 2734")), "a wrong yardage is caught against the printed nine");
}
{ // no rated tee → missing; a tee with only a women's rating → warning but the course can still save if another tee is rated
  const none = checkScan({ ...s, tees: s.tees.map((t) => ({ ...t, rating: null, slope: null, rating_w: null, slope_w: null })) });
  ok(!none.ok && none.missing.includes("Rating and slope for at least one tee"), "at least one rated tee is required");
  const wAll = checkScan({ ...s, tees: s.tees.map((t) => ({ ...t, rating: null, slope: null, rating_w: 75.3, slope_w: 130 })) });
  ok(!wAll.missing.includes("Rating and slope for at least one tee"), "a women's-only rated tee counts as rated (it becomes a (W) tee)");
  const partialF = checkScan({ ...s, stroke_index_forward: s.stroke_index_forward!.map((v, i) => (i === 3 ? null : v)) });
  ok(!partialF.ok && partialF.missing.some((m) => m.startsWith("Forward stroke index on hole 4")), "a half-read forward index must be finished or removed");
  const wOnly = checkScan({ ...s, tees: [s.tees[0], { ...s.tees[1], rating: null, slope: null }] });
  ok(wOnly.ok && wOnly.warnings.some((w) => w.includes("only a women's rating/slope")), "a women's-only tee is flagged, not blocking");
}
{ // → Course: men's and women's become separate tees as the directory does; holes carry par + main SI; forward SI kept
  const c = scanToCourse(s, "Amit");
  ok(c.name === "Oak Quarry Golf Club" && c.club === undefined && c.location === "Jurupa Valley, CA" && c.corrected === true, "name/location from the card; no layout → facility is the name");
  ok(c.tees.length === 6 && c.tees.map((t) => t.name).join("|") === "Tournament|Championship|Championship (W)|Regular|Regular (W)|Forward", "a tee with a women's pair becomes its own (W) tee");
  ok(c.tees[2].rating === 78.3 && c.tees[2].slope === 138 && c.tees[2].par === 72 && c.tees[2].yardages?.[0] === 367, "the (W) tee carries the women's rating and the same yardages");
  ok(c.holes.length === 18 && c.holes[0].par === 4 && c.holes[0].si === 3 && c.holes[17].si === 4, "holes carry par and the main stroke index");
  ok(c.siForward?.[2] === 1 && c.source === "scorecard · checked by Amit", "the forward index and the provenance are kept");
  const withLayout = scanToCourse({ ...s, layout: "Quarry" }, null);
  ok(withLayout.club === "Oak Quarry Golf Club" && withLayout.name === "Quarry" && withLayout.source?.endsWith("a member"), "a layout name makes the facility the club");
}
{ // the review screen: the grid, flags, the checks, the save button state
  const html = renderToStaticMarkup(<ScanReview scan={s} by="Amit" onChange={() => {}} onBack={() => {}} onSave={() => {}} />);
  ok((html.match(/aria-label="Par hole /g) || []).length === 18 && (html.match(/aria-label="Tournament hole /g) || []).length === 18, "18 editable cells per row");
  ok(html.includes('value="7002"') && html.includes('aria-label="Par printed total"') && html.includes("Forward SI"), "printed totals are shown under the read totals, editable; the forward index row is there");
  ok(html.includes("Use this course") && !html.includes("Fix "), "a clean scan can be used");
  const bad: ScanResult = { ...s, pars: s.pars.map((p, i) => (i === 13 ? null : p)), unsure: [5] };
  const h2 = renderToStaticMarkup(<ScanReview scan={bad} by="Amit" onChange={() => {}} onBack={() => {}} onSave={() => {}} />);
  ok(h2.includes("Fix 1 thing first") && h2.includes("Missing: Par on hole 14") && h2.includes("unsure about hole 5"), "missing and unsure cells are named; saving is blocked");
  ok(h2.includes("background:#5A1E1E") && h2.includes("background:#5a3a10"), "red for missing, amber for unsure");
}
report("scorecard scan");
