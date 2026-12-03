"""212.146 (cold review) — ONE list of 212.142's legend team-name defaults, two implementations.

The app treats "Team <legend>" as a placeholder, not a nickname (lib/scramble-teams LEGACY_LEGENDS / storedName), and
so does the server's "you're playing" line (team_nickname in the newest migration that defines it). If one list
changes without the other, a member's setup line and the app would disagree about whether a team has a nickname.
Fails unless the two lists hold exactly the same names.
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ts = (ROOT / "lib" / "scramble-teams.ts").read_text(encoding="utf-8")
m = re.search(r"LEGACY_LEGENDS\s*=\s*new Set\(\[(.*?)\]\)", ts, re.S)
if not m:
    print("LEGEND LIST PARITY: FAIL — LEGACY_LEGENDS not found in lib/scramble-teams.ts"); sys.exit(1)
app = re.findall(r'"([^"]+)"', m.group(1))

sql_src = None
for f in sorted((ROOT / "migrations").glob("*.sql")):
    t = f.read_text(encoding="utf-8")
    if "function public.team_nickname" in t:
        sql_src = (f, t)
if not sql_src:
    print("LEGEND LIST PARITY: FAIL — no migration defines public.team_nickname"); sys.exit(1)
s = re.search(r"\^Team \(([^)]+)\)\$", sql_src[1])
if not s:
    print(f"LEGEND LIST PARITY: FAIL — no '^Team (…)$' legend pattern in {sql_src[0].name}"); sys.exit(1)
server = s.group(1).split("|")

if sorted(app) != sorted(server):
    only_app = sorted(set(app) - set(server)); only_sql = sorted(set(server) - set(app))
    print(f"LEGEND LIST PARITY: FAIL — app-only {only_app}, server-only {only_sql} ({sql_src[0].name})"); sys.exit(1)
print(f"legend list parity: PASS ({len(app)} names, lib/scramble-teams = {sql_src[0].name})")
