/** 212.207 (owner, Dec 29: "if a database request fails this must be made known to the user"). Real screens over a small database where
 * one request at a time is refused, or its connection dies. Whatever the request is, the person must be told — unless it is on the
 * short list of quiet ones below, each with its reason. Then: what stays on screen, what can't be changed meanwhile, Try again. */
import { db, reset, type Fault } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { Toaster } from "@/components/toast"; import { ConfirmHost } from "@/components/confirm";
import { must, hit, readOr, quiet } from "@/lib/db-read"; import { write } from "@/lib/db-write";
import { announce } from "@/lib/announce"; import { UnsentNotice } from "@/components/unsent-notice";
import { LoadNotice, useLoad } from "@/components/load-notice"; import { fetchAll } from "@/lib/fetch-all";
import { TeeTimes } from "@/components/tee-times"; import { Competitions } from "@/components/competitions"; import { GameList } from "@/components/game/game-list";
import { NotificationBell, NotificationsScreen, ActivityTab, AdminGroupsTab } from "@/components/manage"; import { TeeKindsEditor } from "@/components/tee-kinds-editor";
import { AdminFeedbackTab } from "@/components/feedback"; import { AdminPlayers } from "@/components/admin-players"; import { OrganizerConsole } from "@/components/organizer";
import { AchievementsWall } from "@/components/achievements"; import { PeerCardModal, PlayerCard } from "@/components/player-card"; import { GroupsPanel } from "@/components/groups";
import { ContestsSection, ContestHoleChip } from "@/components/contests-view"; import { CoursesLibrary } from "@/components/manage/courses"; import { MoneyTab } from "@/components/money";
import { TeeTimeGroups } from "@/components/game/group-times"; import { SeasonWrappedModal } from "@/components/season-wrapped"; import { Home } from "@/components/home"; import Tournaments, { CreateGame } from "@/components/tournaments"; import { saveAppBootCache } from "@/lib/draft"; import { checkScoringDevice } from "@/lib/scoring-device";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; const warn = console.warn, err = console.error; console.warn = () => {}; console.error = () => {};
const settle = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), U = { id: "u1", email: "amit@x.com" }, nop = () => {}, anop = async () => {};
const said = () => document.body.textContent || "", TOLD = /Couldn.t|couldn.t|wasn.t|can.t be (read|reached)/;
const tap = async (label: string | RegExp, root: ParentNode = document.body) => { const b = [...root.querySelectorAll("button")].filter((x) => (typeof label === "string" ? (x.textContent || "").trim() === label : label.test(x.textContent || ""))).pop() as HTMLButtonElement | undefined; if (!b) throw new Error(`no button ${label}`); await act(async () => { b.click(); }); await settle(); return b; };
const open = async (node: React.ReactElement) => { const s = renderScreen(<><Toaster />{node}</>); await settle(); return s; };
const seed = () => {
  reset(); localStorage.clear();
  const P = [["u1", "Amit", 8], ["u2", "Vik", 12], ["u3", "Raj", 15], ["u4", "Ken", 20]] as const, t = db.tables;
  t.profiles = P.map(([id, display_name, handicap_index]) => ({ id, display_name, handicap_index, account_status: "active", active_group_id: "g", is_admin: id === "u1", avatar_url: null }));
  t.groups = [{ id: "g", name: "LEMG", status: "active", is_test: false, tee_kinds: [{ k: "mm", label: "Major Monday", color: "gold", is_default: true }] }];
  t.group_members = P.map(([id], i) => ({ id: `m${i}`, group_id: "g", user_id: id, role: i ? "member" : "admin", status: "active", groups: t.groups[0], created_at: "2026-01-01" }));
  t.tee_times = [{ id: "tt", group_id: "g", seq: 7, kind: "mm", title: "Saturday", course: "Oak", play_date: day(3), tee_off_times: ["8:00"], status: "upcoming", max_spots: 8, created_by: "u1", captain_user_id: null, game_id: null, competition_id: "c", invite_only: false }];
  t.tee_time_rsvps = [{ id: "r1", tee_time_id: "tt", user_id: "u2", choice: "in", guest_names: ["Bob"], signup_order: 1 }];
  t.competitions = [{ id: "c", group_id: "g", name: "Trip Cup", status: "active", created_by: "u1", start_date: day(3), team_a_name: "Red", team_b_name: "Blue", schedule_status: "draft", tie_rule: "shared" }];
  t.competition_players = P.map(([id, n], i) => ({ id: `cp${i}`, competition_id: "c", user_id: id, display_name: n, team_key: i % 2 ? "B" : "A", is_captain: i < 2 }));
  t.competition_sessions = [{ id: "s", competition_id: "c", name: "Day 1", session_order: 1, format: "match", play_date: day(3), tee_time_id: "tt", game_id: null, points_per_match: 1, planned_match_count: 2 }, { id: "s2", competition_id: "c", name: "Day 2", session_order: 2, format: "match", play_date: day(4), tee_time_id: null, game_id: "gm", points_per_match: 1, planned_match_count: 2 }];
  t.games = [{ id: "gm", name: "Friday game", code: "123456", group_id: "g", status: "ended", game_type: "stableford", created_by: "u1", played_at: day(-2), course: "Oak", holes_meta: [], players_notified_at: "2026-12-01", created_at: "2026-12-01", flight_mode: "off" }];
  t.game_players = P.map(([id, n], i) => ({ id: `p${i}`, game_id: "gm", user_id: id, display_name: n, scores: [], putts: [], fairways: [], tee_group: 1, no_show: false, handicap_index: 8 }));
  t.rounds = [{ id: "rd", user_id: "u1", course: "Oak", played_at: `${new Date().getFullYear()}-05-01T12:00:00Z`, status: "final", game_id: "gm", deleted_at: null, course_par: 72, rating: 72, slope: 113, handicap_index: 8, course_handicap: 8 }];
  t.holes = Array.from({ length: 18 }, (_, i) => ({ id: `h${i}`, round_id: "rd", hole_number: i + 1, par: 4, stroke_index: i + 1, strokes: 5, putts: 2 }));
  t.notifications = [{ id: "n1", user_id: "u1", message: "Hello there", read: false, created_at: new Date().toISOString() }]; t.member_badges = [{ user_id: "u1", badge_key: "first_birdie", count: 1, best_round_id: "rd", last_earned_at: "2026-05-01" }];
  t.feedback = [{ id: "f1", body: "A bug", status: "new", created_at: "2026-12-01" }]; t.activity_log = [{ id: "a1", action: "game_ended", summary: "Ended the game", created_at: "2026-12-01" }];
  t.game_contests = [{ id: "k", game_id: "gm", label: "Closest to the pin", kind: "ctp", unit: "ft", holes: [3], created_at: "2026-12-01" }]; t.game_contest_entries = [{ id: "e", contest_id: "k", player_id: "p0", player_name: "Amit", hole: 3, value: 5 }];
  t.favorite_courses = [{ id: "co", name: "Oak", deleted: false, data: { name: "Oak", tees: [], holes: [] } }]; t.group_courses = [{ id: "gc", group_id: "g", course_id: "co" }];
  const roster = () => P.map(([id, display_name, handicap_index]) => ({ id, display_name, handicap_index, avatar_url: null }));
  Object.assign(db.rpcs, { group_roster: roster, group_pay_roster: roster, admin_list_users: () => P.map(([id, display_name]) => ({ id, display_name, email: `${display_name}@x.com`, account_status: "active", rounds_count: 1 })), admin_pending_signups: () => [], admin_group_overview: () => [{ group_id: "g", name: "LEMG", status: "active" }], group_badges: () => [], group_cards: () => [], season_club_stats: () => [], begin_account: () => ({ state: "active" }), claim_scoring_device: () => ({ active: true }) });
  (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
};
/** the requests a person isn't told about, and why */
const QUIET: Record<string, string> = {
  "rpc expire_support_sessions": "tidying", "rpc accept_group_email_invites": "tried on every open", "update profiles": "last active, remembered club", "rpc mark_active": "analytics", "insert activity_log": "a log",
};
const PLAY = { course_par: 72, allowance_pct: 100, holes_meta: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), scoring_version: 0 };
const only = (labels: string[]) => new Set(labels);
// the bell says it when it's opened (its own row); the "you owe" banner waits for a good read, and the Money tab says it; the scoring device has its own notice
const OPENING = only(["notifications", "expenses", "settlements", "group_guests", "rpc claim_scoring_device"]);
// how many rounds were posted: the last count stays, and deleting asks the server; side scores belong to alternate shot and scrambles only
const PLAYING = only(["rounds", "game_alt_shot_scores"]);
const SCREENS: [string, () => React.ReactElement, Set<string>?, ((s: HTMLElement) => Promise<unknown>)?][] = [
  ["Tee Times", () => <TeeTimes user={U} activeGroupId="g" activeGroupName="LEMG" canManage />],
  ["Ryder Cup list", () => <Competitions activeGroupId="g" user={U as any} canManage isSystemAdmin={false} selectedId={null} onSelected={nop} onOpenGame={nop} onCreateGame={nop} />],
  ["Ryder Cup", () => <Competitions activeGroupId="g" user={U as any} canManage isSystemAdmin={false} selectedId="c" onSelected={nop} onOpenGame={nop} onCreateGame={nop} />],
  // the list is whole without the summary line under each game
  ["Games", () => <GameList activeGroupId="g" onOpen={nop} onCreate={nop} displayName="Amit" />, only(["rounds", "holes"])],
  ["Notifications bell", () => <NotificationBell user={U} />, , (s) => tap("🔔", s).catch(() => tap(/🔔/, s))],
  ["Notifications", () => <NotificationsScreen user={U} />], ["Tee time types", () => <TeeKindsEditor groupId="g" groupName="LEMG" />], ["Feedback", () => <AdminFeedbackTab />], ["Activity log", () => <ActivityTab />],
  ["Clubs oversight", () => <AdminGroupsTab user={U} onEnterGroup={anop} onExitGroup={anop} onGroupsChanged={nop} />], ["Admin users", () => <AdminPlayers user={U} />], ["Flights", () => <OrganizerConsole gameId="gm" />],
  ["Badges", () => <AchievementsWall user={U} />], ["Your card", () => <PlayerCard user={U} profile={{ display_name: "Amit" }} />], ["Member card", () => <PeerCardModal member={{ user_id: "u2", profiles: { display_name: "Vik" } }} groupId="g" onClose={nop} />],
  ["Clubs", () => <GroupsPanel user={U} groups={[{ id: "g", name: "LEMG", role: "admin" }] as any} activeGroupId="g" onGroupsChanged={nop} onActiveGroupChange={nop} onGroupDeleted={nop} />, only(["rpc club_pending_signups"])],
  ["Side contests", () => <ContestsSection {...({ gameId: "gm", players: [], holesMeta: [{ n: 3, par: 3, si: 1 }], userId: "u1", myName: "Amit", isOrganizer: true, active: true } as any)} />], ["Side contest on a hole", () => <ContestHoleChip gameId="gm" hole={3} players={[]} userId="u1" myName="Amit" canLogOthers={false} />, only(["game_contests", "game_contest_entries"])],   // the panel says it
  ["Groups on a tee time", () => <TeeTimeGroups gameId="gm" times={["8:00"]} />], ["Money", () => <MoneyTab user={U} activeGroup={{ id: "g", name: "LEMG", role: "admin" }} />, only(["rpc group_pay_roster"])],   // that one has a second way to ask
  ["Season Wrapped", () => <SeasonWrappedModal year={new Date().getFullYear()} rounds={db.tables.rounds as any} userId="u1" name="Amit" onClose={nop} />],
  ["Opening the app", () => <Home session={{ user: { id: "u1", email: "amit@x.com", user_metadata: {} } }} />, OPENING],
  ["A finished game", () => <Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: true, isGroupAdmin: true, openGameId: "gm" } as any)} />],
  ["A game being played", () => { Object.assign(db.tables.games[0], { status: "active", ...PLAY }); return <Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: false, isGroupAdmin: true, openGameId: "gm" } as any)} />; }, PLAYING],
  ["Create game", () => <CreateGame {...({ user: U, displayName: "Amit", activeGroupId: "g", onCancel: nop, onCreated: nop } as any)} />, only(["rpc group_roster"])],   // a second way to ask; both failing is below
  ["Courses", () => <CoursesLibrary {...({ user: U, activeGroupId: "g", isGroupAdmin: true } as any)} />],
];
(async () => {
  // ---- the ways to ask ----
  seed(); const T = await open(<div />), games = (): any => client.from("games"); const { createClient } = require("@/lib/supabase"), client: any = createClient();
  ok((await must(games().select("*")) as any[]).length === 1, "must gives the rows"); db.fault = () => "refused"; ok(await must(games().select("*")).then(() => false, (e: any) => e.code === "XX000"), "must throws a refusal, with its code");
  db.fault = () => "dropped"; let r: any; await act(async () => { r = await readOr(games().select("*"), "Couldn't load X", "none"); }); ok(r === "none" && /Couldn't load X\. Check your connection/.test(said()), "readOr says it and falls back");
  ok((await quiet<any>(games().select("*"), "x"))?.data === null && await quiet(Promise.reject(new Error("x")), "x") === null, "quiet never throws"); await act(async () => { r = await write(games().update({ name: "Z" }).eq("id", "gm"), "Couldn't rename"); }); ok(r === false && /Couldn't rename/.test(said()), "a dropped save is said");
  db.fault = () => "zero"; await act(async () => { r = await write(hit<any>(games().update({ name: "Z" }, { count: "exact" }).eq("id", "gm")), "Couldn't change it"); }); ok(r === false && /Couldn't change it/.test(said()) && db.tables.games[0].name === "Friday game", "a save that changed nothing isn't a save");
  db.fault = null; ok(await write(hit<any>(games().update({ name: "Z" }, { count: "exact" }).eq("id", "gm")), "no") && db.tables.games[0].name === "Z", "and one that did, is"); T.unmount();

  // ---- every screen, every request it makes, one at a time, both ways ----
  let tried = 0;
  for (const [name, node, extra, then] of SCREENS) {
    seed(); const s = await open(node()); if (then) await then(s.el); const labels = [...new Set(db.log.map((x) => x.label))]; ok(!TOLD.test(said()), `${name}: nothing to report when everything works (${said().match(/.{0,40}(Couldn.t|couldn.t|wasn.t).{0,60}/)?.[0] ?? ""})`); s.unmount();
    ok(labels.length > 0, `${name}: it asks for something`);
    for (const label of labels) for (const how of ["refused", "dropped"] as Fault[]) {
      seed(); db.fault = (q) => (q.label === label ? how : null); const x = await open(node()); if (then) await then(x.el).catch(nop); tried++;
      const told = TOLD.test(said()), quietly = !!QUIET[label] || !!extra?.has(label);
      ok(quietly || told, `${name}: "${label}" ${how} — the person is told`); x.unmount();
    }
  }
  ok(tried > 100, `${tried} single failures tried`);

  // ---- tee times: the last good copy stays, nothing can be changed, Try again brings it back ----
  seed(); let s = await open(SCREENS[0][1]()); await act(async () => { ([...s.el.querySelectorAll("div")].filter((d) => /Saturday/.test(d.textContent || "") && d.style.cursor === "pointer").pop() as HTMLElement).click(); }); await settle();
  await tap(/Sign.?ups/i, s.el); ok(/Vik/.test(s.el.textContent || "") && /Bob/.test(s.el.textContent || ""), "Vik is in, with Bob");
  db.tables.tee_times[0].title = "Changed"; db.fault = (q) => (q.label === "tee_time_rsvps" ? "refused" : null); await tap("Mark out", s.el);   // the save goes through, the reload after it fails
  const box = s.el.querySelector('[data-refresh-failed="tee times"]'); ok(!!box && /Couldn.t refresh.*This is from \d+:\d\d [AP]M\. You can.t change sign-ups until it reloads\./.test(box.textContent || ""), `mockup 12 (${box?.textContent})`);
  ok(/Saturday/.test(s.el.textContent || "") && /Vik/.test(s.el.textContent || ""), "the last good copy is whole: not half new, half old"); const n = db.log.filter((x) => x.kind === "write").length;
  const inBtn = [...s.el.querySelectorAll("button")].filter((b) => /^(Mark (in|out)|In)$/.test(b.textContent || "")); for (const b of inBtn) await act(async () => { b.click(); }); await settle();
  ok(inBtn.length > 0 && db.log.filter((x) => x.kind === "write").length === n && /couldn't be refreshed/.test(said()), "no answer can be changed on an old copy"); ok(db.tables.tee_time_rsvps[0].guest_names.join() === "Bob", "and Bob is still Vik's guest");
  db.fault = null; await tap("Try again", s.el); ok(!s.el.querySelector("[data-refresh-failed]") && /Changed/.test(s.el.textContent || ""), "Try again brings the list back"); s.unmount();
  // 212.220: the notice says which of the three it is; a fault of BNN's own never blames the signal
  for (const [why, want, not] of [[new TypeError("Load failed"), "Check your signal and try again.", "error code"], [undefined, "Check your signal and try again.", "error code"],
    [{ code: "42703", message: "column tee_time_invites.id does not exist" }, "This is a fault in BNN, not your signal, and trying again won't fix it. Please report it with this: column tee_time_invites.id does not exist (error code 42703)", "Check your signal"],
    [{ code: "42501", message: "permission denied for table x" }, "You may not have permission for this. Ask a group admin. (error code 42501)", "signal"], [{ code: "57014", message: "canceling statement" }, "The server had a problem. Try again in a minute. (error code 57014)", "signal"]] as const)
    for (const at of [null, new Date()]) { const n = renderScreen(<LoadNotice state={{ failed: true, at, why }} what="tee times" onRetry={() => {}} />), t = n.el.textContent || ""; ok(t.includes(want) && !t.includes(not) && t.includes("Try again"), `${want} — ${t}`); n.unmount(); }
  { let e: any; try { await fetchAll(async () => ({ data: null, error: { code: "42703", message: "no such column" } })); } catch (x) { e = x; } ok(e?.code === "42703", "the paged reader keeps the code"); }
  seed(); db.fault = (q) => (q.label === "tee_times" ? "dropped" : null); s = await open(SCREENS[0][1]()); ok(/Couldn.t load tee times.*Check your signal and try again/.test(s.el.textContent || "") && !/Nothing here yet/.test(s.el.textContent || ""), "mockup 13, and never “Nothing here yet”"); s.unmount();

  // ---- the Cup: its game can't be made from an old field ----
  seed(); let made = 0; const cup = <Competitions activeGroupId="g" user={U as any} canManage isSystemAdmin={false} selectedId="c" onSelected={nop} onOpenGame={nop} onCreateGame={() => { made++; }} />;
  s = await open(cup); db.fault = (q) => (q.label === "competition_session_pairings" ? "refused" : null); await tap(/Refresh/, s.el); ok(!!s.el.querySelector("[data-refresh-failed]") && /Trip Cup/.test(s.el.textContent || ""), "the Cup stays on screen, marked"); 
  const mk = [...s.el.querySelectorAll("button")].find((b) => /(Set up|Create).*game/i.test(b.textContent || "")); if (mk) { await act(async () => { mk.click(); }); await settle(); } ok(!!mk && made === 0, "no game is made without the captains' matchups"); s.unmount();

  // ---- tee time types: a failed read can't be saved over the club's own ----
  seed(); db.fault = (q) => (q.label === "groups" ? "refused" : null); s = await open(<TeeKindsEditor groupId="g" groupName="LEMG" />); ok(![...s.el.querySelectorAll("button")].some((b) => /save/i.test(b.textContent || "")), "nothing to save"); db.fault = null; await tap("Try again", s.el); ok([...s.el.querySelectorAll("input")].some((i) => i.value === "Major Monday"), "then the club's own types"); s.unmount();

  // ---- a game: who keeps score, the public link ----
  seed(); db.fault = (q) => (/group_roster|group_members/.test(q.label) ? "refused" : null); s = await open(<CreateGame {...({ user: U, displayName: "Amit", activeGroupId: "g", onCancel: nop, onCreated: nop } as any)} />); ok(/Couldn.t load your club.s members/.test(said()), "Create game: no members to pick is explained"); s.unmount();
  const live = (o: object = {}) => { seed(); Object.assign(db.tables.games[0], { status: "active", teams: [], pairings: [], foursomes: null, ...PLAY, ...o }); return open(<Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: false, isGroupAdmin: true, openGameId: "gm" } as any)} />); };
  s = await live({ share_token: "tok", lineup_slug: "slug" }); await tap(/Manage game/, s.el); await tap(/Review/, s.el).catch(nop);
  const stop = /Stop sharing/, faultOnce = (label: string, how: Fault) => { db.fault = (q) => (q.label === label ? how : null); };
  ok([...s.el.querySelectorAll("button")].some((b) => stop.test(b.textContent || "")), "the links are on"); faultOnce("rpc set_game_share", "refused"); await tap(stop, s.el);
  ok(/The link is still on, and anyone who has it can open it/.test(said()) && [...s.el.querySelectorAll("button")].some((b) => stop.test(b.textContent || "")), "turning it off failed: it says the link still works");
  db.fault = (q) => (q.label === "rpc set_game_share" || q.label === "games" ? "dropped" : null); await tap(stop, s.el); ok(/Couldn't confirm the link is off, so anyone who has it may still open it/.test(said()), "no way to know: it says that too");
  db.fault = (q) => { if (q.label === "rpc set_game_share") { Object.assign(db.tables.games[0], { share_token: null, lineup_slug: null }); return "dropped"; } return null; }; await tap(stop, s.el); ok(/Turn on the share links/.test(s.el.textContent || "") && !/still on/.test(s.el.textContent || ""), "the change landed and only the answer was lost: it shows as off"); s.unmount();

  const phone = async () => { await act(async () => { await checkScoringDevice(client, "u1"); }); }; seed(); await phone();
  s = await live({ marker_user_id: null }); await phone(); await act(async () => {}); await tap(/Need to fix a score/, s.el); await tap(/Open the Group Card|Group Card/, s.el); db.fault = (q) => (/rpc claim_/.test(q.label) ? "refused" : null); await tap(/^I'll keep score$/, s.el); ok(/You're not keeping score/.test(said()), "taking over scoring that failed is said"); await tap(/Need to fix a score/, s.el).catch(nop); await tap(/Open the Group Card/, s.el); ok(!db.tables.games[0].marker_user_id && [...s.el.querySelectorAll("button")].some((b) => b.textContent === "I'll keep score"), "and nobody is shown as keeping it"); s.unmount();
  // ending the game: the scores are saved, the announcement isn't
  s = await live({ status: "active" }); await phone(); db.rpcs.finish_game_and_post_rounds = () => { db.tables.games[0].status = "ended"; return null; }; (globalThis as any).fetch = async (u: string) => (/completed/.test(u) ? { ok: false, status: 502, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({}) });
  await tap(/End game for everyone/, s.el); for (let k = 0; k < 3 && db.tables.games[0].status !== "ended"; k++) await tap(/^(End|Yes|Confirm|Continue|End anyway|End game|End the game|Finish).*/).catch(nop);
  ok(db.tables.games[0].status === "ended", "the game ended"); ok(/Results announcement couldn.t be sent/.test(s.el.textContent || "") && !!s.el.querySelector("[data-send-again]"), "mockup 14 on the game itself"); (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({ announced: "final" }) }); await tap("Send again", s.el); ok(!s.el.querySelector("[data-unsent]"), "Send again sends it"); s.unmount();

  // ---- saves that didn't: the screen goes back ----
  for (const how of ["refused", "dropped", "zero"] as Fault[]) {
    seed(); s = await open(<AdminFeedbackTab />); db.fault = (q) => (q.label === "update feedback" ? how : null); const b = [...s.el.querySelectorAll("button")].filter((x) => /^(Triage|Triaged|Done|Mark done)/.test(x.textContent || "")).pop()!; await act(async () => { b.click(); }); await settle();
    ok(/Couldn't change that status/.test(said()) && db.tables.feedback[0].status === "new", `feedback status ${how}: said, and put back`); s.unmount();
    seed(); s = await open(<NotificationsScreen user={U} />); db.fault = (q) => (q.label === "update notifications" ? how : null); await tap("Mark all read", s.el); ok(how === "zero" ? !/Couldn't/.test(said()) : /Couldn't mark them as read/.test(said()) && /1 unread/.test(s.el.textContent || ""), `mark all read ${how}`); s.unmount();
  }

  // ---- mockups 14 and 15: telling the players ----
  seed(); let answer: any = { ok: false, status: 502, json: async () => ({ error: "x" }) }, calls = 0; (globalThis as any).fetch = async () => { calls++; if (answer === "dead") throw new TypeError("Load failed"); return answer; };
  s = await open(<><UnsentNotice kind="game" id="gm" /><UnsentNotice kind="cup" id="c" /></>); ok(!s.el.querySelector("[data-unsent]"), "nothing to say yet");
  let sent: any; await act(async () => { sent = await announce("game", "gm"); }); const g = () => s.el.querySelector('[data-unsent="game"]')?.textContent || "", cN = () => s.el.querySelector('[data-unsent="cup"]')?.textContent || "";
  ok(sent === false && /Game saved\. Results announcement couldn.t be sent\.The scores are safe\. The players may not have been told yet\.Send again/.test(g()) && !cN(), `mockup 14 on a server error (${g()})`);
  ok(/game:gm/.test(localStorage.getItem("bnn_unsent_announcements_v1") || ""), "kept on the phone, so it survives closing the app"); s.unmount(); s = await open(<><UnsentNotice kind="game" id="gm" /><UnsentNotice kind="cup" id="c" /></>); ok(/Send again/.test(g()), "still there when the game is opened again");
  answer = "dead"; await tap("Send again", s.el); ok(/Still couldn.t send it/.test(g()), "a dead connection is said too"); answer = { ok: true, status: 200, json: async () => ({ announced: "final", cup: { id: "c", failed: true } }) }; await tap("Send again", s.el);
  ok(!g() && /The Ryder Cup is final, but its players weren.t told\.The result is saved\.Send again/.test(cN()), `the game went out, the Cup didn't: mockup 15 (${cN()})`); answer = { ok: true, status: 200, json: async () => ({ announced: "final" }) }; await tap("Send again", s.el); ok(!cN() && localStorage.getItem("bnn_unsent_announcements_v1") === "{}" && calls === 4, "sent, and gone"); s.unmount();

  // ---- an older answer never replaces a newer one ----
  let go: ((v: string) => void)[] = [], run: any; const L = () => { const ls = useLoad(), [v, set] = React.useState("—"); run = (k: string) => ls.run(k, async () => { const x = await new Promise<string>((res) => go.push(res)); if (x === "!") throw new Error("no"); return () => set(x); }); return <><b>{v}</b><LoadNotice state={ls} what="it" onRetry={nop} /></>; };
  s = await open(<L />); await act(async () => { void run("a"); void run("a"); }); await act(async () => { go[1]("new"); }); await act(async () => { go[0]("old"); }); ok(s.el.querySelector("b")!.textContent === "new", "the newer answer stands"); await act(async () => { void run("a"); void run("a"); }); await act(async () => { go[2]("slow"); }); ok(s.el.querySelector("b")!.textContent === "slow", "on a slow line an answer shows even though another load has started"); go = go.slice(2, 4); await act(async () => { go[1]("x"); }); await act(async () => { void run("b"); }); await act(async () => { go[2]("!"); }); ok(/Couldn.t load it/.test(s.el.textContent || ""), "another club's copy has no time to show"); s.unmount();

  // ---- the Courses tab (owner, Dec 30): the row opens the course, the buttons are inside; and the yards follow a hole ----
  seed(); db.tables.favorite_courses[0].data = { name: "Oak", tees: [{ name: "Blue", rating: 72, slope: 130, par: 72, yardages: Array(18).fill(400) }, { name: "White", rating: 70, slope: 120, par: 72, yardages: Array(18).fill(350) }], holes: PLAY.holes_meta } as any;
  const lib = async () => { const x = await open(<><ConfirmHost /><CoursesLibrary {...({ user: U, activeGroupId: "g", isGroupAdmin: true } as any)} /></>); return x; }; s = await lib(); const rowEl = () => s.el.querySelector("[data-course-row]")!;
  ok(!!rowEl() && !/View or edit|Remove from club/.test(rowEl().textContent || ""), "a club course is one row, no buttons"); await tap(/Oak/, rowEl()); ok(!!s.el.querySelector("[data-tee-list]") && !!s.el.querySelector("[data-course-remove]"), "it opens, and Remove is there");
  const yd = (l: string) => [...s.el.querySelectorAll(`[data-yards="${l}"]`)].map((x) => x.textContent).join(); ok(yd("OUT") === "3,600,3,150", `before: ${yd("OUT")}`); await tap("Edit tee", s.el.querySelector('[data-tee-card="0"]')!);
  const hole = s.el.querySelector('[data-yard="2"]') as HTMLInputElement; await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(hole, "100"); hole.dispatchEvent(new Event("input", { bubbles: true })); }); await settle(2);
  ok(yd("OUT") === "3,300" && yd("IN") === "3,600" && yd("TOTAL") === "6,900", `300 yards off hole 3: ${yd("OUT")} / ${yd("IN")} / ${yd("TOTAL")}`); await tap("Done", s.el); ok(yd("OUT") === "3,300,3,150" && yd("TOTAL") === "6,900,6,300", `and on the course's list of tees (${yd("TOTAL")})`);
  const sure = async () => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent === "Remove from club" && !x.hasAttribute("data-course-remove"))!; await act(async () => { b.click(); }); await settle(); };
  await tap("Remove from club", s.el.querySelector("[data-tee-list]")!.parentElement!); ok(db.tables.group_courses.length === 1, "Remove asks first"); db.fault = (q) => (q.label === "delete group_courses" ? "refused" : null); await sure(); ok(/Couldn't remove this course/.test(said()) && !!s.el.querySelector("[data-course-remove]"), "refused: said, and the course stays open");
  db.fault = null; await tap("Remove from club", s.el.querySelector("[data-tee-list]")!.parentElement!); await sure(); ok(db.tables.group_courses.length === 0 && !s.el.querySelector("[data-course-remove]"), "removed, and back on the list"); s.unmount();

  // ---- a slow first load: loading, never "Nothing here yet", and a link waits for it (cold review) ----
  // a score on a bad signal: no toast about members nobody is adding
  s = await live({}); await phone(); db.fault = () => "dropped"; await tap(/^Results$/, s.el); await act(async () => { window.dispatchEvent(new Event("focus")); }); await settle(); ok(!/members you can add/.test(said()), "playing on a dead signal says nothing about members"); s.unmount();
  // another account on this phone never sees the last one's clubs
  localStorage.clear(); saveAppBootCache({ profile: { id: "other" }, groups: [{ id: "x", name: "Not Yours" }], activeGroupId: "x" }); saveAppBootCache({ profile: { id: "u1" } }); ok(!/Not Yours/.test(JSON.stringify({ ...localStorage })), "another account's clubs are dropped");

  // ---- opening the app ----
  const home = () => open(<Home session={{ user: { id: "u1", email: "amit@x.com", user_metadata: {} } }} />);
  for (const how of ["refused", "dropped"] as Fault[]) {
    seed(); db.fault = (q) => (q.label === "profiles" || q.label === "rpc begin_account" ? how : null); s = await home(); ok(/Couldn.t load your account/.test(said()) && !/Waiting for approval/i.test(said()), `account ${how}, nothing on the phone: not "Waiting for approval"`); db.fault = null; await tap("Try again", s.el); ok(/LEMG/.test(said()), "and Try again opens the app"); s.unmount();
    seed(); saveAppBootCache({ profile: { ...db.tables.profiles[0] }, groups: [{ id: "g", name: "LEMG", role: "admin" }], activeGroupId: "g" }); db.fault = (q) => (q.label === "profiles" ? how : null); s = await home(); ok(/LEMG/.test(said()) && /Couldn.t refresh/.test(said()), `account ${how}, with a copy: the app opens and says so`); s.unmount();
    seed(); db.fault = (q) => (q.label === "group_members" ? how : null); s = await home(); ok(/Couldn.t load your clubs/.test(said()), `clubs ${how}: not "no clubs"`); s.unmount();
    for (const what of ["rounds", "holes"]) { seed(); db.fault = (q) => (q.label === what ? how : null); s = await home(); ok(/Couldn.t load your rounds/.test(said()), `${what} ${how}: not an empty history`); s.unmount(); }
  }
  seed(); s = await home(); ok(!/Couldn.t/.test(said()) && /LEMG/.test(said()), `everything works: nothing to say (${said().match(/.{0,40}Couldn.t.{0,60}/)?.[0] ?? ""})`); s.unmount();
  console.warn = warn; console.error = err; report("failures shown");
})().catch((e) => { console.log(e); process.exit(1); });
