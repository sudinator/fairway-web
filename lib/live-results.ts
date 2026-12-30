/** 212.205: everything the public scorecard shows, worked out ONCE from the app's own engines (owner, Dec 29: "we really need to
 * tighten this up"). The page only lays it out — ci/check_live_page_one_result.py refuses a calculation in app/live/.
 *
 * Before, one page scored a match up to three times: the Matchups from one function, the team score from another, and the
 * line under each player from a third that didn't know the game was aggregate, so it could name the wrong winner. */
import { appGame, type LiveFeed } from "./live-game";
import { legsOf, type LiveLeg } from "./live-scoring";
import { gameMatches, type GameMatch } from "./game-matches";
import { altShotInputsFor } from "./game-results";
import { scrambleResults, type ScrambleResults } from "./scramble-game";
import { colosseumStandings } from "./colosseum";
import { lowdownModeOf, lowdownResults } from "./lowdown";
import { altShotSides, chBasis, fullStrokes, opponentsOf, pkey, strokeSets, type StrokeSet } from "./game-shape";
import { allocateStrokes, computeSkins, sharedStartHole, stablefordPts, unplayedLabel, withPlayStart } from "./golf";
import { playerHoles, posWithin, sortLeaderboard, tiedWithin } from "./player-scoring";
import { liveSkins } from "./live-skins";
import { inTheGame, type Game, type Player } from "./game-types";

export type LiveCard = {
  gross: number; net: number; thru: number; toPar: number; points: number;
  perHole: { n: number; par: number; gross: number | null; recv: number; pts: number | null }[];
  fairways: string | null; gir: string | null; putts: number | null; penalties: number | null;
};
export type LiveSideCard = { key: string; title: string; team: string | null; handicap: number | null; card: LiveCard };
export type LiveTeams = { rows: { key: string; name: string; index: number; members: string[]; score: number }[]; out: number; unclaimed: number;
  /** matches with a result; 0 = nobody has won, lost or tied anything yet */ settled: number };
export type LiveResults = {
  game: Game; players: Player[]; matches: GameMatch[]; legs: LiveLeg[];
  /** two sides' score, best first; null when the game has no teams (or the format scores none) */
  teams: LiveTeams | null;
  cards: Record<string, LiveCard>;
  /** the line under a player's name: how their match stands */
  status: Record<string, string>;
  /** one-ball formats: a card per side or team, never per player */
  sides: LiveSideCard[];
  skins: Record<string, number>;
  /** ties carried across the field — individual skins with ties carried only */
  carry: { carried: number[]; big: { hole: number; value: number; who: string }[]; atEnd: number } | null;
  scramble: ScrambleResults | null;
  colosseum: ReturnType<typeof colosseumStandings> | null;
  lowdown: ReturnType<typeof lowdownResults> | null;
};

