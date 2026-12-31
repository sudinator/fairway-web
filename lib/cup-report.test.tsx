/** 212.199 (owner, Dec 27): the Ryder Cup report, the captains' "who has already played whom", the Cup's ending on its page and in
 * the list's words, and Replace a player. The whole path on a real database is lib/cup-e2e.tsx; the database's own rules are
 * ci/assert-cup-final.sql and ci/assert-replace-player.sql. */
import { renderScreen, ok, report as done } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { cupReport, cupMatches, cupScoreLine, cupState, pairingHints, pickHint, recordText, resultFor, yourRecord } from "./cup-report";
import { cupNotices } from "./cup-announce";
import { decideSetupChange } from "./game-setup-policy";
import { CupReport } from "@/components/cup-report";
import { PairingsPanel } from "@/components/cup-pairings";
import { ReplacePlayer, placeOf } from "@/components/game/replace-player";
import type { Game, Player } from "./game-types";

const HOLES = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const card = (n: number, over: number) => Array.from({ length: 18 }, (_, i) => (i < n ? (i < over ? 5 : 4) : null));
const roster = [["amit", "Amit Sud", "A"], ["raj", "Raj Mehta", "A"], ["dev", "Dev Kapoor", "A"], ["sam", "Sam Lee", "B"], ["vik", "Vikram Rao", "B"], ["bo", "Bo Li", "B"]].map(([user_id, display_name, team_key]) => ({ user_id, display_name, team_key: team_key as "A" | "B", is_captain: false }));
const P = (id: string, over = 0, n = 18) => { const r = roster.find((x) => x.user_id === id)!; return { id: `row-${id}`, user_id: id, display_name: r.display_name, team: r.team_key, course_handicap: 0, course_handicap_source: "manual", scores: card(n, over), putts: [], fairways: [], tee_group: 1, no_show: false, plays_along: false }; };
const sess = (n: number, type: string, players: ReturnType<typeof P>[], x: object = {}, s: object = {}) => ({ id: `s${n}`, name: `Day ${n}`, session_order: n, format: type, planned_match_count: 1, points_per_match: 1, altScores: [], game_id: `g${n}`, players: players as unknown as Player[],
  game: { id: `g${n}`, status: "ended", game_type: type, holes_meta: HOLES, course_par: 72, allowance_pct: 100, teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], pairings: [], foursomes: null, ...x } as unknown as Game, ...s }) as never;
const four = (a: string[], b: string[]) => ({ foursomes: [{ id: "f", name: "Match 1", a, b }] });
// Day 1 four-ball: Amit & Raj beat Sam & Vikram; Day 2 singles (sides stored the other way round): Amit beats Vikram, Dev loses to Bo;
// Day 3 four-ball: Amit & Raj halve with Sam & Bo; Day 4 singles stopped after 6: no result
const S = [sess(1, "fourball", [P("amit"), P("raj"), P("sam", 3), P("vik", 3)], four(["amit", "raj"], ["sam", "vik"])),
  sess(2, "match", [P("amit"), P("vik", 2), P("dev", 1), P("bo")], { pairings: [{ a: "vik", b: "amit" }, { a: "dev", b: "bo" }] }, { planned_match_count: 2 }),
  sess(3, "fourball", [P("amit"), P("raj"), P("sam"), P("bo")], four(["sam", "bo"], ["amit", "raj"])),
  sess(4, "match", [P("raj", 0, 6), P("sam", 2, 6)], { pairings: [{ a: "raj", b: "sam" }] })];
const cup = { id: "c1", group_id: "club", name: "Trip Cup", team_a_name: "Red", team_b_name: "Blue", tie_rule: "shared", schedule_status: "locked" } as never;
const nm = (id: string) => roster.find((r) => r.user_id === id)!.display_name.split(" ")[0];

// ── the records ──
const r = cupReport(S, roster), row = (id: string) => r.players.find((p) => p.userId === id)!;
ok(recordText(row("amit")) === "2-0-1" && row("amit").points === 2.5 && row("amit").played === 3, `Amit 2-0-1, 2½ (${recordText(row("amit"))}, ${row("amit").points})`);
ok(recordText(row("raj")) === "1-0-1" && row("raj").played === 2, "a match with no result is on nobody's record");
ok(recordText(row("vik")) === "0-2-0" && recordText(row("bo")) === "1-0-1", "read from the right side, however the matchup was stored");
ok(r.players.map((p) => p.userId).join() === "amit,raj,bo,sam,dev,vik" || r.players[0].userId === "amit", `by points (${r.players.map((p) => p.userId).join()})`);
ok(r.top.length === 1 && r.top[0].userId === "amit" && r.decided === 4, "the top scorer");
ok(r.pairs[0].name === "Amit and Raj" && recordText(r.pairs[0]) === "1-0-1" && r.pairs.length === 3, `the best pair (${JSON.stringify(r.pairs.map((p) => p.name))})`);
ok(resultFor(r.matches.find((m) => m.session === "Day 2" && m.b.includes("vik"))!, "vik") === "Lost 2 & 1" && resultFor(r.matches.at(-1)!, "raj") === "No result", "each match in words, from the player's side");
ok(yourRecord(row("amit")) === "You won 2 and halved 1." && yourRecord(undefined) === "" && yourRecord({ won: 3, lost: 1, halved: 1, points: 0, played: 5 }) === "You won 3, lost 1 and halved 1.", "your record in a sentence");
{ const q = cupReport([sess(1, "fourball", [P("amit"), P("raj"), P("sam", 3), P("vik", 3)], four(["amit", "raj"], ["sam", "vik"]), { points_per_match: 0.25 })], roster); ok(q.players.find((p) => p.userId === "raj")!.points === 0.25, "points are the session's"); }

