// A scramble game's results (211.1) — teams, the leaderboard or the matches — from the game, its players and the
// team scores. ONE implementation for the game screen, the recap and the emails. Pure.
import type { Game, Player } from "./game-types";
import { unplayedLabel, resultHoles, allocateStrokes, type MatchHoleMeta } from "./golf";
import type { AltShotScoreRow } from "./alt-shot-side-scores";
import { canonicalAltShotGross } from "./alt-shot-side-scores";
import { pkey, scrambleTeamHandicapFor, scrambleTeamStrokesFor, scrambleMethodOf } from "./game-shape";
import { scrambleLeaderboard, scrambleMatch, scrambleCard, scrambleMatchHoles, splitTeams, type LeaderboardRow, type ScrambleMatch } from "./scramble";
import { scrambleTeamsOf, cupSideNames, matchTitle, type ScrambleGroup } from "./scramble-teams";

export type ScrambleTeamResult = { key: string; name: string; short: string; groupId: string; side: "a" | "b"; memberNames: string[]; handicap: number; /** 212.223: strokes it plays with — the difference in a match */ strokes: number; scores: (number | null)[] };
export type ScrambleResults = {
  mode: "field" | "match"; gross: boolean;
  teams: ScrambleTeamResult[];
  board: LeaderboardRow[];
  matches: { groupId: string; name: string; a: ScrambleTeamResult; b: ScrambleTeamResult; status: ScrambleMatch; line: string; /** 212.224: the holes it is played over, in play order, closed once the game has ended */ holes: MatchHoleMeta[]; /** 212.210: the teams are out in different tee groups */ split: boolean }[];
};

export function scrambleResults(game: Game, players: Player[], rows: AltShotScoreRow[]): ScrambleResults {
  const holes = resultHoles(game);   // 212.143: closed once the game has ended
  const gross = scrambleMethodOf(game) === "gross";   // legacy games only — gross is no longer offered (211.9)
  const mode = game.scramble_mode === "match" ? "match" : "field";
  const groups = (Array.isArray(game.foursomes) ? game.foursomes : []) as unknown as ScrambleGroup[];
  const byKey = new Map(players.map((p) => [pkey(p), p]));
  const teams: ScrambleTeamResult[] = scrambleTeamsOf(groups, cupSideNames(game), (k) => byKey.get(k)?.display_name).map((t) => ({
    key: `${t.groupId}:${t.side}`, name: t.name, short: t.short, groupId: t.groupId, side: t.side,
    memberNames: t.members.map((k) => byKey.get(k)?.display_name ?? "?"),
    handicap: scrambleTeamHandicapFor(game, players, t.members[0]) ?? 0,
    strokes: scrambleTeamStrokesFor({ ...game, scramble_mode: mode } as never, players, t.members[0]) ?? 0,
    scores: canonicalAltShotGross(rows, t.groupId, t.side, holes.length, null),
  }));
  const board = scrambleLeaderboard(holes as never, teams.map((t) => ({ key: t.key, name: t.name, scores: t.scores, handicap: t.handicap })), gross ? "gross" : "net");
  const matches = mode !== "match" ? [] : groups.flatMap((g, gi) => {
    const a = teams.find((t) => t.groupId === g.id && t.side === "a"), b = teams.find((t) => t.groupId === g.id && t.side === "b");
    if (!a || !b) return [];
    // 212.152: the match walks its holes in the group's play order (the start hole the server worked out from when the
    // team scores came in, 0250) — a shotgun group on 15 closes out by holes PLAYED, not by hole number
    const side = (ks: string[]) => (ks || []).map((k) => byKey.get(k)).filter((p): p is Player => !!p), pa = side(g.a), pb = side(g.b);
    const over = scrambleMatchHoles(game, pa, pb, a.scores, b.scores), status = scrambleMatch(over as never, { scores: a.scores, handicap: a.handicap }, { scores: b.scores, handicap: b.handicap });
    const leader = status.lead > 0 ? a.name : b.name;
    const line = status.thru === 0 ? unplayedLabel(status)
      : status.decided ? (status.lead === 0 ? "Halved" : `${leader} won ${status.result}`)
      : status.lead === 0 ? `All square thru ${status.thru}` : `${leader} ${Math.abs(status.lead)} UP thru ${status.thru}`;
    return [{ groupId: g.id, name: matchTitle(g, gi), a, b, status, line, holes: over as never, split: splitTeams(pa, pb) }];
  });
  return { mode, gross, teams, board, matches };
}

/** 212.224 (owner, Jan 1: "so you can see the net scores from both teams and follow how the match progressed"): one match for the head-to-head card,
 *  from the same scores, strokes and holes the result is worked out from. `mine`: the viewer's key; his team comes first when he's in it. */
