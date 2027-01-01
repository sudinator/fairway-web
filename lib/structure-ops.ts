/**
 * 212.39 — ONE-STEP CREATION, PHASE 1 (part 2): what Manage Game SENDS when an organizer sets teams, matchups and
 * groups. Each function is the payload-building of a Manage Game save handler (components/tournaments.tsx and
 * components/game/scoring-views.tsx), moved here VERBATIM so the record of what Manage Game saves
 * (lib/structure-behaviour, ci/assert-structure-behaviour.sql) runs the real logic, and the one-step flow can reuse it.
 * The handlers call these and still make the same calls to the server. No behaviour change.
 */
import { deriveTeamFoursomesFromGroups, type Foursome } from "./game-structure";
import { scrambleTeeGroups, cupLowdownTeeGroups, matchTeeGroups, type ScrambleGroup } from "./scramble-teams";
import { pkey } from "./game-shape";
import { placeRiders } from "./grouping";
import type { Game, Player } from "./game-types";

type G = Pick<Game, "game_type" | "teams" | "foursomes"> & { scramble_mode?: string | null; scramble_team_size?: number | null };

/** The team formats whose foursomes are built from tee groups (four-ball, alternate shot, trifecta). */
export const isTeamGroupFormat = (game: G) =>
  Array.isArray(game.teams) && game.teams.length === 2 && (game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "trifecta");

/** setPlayerTeam / balanceTeamsByHandicap: the apply_game_structure arguments for moving players between teams. */
export function teamMoveArgs(gameId: string, game: G, nextPlayers: Player[], moves: { player: string; team: string | null }[]) {
  const foursomes = isTeamGroupFormat(game) ? deriveTeamFoursomesFromGroups(nextPlayers, game.teams!, game.foursomes) : null;
  return { p_game: gameId, p_teams: moves, p_groups: [] as { player: string; group: number | null }[], p_foursomes: foursomes };
}

/** syncTeamPlayFoursomes: after a tee-group change, the foursomes to save (null = nothing to save for this format). */
export function teamPlayFoursomesAfter(game: G, nextPlayers: Player[]): Foursome[] | null {
  if (!Array.isArray(game.teams) || game.teams.length !== 2) return null;
  // 212.65: + best-ball team skins (teams, foursomes present) — a 2 v 2 game like four-ball
  const bestBallSkins = game.game_type === "skins" && Array.isArray(game.foursomes);
  if (game.game_type !== "fourball" && game.game_type !== "alt_shot" && game.game_type !== "trifecta" && !bestBallSkins) return null;
  // 212.142: not a Ryder Cup Lowdown (212.141 had it here) — its matches are saved by the Teams step and its tee groups
  // follow them (3 v 3: each team its own group), so re-deriving matches from groups would split every match
  // 212.210: nor a scramble, for the same reason — who goes out together never decides who plays whom
  return deriveTeamFoursomesFromGroups(nextPlayers, game.teams, game.foursomes);
}

/** 212.45: "Build balanced matchups" — the foursomes from the new groups, a Trifecta's singles ordered strong v strong
 * (swap chosen so the stronger A meets the stronger B). Moved verbatim from Manage Game's balanceMatchups so the
 * one-step Create draft uses the same rule. */
export function balancedMatchupFoursomes(game: G, nextPlayers: Player[], ph: (p: Player) => number): Foursome[] {
  const built = deriveTeamFoursomesFromGroups(nextPlayers, game.teams, game.foursomes);
  const keyOf = (p: Player) => p.user_id ?? p.id;
  return game.game_type === "trifecta"
    ? built.map((f) => {
        if (f.a.length !== 2 || f.b.length !== 2) return f;
        const phOf = (k: string) => { const p = nextPlayers.find((x) => keyOf(x) === k); return p ? ph(p) : 0; };
        const aStrongFirst = phOf(f.a[0]) <= phOf(f.a[1]);
        const bStrongFirst = phOf(f.b[0]) <= phOf(f.b[1]);
        return { ...f, swap: aStrongFirst !== bStrongFirst };
      })
    : built;
}

/** 212.210: a Ryder Cup scramble's team size (every team has exactly that many); 0 = no fixed size. */
export const cupTeamSize = (game: G) => (game.game_type === "scramble" && Array.isArray(game.teams) && game.teams.length === 2 ? Number(game.scramble_team_size) || 2 : 0);

