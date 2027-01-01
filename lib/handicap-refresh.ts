/** 212.197 (owner, Dec 27: "a button that says refresh handicaps from the club — and then show a summary of which handicaps
 * changed"). A game keeps the index each player had when it was created (owner, Oct 30); this compares those with the
 * members' profiles now and works out what a refresh would change. Nothing here saves: the organizer ticks, then saves.
 *   * only members with an index in their profile are compared — a guest, or a member without one, is listed as not checked
 *   * a course handicap typed in by hand for this game starts UNTICKED (it was agreed); ticking it goes back to the index
 *   * 212.209 (owner, Dec 30): one person decides each number. The CLUB handicap is the profile's — the member, a club admin or a
 *     system admin. The GAME's is the organizer's, for that game only. So a handicap the organizer typed isn't "out of date":
 *     it is listed apart ("Set for this game") and starts unticked too
 *   * teams, matchups, groups and flights never move; a change that crosses a flight line is said, not made */
import { applyAllowance } from "./golf";
import { chBasis, courseHandicapOf } from "./game-shape";
import { flightForIndex, type FlightBand } from "./flights";
import { manualHandicapPatch } from "./manual-handicap";
import { byName } from "./names";
import type { Game, Player } from "./game-types";

export type ClubIndexes = Record<string, number | null>;   // by account id, from profiles
export type HandicapChange = {
  id: string; userId: string; name: string; from: number | null; to: number;
  chFrom: number | null; chTo: number | null; playsFrom: number | null; playsTo: number | null;
  /** the course handicap was typed in by hand for this game */
  byHand: boolean;
  /** the index, or the course handicap, was typed for this game on purpose */
  setHere: boolean;
  flight: { now: string; would: string } | null;
};
export type HandicapRefresh = { changes: HandicapChange[]; same: number; notChecked: { name: string; why: "guest" | "no club handicap" }[] };

/** Why the whole-game refresh is off, or null. One player can still be corrected by hand after scoring starts. */
export function refreshBlocked(game: Game, players: Player[]): string | null {
  if (game.status === "ended") return "This game has ended.";
  if (players.some((p) => (p.scores || []).some((s) => s != null)) || !!game.alt_shot_scoring_started_at)
    return "Scoring has started, so handicaps are set for this game. You can still correct one player below.";
  return null;
}

const isSetHere = (p: Player) => !!p.handicap_set_for_game || p.course_handicap_source === "manual";
export { typedForGame } from "./typed-for-game";
/** The two kinds of difference: what the club has changed since, and what was typed for this game. */
export const outOfDate = (r: HandicapRefresh) => r.changes.filter((c) => !c.setHere);
export const setForGame = (r: HandicapRefresh) => r.changes.filter((c) => c.setHere);

/** What is stored for a player whose index becomes `index`: the index and the course handicap worked out from it. */
export const refreshedRow = (p: Player, index: number, game: Game) => ({ handicap_index: index, handicap_set_for_game: false, ...manualHandicapPatch({ handicap_index: index, rating: p.rating ?? null, slope: p.slope ?? null }, game.course_par ?? null, null, null) });

export function handicapRefresh(game: Game, players: Player[], club: ClubIndexes): HandicapRefresh {
  const holes = game.holes_meta?.length, out: HandicapRefresh = { changes: [], same: 0, notChecked: [] };
  const bands = ((game as { flight_mode?: string | null }).flight_mode === "oneoff" ? (game as { flights?: FlightBand[] | null }).flights : null) ?? [];
  for (const p of [...players].sort(byName)) {
    const to = p.user_id && !p.is_guest ? club[p.user_id] ?? null : null;
    if (to == null) { out.notChecked.push({ name: p.display_name, why: p.is_guest || !p.user_id ? "guest" : "no club handicap" }); continue; }
    const from = p.handicap_index ?? null;
    if (from != null && Math.abs(from - to) < 0.05) { out.same++; continue; }
    const after = { ...p, ...refreshedRow(p, to, game) } as Player;
    const plays = (x: Player) => (courseHandicapOf(x, game.course_par, holes) == null ? null : applyAllowance(chBasis(x, game.course_par, holes), game.allowance_pct ?? 100));
    const would = bands.length ? flightForIndex(to, bands) : null, now = (p as { flight?: string | null }).flight ?? null;
    out.changes.push({ id: p.id, userId: p.user_id!, name: p.display_name, from, to,
      chFrom: courseHandicapOf(p, game.course_par, holes), chTo: courseHandicapOf(after, game.course_par, holes), playsFrom: plays(p), playsTo: plays(after),
      byHand: (p as { course_handicap_source?: string | null }).course_handicap_source === "manual", setHere: isSetHere(p), flight: now && would && now !== would ? { now, would } : null });
  }
  return out;
}

/** The line under a name: what the change does to strokes. The playing handicap is named only when it isn't the course one. */
export function strokesLine(c: HandicapChange): string {
  const move = (label: string, a: number | null, b: number | null) => (a === b ? `${label} stays ${b ?? "—"}` : `${label} ${a ?? "—"} → ${b ?? "—"}`);
  const ch = move("Course handicap", c.chFrom, c.chTo);
  return c.playsFrom === c.chFrom && c.playsTo === c.chTo ? ch : `${ch} · ${move("plays", c.playsFrom, c.playsTo)}`;
}
const are = (n: number) => `${n} ${n === 1 ? "handicap is" : "handicaps are"}`;
export const refreshStatus = (r: HandicapRefresh): string => { const n = outOfDate(r).length;
  return n ? `${are(n)} out of date` : r.same ? (r.changes.length ? `The other ${r.same === 1 ? "handicap matches" : `${r.same} handicaps match`} the club's` : "Every handicap matches the club's") : r.changes.length ? "" : "No player here has a club handicap"; };
export const setForGameStatus = (r: HandicapRefresh): string => { const n = setForGame(r).length; return n ? `${n} ${n === 1 ? "is" : "are"} set for this game` : ""; };
/** a plus handicap is written +1.2 */
export const indexText = (n: number | null | undefined) => (n == null ? "none" : n < 0 ? `+${Math.abs(n).toFixed(1)}` : n.toFixed(1));
/** The line under a player's name in Manage Game, or null when the club says the same. */
export const playerHandicapNote = (c: HandicapChange | undefined): { text: string; late: boolean } | null => (!c ? null : c.setHere ? { text: `Set for this game · club ${indexText(c.to)}`, late: false } : { text: `Club handicap is now ${indexText(c.to)}`, late: true });
