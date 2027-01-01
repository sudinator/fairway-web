#!/usr/bin/env python3
from pathlib import Path
import re, sys
root = Path(__file__).resolve().parents[1]
src = (root / 'components/tournaments.tsx').read_text()
start = src.index('function CreateGame(')
end = src.index('\nfunction ', start + len('function CreateGame(')) if '\nfunction ' in src[start + 20:] else len(src)
block = src[start:end]
actual_state = set(re.findall(r'const \[([A-Za-z0-9_]+),\s*set[A-Za-z0-9_]+\]\s*=\s*useState', block))
actual_refs = set(re.findall(r'const\s+([A-Za-z0-9_]+)\s*=\s*React\.useRef', block))

# Every CreateGame state cell is deliberately classified. Domain fields are represented
# by GameSetupDraft; context/transient/runtime state deliberately stays outside that model.
domain = {
  'name','matchDate','pickedFav','teeIdx','idxStr','gameType','allowancePct','matchLength','flightMode','flightCount',
  'hcpOverrides','teamScoreMode','strokeBasis','fmtFamily','matchKind','teamMode',
  'skinsTeamStyle','skinsMode','team1','team2','teamColours','scrambleTeamSize','scrambleHandicap','scrambleMinDrives','scrambleAllowance','lowdownTeamSize','lowdownCount','lowdownRotation','teamVersus','scrambleSize','selectedPlayers','guestPlayers','teeAssignments',
  'draftGroups',   # 212.41: one-step teams — saved in the local draft (oneStepTeams)
  'draftLineup',   # 212.43: the four-ball family's line-up — saved in the local draft (oneStepLineup)
  'draftAlong',    # 212.186: who plays along — saved in the local draft (oneStepAlong)
  'draftTeeGroups',   # 212.188: a Lowdown's groups set apart from its teams (not in the local draft: a resumed draft follows the teams again)

}
context = {'favorites','profileIdx','groupRoster'}
transient = {'flightHcpDraft','guestName','guestHcp','guestSponsor','guestIdxEdits','allowanceInput'}
runtime = {'busy','err','draftAvailable','draftDismissed','pendingFavName','createSection',
           'draftResuggested','captainsReset','visitedSteps','again','tickedFor'}   # 212.41: screen state — a note, and which steps you've been to
expected_state = domain | context | transient | runtime
expected_refs = {'seededFor','hydratedRef','resumedRef','guestsSeeded','latestDraftRef','doneRef',
                 'draftIds',   # 212.41: the one-step draft's fixed player ids — saved with the teams (oneStepTeams.ids)
                 'lowdownApplied',   # 212.141: the Lowdown's allowance default has run once (a resumed draft keeps its allowance)
                 'alongSeeded','seenKeys'}   # 212.186: the Cup plan's plays-along players have been ticked once   # 212.141: the Lowdown's allowance default has run once (a resumed draft keeps its allowance)   # 212.211: who was in the game when the teams were last looked at

missing = expected_state - actual_state
unclassified = actual_state - expected_state
missing_refs = expected_refs - actual_refs
unclassified_refs = actual_refs - expected_refs
if missing or unclassified or missing_refs or unclassified_refs:
    print('CREATE_GAME_STATE_INVENTORY_FAIL')
    if missing: print('missing expected state:', ', '.join(sorted(missing)))
    if unclassified: print('unclassified state:', ', '.join(sorted(unclassified)))
    if missing_refs: print('missing expected refs:', ', '.join(sorted(missing_refs)))
    if unclassified_refs: print('unclassified refs:', ', '.join(sorted(unclassified_refs)))
    sys.exit(1)
print(f'CREATE_GAME_STATE_INVENTORY_PASS {len(actual_state)} state cells + {len(actual_refs)} refs classified')
