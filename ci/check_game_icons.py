"""212.147 — THE GAME ICONS and THE SELECTED-GAME BORDER (owner, Dec 3 2026).

1. Every game type (lib/game-shape GameType) has an icon in components/game/game-icon.tsx, and the picker's own keys
   (team_singles, team_skins) map onto one.
2. The game's header bar draws <GameIcon> and carries no emoji again (it showed ⛳ / 🪙 / 🏆 / 🏛 until 212.146).
3. The game picker rows (FormatList) and the Games list rows (GameRow) draw the icon.
4. Every choice on the format step shows the 1.5px gold border when selected: the Match play / Stroke play and
   Individual / Team cards, and the chosen game row (until 212.146 only the cards did).
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(p):
    # comments never count: a commented-out <GameIcon …> must not pass
    t = (ROOT / p).read_text(encoding="utf-8")
    t = re.sub(r"\{/\*.*?\*/\}", "", t, flags=re.S)
    t = re.sub(r"/\*.*?\*/", "", t, flags=re.S)
    return "\n".join(l for l in t.split("\n") if not l.lstrip().startswith("//"))
fails = []

types = re.findall(r'"(\w+)"', re.search(r"export type GameType = ([^;]+);", read("lib/game-shape.ts")).group(1))
icon = read("components/game/game-icon.tsx")
keys = re.findall(r'"(\w+)"', re.search(r"GAME_ICON_KEYS = \[([^\]]+)\]", icon).group(1))
for t in types:
    if t not in keys:
        fails.append(f"game type {t} has no icon in components/game/game-icon.tsx")
    elif not re.search(rf"^\s+{t}: <>", icon, re.M):
        fails.append(f"game type {t} is listed but has no drawing")
if 'type === "team_singles" ? "match"' not in icon or 'type === "team_skins" ? "skins"' not in icon:
    fails.append("Team Singles / Team Skins no longer map onto the Singles / Skins icons")

t = read("components/tournaments.tsx")
i = t.find("<span data-game-header-name")
if i < 0:
    fails.append("the game header bar (data-game-header-name) is missing")
else:
    # the whole header element: from its opening tag to the closing tag of the outer span
    # match <span …> / </span> pairs to find where the header element really ends
    depth, j = 0, i
    for m in re.finditer(r"<span\b|</span>", t[i:]):
        depth += 1 if m.group(0) == "<span" else -1
        if depth == 0:
            j = i + m.end(); break
    block = t[i:j]
    if "<GameIcon type={game.game_type}" not in block:
        fails.append("the game header bar does not draw <GameIcon>")
    if re.search(r"[\U0001F300-\U0001FAFF\u2600-\u26FF]", block):
        fails.append("the game header bar shows an emoji again")

fl = read("components/game/setup/format-list.tsx")
if "<GameIcon type={r.key}" not in fl:
    fails.append("the game picker rows (FormatList) do not draw the game's icon")
if not re.search(r"r\.selected \? \{ boxShadow: `inset 0 0 0 1\.5px \$\{C\.gold\}`", fl):
    fails.append("the chosen game row (FormatList) lost its 1.5px gold border")
if "border: `1.5px solid ${on ? C.gold : C.borderGreen}`" not in fl:
    fails.append("the Individual / Team cards lost their 1.5px gold border when chosen")
if "border: `1.5px solid ${active ? C.gold" not in read("components/game/setup/format-family-selector.tsx"):
    fails.append("the Match play / Stroke play cards lost their 1.5px gold border when chosen")
if "<GameIcon type={g.game_type}" not in read("components/game/game-list.tsx"):
    fails.append("the Games list rows (GameRow) do not draw the game's icon")

if fails:
    print("GAME ICONS: FAIL\n  " + "\n  ".join(fails)); sys.exit(1)
print(f"game icons: PASS ({len(types)} game types each with an icon; header, picker and Games list draw it; the chosen game has the gold border)")
