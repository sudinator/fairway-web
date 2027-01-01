"use client";
// 212.199 (owner, Dec 27: "i like the idea a lot … ofcourse this is only as long as the round hasnt started"): someone drops out,
// someone else steps in — into the same team, match, group and tee, on their own handicap. One save (replace_game_player, 0265).
import React, { useEffect, useState } from "react";
import { C } from "@/lib/golf";
import { btn, BottomSheet } from "@/components/ui";
import { pkey, courseHandicapOf } from "@/lib/game-shape";
import { playerLookup } from "@/lib/game-results";
import { shortNamer } from "@/lib/short-names";
import { groupTime, useGroupTimes } from "@/components/game/group-times";
import type { Game, Player } from "@/lib/game-types";

export type ReplaceCandidate = { id: string; display_name: string; handicap_index: number | null; choice: "in" | "maybe" | "out" | null };
export type ReplaceSetup = { load: (p: Player) => Promise<ReplaceCandidate[] | null>; save: (p: Player, m: ReplaceCandidate) => Promise<boolean>; cup: boolean };

/** Everyone a player faces in the matchups, and who they play with. */
export function placeOf(game: Game, players: Player[], p: Player): { mates: string[]; opponents: string[] } {
  const of = playerLookup(players), k = pkey(p), nm = (x: string) => of(x)?.display_name ?? "?";
  const vs = (game.pairings || []).flatMap((pr) => (pr.a === k ? [pr.b] : pr.b === k ? [pr.a] : [])).map(nm);
  const f = (game.foursomes || []).find((x) => x.a.includes(k) || x.b.includes(k)); if (!f) return { mates: [], opponents: vs };
  const mine = f.a.includes(k) ? f.a : f.b, theirs = f.a.includes(k) ? f.b : f.a;
  return { mates: mine.filter((x) => x !== k).map(nm), opponents: [...vs, ...theirs.map(nm)] };
}
const said = { in: "said In", maybe: "said Maybe", out: "said Out" } as const;

export function ReplacePlayer({ game, players, player, setup, onClose }: { game: Game; players: Player[]; player: Player; setup: ReplaceSetup; onClose: () => void }) {
  const [list, setList] = useState<ReplaceCandidate[] | null | undefined>(undefined);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const times = useGroupTimes();
  useEffect(() => { let off = false; void setup.load(player).then((x) => { if (!off) setList(x); }); return () => { off = true; }; }, [player.id]);
  const team = (game.teams || []).find((t) => t.key === player.team)?.name, chosen = list?.find((x) => x.id === pick) ?? null, place = placeOf(game, players, player);
  const short = shortNamer([...players, ...(chosen ? [chosen] : [])]), first = (p: { display_name: string }) => short(p, p.display_name);
  const was = courseHandicapOf(player, game.course_par, game.holes_meta?.length);
  const now = chosen?.handicap_index != null && player.slope != null && player.rating != null && game.course_par != null ? courseHandicapOf({ ...player, handicap_index: chosen.handicap_index, course_handicap: null, course_handicap_source: "derived" }, game.course_par, game.holes_meta?.length) : null;
  const time = groupTime(times, player.tee_group);
  return (
    <BottomSheet dismissOnBackdrop={false} maxWidth={440} bodyStyle={{ paddingTop: 0, paddingBottom: 0 }} onClose={() => { if (!busy) onClose(); }}
      header={<div style={{ padding: "13px 16px", marginRight: 32, color: C.cream, fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 700, overflowWrap: "anywhere" }}>Replace {player.display_name}</div>}>
      <div data-replace-player>
        <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.45 }}>{setup.cup ? `${team ?? "Team"} players who aren't in this round` : "Club members who aren't in this game"}</div>
        {list === undefined ? <div style={{ color: C.sage, fontSize: 13, padding: "8px 0" }}>Loading…</div>
          : list === null ? <div style={{ color: C.overRedDark, fontSize: 13, padding: "8px 0" }}>Couldn&apos;t load the players. Close this and try again.</div>
          : !list.length ? <div data-replace-none style={{ color: C.cream, fontSize: 13, padding: "8px 0", lineHeight: 1.45 }}>{setup.cup ? `Everyone on ${team ?? "this team"} is already playing. You can use Plays along or No-show instead.` : "Every member is already in this game."}</div>
          : list.map((x) => (
            <label key={x.id} data-replace-with={x.display_name} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, padding: "8px 0", marginTop: 6, borderTop: `1px solid ${C.borderGreen}`, cursor: "pointer" }}>
              <input type="radio" name="replace-with" checked={pick === x.id} disabled={busy} onChange={() => setPick(x.id)} style={{ width: 20, height: 20, flex: "none", accentColor: "#D8B24A" }} />
              <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", color: C.cream, fontSize: 15, fontWeight: 700, overflowWrap: "anywhere" }}>{x.display_name}</span>
                <span style={{ color: C.sage, fontSize: 12 }}>{[x.handicap_index == null ? "No handicap yet" : `Handicap ${x.handicap_index.toFixed(1)}`, x.choice ? said[x.choice] : null].filter(Boolean).join(" · ")}</span></span>
            </label>))}
        <div style={{ position: "sticky", bottom: 0, background: C.greenLight, padding: "8px 0", marginTop: 10, borderTop: `1px solid ${C.borderGreen}` }}>
          {chosen ? <div data-replace-preview style={{ color: C.cream, fontSize: 13, lineHeight: 1.5, marginBottom: 8 }}>
            <b style={{ color: "#E4CF86" }}>{first(chosen)} takes {first(player)}&apos;s place</b><br />
            {[team, player.tee_group != null ? `Group ${player.tee_group}${time ? `, ${time}` : ""}` : null, place.mates.length ? `with ${place.mates.join(" and ")}` : null, place.opponents.length ? `v ${place.opponents.join(" and ")}` : null].filter(Boolean).join(" · ") || "Same place in the game"}<br />
            {[player.tee_name ? `${player.tee_name} tees` : null, `course handicap ${was ?? "—"} → ${now ?? "not set"}`].filter(Boolean).join(" · ")}
          </div> : null}
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" disabled={busy} onClick={onClose} style={{ ...btn(false), flex: 1, minHeight: 44 }}>{list && !list.length ? "Close" : "Cancel"}</button>
            {list?.length ? <button type="button" data-replace-save disabled={busy || !chosen} onClick={async () => { if (!chosen) return; setBusy(true); try { if (await setup.save(player, chosen)) onClose(); } finally { setBusy(false); } }}
              style={{ ...btn(true), flex: 1.6, minHeight: 44, opacity: chosen ? 1 : 0.6 }}>{busy ? "Saving…" : chosen ? `Replace with ${first(chosen)}` : "Pick a player"}</button> : null}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
