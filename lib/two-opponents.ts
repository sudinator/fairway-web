// 212.202 (owner, Dec 28) — one player, two opponents: a Trifecta 2 v 1, or singles with a second match. He plays one ball,
// but gets (or gives) different strokes against each opponent, so his net differs. The cards showed his FIRST opponent's
// strokes only. Who the opponents are is game-shape's opponentsOf; the strokes are its strokeSets for that opponent; the
// running score is the engine Results and the Cup use.
import { chBasis, opponentsOf, pkey, strokeSets, type DotGame } from "./game-shape";
import { computeTrifecta, matchLeadLabel, matchProgress, resultHoles } from "./golf";
import { shortNamer } from "./short-names";
import type { Game, Player } from "./game-types";

export type OpponentCard = { key: string; name: string; /** per hole */ strokes: number[]; gives: number[]; run: string[] };

/** The player's running score in the match against `opp`, hole by hole, from the player's side ("1UP", "AS", "2DN", ""). */
export function runningAgainst(game: Game, me: Player, opp: Player, players: Player[]): string[] {
  const par = game.course_par, n = game.holes_meta?.length, allow = game.allowance_pct ?? 100, a = pkey(me), b = pkey(opp);
  if (game.game_type === "trifecta") {
    const f = (game.foursomes ?? []).find((x) => [...x.a, ...x.b].includes(a)); if (!f) return [];
    const ps = [...f.a, ...f.b].map((k) => players.find((p) => pkey(p) === k));
    const members = [...f.a, ...f.b].map((id, i) => ({ id, gross: ps[i]?.scores ?? [], ch: ps[i] ? chBasis(ps[i]!, par, n) : null, noShow: !!ps[i]?.no_show || !!ps[i]?.plays_along }));
    const c = computeTrifecta(resultHoles(game, ps), members, f.a, f.b, allow, game.team_score_mode === "aggregate" ? "aggregate" : "best_ball", !!(f as { swap?: boolean }).swap)
      .contests.find((x) => x.kind === "single" && ((x.aIds[0] === a && x.bIds[0] === b) || (x.aIds[0] === b && x.bIds[0] === a)));
    return c ? c.perHole.map((h) => (h.aNet == null || h.bNet == null ? "" : matchLeadLabel(c.aIds[0] === a ? h.aRun - h.bRun : h.bRun - h.aRun))) : [];
  }
  return matchProgress(resultHoles(game, [me, opp], players), me.scores ?? [], opp.scores ?? [], chBasis(me, par, n), chBasis(opp, par, n), allow).map(matchLeadLabel);
}

/** One entry per opponent for a player with more than one; empty for everybody else (their card is unchanged). */
export function opponentCards(game: Game, me: Player, players: Player[]): OpponentCard[] {
  const opps = opponentsOf(game as DotGame, me, players) as Player[]; if (opps.length < 2) return [];
  const short = shortNamer(players);
  return opps.map((o) => {
    const sets = game.holes_meta.map((h) => strokeSets(game as DotGame, me, h.si, players, pkey(o)).find((x) => x.key === "opponent"));
    return { key: pkey(o), name: short(o, "Opponent"), strokes: sets.map((x) => x?.strokes ?? 0), gives: sets.map((x) => x?.gives ?? 0), run: runningAgainst(game, me, o, players) };
  });
}
