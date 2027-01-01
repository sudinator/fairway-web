/** 212.207 (owner, Dec 30: "if a player is marked out from the tee time … they dont appear as a selection in the game"). The real Tee
 * Times screen makes the game, the real Create game lists the players, and Manage Game adds one — over a small database. */
import { db, reset } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { TeeTimes } from "@/components/tee-times"; import Tournaments, { CreateGame } from "@/components/tournaments"; import { Competitions, sessionField } from "@/components/competitions";
import { Toaster } from "@/components/toast"; import { checkScoringDevice } from "@/lib/scoring-device";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; console.warn = () => {}; const nop = () => {};
const settle = async (n = 12) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const open = async (node: React.ReactElement) => { const s = renderScreen(<><Toaster />{node}</>); await settle(); return s; };
const tap = async (l: RegExp, root: ParentNode) => { const b = [...root.querySelectorAll("button")].filter((x) => l.test((x.textContent || "").trim())).pop(); if (!b) throw new Error(`no ${l} in ${[...root.querySelectorAll("button")].map((x) => x.textContent).join("|")}`); await act(async () => { b.click(); }); await settle(); };
const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), U = { id: "u1", email: "a@x.com" }, N = ["Amit", "Vik", "Raj", "Ken", "Sam", "Omar"];
const seed = (said: Record<string, string>, cup = false) => {
  reset(); localStorage.clear(); const t = db.tables;
  const roster = () => N.map((display_name, i) => ({ id: `u${i + 1}`, display_name, handicap_index: 10 + i, avatar_url: null }));
  t.profiles = roster(); t.group_members = N.map((_, i) => ({ id: `m${i}`, group_id: "g", user_id: `u${i + 1}`, role: "member", status: "active" })); t.groups = [{ id: "g", name: "LEMG", tee_kinds: null }];
  t.tee_times = [{ id: "tt", group_id: "g", seq: 7, title: "Saturday", course: "Oak", play_date: day, tee_off_times: ["8:00"], status: "upcoming", max_spots: null, created_by: "u1", captain_user_id: "u2", game_id: null, competition_id: cup ? "c" : null }];
  t.tee_time_rsvps = Object.entries(said).map(([user_id, choice], i) => ({ id: `r${i}`, tee_time_id: "tt", user_id, choice, guest_names: [], signup_order: i }));
  if (cup) { t.competitions = [{ id: "c", group_id: "g", name: "Cup", status: "active", created_by: "u1", team_a_name: "Red", team_b_name: "Blue", start_date: day, tie_rule: "shared", schedule_status: "draft" }];
    t.competition_players = N.map((display_name, i) => ({ id: `cp${i}`, competition_id: "c", user_id: `u${i + 1}`, display_name, team_key: i % 2 ? "B" : "A" })); t.competition_sessions = [{ id: "s", competition_id: "c", name: "Day 1", session_order: 1, format: "match", play_date: day, tee_time_id: "tt", game_id: null, points_per_match: 1, planned_match_count: 2 }]; }
  Object.assign(db.rpcs, { group_roster: roster, claim_scoring_device: () => ({ active: true }) }); (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
};
const listed = (el: Element) => Object.fromEntries([...el.querySelectorAll('input[type="checkbox"]')].map((c) => [N.find((n) => (c.closest("label")?.textContent || "").includes(n)), (c as HTMLInputElement).checked]).filter(([n]) => n));
(async () => {
  let made: any = null; const fromTee = async () => { made = null; const s = await open(<TeeTimes user={U} activeGroupId="g" activeGroupName="LEMG" canManage onSpawnGame={(x) => { made = x; }} />);
    await act(async () => { ([...s.el.querySelectorAll("div")].filter((d) => /Saturday/.test(d.textContent || "") && d.style.cursor === "pointer").pop() as HTMLElement).click(); }); await settle(); await tap(/^Create (game|the Cup session.s game) from this tee time/, s.el); s.unmount(); };
  const create = async () => { const s = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" seed={made} onCancel={nop} onCreated={nop} />); await tap(/Players/, s.el); return s; };

  seed({ u1: "in", u2: "in", u3: "in", u4: "out", u5: "maybe" }); await fromTee(); ok(made?.outIds?.join() === "u4", `the tee time hands over who is Out (${made?.outIds})`);
  let s = await create(), l = listed(s.el); ok(!("Ken" in l) && l.Amit && l.Vik && l.Raj && l.Sam === false && l.Omar === false, `Ken isn't on the list; Maybe and no answer are, unticked (${JSON.stringify(l)})`);
  ok(s.el.querySelector("[data-tee-out]")?.textContent === "Out on the tee time: Ken. To add one, mark them In there first.", "and one line says why"); s.unmount();

  seed({ u1: "out", u2: "in", u3: "in" }); await fromTee(); s = await create(); l = listed(s.el); ok(!("Amit" in l) && l.Vik && l.Raj, "the organizer who is Out isn't in his own game (he was always ticked)"); s.unmount();
  s = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" onCancel={nop} onCreated={nop} />); await tap(/Players/, s.el); l = listed(s.el); ok(Object.keys(l).length === 6 && l.Amit && !s.el.querySelector("[data-tee-out]"), "a game that isn't from a tee time: everyone, as before"); s.unmount();

  // an unfinished setup saved while Vik was In
  seed({ u1: "in", u2: "in", u3: "in" }); await fromTee(); s = await create(); await tap(/^Back|Course|Game/, s.el).catch(nop); const saved = Object.entries({ ...localStorage }); s.unmount();
  db.tables.tee_time_rsvps[1].choice = "out"; for (const [k, v] of saved) localStorage.setItem(k, v as string); await fromTee(); s = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" seed={made} onCancel={nop} onCreated={nop} />); await tap(/^Resume$/, s.el).catch(nop); await tap(/Players/, s.el); l = listed(s.el); ok(!("Vik" in l) && l.Raj, "he goes Out: an unfinished setup drops him too"); s.unmount();

  // …and out of the teams it had made, even when it reopens on Review (cold review: it could be created with a match against nobody)
  seed({ u1: "in", u2: "in", u3: "in", u4: "in" }); const H = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), T = [{ name: "Blue", rating: 72, slope: 113, par: 72, yardages: [] }];
  db.tables.favorite_courses = [{ id: "co", name: "Oak", deleted: false, data: { name: "Oak", holes: H, tees: T } }]; db.tables.group_courses = [{ id: "gc", group_id: "g", course_id: "co" }]; await fromTee(); made.gameType = "fourball";
  const fb = async (resume = false) => { const x = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" seed={made} onCancel={nop} onCreated={nop} />); if (resume) await tap(/^Resume$/, x.el); return x; };
  s = await fb(); await tap(/Teams|Matchups/, s.el); await tap(/Balance|Randomi|Suggest/i, s.el); await tap(/Build balanced matchups/, s.el); await tap(/Review/, s.el); const button = () => [...s.el.querySelectorAll("button")].filter((b) => /^Create game/.test(b.textContent || "")).pop() as HTMLButtonElement; ok(!button().disabled && !/Fix it on the Teams/.test(s.el.textContent || ""), "four In: two against two, ready to create"); await settle(); const kept = Object.entries({ ...localStorage }); s.unmount();
  db.tables.tee_time_rsvps[3].choice = "out"; for (const [k, v] of kept) localStorage.setItem(k, v as string); await fromTee(); made.gameType = "fourball"; let sent: any = null; db.rpcs.create_game_complete = (a: any) => { sent = a; return "gm"; };
  s = await fb(true); await settle(); const go = [...s.el.querySelectorAll("button")].filter((b) => /^Create game/.test(b.textContent || "")).pop(); ok(!!go, `it reopens where it can be created (${(s.el.textContent || "").slice(-200)})`); if (go) { await act(async () => { go.click(); }); await settle(); }
  const ids = new Set(((sent?.p_players ?? []) as any[]).map((r) => r.user_id)); ok(!!sent && (ids.size === 3 && !!(sent.p_foursomes ?? []).length && !ids.has("u4") && !JSON.stringify(sent.p_foursomes ?? []).includes("u4")), `Ken is in no match (${JSON.stringify(sent?.p_foursomes)})`); s.unmount();

  // a Ryder Cup session, both ways in
  seed({ u1: "in", u2: "in", u3: "in", u4: "in", u5: "out" }, true); await fromTee(); ok(made?.outIds?.join() === "u5" && !made.memberIds.includes("u5"), "a Cup session from the tee time"); s = await create(); l = listed(s.el); ok(!("Sam" in l) && l.Ken && l.Omar === false, `Sam isn't offered; Omar, who hasn't answered, still is (${JSON.stringify(l)})`); s.unmount();
  ok(sessionField([], [{ user_id: "u5", choice: "out" }, { user_id: "u2", choice: "maybe" }], null).saidOut.join() === "u5", "and from the Cup's own page");

  // a game that exists
  seed({ u1: "in", u2: "in", u3: "in", u4: "out" }); Object.assign(db.tables, { games: [{ id: "gm", name: "Sat", code: "123456", group_id: "g", status: "active", game_type: "stableford", created_by: "u1", played_at: day, course: "Oak", course_par: 72, allowance_pct: 100, teams: [], pairings: [], foursomes: null, scoring_version: 0, holes_meta: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })) }],
    game_players: [1, 2, 3].map((i) => ({ id: `p${i}`, game_id: "gm", user_id: `u${i}`, display_name: N[i - 1], scores: [], putts: [], fairways: [], tee_group: 1, no_show: false, handicap_index: 8, course_handicap: 8, rating: 72, slope: 113, tee_name: "Blue" })), rounds: [], game_alt_shot_scores: [] }); db.tables.tee_times[0].game_id = "gm";
  await act(async () => { await checkScoringDevice(require("@/lib/supabase").createClient(), "u1"); });
  s = await open(<Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: false, isGroupAdmin: true, openGameId: "gm" } as any)} />); await tap(/Manage game/, s.el); await tap(/Players/, s.el);
  const add = (s.el.textContent || "").split("ADD FROM YOUR CLUB")[1] || ""; ok(/Sam/.test(add) && /Omar/.test(add) && /Out on the tee time: Ken\. To add one, mark them In there first\./.test(add) && !/Ken(HCP|no handicap)/.test(add), `Add a player: Ken isn't offered (${add.slice(0, 160)})`); s.unmount();
  report("out on the tee time");
})().catch((e) => { console.log(e); process.exit(1); });