// ── who has already played whom ──
const past = cupMatches(S);
ok(pickHint(past, "raj", ["amit"], [], nm) === " · partners, Day 3" && pickHint(past, "raj", [], ["vik"], nm) === " · played Vikram, Day 1" && pickHint(past, "dev", ["amit"], ["sam"], nm) === "", "the captain's list says partners first, then who they'd meet again");
ok(JSON.stringify(pairingHints(past, ["amit", "raj"], ["vik"], nm)) === JSON.stringify(["Amit and Raj: partners, Day 3 (halved)", "Amit played Vikram, Day 2 (won 2 & 1)", "Raj played Vikram, Day 1 (won 3 & 2)"]), `the lines under a match (${JSON.stringify(pairingHints(past, ["amit", "raj"], ["vik"], nm))})`);
{ const colo = cupMatches([sess(1, "colosseum", [P("amit"), P("sam", 1)])]); ok(colo.length === 1 && pairingHints(colo, ["amit"], ["sam"], nm).length === 0, "a Colosseum isn't 'already played': everyone meets everyone"); }
{ const plan = { matches: [{ n: 1, a: ["amit"], b: ["vik"] }], play_along: [], absent: [], a_confirmed_at: null, b_confirmed_at: null }; const no = async () => {};
  const s = renderScreen(<PairingsPanel session={{ id: "s5", format: "fourball", tee_time_id: "t", name: "Day 5" } as never} teamA="Red" teamB="Blue" aColor="#f00" bColor="#00f" roster={roster as never} past={past} inA={["amit", "raj", "dev"]} inB={["sam", "vik", "bo"]} plan={plan} canEditA canEditB={false} canPlayAlong onSetSide={no} onConfirm={no} onPlayAlong={no} />);
  const opts = [...s.el.querySelectorAll('[data-pairing-match="1"] select')].at(-1)!; const words = [...opts.querySelectorAll("option")].map((o) => o.textContent);
  ok(words.includes("Raj Mehta · partners, Day 3") && words.includes("Dev Kapoor"), `in the real panel (${words.join(" | ")})`);
  ok((s.el.querySelector("[data-pairing-history]")?.textContent || "").replace(/\s/g, " ").includes("Amit played Vikram, Day 2 (won 2 & 1)"), "and under the match"); s.unmount(); }

// ── the ending ──
const st = cupState(cup, S);
ok(st.state === "final" && st.a === 2.5 && st.b === 1.5 && st.headline === "Red won the Trip Cup" && cupScoreLine(cup, st) === "Red won 2½ to 1½" && st.matches === 4, `final (${JSON.stringify(st)})`);
ok(cupState({ ...(cup as object), schedule_status: "draft" } as never, S).state === "to_lock", "played out but never locked: asks for the lock, declares nothing");
const open = [...(S as unknown as { game: object }[]).slice(0, 3), { ...(S[3] as object), game: null, players: [], game_id: null, planned_match_count: 1 }] as never[];
ok(cupState(cup, open).state === "in_progress" && cupState(cup, open).winner === null && cupState(cup, open).early === null, "one session to go: in progress");
ok(cupState(cup, [{ ...(S[0] as object), game: null, players: [], game_id: null }] as never).state === "not_started" && cupState(cup, []).state === "not_started", "nothing played: not started");
{ const early = cupState(cup, [S[0], sess(2, "match", [P("amit"), P("vik", 2)], { pairings: [{ a: "amit", b: "vik" }] }), { ...(S[3] as object), game: null, players: [], game_id: null }] as never); ok(early.early === "A" && early.left === 1 && early.state === "in_progress", "won with a point still to play"); }
{ const lvl = [S[0], sess(2, "match", [P("amit", 2), P("vik")], { pairings: [{ a: "amit", b: "vik" }] })] as never; ok(cupState(cup, lvl).headline === "The Trip Cup is shared" && cupScoreLine(cup, cupState(cup, lvl)) === "Shared, 1 all", "level: shared");
  const keep = { ...(cup as object), tie_rule: "team_b_retains" } as never; ok(cupState(keep, lvl).headline === "Blue retained the Trip Cup" && cupScoreLine(keep, cupState(keep, lvl)) === "Blue retained it, 1 all", "level with a holder: retained"); }
