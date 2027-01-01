#!/usr/bin/env node
/* 212.207 (owner, Dec 29: "if a database request fails this must be made known to the user"). Zero-baseline guard.
 *
 * Supabase does not throw; it answers { data, error }. So this fails the build on:
 *   dropped   a request whose error nobody looks at (including inside a try/catch, which catches nothing)
 *   swallow   a load or a request whose catch does nothing, and `if (error) return;` with no word to anybody
 *   zero-row  an update or delete that would call "nothing was changed" a success (the security rules refuse that way)
 *   uncaught  a read that throws, on a screen, with nothing to catch it   (// throws: <who catches it>)
 *   fetch     a call to our own server whose answer isn't read (fetch doesn't throw on a 500)
 * What passes: must / mustAll / write / readOr / hit / quiet (lib/db-read, lib/db-write), or looking at the error.
 * A deliberate silence says why, on the line or just above it:  // quiet: <why>      // zero rows: <why it is fine>
 * Usage: node ci/check_db_errors.cjs [--list] [--self-test] [root] */
const ts = require("typescript"), fs = require("fs"), path = require("path");
const HELPERS = /^(must|mustAll|write|readOr|quiet)$/, PAGED = /^(fetchAll|fetchAllIn|rpcAll)$/;
const NAMED_CLIENT = /supabase|admin|\bdb\b|client|\bsb\b|service/i;

const NOTHING = /^(\[\]|null|undefined|0|false|\{\}|"")$/;

