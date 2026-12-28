/**
 * The Lowdown (212.141, owner — spec: project doc specs/colosseum-and-lowdown.md). Field-wide own-ball teams: teams of
 * 2–4 across the whole field, every player keeps their OWN card (one marker per group, as today), and on every hole a
 * team counts its best N net scores ("Best 2 of 3"). Net = gross − the player's own strokes: course handicap × the
 * game's allowance, by stroke index (lib/game-shape fullStrokes — the Stableford basis, so the dots on the card ARE
 * the strokes that count).
 *
 *   * Stroke play (default): one team leaderboard — net to par through the holes each team has completed.
 *   * Match play: two teams → one match; three or more → everyone plays everyone (round robin), 1 point a win, ½ a
 *     halve, ties broken by the matches between the tied teams, then holes up (the Colosseum's rule, lib/round-robin).
 *   * Ryder Cup session: each group is one match — side A's team against side B's team, one match per group.
 *
 * Uneven teams (owner): the app applies a SIT-OUT ROTATION — a team larger than the smallest sits its extra players
 * out in turn, so every team counts its best N from the same number of scores on every hole. Fixed by line-up order:
 * on hole i (0-based, of the holes in play) a team with k extra players sits members (i·k + j) mod size, j < k. With
 * one extra player that is simply member i mod size — player 1 sits hole 1, player 2 hole 2, … The switch is the
 * organizer's (default on when sizes differ).
 *
 * A team's hole counts when every member who is playing that hole has a score (a no-show who never scored is not
 * playing). A team with fewer than N players playing a hole counts all of them.
 *
 * Teams live in games.foursomes, the structure a scramble uses (lib/scramble-teams): one-leaderboard / round-robin
 * games store each team as a group with its players in `a`; a Ryder Cup session stores each match as a group with
 * side A's team in `a` and side B's in `b`.
 */
import { holesClosed, unplayedLabel, matchCloseoutStatus, holeOutcome, playedThrough, closedMask, type MatchCloseoutStatus, type MatchHoleMeta, resultHoles, sharedStartHole, withPlayStart, mapInPlayOrder, playOrder } from "./golf";
import { fullStrokes, pkey, type DotGame, type ShapePlayer } from "./game-shape";
import { scrambleTeamsOf, cupSideNames, type ScrambleGroup } from "./scramble-teams";
import { rankRoundRobin } from "./round-robin";

export type LowdownMode = "stroke" | "match";
export type LowdownGame = DotGame & {
  holes_meta?: MatchHoleMeta[] | null;
  lowdown_count?: number | null;
  lowdown_mode?: LowdownMode | string | null;
  lowdown_rotation?: boolean | null;
  lowdown_team_size?: number | null;
};
export type LowdownPlayer = ShapePlayer & { display_name?: string | null; scores?: (number | null)[] | null; tee_group?: number | null };

/** Two Cup sides: a Ryder Cup Lowdown session (each group is one match, side A's team v side B's). */
export const isCupLowdown = (game: { game_type: string; teams?: unknown }) => game.game_type === "lowdown" && Array.isArray(game.teams) && (game.teams as unknown[]).length === 2;
// 212.142 (owner: "team v team only really applies to the Ryder Cup … otherwise it would always be one leaderboard"):
// team v team is a Ryder Cup session, or a club game of EXACTLY two teams that chose it. The round robin (three or more
// teams in match play) is no longer offered; an older game saved that way reads as one leaderboard.
export const lowdownModeOf = (game: { lowdown_mode?: string | null; teams?: unknown; game_type?: string; foursomes?: unknown }): LowdownMode =>
  isCupLowdown({ game_type: "lowdown", teams: game.teams }) ? "match"
    : game.lowdown_mode === "match" && (!Array.isArray(game.foursomes) || lowdownTeamsOf(game as never).length === 2) ? "match" : "stroke";
/** How many scores count on a hole — 1 to 4; absent = 2 (the "Best 2" the owner's examples use). */
export const lowdownCountOf = (game: { lowdown_count?: number | null }) => {
  const n = Number(game.lowdown_count);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : 2;
};

