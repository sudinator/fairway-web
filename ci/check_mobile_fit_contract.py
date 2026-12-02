#!/usr/bin/env python3
"""Permanent mobile-fit guard for full-width inline-style boxes and match scrollers."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
errors: list[str] = []

for path in (ROOT / "components").rglob("*.tsx"):
    text = path.read_text(encoding="utf-8")
    # Container-only contract. Form controls commonly spread inputStyle, which already supplies
    # border-box; treating the rest of a dense JSX line as one style object creates false positives.
    for match in re.finditer(r'<div\b[^>]*?style=\{\{(.*?)\}\}', text, re.S):
        style = match.group(1)
        if 'width: "100%"' not in style:
            continue
        if "padding:" not in style and "border:" not in style:
            continue
        if 'boxSizing: "border-box"' not in style:
            line_no = text.count("\n", 0, match.start()) + 1
            errors.append(
                f"{path.relative_to(ROOT)}:{line_no}: full-width padded container must use boxSizing:border-box"
            )

scoring = (ROOT / "components/game/scoring-views.tsx").read_text(encoding="utf-8")
if re.search(r'<div\s+style=\{\{\s*overflowX:\s*"auto"', scoring):
    errors.append("components/game/scoring-views.tsx: match progression must use HScroll")
# 204.0: one progression table (the Ryder table serves team and no-team singles alike), inside HScroll.
# 212.137: that table is the head-to-head card (components/game/head-to-head-card), which singles opens from Details ›.
# 212.140 (owner, Dec 1: "make it fit the width of the phone, I don't want to scroll left to right"): the card must FIT —
# a fixed-layout table at 100% with percentage columns, no HScroll, no minWidth.
card = (ROOT / "components/game/head-to-head-card.tsx").read_text(encoding="utf-8")
if card.count("MATCH PROGRESSION") < 1 or "HeadToHeadCard" not in scoring:
    errors.append("components/game/head-to-head-card.tsx: expected the match progression table, used by scoring-views")
if 'tableLayout: "fixed"' not in card or 'width: "100%"' not in card or "<HScroll" in card or re.search(r"minWidth:\s*[1-9\"]", card):
    errors.append("components/game/head-to-head-card.tsx: the match table must fit the phone — fixed layout at 100%, no HScroll, no minWidth")

# 212.140 (cold review): the Results tab's two boards must fit too — fixed layout at 100%, names clipped, no side padding
for rel in ("components/game/colosseum-view.tsx", "components/game/individual-leaderboard.tsx"):
    src = (ROOT / rel).read_text(encoding="utf-8")
    if 'tableLayout: "fixed"' not in src or '<colgroup>' not in src or 'textOverflow: "ellipsis"' not in src or re.search(r'padding: "\d+px [1-9]', src.split("const td")[1].split("\n")[0] if "const td" in src else ""):
        errors.append(f"{rel}: the board must fit the phone — fixed layout with a colgroup, names clipped, no side padding in cells")

if errors:
    print("MOBILE FIT CONTRACT: FAIL")
    for error in errors:
        print(" -", error)
    sys.exit(1)

print("Mobile fit contract: PASS (full-width padded boxes are border-box; the head-to-head card fits the phone)")
