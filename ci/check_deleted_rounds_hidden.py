"""212.205 (owner, Dec 29) — a deleted round never comes back into a member's list. The history's second try left out the
deleted_at filter (a fallback from before migration 0058), so deleted rounds showed until the next good load; the admin's
round editor did the same. Every read of a member's rounds (`from("rounds").select(...).eq("user_id", ...)`) names deleted_at."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
bad, n = [], 0
for d in ("components", "lib", "app"):
    for f in (ROOT / d).rglob("*.ts*"):
        if ".test." in f.name or "e2e" in f.name: continue
        s = f.read_text(encoding="utf-8")
        for m in re.finditer(r'from\("rounds"\)\s*\.select\(', s):
            stmt = s[m.start():s.find(";", m.start())]
            if not re.search(r'\.(eq|in)\("user_id"', stmt): continue
            n += 1
            if not re.search(r'\.(is|not)\("deleted_at"', stmt): bad.append(f"{f.relative_to(ROOT).as_posix()}:{s.count(chr(10), 0, m.start()) + 1}: reads a member's rounds without the deleted_at filter")
if n < 4: bad.append(f"only {n} reads found — the guard is miswired")
if bad: print("DELETED ROUNDS: FAIL\n  " + "\n  ".join(bad)); sys.exit(1)
print(f"deleted rounds stay hidden: PASS ({n} reads of a member's rounds)")