/**
 * The default handicap allowance. USGA Rules of Handicapping, Appendix C (checked Dec 2026): four-ball stroke play
 * (best 1 of 2) 85%; best 1 of 4 75%; best 2 of 4 85%; best 3 of 4 and all 4 100%; four-ball match play 90%. USGA
 * publishes nothing for teams of three — the owner chose (Dec 1, 2026) best 1 of 3 80%, best 2 of 3 90%, all 3 100%,
 * shown as BNN defaults, not USGA's. Match play (owner): 90% when one score counts (four-ball match play), otherwise
 * the stroke-play figure. `size` is the scores a team has to choose from on a hole (the smallest team with rotation).
 */
export function lowdownDefaultAllowance(count: number, size: number, mode: LowdownMode): { pct: number; source: "usga" | "bnn" } {
  if (count >= size) return { pct: 100, source: size === 3 ? "bnn" : "usga" };
  if (mode === "match" && count === 1) return { pct: 90, source: "usga" };
  if (size === 2) return { pct: 85, source: "usga" };
  if (size === 3) return { pct: count === 1 ? 80 : 90, source: "bnn" };
  return { pct: count === 1 ? 75 : count === 2 ? 85 : 100, source: "usga" };
}
/** "Best 2 of 3" — the subtitle everywhere the format's name appears. `size` = the scores to choose from. */
export const lowdownSubtitle = (count: number, size: number | null) => (size && size > count ? `Best ${count} of ${size}` : size && size === count ? `All ${count} count` : `Best ${count}`);

export type LowdownTeam = {
  /** "<groupId>:<side>" — stable across renders and in the recap */
  key: string; groupId: string; side: "a" | "b"; name: string;
  /** player keys in line-up order (the order the rotation follows) */
  members: string[];
  /** Ryder Cup: the Cup side this team plays for */
  cupSide: "A" | "B" | null;
  /** Ryder Cup: the match (group) name */
  matchName: string | null;
  /** 212.143: the short form ("Sud +3") where space is tight; `nick`: the organizer named it (show its players too) */
  short: string;
  nick: boolean;
};
/** 212.143: `players` names each team after its players ("Sud/Rathore"; `short` "Sud +3") unless it has a nickname. */
export function lowdownTeamsOf(game: { foursomes?: unknown; teams?: unknown; game_type: string }, players?: { user_id?: string | null; id: string; display_name?: string | null }[]): LowdownTeam[] {
  const groups = (Array.isArray(game.foursomes) ? game.foursomes : []) as ScrambleGroup[];
  const cup = isCupLowdown(game);
  const names = players ? new Map(players.map((p) => [p.user_id ?? p.id, p.display_name ?? ""])) : null;
  return scrambleTeamsOf(groups, cup ? cupSideNames(game) : null, names ? (k) => names.get(k) : undefined).map((t) => ({
    key: `${t.groupId}:${t.side}`, groupId: t.groupId, side: t.side, name: t.name, short: t.short, nick: t.nick, members: t.members,
    cupSide: cup ? (t.side === "a" ? "A" : "B") : null,
    matchName: cup ? (groups.find((g) => g.id === t.groupId)?.name ?? null) : null,
  }));
}

/** The scores a team chooses from on a hole: the smallest team's size when the rotation applies (or when every team is
 *  the same size); null when uneven teams count everyone (each team chooses from its own size). `players` (optional):
 *  a no-show who never scored isn't in the field, so doesn't make a team bigger (212.141 cold review). */
