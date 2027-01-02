/** 212.222 (owner, Jan 1): the Tee Times list. By date, then tee time; times and course on every card; In / Out on the card; a Ryder Cup's own group only when it has more than one. */
import { db, reset } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { TeeTimes } from "@/components/tee-times"; import { ConfirmHost } from "@/components/confirm"; import { Toaster } from "@/components/toast";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; console.warn = () => {}; console.error = () => {}; const nop = () => {};
const settle = async (n = 16) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const day = (n: number) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const N = ["Amit", "Vik", "Raj", "Ken", "Sam"];
const tee = (id: string, o: object) => ({ id, group_id: "g", seq: 2700 + Number(id), title: null, kind: "scheduled", course: "Oak", play_date: day(5), tee_off_times: ["8:00 AM"], status: "upcoming", max_spots: null, created_by: "u2", captain_user_id: null, game_id: null, competition_id: null, invite_only: false, ...o });
const say = (t: string, u: number, choice: string, order = u, guest_names: string[] = []) => ({ id: `r${t}-${u}`, tee_time_id: t, user_id: `u${u}`, choice, guest_names, signup_order: order });
const seed = (tees: object[], rsvps: object[] = [], more: Record<string, object[]> = {}) => { reset(); localStorage.clear(); const roster = () => N.map((display_name, i) => ({ id: `u${i + 1}`, display_name, handicap_index: 10, avatar_url: null }));
  Object.assign(db.tables, { profiles: roster(), groups: [{ id: "g", name: "LEMG", tee_kinds: null }], group_members: N.map((_, i) => ({ id: `m${i}`, group_id: "g", user_id: `u${i + 1}`, role: "member", status: "active" })), tee_times: tees, tee_time_rsvps: rsvps, games: [], ...more });
  let n = 50; Object.assign(db.rpcs, { group_roster: roster, upsert_tee_time_rsvp: (a: any) => { const t = db.tables.tee_time_rsvps, r = t.find((x) => x.tee_time_id === a.p_tee_time && x.user_id === a.p_user); if (r) Object.assign(r, { choice: a.p_choice, guest_names: a.p_guest_names }); else t.push(say(a.p_tee_time, Number(a.p_user[1]), a.p_choice, n++, a.p_guest_names)); return null; } }); };
