#!/usr/bin/env python3
"""ci/check_test_club_island.py — 212.158: the test club (App Testing) is an island, app side.

The database side is ci/assert-test-club-island.sql (every cross-club aggregate unchanged by a test club's twin
activity) and 0251's trigger (a test club never posts rounds). This guard keeps the APP side honest: every file
that reads `games` or `game_players` across clubs — i.e. without narrowing to one game, one club or one competition —
must drop test clubs with lib/test-clubs (withoutTestClubs / fetchTestClubIds), or be listed below with the reason
it is allowed to see them. A new cross-club reader without either fails the build.

Out of scope, on purpose: readers of rounds/holes/member_badges (a test club has no rounds — 0251 — and badges derive
from rounds) and `.rpc(...)` calls (cross-club RPCs are covered by the database half of the contract when they are in
its snapshot). Readers through the paged helper fetchAllIn(db, "games", ...) ARE covered.

Negative-tested: remove the withoutTestClubs(...) call (import left in place) from components/admin-standout-watch.tsx
and this fails.
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCOPED = re.compile(r'\.eq\("(id|game_id|group_id|competition_id|session_id|code)"|\.in\("(id|game_id|group_id)"|\.match\(\{')
READS = re.compile(r'\.from\("(games|game_players)"\)|fetchAllIn(?:<[^>]*>)?\([^,]+,\s*"(games|game_players)"')
FILTER = re.compile(r'withoutTestClubs|fetchTestClubIds|is_test_group|\.eq\("is_test", false\)')

# Cross-club readers that may see test clubs, and why. Keep this short; prefer the filter — a file that filters
# must NOT be listed here, or removing its filter would go unnoticed (the list bypasses the check).
ALLOWED = {
    "lib/test-clubs.ts": "defines the filter",
    "lib/db-write.ts": "write helper, not a reader",
    "components/game/scoring-views.tsx": "reads the one game being scored (id comes from props, not a query filter)",
    "lib/verify-saved-scores-server.ts": "verifies one game's saved scores by id list",
    "app/api/games/[id]/completed/route.ts": "one game by id",
    "app/api/round-emails/route.ts": "rounds-based: a test club has no rounds (0251)",
    "lib/club-report-load.ts": "one club's own report; a test club's report is never emailed (0231)",
    "components/season-standings.tsx": "one club's own standings (the active club) — inside the island when that club is the test club",
    "components/game/game-list.tsx": "one club's own game list",
    "components/tournaments.tsx": "one club's competitions",
    "components/organizer.tsx": "one game by id",
    "lib/cup-load.ts": "one competition's sessions by id (the competition belongs to one club)",
    "components/competitions.tsx": "one competition's sessions by id",
    "components/tee-times.tsx": "one club's tee times' games by id",
}

def main() -> int:
    bad = []
    for d in ("app", "lib", "components"):
        for f in sorted((ROOT / d).rglob("*.ts*")):
            if f.name.endswith((".test.ts", ".test.tsx", ".d.ts")): continue
            rel = f.relative_to(ROOT).as_posix()
            text = f.read_text(encoding="utf-8", errors="replace")
            if not READS.search(text): continue
            # the filter must be USED (a non-import line); an import alone does not filter anything
            if any(FILTER.search(ln) for ln in text.splitlines() if not ln.lstrip().startswith("import ")): continue
            # a reader that narrows every games query to one id/club/competition is inside the island by construction
            lines = [ln for ln in text.splitlines() if READS.search(ln)]
            if lines and all(SCOPED.search(ln) for ln in lines): continue
            if rel in ALLOWED: continue
            bad.append(rel)
    if bad:
        print("TEST-CLUB ISLAND (app) FAILED — cross-club readers of games without lib/test-clubs or an entry in ci/check_test_club_island.py ALLOWED:")
        for b in bad: print("  " + b)
        return 1
    print(f"test-club island (app): PASS ({len(ALLOWED)} classified readers; every other games reader is scoped or filtered)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