export function lowdownPoolSize(game: LowdownGame, teams: LowdownTeam[], players?: LowdownPlayer[]): number | null {
  const sizes = teams.map((t) => fieldOf(t.members, players).length).filter((n) => n > 0);
  if (!sizes.length) return null;
  if (new Set(sizes).size > 1 && game.lowdown_rotation === false) return null;
  return Math.min(...sizes);
}
const inPlay = (p: LowdownPlayer | undefined) => !!p && !p.plays_along && (!p.no_show || (p.scores || []).some((x) => x != null && x > 0));   // 212.186
/** A team's members in the field, line-up order (without players: everyone). */
function fieldOf(members: string[], players?: LowdownPlayer[]): string[] {
  if (!players) return members;
  const byKey = new Map(players.map((p) => [pkey(p), p]));
  return members.filter((k) => inPlay(byKey.get(k)));
}
/** Rotation applies: the switch is on (absent = on) and the team sizes differ. */
export const rotationApplies = (game: LowdownGame, teams: LowdownTeam[], players?: LowdownPlayer[]) => {
  const sizes = new Set(teams.map((t) => fieldOf(t.members, players).length).filter((n) => n > 0));
  return game.lowdown_rotation !== false && sizes.size > 1;
};
/** Who sits out hole i (0-based) — line-up order, k = size − pool extra players, members (i·k + j) mod size. */
export function sittersFor(members: string[], pool: number, holeIndex: number): string[] {
  const k = members.length - pool;
  if (k <= 0) return [];
  const out: string[] = [];
  for (let j = 0; j < k; j++) out.push(members[(holeIndex * k + j) % members.length]);
  return out;
}

export type LowdownHole = {
  /** members playing this hole (not sitting out, in the field) */
  playing: string[];
  /** members sitting this hole out under the rotation */
  sitting: string[];
  /** each playing member's net (null = no score yet) */
  nets: Record<string, number | null>;
  /** the member keys whose nets count (best N, ties by line-up order); empty until the hole is complete */
  counted: string[];
  /** the hole counts for the team: every playing member has a score — or (212.143, owner) at least N do and the round
   *  has moved on (the team scored a later hole, or the game has ended): the best N of those who scored count */
  complete: boolean;
  /** 212.143: playing members with no score on a hole the team has moved past (or once the game has ended) — flagged */
  missing: string[];
  /** the counted nets added (null until complete) and their par (N × par) */
  net: number | null; gross: number | null; par: number;
};
export type LowdownTeamCard = LowdownTeam & { holes: LowdownHole[]; thru: number; net: number; gross: number; par: number; toPar: number; counting: number;
  /** 212.149: the team's shared start hole (game_players.start_hole), null when unknown or mixed */
  start?: number | null;
  /** 212.198: the tee groups the team is spread over, and the holes all of them have played through */
  groups?: string; reach?: boolean[] };