const show = async (admin = false) => { const s = renderScreen(<><Toaster /><ConfirmHost /><TeeTimes user={{ id: "u1" }} activeGroupId="g" activeGroupName="LEMG" canManage={admin} /></>); await settle(); return s; };
const cards = (el: ParentNode) => [...el.querySelectorAll<HTMLElement>("[data-tee-card]")], ids = (el: ParentNode) => cards(el).map((c) => c.dataset.teeCard).join(""), card = (el: ParentNode, id: string) => el.querySelector<HTMLElement>(`[data-tee-card="${id}"]`)!;
const press = async (root: ParentNode, l: RegExp) => { const b = [...root.querySelectorAll("button")].filter((x) => l.test((x.textContent || "").trim())).pop(); if (!b) throw new Error(`no ${l} in ${(root.textContent || "").slice(0, 300)}`); await act(async () => { b.click(); }); await settle(); };
const t = (el: Element | null | undefined) => (el?.textContent || "").replace(/\s+/g, " "), mine = (id: string) => db.tables.tee_time_rsvps.find((r) => r.tee_time_id === id && r.user_id === "u1");
const buttons = (el: Element) => [...el.querySelectorAll("button")].map((b) => t(b)).join("|");
(async () => {
  // ── the order, with every kind of tee time there can be ──
  const cups = { competitions: [{ id: "c1", group_id: "g", name: "Trip Cup", status: "active", created_by: "u2" }, { id: "c2", group_id: "g", name: "Spring Cup", status: "active", created_by: "u2" }], competition_players: [1, 2].flatMap((u) => ["c1", "c2"].map((c) => ({ competition_id: c, user_id: `u${u}`, team_key: "A", display_name: N[u - 1] }))), competition_sessions: [] };
  const all = [tee("1", { play_date: day(9), tee_off_times: ["7:00 AM"] }), tee("2", { tee_off_times: ["1:30 PM"] }), tee("3", { tee_off_times: ["8:10 AM", "8:20 AM"], course: "Francis Byrne", title: "Saturday Meadow" }), tee("4", { tee_off_times: null, course: null }),
    tee("5", { play_date: day(7), competition_id: "c2" }), tee("6", { play_date: day(3), competition_id: "c1", tee_off_times: ["2:00 PM"] }), tee("7", { play_date: day(3), competition_id: "c1", tee_off_times: ["9:00 AM"] }), tee("8", { status: "cancelled" }), tee("9", { play_date: day(-3) })];
  seed(all, [], cups); let s = await show(); const groups = [...s.el.querySelectorAll<HTMLElement>("[data-tee-group]")].map((g) => `${g.dataset.teeGroup}:${ids(g)}`).join(" ");
  ok(groups === "c1:76 club:32451", `a Cup with two together, by time; one alone by date with the rest; then date and time; no time last that day (${groups})`);
  ok(t(s.el).includes("🏆 TRIP CUP · 2") && !t(s.el).includes("🏆 SPRING CUP") && t(card(s.el, "5")).includes("🏆 Spring Cup"), "the one alone carries its Cup's name");
  ok(t(card(s.el, "3").querySelector("[data-tee-times]")) === "8:10, 8:20 AM" && t(card(s.el, "3").querySelector("[data-tee-course]")) === "Francis Byrne" && /Saturday Meadow/.test(t(card(s.el, "3"))) && /Club game · Tee time #2703 · 0 in/.test(t(card(s.el, "3"))), `times, course, title and number: ${t(card(s.el, "3"))}`);
  ok(/Time not set/.test(t(card(s.el, "4"))) && /Course not set/.test(t(card(s.el, "4"))), "and says so when there is none"); ok(cards(s.el).length === 7 && /7 NEED YOUR ANSWER/.test(t(s.el)), "each once; cancelled and past are not here");
  await press(s.el, /^Past$/); ok(ids(s.el) === "9" && !s.el.querySelector("[data-answer]"), "a past one can't be answered"); await press(s.el, /^Cancelled$/); ok(ids(s.el) === "8" && !s.el.querySelector("[data-answer]"), "nor a cancelled one"); s.unmount();

  // ── one tap ──
  seed([tee("1", {}), tee("2", { play_date: day(6) })]); s = await show(); ok(buttons(card(s.el, "1")) === "In|Out|Maybe", "three answers on the card");
  // 212.224 (owner): "with the In selected in yellow that seems to suggest it has already been selected"
  const painted = (id: string) => [...card(s.el, id).querySelectorAll<HTMLElement>("[data-answer]")].filter((b) => !/^(none|transparent|)$/.test(b.style.background)).map((b) => b.dataset.answer).join(); ok(painted("1") === "" && new Set([...card(s.el, "1").querySelectorAll<HTMLElement>("[data-answer]")].map((b) => b.style.cssText)).size === 1, "not answered: all three look the same, none coloured");
  await press(card(s.el, "1"), /^In$/); ok(mine("1")?.choice === "in" && !mine("2") && /You’re in/.test(t(card(s.el, "1"))) && /1 in/.test(t(card(s.el, "1"))) && buttons(card(s.el, "1")) === "+ Guest|Change" && /1 NEEDS YOUR ANSWER/.test(t(s.el)), `In, and only there: ${t(card(s.el, "1"))}`);
  ok(cards(s.el).length === 2, "still on the list"); await press(card(s.el, "1"), /^Change$/); ok(buttons(card(s.el, "1")) === "✓ In|Out|Maybe", "Change shows them again, the answer marked"); ok(painted("1") === "in", "colour only on the one chosen: " + painted("1")); await press(card(s.el, "1"), /^Out$/); ok(mine("1")?.choice === "out" && /You’re out/.test(t(card(s.el, "1"))) && buttons(card(s.el, "1")) === "Change", "Out");
  db.fault = (q) => (/upsert_tee_time_rsvp/.test(q.label) ? "refused" : null); await press(card(s.el, "2"), /^In$/); ok(!mine("2") && /Couldn.t save your RSVP/.test(t(document.body)) && buttons(card(s.el, "2")) === "In|Out|Maybe", "refused: it says so, and can be tapped again"); db.fault = null;
  // two taps at once are one answer
  db.log = []; await act(async () => { const b = [...card(s.el, "2").querySelectorAll("button")]; b[0].click(); b[1].click(); }); await settle(); ok(mine("2")?.choice === "in" && db.log.filter((q) => /upsert_tee_time_rsvp/.test(q.label)).length === 1, "a second tap while the first is saving does nothing"); s.unmount();

  // ── guests ──
  seed([tee("1", {})], [say("1", 1, "in", 1, ["Gus", "Gil"])]); s = await show(); ok(/You’re in, with Gus and Gil/.test(t(card(s.el, "1"))) && /3 in/.test(t(card(s.el, "1"))), "guests are named and counted");
  await press(card(s.el, "1"), /^Change$/); await press(card(s.el, "1"), /^Out$/); ok(/Gus and Gil come off too/.test(t(document.body)) && mine("1")?.choice === "in", "Out with guests asks first"); await act(async () => { document.querySelector<HTMLButtonElement>("[data-confirm-cancel]")!.click(); }); await settle(); ok(mine("1")?.choice === "in" && mine("1")!.guest_names.length === 2, "No keeps them all");
  await press(card(s.el, "1"), /^✓ In$/); ok(mine("1")!.guest_names.length === 2, "In again keeps the guests"); await press(card(s.el, "1"), /^Guests$/); ok(/Your response/.test(t(document.body)) && [...document.querySelectorAll("input")].some((i) => i.value === "Gus"), "Guests opens them"); s.unmount();

  // ── full, and the waitlist ──
  seed([tee("1", { max_spots: 2 }), tee("2", { max_spots: 2, play_date: day(6) })], [say("1", 2, "in"), say("1", 3, "in"), say("2", 2, "in"), say("2", 3, "in"), say("2", 4, "in"), say("2", 1, "in", 9)]); s = await show();
  ok(/2 of 2 in · full/.test(t(card(s.el, "1"))) && buttons(card(s.el, "1")) === "Join waitlist|Out|Maybe", "full: the button says what In does"); await press(card(s.el, "1"), /^Join waitlist$/); ok(/Waitlist, number 1/.test(t(card(s.el, "1"))) && /2 of 2 in · 1 on the waitlist/.test(t(card(s.el, "1"))), `then where you are: ${t(card(s.el, "1"))}`);
  ok(/Waitlist, number 2/.test(t(card(s.el, "2"))), "second in line"); s.unmount();

  // ── who is asked ──
  const invite = { tee_time_invites: [{ tee_time_id: "2", user_id: "u3" }, { tee_time_id: "3", user_id: "u1" }] };
  seed([tee("1", { competition_id: "c1", play_date: day(4) }), tee("2", { invite_only: true }), tee("3", { invite_only: true, play_date: day(6) })], [], { ...cups, competition_players: [{ competition_id: "c1", user_id: "u2", team_key: "A", display_name: "Vik" }], ...invite }); s = await show(true);
  ok(!card(s.el, "1").querySelector("[data-answer]") && !card(s.el, "2").querySelector("[data-answer]") && !!card(s.el, "3").querySelector("[data-answer]") && /1 NEEDS YOUR ANSWER/.test(t(s.el)), "an admin who isn't in the Cup, or not invited, sees them and isn't asked"); s.unmount();
  seed([tee("1", { competition_id: "c1" })], [say("1", 1, "in")], cups); s = await show(); ok(buttons(card(s.el, "1")) === "Change", "no guests on a Ryder Cup tee time"); await act(async () => { card(s.el, "1").click(); }); await settle(); ok(!s.el.querySelector("[data-tee-card]"), "tapping the card opens the tee time"); s.unmount();
  report("tee list");
})();
