/** 212.209 (owner, Dec 30: "A Scramble score correction can be undone by an earlier save"). Every save of a score carries a number
 *  that only goes up, in the x-bnn-save-seq header (lib/supabase); the database ignores one older than what it already has for the
 *  same card, team hole or round (0268). That also makes it safe to give up on a save that isn't answered and send again: if the
 *  first one turns up later, it changes nothing. */

/** The four ways a score is saved. ci/check_score_saves.cjs keeps them on the two save lines (lib/game-score-sync, lib/team-score-sync). */
export const SCORE_SAVES = ["save_game_score_bundle", "save_scramble_score_fenced", "save_alt_shot_score_fenced", "save_personal_round"] as const;
const URL_OF = new RegExp(`/rpc/(${SCORE_SAVES.join("|")})(\\?|$)`);
export const isScoreSave = (url: string) => URL_OF.test(url);

let last = 0;
/** Later than every number before it, even if the phone's clock is set back; starts from the clock so a relaunch carries on upward. */
export function nextSaveNumber(now = Date.now()): number { last = Math.max(last + 1, now); return last; }

/** How long an unanswered save may hold up the ones behind it. */
export const SAVE_WAIT_MS = 25000;