/** Every team's card, hole by hole — the ONE place a Lowdown hole is decided. */
export function lowdownCards(game: LowdownGame, players: LowdownPlayer[]): LowdownTeamCard[] {
  const holes = resultHoles(game as never) as NonNullable<LowdownGame["holes_meta"]>;   // 212.143: closed once ended
  const teams = lowdownTeamsOf(game, players as never);
  const n = lowdownCountOf(game);
  const rotate = rotationApplies(game, teams, players);
  const pool = lowdownPoolSize(game, teams, players) ?? 0;
  const byKey = new Map(players.map((p) => [pkey(p), p]));
  const reaches = new Map<number, boolean[]>();
  const groupReach = (g: number) => {
    if (!reaches.has(g)) { const inG = players.filter((p) => p.tee_group === g), st = sharedStartHole(inG), at = st == null ? -1 : holes.findIndex((h) => (h as { n: number }).n === st);
      reaches.set(g, playedThrough(inG.map((p) => (p.scores || []) as (number | null)[]), holes.length, true, at >= 0 ? at : null).through); }
    return reaches.get(g)!;
  };
  return teams.map((t) => {
    // the rotation runs over the players in the field (a no-show who never scored isn't in it); a player marked Out
    // mid-round stays in it (the rotation doesn't shift under everyone) but plays no hole they have no score on
    const field = fieldOf(t.members, players);
    // 212.143: the holes this team has played THROUGH, in play order (a shotgun start on 10 runs 10..18, 1..9) — a blank
    // before the furthest one is a missed score; the furthest may still be coming in (unless the game has ended)
    const start = sharedStartHole(field.map((k) => byKey.get(k)));   // 212.149
    const startIdx = start == null ? -1 : holes.findIndex((h) => (h as { n: number }).n === start);
    const pt = playedThrough(field.map((k) => (byKey.get(k)?.scores || []) as (number | null)[]), holes.length, holes.some((h) => (h as { closed?: boolean }).closed), startIdx >= 0 ? startIdx : null);
    const closed = (h: object) => !!(h as { closed?: boolean }).closed;
    const cards: LowdownHole[] = holes.map((h, i) => {
      const sitting = rotate ? sittersFor(field, pool, i) : [];
      const playing = field.filter((k) => {
        if (sitting.includes(k)) return false;
        const p = byKey.get(k)!; const g = p.scores?.[i];
        return !p.plays_along && (!p.no_show || (g != null && g > 0));
      });
      const nets: Record<string, number | null> = {};
      const grossOf: Record<string, number> = {};
      for (const k of playing) {
        const p = byKey.get(k)!;
        const g = p.scores?.[i];
        nets[k] = g == null || g <= 0 ? null : g - fullStrokes(game, p, h.si);
        if (g != null && g > 0) grossOf[k] = g;
      }
      const take = Math.min(n, playing.length);
      const scored = playing.filter((k) => nets[k] != null);
      const movedOn = pt.through[i] && (i !== pt.last || closed(h));
      const missing = movedOn ? playing.filter((k) => nets[k] == null) : [];
      const complete = playing.length > 0 && (scored.length === playing.length || (movedOn && scored.length >= take));
      const counted = complete ? [...scored].sort((x, y) => (nets[x]! - nets[y]!) || (t.members.indexOf(x) - t.members.indexOf(y))).slice(0, take) : [];
      return {
        playing, sitting, nets, counted, complete, missing,
        net: complete ? counted.reduce((s, k) => s + nets[k]!, 0) : null,
        gross: complete ? counted.reduce((s, k) => s + grossOf[k], 0) : null,
        par: take * h.par,
      };
    });
    const done = cards.filter((c) => c.complete);
    const net = done.reduce((s, c) => s + c.net!, 0), gross = done.reduce((s, c) => s + c.gross!, 0), par = done.reduce((s, c) => s + c.par, 0);
    return { ...t, holes: cards, thru: done.length, net, gross, par, toPar: net - par, counting: n, start,
      ...(() => {
        const gs = [...new Set(field.map((k) => byKey.get(k)?.tee_group).filter((g): g is number => g != null))].sort((a, b) => a - b);
        return { groups: gs.join(), reach: holes.map((_, i) => gs.every((g) => groupReach(g)[i])) };
      })() };
  });
}

// ── stroke play: one leaderboard ──────────────────────────────────────────────────────────────────────────────────
export type LowdownBoardRow = LowdownTeamCard & { rank: number; pos: string };
export function lowdownLeaderboard(cards: LowdownTeamCard[]): LowdownBoardRow[] {
  const started = cards.filter((c) => c.thru > 0), waiting = cards.filter((c) => c.thru === 0);
  const sorted = [...started].sort((x, y) => x.toPar - y.toPar || y.thru - x.thru || x.name.localeCompare(y.name));
  const rows: LowdownBoardRow[] = sorted.map((c) => ({ ...c, rank: 0, pos: "" }));
  rows.forEach((r, i) => { const prev = rows[i - 1]; r.rank = prev && prev.toPar === r.toPar ? prev.rank : i + 1; });
  rows.forEach((r) => { r.pos = `${rows.filter((x) => x.rank === r.rank).length > 1 ? "T" : ""}${r.rank}`; });
  return [...rows, ...waiting.map((c) => ({ ...c, rank: 0, pos: "" }))];
}

