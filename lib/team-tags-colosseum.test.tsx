/** 212.195 (owner, Dec 27) — an UNEVEN Colosseum from the session form and the tee time through to the Cup's points, and
 * the team after each name where the screen-driven test doesn't reach (a club Lowdown, Manage Game's Groups). */
import { renderScreen, ok, report } from "./screen-harness";
class InertSocket { readyState = 3; onopen: unknown = null; onclose: unknown = null; onerror: unknown = null; onmessage: unknown = null; send() {} close() {} addEventListener() {} removeEventListener() {} }
(globalThis as { WebSocket: unknown }).WebSocket = InertSocket;
import * as React from "react";
import { act } from "react";
import { TeeTimes } from "@/components/tee-times";
import { Competitions } from "@/components/competitions";
import { GroupsBuilder } from "@/components/game/scorecard-views";
import { cupColosseumSides, cupColosseumSidesLabel } from "@/lib/colosseum";
import { cupSessionHint, plannedMatchesLine } from "@/lib/one-step-create";
import { scoreCompetitionGame } from "@/lib/competition";
import type { Game, GameSeed, Player } from "@/lib/game-types";

const flush = async (n = 6) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const uid = (i: number) => `00000000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`;
const NAMES = ["Amit Sud", "Raj Mehta", "Nihar Shah", "Karan Patel", "Sam Lee", "Vikram Rao", "Bo Li", "Lex Rivera", "Dev Kapoor"];
const CLUB = "00000000-0000-0000-0000-00000000c1b0";
const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const teams = [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }];

// ── the rules ──
const label = (n: number, a?: number, b?: number) => cupColosseumSidesLabel(cupColosseumSides(n, a, b));
ok(label(36) === "6 a side" && label(20) === "5 v 4" && label(20, 4, 5) === "4 v 5" && label(16, 8, 2) === "8 v 2" && label(7) === "7 v 1", `a Colosseum's matches read back as its sides (${label(36)}, ${label(20)}, ${label(20, 4, 5)}, ${label(16, 8, 2)}, ${label(7)})`);
const sides = (a: number, b: number) => [...Array(a).fill("A"), ...Array(b).fill("B")] as string[];
const h = (f: Parameters<typeof cupSessionHint>[0], a: number, b: number) => cupSessionHint(f, 2, sides(a, b), "Red", "Blue");
ok(h("colosseum", 5, 4).ok && h("colosseum", 5, 4).text.includes("20 matches"), "Colosseum 5 v 4: fine, 20 matches");
ok(!h("colosseum", 5, 0).ok, "Colosseum with an empty side: not fine");
ok(h("match", 3, 2).ok && h("match", 3, 2).text.includes("one Blue player can play two matches"), `singles 3 v 2: says both ways to play it (${h("match", 3, 2).text})`);
ok(!h("match", 5, 2).ok, "singles 5 v 2 is more than one player out");
ok(h("fourball", 4, 3).ok && h("fourball", 4, 3).text.includes("2 v 1"), `four-ball 4 v 3: one group 2 v 1 (${h("fourball", 4, 3).text})`);
ok(!h("alt_shot", 5, 4).ok && h("alt_shot", 5, 4).text.includes("playing along"), "alternate shot 5 v 4: names playing along as the way out");
ok(plannedMatchesLine(16, 20, [], { each: 0.25, cupTotal: 10 }).value.includes("The Cup goes from 10 to 11 points."), "more matches than planned: told, with the Cup's new total");

// ── the Cup engine: 5 v 4 is 20 matches ──
{
  const players = NAMES.map((n, i) => ({ id: `p${i}`, user_id: uid(i + 1), display_name: n, team: i < 5 ? "A" : "B", course_handicap: 0, course_handicap_source: "manual", scores: Array(18).fill(i < 5 ? 4 : 5) })) as unknown as Player[];
  const sc = scoreCompetitionGame({ id: "g", game_type: "colosseum", teams, holes_meta: holes, course_par: 72, allowance_pct: 100, pairings: [], foursomes: null } as unknown as Game, players, [], 0.25);
  ok(sc.matchCount === 20 && sc.projectedA === 5 && sc.projectedB === 0, `5 v 4 scores 20 matches at ¼ — Red 5–0 (got ${sc.matchCount}, ${sc.projectedA}–${sc.projectedB})`);
}

