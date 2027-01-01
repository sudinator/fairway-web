/** 212.206 (owner, Dec 29: "if a connection gets broken…"): the three public pages on a bad signal. Opens the real pages. */
import "./live-page-stubs";
import { ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react"; import { createRoot } from "react-dom/client";
import LivePage from "@/app/live/[token]/page";
import CupPage from "@/app/live/cup/[token]/page";
import LineupPage from "@/app/lineup/[token]/page";
import { clockOf } from "@/lib/public-feed";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const meta = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const P = (id: string, name: string, s: number) => ({ id, display_name: name, avatar_url: null, ch: 0, course_handicap: 0, course_handicap_source: "manual", team: null, tee_group: 1, no_show: false, plays_along: false, start_hole: null, scores: Array(9).fill(s), putts: [], fairways: [], penalties: [], sand: [] });
const live = (status = "active") => ({ game: { name: "Saturday Game", course: "C", course_par: 72, game_type: "stroke", status, allowance_pct: 100, team_score_mode: null, teams: [], holes_meta: meta, played_at: null, ended_at: null }, players: [P("a", "Amit", 4), P("b", "Sam", 5)], pairings: [], foursomes: [], alt_shot_scores: [] });
const cup = (status = "active") => ({ competition: { name: "January Cup", location: null, start_date: "2027-01-27", status, team_a_name: "Red", team_b_name: "Blue", tie_rule: "shared", schedule_status: "locked", completed_at: null }, sessions: [], players: [{ user_id: "a", display_name: "Amit", team_key: "A" }, { user_id: "b", display_name: "Sam", team_key: "B" }] });
const lineup = () => ({ id: "g", code: "X", name: "Saturday Line-up", course: "C", played_on: "2027-01-02", game_type: "stroke", allowance_pct: 100, ended: false, teams: [], pairings: [], foursomes: [], holes_meta: meta, course_tees: [], players: [{ id: "a", user_id: "a", display_name: "Amit", course_handicap: 5, handicap_index: 5, tee_name: "Blue", rating: 71, slope: 130, scores: [], tee_group: 1 }] });
const G = globalThis as any, flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const answers = { good: (d: unknown) => async () => ({ data: d, error: null }), refused: async () => ({ data: null, error: { message: "FetchError: TypeError Failed to fetch" } }), dropped: async () => { throw new Error("offline"); }, none: async () => ({ data: null, error: null }) };
async function open(Page: React.ComponentType) { const el = document.createElement("div"); document.body.appendChild(el); const root = createRoot(el); await act(async () => { root.render(<Page />); }); await flush();
  return { el, text: () => (el.textContent || "").replace(/\u00a0/g, " "), lost: () => el.querySelector("[data-connection-lost]")?.textContent || "",
    again: async () => { await act(async () => { window.dispatchEvent(new Event("online")); }); await flush(); }, tryNow: async () => { await act(async () => { (el.querySelector("[data-try-now]") as HTMLElement).click(); }); await flush(); }, done: async () => { await act(async () => { root.unmount(); }); el.remove(); } }; }
(async () => {
  for (const [what, Page, good, sign] of [["scorecard", LivePage, live(), "Saturday Game"], ["Cup", CupPage, cup(), "January Cup"], ["line-up", LineupPage, lineup(), "Amit"]] as [string, React.ComponentType, unknown, string][]) {
    for (const bad of [answers.refused, answers.dropped]) {
      G.__rpc = answers.good(good); const p = await open(Page); ok(p.text().includes(sign) && !p.lost(), `${what}: opens, no notice`);
      G.__rpc = bad; await p.again(); ok(p.text().includes(sign) && !p.lost(), `${what}: one failed refresh changes nothing (it used to wipe the page)`);
      await p.again(); ok(p.text().includes(sign) && /Connection lost.*from \d+:\d\d [AP]M and may be out of date/.test(p.lost()) && !/isn.t (available|active)/.test(p.text()), `${what}: the second says so, and keeps the page (${p.lost()})`);
      if (what !== "line-up") ok(/AS OF \d+:\d\d [AP]M/.test(p.text()) && !p.text().includes("● LIVE"), `${what}: no longer marked LIVE`);
      G.__rpc = answers.good(good); await p.tryNow(); ok(p.text().includes(sign) && !p.lost() && !p.text().includes("AS OF"), `${what}: Try now brings it back`);
      G.__rpc = answers.none; await p.again(); ok(!p.text().includes(sign) && /isn.t (available|active)/.test(p.text()), `${what}: a link that was turned off is taken down`); G.__rpc = bad; await p.again(); await p.again(); ok(!p.lost() && /isn.t (available|active)/.test(p.text()), `${what}: and stays down when the signal goes`); await p.done();
    }
    G.__rpc = answers.dropped; const f = await open(Page); ok(/Couldn.t connect/.test(f.lost()) && !/isn.t (available|active)|Loading/.test(f.text()), `${what}: no signal on opening isn't a dead link (${f.text().slice(0, 120)})`);
    G.__rpc = answers.good(good); await f.tryNow(); ok(f.text().includes(sign) && !f.lost(), `${what}: and it opens when there is one`); await f.done();
  }
  // finished: nothing goes out of date
  for (const [Page, good] of [[LivePage, live("ended")], [CupPage, cup("complete")]] as [React.ComponentType, unknown][]) { G.__rpc = answers.good(good); const p = await open(Page); G.__rpc = answers.dropped; await p.again(); await p.again(); ok(!p.lost() && p.text().includes("FINAL"), "a finished one shows no notice"); await p.done(); }
  // a slow old answer never replaces a newer one
  let slow: (v: unknown) => void = () => {}; G.__rpc = answers.good(live()); const p = await open(LivePage); G.__rpc = () => new Promise((r) => { slow = r; }); await p.again();
  const newer = live(); newer.game.name = "Newer"; G.__rpc = answers.good(newer); await p.again(); await act(async () => { slow({ data: live(), error: null }); }); await flush(); ok(p.text().includes("Newer"), "a late answer doesn't bring back older scores"); await p.done();
  ok(clockOf(new Date(2027, 0, 2, 14, 14), new Date(2027, 0, 2, 15, 0)) === "2:14 PM" && clockOf(new Date(2027, 0, 2, 14, 14), new Date(2027, 0, 3, 9, 0)) === "Sat, Jan 2, 2:14 PM", "the time, with the day once it's another day");
  report("public pages on a bad signal"); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
