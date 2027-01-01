#!/usr/bin/env python3
"""210.4 — no silent 1,000-row cut-offs. Supabase returns at most 1,000 rows per request (tables AND list-returning
server functions). Every list read in the app must either go through lib/fetch-all (fetchAll / fetchAllIn / rpcAll)
or carry a `// bounded: <why>` note on the same line or the line before — a written judgement that the list is
naturally small (one game's players, one round's holes, one club's members). Single-row reads (.single(),
.maybeSingle()), explicit .limit(...) and count-only reads are exempt."""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST_FNS = set((ROOT / "ci" / "list_functions.txt").read_text().split())
READ = re.compile(r'\.from\("([a-z_]+)"\)\s*\.select\(|\.rpc\("([a-z_]+)"')
EXEMPT = re.compile(r'\.(single|maybeSingle)\(\)|\.limit\(|count:\s*"exact"|head:\s*true|\.range\(|\.insert\(|\.update\(|\.upsert\(|\.delete\(')
bad = []
for path in list((ROOT / "components").rglob("*.ts*")) + list((ROOT / "lib").rglob("*.ts*")) + list((ROOT / "app").rglob("*.ts*")):
    if ".test." in path.name or path.name == "fetch-all.ts": continue
    text = path.read_text(encoding="utf-8"); lines = text.split("\n")
    # 212.209: over the whole file, not line by line — `.from("x")` with `.select(` on the next line was never looked at, and the Games
    # list stopped at 1,000 player rows (about 125 games of 8) without a word
    for m in READ.finditer(text):
        table, fn = m.group(1), m.group(2)
        if fn and fn not in LIST_FNS: continue            # not a list-returning function
        i = text.count("\n", 0, m.start())
        stmt = text[m.start():m.start() + 900]             # to the end of the statement
        if EXEMPT.search(stmt.split(";")[0]): continue
        ctx = "\n".join(lines[max(0, i - 2):i + 1])
        ctx = ctx if re.match(r"\s*\.from", lines[i]) or not lines[i].strip().startswith("//") else lines[i]
        if "// bounded:" in ctx or re.search(r'fetchAll(In|Rpc)?<|rpcAll\(', ctx): continue
        bad.append(f"{path.relative_to(ROOT)}:{i + 1}: {table or fn}")
if bad:
    print("Unpaged list reads (page with lib/fetch-all, or add `// bounded: <why>`):")
    print("\n".join("  " + b for b in bad)); sys.exit(1)
print("Paged reads: PASS (every list read is paged or marked bounded)")
