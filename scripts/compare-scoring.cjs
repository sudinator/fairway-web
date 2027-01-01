// 212.212: which past games read differently with a new scoring engine. Scores every ended game with the old code and the new, lists the differences. Read only.
// usage: node scripts/compare-scoring.cjs <old repo folder> <new repo folder> <scoring_check.csv from docs/sql/scoring_check_212212.sql>
const fs = require("fs"), path = require("path"), Module = require("module"), cp = require("child_process");
function games(file) {
  const t = fs.readFileSync(file, "utf8"), rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c; }
  if (f || row.length) { row.push(f); rows.push(row); }
  const at = rows.shift().indexOf("data"); return rows.filter((r) => r.length > at && r[at]).map((r) => JSON.parse(r[at]));
}
if (process.argv[2] === "--score") {
  const repo = path.resolve(process.argv[3]), ts = Module.createRequire(__filename)("typescript"), find = (p) => [p + ".ts", p + ".tsx", p + "/index.ts"].find((x) => fs.existsSync(x)), orig = Module._resolveFilename;
  for (const ext of [".ts", ".tsx"]) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: { module: 1, target: 9, esModuleInterop: true, jsx: 4 } }).outputText, f);
  Module._resolveFilename = function (r, parent, ...rest) { if (r.startsWith("@/")) r = path.join(repo, r.slice(2)); try { return orig.call(this, r, parent, ...rest); } catch (e) { const x = find(r.startsWith(".") ? path.resolve(path.dirname(parent.filename), r) : r); if (x) return x; throw e; } };
  const L = (n) => require(repo + "/lib/" + n), { gameMatches } = L("game-matches"), { skinsTotals } = L("game-results"), PS = L("player-scoring"), { scrambleResults } = L("scramble-game"), { lowdownCards } = L("lowdown"), { colosseumStandings } = L("colosseum");
  const out = games(process.argv[4]).map((d) => {
    const g = d.game, ps = (d.players || []).map((p) => ({ ...p, putts: [], fairways: [] })), rows = d.sides || [], nm = (k) => (ps.find((p) => p.user_id === k || p.id === k) || {}).display_name || k, lines = {};
    try {
      for (const m of gameMatches(g, ps, rows)) lines[`${m.a.map(nm).join(" & ")} v ${m.b.map(nm).join(" & ")} (${m.key})`] = m.status.noResult ? "no result" : !m.status.thru ? "not played" : m.status.lead === 0 ? `halved, ${m.status.thru} holes` : `${m.status.lead > 0 ? m.a.map(nm).join(" & ") : m.b.map(nm).join(" & ")} ${m.status.result}, ${m.status.thru} holes`;
      if (g.game_type === "skins") { const s = skinsTotals(g, ps); for (const [k, n] of Object.entries(s.byPlayer)) lines[nm(k)] = `${n} skins`; if (s.byTeam) for (const [k, n] of Object.entries(s.byTeam)) lines["team " + k] = `${n} skins`; }
      if (g.game_type === "scramble") for (const b of scrambleResults(g, ps, rows).board) lines[`team ${b.name}`] = `handicap ${b.handicap}, net ${b.net}, place ${b.pos}`;
      if (g.game_type === "lowdown") for (const c of lowdownCards(g, ps)) lines[`team ${c.name}`] = `${c.toPar} thru ${c.thru}`;
      if (g.game_type === "colosseum") for (const r of colosseumStandings(g, ps).rows) lines[`table ${r.name}`] = `${r.points} points, place ${r.pos}`;
      if (g.game_type !== "scramble" && g.game_type !== "alt_shot") for (const p of ps) lines[`card ${p.display_name}`] = `net ${PS.playerNet(p, g)}, ${PS.playerPoints(p, g)} points`;
    } catch (e) { lines.error = String(e.message || e); }
    return { code: g.code, name: g.name, type: g.game_type, date: String(g.played_at || "").slice(0, 10), lines };
  });
  fs.writeFileSync(process.argv[5], JSON.stringify(out)); process.exit(0);
}
const [, , oldRepo, newRepo, csv] = process.argv, run = (repo) => { const f = path.join(require("os").tmpdir(), `score-${process.pid}-${Math.random().toString(36).slice(2)}.json`); cp.execFileSync(process.execPath, [__filename, "--score", repo, csv, f], { stdio: "inherit" }); return JSON.parse(fs.readFileSync(f, "utf8")); };
const a = run(oldRepo), b = run(newRepo); let n = 0;
a.forEach((x, i) => { const y = b[i], d = [...new Set([...Object.keys(x.lines), ...Object.keys(y.lines)])].filter((k) => x.lines[k] !== y.lines[k]); if (!d.length) return; n++; console.log(`\n${x.date} ${x.name} (${x.code}, ${x.type})`); d.forEach((k) => console.log(`  ${k}: ${x.lines[k] ?? "-"}  ->  ${y.lines[k] ?? "-"}`)); });
console.log(`\n${a.length} ended games, ${n} read differently`);
