"""212.36 — the public live page scores skins through lib/live-skins (the app's rules, skinsTotals). It scored every skins
game as individual carry-over across the field. The only field-wide computeSkins left is the Carryovers box, worked out ONLY
for individual skins with ties carried — exactly where that IS the app's rule. 212.205: both live in lib/live-results."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
page = (ROOT / "app/live/[token]/page.tsx").read_text(encoding="utf-8")
s = (ROOT / "lib/live-results.ts").read_text(encoding="utf-8")
bad = []
if "computeSkins(" in page or "liveSkins(" in page: bad.append("the page must read skins from lib/live-results, not work them out")
if "liveSkins(" not in s: bad.append("lib/live-results.ts must score skins with liveSkins(...)")
calls = [m.start() for m in re.finditer(r"computeSkins\(", s)]
guard = s.find('if (sk && game.skins_mode !== "split" && teams.length !== 2) {')
if len(calls) != 1 or guard == -1 or not guard < calls[0] < s.find("\n  }", guard): bad.append("computeSkins only for individual skins with ties carried (the carry-over box)")
lib = (ROOT / "lib/live-skins.ts").read_text(encoding="utf-8")
if "skinsTotals(" not in lib: bad.append("lib/live-skins.ts must use the app's skinsTotals")
if bad: print("LIVE SKINS: FAIL\n  " + "\n  ".join(bad)); sys.exit(1)
print("live skins: PASS (the live page scores skins with the app's rules; carry-overs only for individual carry-over skins)")
