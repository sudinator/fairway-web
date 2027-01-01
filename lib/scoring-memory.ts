/** Entries not yet confirmed, held in memory for when the phone can't keep a copy (a full storage area). Shared by every opening of a game,
 *  so a room that was left holds nothing older than the one that replaced it. They belong to one member: another account on the same
 *  phone, or a sign-out, starts empty (cold review, 212.209: they would have been sent under the next member's name). */
import type { AltShotScoreDraft } from "./alt-shot-side-scores";
const cards = new Map<string, unknown>(), teams = new Map<string, Map<string, AltShotScoreDraft>>();
let owner = "";
export function clearScoringMemory(): void { cards.clear(); for (const t of teams.values()) t.clear(); }
export function scoringMemory(userId: string, gameId: string): { cards: Map<string, unknown>; team: Map<string, AltShotScoreDraft> } {
  if (owner !== userId) { clearScoringMemory(); owner = userId; }
  let team = teams.get(gameId); if (!team) teams.set(gameId, (team = new Map()));
  return { cards, team };
}
