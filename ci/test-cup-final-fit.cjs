// 212.199 — the Ryder Cup list, a finished Cup's page with its report (a player opened), and the Replace sheet, in a real browser
// at 320 / 360 / 390 / 430 px with long names: no sideways scroll, nothing spills out of a table cell, buttons are tappable
// and the Replace button is on the screen. The app's own components; the database is a table of fixtures.
const path = require("path"), assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { launchUpdateChromium } = require("./playwright-browser.cjs");
const root = path.resolve(__dirname, ".."), SHOT = process.env.SHOT_DIR;
(async () => {
  const out = await esbuild.build({ stdin: { contents: `
    import * as React from "react"; import { createRoot } from "react-dom/client";
    const N = ["Christopher Alexander Reed","Raj Mehta","Maximilian Featherstonehaugh","Amit Sud","DeShawn Brooks Jr.","Sam Lee","Bartholomew Winterbottom","Vikram Rao"];
    const ids = N.map((_, i) => "00000000-0000-0000-0000-00000000000" + (i + 1)), holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
    const teams = [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], roster = N.map((n, i) => ({ user_id: ids[i], display_name: n, team_key: i < 4 ? "A" : "B", is_captain: i === 0 || i === 4 }));
    const over = [0, 1, 2, 0, 2, 1, 3, 1], T = { competitions: [["c1", "The January Trip Ryder Cup 2027 at Streamsong", "locked"], ["c2", "Fall Cup", "locked"], ["c3", "Spring Cup", "draft"]].map(([id, name, schedule_status]) => ({ id, name, group_id: "g", status: "active", team_a_name: "Red", team_b_name: "Blue", start_date: "2027-01-15", tie_rule: "shared", schedule_status, created_by: ids[0], location: "Streamsong, FL" })),
      competition_players: roster, competition_sessions: [], games: [], game_players: [], game_alt_shot_scores: [], rounds: [], tee_times: [], tee_time_rsvps: [], competition_schedule_events: [], competition_session_pairings: [] };
    const add = (cup, n, type, ended) => { const gid = cup + "-" + n; T.competition_sessions.push({ id: "s" + gid, competition_id: cup, name: "Day " + n, format: type, session_order: n, play_date: "2027-01-1" + n, points_per_match: 1, planned_match_count: type === "match" ? 4 : 2, game_id: ended == null ? null : gid, tee_time_id: null, scramble_team_size: null }); if (ended == null) return;
      T.games.push({ id: gid, name: gid, status: ended ? "ended" : "active", game_type: type, holes_meta: holes, course_par: 72, allowance_pct: 100, teams, pairings: type === "match" ? [0,1,2,3].map((i) => ({ a: ids[i], b: ids[i + 4] })) : [], foursomes: type === "match" ? null : [0, 2].map((i) => ({ id: "f" + i, name: "Match", a: [ids[i], ids[i + 1]], b: [ids[i + 4], ids[i + 5]] })) });
      N.forEach((nm, i) => T.game_players.push({ id: gid + i, game_id: gid, user_id: ids[i], display_name: nm, team: i < 4 ? "A" : "B", course_handicap: 0, course_handicap_source: "manual", scores: holes.map((_, h) => (h < (over[(i + n) % 8]) ? 5 : 4)), tee_group: 1 + (i % 4), no_show: false })); };
    add("c1", 1, "fourball", true); add("c1", 2, "match", true); add("c1", 3, "fourball", true); add("c2", 1, "fourball", true); add("c2", 2, "match", null); add("c3", 1, "match", null); add("c3", 2, "trifecta", null);
    T.competition_session_pairings.push({ session_id: "sc3-2", matches: [0, 2].map((i, k) => ({ n: k + 1, a: [ids[i], ids[i + 1]], b: [ids[i + 4], ids[i + 5]] })), play_along: [], absent: [], a_confirmed_at: null, b_confirmed_at: null, row_count: null }, { session_id: "sc3-1", matches: [0, 1, 2].map((i) => ({ n: i + 1, a: [ids[i]], b: [ids[i + 4]] })), play_along: [], absent: [], a_confirmed_at: null, b_confirmed_at: null, row_count: 3 });
    window.fetch = async (u, init) => { const url = new URL(String(u.url || u)), t = url.pathname.split("/").pop(); let rows = T[t] || []; for (const [k, v] of url.searchParams) { if (v.startsWith("eq.")) rows = rows.filter((r) => !(k in r) || String(r[k]) === v.slice(3)); if (v.startsWith("in.(")) { const xs = v.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")); rows = rows.filter((r) => xs.includes(String(r[k]))); } }
      const one = (new Headers(init && init.headers).get("accept") || "").includes("object"); return new Response(JSON.stringify(one ? rows[0] ?? null : rows), { status: 200, headers: { "content-type": "application/json", "content-range": "0-" + Math.max(0, rows.length - 1) + "/" + rows.length } }); };
    window.WebSocket = class { close() {} send() {} addEventListener() {} removeEventListener() {} };
    Promise.all([import("@/components/competitions"), import("@/components/game/replace-player")]).then(([{ Competitions }, { ReplacePlayer }]) => {
      const no = () => {}; const App = () => { const [sel, set] = React.useState(null), [rep, setRep] = React.useState(false); window.__open = set; window.__rep = () => { set(null); setRep(true); };
        const g = T.games[1], ps = T.game_players.filter((p) => p.game_id === g.id).map((p) => ({ ...p, scores: [], slope: 130, rating: 71, handicap_index: 12, tee_name: "Blue" }));
        return React.createElement(React.Fragment, null, React.createElement(Competitions, { user: { id: ids[3] }, activeGroupId: "g", canManage: true, isSystemAdmin: false, selectedId: sel, onSelected: set, onOpenGame: no, onCreateGame: no }),
          rep ? React.createElement(ReplacePlayer, { game: { ...g, status: "active" }, players: ps, player: ps[2], onClose: no, setup: { cup: true, save: async () => true, load: async () => ["Bartholomew Cunningham-Smythe", "Dev Kapoor", "Nihar Shah"].map((n, i) => ({ id: n, display_name: n, handicap_index: 11.2 + i, choice: ["in", "maybe", null][i] })) } }) : null); };
      createRoot(document.getElementById("r")).render(React.createElement(App)); });
  `, resolveDir: root, loader: "tsx" }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", logLevel: "silent", alias: { "@": root },
    define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_SUPABASE_URL": '"https://x.supabase.co"', "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '"k"', "process.env": "{}" } });
  const browser = await launchUpdateChromium(require("playwright").chromium);
  try {
    for (const w of [320, 360, 390, 430]) {
      const page = await browser.newPage({ viewport: { width: w, height: 700 } }); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
      await page.route("https://bnn.test/**", (r) => r.fulfill({ contentType: "text/html", body: '<html><body style="margin:0;padding:0 16px;background:#0E3B2E;font-family:Helvetica,Arial"><div id="r"></div></body></html>' })); await page.goto("https://bnn.test/");
      await page.addScriptTag({ content: out.outputFiles[0].text });
      const fits = async (what) => { const m = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, spill: [...document.querySelectorAll("td, th")].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent) })); assert.ok(m.s <= w, `${what} @ ${w}px scrolls sideways (${m.s})`); assert.equal(m.spill.length, 0, `${what} @ ${w}px spills: ${m.spill.slice(0, 3).join("; ")}`); };
      await page.waitForSelector("[data-cup-tag]", { timeout: 10000 }).catch(() => { throw new Error(`${w}px: the list didn't draw ${errs.join("; ")}`); });
      const tags = await page.$$eval("[data-cup-tag]", (x) => x.map((e) => e.textContent)); assert.deepEqual(tags, ["FINAL", "In progress", "Not started"], `the list's states: ${tags}`);
      await fits("the list"); if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/cups.png` });
      await page.evaluate(() => window.__open("c1")); await page.waitForSelector("[data-cup-final]"); await page.click("[data-cup-player] button"); await fits("the finished Cup");
      const small = await page.$$eval("[data-cup-player] button", (x) => x.filter((e) => e.getBoundingClientRect().height < 44).length); assert.equal(small, 0, "player rows are tappable");
      if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/cup.png`, fullPage: true });
      await page.evaluate(() => window.__open("c3")); await page.waitForSelector("[data-remove-match]"); await fits("the matchups");
      const rm = await page.$$eval("[data-remove-match], [data-over-along], [data-over-out], [data-add-match]", (x) => x.map((e) => e.getBoundingClientRect().height)); assert.ok(rm.length >= 9 && rm.every((h) => h >= 44), `Remove and the left-over buttons are tappable: ${rm}`);
      if (SHOT && w === 390) await (await page.$$("[data-cup-pairings]"))[1].screenshot({ path: `${SHOT}/panel.png` }).then(async () => (await page.$$("[data-cup-pairings]"))[0].screenshot({ path: `${SHOT}/over.png` }));
      await page.click("text=Add session"); await page.waitForSelector("[data-form-worth]"); await page.selectOption("select:has(option[value=trifecta])", "trifecta"); await fits("the session form");
      if (SHOT && w === 390) { const h = await page.evaluateHandle(() => document.querySelector("[data-form-worth]").parentElement); await h.asElement().screenshot({ path: `${SHOT}/form.png` }); }
      await page.evaluate(() => window.__rep()); await page.waitForSelector("[data-replace-with]"); await page.click("[data-replace-with] input"); await fits("the Replace sheet");
      const b = await page.$eval("[data-replace-save]", (e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { h: r.height, on: at === e || e.contains(at), bottom: r.bottom }; }); assert.ok(b.h >= 44 && b.on && b.bottom <= 700, `the Replace button @ ${w}px: ${JSON.stringify(b)}`);
      if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/replace.png` });
      assert.equal(errs.length, 0, errs.join("; ")); await page.close();
    }
  } finally { await browser.close(); }
  console.log("Ryder Cup list, ending, report and Replace: PASS (320/360/390/430 px, long names: no sideways scroll, no cell spills, buttons on the screen)");
})().catch((e) => { console.error(e.message || e); process.exit(1); });
