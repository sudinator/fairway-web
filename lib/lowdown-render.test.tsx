/** 212.141 — the Lowdown on screen: the team leaderboard and a team's card (who counted, who sat out), the round robin,
 *  the Results tab's two sections, the Create / Setup settings (allowance follows), the team builder's line-up (sit-out
 *  holes), the scorecard's sit-out cell, the recap body. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { act } from "react";
import { LowdownView, LowdownResults } from "@/components/game/lowdown-view";
import { LowdownSettings, lowdownAllowanceNote } from "@/components/game/lowdown-settings";
import { ScrambleTeamsBuilder } from "@/components/game/scramble-teams-builder";
import { RecapBody } from "@/components/game/recap-body";
import { buildRecap } from "@/lib/game-recap";
import { recapEmailHtml } from "@/lib/recap-email";
import type { Game, Player } from "@/lib/game-types";

const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const par = Array(18).fill(4) as number[];
const mk = (id: string, name: string, ch: number, scores: (number | null)[], group: number) =>
  ({ id, user_id: `u-${id}`, display_name: name, course_handicap: ch, course_handicap_source: "manual", scores, tee_group: group, team: null, no_show: false, putts: [], fairways: [] } as unknown as Player);
// Team 1: Amit, Raj, Dev (three); Team 2: Sam, Bo (two) — uneven, best 2, the rotation on
const players = [
  mk("a", "Amit Sud", 0, [3, ...par.slice(1)], 1), mk("b", "Raj Mehta", 0, par, 1), mk("c", "Dev Kapoor", 0, par, 1),
  mk("d", "Sam Lee", 0, [5, ...par.slice(1)], 2), mk("e", "Bo Li", 0, par, 2),
];
const teams = [{ id: "t1", name: "Team 1", a: ["u-a", "u-b", "u-c"], b: [] }, { id: "t2", name: "Team 2", a: ["u-d", "u-e"], b: [] }];
const game = (extra: Record<string, unknown> = {}) => ({ id: "g", code: "141001", name: "Lowdown", course: "C", game_type: "lowdown", holes_meta: holes, course_par: 72, status: "active",
  allowance_pct: 90, pairings: [], teams: null, foursomes: teams, lowdown_count: 2, lowdown_mode: "stroke", lowdown_rotation: true, lowdown_team_size: 3, created_by: "u-a", ...extra } as unknown as Game);
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const click = (el: Element | null | undefined) => act(async () => { el?.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

async function main() {
  // ── the leaderboard ──
  const r = renderScreen(<LowdownView game={game()} players={players} user={{ id: "u-a" }} />);
  await tick();
  const el = r.el;
  ok(!!el.querySelector("[data-lowdown-board]") && el.querySelectorAll("[data-lowdown-row]").length === 2, "one row per team");
  ok((el.textContent || "").includes("LOWDOWN · ALL 2 COUNT · NET"), `the eyebrow names the format (${(el.textContent || "").slice(0, 60)})`);
  // hole 1: Team 1 — Amit sits out (rotation, line-up order) so his birdie doesn't count: Raj 4 + Dev 4 = E; Team 2: 5 + 4 = +1
  const rows = Array.from(el.querySelectorAll("[data-lowdown-row]"));
  ok((rows[0]?.textContent || "").includes("Sud/Mehta/Kapoor") && (rows[0]?.textContent || "").includes("E"), `Sud/Mehta/Kapoor (Team 1, named after its players — 212.143) leads at E (${rows[0]?.textContent})`);
  ok((rows[1]?.textContent || "").includes("+1"), `Team 2 at +1 (${rows[1]?.textContent})`);
  ok(el.querySelector("[data-lowdown-board]")?.getAttribute("style")?.includes("table-layout: fixed") === true, "the board is a fixed-layout table (fits the phone)");
  // tap Team 1 → its card: hole 1 shows Amit "out", Raj and Dev counted
  await click(rows[0]);
  const card = el.querySelector("[data-lowdown-team-card]");
  ok(!!card, "tapping a team opens its card");
  const h1 = card?.querySelector("[data-lowdown-hole='1']");
  const cells = Array.from(h1?.querySelectorAll("[data-lowdown-cell]") ?? []).map((c) => c.getAttribute("data-lowdown-cell"));
  ok(JSON.stringify(cells) === JSON.stringify(["out", "counted", "counted"]), `hole 1: Amit sits out, Raj and Dev count (${cells})`);
  const h2 = Array.from(card?.querySelector("[data-lowdown-hole='2']")?.querySelectorAll("[data-lowdown-cell]") ?? []).map((c) => c.getAttribute("data-lowdown-cell"));
  ok(JSON.stringify(h2) === JSON.stringify(["counted", "out", "counted"]), `hole 2: Raj sits out (${h2})`);
  // 212.142: the counted scores carry the green highlight (not bold + underline)
  const countedCell = card?.querySelector("[data-lowdown-hole='1'] [data-lowdown-cell='counted'] [data-counted]") as HTMLElement | null;
  ok(!!countedCell && /214, 237, 217|#D6EDD9/i.test(countedCell.style.background) && !(card?.innerHTML || "").includes("underline"), "a counted score sits in the green highlight; no underline");
  await click(Array.from(card?.querySelectorAll("button") ?? []).find((b) => (b.textContent || "").includes("Lowdown")));
  ok(!!el.querySelector("[data-lowdown-board]"), "back to the leaderboard");

  // ── 212.142: three teams saved in match play read as one leaderboard (the round robin is retired) ──
  const three = [...teams, { id: "t3", name: "Team 3", a: ["u-f", "u-g"], b: [] }];
  const more = [...players, mk("f", "Kai Ito", 0, par, 3), mk("g", "Lee Ho", 0, par, 3)];
  const r3 = renderScreen(<LowdownView game={game({ lowdown_mode: "match", foursomes: three, lowdown_count: 1 })} players={more} user={{ id: "u-a" }} />);
  await tick();
  ok(!r3.el.querySelector("[data-lowdown-table]") && r3.el.querySelectorAll("[data-lowdown-row]").length === 3, "three teams in match play: one leaderboard, no round robin");

  // ── 212.142: a Ryder Cup Lowdown at 3 v 3 — each team its own group, so one can be ahead: "Reds thru 9 · Blues thru 8" ──
  const reds = [mk("r1", "Ann Red", 0, par.slice(0, 9).concat(Array(9).fill(null)), 1), mk("r2", "Ben Red", 0, par.slice(0, 9).concat(Array(9).fill(null)), 1), mk("r3", "Cal Red", 0, par.slice(0, 9).concat(Array(9).fill(null)), 1)];
  const blues = [mk("b1", "Dee Blue", 0, par.slice(0, 8).concat(Array(10).fill(null)), 2), mk("b2", "Eve Blue", 0, par.slice(0, 8).concat(Array(10).fill(null)), 2), mk("b3", "Fay Blue", 0, par.slice(0, 8).concat(Array(10).fill(null)), 2)];
  const cupGame = game({ teams: [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }], lowdown_mode: "match", lowdown_team_size: 3, foursomes: [{ id: "m1", name: "Match 1", a: ["u-r1", "u-r2", "u-r3"], b: ["u-b1", "u-b2", "u-b3"] }] });
  const rc = renderScreen(<LowdownView game={cupGame} players={[...reds, ...blues]} user={{ id: "u-r1" }} />);
  await tick();
  ok((rc.el.querySelector("[data-lowdown-match-thru]")?.textContent || "") === "Reds thru 9 · Blues thru 8", `each team's own progress (${rc.el.querySelector("[data-lowdown-match-thru]")?.textContent})`);

  // ── 212.142: the recap's "who counted" — credits, the ★, every hole; none when every score counts ──
  {
    const ended = game({ status: "ended", lowdown_count: 1, lowdown_rotation: false });
    const rc = buildRecap(ended, players, []);
    const cr = rc.sections.lowdown?.credits ?? [];
    ok(cr.length >= 1 && cr.some((t) => t.members.some((m) => m.star)), `best 1: who counted, with a ★ (${JSON.stringify(cr.map((t) => t.members.map((m) => m.line)))})`);
    const body = renderScreen(<RecapBody game={ended} recap={rc} mode="app" />);
    await tick();
    ok(!!body.el.querySelector("[data-recap-every-hole]") && !!body.el.querySelector("[data-recap-every-hole] [data-counted]"), "Show every hole: the counted nets highlighted green");
    const share = renderScreen(<RecapBody game={ended} recap={rc} mode="share" />);
    await tick();
    ok(!!share.el.querySelector("[data-recap-lowdown-star]") && !share.el.querySelector("[data-recap-credit]"), "the share image keeps only the ★ line");
    // 212.143: the share image's ★ line names a team of 3+ short ("Sud +2"); the recap email carries the ★ line too
    ok(/★ .+ carried Sud \+2/.test(share.el.querySelector("[data-recap-lowdown-star]")?.textContent || ""), `★ line: the team short (${share.el.querySelector("[data-recap-lowdown-star]")?.textContent})`);
    ok(recapEmailHtml(rc).replace(/<span style="white-space:nowrap">|<\/span>|<wbr>/g, "").includes("carried Sud/Mehta/Kapoor"), "the recap email carries the ★ line");
    const all = buildRecap(game({ status: "ended", lowdown_count: 2, lowdown_rotation: false, foursomes: [{ id: "t2", name: "Team 2", a: ["u-d", "u-e"], b: [] }] }), players, []);
    ok((all.sections.lowdown?.credits ?? []).length === 0, "all 2 count: nothing to credit, no ★ for everyone");
  }

  // ── the Results tab: 1 · the teams above 2 · the individual scores ──
  const res = renderScreen(<LowdownResults game={game()} players={players} user={{ id: "u-a" }} />);
  await tick();
  const s1 = res.el.querySelector("[data-results-section='1']"), s2 = res.el.querySelector("[data-results-section='2']");
  ok(!!s1 && !!s2 && !!(s1.compareDocumentPosition(s2) & 4), "two sections, the teams first");
  ok((s1?.textContent || "").includes("TEAMS · STROKE PLAY") && !!s1?.querySelector("[data-lowdown-board]"), "section 1: the team leaderboard");
  ok((s2?.textContent || "").includes("Individual scores") && s2?.querySelectorAll("[data-lb-row]").length === 5, "section 2: every player's own card");

  // ── the settings (Create's Format step and Setup → Format) ──
  const patches: unknown[] = [];
  const st = renderScreen(<LowdownSettings value={{ teamSize: 3, count: 2, rotation: true }} mode="stroke" allowancePct={90} onChange={(p) => patches.push(p)} />);
  await tick();
  ok((st.el.querySelector("[data-lowdown-allowance]")?.textContent || "").includes("90%") && (st.el.textContent || "").includes("BNN default"), "best 2 of 3: 90%, the BNN default");
  await click(st.el.querySelector("[data-lowdown-count='1']"));
  await click(st.el.querySelector("[data-lowdown-size='4']"));
  await click(st.el.querySelector("[data-lowdown-rotation='off']"));
  ok(JSON.stringify(patches) === JSON.stringify([{ count: 1 }, { teamSize: 4, count: 2 }, { rotation: false }]), `the buttons send their changes (${JSON.stringify(patches)})`);
  ok(lowdownAllowanceNote(2, 4, "stroke", 85).includes("USGA") && lowdownAllowanceNote(1, 2, "match", 90).includes("four-ball match play"), "the allowance note names its source");
  ok(lowdownAllowanceNote(2, 3, "stroke", 100).includes("changed from 90%"), "an override says so");
  const cup = renderScreen(<LowdownSettings value={{ teamSize: 2, count: 1, rotation: true }} mode="match" allowancePct={90} cupSize={2} onChange={() => {}} />);
  await tick();
  ok((cup.el.textContent || "").includes("RYDER CUP · 2 V 2") && !cup.el.querySelector("[data-lowdown-size]") && !cup.el.querySelector("[data-lowdown-rotation]"), "a Cup session: the size is the session's, no rotation");

  // ── the team builder: the Lowdown's line-up shows each player's sit-out holes, no team handicap ──
  const b = renderScreen(<ScrambleTeamsBuilder game={game()} players={players} readOnly={true} onSave={() => {}} />);
  await tick();
  ok(!!b.el.querySelector("[data-lowdown-teams-head]") && !b.el.querySelector("[data-scramble-method]"), "the Lowdown's own heading, not the scramble's handicap method");
  const sits = Array.from(b.el.querySelectorAll("[data-lowdown-sits]")).map((x) => x.textContent);
  ok(sits.length === 3 && (sits[0] || "").startsWith("sits out 1, 4, 7"), `each of the three shows their holes off (${sits[0]})`);
  ok(!(b.el.textContent || "").includes("Team handicap"), "no team handicap in a Lowdown");

  // ── the recap ──
  const ended = game({ status: "ended" });
  const recap = buildRecap(ended, players, []);
  ok(recap.headline === "Sud/Mehta/Kapoor won the Lowdown at E net (All 2 count)", `the recap headline (got ${recap.headline})`);
  const rb = renderScreen(<RecapBody recap={recap} game={ended} mode="app" />);
  await tick();
  ok(!!rb.el.querySelector("[data-recap-lowdown]") && rb.el.querySelectorAll("[data-recap-lowdown-row]").length === 2, "the recap shows the Lowdown's leaderboard");
  ok((rb.el.textContent || "").includes("LOWDOWN · ALL 2 COUNT"), "headed with the format");
  report("lowdown render");
}
main().catch((e) => { console.error(e); process.exit(1); });
