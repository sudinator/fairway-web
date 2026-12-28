/** 212.197 (owner, Dec 27): "Refresh handicaps from the club" — what counts as a change, what starts ticked, what is saved,
 * when it is off, and the reminder on Review. The whole path on a real database is lib/cup-e2e.tsx ("refresh"); that the
 * button can be SEEN on a phone is ci/test-refresh-handicaps-fit.cjs. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { handicapRefresh, refreshBlocked, refreshedRow, refreshStatus, strokesLine } from "./handicap-refresh";
import { RefreshHandicaps } from "@/components/game/refresh-handicaps";
import type { Game, Player } from "./game-types";

const game = { id: "g", game_type: "match", status: "active", course_par: 72, allowance_pct: 100, holes_meta: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), pairings: [], teams: null, foursomes: null } as unknown as Game;
const P = (name: string, idx: number | null, x: object = {}) => ({ id: "row-" + name, user_id: "u-" + name, display_name: name, handicap_index: idx, course_handicap: null, course_handicap_source: "derived", rating: 72, slope: 130, scores: [], is_guest: false, ...x }) as unknown as Player;
const players = [P("Raj", 12), P("Amit", 22.4), P("Sam", 9), P("Vik", 15, { course_handicap: 14, course_handicap_source: "manual" }), P("Bo", 7), P("Guest", 18, { user_id: null, is_guest: true }), P("New", null)];
const club = { "u-Raj": 12.8, "u-Amit": 22.9, "u-Sam": 9, "u-Vik": 16, "u-Bo": null, "u-New": 11 };
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

(async () => {
  const r = handicapRefresh(game, players, club); const of = (n: string) => r.changes.find((c) => c.name === n)!;
  ok(r.changes.map((c) => c.name).join() === "Amit,New,Raj,Vik" && r.same === 1, `only the differences, by name (${r.changes.map((c) => c.name).join()}, same ${r.same})`);
  ok(r.notChecked.map((x) => `${x.name}:${x.why}`).join() === "Bo:no club handicap,Guest:guest", `guests and members with no club handicap are named, never blanked (${JSON.stringify(r.notChecked)})`);
  ok(strokesLine(of("Raj")) === "Course handicap 14 → 15", `the course handicap moves (${strokesLine(of("Raj"))})`);
  ok(strokesLine(of("Amit")) === "Course handicap stays 26" || /→/.test(strokesLine(of("Amit"))), strokesLine(of("Amit")));
  ok(strokesLine(handicapRefresh(game, [P("A", 22.4)], { "u-A": 22.5 }).changes[0]) === "Course handicap stays 26", "a new index that doesn't change strokes says so");
  ok(/^Course handicap 14 → 15 · plays 12 → 13$/.test(strokesLine(handicapRefresh({ ...game, allowance_pct: 85 } as Game, [players[0]], club).changes[0])), `with an allowance it says what they play off (${strokesLine(handicapRefresh({ ...game, allowance_pct: 85 } as Game, [players[0]], club).changes[0])})`);
  ok(of("New").from === null && of("New").chTo === 13, "a player who had no handicap gets one");
  ok(of("Vik").byHand && !of("Raj").byHand, "a course handicap set by hand is flagged");
  ok(handicapRefresh(game, [P("A", 12.0)], { "u-A": 12.0000001 }).same === 1, "a rounding speck is not a change");
  const row = refreshedRow(players[3], 16, game); ok(row.handicap_index === 16 && row.course_handicap === 18 && row.course_handicap_source === "derived", `ticking a hand-set one goes back to the index (${JSON.stringify(row)})`);
  const nine = { ...game, holes_meta: game.holes_meta!.slice(0, 9) } as Game; ok(handicapRefresh(nine, [players[0]], club).changes[0].chTo !== 15, "a nine-hole game shows its nine-hole figure");
  const bands = [{ key: "A", name: "Flight A", hi: 12.4 }, { key: "B", name: "Flight B", hi: null }];
  const fl = handicapRefresh({ ...game, flight_mode: "oneoff", flights: bands } as unknown as Game, [P("A", 12, { flight: "A" })], { "u-A": 12.8 }).changes[0].flight;
  ok(fl?.now === "A" && fl.would === "B", `crossing a flight line is said (${JSON.stringify(fl)})`);
  ok(refreshBlocked(game, players) === null && !!refreshBlocked(game, [P("A", 1, { scores: [null, 4] })]) && !!refreshBlocked({ ...game, status: "ended" } as Game, players) && !!refreshBlocked({ ...game, alt_shot_scoring_started_at: "2026-12-27" } as Game, players), "off once anyone has a score, a one-ball side has started, or the game has ended");
  ok(refreshStatus(r) === "4 handicaps are different from the club's" && refreshStatus({ changes: [], same: 3, notChecked: [] }) === "Every handicap matches the club's", "the status line");

  // the screen
  const saved: { id: string; to: number }[][] = []; let loads = 0;
  const s = renderScreen(<RefreshHandicaps game={game} players={players} clubIndexes={club} onLoad={async () => { loads++; return club; }} onApply={async (x) => { saved.push(x); return true; }} />);
  const q = (sel: string) => document.querySelector<HTMLElement>(sel);
  const press = async (e: HTMLElement | null) => { await act(async () => { e!.click(); }); await flush(); };
  const b = q("[data-refresh-handicaps-button]")!; ok(!!b && b.textContent === "↻ Refresh handicaps from the club" && b.style.width === "100%", "the button is there, full width");
  await press(b); ok(loads === 1 && !!q("[data-refresh-summary]"), "the tap reads the club again and opens the summary");
  const box = (n: string) => q(`[data-handicap-change="${n}"] input`) as HTMLInputElement;
  ok(box("Raj").checked && !box("Vik").checked && (q('[data-handicap-change="Vik"]')!.textContent || "").includes("was set by hand"), "hand-set starts unticked and says why");
  await press(box("Amit")); ok(q("[data-refresh-apply]")!.textContent === "Update 2 handicaps", q("[data-refresh-apply]")!.textContent!);
  ok(saved.length === 0, "nothing saved yet"); await press(q("[data-refresh-apply]"));
  ok(JSON.stringify(saved[0]) === JSON.stringify([{ id: "row-New", to: 11 }, { id: "row-Raj", to: 12.8 }]) && !q("[data-refresh-summary]"), `only the ticked are saved, then it closes (${JSON.stringify(saved)})`); s.unmount();
  const off = renderScreen(<RefreshHandicaps game={game} players={[P("A", 1, { scores: [4] })]} clubIndexes={club} onLoad={async () => club} onApply={async () => true} />);
  ok(!q("[data-refresh-handicaps-button]") && /Scoring has started/.test(q("[data-refresh-off]")?.textContent || ""), "after the first score: no button, and why"); off.unmount();
  const fail = renderScreen(<RefreshHandicaps game={game} players={players} clubIndexes={null} onLoad={async () => null} onApply={async () => true} />);
  await press(q("[data-refresh-handicaps-button]")); ok(!q("[data-refresh-summary]") && !!q("[data-refresh-handicaps-button]"), "a failed read opens nothing"); fail.unmount();
  report("refresh handicaps from the club (212.197)"); process.exit(process.exitCode ?? 0);
})();