/** One player's card: the app's holes and strokes (lib/player-scoring playerHoles), added up. */
export function liveCard(p: Player, game: Game): LiveCard {
  let gross = 0, par = 0, thru = 0, points = 0, net = 0, putts = 0, pen = 0, hit = 0, fw = 0, left = 0, right = 0, girHit = 0, girTot = 0, puttsT = false, penT = false;
  const perHole = playerHoles(p, game).map((h, i) => {
    const s = h.strokes ?? null, recv = h.recv || 0, played = s != null && s > 0, pts = stablefordPts(s, h.par, recv);
    if (played) {
      gross += s; par += h.par; thru++; points += pts || 0; net += s - recv;
      const pt = p.putts?.[i]; if (pt != null) { puttsT = true; putts += pt; girTot++; if (s - pt <= h.par - 2) girHit++; }
      const pe = p.penalties?.[i]; if (pe != null) { pen += pe; if (pe > 0) penT = true; }
      const f = p.fairways?.[i]; if (h.par >= 4 && f != null) { fw++; if (f === "hit") hit++; else if (f === "left") left++; else if (f === "right") right++; }
    }
    return { n: h.hole_number, par: h.par, gross: s, recv, pts: played ? pts : null };
  });
  return { gross, net, thru, toPar: gross - par, points, perHole,
    fairways: fw ? `${hit}/${fw}${left || right ? ` · ${left}L ${right}R` : ""}` : null, gir: girTot ? `${girHit}/${girTot}` : null, putts: puttsT ? putts : null, penalties: penT ? pen : null };
}
/** One ball a side: the side's gross and the strokes it receives. Stableford means nothing here, so no points. */
function sideCard(game: Game, gross: (number | null)[], strokes: number): LiveCard {
  const alloc = strokes ? allocateStrokes(game.holes_meta.map((m) => ({ hole_number: m.n, stroke_index: m.si ?? null })), strokes) : {} as Record<number, number>;
  let g = 0, par = 0, thru = 0, net = 0;
  const perHole = game.holes_meta.map((m, i) => { const v = gross[i] ?? null, recv = alloc[m.n] || 0; if (v != null && v > 0) { g += v; par += m.par; thru++; net += v - recv; } return { n: m.n, par: m.par, gross: v, recv, pts: null }; });
  return { gross: g, net, thru, toPar: g - par, points: 0, perHole, fairways: null, gir: null, putts: null, penalties: null };
}

/** "won 3 & 2", "2 up", "halved" — from this player's side. `side` names whose lead it is ("team "), "" for his own match. */
function standing(m: GameMatch, id: string, side: string): string {
  const s = m.status, lead = m.a.includes(id) ? s.lead : -s.lead;
  if (!s.thru) return unplayedLabel(s).toLowerCase();
  if (s.decided) return lead === 0 ? "halved" : `${side}${lead > 0 ? "won" : "lost"} ${s.result}`;
  return lead === 0 ? "all square" : `${side}${Math.abs(lead)} ${lead > 0 ? "up" : "dn"}`;
}

const MATCH_SCORED = ["match", "fourball", "alt_shot", "trifecta", "colosseum", "lowdown", "scramble"];

