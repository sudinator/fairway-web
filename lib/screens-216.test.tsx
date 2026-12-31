/** 212.216 (owner, Dec 31) — the small screens list, on the real screens over a small database: the tee time's course list, no course handicap before
 * a tee is picked, the Cup page's sign-up box only while it is useful, "Need to fix a score?" folded, and who sees it (a club's own admins). */
import { db, reset } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { TeeTimes } from "@/components/tee-times"; import { Competitions } from "@/components/competitions"; import Tournaments from "@/components/tournaments";
import { GroupsBuilder } from "@/components/game/scorecard-views"; import { TeamTicks } from "@/components/team-ticks";
import { courseChoices, courseOfChoice } from "@/lib/courses";
import type { Game, Player } from "@/lib/game-types";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; console.warn = () => {}; console.error = () => {};
const settle = async (n = 10) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), nop = () => {};
const button = (el: ParentNode, re: RegExp) => [...el.querySelectorAll("button")].filter((b) => re.test((b.textContent || "").trim())).pop() as HTMLButtonElement | undefined;
const tap = async (el: ParentNode, re: RegExp) => { const b = button(el, re); if (!b) throw new Error(`no button ${re}`); await act(async () => { b.click(); }); await settle(); };
const course = (id: string, name: string, o: object = {}) => ({ id, name, location: "NJ", deleted: false, group_id: "somebody-else", data: { club: null, tees: [{ name: "Blue", rating: 72, slope: 130, par: 72 }], holes: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })) }, ...o });
const seed = () => {
  reset(); localStorage.clear(); const t = db.tables, P = [["u1", "Amit Sud", 8.4], ["u2", "Vik Rao", 12.1], ["u3", "Raj Mehta", 15], ["u4", "Ken Cole", 20]] as const;
  t.profiles = P.map(([id, display_name, handicap_index]) => ({ id, display_name, handicap_index, account_status: "active", active_group_id: "g", is_admin: false }));
  t.groups = [{ id: "g", name: "LEMG", status: "active", is_test: false, tee_kinds: [{ k: "mm", label: "Major Monday", color: "gold", is_default: true }] }, { id: "far", name: "Far", status: "active", is_test: false }];
  t.group_members = P.map(([id], i) => ({ id: `m${i}`, group_id: "g", user_id: id, role: i ? "member" : "admin", status: "active", groups: t.groups[0], created_at: "2026-01-01" }));
  t.favorite_courses = [course("c1", "Oak Hollow"), course("c2", "Francis Byrne"), course("c3", "Black", { data: { ...course("", "").data, club: "Bethpage" } }), course("c4", "black", { data: { ...course("", "").data, club: "Montclair" } }), course("c5", "Not ours"), course("c6", "Gone", { deleted: true })];
  t.group_courses = ["c1", "c2", "c3", "c4", "c6"].map((c) => ({ id: `gc${c}`, group_id: "g", course_id: c })); t.group_course_overrides = [];
  t.tee_times = [{ id: "tt", group_id: "g", seq: 12, kind: "mm", title: "Saturday", course: "Old Course", play_date: day(3), tee_off_times: ["8:00 AM"], status: "upcoming", max_spots: 2, created_by: "u1", captain_user_id: null, game_id: null, competition_id: "c", invite_only: false }];
  t.tee_time_rsvps = ["u1", "u2", "u3"].map((u, i) => ({ id: `r${i}`, tee_time_id: "tt", user_id: u, choice: "in", guest_names: [], signup_order: i + 1 }));
  t.competitions = [{ id: "c", group_id: "g", name: "Trip Cup", status: "active", created_by: "u1", start_date: day(3), team_a_name: "Red", team_b_name: "Blue", schedule_status: "draft", tie_rule: "shared" }];
  t.competition_players = P.map(([id, n], i) => ({ id: `cp${i}`, competition_id: "c", user_id: id, display_name: n, team_key: i % 2 ? "B" : "A", is_captain: false }));
  t.competition_sessions = [{ id: "s", competition_id: "c", name: "Day 1", session_order: 1, format: "match", play_date: day(3), tee_time_id: "tt", game_id: null, points_per_match: 1, planned_match_count: 2 }];
  const HM = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
  t.games = [{ id: "gm", name: "Friday game", code: "123456", group_id: "g", status: "active", game_type: "stableford", created_by: "u2", played_at: day(0), course: "Oak Hollow", course_par: 72, holes_meta: HM, allowance_pct: 100, scoring_version: 0, players_notified_at: "2026-12-01", created_at: "2026-12-01", flight_mode: "off", teams: [], pairings: [], foursomes: null, organizer_scoring_groups: [], organizer_scoring_holders: {} }];
  t.game_players = P.slice(1).map(([id, n], i) => ({ id: `p${i}`, game_id: "gm", user_id: id, display_name: n, scores: [], putts: [], fairways: [], tee_group: 1, no_show: false, handicap_index: 8 }));
  const roster = () => P.map(([id, display_name, handicap_index]) => ({ id, display_name, handicap_index, avatar_url: null }));
  Object.assign(db.rpcs, { group_roster: roster, claim_scoring_device: () => ({ active: true }) });
  (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
};
const cup = async () => { const s = renderScreen(<Competitions activeGroupId="g" user={{ id: "u1" } as any} canManage isSystemAdmin={false} selectedId="c" onSelected={nop} onOpenGame={nop} onCreateGame={nop} />); await settle(14); return s; };
const room = async (o: object, props: object) => { seed(); Object.assign(db.tables.games[0], o); const s = renderScreen(<Tournaments {...({ session: { user: { id: "u1", email: "a@x.com" } }, activeGroupId: "g", isAdmin: false, isGroupAdmin: true, openGameId: "gm", ...props } as any)} />); await settle(14); return s; };

(async () => {
  // ── the course list ──
  seed();
  const v = courseChoices(db.tables.favorite_courses.filter((c: any) => ["c1", "c2", "c3", "c4"].includes(c.id)) as any[]);
  ok(v.map((x) => x.value).join("|") === "Bethpage — Black|Francis Byrne|Montclair — black|Oak Hollow", `A to Z, two with one name told apart (${v.map((x) => x.value).join("|")})`);
  ok((courseOfChoice(v.map((x) => x.row), "Montclair — black") as any)?.id === "c4" && (courseOfChoice(v.map((x) => x.row), "Oak Hollow") as any)?.id === "c1" && (courseOfChoice(v.map((x) => x.row), "Black") as any)?.id === "c3" && !courseOfChoice(v.map((x) => x.row), "Nowhere"), "the text leads back to its course, an older tee time's plain name too");
  const same = courseChoices([{ name: "Oak", location: "NJ" }, { name: "Oak", location: "NY" }]).map((x) => x.value).join("|"); ok(same === "Oak (NJ)|Oak (NY)", `no club to tell them apart: the place (${same})`);
  // ── the tee time screen ──
  let copied = ""; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (x: string) => { copied = x; } } });
  const tt = renderScreen(<TeeTimes user={{ id: "u1" }} activeGroupId="g" activeGroupName="LEMG" canManage initialTeeId="tt" onConsumedDeepLink={nop} />); await settle(16);
  try {
    await tap(tt.el, /^Signups/);
    ok((tt.el.textContent || "").includes("Idx 8.4") && !/\bCH \d/.test(tt.el.textContent || ""), `the sign-ups show the index, no course handicap (${(tt.el.textContent || "").slice(0, 900)})`);
    ok(/2In0Maybe0Out0Left/.test(tt.el.textContent || "") && (tt.el.textContent || "").includes("IN — 2 OF 2 SPOTS · 1 ON THE WAITLIST"), `somebody waiting is not in, and nothing is less than nought (${(tt.el.textContent || "").slice(140, 260)})`);
    await tap(tt.el, /^Info$/); await tap(tt.el, /^Copy for WhatsApp$/); ok(copied.includes("(Idx 8.4)") && copied.includes("WAITLIST (1)") && !/CH \d/.test(copied), `the summary for WhatsApp too (${copied.split("\n").slice(5, 10).join(" / ")})`);
    await tap(tt.el, /^(✎ )?Edit( tee time)?$/); const sel = [...document.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.textContent === "Francis Byrne"))!;
    ok([...sel.options].map((o) => o.textContent).join("|") === "— none —|Old Course|Bethpage — Black|Francis Byrne|Montclair — black|Oak Hollow" && sel.value === "Old Course", `every course of the club, whoever added it first; a course no longer listed stays on its tee time (${[...sel.options].map((o) => o.textContent).join("|")})`);
  } catch (e) { ok(false, `tee time — ${(e as Error).message}: ${(tt.el.textContent || "").slice(0, 500)} [${[...document.querySelectorAll("button")].map((b) => b.textContent).join(",").slice(0, 400)}]`); }
  tt.unmount();
  // ── the Cup page: before the game, while it is on, after it ──
  seed(); db.tables.competition_match_adjustments = [{ id: "a", competition_id: "c", session_id: "s", old_count: 3, new_count: 2, reason: "x", created_at: "2026-12-30T10:00:00Z" }];
  let c = await cup(); ok(!!c.el.querySelector("[data-session-field]") && !!c.el.querySelector("[data-field-waitlist]") && !c.el.querySelector("[data-session-tee-time]"), "before there is a game: the sign-ups and the waitlist"); c.unmount();
  db.tables.competition_sessions[0].game_id = "gm"; c = await cup();
  ok(!c.el.querySelector("[data-session-field]") && c.el.querySelector("[data-session-tee-time]")?.textContent === "Tee time #12 · Old Course", `with a game: one line (${c.el.querySelector("[data-session-tee-time]")?.textContent})`); c.unmount();
  db.tables.games[0].status = "ended"; c = await cup(); ok((c.el.textContent || "").includes("FINAL") && !c.el.querySelector("[data-session-field]") && !c.el.querySelector("[data-session-tee-time]") && !c.el.querySelector("[data-matches-adjusted]"), "over: nothing about the tee time or the planned matches"); c.unmount();
  // ── fixing a score: one line, and for whom ──
  const tile = (s: { el: HTMLElement }) => s.el.querySelector("[data-fix-score]");
  let r = await room({}, {}); ok(tile(r)?.getAttribute("data-fix-score") === "live" && tile(r)!.textContent === "Need to fix a score?▾" && tile(r)!.querySelector("button")!.getAttribute("aria-expanded") === "false", `a club admin who isn't playing sees it, as one line (${tile(r)?.textContent})`);
  await tap(tile(r)!, /Need to fix/); ok(/Take over a group's scoring/.test(tile(r)!.textContent || "") && !!button(tile(r)!, /Open the Group Card/), "a tap opens it"); await tap(tile(r)!, /Need to fix/); ok(!button(tile(r)!, /Open the Group Card/), "and closes it"); r.unmount();
  r = await room({}, { isGroupAdmin: false }); ok(!tile(r), "a member who isn't the organizer: no"); r.unmount();
  r = await room({ group_id: "far" }, {}); ok(!tile(r), "an admin of another club: no"); r.unmount();
  r = await room({ organizer_scoring_groups: [1], organizer_scoring_holders: { "1": "u1" } }, {}); ok(!tile(r), "already keeping every group's score: not shown"); r.unmount();
  r = await room({ status: "ended" }, {}); ok(tile(r)?.getAttribute("data-fix-score") === "ended", "the game is over: he can correct it");
  await tap(tile(r)!, /Need to fix/); await tap(tile(r)!, /Correct scores/); ok(/Correcting scores/.test(tile(r)!.textContent || "") && !!button(tile(r)!, /Done correcting/) && tile(r)!.querySelector("button")!.disabled, "while correcting it stays open"); r.unmount();
  r = await room({ status: "ended", scores_corrected_at: "2026-12-31T10:00:00Z" }, {}); ok(/re-?post/i.test(r.el.textContent || "") && tile(r)!.querySelector("button")!.getAttribute("aria-expanded") === "false", "corrected and not posted again: that notice shows with the line closed"); r.unmount();
  r = await room({ status: "ended" }, { isGroupAdmin: false }); ok(!tile(r), "over, a plain member: no"); r.unmount();
  // ── ticks ──
  const hits: string[] = []; const k = renderScreen(<TeamTicks attr="data-in-round" sides={[{ key: "A", name: "Violet", colour: "#c9f", ids: ["a", "b"] }, { key: "B", name: "Tradition", colour: "#fc9", ids: [] }]} name={(x) => x} fullName={(x) => `${x} full`} on={(x) => x === "a"} disabled={() => false} onToggle={(x) => { hits.push(x); }} empty={() => "Nobody"} />);
  const t1 = k.el.querySelector('[data-in-round="a"]') as HTMLElement, t2 = k.el.querySelector('[data-in-round="b"]') as HTMLElement; await act(async () => { t2.click(); });
  ok(t1.getAttribute("aria-checked") === "true" && t2.getAttribute("aria-checked") === "false" && ["none", "transparent"].includes(t1.style.background) && hits.join() === "b" && (k.el.textContent || "").includes("Violet · 1") && (k.el.textContent || "").includes("Tradition · 0Nobody"), `a checkbox per player, the box filled and never the tile; the count beside the team (${[t1.style.background, hits.join(), t2.getAttribute("aria-checked")]} ${k.el.textContent} ${hits})`); k.unmount();
  // ── Groups: the first team on the left whichever way the match was saved ──
  const ps = ["Ann", "Bob"].map((n, i) => ({ id: `x${i}`, user_id: `x${i}`, display_name: n, team: i ? "A" : "B", tee_group: 1, scores: [], no_show: false })) as unknown as Player[];
  const g = renderScreen(<GroupsBuilder game={{ id: "g", game_type: "match", match_style: "team", teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], holes_meta: [], pairings: [{ a: "x0", b: "x1" }], foursomes: null } as unknown as Game} players={ps} onSetTeeGroup={async () => {}} />);
  const text = (g.el.textContent || ""); ok(text.includes("Bob v Ann") && g.el.querySelector("[data-match-sides]")?.textContent === "RedvBlue" && /RedB?.*Bob.*BlueA?.*Ann/.test(text.slice(text.indexOf("Group 1", text.indexOf("Bob v Ann")))), `Red's player first, and each team over its own in the group (${text.slice(-160)})`); g.unmount();
  report("the 212.216 screens"); process.exit(process.exitCode ?? 0);
})();