// ── match play: team v team ───────────────────────────────────────────────────────────────────────────────────────
export type LowdownMatch = {
  a: string; b: string; aName: string; bName: string;
  /** the Cup match name (Ryder Cup) */
  name: string | null;
  /** running lead from a's side after each hole both teams have completed (null = not yet) */
  progress: (number | null)[];
  status: MatchCloseoutStatus;
};
function matchOf(a: LowdownTeamCard, b: LowdownTeamCard, holeCount: number, name: string | null, holesMeta: object[] = []): LowdownMatch {
  let lead = 0;
  // the end-of-game rule only on holes the match has played through (a team row: any member's net on a hole)
  const row = (c: LowdownTeamCard) => c.holes.map((h) => (Object.values(h.nets).some((v) => v != null) ? 1 : null));
  // 212.149: two teams that started on the same hole play the match in that order
  // 212.198: teams in different groups play the holes both got to (lib/golf resultHoles) — not the ones one group never reached
  const across = !!a.groups && !!b.groups && a.groups !== b.groups;
  const hm = withPlayStart(holesMeta as { n: number; closed?: boolean }[], a.start != null && a.start === b.start ? a.start : null)
    .map((h, i) => (across && h.closed ? { ...h, closed: !!a.reach?.[i] && !!b.reach?.[i], ended: true } : h));
  const closed = closedMask(hm, [row(a)], [row(b)]);
  const progress = mapInPlayOrder(hm.length ? hm : a.holes.map(() => ({})), (_h, i) => {
    const x = a.holes[i];
    const y = b.holes[i];
    // net TO PAR of the scores counted: equal to the raw totals when both teams count the same number, and fair when
    // they don't (a player Out mid-round, or "count everyone" with uneven teams) — 212.141 cold review.
    // 212.143: once the game has ended, a team whose hole never counted (too few scores) loses it (lib/golf holeOutcome)
    const xa = x.complete ? x.net! - x.par : null, ya = y?.complete ? y.net! - y.par : null;
    const r = holeOutcome(xa, ya, closed[i]);
    if (r == null) return null;
    lead += r;
    return lead;
  });
  return { a: a.key, b: b.key, aName: a.name, bName: b.name, name, progress, status: matchCloseoutStatus(progress, holeCount, hm.length ? playOrder(hm) : undefined, holesClosed(hm)) };
}
/** Every match: a Ryder Cup session's one per group; otherwise every pair of teams (two teams = one match). */
export function lowdownMatches(game: LowdownGame, cards: LowdownTeamCard[]): LowdownMatch[] {
  const holeCount = game.holes_meta?.length || 18;
  if (isCupLowdown(game)) {
    const out: LowdownMatch[] = [];
    for (const a of cards.filter((c) => c.side === "a")) {
      const b = cards.find((c) => c.groupId === a.groupId && c.side === "b");
      if (b) out.push(matchOf(a, b, holeCount, a.matchName, resultHoles(game as never)));
    }
    return out;
  }
  const out: LowdownMatch[] = [];
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) out.push(matchOf(cards[i], cards[j], holeCount, null, resultHoles(game as never)));
  return out;
}

/** 212.142 (owner: "who carried the team is often obvious but stated in a positive way can be a nice way to recognize
 *  the contributor"): each member's credit — the holes their net counted for the team, of the completed holes they
 *  played (the rotation's sit-outs aren't held against them), and the net birdies (or better) among the counted ones.
 *  ★ "carried the team" goes to the most holes counted; a tie shares it. Positive framing only — nobody's "worst". */
export type LowdownCredit = { key: string; counted: number; played: number; netBirdies: number; star: boolean };
export function lowdownCredits(card: LowdownTeamCard, holesMeta: { par: number }[]): LowdownCredit[] {
  const rows = card.members.map((k) => {
    let counted = 0, played = 0, netBirdies = 0;
    card.holes.forEach((h, i) => {
      if (!h.complete || !h.playing.includes(k)) return;
      played++;
      if (h.counted.includes(k)) {
        counted++;
        const n = h.nets[k];
        if (n != null && n < (holesMeta[i]?.par ?? 0)) netBirdies++;
      }
    });
    return { key: k, counted, played, netBirdies, star: false };
  });
  const top = Math.max(0, ...rows.map((r) => r.counted));
  if (top > 0) rows.forEach((r) => { r.star = r.counted === top; });
  return rows;
}
/** "counted on 15 of 18 holes, 3 net birdies" — with the rotation, "of 16 holes played". */
export function lowdownCreditLine(c: LowdownCredit, holes: number, rotation: boolean): string {
  const of = rotation || c.played < holes ? `${c.played} hole${c.played === 1 ? "" : "s"} played` : `${holes} holes`;
  return `counted on ${c.counted} of ${of}${c.netBirdies ? `, ${c.netBirdies} net birdie${c.netBirdies === 1 ? "" : "s"}` : ""}`;
}

