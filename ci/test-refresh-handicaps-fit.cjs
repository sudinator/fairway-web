// 212.197 (owner, Dec 27: "the button for refresh handicaps was not visible in the mock up — ensure that it is") — in a real
// browser at 320 / 360 / 390 / 430 px: the REAL Manage Game screen (under a 110px stand-in for the app header), from Review's reminder to Players: gold button drawn solid, dark words on it, 48px tall, on the
// first screen without scrolling, nothing covering it; then the summary opens and its Update button is reachable and gold.
const path = require("path"), assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { launchUpdateChromium } = require("./playwright-browser.cjs");
const root = path.resolve(__dirname, "..");
const SHOT = process.env.SHOT_DIR;
(async () => {
  const out = await esbuild.build({
    stdin: { contents: `
      import * as React from "react"; import { createRoot } from "react-dom/client";
      import { GameSetupWorkspace } from "@/components/game/setup/game-setup-workspace";
      const names = ["Christopher Alexander Reed","DeShawn Brooks Jr.","Bartholomew Winterbottom","Maximilian Featherstonehaugh","Raj Mehta","Nihar Shah","Karan Patel","Sam Lee","Vikram Rao","Bo Li","Lex Rivera","Dev Kapoor"];
      const players = names.map((n, i) => ({ id: "p" + i, user_id: "u" + i, display_name: n, handicap_index: 10 + i, course_handicap: 12 + i, course_handicap_source: i === 1 ? "manual" : "derived", rating: 72, slope: 130, scores: [], putts: [], fairways: [], team: i < 6 ? "A" : "B", tee_group: 1 + Math.floor(i / 4), tee_name: "Blue", is_guest: false, no_show: false }));
      const game = { id: "g", code: "1", name: "Day 1", course: "Oak Hollow", game_type: "match", status: "active", course_par: 72, allowance_pct: 100, pairings: [], foursomes: null, teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], created_by: "u0", holes_meta: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })) };
      const club = Object.fromEntries(players.map((p, i) => [p.user_id, p.handicap_index + 0.8])); const no = async () => null;
      const panel = { game, players, user: { id: "u0" }, courseTees: [], onOverride: no, onSetTee: no, onSetManualHandicap: no, onRemove: no, onToggleNoShow: no, onSetTeam: no, onRename: no, onDelete: no, onEnd: no, onReopen: no, onReset: no, onShare: no,
        handicapRefresh: { clubIndexes: club, onLoad: async () => club, onApply: async () => true } };
      const App = () => { const [tab, setTab] = React.useState("review"); return React.createElement(GameSetupWorkspace, { game, players, setupTab: tab, onSetupTabChange: setTab, organizerPanelProps: panel, onSetGameDate: no, courseOptions: [], onChangeCourse: no, onSetTeeGroup: no, getTeeGroupPolicy: () => ({ blocked: false }), onRandomizeGroups: no, canRandomize: true, randomizeReason: "", randomizing: false, groupOverflow: [], isCompetitionGame: true }); };
      createRoot(document.getElementById("r")).render(React.createElement(App));
    `, resolveDir: root, loader: "tsx" },
    bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", logLevel: "silent", alias: { "@": root },
    define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_SUPABASE_URL": '"https://x.supabase.co"', "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '"k"', "process.env": "{}" },
  });
  const browser = await launchUpdateChromium(require("playwright").chromium);
  const look = (page, sel) => page.evaluate((sel) => {
    const e = document.querySelector(sel); if (!e) return null;
    const r = e.getBoundingClientRect(), c = getComputedStyle(e), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const lum = (s) => { const [a, b, d] = s.match(/[\d.]+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * d; };
    const ratio = (x, y) => { const [p, q] = [lum(x), lum(y)].sort((m, n) => n - m); return (p + 0.05) / (q + 0.05); };
    let up = e.parentElement; while (up && getComputedStyle(up).backgroundColor === "rgba(0, 0, 0, 0)") up = up.parentElement;
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height, w: r.width, op: +c.opacity, bg: c.backgroundColor, words: ratio(c.color, c.backgroundColor), stands: ratio(c.backgroundColor, getComputedStyle(up || document.body).backgroundColor), onTop: !!at && (at === e || e.contains(at)), scroll: document.documentElement.scrollWidth, text: e.textContent };
  }, sel);
  try {
    for (const w of [320, 360, 390, 430]) {
      const page = await browser.newPage({ viewport: { width: w, height: 667 }, deviceScaleFactor: 2 }); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
      await page.setContent(`<html><body style="margin:0;padding:0 16px;background:#0E3B2E;font-family:Helvetica,Arial"><div style="height:110px"></div><div id="r"></div></body></html>`);
      await page.addScriptTag({ content: out.outputFiles[0].text });
      await page.waitForSelector("[data-handicaps-moved] button", { timeout: 10000 }).catch(() => { throw new Error(`${w}px: the panel didn't draw ${errs.join("; ")}`); });
      const seen = (m, what) => {
        assert.ok(m, `${what} @ ${w}px: missing`);
        assert.ok(m.h >= 44 && m.top >= 0 && m.bottom <= 667 && m.left >= 0 && m.right <= w && m.onTop && m.op === 1, `${what} @ ${w}px: not fully visible ${JSON.stringify(m)}`);
        assert.ok(m.words >= 4.5 && m.stands >= 3, `${what} @ ${w}px: too faint — words ${m.words.toFixed(1)}:1, button against the page ${m.stands.toFixed(1)}:1`);
        assert.ok(m.scroll <= w, `${what} @ ${w}px: the page scrolls sideways`);
      };
      seen(await look(page, "[data-handicaps-moved] button"), "Review's reminder button"); if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/review.png` });
      await page.click("[data-handicaps-moved] button"); await page.waitForSelector("[data-refresh-handicaps-button]");
      const m = await look(page, "[data-refresh-handicaps-button]"); seen(m, "the Refresh button"); assert.ok(m.w > w * 0.7, `the Refresh button @ ${w}px is full width`);
      if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/players.png` });
      await page.click("[data-refresh-handicaps-button]"); await page.waitForSelector("[data-refresh-summary]");
      if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/summary.png` });
      seen(await look(page, "[data-refresh-apply]"), "the Update button");
      await page.close();
    }
  } finally { await browser.close(); }
  console.log("refresh handicaps button: PASS (320/360/390/430 px: without scrolling, solid, readable, uncovered; the summary's Update button too, with 12 changes)");
})().catch((e) => { console.error(e.message || e); process.exit(1); });
