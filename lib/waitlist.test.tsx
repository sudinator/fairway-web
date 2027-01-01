/** 212.206 (owner, Dec 29): who is playing and who is waiting — the rule, the Cup's field, the captains' panel; and the public pages'
 * new details (group times, format, "No new scores for 43 minutes"). The database's half is ci/assert-waitlist.sql, same cases. */
import "./live-page-stubs";
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { teeField, waitingInMatches, waitingSentence } from "@/lib/tee-field";
import { sessionField } from "@/components/competitions";
import { PairingsPanel } from "@/components/cup-pairings";
import { checkPlan, planToLineup } from "@/lib/cup-pairings";
import { liveGroups, liveResults } from "@/lib/live-results";
import { LiveLineupView } from "@/components/lineup-view";
import { formatDetail } from "@/lib/lineup";
import LivePage from "@/app/live/[token]/page";
import type { CompetitionPlayer } from "@/lib/competition";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const R = (i: number, o: object = {}) => ({ id: `r${String(i).padStart(2, "0")}`, user_id: `u${i}`, choice: "in", guest_names: [] as string[], signup_order: i, ...o });
const say = (rs: ReturnType<typeof R>[], max: number | null) => { const f = teeField(rs, max); return `${f.playing.map((r) => r.user_id.slice(1)).join()} | ${f.waiting.map((r) => `${r.user_id.slice(1)}#${f.place.get(r.user_id)}`).join()}`; };
const ten = Array.from({ length: 10 }, (_, i) => R(i + 1)), mod = (i: number, o: object) => ten.map((r) => (r.user_id === `u${i}` ? { ...r, ...o } : r));
ok(say(ten, 8) === "1,2,3,4,5,6,7,8 | 9#1,10#2", `10 in, 8 spots (${say(ten, 8)})`);
ok(say(mod(3, { guest_names: ["Bob"] }), 8) === "1,2,3,4,5,6,7 | 8#1,9#2,10#3", "a guest takes a spot");
ok(say(mod(8, { guest_names: ["Bob", "Cy"] }), 8) === "1,2,3,4,5,6,7 | 8#1,9#2,10#3", "nobody jumps past somebody waiting with guests");
ok(say(ten, null) === "1,2,3,4,5,6,7,8,9,10 | ", "no limit: everyone"); ok(say(mod(2, { choice: "out" }), 8) === "1,3,4,5,6,7,8,9 | 10#1", "a drop-out moves the next one up");
ok(say(mod(10, { signup_order: 0 }), 8) === "10,1,2,3,4,5,6,7 | 8#1,9#2", "moved up: the last one in loses the spot"); ok(teeField(mod(3, { guest_names: ["Bob"] }), 8).spots === 8, "spots count guests");

const NAMES = ["", "Amit", "Vik", "Raj", "Ken", "Sam", "Omar", "Dev", "Paul", "Neil", "Lee"];
const roster = NAMES.slice(1).map((display_name, i) => ({ competition_id: "c", user_id: `u${i + 1}`, team_key: i % 2 ? "B" : "A", display_name })) as CompetitionPlayer[];   // odd = Red
const tt = (max_spots: number) => ({ id: "t", seq: 42, title: null, course: "Oak", play_date: "2027-01-29", tee_off_times: [], competition_id: "c", status: "upcoming", max_spots });
const f = sessionField(roster, ten, tt(8)); ok(f.inA.length === 4 && f.inB.length === 4 && f.waiting.map((p) => p.display_name).join() === "Neil,Lee" && f.place.get("u9") === 1, "the Cup's field is the tee time's: 4 v 4, two waiting");
const f2 = sessionField(roster, [R(0, { user_id: "outsider", signup_order: 0 }), ...ten], tt(8)); ok(f2.inA.length + f2.inB.length === 7 && f2.spots === 8 && f2.place.get("u8") === 1, "somebody outside the Cup still takes a spot");

// Sam (u5) in match 3 has lost his spot
const M = (n: number, a: number, b: number) => ({ n, a: [`u${a}`], b: [`u${b}`] }), plan = { matches: [M(1, 1, 2), M(2, 3, 4), M(3, 5, 6), M(4, 7, 8)], play_along: ["u9"], a_confirmed_at: null, b_confirmed_at: null };
const wait = new Map([["u5", 1], ["u9", 2]]), inA = ["u1", "u3", "u7"], inB = ["u2", "u4", "u6", "u8"], nm = Object.fromEntries(roster.map((p) => [p.user_id, p.display_name]));
ok(waitingSentence(waitingInMatches(plan.matches, wait.keys()), (id) => nm[id]) === "Sam is on the waitlist but is in match 3.", "the sentence names him and the match");
const chk = checkPlan(plan, "match", inA, inB, nm, null, wait.keys()); ok(!chk.ok && chk.problems.some((p) => p.startsWith("On the waitlist: Sam")) && !chk.problems.some((p) => p.includes("Dropped out")), "the plan isn't finished, and he hasn't 'dropped out'");
ok(!planToLineup(plan, "match", inA, inB).exclude.includes("u9"), "somebody waiting who was playing along isn't carried into the game");
const tap = async (el: Element | null | undefined) => { if (!el) throw new Error("nothing to tap"); await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await Promise.resolve(); }); };
(async () => {
  const sent: any[] = []; let opened = 0; const panel = (canA: boolean) => renderScreen(<PairingsPanel session={{ id: "s", name: "Singles", format: "match", tee_time_id: "t", points_per_match: 1 } as any} teamA="Red" teamB="Blue" aColor="#f00" bColor="#00f" roster={roster} inA={inA} inB={inB} plan={plan} waitlist={wait} teeTimeSeq={42} onOpenTeeTime={() => { opened++; }}
    canEditA={canA} canEditB={canA} canPlayAlong={canA} onSetSide={async (side, slots) => { sent.push([side, slots]); }} onConfirm={async () => {}} onPlayAlong={async (ids) => { sent.push(ids); }} />);
  const p = panel(true), box = p.el.querySelector("[data-waitlist-in-match]"); ok(!!box && /Sam is on the waitlist but is in match 3\..*Pick someone else for Red, or make room on the tee time/.test(box.textContent || ""), `the captain is told (${box?.textContent})`);
  const sel = (side: string, n: number) => p.el.querySelector(`[data-pairing-side="${side}"][data-pairing-match="${n}"] select`) as HTMLSelectElement;
  ok(sel("A", 3).value === "u5" && /Sam · Waitlist #1/.test(sel("A", 3).selectedOptions[0].textContent || ""), "he is still in match 3, marked"); ok((p.el.querySelector('[data-confirm-side="A"]') as HTMLButtonElement).disabled && !(p.el.querySelector('[data-confirm-side="B"]') as HTMLButtonElement).disabled, "Red can't confirm; Blue can");
  const was = renderScreen(<PairingsPanel session={{ id: "s", name: "Singles", format: "match", tee_time_id: "t", points_per_match: 1 } as any} teamA="Red" teamB="Blue" aColor="#f00" bColor="#00f" roster={roster} inA={inA} inB={inB} plan={{ ...plan, a_confirmed_at: "2027-01-01", b_confirmed_at: "2027-01-01" }} waitlist={wait} canEditA canEditB canPlayAlong onSetSide={async () => {}} onConfirm={async () => {}} onPlayAlong={async () => {}} />); ok(/PAIRINGS · RED PENDING · BLUE CONFIRMED/.test(was.el.textContent || ""), "confirmed before the spot was lost: pending again");
  await tap(p.el.querySelector("[data-change-match]")); ok(document.activeElement === sel("A", 3), "Change match 3 goes there"); await tap([...box!.querySelectorAll("button")].pop()); ok(opened === 1, "and the tee time opens");
  await act(async () => { const s = sel("A", 1); s.value = ""; s.dispatchEvent(new Event("change", { bubbles: true })); }); await act(async () => { await Promise.resolve(); }); ok(JSON.stringify(sent[0][1].map((s: any) => s.ids)) === '[[],["u3"],["u5"],["u7"]]', `changing another match doesn't drop him quietly (${JSON.stringify(sent[0][1].map((s: any) => s.ids))})`);
  const ro = panel(false); ok(ro.el.querySelector("[data-waitlisted]")?.textContent === "Waitlist #1" && !ro.el.querySelector("[data-change-match]"), "everyone else sees it too");

  // the public scorecard: groups whose scores stopped
  const meta = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), now = Date.UTC(2027, 0, 2, 19, 41), ago = (m: number) => new Date(now - m * 60000).toISOString();
  const pl = (id: string, g: number, thru: number) => ({ id, display_name: id, avatar_url: null, ch: 0, course_handicap: 0, course_handicap_source: "manual", team: null, tee_group: g, no_show: false, plays_along: false, start_hole: null, scores: Array.from({ length: thru }, () => 4), putts: [], fairways: [], penalties: [], sand: [] });
  const feed = (o: object = {}): any => ({ as_of: new Date(now).toISOString(), groups: [{ tee_group: 1, last_score_at: ago(2) }, { tee_group: 2, last_score_at: ago(43) }, { tee_group: 3, last_score_at: ago(90) }, { tee_group: 4, last_score_at: null }], game: { name: "G", course: "C", course_par: 72, game_type: "stroke", status: "active", allowance_pct: 100, team_score_mode: null, teams: [], holes_meta: meta, played_at: null, ended_at: null }, players: [pl("a", 1, 13), pl("b", 1, 12), pl("c", 2, 9), pl("d", 3, 18), pl("e", 4, 0)], pairings: [], foursomes: [], alt_shot_scores: [], ...o });
  const g = liveGroups(feed(), liveResults(feed())); ok(g.map((x) => `${x.n}:${x.thru}:${x.done}:${x.quiet}`).join() === "1:13:false:null,2:9:false:43,3:18:true:null", `only a group still playing goes quiet; one that hasn't started isn't listed (${g.map((x) => `${x.n}:${x.thru}:${x.done}:${x.quiet}`).join()})`);
  ok(liveGroups(feed({ groups: [{ tee_group: 1, last_score_at: ago(29) }] }), liveResults(feed()))[0].quiet == null && liveGroups(feed({ groups: [{ tee_group: 1, last_score_at: ago(30) }] }), liveResults(feed()))[0].quiet === 30, "from 30 minutes");
  ok(liveGroups(feed({ groups: undefined }), liveResults(feed())).length === 0 && liveGroups({ ...feed(), game: { ...feed().game, status: "ended" } }, liveResults(feed({ game: { ...feed().game, status: "ended" } }))).length === 0, "nothing on an older feed, or once it's over");
  const odd = (players: any[], o: object = {}) => { const x = feed({ groups: [{ tee_group: 1, last_score_at: ago(60) }], players, ...o }); return liveGroups(x, liveResults(x))[0]; };
  ok(odd([pl("a", 1, 18), pl("b", 1, 18), { ...pl("r", 1, 9), plays_along: true }]).quiet == null, "whoever plays along doesn't keep a finished group open"); ok(odd([{ ...pl("a", 1, 18), scores: Array.from({ length: 18 }, (_, i) => (i === 6 ? null : 4)) }, pl("b", 1, 18)]).quiet == null, "nor a single missed hole");
  ok(odd([{ ...pl("a", 1, 14), scores: Array(14).fill(3) }, pl("b", 1, 14)], { game: { ...feed().game, game_type: "match" }, pairings: [{ a: "a", b: "b" }] }).quiet == null, "a match that's over isn't quiet"); ok(odd([pl("a", 1, 14), pl("b", 1, 14)], { game: { ...feed().game, game_type: "match" }, pairings: [{ a: "a", b: "b" }] }).quiet === 60, "one all square after 14 is");
  const alt = feed({ groups: [{ tee_group: 1, last_score_at: ago(40) }], game: { ...feed().game, game_type: "alt_shot" }, players: ["a", "a2", "b", "b2"].map((x) => pl(x, 1, 0)), foursomes: [{ id: "f", name: "M", a: ["a", "a2"], b: ["b", "b2"] }], alt_shot_scores: ["a", "b"].flatMap((side) => meta.map((_, i) => ({ foursome_id: "f", side, hole_index: i, strokes: 4 }))) }); ok(liveGroups(alt, liveResults(alt))[0].done, "one ball a side: finished when both sides are");
  (globalThis as any).__live = feed(); const pg = renderScreen(<LivePage />); await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  const ls = pg.el.querySelector("[data-latest-scores]"); ok(!!ls && /Group 2 · thru 9No new scores for 43 minutesLast score received/.test(ls.textContent || "") && ls.querySelectorAll("[data-no-new-scores]").length === 1 && /Group 3 · finished/.test(ls.textContent || ""), `the page says so (${ls?.textContent})`);

  // the line-up
  const lp = (id: string, tg: number, team: string) => ({ id, user_id: `u-${id}`, display_name: id, course_handicap: 8, handicap_index: 8, tee_name: "Blue", rating: 71, slope: 130, scores: [], tee_group: tg, team });
  const lu = (o: object = {}): any => ({ id: "g", code: "X", name: "Sat", course: "Oak", played_on: "2027-01-02", ended: false, game_type: "fourball", allowance_pct: 100, team_score_mode: "aggregate", teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], pairings: [], holes_meta: meta, course_tees: [], tee_off_times: ["8:00", "8:10"],
    players: [lp("Amit", 1, "A"), lp("Raj", 1, "A"), lp("Sam", 1, "B"), lp("Vik", 1, "B"), lp("Dev", 2, "A"), lp("Jig", 2, "A"), lp("Tej", 2, "B"), lp("Mo", 2, "B")], foursomes: [{ id: "f1", name: "Group 1", a: ["u-Amit", "u-Raj"], b: ["u-Sam", "u-Vik"] }, { id: "f2", name: "Group 2", a: ["u-Dev", "u-Jig"], b: ["u-Tej", "u-Mo"] }], ...o });
  const lv = renderScreen(<LiveLineupView data={lu()} err={null} />), t = (lv.el.textContent || "").replace(/\u00a0/g, " "); ok(t.includes("First tee time 8:00") && t.includes("both partners’ scores count") && [...lv.el.querySelectorAll("[data-group-tee-time]")].map((x) => x.textContent).join() === "8:00,8:10", `the line-up: format, first tee time, each group's (${t.slice(0, 160)})`);
  const none = renderScreen(<LiveLineupView data={lu({ tee_off_times: [] })} err={null} />); ok(!none.el.querySelector("[data-first-tee]") && !none.el.querySelector("[data-group-tee-time]"), "no tee time: nothing about times");
  const sc = renderScreen(<LiveLineupView data={lu({ game_type: "scramble", scramble_handicap: "usga" })} err={null} />); ok(/Group 2 · 8:10/.test(sc.el.querySelector("[data-group-times]")?.textContent || "") && !!sc.el.querySelector("[data-first-tee]"), "a scramble too");
  ok(formatDetail({ game_type: "lowdown", lowdown_count: 2, lowdown_mode: "stroke" }) === "best 2 scores count, stroke play" && formatDetail({ game_type: "lowdown", lowdown_count: 1, teams: [{ key: "A" }, { key: "B" }] }) === "best score counts, match play" && formatDetail({ game_type: "match" }) === "", "the Lowdown says what counts");
  report("waitlist and public details (212.206)"); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
