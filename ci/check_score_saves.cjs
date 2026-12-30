#!/usr/bin/env node
/* 212.209 (owner, Dec 30: "make this robust and ensure this doesn't happen again"). Zero-baseline guard: every save of a score waits in
 * line behind the one before it (lib/game-score-sync, lib/team-score-sync) and carries a number (lib/save-numbers, 0268).
 *   off-line   a score RPC called anywhere but inside one of the two lines   (// score save: <what keeps it in order>)
 *   direct     a score column written straight to a table from a screen or the server
 *   unlisted   a score RPC in the app that lib/save-numbers doesn't number: any rpc named save_*score* / save_*round* / save_hole*
 * Usage: node ci/check_score_saves.cjs [--self-test] [root] */
const ts = require("typescript"), fs = require("fs"), path = require("path");
const LINES = /^(createGameScoreWriter|createTeamScoreWriter)$/, SCOREISH = /^save_(\w*score\w*|\w*round\w*|hole\w*)$/;
const COLUMNS = { game_players: /^(scores|putts|fairways|penalties|sand)$/, holes: /^(strokes|putts|fairway|penalties|sand)$/, game_alt_shot_scores: /./ };
function scan(file, src, listed) {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), lines = src.split("\n"), found = [];
  const line = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line;
  const marked = (n) => { for (let i = Math.max(0, line(n) - 3); i <= line(n); i++) if (/\/\/[^\n]*\bscore save: \S/.test(lines[i])) return true; return false; };
  const inLine = (n) => { for (let t = n.parent; t; t = t.parent) if (ts.isCallExpression(t) && LINES.test(t.expression.getText())) return true; return false; };
  const add = (n, kind, what) => found.push(`${file}:${line(n) + 1} ${kind}: ${what}`);
  (function walk(n) {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const m = n.expression.name.text, a = n.arguments[0];
      if (m === "rpc" && a) {
        const names = ts.isStringLiteralLike(a) ? [a.text] : [...a.getText().matchAll(/["'`](\w+)["'`]/g)].map((x) => x[1]);
        for (const name of names) if (SCOREISH.test(name)) {
          if (!listed.includes(name)) add(n, "unlisted", `${name} isn't in lib/save-numbers SCORE_SAVES, so its saves carry no number`);
          else if (!inLine(n) && !marked(n)) add(n, "off-line", `${name} is sent outside the save lines, so an older save can overtake it`);
        }
      }
      if (/^(update|insert|upsert)$/.test(m) && a) {
        const from = /\.from\(\s*["'`](\w+)["'`]\s*\)\s*$/.exec(n.expression.expression.getText()), cols = from && COLUMNS[from[1]];
        const objs = ts.isArrayLiteralExpression(a) ? a.elements : [a];
        if (cols && m !== "insert") for (const o of objs) if (ts.isObjectLiteralExpression(o)) for (const p of o.properties) if (p.name && cols.test(p.name.getText().replace(/["']/g, ""))) { if (!marked(n)) add(n, "direct", `${from[1]}.${p.name.getText()} written past the save lines`); break; }
      }
    }
    ts.forEachChild(n, walk);
  })(sf);
  return found;
}
if (process.argv.includes("--self-test")) {
  const L = ["save_scramble_score_fenced"], n = (s) => scan("x.tsx", s, L).length, t = (want, s) => { if (n(s) !== want) { console.error(`SELF-TEST FAIL (${n(s)} not ${want}): ${s}`); process.exit(1); } };
  t(1, `await supabase.rpc("save_scramble_score_fenced", {})`); t(0, `createTeamScoreWriter({ send: async () => supabase.rpc("save_scramble_score_fenced", {}) })`);
  t(0, `// score save: one at a time, awaited\nawait supabase.rpc("save_scramble_score_fenced", {})`); t(1, `db.rpc("save_new_score", {})`); t(1, `db.rpc(x ? "save_scramble_score_fenced" : "other", {})`);
  t(1, `supabase.from("game_players").update({ scores: [] })`); t(0, `supabase.from("game_players").update({ team: "A" })`); t(1, `supabase.from("game_alt_shot_scores").upsert({ strokes: 4 })`); t(0, `supabase.rpc("score_card", {})`);
  console.log("self-test ok"); process.exit(0);
}
const root = path.resolve(process.argv.slice(2).find((x) => !x.startsWith("--")) || path.join(__dirname, "..")), out = [];
const listed = [.../SCORE_SAVES = \[([^\]]+)\]/.exec(fs.readFileSync(path.join(root, "lib/save-numbers.ts"), "utf8"))[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
const seen = new Set();
const walkDir = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
  const f = path.join(dir, e.name), rel = path.relative(root, f);
  if (e.isDirectory()) { walkDir(f); continue; }
  if (!/\.tsx?$/.test(e.name) || /\.test\.|e2e|fixtures|\.baseline\./.test(rel)) continue;
  const src = fs.readFileSync(f, "utf8"); for (const l of listed) if (src.includes(`"${l}"`) && rel !== path.join("lib", "save-numbers.ts")) seen.add(l);
  out.push(...scan(rel, src, listed));
} };
for (const d of ["components", "app", "lib"]) walkDir(path.join(root, d));
for (const l of listed) if (!seen.has(l)) out.push(`lib/save-numbers.ts unused: ${l} is no longer called; remove it or fix this guard`);
if (out.length) { console.error("Scores saved outside the save lines:\n  " + out.join("\n  ")); process.exit(1); }
console.log(`score saves: all ${listed.length} go through the save lines, numbered`);
