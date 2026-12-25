/**
 * 212.168: the club's year as a story — lib/club-story's cards from a year-edition club report built by the real
 * engine (lib/club-report, `<year>-YEAR` period), then RENDERED with the real story and share card. Writes the
 * render to .testout-screens/club-story.html for review.
 */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { buildClubReport, reportPeriods, yearPeriod, isYearPeriod } from "@/lib/club-report";
import { buildClubStory, clubStoryShareText, MIN_GAMES_FOR_STORY } from "@/lib/club-story";
import { ClubStoryView, ClubShareCard, ClubStoryCardView, clubStoryRows } from "@/components/club-story";
import { buildClubRounds, type YearRoundRow, type YearHoleRow } from "@/lib/club-year-rounds";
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

// 212.169 — the story in rounds: the same year with every member round (club games and solo rounds) behind it.
const PAR = H18.map((h) => h.par);
const yrRounds: YearRoundRow[] = []; const yrHoles: YearHoleRow[] = [];
const people = ["Ann", "Bob", "Cy", "Dee", "Ed", "Flo", "Gus", "Hal", "Ivy", "Jo", "Kim", "Lou", "Mo", "Ned", "Ola", "Pat"];
let k = 0;
for (let i = 0; i < people.length; i++) {
  const n = i < 4 ? 60 : i < 10 ? 14 : i < 14 ? 3 : 1;   // a ladder: 16 played, 15 twice+, 10 ten+, 4 fifty+
  for (let j = 0; j < n; j++) {
    const id = `yr${k++}`; const month = 1 + Math.floor(rnd() * 12); const dayN = 1 + Math.floor(rnd() * 28);
    yrRounds.push({ id, user_id: `u${i}`, display_name: people[i], game_id: j % 3 === 0 ? `game${k}` : null, played_at: `2026-${String(month).padStart(2, "0")}-${String(dayN).padStart(2, "0")}T14:00:00Z`, course: ["Pinch Brook", "Bowling Green", "Francis Byrne"][Math.floor(rnd() * 3)], course_handicap: 4 + i });
    const stats = rnd() < 0.5;
    yrHoles.push(...PAR.map((p, h) => { const d = rnd(); const strokes = p + (d < 0.02 ? -2 : d < 0.12 ? -1 : d < 0.5 ? 0 : d < 0.82 ? 1 : d < 0.95 ? 2 : 3);
      return { round_id: id, hole_number: h + 1, par: p, stroke_index: h + 1, strokes, putts: stats ? 1 + Math.floor(rnd() * 3) : null, penalties: stats && rnd() < 0.1 ? 1 : null, sand: stats ? rnd() < 0.1 : null, fairway: stats && p >= 4 ? (rnd() < 0.5 ? "hit" : "miss") : null }; }));
  }
}
const rr = buildClubRounds(2026, yrRounds, yrHoles);
ok(rr.rounds <= yrRounds.length && rr.rounds > yrRounds.length - 10 && rr.ladder.atLeast1 === 16 && rr.ladder.atLeast2 >= 14 && rr.ladder.atLeast10 === 10 && rr.ladder.atLeast50 === 4, `the ladder from the fixture, same-day duplicates collapsed (${JSON.stringify(rr.ladder)})`);
const r2 = buildClubReport("Livingston Early Morning Golfers", yearPeriod(2026), input, rr);
ok(r2.year?.rounds?.rounds === rr.rounds, "the year extras carry the rounds");
const story2 = buildClubStory(r2);
const kinds2 = story2.cards.map((c) => c.kind);
ok(kinds2.slice(0, 7).join(",") === "cover,golf,strokes,gross,net,holes,roundMonths", `the rounds cards lead (${kinds2.join(",")})`);
ok(kinds2.includes("games") && !kinds2.includes("numbers") && kinds2[kinds2.length - 1] === "closing", "club games as one card, the old numbers card gone, closing last");
const s2 = renderScreen(<div><ClubStoryView story={story2} autoplay={false} /><div style={{ height: 20 }} /><ClubShareCard story={story2} /></div>);
ok(s2.el.querySelectorAll("[data-club-card]").length === story2.cards.length, "every rounds card rendered");
ok(s2.text.includes("16 members teed it up this year") && s2.text.includes("HOW MUCH GOLF WE PLAYED") && s2.text.includes(`${rr.rounds} rounds`), "cover and how-much-golf on screen");
ok(s2.el.querySelector("[data-club-ladder]") != null && s2.text.includes("16 played a round") && /4 played \d+ or more/.test(s2.text) && s2.text.includes("CLUB GAMES") && s2.text.includes("individual round"), "the ladder (rungs this club fills) and the club-games line");
ok(!/(^|[^\d])0 played/.test(s2.text) && !s2.text.includes("Averaging"), "212.170: no empty rung, no averaging line");
ok(s2.el.querySelector("[data-club-holes-cols]") != null && s2.text.includes("FRIENDLIEST") && s2.text.includes("NEMESIS"), "friendliest and nemesis holes side by side");
ok(s2.text.includes("ON THEIR OWN") && /\d+ (Stableford|Stroke Play|Match Play|Trifecta|Four-Ball|Skins)/.test(s2.text), "212.172: solo rounds line and the game formats under the games line");
ok(s2.el.querySelector("[data-story-timer]") == null, "no timer bar in the all-cards view");
ok(s2.text.includes("THE REGULARS") && s2.text.includes("LONGEST STREAKS"), "regulars: top rounds and top streaks lists");
ok(/BEST NET[\s\S]{0,40}\(\d+\)/.test(s2.text), "best net shows the gross in brackets");
ok(s2.text.includes(" · ") && /BEST[\s\S]{0,80}(Pinch Brook|Bowling Green|Francis Byrne)/.test(s2.text), "best rounds name the course");
const player = renderScreen(<ClubStoryView story={story2} />);
ok(player.el.querySelector("[data-story-controls]") != null && player.el.querySelector("[aria-label=Pause]") != null && player.el.querySelector("[aria-label=Previous]") != null && player.el.querySelector("[aria-label=Next]") != null, "player: pause, previous and next controls");
ok(player.el.querySelector("[data-story-progress]") != null && player.el.querySelector("[data-story-timer]") != null, "player: a progress bar per card and the timer bar");
{ const tie = renderScreen(<ClubStoryCardView card={{ kind: "regular", mostRounds: null, streak: null, topRounds: [{ name: "A", count: 9 }, { name: "B", count: 9 }, { name: "C", count: 7 }], topStreaks: [] }} />);
  const ranks = [...tie.el.querySelectorAll("[data-rank]")].map((e) => e.getAttribute("data-rank"));
  ok(ranks.join(",") === "1,1,3", `a tie shares the rank (${ranks.join(",")})`); }
