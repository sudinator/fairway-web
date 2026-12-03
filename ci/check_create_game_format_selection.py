from pathlib import Path

create_src = Path("components/tournaments.tsx").read_text(encoding="utf-8")
manage_src = Path("components/game/organizer-panel.tsx").read_text(encoding="utf-8")
shared = Path("components/game/setup/format-family-selector.tsx").read_text(encoding="utf-8")
helper = Path("lib/create-game-format.ts").read_text(encoding="utf-8")
checks = {
    "shared guided family selector exists": 'export function FormatFamilySelector' in shared and '>The whole field<' in shared and '>Head to head<' in shared,
    "family icons live in shared selector": shared.count('<svg viewBox="0 0 24 24" width="18" height="18"') == 2,
    "create uses shared selector": 'import { FormatFamilySelector }' in create_src and '<FormatFamilySelector' in create_src,
    "manage uses shared selector": 'import { FormatFamilySelector, type FormatFamily }' in manage_src and '<FormatFamilySelector value={manageFormatFamily}' in manage_src,
    # 212.142 (owner, Dec 2 — Option A): the games as a list (FormatList rows), Match play's "who's playing" cards
    "stroke formats preserved": all(f'name: "{n}"' in create_src for n in ["Stableford", "Stroke play", "Skins"]) and '<FormatList' in create_src,
    "match hierarchy preserved": '<WhoIsPlaying' in create_src and all(f'name: "{n}"' in create_src for n in ["Singles", "Colosseum", "Team Singles · Ryder Cup style", "Four-ball", "Alternate Shot", "Trifecta", "Lowdown", "Scramble"])
        and '"Individual", "Every player for themselves"' in Path("components/game/setup/format-list.tsx").read_text(encoding="utf-8")
        and '"Team", "Partners or teams, one result"' in Path("components/game/setup/format-list.tsx").read_text(encoding="utf-8"),
    "fourball team-name label clarified": 'Create Team Names (Red vs Blue)' in create_src and 'Create named teams (e.g. Red vs Blue)' not in create_src and 'Team four-ball (Red vs Blue)' not in create_src,
    "custom handicap allowance restored": 'type="number"' in create_src and 'value={allowanceInput}' in create_src and 'editAllowance(e.target.value)' in create_src and 'commitAllowance(allowanceInput)' in create_src and '[100, 90, 85].map' in create_src,
    "custom allowance resume is not overwritten": 'setGameType(d.gameType as any); setAllowancePct(d.allowancePct); setAllowanceInput(String(d.allowancePct ?? 100))' in create_src and 'const selectGameType =' in create_src and 'useEffect(() => { setAllowancePct' not in create_src,
    # Matches the ACTION, not the loop variable: pinning `target: key` failed when the shared
    # FormatPicker was extracted and the variable became `t`, while the guarantee was intact.
    # The rendered behaviour is also covered by lib/format-picker.test.tsx.
    "manage format keeps policy gate": 'policy({ type: "set_format", target:' in manage_src and 'd.decision !== "block"' in manage_src,
    "manage family cards are presentation only": 'The family cards only filter the choices; the game changes when you select a format.' in manage_src,
    "review keeps detailed shape": 'formatReviewLabel({ gameType, teamMode, skinsTeamStyle, teamScoreMode, strokeBasis, skinsMode })' in create_src,
    "guided helpers model runtime actions": all(token in helper for token in ['export function selectGuidedFamily', 'export function selectGuidedStrokeFormat', 'export function selectGuidedMatchKind', 'export function selectGuidedTeamFormat', 'export function setGuidedTeamMode']),
    "create runtime delegates to guided helpers": all(token in create_src for token in ['applyGuidedFormatPatch(selectGuidedFamily', 'applyGuidedFormatPatch(selectGuidedStrokeFormat', 'applyGuidedFormatPatch(selectGuidedMatchKind', 'applyGuidedFormatPatch(selectGuidedTeamFormat', 'applyGuidedFormatPatch(setGuidedTeamMode']),
    "review next step uses runtime destination helper": 'GC.postCreateDestinationLabel(GC.postCreateDestination(gameType, teamMode))' in create_src,
    "production selector geometry retained": 'borderRadius: 12' in shared and 'padding: 11' in shared and 'width: 34, height: 34' in shared and 'fontFamily: "Georgia, serif"' in shared,
    "production selected-state treatment retained": 'background: active ? C.green : C.greenLight' in shared and 'C.gold : "transparent"' in shared,
}
failed = [name for name, ok in checks.items() if not ok]
if failed:
    raise SystemExit("CREATE_GAME_FORMAT_SELECTION_FAIL: " + ", ".join(failed))
print(f"CREATE_GAME_FORMAT_SELECTION_PASS {len(checks)}/{len(checks)} checks")
