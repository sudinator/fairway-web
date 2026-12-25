// The "Club <year>" story (212.168, owner Dec 24 2026): what the club did this year, as a story members swipe
// through in the app — the same shape as Season Wrapped, but about the club, not the member. Every number comes
// from the published year-edition club report (lib/club-report, period `<year>-YEAR`), so the story, the club
// page and the admin preview can never disagree. No money anywhere; the App Testing club never gets a report.
import type { ClubReport } from "@/lib/club-report";

export type ClubStoryCard =
  | { kind: "cover"; club: string; year: number; games: number; firstGame: string | null; lastGame: string | null }
  | { kind: "numbers"; games: number; rounds: number; members: number; regulars: number; courses: number; holesPlayed: number }
  | { kind: "months"; gamesByMonth: number[]; busiest: { month: number; games: number } | null }
  | { kind: "courses"; courses: number; mostPlayed: { course: string; games: number } | null; toughest: ClubReport["toughestCourse"] }
  | { kind: "regular"; mostRounds: ClubReport["mostRounds"]; streak: ClubReport["longestStreak"] }
  | { kind: "scores"; bestGross: ClubReport["bestGross"]; bestNet: ClubReport["bestNet"]; shortenedRounds: number }
  | { kind: "birdies"; grossBirdies: number; mostNetBirdies: ClubReport["mostNetBirdies"]; mostBirdiedHole: ClubReport["mostBirdiedHole"]; nemesisHole: ClubReport["nemesisHole"] }
  | { kind: "improved"; mostImproved: ClubReport["mostImproved"]; standouts: ClubReport["standouts"] }
  | { kind: "rivalry"; rivalry: ClubReport["closestRivalry"] }
  | { kind: "standings"; rows: NonNullable<ClubReport["standings"]> }
  | { kind: "closing"; year: number; club: string }
  | { kind: "quiet"; club: string; year: number; games: number };

export type ClubStory = {
  club: string; year: number; cards: ClubStoryCard[];
  /** The one shareable card: headline numbers only — never a member's score, never rank, never money. */
  share: { games: number; rounds: number; members: number; courses: number; birdies: number; mostPlayedCourse: string | null; busiestMonth: string | null };
};

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (m: number) => MONTHS[m - 1] ?? "";

/** The story needs a season to tell: fewer than five games is a "quiet year" card and a closing, nothing else. */
export const MIN_GAMES_FOR_STORY = 5;

export function buildClubStory(r: ClubReport): ClubStory {
  const y = r.year;
  const year = y?.year ?? Number(r.period.key.slice(0, 4));
  const share = {
    games: r.games, rounds: r.rounds, members: r.members, courses: y?.courses ?? 0, birdies: y?.grossBirdies ?? 0,
    mostPlayedCourse: y?.mostPlayedCourse?.course ?? null, busiestMonth: y?.busiestMonth ? monthName(y.busiestMonth.month) : null,
  };
  if (!y || r.games < MIN_GAMES_FOR_STORY) {
    // a quarterly snapshot has no year extras: the card says so plainly instead of counting to five
    return { club: r.club, year, share, cards: [{ kind: "quiet", club: r.club, year, games: y ? r.games : -1 }, { kind: "closing", year, club: r.club }] };
  }
  const cards: ClubStoryCard[] = [
    { kind: "cover", club: r.club, year, games: r.games, firstGame: y.firstGame, lastGame: y.lastGame },
    { kind: "numbers", games: r.games, rounds: r.rounds, members: r.members, regulars: y.regulars, courses: y.courses, holesPlayed: y.holesPlayed },
    { kind: "months", gamesByMonth: y.gamesByMonth, busiest: y.busiestMonth },
    { kind: "courses", courses: y.courses, mostPlayed: y.mostPlayedCourse, toughest: r.toughestCourse },
  ];
  if (r.mostRounds || r.longestStreak) cards.push({ kind: "regular", mostRounds: r.mostRounds, streak: r.longestStreak });
  if (r.bestGross || r.bestNet) cards.push({ kind: "scores", bestGross: r.bestGross, bestNet: r.bestNet, shortenedRounds: r.shortenedRounds });
  if (y.grossBirdies > 0 || r.mostNetBirdies || r.mostBirdiedHole || r.nemesisHole) cards.push({ kind: "birdies", grossBirdies: y.grossBirdies, mostNetBirdies: r.mostNetBirdies, mostBirdiedHole: r.mostBirdiedHole, nemesisHole: r.nemesisHole });
  if (r.mostImproved || r.standouts.count > 0) cards.push({ kind: "improved", mostImproved: r.mostImproved, standouts: r.standouts });
  if (r.closestRivalry) cards.push({ kind: "rivalry", rivalry: r.closestRivalry });
  if (r.standings && r.standings.length > 0) cards.push({ kind: "standings", rows: r.standings });
  cards.push({ kind: "closing", year, club: r.club });
  return { club: r.club, year, cards, share };
}

/** Plain-text version of the share card (the text that travels with the image, or alone where images can't). */
export function clubStoryShareText(s: ClubStory): string {
  const p = s.share;
  const bits = [`${p.games} games`, `${p.rounds} rounds`, `${p.members} members`, `${p.courses} course${p.courses === 1 ? "" : "s"}`, `${p.birdies} birdies`];
  return `${s.club} · ${s.year}: ${bits.join(" · ")}${p.mostPlayedCourse ? ` · home course ${p.mostPlayedCourse}` : ""} — Birdie Num Num`;
}