function scan(file, src) {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = src.split("\n"), found = [];
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line;
  const endOf = (n) => sf.getLineAndCharacterOfPosition(n.getEnd()).line;
  const marked = (n, re, end = n) => { for (let i = Math.max(0, lineOf(n) - 2); i <= Math.min(lines.length - 1, endOf(end)); i++) if (re.test(lines[i])) return true; return false; };
  const QUIET = /(\/\/|\/\*|\*)[^\n]*\bquiet: \S/, ZERO = /(\/\/|\/\*|\*)[^\n]*\bzero rows: \S/;
  const report = (n, kind, what) => found.push({ file, line: lineOf(n) + 1, kind, what: what.replace(/\s+/g, " ").slice(0, 90) });
  const fnOf = (n) => { let x = n.parent; while (x && !ts.isFunctionLike(x) && !ts.isSourceFile(x)) x = x.parent; return x; };
  const isNothing = (block) => {   // a catch body that tells nobody
    const t = block.getText().replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
    return !/notify|throw|failureMessage|adviceFor|[Ee]rr(or)?\w*\(|set\w*(Err|Error|Msg|Message|Failed|Status|State|Note|Problem|Notice)\w*\(|failed|Failed|console\.(error|warn)|NextResponse|Response|\b[Ee]rror\s*:|record\w+|reject\(|problems?\b|warn|LookupError\s*=|addLog\(/.test(t);
  };
  // is the nearest enclosing try's catch (or a trailing .catch) a silent one?
  const swallowed = (n) => {
    let prev = n, t = n.parent;
    while (t && !ts.isSourceFile(t)) {
      if (ts.isTryStatement(t) && prev === t.tryBlock && t.catchClause) return isNothing(t.catchClause.block) && !marked(t.catchClause, QUIET) ? t.catchClause : null;
      if (ts.isFunctionLike(t)) { let c = t.parent; while (c && (ts.isParenthesizedExpression(c) || ts.isCallExpression(c) || ts.isAwaitExpression(c) || ts.isPropertyAccessExpression(c))) c = c.parent; if (!(t.parent && ts.isCallExpression(t.parent)) && !ts.isParenthesizedExpression(t.parent)) return null; }
      if (ts.isPropertyAccessExpression(t) && t.name.text === "catch" && t.expression === prev && ts.isCallExpression(t.parent)) {
        const h = t.parent.arguments[0]; if (h && (ts.isArrowFunction(h) || ts.isFunctionExpression(h)) && isNothing(h.body) && !marked(h, QUIET)) return h; return null;
      }
      prev = t; t = t.parent;
    }
    return null;
  };
  // must() and the paged reads throw: on a screen something has to catch it, or the member sees nothing at all
  const uncaught = (n) => {
    if (!/^components\/|^app\/(?!api)|^x\.tsx/.test(file)) return false;
    for (let prev = n, t = n.parent; t && !ts.isSourceFile(t); prev = t, t = t.parent) {
      if (ts.isTryStatement(t) && prev === t.tryBlock && t.catchClause) return false;
      if (ts.isPropertyAccessExpression(t) && t.expression === prev && (t.name.text === "catch" || (t.name.text === "then" && t.parent.arguments?.length > 1))) return false;
      if (ts.isCallExpression(t) && t.arguments.includes(prev) && /(^|\.)(run\w*|readOr|quiet|write|paged)$/.test(t.expression.getText())) return false;
    }
    return !marked(n, /(\/\/|\/\*|\*)[^\n]*\bthrows: \S/);
  };
  const errorUse = (nameNode, name, member) => {   // how the error is used in the function around it
    const fn = fnOf(nameNode) || sf, uses = []; const re = member;
    (function w(x) {
      if (ts.isIdentifier(x) && x.text === name && x !== nameNode && !(ts.isPropertyAccessExpression(x.parent) && x.parent.name === x) && !ts.isBindingElement(x.parent)) {
        if (!re) uses.push(x);
        else if (ts.isPropertyAccessExpression(x.parent) && x.parent.name.text === "error") uses.push(x.parent);
        else if (!ts.isPropertyAccessExpression(x.parent) && !ts.isVariableDeclaration(x.parent)) uses.push(x);   // handed on whole
      } ts.forEachChild(x, w);
    })(fn);
    return uses;
  };
  const silentReturn = (uses) => {   // every use is only in `if (error) return;`
    let tells = false, bad = null;
    for (const u of uses) {
      if (ts.isConditionalExpression(u.parent) && u.parent.condition === u && NOTHING.test(u.parent.whenTrue.getText())) { if (!marked(u.parent, QUIET)) bad ||= u.parent; else tells = true; continue; }   // error ? [] : data
      const no = ts.isPrefixUnaryExpression(u.parent) && ts.isConditionalExpression(u.parent.parent) ? u.parent.parent : null;
      if (no && no.condition === u.parent && NOTHING.test(no.whenFalse.getText())) { if (!marked(no, QUIET)) bad ||= no; else tells = true; continue; }
      if (ts.isCallExpression(u.parent) && u.parent.arguments.includes(u)) { tells = true; continue; }   // handed to something that says it
      let p = u, iff = null; while (p.parent && !ts.isFunctionLike(p.parent) && !ts.isBlock(p.parent)) { p = p.parent; if (ts.isIfStatement(p)) { iff = p; break; } }
      if (!iff || !(u.getStart() >= iff.expression.getStart() && u.getEnd() <= iff.expression.getEnd())) { tells = true; continue; }
      const b = iff.thenStatement, body = ts.isBlock(b) ? b.statements : [b];
      const neg = /!\s*\w*[eE]rr/.test(iff.expression.getText()) && !iff.elseStatement;
      const only = [...body].every((s) => (ts.isReturnStatement(s) && (!s.expression || /^(null|false|undefined|\[\]|\{\}|"")$/.test(s.expression.getText()))) || /^(set(Busy|Loading|Saving|Working|\w*Busy|\w*Loading)\(false\)|\w+\(\[\]\)|set\w+\((\[\]|null|\{\}|false)\));?$/.test(s.getText()));
      if (marked(iff, QUIET)) tells = true; else if (only || neg) bad ||= iff; else tells = true;
    }
    return tells ? null : bad;
  };
  // the app's own loaders throw: a catch around one that tells nobody is the same silence
  const LOADER = /(^|[^.\w])(load|fetch|save|refresh)[A-Z]\w*\s*(<[^>(]*>)?\(/;
  const visit = (n) => {
    if (ts.isTryStatement(n) && n.catchClause && /\bawait\b/.test(n.tryBlock.getText()) && LOADER.test(n.tryBlock.getText()) && isNothing(n.catchClause.block) && !marked(n.catchClause, QUIET)) report(n.catchClause, "swallow", "try { … " + n.tryBlock.getText().match(LOADER)[0]);
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "catch" && LOADER.test(n.expression.expression.getText()) && n.arguments[0]?.body && isNothing(n.arguments[0].body) && !marked(n.arguments[0], QUIET)) report(n.arguments[0], "swallow", n.expression.expression.getText().match(LOADER)[0] + "….catch");
    if (ts.isCallExpression(n)) {
      const e = n.expression; let kind = null, label = "";
      if (ts.isPropertyAccessExpression(e) && /^(from|rpc|invoke|getSession|getUser|refreshSession|exchangeCodeForSession|updateUser)$/.test(e.name.text) && (/^(from|rpc|invoke)$/.test(e.name.text) ? n.arguments.length && !/^(Array|Buffer|Object)$/.test(e.expression.getText()) && (NAMED_CLIENT.test(e.expression.getText()) || (e.name.text !== "invoke" && ts.isStringLiteralLike(n.arguments[0]) && /^\w+$/.test(n.arguments[0].text))) : false)) { kind = e.name.text; label = `${kind}(${n.arguments[0].getText()})`; }
      if (ts.isIdentifier(e) && PAGED.test(e.text)) { kind = "paged"; label = `${e.text}(${n.arguments[1]?.getText().slice(0, 40) ?? ""})`; }
      if (ts.isIdentifier(e) && e.text === "fetch" && n.arguments[0] && /^["'`]\/api/.test(n.arguments[0].getText())) { kind = "fetch"; label = `fetch(${n.arguments[0].getText()})`; }
      if (kind) check(n, kind, label);
    }
    ts.forEachChild(n, visit);
  };
  const check = (n, kind, label) => {
    let c = n; const m = [];
    while (c.parent && ((ts.isPropertyAccessExpression(c.parent) && c.parent.expression === c) || (ts.isCallExpression(c.parent) && c.parent.expression === c))) { if (ts.isPropertyAccessExpression(c.parent)) m.push(c.parent.name.text); c = c.parent; }
    const chain = c.getText();
    const inner = (x) => { let p = x.parent; while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isConditionalExpression(p) || ts.isNonNullExpression(p) || ts.isAwaitExpression(p) || ts.isVoidExpression(p) || ts.isSpreadElement(p) || (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === "hit"))) { x = p; p = p.parent; } return [x, p]; };
    let [node, p] = inner(c);
    // a query builder that is finished elsewhere, inside a paged read's callback, or handed to a helper
    let hitUsed = /\bhit\($/.test("") || (() => { let x = c.parent; while (x && (ts.isParenthesizedExpression(x) || ts.isAsExpression(x) || ts.isConditionalExpression(x))) x = x.parent; return !!x && ts.isCallExpression(x) && x.expression.getText() === "hit"; })();
    for (let q = c.parent, i = 0; q && i < 9 && !ts.isBlock(q); i++, q = q.parent) if (ts.isCallExpression(q) && ts.isIdentifier(q.expression) && PAGED.test(q.expression.text) && q !== n) return;
    let helper = null; for (let q = c.parent, i = 0; q && i < 10 && !ts.isBlock(q) && !ts.isFunctionLike(q); i++, q = q.parent) if (ts.isCallExpression(q) && ts.isIdentifier(q.expression) && HELPERS.test(q.expression.text)) { helper = q; break; }
    const quietHere = marked(n, QUIET, c), changes = kind !== "rpc" && m.some((x) => x === "update" || x === "delete") && !m.includes("storage");
    if (changes && !hitUsed && !m.includes("select") && !(helper && helper.expression.text === "quiet") && !quietHere && !marked(n, ZERO, c)) report(n, "zero-row", label);
    if (hitUsed && !/count:\s*"exact"/.test(chain)) report(n, "zero-row", `${label}: hit() without { count: "exact" }`);
    if (quietHere) return;
    if (helper) { if (/^(must|mustAll)$/.test(helper.expression.text)) { if (swallowed(helper)) report(n, "swallow", label); else if (uncaught(helper)) report(n, "uncaught", label); } return; }
    if (kind === "paged" && !/rpcAll/.test(label)) { if (swallowed(n)) report(n, "swallow", label); else if (uncaught(n)) report(n, "uncaught", label); return; }
    if (kind === "fetch") {
      let s = c; while (s.parent && !ts.isStatement(s.parent) && !ts.isBlock(s.parent)) s = s.parent;
      const fn = fnOf(n) || sf, text = fn.getText(), after = m.includes("then") ? chain : text;
      const looks = /\.ok\b|\.status\b/.test(after); const v = p && ts.isVariableDeclaration(p);
      if (!looks || (!v && !m.includes("then") && !ts.isReturnStatement(p) && !ts.isArrayLiteralExpression(p))) return report(n, "fetch", label);
      if (swallowed(n) || (m.includes("catch") && /\.catch\(\(\)\s*=>\s*(\{\s*\}|null|undefined)\)/.test(chain) && m.includes("then"))) report(n, "swallow", label);
      return;
    }
    if (m.includes("then")) { const okThen = /\berror\b/.test(chain); if (!okThen) report(n, "dropped", label); return; }
    if (!p) return;
    if (ts.isVariableDeclaration(p) || (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken)) {
      const target = ts.isVariableDeclaration(p) ? p.name : p.left;
      if (ts.isObjectBindingPattern(target)) {
        const el = target.elements.find((x) => (x.propertyName || x.name).getText() === "error"); if (!el) return report(n, "dropped", label);
        const uses = errorUse(el.name, el.name.getText(), false); if (!uses.length) return report(n, "dropped", label);
        const bad = silentReturn(uses); if (bad) report(bad, "swallow", label); return;
      }
      if (ts.isObjectLiteralExpression(target)) { if (!/\berror\b/.test(target.getText())) report(n, "dropped", label); return; }
      if (ts.isIdentifier(target)) {
        const awaited = /^\(?\s*await\b/.test((ts.isVariableDeclaration(p) ? p.initializer : p.right)?.getText() || "");
        if (!awaited) return;   // a builder: the await is judged where it is awaited (awaitedBuilders)
        if (!errorUse(target, target.text, true).length) report(n, "dropped", label); return;
      }
      if (ts.isArrayBindingPattern(target)) return; return;
    }
    if (ts.isExpressionStatement(p) || ts.isVoidExpression(node)) return report(n, "dropped", label);
    if (ts.isPropertyAccessExpression(p) && p.name.text !== "error") return report(n, "dropped", label);
    if (ts.isArrayLiteralExpression(p)) {   // Promise.all([...])
      let q = p.parent; while (q && !ts.isVariableDeclaration(q) && !ts.isStatement(q)) q = q.parent;
      const idx = p.elements.findIndex((x) => n.getStart() >= x.getStart() && n.getEnd() <= x.getEnd());
      if (q && ts.isVariableDeclaration(q) && ts.isArrayBindingPattern(q.name)) {
        const b = q.name.elements[idx]; if (!b || ts.isOmittedExpression(b)) return report(n, "dropped", label);
        if (ts.isObjectBindingPattern(b.name)) { const el = b.name.elements.find((x) => (x.propertyName || x.name).getText() === "error"); if (!el || !errorUse(el.name, el.name.getText(), false).length) report(n, "dropped", label); }
        else if (!errorUse(b.name, b.name.getText(), true).length) report(n, "dropped", label);
      } else if (q && ts.isVariableDeclaration(q)) { const fn = fnOf(q) || sf; if (!/\.error\b|\berror\b/.test(fn.getText())) report(n, "dropped", label); }
      else if (!q || ts.isExpressionStatement(q)) report(n, "dropped", label);
    }
  };
  visit(sf);
  return found;
}

const FIX = {
  dropped: ['const { data } = await supabase.from("a").select("*"); setX(data);', 'await supabase.from("a").insert({});', 'try { await supabase.rpc("a"); } catch { notifyError("x"); }', 'const [{ data: a }] = await Promise.all([supabase.from("a").select("*")]); setX(a);', 'const r = await supabase.from("a").select("*"); setX(r.data);', 'supabase.from("a").insert({}).then(() => {});', 'void supabase.rpc("a");'],
  swallow: ['try { setX(await must(supabase.from("a").select("*"))); } catch { /* fine */ }', 'const { data, error } = await supabase.from("a").select("*"); if (error) return; setX(data);', 'try { x = await fetchAllIn(supabase, "a", "id", ids); } catch { x = []; }', 'const { data, error } = await supabase.from("a").select("*"); if (!error) setX(data);', 'const { error } = await supabase.rpc("a"); if (error) { setBusy(false); return; } go();', 'loadThing(supabase, id).then(setX).catch(() => {});', 'try { setX(await loadThing(db)); } catch { setX(null); }', 'const { data, error } = await supabase.rpc("a"); setX(error ? [] : data);', 'const { data, error } = await supabase.rpc("a"); setX(!error ? data : null);'],
  uncaught: ['setX(await must(supabase.from("a").select("*")));', 'try { x = await must(supabase.rpc("a")); } finally { setBusy(false); }'],
  "zero-row": ['const { error } = await supabase.from("a").update({}).eq("id", 1); if (error) notifyError("x");', 'await write(supabase.from("a").delete().eq("id", 1), "Couldn\'t");'],
  fetch: ['try { await fetch(`/api/x`, { method: "POST" }); } catch { notifyError("x"); }'],
};
const GOOD = ['const { data, error } = await supabase.from("a").select("*"); if (error) { notifyError("x"); return; } setX(data);', 'await quiet(supabase.from("a").update({}).eq("id", 1), "why");',
  'try { setX(await must(supabase.from("a").select("*"))); } catch (e) { setErr(failureMessage("x", e)); }', 'if (!(await write(hit(supabase.from("a").update({}, { count: "exact" }).eq("id", 1)), "Couldn\'t"))) return;',
  '// quiet: a log\n supabase.from("a").insert({}).then(() => {});', 'const res = await fetch("/api/x"); if (!res.ok) { notifyError("x"); return; }', '// zero rows: already gone is fine\n const { error } = await supabase.from("a").delete().eq("id", 1); if (error) notifyError("x");',
  'const x = await readOr(supabase.from("a").select("*"), "Couldn\'t", []); setX(x);', 'try { const [a, b] = await mustAll([supabase.from("a").select("*"), supabase.from("b").select("*")]); use(a, b); } catch (e) { setErr(failureMessage("x", e)); }'];
function selfTest() {
  let bad = 0; const wrap = (s) => `async function f() { ${s}\n }`;
  for (const [kind, list] of Object.entries(FIX)) for (const s of list) if (!scan("x.tsx", wrap(s)).some((r) => r.kind === kind)) { bad++; console.error(`self-test: should be caught as ${kind}: ${s}`); }
  for (const s of GOOD) { const r = scan("x.tsx", wrap(s)); if (r.length) { bad++; console.error(`self-test: should pass: ${s} -> ${JSON.stringify(r)}`); } }
  return bad;
}
const args = process.argv.slice(2), root = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(__dirname, ".."));
const badSelf = selfTest(); if (badSelf) { console.error(`check_db_errors: ${badSelf} self-test failure(s)`); process.exit(1); }
if (args.includes("--self-test")) { console.log("check_db_errors self-test OK"); process.exit(0); }
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name) && !/\.(test|e2e)\.|-e2e\.|harness|test-support/.test(e.name)) files.push(p); } };
for (const d of ["app", "components", "lib"]) walk(path.join(root, d));
const all = files.flatMap((f) => scan(path.relative(root, f), fs.readFileSync(f, "utf8")));
if (args.includes("--list")) for (const r of all) console.log(`${r.file}:${r.line} [${r.kind}] ${r.what}`);
if (all.length) { if (!args.includes("--list")) for (const r of all.slice(0, 60)) console.error(`${r.file}:${r.line} [${r.kind}] ${r.what}`); console.error(`check_db_errors: ${all.length} request(s) can fail without anybody knowing. See the header of ci/check_db_errors.cjs.`); process.exit(1); }
console.log(`check_db_errors OK — ${files.length} files, no request can fail unseen`);