export type LowdownStandingRow = { key: string; name: string; members: string[]; won: number; lost: number; halved: number; points: number; holes: number; played: number; decided: number; rank: number; pos: string };
/** Round robin (three or more teams): the table — the Colosseum's rule (lib/round-robin). */
export function lowdownStandings(cards: LowdownTeamCard[], matches: LowdownMatch[]): LowdownStandingRow[] {
  const rows = new Map<string, LowdownStandingRow>(cards.map((c) => [c.key, { key: c.key, name: c.name, members: c.members, won: 0, lost: 0, halved: 0, points: 0, holes: 0, played: 0, decided: 0, rank: 0, pos: "" }]));
  for (const m of matches) {
    if (m.status.thru === 0) continue;
    for (const [k, lead] of [[m.a, m.status.lead], [m.b, -m.status.lead]] as const) {
      const r = rows.get(k)!;
      r.played++; if (m.status.decided) r.decided++;
      r.holes += lead;
      if (lead > 0) { r.won++; r.points += 1; } else if (lead < 0) r.lost++; else { r.halved++; r.points += 0.5; }
    }
  }
  return rankRoundRobin(Array.from(rows.values()), matches);
}

/** A Ryder Cup Lowdown: each side's points (1 a win, ½ a halve) — decided and as it stands, and matches still out. */
export function lowdownSidePoints(matches: LowdownMatch[], cards: LowdownTeamCard[]): { A: number; B: number; decidedA: number; decidedB: number; open: number } {
  const out = { A: 0, B: 0, decidedA: 0, decidedB: 0, open: 0 };
  const side = (k: string) => cards.find((c) => c.key === k)?.cupSide;
  for (const m of matches) {
    const sa = side(m.a), sb = side(m.b);
    if (!sa || !sb) continue;
    if (!m.status.decided && !m.status.noResult) out.open++;
    if (m.status.thru === 0) continue;
    const add = (s: "A" | "B", v: number) => { out[s] += v; if (m.status.decided) out[s === "A" ? "decidedA" : "decidedB"] += v; };
    if (m.status.lead > 0) add(sa, 1); else if (m.status.lead < 0) add(sb, 1); else { add(sa, 0.5); add(sb, 0.5); }
  }
  return out;
}

/** Everything a Lowdown screen, the recap, the live page and the Cup read — one call. */
export function lowdownResults(game: LowdownGame, players: LowdownPlayer[]) {
  const cards = lowdownCards(game, players);
  const mode = lowdownModeOf(game);
  const teams = cards;
  const matches = mode === "match" ? lowdownMatches(game, cards) : [];
  return {
    mode, cup: isCupLowdown(game), count: lowdownCountOf(game),
    pool: lowdownPoolSize(game, teams, players), rotation: rotationApplies(game, teams, players),
    cards, board: mode === "stroke" ? lowdownLeaderboard(cards) : [],
    matches, standings: [] as LowdownStandingRow[],   // 212.142: the round robin is retired (lowdownModeOf)
  };
}
export type LowdownResults = ReturnType<typeof lowdownResults>;

/** Who sits out on a hole, for the scorecard's greyed cell and the "sits out" marker: player key → hole indexes. */
export function lowdownSitOuts(game: LowdownGame, players?: LowdownPlayer[]): Map<string, Set<number>> {
  const teams = lowdownTeamsOf(game);
  const out = new Map<string, Set<number>>();
  if (!rotationApplies(game, teams, players)) return out;
  const pool = lowdownPoolSize(game, teams, players) ?? 0;
  const holes = game.holes_meta?.length || 18;
  for (const t of teams) for (let i = 0; i < holes; i++) for (const k of sittersFor(fieldOf(t.members, players), pool, i)) {
    if (!out.has(k)) out.set(k, new Set());
    out.get(k)!.add(i);
  }
  return out;
}

