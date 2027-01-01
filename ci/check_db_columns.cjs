#!/usr/bin/env node
/* 212.220 (owner, Dec 31: "couldnt load tee times"): every table and column the app reads, filters or sorts by must exist. The list of invited members has no "id",
 * the app sorted it by "id", and one invite-only tee time took the whole Tee Times screen down. A made-up database in a test doesn't notice; the real one refuses.
 * Run on a database with every migration:  node ci/check_db_columns.cjs <database url> */
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), ts = require("typescript");
const url = process.argv[2], root = path.resolve(__dirname, "..");
if (!url) { console.error("usage: node ci/check_db_columns.cjs <database url>"); process.exit(2); }
const cols = {};
for (const l of execFileSync("psql", [url, "-XAtc", "select c.relname || ' ' || a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p') and a.attnum > 0 and not a.attisdropped"], { encoding: "utf8" }).trim().split("\n")) { const [t, c] = l.split(" "); (cols[t] ||= new Set()).add(c); }
// the database's functions: name → its versions, each with the arguments it takes and which of them must be given
const fns = {};
for (const l of execFileSync("psql", [url, "-XAtc", "select p.proname || '|' || coalesce(array_to_string(p.proargnames[1:p.pronargs], ','), '') || '|' || (p.pronargs - p.pronargdefaults) || '|' || has_function_privilege('authenticated', p.oid, 'execute') || '|' || has_function_privilege('service_role', p.oid, 'execute') || '|' || has_function_privilege('anon', p.oid, 'execute') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'"], { encoding: "utf8" }).trim().split("\n")) { const [n, a, req, au, sr, an] = l.split("|"); (fns[n] ||= []).push({ args: a ? a.split(",") : [], must: Number(req), user: au === "true" || an === "true", server: sr === "true" }); }
const FILTERS = new Set(["eq", "neq", "in", "is", "order", "gt", "gte", "lt", "lte", "like", "ilike", "not", "contains", "overlaps"]), bad = [], files = []; let checked = 0, calls = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "node_modules") walk(p); } else if (/\.tsx?$/.test(e.name) && !/\.test\.|baseline/.test(e.name)) files.push(p); } };
["app", "components", "lib"].forEach((d) => walk(path.join(root, d)));
const lit = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null);
// "id, name, games(name), x:col" → the table's own plain columns
const plain = (s) => { let depth = 0, cur = "", out = []; for (const ch of s + ",") { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && !depth) { out.push(cur.trim()); cur = ""; } else cur += ch; } return out.filter((x) => x && x !== "*" && !/[(!]/.test(x)).map((x) => x.replace(/^\w+:(?!:)/, "").replace(/(::|->).*$/, "")); };
const keyed = eval("(" + /const ORDER[^=]*= (\{.*?\});/.exec(fs.readFileSync(path.join(root, "lib/fetch-all.ts"), "utf8"))[1] + ")");
for (const f of files) {
  const src = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => `${path.relative(root, f)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const need = (n, t, c) => { checked++; if (!cols[t]) bad.push(`${at(n)}  no table "${t}"`); else if (!cols[t].has(c)) bad.push(`${at(n)}  "${t}" has no column "${c}"`); };
  (function visit(n) {
    if (ts.isCallExpression(n)) {
      const name = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : ts.isIdentifier(n.expression) ? n.expression.text : "";
      if (name === "from" && ts.isPropertyAccessExpression(n.expression) && lit(n.arguments[0]) && !/storage|Array|Buffer/.test(n.expression.expression.getText())) {
        const t = lit(n.arguments[0]); let c = n;
        while (ts.isPropertyAccessExpression(c.parent) && ts.isCallExpression(c.parent.parent) && c.parent.parent.expression === c.parent) { const m = c.parent.name.text, call = c.parent.parent, a = lit(call.arguments[0]);
          const opts = call.arguments[1]?.getText() || ""; if (a && FILTERS.has(m) && !/[.>(]/.test(a) && !/foreignTable|referencedTable/.test(opts)) need(call, t, a); if (a && m === "select") plain(a).forEach((x) => need(call, t, x)); c = call; }
      }
      // what a save writes: every named field is a column
      if (["insert", "update", "upsert"].includes(name) && ts.isPropertyAccessExpression(n.expression)) {
        const fr = n.expression.expression, t = ts.isCallExpression(fr) && ts.isPropertyAccessExpression(fr.expression) && fr.expression.name.text === "from" ? lit(fr.arguments[0]) : null;
        let o = n.arguments[0]; if (o && ts.isArrayLiteralExpression(o)) o = o.elements[0]; if (o && ts.isCallExpression(o) && /\.map$/.test(o.expression.getText())) { const b = o.arguments[0]?.body; o = b && ts.isParenthesizedExpression(b) ? b.expression : b; }
        if (t && o && ts.isObjectLiteralExpression(o)) for (const q of o.properties) if (q.name && (ts.isIdentifier(q.name) || ts.isStringLiteral(q.name))) need(q, t, q.name.text);
      }
      // a function call: it exists, takes these arguments, gets the ones it must have, and the caller may run it
      const call = name === "rpc" && ts.isPropertyAccessExpression(n.expression) ? 0 : name === "rpcAll" ? 1 : -1, fn = call >= 0 ? lit(n.arguments[call]) : null;
      if (fn) { calls++; const o = n.arguments[call + 1], v = fns[fn], lits = !o || ts.isObjectLiteralExpression(o), open = o && ts.isObjectLiteralExpression(o) && o.properties.some((q) => ts.isSpreadAssignment(q)), keys = o && ts.isObjectLiteralExpression(o) ? o.properties.filter((q) => q.name).map((q) => q.name.text) : [];
        if (!v) bad.push(`${at(n)}  no function "${fn}"`);
        else { if (lits && !v.some((x) => keys.every((k) => x.args.includes(k)) && (open || x.args.slice(0, x.must).every((a) => keys.includes(a))))) bad.push(`${at(n)}  "${fn}" takes (${v.map((x) => x.args.join(", ")).join(" | ")}), not (${keys.join(", ")})`);
          if (!v.some((x) => x.user || x.server)) bad.push(`${at(n)}  nobody in the app may run "${fn}"`);
          if (/^components/.test(path.relative(root, f)) && !v.some((x) => x.user)) bad.push(`${at(n)}  a signed-in member may not run "${fn}"`); } }
      // the paged reader: its table, its column, and what it sorts by
      if (name === "fetchAllIn" || name === "inIds") { const i = name === "inIds" ? 0 : 1, t = lit(n.arguments[i]), c = lit(n.arguments[i + 1]); if (t) { need(n, t, c); (keyed[t] || ["id"]).forEach((k) => need(n, t, k)); } }
    }
    ts.forEachChild(n, visit);
  })(src);
}
if (bad.length) { console.error(`database columns: FAIL\n  ${[...new Set(bad)].join("\n  ")}`); process.exit(1); }
if (checked < 500 || calls < 150) { console.error(`database columns: FAIL — only ${checked} columns and ${calls} function calls found; the check has gone blind`); process.exit(1); }
console.log(`database columns: PASS (${checked} uses of tables and columns, ${calls} function calls, in ${files.length} files: all match)`);
