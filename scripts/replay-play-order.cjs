// 212.149 — replays exported production games through the app's REAL results code: hole order vs the detected play order
// (lib/start-hole.ts on the score audit), and the round clock as migration 0247 backfills it. Read-only; prints JSON.
// The export: docs/sql/export_ended_games.sql (Supabase SQL editor → Download → CSV).
// usage: node scripts/replay-play-order.cjs <repo folder> <games.csv>
const fs = require('fs'), path = require('path'), Module = require('module');
const repo = path.resolve(process.argv[2]), csvPath = process.argv[3];
const req = Module.createRequire(repo + '/package.json'), ts = req('typescript');
const orig = Module._load;
Module._load = function (id, parent, main) { return orig.call(this, id.startsWith('@/') ? path.join(repo, id.slice(2)) : id, parent, main); };
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: 1, target: 7, esModuleInterop: true, jsx: 4 } }).outputText, f);
const resolveTs = (p) => [p + '.ts', p + '.tsx', p + '/index.ts'].find((x) => fs.existsSync(x));
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) { try { return origResolve.call(this, request, parent, ...rest); } catch (e) { const base = request.startsWith('.') ? path.resolve(path.dirname(parent.filename), request) : request.startsWith(repo) ? request : null; const r = base && resolveTs(base); if (r) return r; throw e; } };
const { computeStartHole, medianTime } = require(repo + '/lib/start-hole.ts');
const { matchOutcomes } = require(repo + '/lib/match-outcomes.ts');
const { skinsTotals } = require(repo + '/lib/game-results.ts');
const { colosseumStandings } = require(repo + '/lib/colosseum.ts');
const { lowdownResults } = require(repo + '/lib/lowdown.ts');
const { buildHighlights } = require(repo + '/lib/game-highlights.ts');
const { buildRecapSections } = require(repo + '/lib/game-recap-sections.ts');

// minimal CSV (RFC 4180) reader
function parseCsv(text) { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows; }
const rows = parseCsv(fs.readFileSync(csvPath, 'utf8')); const hdr = rows.shift();
const games = rows.filter((r) => r.length >= 2).map((r) => JSON.parse(r[hdr.indexOf('data')]));

const report = []; let changed = 0, withStart = 0, offOne = 0;
for (const d of games) {
  const g = d.game, players = (d.players || []).map((p) => ({ ...p, start_hole: null })), holes = (g.holes_meta || []).map((h) => h.n);
  const fe = d.first_entry || [];
  // detected start per tee group (the rule), and the naive "first hole scored"
  const groups = new Map();
  players.forEach((p) => { const k = String(p.tee_group); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
  const startOf = {}; const notes = [];
  for (const [k, ps] of groups) {
    const ids = new Set(ps.map((p) => p.id));
    const byHole = holes.map((n) => medianTime(fe.filter((e) => ids.has(e[0]) && e[1] === n).map((e) => Date.parse(e[2]))));
    const s = computeStartHole(holes, byHole);
    const firstScored = fe.filter((e) => ids.has(e[0])).sort((a, b) => Date.parse(a[2]) - Date.parse(b[2]))[0];
    const orderStr = holes.map((n, i) => [n, byHole[i]]).filter((x) => x[1] != null).sort((a, b) => a[1] - b[1]).map((x) => x[0]).join(' ');
    startOf[k] = s;
    notes.push(`group ${k}: start ${s ?? '—'}${firstScored && firstScored[1] !== s ? ` (first entry was hole ${firstScored[1]})` : ''} · entry order: ${orderStr || 'no audit'}`);
    if (s != null && s !== holes[0]) offOne++;
  }
  const playersNew = players.map((p) => ({ ...p, start_hole: startOf[String(p.tee_group)] ?? null }));
  if (playersNew.some((p) => p.start_hole != null)) withStart++;
  // results, old vs new, through the app's own code
  const alt = d.alt_shot || [];
  const safe = (fn) => { try { return fn(); } catch (e) { return { error: String(e.message || e) }; } };
  const views = (ps) => ({
    matches: safe(() => matchOutcomes(g, ps, alt).map((m) => `${(m.a || m.aIds || []).join?.('/') ?? ''} v ${(m.b || m.bIds || []).join?.('/') ?? ''}: ${m.result ?? m.lead}`)),
    skins: g.game_type === 'skins' ? safe(() => skinsTotals(g, ps)) : null,
    colosseum: g.game_type === 'colosseum' ? safe(() => colosseumStandings(g, ps).rows?.map((r) => `${r.name ?? r.key}: ${r.points ?? ''} (${r.won ?? ''}-${r.lost ?? ''}-${r.halved ?? ''})`)) : null,
    colosseumMatches: g.game_type === 'colosseum' ? safe(() => colosseumStandings(g, ps).matches?.map((m) => `${m.a} v ${m.b}: ${m.status.result || m.status.lead} thru ${m.status.thru}`)) : null,
    lowdown: g.game_type === 'lowdown' ? safe(() => lowdownResults(g, ps).matches.map((m) => `${m.aName} v ${m.bName}: ${m.status.result || m.status.lead}`)) : null,
    recap: safe(() => { const h = buildHighlights(g, ps); const r = buildRecapSections(g, ps, alt, h, null); return { minutes: h.roundMinutes, tiles: (r.tiles || []).map((t) => `${t.label}: ${t.who} ${t.what}`), comeback: r.comeback ?? null, sub: r.sub ?? null }; }),
  });
  const before = views(players);
  // the clock as 0247 backfills it: a complete card finished when its last hole was first scored
  const playersClock = playersNew.map((p) => {
    const n = holes.length, mine = fe.filter((e) => e[0] === p.id);
    const firstPer = holes.map((h) => { const t = mine.filter((e) => e[1] === h).map((e) => Date.parse(e[2])); return t.length ? Math.min(...t) : null; });
    const complete = holes.every((_, i) => (p.scores?.[i] ?? 0) > 0) && firstPer.every((t) => t != null);
    const fin = complete ? Math.max(...firstPer) : null;
    return fin && p.clock_start && fin > Date.parse(p.clock_start) && (!p.clock_end || Math.abs(Date.parse(p.clock_end) - fin) > 60000) ? { ...p, clock_end: new Date(fin).toISOString() } : p;
  });
  const after = views(playersClock);
  const diffs = [];
  for (const k of Object.keys(before)) if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) diffs.push({ k, before: before[k], after: after[k] });
  if (diffs.length) changed++;
  report.push({ code: g.code, name: g.name, type: g.game_type, played: g.played_at, notes, diffs });
}
console.log(JSON.stringify({ games: games.length, withAudit: games.filter((d) => (d.first_entry || []).length).length, withStart, groupsNotOnHole1: offOne, gamesWithChanges: changed, report }, null, 1));