(async () => {
  const roster = NAMES.map((n, i) => ({ competition_id: "cup-1", user_id: uid(i + 1), team_key: i < 5 ? "A" : "B", display_name: n, is_captain: false }));
  const competition = { id: "cup-1", group_id: CLUB, name: "Trip Cup", team_a_name: "Red", team_b_name: "Blue", status: "active", created_by: uid(1), start_date: "2099-01-15", schedule_status: "draft", schedule_revision: 0, tie_rule: "shared" };
  const session = { id: "sess-1", competition_id: "cup-1", name: "Day 1", format: "colosseum", session_order: 1, play_date: "2099-01-15", points_per_match: 0.25, planned_match_count: 20, game_id: null, tee_time_id: "tt-1", scramble_team_size: null };
  const teeTime = { id: "tt-1", group_id: CLUB, created_by: uid(1), seq: 7, title: "Day 1", kind: "cup", course: "Oak Hollow", play_date: "2099-01-15", tee_off_times: ["8:00"], signup_opens_at: null, signup_deadline: null, max_spots: 12, notes: null, status: "open", captain_user_id: null, game_id: null, competition_id: "cup-1", invite_only: false };
  const tables: Record<string, unknown[]> = { competitions: [competition], competition_players: roster, competition_sessions: [session], tee_times: [teeTime], tee_time_rsvps: roster.map((p, i) => ({ id: `r${i}`, tee_time_id: "tt-1", user_id: p.user_id, choice: "in", guest_names: [], signup_order: i + 1 })), groups: [{ id: CLUB, tee_kinds: null }],
    group_roster: NAMES.map((n, i) => ({ id: uid(i + 1), display_name: n, handicap_index: 10, avatar_url: null })) };
  const writes: { method: string; table: string; body: Record<string, unknown> }[] = [];
  (globalThis as { fetch: unknown }).fetch = async (input: string | URL, init?: { method?: string; headers?: HeadersInit; body?: string }) => {
    const url = String(input), t = (url.match(/\/(?:rest\/v1|rpc)\/(?:rpc\/)?([a-z_]+)/) || [])[1] || ""; const method = (init?.method || "GET").toUpperCase();
    if (method !== "GET" && t !== "group_roster") writes.push({ method, table: t, body: init?.body ? JSON.parse(init.body) : {} });
    const rows = tables[t] ?? []; const one = (new Headers(init?.headers).get("accept") || "").includes("object");
    return new Response(JSON.stringify(one ? rows[0] ?? null : rows), { status: 200, headers: { "content-type": "application/json", "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` } });
  };
  const button = (el: HTMLElement, re: RegExp) => { const b = [...el.querySelectorAll("button")].find((x) => re.test((x.textContent || "").trim())); if (!b) throw new Error(`no button ${re} — screen says: ${(el.textContent || "").slice(0, 400)}`); return b as HTMLButtonElement; };
  const press = async (el: HTMLElement, re: RegExp) => { const b = button(el, re); if (b.disabled) throw new Error(`${re} is disabled`); await act(async () => { b.click(); }); await flush(); };
  const type = async (i: HTMLInputElement | HTMLSelectElement, v: string) => { const proto = i.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype; await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(i, v); i.dispatchEvent(new Event(i.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }); await flush(2); };
  const cupPage = async () => { const s = renderScreen(<Competitions user={{ id: uid(1) }} activeGroupId={CLUB} canManage isSystemAdmin={false} selectedId="cup-1" onSelected={() => {}} onOpenGame={() => {}} onCreateGame={(x) => { seeds.push(x); }} />); await flush(10); return s; };
  const seeds: GameSeed[] = [];

  // ── the session form: each side's players, so 5 v 4 can be planned; read back the same ──
  const cup = await cupPage();
  try {
    ok((cup.el.textContent || "").includes("5 v 4 · 20 ×"), "the session line reads 5 v 4 · 20 matches");
    await press(cup.el, /Edit schedule/);
    // 212.200: no match count to type — it comes from the teams; the points each match is worth stay the organizer's
    const worth = () => (cup.el.querySelector("[data-form-worth]")?.textContent || "").replace(/\u00a0/g, " "), each = cup.el.querySelector("[data-points-each]") as HTMLInputElement;
    ok(worth().includes("5 points") && worth().includes("5 v 4 · 20 matches × 0.25") && each.value === "0.25", `editing it shows what it is worth (${worth()})`);
    await type(each, "0.5"); ok(worth().includes("10 points"), `and follows the points as they are typed (${worth()})`);
    await press(cup.el, /Save schedule changes/);
    const w = writes.find((x) => x.table === "competition_sessions" && x.method === "PATCH");
    ok(w?.body.planned_match_count === 20 && w?.body.points_per_match === 0.5, `it saves 20 matches at ½ a point (got ${w?.body.planned_match_count} × ${w?.body.points_per_match})`);
  } catch (e) { ok(false, `session form — ${(e as Error).message}`); }
  cup.unmount();

  // ── the tee time's own button (how the owner did it): the whole uneven field goes over, with the schedule's state ──
  for (const status of ["draft", "locked"]) {
    competition.schedule_status = status; seeds.length = 0;
    const tt = renderScreen(<TeeTimes user={{ id: uid(1) }} activeGroupId={CLUB} activeGroupName="Trip Club" canManage initialTeeId="tt-1" onConsumedDeepLink={() => {}} onSpawnGame={(x) => { seeds.push(x as GameSeed); }} onOpenGame={() => {}} onOpenCup={() => {}} />);
    await flush(12);
    try {
      await press(tt.el, /Create the Cup session.s game|Create the .*game|Create .*game/i); await flush(8);
      const s = seeds[0];
      ok(!!s && s.gameType === "colosseum" && s.memberIds.length === 9 && s.competitionSession?.plannedMatchCount === 20, `tee time → Create (schedule ${status}): 9 players, Colosseum, 20 planned (got ${JSON.stringify({ g: s?.gameType, n: s?.memberIds.length, p: s?.competitionSession?.plannedMatchCount })})`);
    } catch (e) { ok(false, `tee time → Create (${status}) — ${(e as Error).message}`); }
    tt.unmount();
  }

  // ── a CLUB Lowdown (no sides): the groups list names the Lowdown team each player scores with ──
  const ps = NAMES.slice(0, 6).map((n, i) => ({ id: `p${i}`, user_id: uid(i + 1), display_name: n, team: null, tee_group: 1 + (i % 2), course_handicap: 10, course_handicap_source: "manual", scores: [], no_show: false })) as unknown as Player[];
  const low = { id: "g", game_type: "lowdown", teams: null, holes_meta: holes, course_par: 72, allowance_pct: 90, pairings: [], foursomes: [{ id: "t1", name: "The Hackers", a: [uid(1), uid(2), uid(3)], b: [] }, { id: "t2", name: "Team 2", a: [uid(4), uid(5), uid(6)], b: [] }] } as unknown as Game;
  const g = renderScreen(<GroupsBuilder game={low} players={ps} onSetTeeGroup={async () => {}} />);
  const tagOf = (n: string) => { const s = [...g.el.querySelectorAll("[data-team-tag]")].find((x) => (x.parentElement?.textContent || "").startsWith(n)); return s?.textContent || ""; };
  ok(tagOf("Amit Sud") === "THE HACKERS" && !!tagOf("Karan Patel") && tagOf("Karan Patel") === tagOf("Vikram Rao") && tagOf("Karan Patel") !== tagOf("Amit Sud"), `a club Lowdown's groups name each player's Lowdown team (Amit "${tagOf("Amit Sud")}", Karan "${tagOf("Karan Patel")}")`);
  ok(g.el.querySelectorAll("[data-team-tag]").length === 12, `on the rows and in the group cards — 12 tags (got ${g.el.querySelectorAll("[data-team-tag]").length})`);
  g.unmount();
  // an individual game has no teams: no tags
  const solo = renderScreen(<GroupsBuilder game={{ ...low, game_type: "stableford", foursomes: null } as unknown as Game} players={ps} onSetTeeGroup={async () => {}} />);
  ok(!solo.el.querySelector("[data-team-tag]"), "an individual game shows no team after a name");
  solo.unmount();
  report("team tags and the uneven Colosseum (212.195)");
})();