/** Setup is complete: every player on exactly one team of 2–4, enough players for the scores that count, Cup matches
 *  exactly the session's size. Reuses the scramble rules for placement; adds the Lowdown's own. */
export function lowdownSetupProblem(groups: ScrambleGroup[] | null | undefined, playerKeys: string[], opts: { count: number; exact?: number | null; sideNames?: [string, string]; noShows?: { key: string; name: string; along?: boolean }[] }): string | null {
  const gs = groups || [];
  if (!gs.length) return "Make the teams — Setup → Teams.";
  const placed = gs.flatMap((g) => [...g.a, ...g.b]);
  if (new Set(placed).size !== placed.length) return "A player is on two teams.";
  for (const ns of opts.noShows ?? []) {
    const t = scrambleTeamsOf(gs, opts.sideNames).find((x) => x.members.includes(ns.key));
    if (t) return ns.along ? `${ns.name} plays along but is on ${t.name} — take them off the team, or count them again.` : `${ns.name} is marked as a no-show but is on ${t.name} — take them off the team, or return them to play.`;
  }
  const missing = playerKeys.filter((k) => !placed.includes(k)).length;
  if (missing) return `${missing} player${missing === 1 ? " isn't" : "s aren't"} on a team yet.`;
  if (opts.exact) for (const g of gs) for (const side of ["a", "b"] as const) {
    if (g[side].length !== opts.exact) return `${g.name}: ${opts.sideNames?.[side === "a" ? 0 : 1] ?? (side === "a" ? "Team A" : "Team B")} have ${g[side].length} of ${opts.exact} players.`;
  }
  const teams = scrambleTeamsOf(gs, opts.sideNames);
  for (const t of teams) if (t.members.length < 2 || t.members.length > 4) return `${t.name} has ${t.members.length} player${t.members.length === 1 ? "" : "s"} — a Lowdown team has 2 to 4.`;
  if (teams.length < 2) return "A Lowdown needs at least two teams.";
  const smallest = Math.min(...teams.map((t) => t.members.length));
  if (opts.count > smallest) return `${opts.count} scores count, but a team has only ${smallest} players — make the teams bigger or count fewer scores.`;
  return null;
}

// ── the result in words (the recap, the game list, the emails read these) ─────────────────────────────────────────
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const toParText = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
const half = (n: number) => (n % 1 === 0 ? String(n) : `${Math.floor(n) || ""}½`);
/** "−6 net (thru 15)" — a team's stroke-play score, net to par through the holes it completed. */
export const lowdownScoreText = (c: { toPar: number; thru: number }, holes: number) => `${toParText(c.toPar)} net${c.thru < holes ? ` (thru ${c.thru})` : ""}`;