/** setScrambleTeams: each player's tee group once the scramble teams are saved (set_tee_groups assignments). */
export function scrambleTeeAssignments(game: G, players: Player[], groups: ScrambleGroup[]) {
  // 212.141: a Lowdown's teams map to tee groups the same way (a team never splits; teams of 2 pair up into foursomes).
  // 212.142: a Ryder Cup Lowdown — 2 v 2 shares a foursome, 3 v 3 and 4 v 4 put each team in its own group
  // (lib/scramble-teams cupLowdownTeeGroups). 212.210: a team v team SCRAMBLE too, with the organizer's picks (matchTeeGroups)
  const cupTeams = game.game_type === "lowdown" && Array.isArray(game.teams) && game.teams.length === 2;
  const versus = game.game_type === "scramble" && game.scramble_mode === "match";
  if (cupTeams || versus) {
    const tee = cupTeams ? cupLowdownTeeGroups(groups) : matchTeeGroups(groups, cupTeamSize(game));
    return players.map((p) => {
      const gr = groups.find((x) => x.a.includes(pkey(p)) || x.b.includes(pkey(p)));
      return { player: p.id, group: gr ? tee.get(`${gr.id}:${gr.a.includes(pkey(p)) ? "a" : "b"}`) ?? null : null };
    });
  }
  const tee = scrambleTeeGroups(groups, game.scramble_mode === "match" ? "match" : "field", game.game_type === "scramble" && game.scramble_team_size === 1);
  return players.map((p) => {
    const gr = groups.find((x) => x.a.includes(pkey(p)) || x.b.includes(pkey(p)));
    return { player: p.id, group: gr ? tee.get(gr.id) ?? null : null };
  });
}

/** 212.210: everyone's tee group once the TEAMS have theirs. Whoever plays along stays with the people they were riding with, wherever
 *  that group is now; if it has become full (4), or everyone left it, the smallest group with room. Someone who had a group of their own
 *  keeps one, after the teams'. Rider numbers can't simply be kept: the teams' groups are numbered again on every save. */
export function groupsWithRiders<P extends Pick<Player, "id" | "tee_group" | "plays_along" | "no_show">>(players: P[], teamGroups: { player: string; group: number | null }[]): { player: string; group: number | null }[] {
  const by = new Map(teamGroups.map((a) => [a.player, a.group])), out = new Map<string, number | null>();
  for (const p of players) if (!p.plays_along) out.set(p.id, by.has(p.id) ? by.get(p.id)! : p.tee_group ?? null);
  const load = (g: number) => [...out.values()].filter((x) => x === g).length, last = () => Math.max(0, ...[...out.values()].map((x) => x ?? 0));
  const riders = players.filter((p) => p.plays_along && !p.no_show), own = new Map<number, number>();
  for (const p of players) if (p.plays_along && p.no_show) out.set(p.id, null);
  const alone: P[] = [];
  for (const r of riders) {
    const with_ = r.tee_group == null ? [] : players.filter((p) => !p.plays_along && p.tee_group === r.tee_group);
    if (r.tee_group != null && !with_.length) { alone.push(r); continue; }
    const went = with_.map((p) => out.get(p.id)).filter((g): g is number => g != null), most = [...new Set(went)].sort((a, b) => went.filter((g) => g === b).length - went.filter((g) => g === a).length || a - b)[0];
    out.set(r.id, most != null && load(most) < 4 ? most : null);
  }
  for (const r of alone) { if (!own.has(r.tee_group!)) own.set(r.tee_group!, last() + 1); out.set(r.id, own.get(r.tee_group!)!); }
  const rest = new Map(placeRiders(players.map((p) => ({ ...p, tee_group: out.get(p.id) ?? null })) as never).map((x) => [x.id, x.group]));
  return players.map((p) => ({ player: p.id, group: rest.get(p.id) ?? out.get(p.id) ?? null }));
}

/** setAltShotFirstDriver: the foursomes with one side's first driver set. */
export function altShotFirstDriverFoursomes(foursomes: Foursome[], foursomeId: string, side: "a" | "b", playerKey: string): Foursome[] {
  return foursomes.map((f) => f.id === foursomeId ? { ...f, [side === "a" ? "a_first" : "b_first"]: playerKey } : f);
}

/** setTrifectaPairing: the foursomes with one group's singles crossed (or not). */
export function trifectaSwapFoursomes(foursomes: Foursome[], foursomeId: string, cross: boolean): Foursome[] {
  return foursomes.map((f) => f.id === foursomeId ? { ...f, swap: cross } : f);
}

/** saveFoursomes (team skins foursome editor): each player whose tee group must change to match the foursomes. */
export function foursomeTeeGroupUpdates(players: Player[], groupOf: Record<string, number | null | undefined>) {
  return players.flatMap((p) => {
    const g = groupOf[pkey(p)] ?? null;
    return (p.tee_group ?? null) !== g ? [{ id: p.id, tee_group: g }] : [];
  });
}