export function scrambleMatchSides(m: ScrambleResults["matches"][number], players: Player[], groups: { id: string; a?: string[]; b?: string[] }[], mine?: string | null) {
  const g = groups.find((x) => x.id === m.groupId), flip = !!mine && !!g?.b?.includes(mine), viewer = flip || (!!mine && !!g?.a?.includes(mine));
  const side = (t: ScrambleTeamResult) => { const al = allocateStrokes(m.holes.map((h) => ({ hole_number: h.n, stroke_index: h.si ?? null })) as never, t.strokes) as Record<number, number>; return { name: t.name, gross: t.scores, strokes: m.holes.map((h) => al[h.n as number] || 0) }; };
  const [x, y] = flip ? [m.b, m.a] : [m.a, m.b], who = (t: ScrambleTeamResult) => t.memberNames.join(" & ");
  const gets = m.a.strokes > 0 ? `${m.a.name} gets ${m.a.strokes}` : m.b.strokes > 0 ? `${m.b.name} gets ${m.b.strokes}` : "No strokes given";
  return { a: side(x), b: side(y), viewer, stakes: `${who(x)} v ${who(y)} · ${gets}` };
}

/** One team's card (gross, strokes, net per hole) — for the recap and emails. */
export const scrambleTeamCard = (game: Game, t: ScrambleTeamResult) => scrambleCard((game.holes_meta || []) as never, t.scores, t.strokes);

const toParText = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
/** The recap's wording for one scramble leaderboard row — the app's recap and the email read it word for word. */
export function scrambleRowValue(r: { gross: number; handicap: number; net: number; toPar: number; thru?: number; holes?: number }, gross: boolean): string {
  // 212.10: net TO PAR (comparable however many holes a team played) and the strokes actually TAKEN on the holes
  // played (gross − net) — not the 18-hole team handicap, which only all 18 holes use up.
  // 212.13 (owner): every round shows the scores themselves, net first, then gross and net to par —
  // "54 net (63 gross, -18)"; an unfinished round adds how far it got — "49 net (67 gross, -9 thru 15)"
  const thru = r.thru != null && r.holes != null && r.thru < r.holes ? ` thru ${r.thru}` : "";
  return gross ? `${r.gross} gross (${toParText(r.toPar)}${thru})` : `${r.net} net (${r.gross} gross, ${toParText(r.toPar)}${thru})`;
}
/** 212.10: "net −9" / "gross +2", with "(thru 15)" when the round wasn't finished — for headlines and personal lines. */
export function scrambleScoreText(toPar: number, thru: number, holes: number, gross: boolean, totals?: { net: number; gross: number }): string {
  // 212.13: reads like its row — "54 net (63 gross, -18)", "49 net (67 gross, -9 thru 15)"
  const t = thru < holes ? ` thru ${thru}` : "";
  if (totals) return gross ? `${totals.gross} gross (${toParText(toPar)}${t})` : `${totals.net} net (${totals.gross} gross, ${toParText(toPar)}${t})`;
  return `${gross ? "gross" : "net"} ${toParText(toPar)}${thru < holes ? ` (thru ${thru})` : ""}`;
}

/** 212.11: what's missing before a scramble ends — per TEAM (players' own cards are always empty in a scramble).
 *  scopeKeys: only teams with a player in this scope (empty = every team). */
export function scrambleFinishGaps(game: Game, rows: AltShotScoreRow[], scopeKeys: Set<string>, players: Player[] = []): { name: string; noScores: boolean; missScores: number[]; missPutts: number[]; missFw: number[] }[] {
  const holes = Array.isArray(game.holes_meta) ? game.holes_meta : [];
  const gaps: { name: string; noScores: boolean; missScores: number[]; missPutts: number[]; missFw: number[] }[] = [];
  const nm = new Map(players.map((p) => [pkey(p), p.display_name]));
  for (const t of scrambleTeamsOf((game.foursomes || []) as unknown as ScrambleGroup[], cupSideNames(game), players.length ? (k) => nm.get(k) : undefined)) {
    if (scopeKeys.size && !t.members.some((k) => scopeKeys.has(k))) continue;
    const gross = canonicalAltShotGross(rows, t.groupId, t.side, holes.length, null);
    const entered = gross.filter((v) => v != null && v > 0).length;
    const missScores = holes.filter((_, i) => gross[i] == null || (gross[i] ?? 0) <= 0).map((h) => h.n);
    if (entered === 0 || missScores.length) gaps.push({ name: t.name, noScores: entered === 0, missScores: entered === 0 ? [] : missScores, missPutts: [], missFw: [] });
  }
  return gaps;
}
