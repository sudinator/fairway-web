// 212.148 — one hole-stats rule, two languages. normalize_hole_stats (migration 0246) and lib/golf holeStatsRecorded /
// holePenalties must agree. ci/assert-penalty-tracking.sql inserts a fixture matrix and checks the SQL trigger's result
// against an expected table; this test reads that SAME matrix and expected table out of the SQL file and runs them
// through the TypeScript, so a change to either side alone fails (the SQL side in the chain, the TS side here).
const fs = require('fs'), path = require('path'), Module = require('module'), assert = require('node:assert/strict');
const repo = path.resolve(__dirname, '..'), req = Module.createRequire(repo + '/package.json'), ts = req('typescript');
const original = Module._load;
Module._load = function (id, parent, main) { return original.call(this, id.startsWith('@/') ? path.join(repo, id.slice(2)) : id, parent, main); };
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, f);
const { holeStatsRecorded, holePenalties } = require(repo + '/lib/golf.ts');
const sql = fs.readFileSync(path.join(repo, 'ci/assert-penalty-tracking.sql'), 'utf8');
const lit = (v) => { v = v.trim(); return v === 'null' || v.startsWith('null::') ? null : v === 'true' ? true : v === 'false' ? false : /^'.*'$/.test(v) ? v.slice(1, -1) : Number(v.replace(/::\w+/, '')); };
const matrix = sql.slice(sql.indexOf('-- BEGIN HOLE MATRIX'), sql.indexOf('-- END HOLE MATRIX'));
const rows = [...matrix.matchAll(/\('24600000-0000-0000-0000-000000000010',([^)]*)\)/g)].map((m) => m[1].split(',').map(lit));
const exp = sql.slice(sql.indexOf('-- BEGIN EXPECTED'), sql.indexOf('-- END EXPECTED'));
const expected = new Map([...exp.matchAll(/\((\d+),([^,()]+),([^,()]+)\)/g)].map((m) => [Number(m[1]), [lit(m[2]), lit(m[3])]]));
let n = 0;
assert.ok(rows.length >= 6 && expected.size === rows.length, `matrix markers found (${rows.length} rows, ${expected.size} expected)`); n++;
for (const [hole, , , , putts, fairway, penalties, sand] of rows) {
  const h = { putts, fairway, penalties, sand };
  const got = [holePenalties(h), holeStatsRecorded(h) ? (sand ?? false) : null];
  assert.deepEqual(got, expected.get(hole), `hole ${hole}: TypeScript ${JSON.stringify(got)} vs SQL expected ${JSON.stringify(expected.get(hole))}`); n++;
}
console.log(`hole-stats parity: PASS (${n} checks — lib/golf and normalize_hole_stats agree on the assertion's matrix)`);
