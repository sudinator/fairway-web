/**
 * 212.168: the club's year as a story — lib/club-story's cards from a year-edition club report built by the real
 * engine (lib/club-report, `<year>-YEAR` period), then RENDERED with the real story and share card. Writes the
 * render to .testout-screens/club-story.html for review.
 */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { buildClubReport, reportPeriods, yearPeriod, isYearPeriod } from "@/lib/club-report";
import { buildClubStory, clubStoryShareText, MIN_GAMES_FOR_STORY } from "@/lib/club-story";
import { ClubStoryView, ClubShareCard } from "@/components/club-story";
import { writeFileSync, mkdirSync } from "node:fs";

const H18 = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: [4, 4, 3, 5, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5, 4][i], si: i + 1 }));
const fill = (n: number, v: number) => Array(n).fill(v);
const pl = (id: string | null, name: string, scores: number[], hi: number, extra: any = {}) => ({ id: `${name}-${Math.random()}`, user_id: id, display_name: name, scores, course_handicap: Math.round(hi), course_handicap_source: "manual", handicap_index: hi, no_show: false, ...extra });
const g = (id: string, date: string, course: string, gameType: string, players: any[], extra: any = {}) =>
  ({ game: { id, played_at: date, course, course_par: 72, holes_meta: H18, game_type: gameType, status: "ended", group_id: "club", ...extra }, players });

// A year shaped like the owner's club: weekly games April–October at three courses, a quiet winter.
let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
const names = ["Amit", "Monica", "Chander", "Ameya", "Raj", "Dev", "Sanjay", "Vik"];
const courses = ["Francis Byrne", "Bowling Green", "Pinch Brook"];
const input: ReturnType<typeof g>[] = [];
let n = 0;
for (let m = 4; m <= 10; m++) for (let w = 0; w < 4; w++) {
  const date = `2026-${String(m).padStart(2, "0")}-${String(3 + w * 7).padStart(2, "0")}`;
  const field = names.filter(() => rnd() < 0.7).slice(0, 6);
  if (field.length < 2) continue;
  const players = field.map((nm, k) => pl(nm.toLowerCase(), nm, H18.map((h) => h.par + (rnd() < 0.18 ? -1 : rnd() < 0.5 ? 0 : 1) + (k === 0 && m === 8 ? -1 : 0)), 8 + k * 2 - (m - 4) * 0.15));
  input.push(g(`g${++n}`, date, courses[(m + w) % 3], w % 2 ? "match" : "stroke", players, w % 2 ? { pairings: [{ a: players[0].id, b: players[1].id }] } : {}));
}
const period = yearPeriod(2026);
ok(isYearPeriod(period) && reportPeriods(2026)[2].key === "2026-YEAR" && !isYearPeriod(reportPeriods(2026)[1]), "the year period is the third report period, and only it is a year period");
const r = buildClubReport("Livingston Early Morning Golfers", period, input);
ok(!!r.year, "a year period carries the year extras");
ok(r.year!.gamesByMonth.length === 12 && r.year!.gamesByMonth.slice(0, 3).every((x) => x === 0) && r.year!.gamesByMonth.slice(3, 10).every((x) => x > 0), `games per month follow the season (${r.year!.gamesByMonth.join(",")})`);
ok(r.year!.courses === 3 && r.year!.mostPlayedCourse != null && courses.includes(r.year!.mostPlayedCourse.course), "courses counted, the home course named");
ok(r.year!.busiestMonth != null && r.year!.busiestMonth.games === Math.max(...r.year!.gamesByMonth), "the busiest month is the max");
ok(r.year!.firstGame === "2026-04-03" && r.year!.lastGame! > "2026-10-01", `first and last game dates (${r.year!.firstGame} → ${r.year!.lastGame})`);
ok(r.year!.grossBirdies > 0 && r.year!.holesPlayed === r.rounds * 18, `birdies counted (${r.year!.grossBirdies}); holes = rounds × 18`);
ok(r.year!.regulars > 0 && r.year!.regulars <= r.members, "regulars are members with 5+ rounds");
// a quarterly report built from the same games has no year extras
ok(buildClubReport("X", reportPeriods(2026)[1], input).year === undefined, "a quarterly report has no year extras");

const story = buildClubStory(r);
const kinds = story.cards.map((c) => c.kind);
ok(kinds[0] === "cover" && kinds[kinds.length - 1] === "closing", "cover first, closing last");
ok(kinds.includes("numbers") && kinds.includes("months") && kinds.includes("courses") && kinds.includes("regular") && kinds.includes("scores") && kinds.includes("birdies"), `the season's cards are there (${kinds.join(",")})`);
ok(!kinds.includes("quiet"), "a full season is not a quiet year");
ok(story.share.games === r.games && story.share.rounds === r.rounds && story.share.members === r.members && story.share.birdies === r.year!.grossBirdies, "share numbers match the report");
ok(!JSON.stringify(story).includes("$"), "no money anywhere in the story");
const text = clubStoryShareText(story);
ok(text.startsWith("Livingston Early Morning Golfers · 2026:") && text.includes(`${r.games} games`), `share text (${text})`);
// too few games: a quiet year, two cards
const quiet = buildClubStory(buildClubReport("Quiet Club", period, input.slice(0, MIN_GAMES_FOR_STORY - 1)));
ok(quiet.cards.map((c) => c.kind).join(",") === "quiet,closing", "fewer than five games: quiet + closing only");
// a quarterly snapshot (no extras) never becomes a full story
ok(buildClubStory(buildClubReport("X", reportPeriods(2026)[1], input)).cards[0].kind === "quiet", "no year extras → quiet card, never a broken story");
const qq = buildClubStory(buildClubReport("X", reportPeriods(2026)[1], input)).cards[0];
ok(qq.kind === "quiet" && qq.games === -1, "a quarterly snapshot's quiet card says it has no year summary, not a count");
ok(renderScreen(<ClubStoryView story={buildClubStory(buildClubReport("X", reportPeriods(2026)[1], input))} autoplay={false} />).text.includes("no year summary"), "…and renders that line");

const s = renderScreen(<div><ClubStoryView story={story} autoplay={false} /><div style={{ height: 20 }} /><ClubShareCard story={story} /></div>);
ok(s.el.querySelectorAll("[data-club-card]").length === story.cards.length, "every card rendered");
ok(s.text.includes("THE CLUB'S YEAR") && s.text.includes("Livingston Early Morning Golfers") && s.text.includes(`${r.games} games`), "cover and numbers on screen");
ok(s.el.querySelector("[data-club-months]") != null && s.text.includes("MONTH BY MONTH"), "the month bars rendered");
ok(s.text.includes("Home course:") && s.text.includes("WHERE WE PLAYED"), "the courses card");
ok(s.text.includes("THE BEST ROUNDS") && s.text.includes("completed 18-hole rounds only"), "best rounds with the completed-rounds rule");
ok((s.el.querySelector("[data-club-share]")?.textContent || "").includes("GAMES") && !(s.el.querySelector("[data-club-share]")?.textContent || "").includes("$"), "share card: games, no money");
ok(!s.text.includes("undefined") && !s.text.includes("NaN"), "no undefined/NaN on screen");
mkdirSync(".testout-screens", { recursive: true });
writeFileSync(".testout-screens/club-story.html", `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Club 2026 story — real components (212.168)</title><body style="margin:0;background:#0d2a1f">${s.html}</body>`);
report("club story");
