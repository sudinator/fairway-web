"use client";
// 212.198 (owner, Dec 27): ending a game before every match is over — how each unfinished match will count, on the
// end-game sheet, before anything is saved. The rule is lib/golf matchCloseoutStatus; the list is lib/game-matches.
import { C } from "@/lib/golf";
import { earlyEndMatches } from "@/lib/game-matches";
import { playerLookup } from "@/lib/game-results";
import { shortNamer } from "@/lib/short-names";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import type { Game, Player } from "@/lib/game-types";

const SHOWN = 8;   // a 5 v 4 Colosseum has twenty matches
export function EarlyEndMatches({ game, players, altShotScores }: { game: Game; players: Player[]; altShotScores: AltShotScoreRow[] }) {
  const early = earlyEndMatches(game, players, altShotScores);
  if (!early.length) return null;
  const of = playerLookup(players), short = shortNamer(players), names = (ks: string[]) => ks.map((k) => short(of(k), "?")).join(" & ");
  // no result first: that is the one an organizer may want to go back and finish
  const list = [...early.filter((m) => m.status.noResult), ...early.filter((m) => !m.status.noResult)];
  return (
    <div data-early-end style={{ marginTop: 12 }}>
      <div style={{ color: C.cream, fontSize: 14, fontWeight: 700 }}>If you end it now, the unfinished matches count like this:</div>
      {list.slice(0, SHOWN).map((m) => {
        const st = m.status, n = st.noResult ? st.holesPlayed ?? 0 : st.thru;
        return (
          <div key={m.key} data-early-match style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderTop: `1px solid ${C.borderGreen}`, marginTop: 6 }}>
            <span style={{ flex: 1, minWidth: 0, color: C.cream, fontSize: 13, overflowWrap: "anywhere" }}>{names(m.a)} v {names(m.b)}
              <span style={{ display: "block", color: C.sage, fontSize: 12 }}>{n ? `Stopped after ${n} hole${n === 1 ? "" : "s"}${st.noResult ? ", 9 needed" : ""}` : "Not played"}</span></span>
            <span style={{ color: st.noResult ? "#E4CF86" : C.cream, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>{st.noResult ? "No result" : st.lead === 0 ? "Halved" : `${names(st.lead > 0 ? m.a : m.b)} ${st.result.replace("UP", "up")}`}</span>
          </div>
        );
      })}
      {list.length > SHOWN ? <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>…and {list.length - SHOWN} more</div> : null}
    </div>
  );
}
