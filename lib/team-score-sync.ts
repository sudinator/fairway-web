import { recordPhoneDiagnostic, diagnosticError } from "./phone-diagnostics";
import type { AltShotScoreDraft } from "./alt-shot-side-scores";

/** 212.209: scramble and alternate shot, one ball per team — the same line the players' cards wait in (lib/game-score-sync). Before,
 *  every tap sent its own request at once and the database kept whichever landed last, so a correction could be undone; and the
 *  first answer deleted the phone's copy of the hole even when it already held the correction.
 *    * one save at a time per team and hole; the next one sends what the hole says THEN, not what was tapped first
 *    * the phone's copy goes only when the answer is for exactly what it holds
 *    * a save that fails stays on the phone and is tried again (reconnect, coming back to the app, every 20 seconds) */
export type TeamHole = Pick<AltShotScoreDraft, "foursomeId" | "side" | "holeIndex">;
/** void: made before a reset — drop it. unreachable: no answer. held: this phone or the game can't save now. refused: never will as it is. */
export type TeamSend = "saved" | "void" | "unreachable" | "held" | { refused: string };
type Deps = {
  /** what this phone holds and the server hasn't confirmed */
  drafts: () => AltShotScoreDraft[];
  /** forget this hole's copy — only if it is still this entry */
  clear: (d: AltShotScoreDraft) => void;
  paused: () => boolean;
  revision: () => void;
  send: (d: AltShotScoreDraft) => Promise<TeamSend>;
  /** entries the phone may not have been able to keep. Shared by every opening of the same game: a room that was left must not hold an
   *  older entry than the one that replaced it, and send it again after the correction (cold review). */
  memory?: Map<string, AltShotScoreDraft>;
};
export const teamHoleKey = (h: TeamHole) => `${h.foursomeId}|${h.side}|${h.holeIndex}`;
export const sameTeamScore = (a: AltShotScoreDraft, b: AltShotScoreDraft) => a.at === b.at && a.strokes === b.strokes && (a.driveKey ?? null) === (b.driveKey ?? null) && (a.scoringVersion ?? 0) === (b.scoringVersion ?? 0);

export function createTeamScoreWriter(deps: Deps) {
  const queues = new Map<string, Promise<boolean>>();
  // A full phone can refuse the copy (212.28); the entry is still sent, from here.
  const memory = deps.memory ?? new Map<string, AltShotScoreDraft>(), refusals = new Map<string, { d: AltShotScoreDraft; why: string }>();
  let deadLine = false;
  const all = () => { const m = new Map(deps.drafts().map((d) => [teamHoleKey(d), d] as const)); for (const [k, d] of memory) if (!(m.get(k) && m.get(k)!.at > d.at)) m.set(k, d); return [...m.values()]; };   // the newer of the two
  const held = (key: string) => all().find((d) => teamHoleKey(d) === key) ?? null;
  const forget = (d: AltShotScoreDraft) => { const k = teamHoleKey(d), m = memory.get(k); if (m && (sameTeamScore(m, d) || m.at <= d.at)) memory.delete(k); refusals.delete(k); deps.clear(d); };
  const write = (hole: TeamHole): Promise<boolean> => {
    const key = teamHoleKey(hole);
    if (deps.paused()) { recordPhoneDiagnostic("sync.held", { phase: "paused", entityId: key }); return Promise.resolve(false); }
    const task = (queues.get(key) ?? Promise.resolve(true)).catch(() => false).then(async () => {
      if (deps.paused()) { recordPhoneDiagnostic("sync.held", { phase: "paused", entityId: key }); return false; }
      const d = held(key);
      if (!d) return true;   // an earlier turn in the line already saved the newest entry
      deps.revision();
      try {
        const answer = await deps.send(d);
        deadLine = answer === "unreachable";
        if (typeof answer === "object") refusals.set(key, { d, why: answer.refused }); else refusals.delete(key);
        if (typeof answer === "object" || answer === "unreachable" || answer === "held") { recordPhoneDiagnostic("sync.failed", { entityId: key }); return false; }
        const now = held(key);
        if (now && sameTeamScore(now, d)) forget(d);
        recordPhoneDiagnostic("sync.confirmed", { entityId: key, pending: held(key) ? 1 : 0 });
        return !held(key);   // a tap made meanwhile is still waiting: its own turn comes next
      } catch (error) {
        deadLine = true;
        recordPhoneDiagnostic("sync.failed", { entityId: key, ...diagnosticError(error) });
        return false;
      } finally { deps.revision(); }
    });
    queues.set(key, task);
    void task.finally(() => { if (queues.get(key) === task) queues.delete(key); });
    return task;
  };
  return {
    get busy() { return queues.size > 0; },
    async idle() { await Promise.allSettled([...queues.values()]); },
    /** remember an entry before it is sent (the caller also saves the phone's copy) */
    hold(d: AltShotScoreDraft) { memory.set(teamHoleKey(d), d); },
    pending: all,
    forget, write,
    /** everything still on the phone, oldest first; true when nothing is left. Stops when nobody answers: the rest would wait as long */
    async flush(): Promise<boolean> {
      let ok = true; deadLine = false;
      for (const d of all().sort((a, b) => a.at - b.at)) { if (!(await write(d))) ok = false; if (deadLine) return false; }
      return ok;
    },
    /** what the server said it will never take as it stands, and why (still on the phone) */
    refused: () => [...refusals.values()].filter((r) => { const now = held(teamHoleKey(r.d)); return !!now && sameTeamScore(now, r.d); }),
    reset() { memory.clear(); refusals.clear(); },
  };
}
