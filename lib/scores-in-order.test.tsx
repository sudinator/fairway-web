/** 212.209 (owner, Dec 30: "A Scramble score correction can be undone by an earlier save … it could happen with any game"). The real
 * scorecard, over a small database that answers when the test says so. ci/assert-scores-in-order.sql is the server's half. */
import { db, reset } from "./fail-db";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import Tournaments from "@/components/tournaments"; import { GameList } from "@/components/game/game-list"; import { ConfirmHost } from "@/components/confirm"; import { Toaster } from "@/components/toast"; import { createClient } from "@/lib/supabase"; import { checkScoringDevice } from "@/lib/scoring-device";
import { loadAltShotDrafts } from "@/lib/alt-shot-side-scores"; import { createTeamScoreWriter } from "@/lib/team-score-sync"; import { scoringMemory } from "@/lib/scoring-memory"; import { canSendScore } from "@/lib/score-owner"; import { saveGameScores, saveSyncedWatermark, loadSyncedWatermark, markUnsure, loadUnsure, mergeBase, ownUnsure, rowPendingHoles } from "@/lib/draft"; import { mergeBackupRow } from "@/lib/golf"; import { unfinishedLine } from "@/lib/unfinished-game"; import { byYear, openAtFirst } from "@/lib/by-year"; import { todayLocalStr } from "@/lib/game-utils"; import { isScoreSave, nextSaveNumber, SCORE_SAVES } from "@/lib/save-numbers";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; console.warn = () => {}; const err = console.error; console.error = () => {};
const wait = async (ms = 0, n = 12) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, ms / n)); }); };
const U = { id: "u1", email: "a@x.com" }, N = ["Amit", "Vik", "Raj", "Ken"];
type Held = { name: string; args: any; answer: () => Promise<void> };
let line: Held[] = []; let hold = true, run = 0, GM = "gm";   // each case its own game: a room that was left goes on in the background, as in the app
const land = (name: string, args: any) => {   // what the server does with it
  const t = db.tables; if (name === "save_game_score_bundle") { const p = t.game_players.find((x) => x.id === args.p_player)!; Object.assign(p, args.p_patch); return { ...p }; }
  const same = (r: any) => r.foursome_id === args.p_foursome_id && r.side === args.p_side && r.hole_index === args.p_hole_index;
  t.game_alt_shot_scores = [...t.game_alt_shot_scores.filter((r) => !same(r)), { game_id: GM, foursome_id: args.p_foursome_id, side: args.p_side, hole_index: args.p_hole_index, strokes: args.p_strokes, drive_key: args.p_drive_key ?? null }]; return null;
};
const save = (name: string) => (args: any) => ((args.p_game ?? args.p_player.replace(/^p\d+-/, "gm")) !== GM ? new Promise(() => {}) : hold ? new Promise((done) => {
  const h: Held = { name, args, answer: async () => { line = line.filter((x) => x !== h); await act(async () => { done(land(name, args)); }); const n = line.length; await wait(); for (let i = 0; i < 20 && line.length === n && loadAltShotDrafts(GM).length; i++) await wait(20, 2); } }; line.push(h);
}) : land(name, args));
const seed = (game_type: string, o: object = {}) => {
  reset(); localStorage.clear(); line = []; hold = true; GM = `gm${++run}`; const t = db.tables;
  const roster = () => N.map((display_name, i) => ({ id: `u${i + 1}`, display_name, handicap_index: 10, avatar_url: null }));
  t.profiles = roster(); t.groups = [{ id: "g", name: "LEMG", status: "active", is_test: false }]; t.group_members = N.map((_, i) => ({ id: `m${i}`, group_id: "g", user_id: `u${i + 1}`, role: "member", status: "active" }));
  t.games = [{ id: GM, name: "Game", code: "123456", group_id: "g", status: "active", game_type, created_by: "u1", played_at: "2026-12-30", course: "Oak", course_par: 72, allowance_pct: 100, scoring_version: 0, holes_meta: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), players_notified_at: "2026-12-01", created_at: "2026-12-01", flight_mode: "off", marker_user_id: "u1", pairings: [], teams: [],
    foursomes: /scramble|alt_shot/.test(game_type) ? [{ id: "f1", a: ["u1", "u2"], b: ["u3", "u4"] }] : [], scramble_team_size: 2, scramble_min_drives: 3, ...o }];
  t.game_players = N.map((display_name, i) => ({ id: `p${i}-${run}`, game_id: GM, user_id: `u${i + 1}`, display_name, scores: [], putts: [], fairways: [], penalties: [], sand: [], tee_group: 1, is_marker: i === 0, no_show: false, is_guest: false, handicap_index: 10, course_handicap: 10, course_handicap_source: "derived", rating: 72, slope: 113, start_hole: null, team: i < 2 ? "A" : "B" }));
  t.game_alt_shot_scores = []; t.rounds = []; t.favorite_courses = []; t.group_courses = [];
  Object.assign(db.rpcs, { group_roster: roster, claim_scoring_device: () => ({ active: true }), begin_account: () => ({ state: "active" }) }); for (const n of SCORE_SAVES) db.rpcs[n] = save(n);
  (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
};
const room = async () => { const s = renderScreen(<><Toaster /><Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: false, isGroupAdmin: false, openGameId: GM } as any)} /></>); await act(async () => { await checkScoringDevice(createClient() as any, "u1"); }); await wait(); return s; };
const button = (l: RegExp, root: ParentNode = document) => [...root.querySelectorAll("button")].filter((b) => l.test((b.textContent || "").trim())).pop() as HTMLButtonElement | undefined;
const press = async (b: Element | undefined | null, what: string) => { if (!b) throw new Error(`no ${what}`); await act(async () => { (b as HTMLElement).click(); }); await wait(12); };
const editor = () => document.querySelector("[data-hole-editor]")!;
const pick = (n: number | RegExp) => press([...editor().querySelectorAll("button")].find((b) => (typeof n === "number" ? new RegExp(`^${n}(\\D|$)`) : n).test((b.textContent || "").trim())), `score ${n}`);
const openHole1 = async (el: HTMLElement) => { if (!el.querySelector("#grphole-0")) await press(button(/^Group Card/, el), "group card"); const row = el.querySelector("#grphole-0")!, cells = [...row.querySelectorAll("[data-hole-cell], [data-scramble-cell]")]; for (const c of cells.length ? cells : [...row.querySelectorAll("*")]) { if (!editor()) await act(async () => { (c as HTMLElement).click(); }); } await wait(); if (!editor()) throw new Error("no hole editor"); };
const team = () => db.tables.game_alt_shot_scores.map((r) => `${r.strokes}${r.drive_key ? `:${r.drive_key}` : ""}`).join();
const drafts = () => loadAltShotDrafts(GM).map((d) => d.strokes).join();
(async () => {
  for (const type of ["scramble", "alt_shot"]) {
    seed(type); let s = await room(); await openHole1(s.el); await pick(4); ok(line.length === 1 && line[0].args.p_strokes === 4, `${type}: 4 is sent (${line.map((x) => x.args.p_strokes)})`);
    await pick(5); ok(line.length === 1, `${type}: the correction waits for the answer to the 4, so it can't be overtaken`); ok(drafts() === "5", "the phone keeps the 5");
    await line[0].answer(); ok(drafts() === "5" && line.length === 1 && line[0].args.p_strokes === 5, `${type}: the answer to the 4 doesn't delete the 5; the 5 goes next (${drafts()})`);
    await line[0].answer(); ok(team() === "5" && drafts() === "" && !line.length, `${type}: 5 on the server, nothing left on the phone (${team()})`); s.unmount(); s = await room(); ok(team() === "5", "reopened: still 5"); s.unmount();

    // three quick taps of + : only the first and the newest are sent
    seed(type); s = await room(); await openHole1(s.el); await pick(/^\+$|^＋$/); await pick(/^\+$|^＋$/); await pick(/^\+$|^＋$/); const first = line[0].args.p_strokes; await line[0].answer(); ok(line[0].args.p_strokes === first + 2, `${type}: + + + sends the first, then the newest (${first}, ${line[0].args.p_strokes})`); await line[0].answer(); ok(team() === String(first + 2) && !line.length, "and nothing in between"); s.unmount();

    // no answer, then a correction, then the app is closed: the phone has it and sends it when opened again
    seed(type); s = await room(); await openHole1(s.el); await pick(4); await pick(6); s.unmount(); line = []; hold = false; s = await room(); await wait(300); ok(team() === "6" && drafts() === "", `${type}: closed before the answer: the 6 goes on the next open (${team()})`); s.unmount();

    // refused: kept, said, and sent again later; "Sync now" covers team scores too
    seed(type); s = await room(); db.fault = (q) => (/_fenced/.test(q.label) ? "refused" : null); await openHole1(s.el); await pick(5); ok(drafts() === "5", "refused: kept on the phone"); ok(/Saving|Retrying|not synced yet/.test(s.el.textContent || "") && !!button(/^Sync now/, s.el), `${type}: Sync now is offered`);
    db.fault = null; hold = false; await press(button(/^Sync now/, s.el), "Sync now"); await wait(60); ok(team() === "5" && drafts() === "", `${type}: Sync now sends it`); s.unmount();
  }

  // whose drive: tapped right after the score
  seed("scramble"); let s = await room(); await openHole1(s.el); await pick(4); await press([...document.querySelectorAll("[data-scramble-drives] button")][0], "a drive"); await line[0].answer(); await line[0].answer(); ok(team() === "4:u1", `the score and the drive both land (${team()})`); s.unmount();

  // a hole entered before a reset is dropped, not sent
  seed("scramble"); db.tables.games[0].scoring_version = 1; localStorage.clear(); s = await room(); { const { saveAltShotDraft } = await import("@/lib/alt-shot-side-scores"); saveAltShotDraft(GM, { foursomeId: "f1", side: "a", holeIndex: 0, strokes: 9, at: 1, scoringVersion: 0 }); } hold = false; await act(async () => { window.dispatchEvent(new Event("focus")); }); await wait(60); ok(team() === "" && drafts() === "", `from before the reset: gone (${team()}|${drafts()})`); s.unmount();

  // every other kind of game: one card per player, the line it always had
  for (const type of ["stroke", "stableford", "match", "fourball", "skins", "trifecta", "colosseum", "lowdown"]) {
    seed(type); s = await room(); await openHole1(s.el); await pick(4); await pick(5); ok(line.length === 1 && line[0].args.p_patch.scores[0] === 4, `${type}: the correction waits`); await line[0].answer(); ok(line.length === 1 && line[0].args.p_patch.scores[0] === 5, `${type}: then it goes`); await line[0].answer();
    ok(db.tables.game_players.some((p) => p.scores[0] === 5) && !db.tables.game_players.some((p) => p.scores[0] === 4), `${type}: 5 stays`); s.unmount();
  }

  // cold review: the room was left while the 4 was still being retried; the game is opened again and corrected
  seed("scramble"); s = await room(); db.fault = (q) => (/_fenced/.test(q.label) ? "dropped" : null); await openHole1(s.el); await pick(4); s.unmount(); db.fault = null; hold = false; s = await room(); await openHole1(s.el); await pick(5); await wait(60); ok(team() === "5", "reopened and corrected: 5"); await wait(5200, 26); ok(team() === "5" && drafts() === "", `the room that was left doesn't send its 4 again (${team()})`); s.unmount();

  // cold review: 4 is confirmed; 5 is tapped and its answer never comes, though the server has it; back to 4
  seed("stroke"); s = await room(); await openHole1(s.el); await pick(4); await line[0].answer(); const card = () => db.tables.game_players.find((p) => p.scores[0] != null)?.scores[0];
  await pick(5); land(line[0].name, line[0].args); ok(card() === 5, "the server has the 5; the phone doesn't know"); line = []; s.unmount(); s = await room(); await openHole1(s.el); await pick(4); hold = false; for (const h of line) await h.answer(); await wait(200); ok(card() === 4, `taken back to 4: sent, not "nothing to send" (${card()})`); s.unmount();
  seed("stroke"); s = await room(); await openHole1(s.el); await pick(4); await line[0].answer(); db.fault = (q) => { if (q.label === "rpc save_game_score_bundle") { land("save_game_score_bundle", { p_player: `p0-${run}`, p_patch: { scores: [5] } }); return "dropped"; } return null; }; await pick(5); db.fault = null; hold = false; await pick(4); await wait(300); ok(card() === 4, `the same without leaving (${card()})`); s.unmount(); s = await room(); await wait(200); ok(card() === 4, "and after opening it again"); s.unmount();

  // cold review: a full phone keeps the OLD copy; the new entry is only in memory and must still go
  seed("stroke"); s = await room(); await openHole1(s.el); await pick(4); await line[0].answer(); { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k: string, v: string) { if (/bnn_game_scores_/.test(k)) throw new Error("QuotaExceeded"); return real.call(this, k, v); }; await pick(6); ok(line.length === 1 && line[0].args.p_patch.scores[0] === 6, `full phone: the 6 is sent (${line.length})`); if (line[0]) await line[0].answer(); ok(card() === 6, "and saved"); Storage.prototype.setItem = real; } s.unmount();

  // a team score the database will never take: finishing says why and offers to remove it
  seed("scramble"); s = renderScreen(<><Toaster /><ConfirmHost /><Tournaments {...({ session: { user: U }, activeGroupId: "g", isAdmin: false, isGroupAdmin: false, openGameId: GM } as any)} /></>); await act(async () => { await checkScoringDevice(createClient() as any, "u1"); }); await wait(); db.rpcs.save_scramble_score_fenced = () => { throw Object.assign(new Error("That drive belongs to someone who isn't on this team"), { code: "P0001" }); }; await openHole1(s.el); await pick(5); await press(button(/Finish Group/, s.el), "finish"); for (let k = 0; k < 2 && !/can.t be saved/.test(document.body.textContent || ""); k++) { const b = button(/^(Finish|Finish anyway|Yes, finish|Finish the round|Finish round)$/); if (b) await press(b, "finish"); await wait(60); }
  ok(/1 team score can't be saved/.test(document.body.textContent || "") && /Hole 1, 5: That drive belongs to someone who isn't on this team/.test(document.body.textContent || ""), "why it can't be saved"); await press(button(/^Remove it$/), "Remove it"); await wait(60); ok(drafts() === "", "removed; finishing isn't held up for ever"); s.unmount();

  // second cold review: 5's answer lost, taken back to 4 — that hole isn't settled: finishing and signing out wait for it
  { const W = { scores: [4], putts: [], fairways: [], penalties: [], sand: [] }, sg = "gz", id = "row"; saveGameScores(sg, id, W, true, undefined, 0); saveSyncedWatermark(sg, id, W); ok(rowPendingHoles(W, loadSyncedWatermark(sg, id)) === 0, "settled"); markUnsure(sg, id, { scores: [5] }); ok(rowPendingHoles(W, loadSyncedWatermark(sg, id)) === 1, "sent and taken back: one hole pending"); const u = loadUnsure(sg, id);
    ok(mergeBackupRow({ scores: [5] }, W, 1, mergeBase(loadSyncedWatermark(sg, id), u, { scores: [5] })).merged.scores[0] === 4, "the server shows the 5: the phone's 4 wins"); ok(mergeBackupRow({ scores: [7] }, W, 1, mergeBase(loadSyncedWatermark(sg, id), u, { scores: [7] })).merged.scores[0] === 7, "the server shows something else: that was somebody else's correction");
    ok(ownUnsure(u, true, false) === null && ownUnsure({ scores: [[5]], putts: [[2]] }, true, true)?.scores === undefined && !!ownUnsure({ scores: [[5]], putts: [[2]] }, true, true)?.putts && ownUnsure(u, false, false) === u, "after a hand-over the new scorer's entry stands; my own putts are still mine"); }
  { const g = (o: object = {}) => ({ created_by: "org", marker_user_id: null, ...o }) as never, X = { tee_group: 1, user_id: "x", is_guest: false }, no = [{ tee_group: 1, is_marker: false, user_id: "x" }], me = [{ tee_group: 1, is_marker: true, user_id: "me" }], other = [{ tee_group: 1, is_marker: true, user_id: "b" }];
    ok(!canSendScore(X, no, g(), "me") && canSendScore(X, no, g(), "x") && canSendScore(X, no, g(), "org") && canSendScore({ ...X, is_guest: true }, no, g(), "me"), "nobody keeps score: my own card, a guest's, or I'm the organizer"); ok(canSendScore(X, me, g(), "me") && !canSendScore(X, other, g(), "me") && !canSendScore(X, other, g(), "x") && canSendScore(X, no, g({ marker_user_id: "me" }), "me"), "somebody does: only them"); }
  { const a = scoringMemory("u1", "gx"); a.cards.set("p", 1); a.team.set("h", {} as never); ok(scoringMemory("u1", "gx").team === a.team && a.cards.size === 1, "one memory for every opening of a game"); const b = scoringMemory("u2", "gx"); ok(!b.cards.size && !b.team.size, "another account on this phone starts empty"); }

  // unfinished first, then by year; 20 at a time; an earlier year opens on a tap
  seed("stroke"); { const t = db.tables, g0 = t.games[0], p0 = t.game_players[0], now = todayLocalStr(), G = (id: string, played_at: string, o: object = {}) => ({ ...g0, id, name: id, status: "ended", played_at, created_at: `${played_at}T12:00:00Z`, ...o });
    t.games = [...Array.from({ length: 25 }, (_, i) => G(`A${String(i).padStart(2, "0")}`, `2026-03-${String(i + 1).padStart(2, "0")}`)), G("Old", "2025-06-01"), G("Older", "2024-06-01"), G("Playing", now, { status: "active" }), G("Left", "2025-11-14", { status: "active" }), G("Soon", "2099-01-03", { status: "active" }), G("NotMine", "2026-05-05"), G("Draft", now, { status: "active", players_notified_at: null }), G("Organized", "2026-06-06")];
    t.game_players = t.games.filter((g) => !/NotMine|Organized/.test(g.id)).map((g) => ({ ...p0, id: `r-${g.id}`, game_id: g.id, user_id: "u1", scores: /Playing|Left/.test(g.id) ? [4, 5, 4] : [] })); t.games.find((g) => g.id === "NotMine")!.created_by = "u9";
    s = renderScreen(<GameList displayName="Amit" activeGroupId="g" onOpen={() => {}} onCreate={() => {}} />); await wait(60); const rows = (r: ParentNode = s.el) => [...r.querySelectorAll("[data-game-row]")].map((x) => x.getAttribute("data-game-row")!), un = s.el.querySelector("[data-unfinished]")!, tx = (id: string) => un.querySelector(`[data-game-row="${id}"] [data-game-waiting]`)?.textContent;
    ok(rows(un).sort().join() === "Draft,Left,Playing,Soon" && rows(un).indexOf("Soon") === -1 + rows(un).length, `unfinished first (${rows(un)})`); ok(tx("Playing") === "Being played, thru 3" && tx("Left") === "Started Nov 14, 2025, never ended".replace(", 2025", now.startsWith("2025") ? "" : ", 2025") && tx("Soon") === "Not started, Jan 3, 2099" && tx("Draft") === "Draft, not sent to the players yet", `what each waits for (${["Playing", "Left", "Soon", "Draft"].map(tx).join(" | ")})`);
    const y = (n: number) => s.el.querySelector(`[data-year="${n}"]`)!; ok(rows(y(2026)).length === 20 && rows(y(2026))[0] === "Organized" && rows(y(2026))[1] === "A24" && /26 games/.test(y(2026).textContent || ""), `2026 open, newest first, 20 of 26 (${rows(y(2026)).slice(0, 3)})`); ok(!rows(y(2025)).length && /1 game(?!s)/.test(y(2025).textContent || "") && !!y(2024), "earlier years are one line with a count"); ok(!rows().includes("NotMine"), "a game I'm not in isn't listed");
    await press(y(2026).querySelector("[data-year-more]"), "more"); ok(rows(y(2026)).length === 26 && !y(2026).querySelector("[data-year-more]"), "Show 6 more"); await press(y(2025).querySelector("button"), "2025"); await wait(40); ok(rows(y(2025)).join() === "Old", "2025 opens"); await press(y(2026).querySelector("button"), "2026"); ok(!rows(y(2026)).length, "and 2026 closes");
    await press(button(/^Join with a code$/, s.el), "join"); ok(!!s.el.querySelector("[data-join-code] input"), "Join opens the code box"); s.unmount();
    ok(unfinishedLine({ played_at: "2026-12-31" }, [], "2026-12-30") === "Not started, tomorrow" && unfinishedLine({ played_at: "2026-12-30" }, [], "2026-12-30") === "Not started, today" && unfinishedLine({ played_at: "2026-12-29", alt_shot_scoring_started_at: "x" }, [], "2026-12-30") === "Being played" && unfinishedLine({ played_at: "2026-12-01" }, [], "2026-12-30") === "Not played Dec 1", "the other lines"); ok(byYear([], () => "").length === 0 && [...openAtFirst([{ year: 2026 }, { year: 2025 }])].join() === "2026", "on Jan 2 last year is still the open one"); }

  // 212.209 (owner, Dec 30): the Games list past 1,000 player rows
  seed("stroke"); { const t = db.tables, g0 = t.games[0], p0 = t.game_players[0]; t.games = Array.from({ length: 180 }, (_, i) => ({ ...g0, id: `g${String(i).padStart(3, "0")}`, name: `Game ${i}`, status: "active", created_at: new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString() })); t.game_players = t.games.flatMap((g) => Array.from({ length: 8 }, (_, k) => ({ ...p0, id: `${g.id}-${k}`, game_id: g.id, user_id: `u${k + 1}` })));
    s = renderScreen(<GameList displayName="Amit" activeGroupId="g" onOpen={() => {}} onCreate={() => {}} />); await wait(60); const n = [...s.el.querySelectorAll("[data-game-row]")].map((r) => r.getAttribute("data-game-row")); ok(n.length === 180 && new Set(n).size === 180, `180 games of 8 (1,440 player rows): all listed (${n.length})`); s.unmount(); }

  // the line itself: different holes don't wait for each other; a full phone still sends; a thrown error keeps the entry
  { const kept = new Map<string, any>(), sent: any[] = []; let go: (() => void)[] = [], mode: any = "saved"; const w = createTeamScoreWriter({ drafts: () => [...kept.values()], clear: (d) => { kept.delete(String(d.holeIndex)); }, paused: () => false, revision: () => {}, send: (d) => new Promise((r, no) => { sent.push(d.strokes); go.push(() => (mode === "throw" ? no(new Error("x")) : r(mode))); }) });
    const d = (holeIndex: number, strokes: number) => ({ foursomeId: "f", side: "a" as const, holeIndex, strokes, at: strokes }); const run = async () => { const g = go; go = []; g.forEach((x) => x()); await new Promise((r) => setTimeout(r)); };
    w.hold(d(1, 4)); w.hold(d(2, 5)); const a = w.write(d(1, 4)), b = w.write(d(2, 5)); await new Promise((r) => setTimeout(r)); ok(sent.join() === "4,5" && w.busy, "two holes go side by side, even when the phone couldn't keep a copy"); await run(); ok((await a) && (await b) && !w.pending().length && !w.busy, "both done");
    mode = "throw"; w.hold(d(3, 6)); const c = w.write(d(3, 6)); await new Promise((r) => setTimeout(r)); await run(); ok((await c) === false && w.pending().length === 1, "a dead connection keeps it"); mode = "saved"; const f = w.flush(); await new Promise((r) => setTimeout(r)); await run(); ok(await f, "and the next round sends it"); }

  // the numbers
  { const a = nextSaveNumber(1000), b = nextSaveNumber(500), c = nextSaveNumber(1000), d = nextSaveNumber(9e12); ok(a < b && b < c && c < d, `always up, even when the clock goes back (${a} ${b} ${c} ${d})`); ok(isScoreSave("https://x.supabase.co/rest/v1/rpc/save_scramble_score_fenced") && !isScoreSave("https://x.supabase.co/rest/v1/rpc/reset_game_scores") && !isScoreSave("https://x.supabase.co/rest/v1/game_players?select=scores"), "only score saves are numbered"); }
  { const mod = require.resolve("./save-numbers"), again = () => { delete require.cache[mod]; return require("./save-numbers") as typeof import("./save-numbers"); };
    const before = again().nextSaveNumber(9.1e12), after = again().nextSaveNumber(9.1e12 - 3600000); ok(after > before, `212.215: app opened again an hour "earlier": still counts on (${before} ${after})`);
    localStorage.removeItem("bnn-save-number-v1"); const m = again(), low = m.nextSaveNumber(1000); m.skipSaveNumbersAhead(1000); ok(low < 2000 && m.nextSaveNumber(1000) > 366 * 86400000, "told it was late: skips well ahead"); }
  report("scores in order");
})().catch((e) => { console.error = err; console.error(e); process.exit(1); });
