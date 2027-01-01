import type { Player } from "./game-types";
import { isDraftGame } from "./one-step-create";
/** What a game that hasn't ended is waiting for, in one line. `today` is the viewer's own date, "2026-12-30". */
export function unfinishedLine(g: { played_at?: string | null; players_notified_at?: string | null; alt_shot_scoring_started_at?: string | null }, players: Pick<Player, "scores">[] | null, today: string): string {
  if (isDraftGame(g)) return "Draft, not sent to the players yet";
  const day = String(g.played_at ?? "").slice(0, 10), days = day ? Math.round((Date.parse(day) - Date.parse(today)) / 86400000) : 0;
  const said = day ? new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) }) : "";
  const thru = Math.max(0, ...(players ?? []).map((p) => (p.scores || []).filter((s) => s != null).length)), started = thru > 0 || !!g.alt_shot_scoring_started_at;
  if (started) return days >= -1 ? (thru ? `Being played, thru ${thru}` : "Being played") : `Started ${said}, never ended`;
  return days > 1 ? `Not started, ${said}` : days === 1 ? "Not started, tomorrow" : days === 0 ? "Not started, today" : `Not played ${said}`;
}
/** Closest to today first: today's game, then the next one, then the ones left behind. */
export const nearestFirst = (today: string) => (a: { played_at?: string | null }, b: { played_at?: string | null }) => { const d = (x: { played_at?: string | null }) => Math.abs(Date.parse(String(x.played_at ?? today).slice(0, 10)) - Date.parse(today)); return d(a) - d(b); };
