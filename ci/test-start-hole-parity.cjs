// 212.149 — one start-hole rule, two languages. public.compute_start_hole (migration 0247) and lib/start-hole.ts
// computeStartHole must agree. ci/assert-start-hole.sql checks the SQL rule against a fixture matrix; this test reads
// that SAME matrix out of the SQL file and runs it through the TypeScript, so a change to either side alone fails.
const fs = require('fs'), path = require('path'), Module = require('module'), assert = require('node:assert/strict');
const repo = path.resolve(__dirname, '..'), req = Module.createRequire(repo + '/package.json'), ts = req('typescript');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, f);
const { computeStartHole, medianTime } = require(repo + '/lib/start-hole.ts');
const sql = fs.readFileSync(path.join(repo, 'ci/assert-start-hole.sql'), 'utf8');
const block = sql.slice(sql.indexOf('-- BEGIN START MATRIX'), sql.indexOf('-- END START MATRIX'));
const rows = [...block.matchAll(/\('([^']+)',\s*array\[([\d,]+)\],\s*(\d+)\)/g)].map((m) => ({ name: m[1], order: m[2].split(',').map(Number), expected: Number(m[3]) }));
let n = 0;
assert.ok(rows.length >= 8, `matrix found (${rows.length} rows)`); n++;
const holes = Array.from({ length: 18 }, (_, i) => i + 1);
for (const r of rows) {
  const t = holes.map(() => null); r.order.forEach((h, k) => { t[h - 1] = k + 1; });
  assert.equal(computeStartHole(holes, t), r.expected, `"${r.name}": TypeScript ${computeStartHole(holes, t)} vs SQL expected ${r.expected}`); n++;
}
assert.equal(computeStartHole(holes, holes.map(() => null)), null, 'nothing scored → null'); n++;
// the SQL median is percentile_disc(0.5): the lower middle
assert.deepEqual([medianTime([5]), medianTime([7, 3]), medianTime([9, 1, 5]), medianTime([4, 1, 3, 2])], [5, 3, 5, 2], 'lower median, as percentile_disc(0.5)'); n++;
console.log(`start-hole parity: PASS (${n} checks — lib/start-hole and compute_start_hole agree on the assertion's matrix)`);
