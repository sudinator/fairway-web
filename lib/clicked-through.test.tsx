/** 212.211 (owner, Dec 30: "scenario testing via various simulated clicks … end to end"): what clicking whole processes through in a real
 * browser found, on the real screens over a small database. */
import { db, reset } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { TeeTimes } from "@/components/tee-times"; import Tournaments, { CreateGame } from "@/components/tournaments"; import { ConfirmHost } from "@/components/confirm";
import { Toaster } from "@/components/toast"; import { checkScoringDevice } from "@/lib/scoring-device"; import { planToLineup } from "@/lib/cup-pairings";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; console.warn = () => {}; const nop = () => {};
const settle = async (n = 14) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const open = async (node: React.ReactElement) => { const s = renderScreen(<><Toaster /><ConfirmHost />{node}</>); await settle(); return s; };
const tap = async (l: RegExp, root: ParentNode) => { const b = [...root.querySelectorAll("button")].filter((x) => l.test((x.textContent || "").trim())).pop(); if (!b) throw new Error(`no ${l} in ${[...root.querySelectorAll("button")].map((x) => x.textContent).join(" | ")}`); await act(async () => { b.click(); }); await settle(); };
const answer = async (yes: boolean) => { const b = document.querySelector<HTMLButtonElement>(yes ? "[data-confirm-ok]" : "[data-confirm-cancel]"); if (!b) return false; await act(async () => { b.click(); }); await settle(); return true; };
const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), U = { id: "u1", email: "a@x.com" }, N = ["Amit", "Vik", "Raj", "Ken", "Sam", "Omar"];
const H = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), T = [{ name: "Blue", rating: 72, slope: 113, par: 72, yardages: [] }];
const roster = () => N.map((display_name, i) => ({ id: `u${i + 1}`, display_name, handicap_index: 10 + i, avatar_url: null }));
const seed = (said: Record<string, string> = {}) => {
  reset(); localStorage.clear(); const t = db.tables;
  t.profiles = roster(); t.group_members = N.map((_, i) => ({ id: `m${i}`, group_id: "g", user_id: `u${i + 1}`, role: "member", status: "active" })); t.groups = [{ id: "g", name: "LEMG", tee_kinds: null }];
  t.tee_times = [{ id: "tt", group_id: "g", seq: 7, title: "Saturday", course: "Oak", play_date: day, tee_off_times: ["8:00"], status: "upcoming", max_spots: null, created_by: "u1", captain_user_id: "u2", game_id: null, competition_id: null }];
  t.tee_time_rsvps = Object.entries(said).map(([user_id, choice], i) => ({ id: `r${i}`, tee_time_id: "tt", user_id, choice, guest_names: [], signup_order: i }));
  t.favorite_courses = [{ id: "co", name: "Oak", deleted: false, data: { name: "Oak", holes: H, tees: T } }]; t.group_courses = [{ id: "gc", group_id: "g", course_id: "co" }];
  Object.assign(db.rpcs, { group_roster: roster, claim_scoring_device: () => ({ active: true }) }); (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
};
const box = (el: Element, n: string) => [...el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((c) => (c.closest("label")?.textContent || "").includes(n));
const game = (id: string, name: string, o: object = {}) => ({ id, name, code: id, group_id: "g", status: "active", game_type: "stableford", created_by: "u1", played_at: day, course: "Oak", course_par: 72, holes_meta: H, teams: null, pairings: [], foursomes: null, ...o });
const row = (g: string, i: number, o: object = {}) => ({ id: `${g}-p${i}`, game_id: g, user_id: `u${i}`, display_name: N[i - 1], scores: [], putts: [], fairways: [], tee_group: 1, no_show: false, plays_along: false, handicap_index: 8, course_handicap: 8, rating: 72, slope: 113, tee_name: "Blue", ...o });
(async () => {
  // 1. a link or a notification to another game, with one under way on this phone
  seed(); Object.assign(db.tables, { games: [game("ga", "Morning game"), game("gb", "Second game")], game_players: [row("ga", 1), row("ga", 2), row("gb", 1), row("gb", 2)] });
  await act(async () => { await checkScoringDevice(require("@/lib/supabase").createClient(), "u1"); });
  const room = (id?: string) => <Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: false, isGroupAdmin: true, openGameId: id } as any)} />;
  let s = await open(room("ga")); ok(/Morning game/.test(s.el.textContent || ""), "the game under way is open"); s.unmount();
  s = await open(room("gb")); ok(/Second game/.test(s.el.textContent || "") && !/Morning game/.test(s.el.textContent || ""), "a link to the second game opens the second game"); s.unmount();

  // …in another club, and the same one a second time (cold review)
  db.tables.games.push({ ...game("gz", "Other club game"), group_id: "z" }); db.tables.game_players.push(row("gz", 1), row("gz", 2));
  const at = (club: string, id: string, visit: number) => <><Toaster /><ConfirmHost /><Tournaments {...({ session: { user: U }, activeGroupId: club, isAdmin: false, isGroupAdmin: true, openGameId: id, openGameVisit: visit } as any)} /></>;
  let go: (c: string, id: string, v: number) => void = nop; const Host = () => { const [x, set] = React.useState<[string, string, number]>(["g", "gb", 1]); go = (...n) => set(n); return at(...x); };
  s = renderScreen(<Host />); await settle(); await act(async () => { go("z", "gz", 2); }); await settle(); ok(/Other club game/.test(s.el.textContent || "") && /Scorecard/.test(s.el.textContent || ""), "a notification for a game in another club opens it, not that club's list");
  await tap(/^‹ Games/, s.el); ok(!/Scorecard/.test(s.el.textContent || ""), "back on the list"); await act(async () => { go("z", "gz", 3); }); await settle(); ok(/Scorecard/.test(s.el.textContent || ""), "the same notification opens it a second time");
  await act(async () => { go("g", "gz", 3); }); await settle(); ok(!/Scorecard/.test(s.el.textContent || ""), "changing club by hand shows that club's list"); s.unmount();

  // 2. a game made from a tee time: the organizer plays only if they signed up, and can tick themselves in
  let made: any = null; const fromTee = async () => { made = null; const x = await open(<TeeTimes user={U} activeGroupId="g" activeGroupName="LEMG" canManage onSpawnGame={(v) => { made = v; }} />); await tee(x.el); await tap(/^Create game/, x.el); x.unmount(); };
  const tee = async (el: Element) => { await act(async () => { ([...el.querySelectorAll("div")].filter((d) => /Saturday/.test(d.textContent || "") && d.style.cursor === "pointer").pop() as HTMLElement).click(); }); await settle(); };
  seed({ u2: "in", u3: "in", u5: "maybe" }); await fromTee(); s = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" seed={made} onCancel={nop} onCreated={nop} />); await tap(/Players/, s.el);
  ok(box(s.el, "Amit")?.checked === false && box(s.el, "Vik")?.checked === true && box(s.el, "Sam")?.checked === false, "an organizer who hasn't signed up isn't in the game");
  await act(async () => { box(s.el, "Amit")!.click(); }); await settle(); ok(box(s.el, "Amit")?.checked === true, "and can tick themselves in"); s.unmount();
  s = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" onCancel={nop} onCreated={nop} />); await tap(/Players/, s.el); ok(box(s.el, "Amit")?.checked === true && box(s.el, "Amit")!.disabled, "a game not made from a tee time: the organizer is in it, as before"); s.unmount();

  // 3. cancelling a tee time asks first
  seed({ u2: "in" }); s = await open(<TeeTimes user={U} activeGroupId="g" activeGroupName="LEMG" canManage onSpawnGame={nop} />); await tee(s.el); const st = () => db.tables.tee_times[0].status;
  await tap(/^Cancel this tee time$/, s.el); ok(st() === "upcoming" && await answer(false) && st() === "upcoming", "one tap cancels nothing; Keep it keeps it");
  await tap(/^Cancel this tee time$/, s.el); await answer(true); ok(st() === "cancelled", "and Cancel tee time cancels it"); s.unmount();

  // 4. a Cup session's teams are the captains' matchups (every format on a real database: ci/test_cup_e2e.sh)
  const plan = { matches: [{ n: 1, a: ["u1", "u5"], b: ["u4", "u6"] }], play_along: [], absent: [], a_confirmed_at: day, b_confirmed_at: day } as any, sides = { u1: "A", u3: "A", u5: "A", u2: "B", u4: "B", u6: "B" };
  const l = planToLineup(plan, "scramble", ["u1", "u3", "u5"], ["u2", "u4", "u6"]); ok(JSON.stringify(l.matches) === '[{"a":["u1","u5"],"b":["u4","u6"]}]' && l.exclude.sort().join() === "u2,u3", "the captains' matches are handed over, and who is in none");
  for (const f of ["scramble", "lowdown"] as const) {
    seed(); s = await open(<CreateGame user={U} displayName="Amit" activeGroupId="g" onCancel={nop} onCreated={nop} seed={{ course: "Oak", playDate: day, memberIds: Object.keys(sides), rosterIds: Object.keys(sides), outIds: [], guests: [], lineup: l, name: "Cup · Day 1", gameType: f, teamNames: { A: "Red", B: "Blue" }, participantTeams: sides,
      competitionSession: { sessionId: "s", competitionId: "c", name: "Day 1", sessionOrder: 1, format: f, scrambleTeamSize: 2, lowdownCount: f === "lowdown" ? 1 : undefined, playDate: day, pointsPerMatch: 1, plannedMatchCount: 1 } } as any} />);
    let sent: any = null; db.rpcs.create_game_complete = (a: any) => { sent = a; return { id: "new", code: "1" }; };
    await tap(/Teams$/, s.el); const t = s.el.textContent || ""; ok(/The captains’ matchups, from the Ryder Cup/.test(t) && !/The players changed/.test(t), `${f}: the Teams step says whose teams they are`);
    await tap(/Review$/, s.el); await tap(/^Create game$/, s.el); await answer(true); const by = new Map((sent?.p_players ?? []).map((r: any) => [String(r.user_id), r.user_id]));
    const got = (sent?.p_foursomes ?? []).map((x: any) => `${[...x.a].sort().join("+")} v ${[...x.b].sort().join("+")}`).join(" | "); ok(by.size === 6 && got === "u1+u5 v u4+u6", `${f}: created as the captains set it (${got || (s.el.textContent || "").slice(-300)})`); s.unmount();
  }

  // a player unticked and ticked again goes back to their own match; nobody else is moved, and what the organizer changed stays
  const cupSeed = (matches: { a: string[]; b: string[] }[], exclude: string[] = []) => ({ course: "Oak", playDate: day, memberIds: Object.keys(sides), rosterIds: Object.keys(sides), outIds: [], guests: [], lineup: { ...l, exclude, matches }, name: "Cup · Day 1", gameType: "scramble", teamNames: { A: "Red", B: "Blue" }, participantTeams: sides,
    competitionSession: { sessionId: "s", competitionId: "c", name: "Day 1", sessionOrder: 1, format: "scramble", scrambleTeamSize: 2, playDate: day, pointsPerMatch: 1, plannedMatchCount: 1 } }) as any;
  const cg = (sd: any) => open(<CreateGame user={U} displayName="Amit" activeGroupId="g" onCancel={nop} onCreated={nop} seed={sd} />);
  const teams = () => [...s.el.querySelectorAll("[data-scramble-team]")].map((x) => N.filter((n) => (x.textContent || "").includes(n)).join("+")).join(" v ");
  const flip = async (n: string) => { await act(async () => { box(s.el, n)!.click(); }); await settle(); };
  const M = [{ a: ["u1", "u5"], b: ["u4", "u6"] }];
  seed(); s = await cg(cupSeed(M)); await tap(/Players$/, s.el); await flip("Sam"); await flip("Sam"); await tap(/Teams$/, s.el); ok(teams() === "Amit+Sam v Ken+Omar", `Sam is back with Amit (${teams()})`);
  const pickTeam = async (n: string, label: RegExp) => { const sel = [...s.el.querySelectorAll<HTMLSelectElement>("[data-scramble-player] select")].find((x) => (x.closest("[data-scramble-player]")?.textContent || "").includes(n))!; const o = [...sel.options].find((x) => label.test(x.textContent || ""))!;
    await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!.call(sel, o.value); sel.dispatchEvent(new window.Event("change", { bubbles: true })); }); await settle(); };
  await pickTeam("Sam", /No team/); await tap(/Players$/, s.el); await tap(/Teams$/, s.el); ok(teams() === "Amit v Ken+Omar", `taken off a team by hand, he stays off (${teams()})`);
  await tap(/Players$/, s.el); await flip("Omar"); await flip("Omar"); await tap(/Teams$/, s.el); ok(teams() === "Amit v Ken+Omar", `Omar back in the game; Sam isn't moved (${teams()})`); s.unmount();

  // an unfinished setup: the organizer's own changes come back; teams from older matchups don't, and it says so
  seed(); s = await cg(cupSeed(M, ["u2", "u3"])); await tap(/Teams$/, s.el); await pickTeam("Sam", /No team/); await tap(/Review$/, s.el); await settle(60); const kept = Object.entries({ ...localStorage }); s.unmount();
  const resume = async (sd: any) => { seed(); for (const [k, v] of kept) localStorage.setItem(k, v as string); s = await cg(sd); await tap(/^Resume$/, s.el); await settle(30); await tap(/Teams$/, s.el); };
  await resume(cupSeed(M, ["u2", "u3"])); ok(teams() === "Amit v Ken+Omar" && !s.el.querySelector("[data-captains-reset]"), `resumed as he left it (${teams()})`);
  ok(["Vik", "Raj"].every((n) => !/No team/.test([...s.el.querySelectorAll("[data-scramble-player]")].find((x) => (x.textContent || "").includes(n))?.querySelector("select")?.selectedOptions[0]?.textContent || "")), "Vik and Raj still play along"); s.unmount();
  await resume(cupSeed([{ a: ["u1", "u3"], b: ["u4", "u6"] }], ["u2", "u5"])); ok(teams() === "Amit+Raj v Ken+Omar" && !!s.el.querySelector("[data-captains-reset]"), `the captains changed theirs meanwhile: theirs, and it says so (${teams()})`); s.unmount();

  // 212.221: straight from Game to Review, without opening Teams; the members quick, slow, or only at the second try (cold review: on a slow signal the captains' matchups were lost)
  const plan4 = { matches: [{ n: 1, a: ["u1", "u5"], b: ["u4", "u6"] }], play_along: [], absent: [], a_confirmed_at: day, b_confirmed_at: day } as any, plan1 = { ...plan4, matches: [{ n: 1, a: ["u1"], b: ["u4"] }, { n: 2, a: ["u5"], b: ["u6"] }] } as any;
  const four = ["u1", "u5", "u4", "u6"], tail = (e: Element) => (e.textContent || "").slice(-420), madeOf = (x: any) => (x?.p_foursomes?.length ? x.p_foursomes.map((f: any) => `${[...f.a].sort().join("+")} v ${[...f.b].sort().join("+")}`) : (x?.p_game?.pairings ?? []).map((m: any) => `${m.a} v ${m.b}`)).join(" | ");
  for (const [f, pl, want] of [["fourball", plan4, "u1+u5 v u4+u6"], ["match", plan1, "u1 v u4 | u5 v u6"]] as const) for (const how of ["quick", "slow", "second try"] as const) {
    seed(); let sent: any = null; db.rpcs.create_game_complete = (a: any) => { sent = a; return { id: "new", code: "1" }; };
    let late = how === "slow"; if (how === "slow") db.rpcs.group_roster = () => new Promise((r) => { const w = () => (late ? setTimeout(w, 0) : r(roster())); w(); }) as any;
    if (how === "second try") db.fault = (q) => (/group_roster|group_members/.test(q.label) ? "refused" : null);
    s = await cg({ ...cupSeed([]), memberIds: four, rosterIds: four, gameType: f, lineup: planToLineup(pl, f, ["u1", "u5"], ["u4", "u6"]), competitionSession: { sessionId: "s", competitionId: "c", name: "Day 1", sessionOrder: 1, format: f, playDate: day, pointsPerMatch: 1, plannedMatchCount: pl.matches.length } });
    await tap(/Review$/, s.el); await settle(20); if (how !== "quick") ok(!sent, `${f}, ${how}: waiting`); late = false; if (how === "second try") { db.fault = null; await tap(/^(Retry|Try again)$/, s.el); } await settle(40);
    ok(!/on a team yet|in a group yet|so far/.test(s.el.textContent || ""), `${f}, ${how}: Review has the captains' matchups (${tail(s.el)})`);
    await tap(/^Create game$/, s.el); await answer(true); ok(madeOf(sent) === want, `${f}, ${how}: created as they set them (${madeOf(sent)} ${JSON.stringify(sent)?.slice(0, 200)})`); s.unmount();
  }

  // 212.221: what a list leaves out (owner, Jan 1: "it seems like the workflows are clicking through but not checking for logic"): with somebody who shouldn't be there, always
  const opts = (sel: Element | null | undefined) => [...((sel as HTMLSelectElement | null)?.options ?? [])].map((o) => o.textContent).join(", ");
  seed({ u2: "in", u3: "in", u5: "maybe", u6: "out" }); await fromTee(); s = await cg(made); await tap(/Players/, s.el); const hostSel = () => [...s.el.querySelectorAll("select")].find((x) => /Guest of/.test(opts(x)));
  ok(opts(hostSel()) === "Guest of Raj, Guest of Vik", `a guest's host is one of the players, not the whole club, nor an organizer who isn't playing (${opts(hostSel())})`);
  const put = async (ph: string, v: string) => { const i = [...s.el.querySelectorAll("input")].find((x) => x.placeholder === ph)!; await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(i, v); i.dispatchEvent(new window.Event("input", { bubbles: true })); }); await settle(); };
  await put("Guest name", "Gus"); await put("Handicap index", "12"); await tap(/^\+ Add guest$/, s.el); ok(/guest of Raj/.test(s.el.textContent || ""), "and the host shown is the host saved"); s.unmount();
  const contest = async (extra: object[], me: object | null) => { seed(); Object.assign(db.tables, { games: [game("gq", "Pin game")], game_players: [...(me ? [row("gq", 1, me)] : []), row("gq", 2), row("gq", 3, { plays_along: true }), row("gq", 4, { no_show: true }), ...extra],
    game_contests: [{ id: "c1", game_id: "gq", kind: "ctp", label: "Closest", holes: [3], unit: "ft_in", better: "low", created_at: day }], game_contest_entries: [{ id: "e1", contest_id: "c1", hole: 3, player_id: "u3", player_name: "Raj", value: 10, voided: false }, { id: "e2", contest_id: "c1", hole: 3, player_id: "u2", player_name: "Vik", value: 50, voided: false }] });
    await act(async () => { await checkScoringDevice(require("@/lib/supabase").createClient(), "u1"); }); s = await open(room("gq")); };
  await contest([{ ...row("gq", 9), user_id: null, is_guest: true, display_name: "Gus" }, { ...row("gq", 8), user_id: null, is_guest: true, display_name: "Gil", plays_along: true }], {});
  ok(/— Vik/.test(s.el.textContent || "") && !/— Raj/.test(s.el.textContent || ""), "a closer ball by somebody who plays along doesn't lead the contest");
  await tap(/^Log$/, s.el); const whoSel = () => [...document.querySelectorAll("select")].find((x) => /Vik/.test(opts(x)) && !/Guest of/.test(opts(x)));
  ok(opts(whoSel()) === "Me (Amit), Vik, Gus (guest)", `a side contest result is for the players in the game (${opts(whoSel())})`); s.unmount();
  await contest([], null); await tap(/^Log$/, s.el); ok(opts(whoSel()) === "Vik", `an organizer who isn't playing can't log one for himself (${opts(whoSel())})`); s.unmount();

  // 5. making new matchups in Manage Game asks before it replaces the ones there
  const fs = [{ id: "match-1", name: "Match 1", a: ["u1", "u3"], b: ["u2", "u4"] }];
  for (const f of ["scramble", "fourball", "match"]) {
    const build = /Build (balanced matchups|balanced matches|even groups)/;
    seed(); let saved = 0; db.rpcs.apply_game_structure = db.rpcs.set_tee_groups = () => { saved++; return null; };
    Object.assign(db.tables, { games: [game("gc", "Cup game", { game_type: f, scramble_mode: "match", scramble_team_size: 2, teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], ...(f === "match" ? { pairings: [{ a: "u1", b: "u2" }, { a: "u3", b: "u4" }] } : { foursomes: fs }) })], game_players: [1, 2, 3, 4].map((i) => row("gc", i, { team: i % 2 ? "A" : "B" })) });
    await act(async () => { await checkScoringDevice(require("@/lib/supabase").createClient(), "u1"); });
    s = await open(room("gc")); await tap(/Manage game/, s.el); await tap(/^Teams & groups|^Matchups|Teams/, s.el); if (![...s.el.querySelectorAll("button")].some((b) => build.test(b.textContent || ""))) await tap(f === "match" ? /^Matchups$/ : /^Groups$/, s.el);
    await tap(build, s.el); ok(/Replace the matchups\?/.test(document.body.textContent || "") && await answer(false) && saved === 0, `${f}: the build button asks first; Keep them changes nothing`);
    await tap(build, s.el); await answer(true); ok(f === "match" || saved >= 1, `${f}: Replace makes new ones`); s.unmount();
  }
  report("found by clicking through");
})().catch((e) => { console.log(e); process.exit(1); });
