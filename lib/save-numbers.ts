/** 212.209 (owner, Dec 30: "A Scramble score correction can be undone by an earlier save"). Every save of a score carries a number
 *  that only goes up, in the x-bnn-save-seq header (lib/supabase); the database ignores one older than what it already has for the
 *  same card, team hole or round (0268). That also makes it safe to give up on a save that isn't answered and send again: if the
 *  first one turns up later, it changes nothing. */

/** The four ways a score is saved. ci/check_score_saves.cjs keeps them on the two save lines (lib/game-score-sync, lib/team-score-sync). */
export const SCORE_SAVES = ["save_game_score_bundle", "save_scramble_score_fenced", "save_alt_shot_score_fenced", "save_personal_round"] as const;
const URL_OF = new RegExp(`/rpc/(${SCORE_SAVES.join("|")})(\\?|$)`);
export const isScoreSave = (url: string) => URL_OF.test(url);

let last = 0;
const KEY = "bnn-save-number-v1";   // 212.215: kept on the phone, so an app opened again after its clock was set back still counts on from here
const kept = (): number => { try { const n = Number(localStorage.getItem(KEY)); return Number.isSafeInteger(n) && n > 0 ? n : 0; } catch { return 0; } };
const keep = () => { try { localStorage.setItem(KEY, String(last)); } catch { /* a full phone: this run still counts up, and an answer of "late" skips ahead */ } };
/** Later than every number before it on this phone, even if its clock is set back. */
export function nextSaveNumber(now = Date.now()): number { last = Math.max(last + 1, kept() + 1, now); keep(); return last; }
/** The database called the newest save "late": this phone's count fell behind. Go well past anything it can have sent, then send again. */
export function skipSaveNumbersAhead(now = Date.now()): void { last = Math.max(last, kept(), now) + 366 * 86400000; keep(); }

/** 212.216: "Correct scores" is on in the open game. A club admin's save to a finished game counts only while it is (0272), so scores a phone kept while it
 *  was offline can't change a finished result by themselves. */
let correcting = false;
export const setCorrecting = (on: boolean) => { correcting = on; };
export const isCorrecting = () => correcting;

/** How long an unanswered save may hold up the ones behind it. */
export const SAVE_WAIT_MS = 25000;
