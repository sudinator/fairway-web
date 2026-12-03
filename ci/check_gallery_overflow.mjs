// 212.72 (owner, Oct 29: the Cup roster "does not fit in the width of the phone screen. This breaks the display rule we
// already have in place") — EVERY design-gallery screen is laid out at phone width and must not scroll sideways.
// Runs the gallery's HTML through headless Chromium (no screenshots) and fails on any page wider than the viewport.
import { chromium } from "playwright";
import fs from "fs"; import path from "path"; import { execSync } from "child_process";
const out = "/tmp/bnn-gallery-overflow";
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(".testout-screens/lib/design-gallery.js")) { execSync("npx tsc -p tsconfig.screens.json", { stdio: "pipe" }); execSync("node ci/patch_test_aliases.mjs .testout-screens", { stdio: "pipe" }); }
execSync("node .testout-screens/lib/design-gallery.js " + out, { stdio: "pipe" });
// Chromium: Playwright's own install (GitHub: `npx playwright install chromium`), or a pre-provisioned /opt/pw-browsers
const provisioned = fs.existsSync("/opt/pw-browsers") ? fs.readdirSync("/opt/pw-browsers").filter((x) => x.startsWith("chromium_headless_shell")).map((x) => path.join("/opt/pw-browsers", x, "chrome-linux", "headless_shell"))[0] : undefined;
let browser;
const exe = process.env.PLAYWRIGHT_CHROMIUM || provisioned;   // 212.109: honour the same override the gallery script does
try { browser = await chromium.launch(exe ? { executablePath: exe } : {}); }
catch (e) { console.log("GALLERY OVERFLOW: FAIL — Chromium is not available to Playwright (run `npx playwright install chromium`): " + (e && e.message ? e.message.split("\n")[0] : e)); process.exit(1); }
const bad = [];
// 212.147: the smallest phones too — every screen at 320px as well as 390px (the gallery pins 390, so it is unpinned)
for (const W of [390, 320]) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  for (const f of fs.readdirSync(out).filter((x) => x.endsWith(".html")).sort()) {
    await page.goto("file://" + path.join(out, f));
    if (W !== 390) await page.addStyleTag({ content: "body{width:auto!important}" });
    // the right edge of every element — a clipping frame hides sideways scroll, but not content that runs off the phone
    const w = await page.evaluate(() => Math.ceil(Math.max(...[...document.querySelectorAll("body *")].map((el) => el.getBoundingClientRect().right))));
    if (w > W + 1) bad.push(`${f}: content reaches ${w}px (phone is ${W})`);
  }
  await page.close();
}
await browser.close();
if (bad.length) { console.log("GALLERY OVERFLOW: FAIL — screens wider than the phone:\n  " + bad.join("\n  ")); process.exit(1); }
console.log("gallery overflow: PASS (every design-gallery screen fits a 390px and a 320px phone)");
