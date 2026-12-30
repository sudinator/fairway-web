"""212.205 (owner, Dec 29: "we really need to tighten this up") — the public pages lay results out; they never work one out.

The public scorecard scored the same match up to three ways and named the wrong winner of an aggregate four-ball. Now the feed
becomes the app's own rows in ONE place (lib/live-game) and every figure comes from the app's engines (lib/live-results).
  1. Nothing under app/live/ calls a scoring, handicap or ranking function.
  2. Nobody else turns the feed into players: a `course_handicap: ...ch` rebuild outside lib/live-game fails.
  3. The converter's rows stay typed `Filled<Omit<Player|Game, NotPublic...>>`, so a forgotten or new field fails the build.
"""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
bad = []
ENGINES = ["matchStatus", "matchProgress", "matchCloseoutStatus", "fourballStatus", "fourballProgress", "altShotStatus", "altShotProgress", "computeTrifecta", "computeSkins", "computeTeamBestBallSkins", "scrambleMatch",
  "scrambleLeaderboard", "colosseumStandings", "colosseumMatches", "lowdownResults", "lowdownMatches", "gameMatches", "allocateStrokes", "applyAllowance", "stablefordPts", "chBasis", "liveCh", "resultHoles",
  "strokePace", "altShotSides", "strokeSets", "scrambleTeamHandicap", "matchAllowance", "liveSkins"]
strip = lambda s: re.sub(r"/\*.*?\*/", "", "\n".join(re.sub(r"(^|\s)//.*", "", l) for l in s.split("\n")), flags=re.S)
for f in (ROOT / "app/live").rglob("*.tsx"):
    s = strip(f.read_text(encoding="utf-8")); rel = f.relative_to(ROOT).as_posix()
    for e in ENGINES:
        if re.search(rf"\b{e}\s*\(", s): bad.append(f"{rel}: calls {e}() — read the result from lib/live-results (or lib/live-competition)")
for f in list((ROOT / "lib").glob("live-*.ts")) + list((ROOT / "app/live").rglob("*.tsx")):
    if f.name in ("live-game.ts",) or ".test." in f.name: continue
    s = strip(f.read_text(encoding="utf-8"))
    if re.search(r"course_handicap:\s*(liveCh\(|[a-z]+\.ch\b)", s): bad.append(f"{f.relative_to(ROOT).as_posix()}: rebuilds the feed's players by hand — use lib/live-game")
g = (ROOT / "lib/live-game.ts").read_text(encoding="utf-8")
for need in ("Filled<Omit<Player, NotPublicPlayer>>", "Filled<Omit<Game, NotPublicGame>>"):
    if need not in g: bad.append(f"lib/live-game.ts: the converter's row must be typed {need}")
if bad: print("LIVE PAGE, ONE RESULT: FAIL\n  " + "\n  ".join(bad)); sys.exit(1)
print("live page, one result: PASS (nothing under app/live/ works out a result; one typed converter)")
