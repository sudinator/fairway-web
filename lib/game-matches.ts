/** 212.198: every match in a game, one list — the end-game sheet ("this is how they will count"), the recap's "ended early"
 * notes, head-to-head and partner records (lib/match-outcomes) and the Cup's player records read it, so they can't disagree. Each match's
 * state comes from its own format's engine; nothing is decided here. Empty for formats without matches. */
import { matchStatus, fourballStatus, altShotStatus, computeTrifecta, resultHoles, type MatchCloseoutStatus } from "@/lib/golf";
import { pkey, chBasis } from "@/lib/game-shape";
import { membersOf, altShotInputsFor, playerLookup } from "@/lib/game-results";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";
import type { Game, Player } from "@/lib/game-types";
import { colosseumMatches } from "@/lib/colosseum";
import { lowdownCards, lowdownMatches, lowdownModeOf } from "@/lib/lowdown";
import { scrambleResults } from "@/lib/scramble-game";

/** kind "singles" = one against one; "sides" = two sides of a pair or team. a/b are player keys (pkey). lead > 0 = a up. */
export type GameMatch = { key: string; kind: "singles" | "sides"; a: string[]; b: string[]; status: MatchCloseoutStatus };

export function gameMatches(game: Game, players: Player[], altShotScores: AltShotScoreRow[] = []): GameMatch[] {
  const out: GameMatch[] = [];
  const holes = game.holes_meta?.length ?? 18, allow = game.allowance_pct ?? 100;
  const playerOf = playerLookup(players), ch = (p: Player) => chBasis(p, game.course_par, holes);
  const mode = game.team_score_mode === "aggregate" ? "aggregate" : "best_ball";
  if (game.game_type === "match") (game.pairings || []).forEach((pr, i) => {
    const pa = playerOf(pr.a), pb = playerOf(pr.b); if (!pa || !pb) return;
    out.push({ key: `pair-${i}`, kind: "singles", a: [pkey(pa)], b: [pkey(pb)], status: matchStatus(resultHoles(game, [pa, pb], players), pa.scores || [], pb.scores || [], ch(pa), ch(pb), allow) });
  });
  else if (game.game_type === "colosseum") for (const m of colosseumMatches(game, players)) out.push({ key: `${m.a}-${m.b}`, kind: "singles", a: [m.a], b: [m.b], status: m.status });
  else if (game.game_type === "lowdown") {
    if (lowdownModeOf(game) !== "match") return out;
    const cards = lowdownCards(game as never, players as never), mem = (k: string) => cards.find((c) => c.key === k)?.members ?? [];
    for (const m of lowdownMatches(game as never, cards)) out.push({ key: `${m.a}-${m.b}`, kind: "sides", a: mem(m.a), b: mem(m.b), status: m.status });
  } else if (game.game_type === "scramble") {
    const r = scrambleResults(game, players, altShotScores);
    for (const m of r.matches) { const f = (game.foursomes || []).find((x) => x.id === m.groupId); if (f) out.push({ key: m.groupId, kind: "sides", a: f.a, b: f.b, status: { ...m.status, result: m.status.result ?? "" } }); }
  } else if (game.game_type === "fourball" || game.game_type === "alt_shot" || game.game_type === "trifecta") for (const f of game.foursomes || []) {
    if (!f.a?.length || !f.b?.length) continue;
    const rh = resultHoles(game, [...f.a, ...f.b].map(playerOf));
    if (game.game_type === "alt_shot") {
      const alt = altShotInputsFor(game, players, altShotScores, f); if (!alt) continue;
      out.push({ key: f.id, kind: "sides", a: f.a, b: f.b, status: altShotStatus(rh, alt.a as never, alt.b as never) });
    } else if (game.game_type === "fourball") out.push({ key: f.id, kind: "sides", a: f.a, b: f.b, status: fourballStatus(rh, membersOf(game, players, f), f.a, f.b, allow, mode) });
    else computeTrifecta(rh, membersOf(game, players, f), f.a, f.b, allow, mode, !!f.swap).contests.forEach((c, i) => out.push({ key: `${f.id}-${i}`, kind: c.kind === "single" ? "singles" : "sides", a: c.aIds, b: c.bIds, status: { thru: c.thru, lead: c.lead, result: c.result, decided: c.settled, noResult: c.noResult, holesPlayed: c.holesPlayed } }));
  }
  return out;
}

/** Decided only because the game ended: neither played to the last hole nor closed out ("3 & 2"). */
export const stoppedEarly = (st: MatchCloseoutStatus, holes: number): boolean => st.decided && st.thru < holes && !/&/.test(st.result);

/** The matches an early end leaves short, with how each would count: settled as it stands, or no result. */
export function earlyEndMatches(game: Game, players: Player[], altShotScores: AltShotScoreRow[] = []): GameMatch[] {
  const holes = game.holes_meta?.length ?? 18;
  return gameMatches({ ...game, status: "ended" }, players, altShotScores).filter((m) => m.status.noResult || stoppedEarly(m.status, holes));
}
/** The recap's lines: "2 matches stopped before the last hole — counted as they stood", "1 match had no result (fewer than 9 holes)". */
export function earlyEndNotes(ms: GameMatch[]): string[] {
  const n = ms.filter((m) => m.status.decided).length, none = ms.filter((m) => m.status.noResult && m.status.holesPlayed).length;
  const w = (k: number) => `${k} match${k === 1 ? "" : "es"}`;
  return [...(n ? [`${w(n)} stopped before the last hole — counted as ${n === 1 ? "it" : "they"} stood`] : []), ...(none ? [`${w(none)} had no result (fewer than 9 holes played)`] : [])];
}
