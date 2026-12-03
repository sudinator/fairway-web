/** 212.71 (owner, Oct 29) — the recap additions: segments, side contests in the email, stats and streaks (dynamic on the
 *  share), the net front / back field line, par-or-better on the hole line, standouts in net birdies' place on the share,
 *  trifecta's results, and NO money anywhere. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { RecapBody } from "@/components/game/recap-body";
import { buildRecap } from "@/lib/game-recap";
import { recapEmailHtml } from "@/lib/recap-email";
import { game, players, contests, formatGames } from "@/lib/recap-mockups";
import type { Player } from "@/lib/game-types";

const r = buildRecap(game, players, []);
const sx = r.sections, h = r.highlights;
// ── segments: a Stableford with three sixes ──
ok(sx.segments?.length === 3 && sx.segments.every((x) => x.who.length >= 1 && x.unit === "pts"), `three sixes, each with its winner(s), in points (got ${JSON.stringify(sx.segments?.map((x) => [x.short, x.who, x.val]))})`);
const noScheme = buildRecap({ ...game, leg_config: { scheme: "none", metric: "pts", points: {} } } as never, players, []);   // segments OFF (no setting = sixes, as on the game screen)
ok(!noScheme.sections.segments, "segments off: no segments section");
const stroke = buildRecap(formatGames["stroke"].game, formatGames["stroke"].players, []);
ok(stroke.sections.segments?.length === 2 && stroke.sections.segments[0].unit === "net", "stroke play with nines: two segments, in net strokes");
// ── stats and streaks ──
ok(sx.statTiles.some((t) => t.label === "Fewest putts") && sx.statTiles.some((t) => t.label === "Longest par-or-better streak") && sx.statTiles.some((t) => t.label === "Most fairways"), `stat tiles for every stat entered (got ${sx.statTiles.map((t) => t.label).join(", ")})`);
const bare = players.map((p) => ({ ...p, putts: [], fairways: [] }) as unknown as Player);
const rb = buildRecap(game, bare, []);
ok(!rb.sections.statTiles.some((t) => t.label === "Fewest putts" || t.label === "Most fairways"), "no stats entered: no putts or fairways tiles");
// ── the field line and the hole line ──
ok(!!h.frontBackNet && Math.abs(h.frontBackNet.front + h.frontBackNet.back - (h.fieldNet ?? 0)) < 0.01, `the net front and back add up to the field average (${h.frontBackNet?.front} + ${h.frontBackNet?.back} vs ${h.fieldNet})`);
let t = renderScreen(<RecapBody game={game} recap={r} mode="share" contests={contests} netBirdiesTop={3} />);
const share = t.el.textContent || "";
ok(share.includes("Field avg (net)") && /out [0-9.]+ \((E|[+−][0-9.]+)\) · in [0-9.]+ \((E|[+−][0-9.]+)\)/.test(share), `share: "Field avg (net) 70.8 (−1.3) · out 35.3 (−0.8) · in 35.5 (−0.5)" (got "${share.match(/Field avg[^T]*/)?.[0]}")`);
ok((t.el.querySelector("[data-recap-field]") as HTMLElement)?.style.whiteSpace !== "nowrap" && (t.el.querySelector("[data-recap-field]") as HTMLElement)?.style.textOverflow !== "ellipsis", "share: the field line wraps on a small phone rather than running off it, never an ellipsis (212.143; was one line, 212.74)");
ok(/Toughest hole \d+ \(par \d, avg [0-9.]+, [+−]?[0-9.]+; (nobody made par|\d+ made par or better)/.test(share), "share: the toughest hole says who made par or better");
ok(!!t.el.querySelector("[data-recap-segments]") && !t.el.querySelector("[data-recap-segments-box]"), "share: segments as a line; no box");
ok(share.includes("Closest to the pin #12") && share.includes("Long drive #16"), "share: the side contests line");
// stat tiles on the share: notable only, two at most
const statLabels = ["Fewest putts", "Longest par-or-better streak", "Most fairways", "Bounce-back birdie"];
const shownStats = [...t.el.querySelectorAll("[data-recap-tiles] > div")].filter((d) => statLabels.some((l) => (d.textContent || "").toUpperCase().startsWith(l.toUpperCase()))).length;
ok(shownStats <= 2 && shownStats === Math.min(2, sx.statTiles.filter((x) => x.notable).length), `share: the notable stat tiles, two at most (shown ${shownStats}, notable ${sx.statTiles.filter((x) => x.notable).length})`);
// standouts take net birdies' place on the share
ok(!!h.standouts?.rows.length && !t.el.querySelector("[data-recap-net-birdies]") && share.includes("STANDOUT ROUNDS"), "share: a standout day shows standouts in net birdies' place");
t.unmount();
const calm = players.filter((p) => p.display_name !== "Probir Das");
const rc = buildRecap(game, calm, []);
t = renderScreen(<RecapBody game={game} recap={rc} mode="share" contests={[]} netBirdiesTop={3} />);
const nbRows = t.el.querySelectorAll("[data-recap-net-birdies] [data-recap-row], [data-recap-net-birdies] div").length;
ok(!rc.highlights.standouts?.rows.length ? !!t.el.querySelector("[data-recap-net-birdies]") && (t.el.textContent || "").includes("TOP 3") : true, `share: no standouts — net birdies, top 3 (${nbRows} nodes)`);
t.unmount();
// the app: segments box, every stat tile
t = renderScreen(<RecapBody game={game} recap={r} mode="app" contests={contests} />);
ok(!!t.el.querySelector("[data-recap-segments-box]") && sx.statTiles.every((x) => (t.el.textContent || "").includes(x.label.toUpperCase()) || (t.el.textContent || "").includes(x.label)), "app: the segments box and every stat tile");
t.unmount();
// ── the email: segments, contests, stats; no money ──
const html = recapEmailHtml(r, null, contests).replace(/<span style="white-space:nowrap">|<\/span>|<wbr>/g, "");   // 212.145: read past held phrases
ok(html.includes("SEGMENTS") && html.includes("SIDE CONTESTS") && html.replace(/<span style="white-space:nowrap">|<\/span>|<wbr>/g, "").includes("Closest to the pin")   /* 212.145: phrases held together */ && html.includes("STATS &amp; STREAKS"), "email: segments, side contests, stats and streaks");
ok(html.includes("Field avg (net)") && html.includes("· out ") && html.includes("· in "), "email: the field line in its new form");
for (const [label, out] of [["app", (() => { const x = renderScreen(<RecapBody game={game} recap={r} mode="app" contests={contests} />); const s = x.el.innerHTML; x.unmount(); return s; })()], ["share", share], ["email", html]] as const)
  ok(!/winnings|Money tab|\$\d|data-recap-money/i.test(out), `${label}: no money anywhere`);
// ── trifecta: its results table ──
const tf = buildRecap(formatGames["trifecta"].game, formatGames["trifecta"].players, []);
ok((tf.sections.matches?.rows.length ?? 0) === 6, `trifecta: six results — two singles and a four-ball per foursome (got ${tf.sections.matches?.rows.length})`);
// 212.72 (owner): the field average TOTAL shows whenever the nines do — six players, not only eight
const six = buildRecap(game, players.slice(0, 6), []);
ok(six.highlights.fieldNet != null && six.highlights.frontBackNet != null, `six players: the field average total and nines both show (${six.highlights.fieldNet} · ${JSON.stringify(six.highlights.frontBackNet)})`);
// ── 212.76 audit 7: a Cup session's points per match reach the recap's headline (the Cup page and email already used them)
const fb = formatGames["fourball"];
const one = buildRecap(fb.game, fb.players, []), two = buildRecap(fb.game, fb.players, [], { pointsPerMatch: 2 });
ok(/1–1|1 – 1/.test(one.headline) && /2–2|2 – 2/.test(two.headline), `a Cup session at 2 points a match reads 2–2 on the recap, not 1–1 (got "${one.headline}" / "${two.headline}")`);
// ── 212.114 (owner, Nov 15, option 1): the standouts heading names its basis
const eight = buildRecap(game, players, []);   // 8 players with index + tee → the field basis
let hs = renderScreen(<RecapBody game={game} recap={eight} mode="share" contests={[]} netBirdiesTop={3} />);
ok((hs.el.textContent || "").includes("best against the field (8+ scored)"), "8+ scored: the heading says 'against the field'");
hs.unmount();
const sixScored = buildRecap(game, players.slice(0, 6), []);
if (sixScored.highlights.standouts?.rows.length) {
  hs = renderScreen(<RecapBody game={game} recap={sixScored} mode="share" contests={[]} netBirdiesTop={3} />);
  ok((hs.el.textContent || "").includes("best against their own handicap (fewer than 8 scored"), "fewer than 8: the heading says 'against their own handicap'");
  hs.unmount();
}
ok(recapEmailHtml(eight, null, []).replace(/<span style="white-space:nowrap">|<\/span>|<wbr>/g, "").includes("best against the field (8+ scored)"), "email: the field basis named");
report("recap additions");
