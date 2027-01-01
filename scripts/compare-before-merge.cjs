// 212.221: what the merge moves, from docs/sql/before_merge_check_212221.sql. Read only.
// usage: node scripts/compare-before-merge.cjs <old repo> <new repo> <export.csv>
// 1. every ended game scored by the old code and the new; 2. every member's index and each round's differential, old and new; 3. the index if each differential
// were rounded to a tenth first, as GHIN does (planned for 212.222).
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), Module = require("module");
function csv(file) {
  const t = fs.readFileSync(file, "utf8").replace(/^\ufeff/, ""), rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c; }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift(), k = head.indexOf("kind"), d = head.indexOf("data"); if (k < 0 || d < 0) throw new Error("not the export of before_merge_check_212221.sql");
  return rows.filter((r) => r.length > d && r[d]).map((r) => ({ kind: r[k], data: JSON.parse(r[d]) }));
}
if (process.argv[2] === "--index") {
  const repo = path.resolve(process.argv[3]), ts = Module.createRequire(__filename)("typescript"), find = (p) => [p + ".ts", p + ".tsx", p + "/index.ts"].find((x) => fs.existsSync(x)), orig = Module._resolveFilename;
  for (const ext of [".ts", ".tsx"]) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: { module: 1, target: 9, esModuleInterop: true, jsx: 4 } }).outputText, f);
  Module._resolveFilename = function (r, parent, ...rest) { if (r.startsWith("@/")) r = path.join(repo, r.slice(2)); try { return orig.call(this, r, parent, ...rest); } catch (e) { const x = find(r.startsWith(".") ? path.resolve(path.dirname(parent.filename), r) : r); if (x) return x; throw e; } };
  const G = require(repo + "/lib/golf.ts"), { prepareRound } = require(repo + "/lib/round-prep.ts"), by = new Map();
  for (const { kind, data } of csv(process.argv[4])) { if (kind !== "round") continue; const r = prepareRound({ ...data.round, holes: G.dedupeHoles(data.holes || []) }), u = data.round.user_id; (by.get(u) || by.set(u, { member: data.member, rounds: [] }).get(u)).rounds.push(r); }
  const tenth = (x) => Math.round(Number((x * 10).toFixed(6))) / 10;
  process.stdout.write(JSON.stringify([...by].map(([id, m]) => {
    const h = G.runningHandicap(G.handicapRounds(m.rounds)), n = h.usedDiffs.length;
    const best = [...h.allDiffs.slice(0, 20)].map(tenth).sort((a, b) => a - b).slice(0, h.used);
    return { id, member: m.member, index: h.index, used: h.used, total: h.total, ghin: h.index == null || !best.length ? null : tenth(best.reduce((s, x) => s + x, 0) / best.length + h.adj), n,
      rounds: m.rounds.map((r) => ({ id: r.id, date: String(r.played_at).slice(0, 10), course: r.course, holes: G.played(r).length, d: G.roundDifferential(r) })) };
  }))); process.exit(0);
}
const [oldRepo, newRepo, file] = process.argv.slice(2), run = (repo) => JSON.parse(cp.execFileSync(process.execPath, [__filename, "--index", repo, file], { maxBuffer: 1 << 28 }));
const all = csv(file), q = (s) => `"${String(s).replace(/"/g, '""')}"`, tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bnn-")), "games.csv"), games = all.filter((x) => x.kind === "game");
fs.writeFileSync(tmp, "code,data\n" + games.map((g) => `${q(g.data.game.code)},${q(JSON.stringify(g.data))}`).join("\n") + "\n");
const mig = all.filter((x) => x.kind === "migration").length; console.log(`MIGRATIONS recorded from 0266 on: ${mig} (11 expected up to 0276)`);
console.log(`GAMES: ${games.length} ended`); if (games.length) console.log(cp.execFileSync(process.execPath, [path.join(__dirname, "compare-scoring.cjs"), oldRepo, newRepo, tmp], { maxBuffer: 1 << 28 }).toString());
const A = new Map(run(oldRepo).map((m) => [m.id, m])), B = run(newRepo), f = (x) => (x == null ? "none" : x.toFixed(1)); let moved = 0, ghin = 0;
console.log(`MEMBERS: ${B.length} with finished rounds, ${all.length - games.length - mig} rounds`);
for (const b of B.sort((x, y) => x.member.localeCompare(y.member))) {
  const a = A.get(b.id), ch = b.rounds.filter((r) => { const o = a.rounds.find((x) => x.id === r.id).d; return (o == null) !== (r.d == null) || Math.abs((o ?? 0) - (r.d ?? 0)) > 0.005; });
  if (a.index !== b.index) moved++; if (b.ghin !== b.index) ghin++;
  if (a.index === b.index && !ch.length && b.ghin === b.index) continue;
  console.log(`${a.index !== b.index ? "INDEX " : "      "}${b.member}: ${f(a.index)} -> ${f(b.index)}${b.ghin !== b.index ? `   (212.222: ${f(b.ghin)})` : ""}`);
  for (const r of ch) { const o = a.rounds.find((x) => x.id === r.id).d; console.log(`          ${r.date} ${r.course}, ${r.holes} holes: ${o == null ? "not counted" : o.toFixed(2)} -> ${r.d == null ? "not counted" : r.d.toFixed(2)}`); }
}
console.log(`\n${moved} index(es) move with this merge; ${ghin} more would with GHIN's rounding (212.222).`);