export function liveResults(feed: LiveFeed): LiveResults {
  const { game, players, sideScores } = appGame(feed), gt = game.game_type as string;
  const byId = new Map(players.map((p) => [p.id, p])), name = (id: string) => byId.get(id)?.display_name || "\u2014";
  const matches = gameMatches(game, players, sideScores), teams = (game.teams || []).slice(0, 8);
  const cards = Object.fromEntries(players.map((p) => [p.id, liveCard(p, game)]));
  const sk = gt === "skins" ? liveSkins({ ...feed.game, holes_meta: game.holes_meta, teams: game.teams } as never, feed.players as never, feed.pairings, feed.foursomes) : null;

  // ── the two sides' score ──
  let teamScore: LiveTeams | null = null;
  const matchTeams = gt === "scramble" ? game.scramble_mode === "match" : gt === "lowdown" ? lowdownModeOf(game as never) === "match" : true;
  if (teams.length >= 2 && players.some((p) => p.team) && matchTeams) {
    const pts: Record<string, number> = Object.fromEntries(teams.map((t) => [t.key, 0])), add = (k: string | null | undefined, v: number) => { if (k) pts[k] = (pts[k] || 0) + v; };
    let out = 0, unclaimed = 0, settled = 0;
    if (MATCH_SCORED.includes(gt)) for (const m of matches) {
      const s = m.status; if (s.noResult) continue;   // 212.198: out of the total
      // a side that never turned up can't settle its point, so it isn't "still out" (Trifecta counts its points one by one)
      if (!s.decided) { if (gt !== "trifecta" || [m.a, m.b].every((ids) => ids.some((id) => !byId.get(id)?.no_show))) out++; continue; }
      settled++;
      const a = byId.get(m.a[0])?.team, b = byId.get(m.b[0])?.team;
      if (s.lead === 0) { add(a, .5); add(b, .5); } else add(s.lead > 0 ? a : b, 1);
    }
    else if (sk) { if (sk.byTeam) Object.entries(sk.byTeam).forEach(([k, n]) => add(k, n)); else players.forEach((p) => add(p.team, sk.byPlayer[p.id] || 0)); unclaimed = sk.stillInPlay; }
    else inTheGame(players).forEach((p) => add(p.team, cards[p.id].points));
    teamScore = { out, unclaimed, settled, rows: teams.map((t, i) => ({ key: t.key, name: t.name, index: i, score: pts[t.key] || 0,
      members: players.filter((p) => p.team === t.key).map((p) => p.display_name + (p.plays_along && !p.no_show ? " (plays along)" : "")) })).sort((x, y) => y.score - x.score) };
  }

  // ── the line under each player: the same matches ──
  const status = Object.fromEntries(players.map((p) => {
    if (p.plays_along) return [p.id, p.no_show ? "" : "plays along"];
    const mine = matches.filter((m) => m.a.includes(p.id) || m.b.includes(p.id));
    if (gt === "match") return [p.id, mine.map((m) => mine.length > 1 ? `${standing(m, p.id, "")} v ${name((m.a.includes(p.id) ? m.b : m.a)[0])}` : standing(m, p.id, "")).join(" · ")];   // 212.202: a second match has its own
    const team = gt === "fourball" || gt === "trifecta" ? mine.find((m) => m.kind === "sides") : null;
    return [p.id, team ? standing(team, p.id, "team ") : ""];
  }));

  // ── one ball a side ──
  const sides: LiveSideCard[] = [], scramble = gt === "scramble" ? scrambleResults(game, players, sideScores) : null;
  if (gt === "alt_shot") for (const f of game.foursomes || []) {
    const inp = altShotInputsFor(game, players, sideScores, f); if (!inp) continue;
    const s = altShotSides(game as never, players as never, f as never);
    for (const side of ["a", "b"] as const) sides.push({ key: `${f.id}:${side}`, title: f[side].map(name).join(" & "), team: byId.get(f[side][0])?.team ?? null, handicap: side === "a" ? s.aCh : s.bCh, card: sideCard(game, inp[side].gross, s.receiving === side ? s.strokes : 0) });
  }
  if (scramble) for (const t of scramble.teams) sides.push({ key: t.key, title: `${t.name} · ${t.memberNames.join(", ")}`, team: null, handicap: t.handicap, card: sideCard(game, t.scores, t.handicap) });

  // 212.36: ties carry across the whole field ONLY in individual skins with ties carried
  let carry: LiveResults["carry"] = null;
  if (sk && game.skins_mode !== "split" && teams.length !== 2) {
    const field = inTheGame(players), r = computeSkins(withPlayStart(game.holes_meta, sharedStartHole(field)), field.map((p) => ({ id: p.id, name: p.display_name, gross: p.scores, ch: cardHandicap(p, game) })), game.allowance_pct ?? 100);
    carry = { carried: r.holes.filter((h) => h.decided && h.winnerId === null).map((h) => h.hole), big: r.holes.filter((h) => h.decided && h.winnerId && h.value > 1).map((h) => ({ hole: h.hole, value: h.value, who: name(h.winnerId!) })), atEnd: r.carryAtEnd };
  }
  return { game, players, matches, legs: legsOf(game, matches), teams: teamScore, cards, status, sides, skins: sk?.byPlayer ?? {}, carry, scramble,
    colosseum: gt === "colosseum" ? colosseumStandings(game as never, players as never) : null, lowdown: gt === "lowdown" ? lowdownResults(game as never, players as never) : null };
}
const cardHandicap = (p: Player, game: Game) => chBasis(p, game.course_par, game.holes_meta.length);

/** The list's order and each player's place ("T3"), as the app's leaderboard; "–" before a player's first score and for whoever plays along. Ranked formats
 * go through lib/player-scoring; skins by skins won; match formats, where a place means little, by score to par. */
