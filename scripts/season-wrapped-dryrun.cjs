// (loader from replay-play-order.cjs) replays exported production games through the app's REAL results code: hole order vs the detected play order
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

// 212.151 — Season Wrapped dry run: the members' exported season (docs/sql/export_season_wrapped_dryrun.sql → CSV) through
// the app's REAL code, exactly as components/season-wrapped.tsx loadSeason assembles it. Read-only; prints JSON.
// usage: node scripts/season-wrapped-dryrun.cjs <repo folder> <export.csv> [year]
const { buildSeasonSummary } = require(repo + '/lib/season-summary.ts');
const { seasonMatches } = require(repo + '/lib/season-matches.ts');
const { prepareRound } = require(repo + '/lib/round-prep.ts');
const { dedupeHoles } = require(repo + '/lib/golf.ts');
const { teamRoundsFrom } = require(repo + '/lib/team-rounds.ts');
const { withoutTestClubs } = require(repo + '/lib/test-clubs.ts');
const { reportPlayerNames } = require(repo + '/lib/report-names.ts');
function parseCsv(text) { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows; }
const rows = parseCsv(fs.readFileSync(csvPath, 'utf8')); const hdr = rows.shift();
const D = {}; for (const r of rows) if (r.length >= 2) D[r[hdr.indexOf('section')]] = r[hdr.indexOf('data')] ? JSON.parse(r[hdr.indexOf('data')]) : [];
const year = Number(process.argv[4] || 2026);
// The export replaces every account id on a player row with 'u_' + md5(id)[0..12]; pairings and foursomes still hold the
// raw ids, so they are mapped the same way here (an id that is a player's) — the codes then line up, as in the app.
const crypto = require('crypto');
const code = (id) => 'u_' + crypto.createHash('md5').update(id).digest('hex').slice(0, 12);
const known = new Set((D.game_players || []).map((p) => p.user_id).filter(Boolean));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const remap = (v) => Array.isArray(v) ? v.map(remap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x)])) : typeof v === 'string' && UUID.test(v) && known.has(code(v)) ? code(v) : v;
D.games = (D.games || []).map((g) => ({ ...g, pairings: remap(g.pairings), foursomes: remap(g.foursomes), teams: remap(g.teams) }));
const names = Object.fromEntries((D.names || []).map((n) => [n.uid, n.name]));
const testClubs = new Set(D.test_clubs || []);
const out = [];
for (const m of D.members || []) {
  const uid = m.uid;
  // the Dashboard's load (components/home.tsx): not deleted, holes de-duplicated, prepared; in-progress rounds kept out
  const rounds = (D.rounds || []).filter((r) => r.user_id === uid)
    .map((r) => prepareRound({ ...r, holes: dedupeHoles((D.holes || []).filter((h) => h.round_id === r.id)) }))
    .filter((r) => (r.status ?? 'final') !== 'in_progress')
    .sort((a, b) => +new Date(b.played_at) - +new Date(a.played_at));
  const keptGameIds = new Set(rounds.filter((r) => (r.played_at || '').startsWith(String(year)) && r.game_id).map((r) => r.game_id));
  let games = withoutTestClubs((D.games || []).filter((g) => keptGameIds.has(g.id) && g.status === 'ended'), testClubs)
    .map((g) => ({ ...g, players: reportPlayerNames((D.game_players || []).filter((p) => p.game_id === g.id), names) }));
  const { matches, playedWith } = seasonMatches(games, uid);
  // as season_club_stats: every club the member is an active member of (the export lists them), rounds played IN each club
  const clubStats = D.club_stats || D.club_stats_2026 || [];
  const memberClubs = new Set(m.clubs || clubStats.filter((c) => (c.rounds_by_member || []).some((x) => x.user_id === uid)).map((c) => c.name));
  const clubs = clubStats.filter((c) => memberClubs.has(c.name)).map((c) => {
    const list = c.rounds_by_member || []; const mine = list.find((x) => x.user_id === uid)?.rounds ?? 0;
    return { name: c.name, totalRounds: c.total_rounds, members: c.members, myRounds: mine, myRank: mine > 0 ? 1 + list.filter((x) => x.rounds > mine).length : null };
  });
  // team rounds (scramble / alternate shot): every ended one-ball game the member played
  const mine = new Set((D.game_players || []).filter((p) => p.user_id === uid).map((p) => p.game_id));
  const teamRounds = teamRoundsFrom(withoutTestClubs((D.games || []).filter((g) => mine.has(g.id)), testClubs).map((g) => ({ game: g, players: (D.game_players || []).filter((p) => p.game_id === g.id), rows: (D.alt_shot || []).filter((a) => a.game_id === g.id) })), uid);
  const playedWithMost = playedWith[0] ? { name: playedWith[0].name, rounds: playedWith[0].games } : null;
  // the profile's GHIN index (older exports lack it: the latest round's snapshot of it stands in)
  const ghinIndex = m.ghin_index !== undefined ? m.ghin_index : rounds.find((r) => r.handicap_index != null)?.handicap_index ?? null;
  const s = buildSeasonSummary({ year, name: names[uid] ?? m.name, rounds, matches, clubs, playedWithMost, teamRounds, ghinIndex });
  out.push({ member: m.name, input: { rounds: rounds.length, roundsInYear: rounds.filter((r) => (r.played_at || '').startsWith(String(year))).length, games: games.length, matches: matches.length, teamRounds: teamRounds.length, clubs: clubs.length }, summary: s });
}
console.log(JSON.stringify(out, null, 1));