export type LowdownOutcome = {
  headline: string;
  /** each team's own line: place / record / match result */
  teamLine: Record<string, string>;
  /** each team's place in the field ("T2 of 5"); null in a one-match or Cup game */
  place: Record<string, string | null>;
  /** member key → the team key */
  teamOf: Record<string, string>;
  /** matches unfinished (match play) or teams short of the full round (stroke play) */
  open: number;
  signature: string;
};
export function lowdownOutcome(game: LowdownGame, r: LowdownResults): LowdownOutcome {
  const holes = game.holes_meta?.length || 18;
  const teamOf: Record<string, string> = {};
  for (const c of r.cards) for (const k of c.members) teamOf[k] = c.key;
  const teamLine: Record<string, string> = {}, place: Record<string, string | null> = {};
  const sub = lowdownSubtitle(r.count, r.pool);
  if (r.mode === "stroke") {
    const played = r.board.filter((x) => x.thru > 0);
    for (const row of r.board) {
      place[row.key] = row.thru > 0 ? `${row.pos.startsWith("T") ? "T" : ""}${ord(row.rank)} of ${played.length}` : null;
      // 212.143: the game list's line — the short form for a team of 3–4 ("Sud +3"), the full name for a pair
      const nm = row.members.length >= 3 ? row.short : row.name;
      teamLine[row.key] = row.thru > 0 ? `${nm}: ${place[row.key]} — ${lowdownScoreText(row, holes)}` : `${nm}: no complete hole`;
    }
    const top = played[0];
    const leaders = top ? played.filter((x) => x.rank === top.rank) : [];
    const short = played.filter((x) => x.thru < holes).length;
    const headline = !top ? `Lowdown (${sub}) — no complete hole` : leaders.length > 1
      ? `${leaders.map((x) => x.name).join(" and ")} tied at ${toParText(top.toPar)} net`
      : `${top.name} won the Lowdown at ${toParText(top.toPar)} net (${sub})`;
    return { headline, teamLine, place, teamOf, open: short, signature: `lowdown-stroke:${r.board.map((x) => `${x.key}=${x.toPar}/${x.thru}`).join(",")}` };
  }
  const open = r.matches.filter((m) => !m.status.decided && !m.status.noResult).length;
  if (r.standings.length) {
    for (const row of r.standings) {
      const tied = r.standings.some((x) => x !== row && x.rank === row.rank);
      place[row.key] = row.played ? `${tied ? "T" : ""}${ord(row.rank)} of ${r.standings.length}` : null;
      teamLine[row.key] = `${row.name}: ${place[row.key] ?? "no match played"} — ${row.won}-${row.lost}-${row.halved} W-L-H, ${half(row.points)} pt${row.points === 1 ? "" : "s"}`;
    }
    const top = r.standings[0];
    const leaders = top ? r.standings.filter((x) => x.rank === top.rank) : [];
    const headline = !top || !top.played ? `Lowdown (${sub}) — no matches played` : leaders.length > 1
      ? `${leaders.map((x) => x.name).join(" and ")} tied on ${half(top.points)} point${top.points === 1 ? "" : "s"}`
      : `${top.name} won the Lowdown with ${half(top.points)} point${top.points === 1 ? "" : "s"} (${top.won}-${top.lost}-${top.halved})`;
    return { headline, teamLine, place, teamOf, open, signature: `lowdown-rr:${r.standings.map((x) => `${x.key}=${x.points}/${x.holes}`).join(",")}:${open}` };
  }
  // one match (two teams) or a Ryder Cup session: each match's result
  for (const m of r.matches) {
    const st = m.status;
    const res = (lead: number) => st.thru === 0 ? unplayedLabel(st).toLowerCase() : !st.decided ? (lead === 0 ? `all square thru ${st.thru}` : `${Math.abs(lead)} ${lead > 0 ? "up" : "down"} thru ${st.thru}`) : lead === 0 ? "halved" : `${lead > 0 ? "won" : "lost"} ${st.result}`;
    teamLine[m.a] = `${m.aName} v ${m.bName}: ${res(st.lead)}`;
    teamLine[m.b] = `${m.bName} v ${m.aName}: ${res(-st.lead)}`;
    place[m.a] = place[m.b] = null;
  }
  const one = r.matches.length === 1 ? r.matches[0] : null;
  const headline = one
    ? (one.status.thru === 0 ? `Lowdown — ${one.aName} v ${one.bName}, ${one.status.holesPlayed ? "no result" : "not played"}`
      : one.status.lead === 0 ? `${one.aName} and ${one.bName} halved the Lowdown${one.status.decided ? "" : ` (thru ${one.status.thru})`}`
      : `${one.status.lead > 0 ? one.aName : one.bName} ${one.status.decided ? `beat ${one.status.lead > 0 ? one.bName : one.aName} ${one.status.result}` : `led ${Math.abs(one.status.lead)} up thru ${one.status.thru}`}`)
    : `${r.matches.length} Lowdown matches`;
  return { headline, teamLine, place, teamOf, open, signature: `lowdown-match:${r.matches.map((m) => `${m.a}-${m.b}:${m.status.lead}:${m.status.result}`).join(",")}` };
}
/** The team names a match row prints ("Team 2" / "Reds") — exported for the Cup and the recap. */
export const lowdownTeamName = (r: LowdownResults, key: string) => r.cards.find((c) => c.key === key)?.name ?? "—";