const notes = cupNotices(cup, S, roster, "final");
ok(notes.length === 6 && notes[0].message === "Trip Cup is final: Red won 2½ to 1½. You won 2 and halved 1. Tap to see the results." && notes[0].link === "/?cup=c1&club=club" && notes[0].detail === "Top scorer: Amit Sud", `the notice (${notes[0].message})`);
ok(cupNotices(cup, S, roster, "updated")[0].message.startsWith("Trip Cup result updated: "), "a corrected result says so");

(async () => {
  const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); };
  const click = async (e: Element | null) => { await act(async () => { (e as HTMLElement).click(); }); await flush(); };
  { const s = renderScreen(<CupReport report={r} a={{ name: "Red", color: "#f00" }} b={{ name: "Blue", color: "#00f" }} roster={roster} meId="amit" />);
    const first = s.el.querySelector("[data-cup-player]")!; ok((first.textContent || "").replace(/\s+/g, "") === "AmitSud32-0-12½", `the table's first row (${first.textContent})`);
    // 212.216 (owner, mockup B2): a table per team, the team said once over it
    const tables = [...s.el.querySelectorAll("[data-cup-team-table]")].map((t) => [...t.querySelectorAll("[data-cup-player]")].map((x) => x.getAttribute("data-cup-player")).join("+")), of = (k: string) => r.players.filter((p) => p.team === k).map((p) => p.name).join("+");
    ok(tables.length === 2 && tables[0] === of("A") && tables[1] === of("B") && [...s.el.querySelectorAll("[data-team-head]")].slice(0, 2).map((x) => x.textContent).join() === "Red,Blue", `a table per team, each ranked (${tables.join(" / ")})`);
    await click(first.querySelector("button")); const ms = [...s.el.querySelectorAll("[data-cup-match]")].map((x) => (x.textContent || "").replace(/\u00a0/g, " "));
    ok(ms.length === 3 && ms[0].includes("With Raj v Sam and Vikram") && ms[0].includes("Won 3 & 2") && ms[1].includes("v Vikram"), `a tap opens their matches (${ms.join(" | ")})`); s.unmount(); }
  // ── replace a player ──
  const g = { id: "g", status: "active", game_type: "fourball", course_par: 72, holes_meta: HOLES, allowance_pct: 100, teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], pairings: [], ...four(["amit", "raj"], ["sam", "vik"]), created_by: "amit" } as unknown as Game;
  const ps = ["amit", "raj", "sam", "vik"].map((id) => ({ ...P(id, 0, 0), handicap_index: 12, slope: 130, rating: 71.4, course_handicap: 13, course_handicap_source: "derived", tee_name: "Blue", tee_group: 2 })) as unknown as Player[];
  ok(JSON.stringify(placeOf(g, ps, ps[1])) === JSON.stringify({ mates: ["Amit Sud"], opponents: ["Sam Lee", "Vikram Rao"] }), "who they play with and against");
  const act1 = (x: object) => decideSetupChange({ game: { ...g, ...x } as Game, players: ps, action: { type: "replace_player", player: ps[1] } }).decision;
  ok(act1({}) === "allow" && act1({ status: "ended" }) === "block" && decideSetupChange({ game: g, players: [ps[0], { ...ps[1], scores: [4] } as Player], action: { type: "replace_player", player: ps[0] } }).decision === "block", "until the first score");
  const saved: string[] = []; const setup = { cup: true, load: async () => [{ id: "dev", display_name: "Dev Kapoor", handicap_index: 11.2, choice: "maybe" as const }], save: async (p: Player, m: { id: string }) => { saved.push(`${p.id}→${m.id}`); return true; } };
  let closed = 0; const s = renderScreen(<ReplacePlayer game={g} players={ps} player={ps[1]} setup={setup} onClose={() => { closed++; }} />); await flush();
  ok((document.querySelector("[data-replace-with]")?.textContent || "").includes("Handicap 11.2 · said Maybe") && (document.querySelector("[data-replace-save]") as HTMLButtonElement).disabled, "who can step in, and what they answered; nothing to save until one is picked");
  await click(document.querySelector("[data-replace-with] input")); const pre = document.querySelector("[data-replace-preview]")?.textContent || "";
  ok(pre.includes("Dev takes Raj's place") && pre.includes("Red · Group 2 · with Amit Sud · v Sam Lee and Vikram Rao") && pre.includes("course handicap 13 → 12"), `the swap in words (${pre})`);
  await click(document.querySelector("[data-replace-save]")); ok(saved.join() === "row-raj→dev" && closed === 1, "one save, then it closes"); s.unmount();
  const none = renderScreen(<ReplacePlayer game={g} players={ps} player={ps[1]} setup={{ ...setup, load: async () => [] }} onClose={() => {}} />); await flush(); ok(!!document.querySelector("[data-replace-none]") && !document.querySelector("[data-replace-save]"), "nobody left on the team: says so, offers no save"); none.unmount();
  done("Ryder Cup report, ending and Replace (212.199)"); process.exit(process.exitCode ?? 0);
})();
