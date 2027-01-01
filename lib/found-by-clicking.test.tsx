/** 212.221: what clicking through the whole app found on Jan 1, 2027 (bugs/click-through-errors-jan-1.md). */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { bringMyHandicap } from "@/lib/join-game";
import { loadContestLines } from "@/lib/contests";
import { CrashPage } from "@/components/crash-page";
import { AccountUnavailable } from "@/components/account-gate";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// a stand-in for the three requests joining makes: my profile, the game's players, my own row
const db = (o: { index: number | null; rows: any[]; fail?: "profiles" | "read" | "save" }) => { const saved: any[] = [];
  return { saved, from: (t: string) => ({
    select: () => ({ eq: () => t === "profiles"
      ? { maybeSingle: async () => (o.fail === "profiles" ? { data: null, error: { message: "no" } } : { data: { handicap_index: o.index }, error: null }) }
      : Promise.resolve(o.fail === "read" ? { data: null, error: { message: "no" } } : { data: o.rows, error: null }) }),
    update: (patch: any) => ({ eq: async (_: string, id: string) => { if (o.fail === "save") return { data: null, error: { message: "no" }, count: 0 }; saved.push([id, patch]); return { data: null, error: null, count: 1 }; } }),
  }) }; };
const game = { id: "g", created_by: "org", course_par: 72 }, me = { id: "r9", user_id: "me", rating: null, slope: null, tee_name: null, course_handicap: null };
const other = { id: "r1", user_id: "x", rating: 74, slope: 140, tee_name: "Black", course_handicap: 12 }, org = { id: "r2", user_id: "org", rating: 71, slope: 126, tee_name: "Blue", course_handicap: 10 };

(async () => {
  const a = db({ index: 9, rows: [other, org, me] });
  // 9 x 126 / 113 + 71 - 72 = 9.04
  ok((await bringMyHandicap(a, game, "me")) === true && JSON.stringify(a.saved) === JSON.stringify([["r9", { handicap_index: 9, rating: 71, slope: 126, tee_name: "Blue", course_handicap: 9 }]]), "joining: the organizer's tee, my own handicap, 9 strokes: " + JSON.stringify(a.saved));
  const b = db({ index: 9, rows: [other, me] }); await bringMyHandicap(b, game, "me");
  ok(b.saved[0]?.[1].tee_name === "Black", "the organizer isn't playing: another player's tee");
  const c = db({ index: null, rows: [org, me] });
  ok((await bringMyHandicap(c, game, "me")) === false && c.saved[0]?.[1].course_handicap === null && c.saved[0]?.[1].tee_name === "Blue", "no handicap in BNN: the tee only, and the game asks for it");
  const d = db({ index: 9, rows: [org, { ...me, course_handicap: 4 }] });
  ok((await bringMyHandicap(d, game, "me")) === false && !d.saved.length, "a handicap already there is never changed");
  for (const fail of ["profiles", "read", "save"] as const) { const e = db({ index: 9, rows: [org, me], fail }); ok((await bringMyHandicap(e, game, "me")) === false, `${fail} fails: joined all the same, and the game asks for a handicap`); }

  const t = (el: HTMLElement) => (el.textContent || "").replace(/\s+/g, " ");
  const r = renderScreen(<AccountUnavailable reason="removed" />);
  ok(/can't be used/.test(t(r.el)) && !/your rounds and clubs are there/.test(t(r.el)), "a rejected stranger isn't told his rounds are waiting under another account"); r.unmount();
  const m = renderScreen(<AccountUnavailable reason="merged" />); ok(/your rounds and clubs are there/.test(t(m.el)), "a merged account still is"); m.unmount();

  const p = renderScreen(<CrashPage error={{ message: "Cannot read properties of undefined (reading 'map')" }} path="/" />);
  ok(/stopped working/.test(t(p.el)) && /Reload/.test(t(p.el)) && /Go to Home/.test(t(p.el)) && /reading 'map'/.test(t(p.el)) && !!p.el.querySelector(".live-scroll"), "a screen that breaks: BNN's own page, with a way out and the reason"); p.unmount();
  const q = renderScreen(<CrashPage path="/live/abc" />); ok(/Reload/.test(t(q.el)) && !/Go to Home/.test(t(q.el)), "on a public page there is no Home to go to"); q.unmount();
  // a side contest: somebody who plays along wins nothing, in the recap and e-mail too; a name two guests share still counts for the one who plays
  const along = { user_id: "u3", display_name: "Raj", plays_along: true }, E = (id: string, player_id: string | null, player_name: string, value: number) => ({ id, contest_id: "c1", hole: 3, player_id, player_name, value, voided: false });
  const store: Record<string, any[]> = { game_contests: [{ id: "c1", label: "Closest", kind: "ctp", holes: [3], unit: "ft_in", better: "low" }], game_contest_entries: [E("1", "u3", "Raj", 10), E("2", null, "Gil", 20), E("3", null, "Gus", 30)],
    game_players: [along, { user_id: null, display_name: "Gil ", plays_along: true }, { user_id: null, display_name: "Gus", plays_along: true }, { user_id: null, display_name: "Gus" }] };
  const lines = await loadContestLines({ from: (t: string) => ({ select: () => ({ eq: async () => ({ data: store[t], error: null }), in: async () => ({ data: store[t], error: null }) }) }) }, "g");
  ok(lines.length === 1 && lines[0].name === "Gus", "the recap's winner is somebody in the game: " + JSON.stringify(lines));
  report("found by clicking");
})();
