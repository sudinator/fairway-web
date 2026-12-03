// 212.144 — GLOBAL DISPLAY STANDARD (owner, Dec 2: a result read "<name> 9&" with just the "7" on the next line — "this
// isn't up to the standard of BNN"). Lays every design-gallery screen out at 320, 360, 390 and 430px (the phones members
// use) and fails when
//   - a score or result ("9&7", "9 & 7", "3 up", "−4", "+12", "A/S", "T3", "3½") is split across two lines, or
//   - a wrapped block's last line holds only a few characters (≤ 3) under a full line — a stray word or a lone digit.
// The fix is never a per-screen hack: app/globals.css balances every block (lib/no-split TEXT_WRAP_CSS) and result text
// goes through noSplit(). Runs with check_gallery_overflow (same gallery build).
import { chromium } from "playwright";
import fs from "fs"; import path from "path"; import { execSync } from "child_process";
const out = "/tmp/bnn-gallery-nosplit";
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(".testout-screens/lib/design-gallery.js")) { execSync("npx tsc -p tsconfig.screens.json", { stdio: "pipe" }); execSync("node ci/patch_test_aliases.mjs .testout-screens", { stdio: "pipe" }); }
execSync("node .testout-screens/lib/design-gallery.js " + out, { stdio: "pipe" });
// the rule the app ships must be the rule the gallery is laid out with
const core = fs.readFileSync("lib/no-split-core.ts", "utf8").match(/TEXT_WRAP_CSS = "([^"]+)"/)[1];
if (!fs.readFileSync("app/globals.css", "utf8").replace(/\s+/g, "").includes(core.replace(/\s+/g, ""))) { console.log("NO SPLIT: FAIL — app/globals.css lacks lib/no-split-core TEXT_WRAP_CSS"); process.exit(1); }
const provisioned = fs.existsSync("/opt/pw-browsers") ? fs.readdirSync("/opt/pw-browsers").filter((x) => x.startsWith("chromium_headless_shell")).map((x) => path.join("/opt/pw-browsers", x, "chrome-headless-shell-linux64", "chrome-headless-shell")).find((x) => fs.existsSync(x)) : undefined;
let browser;
try { browser = await chromium.launch((process.env.PLAYWRIGHT_CHROMIUM || provisioned) ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM || provisioned } : {}); }
catch (e) { console.log("NO SPLIT: FAIL — Chromium is not available to Playwright: " + (e && e.message ? e.message.split("\n")[0] : e)); process.exit(1); }
const page = await browser.newPage();
const bad = new Map();
for (const w of [320, 360, 390, 430]) {
  await page.setViewportSize({ width: w, height: 900 });
  for (const f of fs.readdirSync(out).filter((x) => x.endsWith(".html")).sort()) {
    await page.goto("file://" + path.join(out, f));
    await page.addStyleTag({ content: "body{width:auto!important}" });   // the gallery pins 390px; lay it out at this phone's width
    const found = await page.evaluate((src) => {
      const SCORE = new RegExp(src, "gu"); const res = [];
      const isInline = (el) => getComputedStyle(el).display.startsWith("inline") && getComputedStyle(el).display !== "inline-block" && getComputedStyle(el).display !== "inline-flex";
      const blocks = new Set(); const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) { const t = tw.currentNode; if (!t.data.trim()) continue; let el = t.parentElement; while (el && isInline(el)) el = el.parentElement; if (el) blocks.add(el); }
      const rg = document.createRange();
      for (const el of blocks) {
        const st = getComputedStyle(el); if (st.whiteSpace === "nowrap" || st.whiteSpace === "pre") continue;
        const chars = []; const w2 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (w2.nextNode()) { const t = w2.currentNode; let pe = t.parentElement, own = true; while (pe && pe !== el) { if (!isInline(pe)) { own = false; break; } pe = pe.parentElement; } if (!own) continue;
          for (let i = 0; i < t.length; i++) { rg.setStart(t, i); rg.setEnd(t, i + 1); const rc = rg.getClientRects()[0]; chars.push({ c: t.data[i], y: rc && (rc.width > 0 || t.data[i] === " ") ? rc.top + rc.height / 2 : null }); } }
        const ys = []; for (const c of chars) if (c.y != null && c.c.trim() && !ys.some((y) => Math.abs(y - c.y) < 4)) ys.push(c.y);
        if (ys.length < 2) continue; ys.sort((a, b) => a - b);
        const line = (c) => c.y == null ? -1 : ys.findIndex((y) => Math.abs(y - c.y) < 4);
        const text = chars.map((c) => c.c).join(""), n = ys.length;
        const onLine = (k) => chars.filter((c) => line(c) === k).map((c) => c.c).join("").trim();
        const why = []; const last = onLine(n - 1), prev = onLine(n - 2);
        // 212.145 (owner): the last line carries a phrase, never one word ("need 4½", "about 3)." — not "4½" or "3).")
        // (a two-word label that wraps has no choice; three or more words — a sentence, a list of names — do)
        const words = text.trim().split(/[\s/]+/).filter(Boolean).length, lastWords = last.split(/[\s/]+/).filter(Boolean).length;
        if (words >= 3 && lastWords < 2 && prev.length > last.length) why.push(`"${last}" alone on the last line`);
        SCORE.lastIndex = 0; let m;
        while ((m = SCORE.exec(text))) { const ls = new Set(); for (let i = m.index; i < m.index + m[0].length; i++) if (chars[i].c.trim()) ls.add(line(chars[i])); ls.delete(-1); if (ls.size > 1) why.push(`score "${m[0]}" split across lines`); }
        if (why.length) res.push(why.join("; ") + " — " + text.replace(/\s+/g, " ").trim().slice(0, 80));
      }
      // 212.145: text the code holds on one line (white-space: nowrap) really stays on one line — 212.144's
      // "*{text-wrap:balance}" reset every child of a nowrap element back to wrapping
      for (const el of document.querySelectorAll("body *")) {
        if (getComputedStyle(el).whiteSpace !== "nowrap" || !el.textContent.trim()) continue;
        const ys = new Set(); const w3 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (w3.nextNode()) { const t = w3.currentNode; for (let i = 0; i < t.length; i++) { if (!t.data[i].trim()) continue; rg.setStart(t, i); rg.setEnd(t, i + 1); const rc = rg.getClientRects()[0]; if (rc && rc.width > 0) ys.add(Math.round((rc.top + rc.height / 2) / 6)); } }
        if (ys.size > 1 && [...ys].some((y) => [...ys].some((z) => Math.abs(y - z) > 1))) res.push(`no-wrap text wraps — ${el.textContent.replace(/\s+/g, " ").trim().slice(0, 60)}`);
      }
      return res;
    }, fs.readFileSync("lib/no-split-core.ts", "utf8").match(/SCORE_TOKEN = \/(.+)\/gu;/)[1]);
    for (const x of found) { const k = `${f}: ${x}`; bad.set(k, [...(bad.get(k) || []), w]); }
  }
}
await browser.close();
if (bad.size) { console.log("NO SPLIT: FAIL — text that breaks the display standard:\n  " + [...bad].map(([k, ws]) => `${k} (at ${ws.join("/")}px)`).join("\n  ")); process.exit(1); }
console.log("no split: PASS (every gallery screen at 320/360/390/430px — no split score, no few-character last line)");