ok(s2.text.includes("EVERY STROKE WE TOOK") && s2.text.includes(rr.strokes.toLocaleString()) && s2.text.includes("PUTTS") && s2.text.includes("FAIRWAYS"), "strokes card with the recorded stats");
ok(s2.text.includes("HOW WE SCORED — GROSS") && s2.el.querySelectorAll("[data-club-bands]").length === 2 && s2.text.includes("MEDIAN") && s2.text.includes("HOW WE SCORED — NET") && s2.text.includes("NET BIRDIES"), "gross and net cards with bands");
ok(s2.el.querySelector("[data-club-holes]") != null && s2.text.includes("PAR OR BETTER") && s2.text.includes("FRIENDLIEST") && s2.text.includes("NEMESIS"), "hole-by-hole card");
ok(s2.text.includes("WINTER GOLF") && s2.text.includes("of 365 days") && s2.text.includes("WHEN WE PLAYED TOGETHER"), "months-in-rounds and club-games cards");
const share2 = s2.el.querySelector("[data-club-share]")?.textContent || "";
ok(share2.includes("HOLES") && share2.includes("STROKES") && !share2.includes("$") && !share2.includes("Ann"), "share card: holes and strokes, no money, no names");
ok(clubStoryShareText(story2).includes("holes") && clubStoryShareText(story2).includes("strokes"), "share text in rounds");
ok(!s2.text.includes("undefined") && !s2.text.includes("NaN") && !s2.text.includes("Infinity"), "no undefined/NaN/Infinity on screen");
// fewer than five rounds and fewer than five games → quiet
const few = buildClubStory(buildClubReport("X", yearPeriod(2026), [], buildClubRounds(2026, yrRounds.slice(0, 3), yrHoles)));
ok(few.cards[0].kind === "quiet", "under five rounds and no games → quiet year");
writeFileSync(".testout-screens/club-story-rounds.html", `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Club 2026 story in rounds</title><body style="margin:0;background:#0d2a1f;padding:12px;max-width:420px">${s2.html}</body>`);
// 212.174 (owner, Dec 25): the rows under Clubs — published year-end stories only, two on show, the rest expandable;
// the "— so far" preview row on staging alone
{
  const r = (p: number[], y: number, st: boolean) => clubStoryRows(p, y, st);
  ok(JSON.stringify(r([], 2026, false)) === JSON.stringify({ shown: [], earlier: [] }), "production, nothing published: no row (no 'so far')");
  ok(JSON.stringify(r([], 2026, true)) === JSON.stringify({ shown: [2026], earlier: [] }), "staging, nothing published: the 'so far' row");
  ok(JSON.stringify(r([2026], 2026, false)) === JSON.stringify({ shown: [2026], earlier: [] }), "published this year: one row");
  ok(JSON.stringify(r([2026], 2026, true)) === JSON.stringify({ shown: [2026], earlier: [] }), "staging, published this year: no second 'so far' row");
  ok(JSON.stringify(r([2027, 2028, 2026, 2029], 2030, false)) === JSON.stringify({ shown: [2029, 2028], earlier: [2027, 2026] }), "the two most recent on show, newest first; the rest earlier");
  ok(JSON.stringify(r([2029, 2028], 2030, true)) === JSON.stringify({ shown: [2030, 2029], earlier: [2028] }), "staging: the 'so far' row counts as one of the two");
}
report("club story");
