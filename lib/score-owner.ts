import type { Game, Player } from "./game-types";
/** Is the gross score of this row kept by somebody else (a group's scorer, the game's scorer, or an organizer who took the group over)? This
 *  phone may then write its own stats, never the score. The database's rule: 0248 guard_score_owner. */
export function scoreKeptElsewhere(row: Pick<Player, "tee_group">, players: Pick<Player, "tee_group" | "is_marker" | "user_id">[], game: Game | null, userId: string): boolean {
  if (row.tee_group != null && (game?.organizer_scoring_groups ?? []).includes(row.tee_group)) return (game?.organizer_scoring_holders?.[String(row.tee_group)] ?? game?.created_by) !== userId;   // 212.55; 212.150: the HOLDER (organizer or admin)
  if (row.tee_group != null) {
    const mk = players.find((p) => p.tee_group === row.tee_group && p.is_marker);
    if (mk) return mk.user_id !== userId;
  }
  if (game?.marker_user_id) return game.marker_user_id !== userId;
  return false;
}
/** May this member's phone still send a score for this row? Nobody keeping it isn't enough: the database takes a card from its own player, the
 *  game's organizer, whoever keeps it, or a playing partner of a guest. What was sent and never answered is dropped otherwise; it would be
 *  refused every time and hold up finishing for good (cold review, 212.209). */
export function canSendScore(row: Pick<Player, "tee_group" | "user_id" | "is_guest">, players: Pick<Player, "tee_group" | "is_marker" | "user_id">[], game: Game | null, userId: string): boolean {
  if (scoreKeptElsewhere(row, players, game, userId)) return false;
  const mine = game?.marker_user_id === userId || players.some((p) => p.tee_group === row.tee_group && p.is_marker && p.user_id === userId) || (row.tee_group != null && game?.organizer_scoring_holders?.[String(row.tee_group)] === userId);
  return mine || row.user_id === userId || !!row.is_guest || game?.created_by === userId;
}
