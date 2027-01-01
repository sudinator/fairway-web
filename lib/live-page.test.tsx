/** 212.205 (owner, Dec 29: the public link named the wrong winner of an aggregate four-ball and counted a player who plays along) —
 * what a SPECTATOR reads on the public scorecard, against the app's own results, in every format: allowances, live and stopped
 * games, missing scores, a start on 10, nine holes with typed and calculated handicaps, plays along, uneven sides, no teams.
 * The older parity test compared functions; the page had others of its own. This one opens the page. */
import "./live-page-stubs";
import { ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react"; import { createRoot } from "react-dom/client";
import Page from "@/app/live/[token]/page";
import { gameMatches } from "@/lib/game-matches";
import { colosseumStandings } from "@/lib/colosseum";
import { lowdownResults } from "@/lib/lowdown";
import { scrambleResults } from "@/lib/scramble-game";
import { skinsTotals, singlesTeamStandings, foursomeTeamStandings } from "@/lib/game-results";
import { liveCupSessionScore } from "@/lib/live-competition";
import { posWithin, tiedWithin, rankVal, playerPoints, sortLeaderboard } from "@/lib/player-scoring";
import { fmtSkins } from "@/lib/skins-format";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)); const pick = <T,>(x: T[]) => x[ri(0, x.length - 1)];
const NAMES = ["Amit","Sam","Vikram","Probir","Neil","Raj","Dev","Omar","Paul","Ken","Lee","Max","Ian","Tom"];
const half = (n: number) => { const w = Math.floor(n + 1e-9), h = n - w >= .5 - 1e-9; return w === 0 && h ? "½" : `${w}${h ? "½" : ""}`; };
const chk = (fmt: string, what: string, okv: boolean, ex: string) => ok(okv, `${fmt} :: ${what} — ${ex.slice(0, 300)}`);
async function page(payload: any) { (globalThis as any).__live = JSON.parse(JSON.stringify(payload)); const el = document.createElement("div"); document.body.appendChild(el); const root = createRoot(el); await act(async () => { root.render(<Page />); }); await act(async () => { await Promise.resolve(); }); return { el, done: () => { act(() => root.unmount()); el.remove(); } }; }
async function one(fmt: string, o: any) {
  const nH = o.nine ? 9 : 18, meta = Array.from({ length: nH }, (_, i) => ({ n: i + 1, par: pick([3,4,4,5]), si: o.nine ? i + 1 : ((i * 7) % 18) + 1 }));
  const NA = o.na ?? 4, NB = o.nb ?? 4, N = NA + NB + (o.rider ? 1 : 0);
  const players: any[] = Array.from({ length: N }, (_, i) => { const isR = i >= NA + NB, thru = o.stop ? ri(5, nH - 1) : nH, sh = o.stop; return { id: `p${i}`, user_id: `u${i}`, display_name: NAMES[i], team: o.noTeams ? null : i < NA ? "A" : isR ? "A" : "B", tee_group: 1, course_handicap: ri(0, 28), course_handicap_source: o.derived ? "ghin" : "manual", handicap_index: null, slope: null, rating: null, no_show: false, plays_along: isR, start_hole: o.start ?? null, putts: [], fairways: [], penalties: [], sand: [], _t: thru, sh }; });
  const thruAll = o.stop ? ri(5, nH - 1) : nH; const s0 = (o.start ?? 1) - 1;
  players.forEach((p) => { const thruMine = o.spread ? ri(1, nH) : thruAll; p.scores = meta.map((h, i) => (((i - s0 + nH) % nH) < thruMine && !(o.miss && rnd() < .04) ? Math.max(1, h.par + ri(-1, 3)) : null)); if (o.rider && p.plays_along) p.scores = meta.map((h) => Math.max(1, h.par - 1)); });
  const A = players.slice(0, NA).map((p) => p.user_id), B = players.slice(NA, NA + NB).map((p) => p.user_id);
  const swapSides = o.swapSides;
  const fs: any[] = []; for (let k = 0, i = 0; i < Math.max(NA, NB); i += 2, k++) { const a = A.slice(i, i + 2), b = B.slice(i, i + 2); if (a.length && b.length) fs.push({ id: `f${k}`, name: `Match ${k + 1}`, swap: rnd() < .5, a: swapSides ? b : a, b: swapSides ? a : b }); }
  const pr: any[] = []; const L = Math.max(NA, NB); for (let i = 0; i < L; i++) pr.push({ a: A[i % NA], b: B[i % NB] });
  const own = !["alt_shot", "scramble"].includes(fmt); if (!own) players.forEach((p) => { p.scores = []; });
  const alt: any[] = []; if (!own) for (const f of fs) for (const side of ["a", "b"]) meta.forEach((h, i) => { if (((i - s0 + nH) % nH) < thruAll) alt.push({ game_id: "g", foursome_id: f.id, side, hole_index: i, strokes: Math.max(1, h.par + ri(-1, 2)) }); });
  const teams = o.noTeams ? null : [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }];
  const game: any = { id: "g", name: "G", course: "C", course_par: meta.reduce((s, h) => s + h.par, 0), game_type: fmt, status: o.live ? "active" : "ended", allowance_pct: o.allow ?? 100, team_score_mode: o.agg ? "aggregate" : "best_ball", skins_mode: o.split ? "split" : "carryover", trifecta_scoring: "match", stroke_basis: o.gross ? "gross" : "net", teams, holes_meta: meta, pairings: ["match", "skins"].includes(fmt) && !o.skins2 ? pr : [], foursomes: ["fourball", "alt_shot", "trifecta", "scramble", "lowdown"].includes(fmt) || o.skins2 ? fs : null, played_at: "2026-12-01", ended_at: null, scramble_mode: fmt === "scramble" ? (o.field ? "field" : "match") : null, scramble_handicap: fmt === "scramble" ? (o.agreed ? "agreed" : "usga") : null, scramble_allowance: null, scramble_team_size: null, lowdown_count: 2, lowdown_mode: fmt === "lowdown" ? (o.field ? "stroke" : "match") : null, lowdown_rotation: true };
  if (fmt === "skins" && o.ind) { game.pairings = []; game.teams = null; players.forEach((p) => (p.team = null)); }
  if (o.agreed) fs.forEach((f) => { f.a_hcp = ri(0, 12); f.b_hcp = ri(0, 12); });
  const m = (u: string) => players.find((p) => p.user_id === u)!.id;
  const payload = { game: { ...game, teams: game.teams || [] }, players: players.map((p) => ({ id: p.id, display_name: p.display_name, avatar_url: null, course_handicap: p.course_handicap, course_handicap_source: p.course_handicap_source === "manual" ? "manual" : "derived", ch: p.course_handicap, team: p.team, tee_group: p.tee_group, no_show: false, plays_along: p.plays_along, scores: p.scores, start_hole: p.start_hole, putts: [], fairways: [], penalties: [], sand: [] })), pairings: game.pairings.map((x: any) => ({ a: m(x.a), b: m(x.b) })), foursomes: (game.foursomes || []).map((f: any) => ({ id: f.id, name: f.name, swap: f.swap, a_hcp: f.a_hcp ?? null, b_hcp: f.b_hcp ?? null, a: f.a.map(m), b: f.b.map(m) })), alt_shot_scores: alt };
  let v; try { v = await page(payload); } catch (e: any) { chk(fmt, "page renders", false, String(e).slice(0, 200)); return; }
  const T = v.el.textContent!.replace(/\u00a0/g, " "), tag = JSON.stringify(o), nm = (u: string) => players.find((p) => p.user_id === u)!.display_name;
  const after = (h: string) => { const t = [...v.el.querySelectorAll("div")].find((d) => d.children.length === 0 && d.textContent === h.toUpperCase()); return t?.nextElementSibling as HTMLElement | null; };
  // player status lines
  const rowOf = (n: string) => [...v.el.querySelectorAll("div")].filter((d) => /cursor: pointer/.test(d.getAttribute("style") || "") && (d.children[0]?.textContent || "").includes(n)).map((d) => (d.children[1]?.textContent || "").replace(/^.*?gross \d+/, "").replace(/^not started/, "").replace(/^ · /, ""))[0] ?? "";
  const ms = gameMatches(game, players as any, alt as any);
  if (!o.noTeams && ts(fmt) && !(fmt==="scramble"&&o.field)) { // team score
    const el = after("Team scores"); const st = fmt === "match" ? singlesTeamStandings(game, players as any).decidedPts : fmt === "trifecta" ? null : ["fourball", "alt_shot"].includes(fmt) ? foursomeTeamStandings(game, players as any, alt as any).decidedPts : null;
    const want = { A: 0, B: 0 } as any; for (const x of ms) { if (x.status.noResult || !x.status.decided) continue; const ta = players.find((p) => p.user_id === x.a[0])!.team, tb = ta === "A" ? "B" : "A"; if (x.status.lead === 0) { want.A += .5; want.B += .5; } else want[x.status.lead > 0 ? ta : tb]++; }
    if (st) chk(fmt, "app's two totals agree (self-check)", st.A === want.A && st.B === want.B, tag);
    if (el) { const got: any = {}; [...el.querySelectorAll("div")].forEach((d) => { if (/font-size: 28px/.test(d.getAttribute("style") || "")) { const k = d.parentElement!.textContent!.startsWith("Reds") ? "A" : "B"; got[k] = d.textContent; } });
      chk(fmt, "team score", got.A === half(want.A) && got.B === half(want.B), `${tag} app ${half(want.A)}-${half(want.B)} page ${got.A}-${got.B}`);
      const win = want.A === want.B ? null : want.A > want.B ? "Reds" : "Blues"; const w = T.match(/(Reds|Blues) wins,/); if (!o.live && ["fourball","match","trifecta"].includes(fmt) && ms.every((x) => x.status.decided || x.status.noResult)) chk(fmt, "winner named", (w?.[1] ?? null) === win, `${tag} app ${win} page ${w?.[1]}`);
    } else chk(fmt, "team score", false, `${tag} no Team scores section`); }
  if (["match", "fourball", "trifecta"].includes(fmt)) for (const p of players) {
    const mine = ms.filter((x) => (fmt === "trifecta" ? x.kind === "sides" : true) && [...x.a, ...x.b].includes(p.user_id)); const line = rowOf(p.display_name);
    if (!mine.length) { chk(fmt, "player line (playing along)", line === "plays along", `${tag} ${p.display_name}: "${line}"`); continue; }
    const say = mine.map((x) => { const l = x.a.includes(p.user_id) ? x.status.lead : -x.status.lead, s = x.status, T0 = fmt === "match" ? "" : "team "; if (!s.thru) return "~"; if (s.decided) return l === 0 ? "halved" : `${T0}${l > 0 ? "won" : "lost"} ${s.result}`; return l === 0 ? "all square" : fmt === "match" ? (l > 0 ? `${l} up` : `${-l} dn`) : l > 0 ? `team ${l} up` : `team ${-l} dn`; });
    if (say.includes("~")) continue;
    if (o.agg && !o.live) { const w = say[0].includes("won") ? "won" : say[0].includes("lost") ? "lost" : "halved"; chk(fmt, "player line names the WRONG winner (aggregate)", line.includes(w), `${tag} ${p.display_name}: app "${say[0]}" page "${line}"`); }
    chk(fmt, `player line${o.agg ? " (aggregate)" : ""}${o.nine && o.derived ? " (9 holes, calculated handicap)" : ""}`, say.every((x) => line.toLowerCase().includes(x.toLowerCase())), `${tag} ${p.display_name}: app "${say.join(" / ")}" page "${line}"`);
  }
  if (!o.noTeams && !["stableford","stroke","skins"].includes(fmt)) { const c = liveCupSessionScore({ id: "s", name: "S", format: fmt as any, session_order: 1, play_date: null, points_per_match: 1, planned_match_count: null, game: payload.game as any, players: payload.players as any, pairings: payload.pairings, foursomes: payload.foursomes, alt_shot_scores: alt });
    let a = 0, b = 0; for (const x of ms) { if (x.status.noResult || !x.status.decided) continue; const ta = players.find((p) => p.user_id === x.a[0])!.team; if (x.status.lead === 0) { a += .5; b += .5; } else ((x.status.lead > 0) === (ta === "A")) ? a++ : b++; }
    chk(fmt, `RYDER CUP PAGE score${o.nine && o.derived ? " (9 holes, calculated handicap)" : ""}`, c.decidedA === a && c.decidedB === b, `${tag} app ${a}-${b} cup ${c.decidedA}-${c.decidedB}`); }
  if (["match", "fourball", "alt_shot", "trifecta"].includes(fmt)) { // matchups
    const body = T.slice(T.indexOf("MATCHUPS"), T.indexOf("SCORECARDS")); let pos = 0;
    for (const x of ms) { if (!x.status.thru) continue; const s = x.status, single = x.kind === "singles"; const tn = (k: string[]) => (players.find((p) => p.user_id === k[0])!.team === "A" ? "Reds" : "Blues"); const w = s.lead > 0 ? x.a : x.b;
      const want = s.decided ? (s.lead === 0 ? "halved" : single ? `won ${s.result}` : `${o.noTeams ? "Team" : tn(w)} won ${s.result}`) : s.lead === 0 ? "all square" : single ? `${Math.abs(s.lead)} up` : `${o.noTeams ? "Team" : tn(w)} ${Math.abs(s.lead)} up`;
      const at = body.toLowerCase().indexOf(want.toLowerCase(), pos); chk(fmt, "matchups", at >= 0, `${tag} want "${want}" in "${body.slice(pos, pos + 90)}"`); if (at >= 0) pos = at + 1; } }
  if (fmt === "colosseum") { const st = colosseumStandings(game, players as any); const rows = [...v.el.querySelectorAll("[data-live-colosseum] tbody tr")].map((r) => [...r.children].map((c) => c.textContent).join("|"));
    const want = st.rows.map((r) => [r.pos, r.name, r.won, r.lost, r.halved, half(r.points), r.holes > 0 ? `+${r.holes}` : r.holes].join("|")); chk(fmt, `table${o.rider ? " (someone plays along)" : ""}${o.start ? " (start on 10)" : ""}`, JSON.stringify(rows) === JSON.stringify(want), `${tag} app ${want.slice(0, 2)} page ${rows.slice(0, 2)}`);
    if (o.rider) chk(fmt, "rider not in the table", !rows.some((r) => r.includes(NAMES[N - 1])), tag); }
  if (fmt === "scramble") { const r = scrambleResults(game, players as any, alt as any), body = v.el.querySelector("[data-live-scramble]")?.textContent?.replace(/\u00a0/g, " ") || ""; if (o.field) r.board.forEach((b) => chk(fmt, "leaderboard", body.includes(`${b.pos} · ${b.name}`), `${tag} ${b.pos} ${b.name} in ${body.slice(0, 120)}`)); else r.matches.forEach((x) => chk(fmt, "matches", body.includes(x.line.replace(/\u00a0/g, " ")), `${tag} "${x.line}" in "${body.slice(0, 160)}"`)); }
  if (fmt === "lowdown") { const r = lowdownResults(game, players as any), body = (v.el.querySelector("[data-live-lowdown]")?.textContent || "").replace(/\u00a0/g, " "); r.matches.forEach((x: any) => { if (r.mode === "stroke" || !x.status.thru) return; const s = x.status, w = s.lead > 0 ? x.aName : x.bName; const want = s.decided ? (s.lead === 0 ? "Halved" : `${w} won ${s.result}`) : ""; if (want && !r.standings.length) chk(fmt, "matches", body.includes(want), `${tag} "${want}" in "${body.slice(-200)}"`); }); r.board.forEach((c: any) => { if (r.mode === "stroke") chk(fmt, "leaderboard", body.includes(c.name) && body.includes(c.toPar === 0 ? "E" : c.toPar > 0 ? `+${c.toPar}` : `${c.toPar}`), `${tag} ${c.name} ${c.toPar}`); }); }
  if (fmt === "skins") { const t = skinsTotals(game, players as any); if (t.byTeam) { const el = after("Team scores"); const got: any = {}; el?.querySelectorAll("div").forEach((d) => { if (/font-size: 28px/.test(d.getAttribute("style") || "")) got[d.parentElement!.textContent!.startsWith("Reds") ? "A" : "B"] = d.textContent; }); chk(fmt, `team skins${o.agg ? " (aggregate)" : ""}`, got.A === fmtSkins(t.byTeam.A || 0), `${tag} app ${t.byTeam.A} page ${got.A}`); } else for (const p of players) { const r = [...v.el.querySelectorAll("span")].find((s) => s.textContent === p.display_name)?.nextElementSibling?.textContent || ""; chk(fmt, "player skins", r === `${fmtSkins(t.byPlayer[p.user_id] || 0)} skins`, `${tag} ${p.display_name} app ${t.byPlayer[p.user_id]} page ${r}`); }
    chk(fmt, "how it works (halved ties)", !(o.split && /carries the pot forward/.test(T)), tag); }
  if (fmt === "stableford" || fmt === "stroke") { const board = sortLeaderboard(players as any, game); const names = [...v.el.querySelectorAll("div")].filter((d) => /cursor: pointer/.test(d.getAttribute("style") || "")).map((d) => NAMES.find((n) => d.textContent!.includes(n))); if (o.noTeams) chk(fmt, "order", names.every((n, i) => rankVal(players.find((p) => p.display_name === n) as any, game) === rankVal(board[i], game)), `${tag} app ${board.map((p) => p.display_name)} page ${names}`);
    if (o.noTeams) names.forEach((n, i) => { const p = players.find((q) => q.display_name === n) as any; const want = `${tiedWithin(p, players as any, game) ? "T" : ""}${posWithin(p, players as any, game)}`; const row=[...v.el.querySelectorAll("div")].filter((d) => /cursor: pointer/.test(d.getAttribute("style") || ""))[i]; const got=row.querySelector("span")!.textContent; chk(fmt, "position number (ties)", got===want, `${n}: app ${want} page ${got}`); });
    if (fmt === "stableford") for (const p of players) { const r = [...v.el.querySelectorAll("span")].filter((s) => s.textContent === p.display_name).pop()?.nextElementSibling?.textContent || ""; chk(fmt, "points", r === `${playerPoints(p as any, game)} pts`, `${tag} ${p.display_name} app ${playerPoints(p as any, game)} page ${r}`); } }
  if (o.agg && fmt === "fourball") chk(fmt, "says it's aggregate", /aggregate|both|added/i.test(T.slice(0, 500)), T.slice(T.indexOf("HOW IT"), T.indexOf("HOW IT") + 160));
  const tagTxt = v.el.querySelector("span[style*='letter-spacing: 1.5px'][style*='font-weight: 700']")?.textContent; chk(fmt, "format name is readable", !/_/.test(tagTxt || ""), String(tagTxt));
  v.done();
}
const ts = (f: string) => ["match", "fourball", "alt_shot", "trifecta", "colosseum", "lowdown", "scramble"].includes(f);
/** The owner's three cases (Dec 29), with the answer worked out by hand — not by the engines the page uses. */
async function named() {
  const meta = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), all = (n: number) => Array(18).fill(n);
  const P = (id: string, name: string, team: string, ch: number, scores: number[], x: object = {}) => ({ id, display_name: name, avatar_url: null, course_handicap: ch, course_handicap_source: "manual", ch, team, tee_group: 1, no_show: false, plays_along: false, start_hole: null, scores, putts: [], fairways: [], penalties: [], sand: [], ...x });
  const G = (gt: string, x: object = {}) => ({ name: "G", course: "C", course_par: 72, game_type: gt, status: "ended", allowance_pct: 100, team_score_mode: "best_ball", teams: [{ key: "A", name: "Reds" }, { key: "B", name: "Blues" }], holes_meta: meta, played_at: null, ended_at: null, ...x });
  const text = async (payload: object) => { const v = await page(payload), t = v.el.textContent!.replace(/\u00a0/g, " "); return { t, v }; };
  // 1. Four-ball aggregate with handicaps: Reds net 3 + 7 = 10, Blues 4 + 4 = 8 (Sam 5, a stroke a hole). Blues win every hole, 10 & 8;
  //    on better ball the Reds would (3 v 4) — which is what each player's line used to say.
  const four = { players: [P("a", "Amit", "A", 0, all(3)), P("b", "Raj", "A", 0, all(7)), P("c", "Vik", "B", 0, all(4)), P("d", "Sam", "B", 18, all(5))], pairings: [], foursomes: [{ id: "f", name: "Match 1", swap: false, a: ["a", "b"], b: ["c", "d"], a_hcp: null, b_hcp: null }], alt_shot_scores: [] };
  let x = await text({ game: G("fourball", { team_score_mode: "aggregate" }), ...four });
  ok(x.t.includes("Blues wins, 1–0") && x.t.includes("Blues won 10 & 8"), `aggregate: the Blues win 10 & 8 (${x.t.slice(300, 700)})`);
  ok((x.t.match(/team won 10 & 8/g) || []).length === 2 && (x.t.match(/team lost 10 & 8/g) || []).length === 2, "aggregate: the line under all four players says the same");
  ok(/added on every hole \(aggregate\)/.test(x.t), "aggregate: How it works says so"); x.v.done();
  x = await text({ game: G("fourball"), ...four }); ok(x.t.includes("Reds wins, 1–0") && (x.t.match(/team won 10 & 8/g) || []).length === 2 && !/aggregate/.test(x.t), "the same cards at best ball: the Reds win"); x.v.done();
  // 2. Colosseum with somebody playing along on the lowest card: three v two is six matches, and he is in none of them
  const col = [P("a", "Amit", "A", 0, all(4)), P("b", "Raj", "A", 0, all(5)), P("c", "Vik", "B", 0, all(6)), P("r", "Rider", "B", 0, all(2), { plays_along: true })];
  x = await text({ game: G("colosseum"), players: col, pairings: [], foursomes: [], alt_shot_scores: [] });
  const rows = [...x.v.el.querySelectorAll("[data-live-colosseum] tbody tr")].map((r) => r.textContent!);
  ok(rows.length === 3 && !rows.some((r) => r.includes("Rider")) && /3 PLAYERS · 2 OF 2 MATCHES/.test(x.t), `Colosseum: whoever plays along is not in the table or the count (${rows.join(" / ")})`);
  ok(/Reds.*?2Blues/.test(x.t) && !/Rider is Champion/.test(x.t) && x.t.includes("Rider (plays along)"), "Colosseum: the Reds lead 2–0, and he is marked as playing along"); x.v.done();
  // 3. Colosseum off the 10th: Amit wins 10–18 and 1, loses 2–9. In play order that is ten up after ten: 10 up on the table
  const am = meta.map((h) => (h.n >= 10 || h.n === 1 ? 3 : 5));
  x = await text({ game: G("colosseum", { teams: [] }), players: [P("a", "Amit", "", 0, am, { team: null, start_hole: 10 }), P("b", "Raj", "", 0, all(4), { team: null, start_hole: 10 })], pairings: [], foursomes: [], alt_shot_scores: [] });
  ok(/1Amit1001\+10/.test([...x.v.el.querySelectorAll("[data-live-colosseum] tbody tr")][0]?.textContent || ""), `Colosseum from hole 10: won 10 & 8, ten holes up (${x.v.el.querySelector("[data-live-colosseum] tbody")?.textContent})`); x.v.done();
  // wording
  x = await text({ game: G("skins", { teams: [], skins_mode: "split" }), players: four.players, pairings: [], foursomes: [], alt_shot_scores: [] }); ok(/players who tied share it/.test(x.t) && !/carries the pot/.test(x.t), "skins, ties halved: How it works says so"); x.v.done();
  // 4. A singles player with two matches: Ann 20 v Bob 18 gets 2 strokes, v Cal 2 gets 18. The open card shows both sets, by name
  const open = async (v: { el: HTMLElement }, n: string) => { const row = [...v.el.querySelectorAll("div")].filter((d) => /cursor: pointer/.test(d.getAttribute("style") || "")).find((d) => (d.children[0]?.textContent || "").includes(n))!; await act(async () => { row.click(); }); return row.textContent!.replace(/\u00a0/g, " "); };
  x = await text({ game: G("match"), players: [P("a", "Ann", "A", 20, all(5)), P("b", "Bob", "B", 18, all(5)), P("c", "Cal", "B", 2, all(5))], pairings: [{ a: "a", b: "b" }, { a: "a", b: "c" }], foursomes: [], alt_shot_scores: [] });
  let card = await open(x.v, "Ann"); ok(card.includes("v Bob") && card.includes("v Cal"), `two matches: the card names both opponents' strokes (${card.slice(-160)})`);
  const glyphs = (c: string) => x.v.el.querySelectorAll(`polygon[fill="${c}"]`).length; ok(glyphs("#7B4FA3") === 18 + 1, `two matches: 18 strokes v Cal, and one in the key (${glyphs("#7B4FA3")})`); x.v.done();
  // 5. Nothing decided: no matches yet, then a game stopped after two holes
  x = await text({ game: G("match", { status: "active" }), players: [P("a", "Ann", "A", 0, []), P("b", "Bob", "B", 0, [])], pairings: [], foursomes: [], alt_shot_scores: [] });
  ok(x.t.includes("No matches set yet") && !/All matches in|Match tied/.test(x.t), "before the matchups: not a tied match"); x.v.done();
  x = await text({ game: G("match"), players: [P("a", "Ann", "A", 0, [4, 4]), P("b", "Bob", "B", 0, [4, 4])], pairings: [{ a: "a", b: "b" }], foursomes: [], alt_shot_scores: [] });
  ok(x.t.includes("No match has a result") && !/All matches in|Match tied/.test(x.t), "stopped after two holes: no result, not a tie"); x.v.done();
  // 6. How the handicaps are described
  const how = async (gt: string, g: object) => { const v = await text({ game: G(gt, g), ...four }); v.v.done(); return v.t.slice(v.t.indexOf("HOW IT WORKS"), v.t.indexOf("HOW IT WORKS") + 520); };
  let h = await how("alt_shot", { allowance_pct: 60 }); ok(h.includes("60% of its two course handicaps") && !/half its|Handicaps play at/.test(h), "alternate shot: the allowance is said once");
  h = await how("scramble", { scramble_mode: "match", scramble_handicap: "agreed" }); ok(h.includes("agreed by the players") && !h.includes("USGA"), "scramble, agreed handicaps: says agreed");
  h = await how("scramble", { scramble_mode: "match", scramble_handicap: "usga", scramble_allowance: { "2": [50, 20] } }); ok(h.includes("own percentages") && !h.includes("USGA"), "scramble, the organizer's percentages: says so");
  h = await how("colosseum", {}); ok(h.includes("everyone on the other side") && !h.includes("every pair of players"), "Colosseum with two sides: across the sides only");
  // 7. Whoever plays along: on no team in a team game, on his own card in a scramble, and not when he never turned up
  const rider = (o: object = {}) => P("r", "Rider", "", 9, all(4), { team: null, plays_along: true, ...o });
  x = await text({ game: G("fourball"), ...four, players: [...four.players, rider()] }); ok(/PLAYING ALONG–?\S*Rider/.test(x.t.replace(/\s/g, "")) || /PLAYING ALONG[\s\S]{0,12}Rider/.test(x.t), `on no team: his card is on the page (${x.t.slice(-260)})`); x.v.done();
  x = await text({ game: G("scramble", { scramble_mode: "match", scramble_handicap: "usga" }), ...four, players: [...four.players, rider()] }); ok(/PLAYING ALONG[\s\S]{0,12}Rider/.test(x.t), "scramble: his own card is on the page");
  card = await open(x.v, "Rider"); ok(card.includes("course handicap") && !/vs opponent|team strokes/.test(card), "scramble: his strokes are his own"); x.v.done();
  x = await text({ game: G("scramble", { scramble_mode: "match", scramble_handicap: "usga" }), ...four, players: [...four.players, rider({ no_show: true })] }); ok(!/PLAYING ALONG/.test(x.t), "a no-show doesn't play along"); x.v.done();
}
(async () => {
  const base: any[] = [{}, { noTeams: true, spread: true, live: true }, { nine: true, derived: true, rider: true }, { start: 10, rider: true, stop: true }, { allow: 85 }, { live: true, stop: true }, { stop: true }, { miss: true }, { start: 10 }, { start: 10, stop: true }, { nine: true }, { nine: true, derived: true }, { noTeams: true }, { swapSides: true }, { rider: true }];
  for (let rep = 0; rep < 2; rep++) {
    for (const b of base) {
      await one("match", b); await one("fourball", b); await one("fourball", { ...b, agg: true }); await one("trifecta", b); await one("trifecta", { ...b, agg: true }); await one("alt_shot", b); await one("scramble", b); await one("scramble", { ...b, agreed: true }); await one("colosseum", b); await one("lowdown", b);
      if (!b.rider) { await one("stableford", b); await one("stroke", b); await one("stroke", { ...b, gross: true }); await one("skins", { ...b, ind: true }); await one("skins", { ...b, ind: true, split: true }); if (!b.noTeams) { await one("skins", b); await one("skins", { ...b, skins2: true }); await one("skins", { ...b, skins2: true, agg: true }); } }
      if (b.noTeams) { await one("scramble", { ...b, field: true }); await one("lowdown", { ...b, field: true }); }
    }
    await one("fourball", { na: 3, nb: 4 }); await one("fourball", { na: 3, nb: 4, agg: true }); await one("trifecta", { na: 3, nb: 4 }); await one("match", { na: 2, nb: 3 }); await one("colosseum", { na: 3, nb: 4 }); await one("colosseum", { na: 3, nb: 4, rider: true });
  }
  await named();
  report("public scorecard = the app");
})();