export function liveOrder(r: LiveResults, pool: Player[]): { player: Player; pos: string }[] {
  const { game, cards, skins } = r, gt = game.game_type, byName = [...pool].sort((a, b) => a.display_name.localeCompare(b.display_name));
  const ranks = (p: Player) => cards[p.id].thru > 0 && !p.plays_along;   // whoever plays along has a card, not a place
  const played = byName.filter(ranks), waiting = byName.filter((p) => !ranks(p)).map((player) => ({ player, pos: "–" }));
  if (gt === "stableford" || gt === "stroke") return [...sortLeaderboard(played, game).map((player) => ({ player, pos: `${tiedWithin(player, played, game) ? "T" : ""}${posWithin(player, played, game)}` })), ...waiting];
  const v = (p: Player) => (gt === "skins" ? -(skins[p.id] || 0) : cards[p.id].toPar);
  const rows = [...played].sort((a, b) => v(a) - v(b));
  return [...rows.map((player) => ({ player, pos: `${rows.filter((x) => Math.abs(v(x) - v(player)) < 1e-9).length > 1 ? "T" : ""}${rows.filter((x) => v(x) < v(player) - 1e-9).length + 1}` })), ...waiting];
}
/** The strokes on a player's card, hole by hole (lib/game-shape strokeSets — the app's own dots). A player with two matches has a
 * set for each opponent (212.202), the second under its own key; whoever plays along has only his course handicap. */
export function liveDots(r: LiveResults, playerId: string, si: number | null): StrokeSet[] {
  const g = r.game as never, all = r.players as never, p = r.players.find((x) => x.id === playerId); if (!p) return [];
  if (p.plays_along) return [{ key: "course", strokes: fullStrokes(g, p as never, si), gives: 0, label: "course hcp" }];
  const opps = opponentsOf(g, p as never, all), first = strokeSets(g, p as never, si, all);
  if (opps.length < 2) return first;
  const more = opps.slice(1).flatMap((o, i) => strokeSets(g, p as never, si, all, pkey(o)).filter((x) => x.key === "opponent").map((x) => ({ ...x, key: `opponent${i + 2}` as StrokeSet["key"] })));
  return [first[0], ...more, ...first.slice(1)];
}

/** 212.206 (owner, mockup 2): a group whose scores have stopped arriving. */
export const QUIET_MIN = 30;
export type LiveGroup = { n: number | null; thru: number; done: boolean; last: Date | null; /** minutes without a score, once past QUIET_MIN */ quiet: number | null };
export function liveGroups(feed: LiveFeed, r: LiveResults): LiveGroup[] {
  if (r.game.status === "ended" || !feed.groups?.length) return [];
  const now = Date.parse(feed.as_of ?? "") || Date.now(), holes = r.game.holes_meta.length, oneBall = r.sides.length > 0;
  return feed.groups.map((g) => {
    const ps = r.players.filter((p) => (p.tee_group ?? null) === (g.tee_group ?? null) && !p.no_show && !p.plays_along), ids = new Set(ps.map((p) => p.id));
    const sides = oneBall ? (r.game.foursomes || []).flatMap((f) => (["a", "b"] as const).filter((s) => f[s].some((id) => ids.has(id))).map((s) => r.sides.find((x) => x.key === `${f.id}:${s}`)?.card.thru ?? 0)) : ps.map((p) => r.cards[p.id].thru);
    // finished: somebody's card is full (a single missed hole isn't a group still out), or every match in the group is over
    const mine = r.matches.filter((m) => [...m.a, ...m.b].some((id) => ids.has(id)));
    const last = g.last_score_at ? new Date(g.last_score_at) : null, done = Math.max(0, ...sides) >= holes || (mine.length > 0 && mine.every((m) => m.status.decided)), min = last ? Math.floor((now - last.getTime()) / 60000) : 0;
    return { n: g.tee_group ?? null, thru: Math.max(0, ...sides), done, last, quiet: last && !done && min >= QUIET_MIN ? min : null };
  }).filter((g) => g.last);
}
