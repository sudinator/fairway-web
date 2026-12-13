#!/usr/bin/env python3
from pathlib import Path
import os
import sys
p = Path('components/game/scoring-views.tsx')
s = p.read_text(encoding='utf-8')
# 207.2: standings + alt-shot inputs moved to lib/game-results.ts (shared with the recap).
s = s + open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib', 'game-results.ts'), encoding='utf-8').read()
t = Path('components/tournaments.tsx').read_text(encoding='utf-8')
checks = {
    'FourballView identifies alternate shot explicitly': 'const isAltShot = game.game_type === "alt_shot";' in s,
    # 212.149: the holes come in the match's play order (matchHoles = resultHoles with the foursome's players)
    'Alternate shot match summary uses altShotStatus': 'altShotStatus(matchHoles(game, players, [...f.a, ...f.b]), alt.a as never, alt.b as never)' in s or 'altShotStatus(resultHoles(game), alt.a as never, alt.b as never)' in s,
    'Alternate shot hole detail uses altShotHoleDetail': 'altShotHoleDetail(matchHoles(game, players, [...f.a, ...f.b]), alt.a as never, alt.b as never)' in s,
    'Alternate shot reads duplicated partner rows safely': 'readAltShotSideScores(' in s,
    'Alternate shot surfaces partner-row conflicts': 'Those holes are excluded from the match result until the scores agree.' in s,
    'Alternate shot has its own results heading': 'ALTERNATE SHOT MATCHES' in s,
    'Scorecard running line reads both partner rows': 'readAltShotSideScores(rows[0].scores, rows[1].scores' in t,
    'Play header identifies alternate shot': '"Alternate Shot Match"' in t and '<GameIcon type={game.game_type}' in t,   # 212.147: the icon, not an emoji
    'Play subtitle identifies one-ball match play': '"2 v 2 · one ball per side · match play"' in t,
    'Alternate shot conflicts block group finish': 'Fix those scores before finishing the group.' in t,
    'Alternate shot conflicts block game end': 'Fix those scores before ending the game.' in t,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(('PASS' if ok else 'FAIL'), name)
if failed:
    sys.exit(1)
