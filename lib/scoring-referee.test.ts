/**
 * THE REFEREE AGAINST THE APP (owner, Dec 30). The same random games scored twice: by the app, exactly as its screens and the Ryder Cup do,
 * and by lib/scoring-referee, which shares no code with it. Any difference fails. Fixed seed, so a failure can be repeated:
 * REF_GAMES=6000 (games per format), REF_ONLY=trifecta, REF_SEED=7.
 */
import type { Game, Player } from "./game-types";
import { gameMatches } from "./game-matches";
import { skinsTotals } from "./game-results";
import { scoreCompetitionGame } from "./competition";
import { playerPoints, playerNet, playerGross, playerThru, posWithin, tiedWithin } from "./player-scoring";
import { scrambleResults } from "./scramble-game";
import { colosseumStandings } from "./colosseum";
import { lowdownCards, lowdownLeaderboard } from "./lowdown";
import { indivSegScheme, segLeadersFor, segLeadersFrom, segOf, segRanges, segValues } from "./segments";
import { headToHead } from "./head-to-head";
import { matchHoles } from "./game-results";
import { seasonStandings } from "./season-standings";
import { personalBests } from "./personal-bests";
import { prepareRound } from "./round-prep";
import { roundDifferential, runningHandicap, type Round } from "./golf";
import * as R from "./scoring-referee";
import type { H, RP, G, Outcome } from "./scoring-referee";

const PER = Number(process.env.REF_GAMES || 6000), ONLY = process.env.REF_ONLY || "";
let seed = Number(process.env.REF_SEED || 20261230);
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), pick = <T,>(x: readonly T[]) => x[Math.floor(rnd() * x.length)], chance = (p: number) => rnd() < p;
const shuffle = <T,>(x: T[]) => { const y = [...x]; for (let i = y.length - 1; i > 0; i--) { const j = int(0, i); [y[i], y[j]] = [y[j], y[i]]; } return y; };

let games = 0, compared = 0, wrong = 0; const shown: string[] = [], kinds = new Map<string, number>(), seen = new Map<string, number>();
const note = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);
type Ctx = { f: string; g: G; game: Game; players: Player[]; no: number };
const same = (c: Ctx, what: string, app: unknown, ref: unknown) => {
  compared++; if (JSON.stringify(app) === JSON.stringify(ref)) return;
  wrong++; const k = `${c.f}: ${what}`; kinds.set(k, (kinds.get(k) ?? 0) + 1);
  if (kinds.get(k)! <= 2) shown.push(`${k} (game ${c.no})\n    app     ${JSON.stringify(app)}\n    referee ${JSON.stringify(ref)}\n    ${c.g.holes.length} holes, ${c.g.pct}%, ${c.g.ended ? "ended" : "being played"}; holes ${c.g.holes.map((h) => `${h.n}/${h.par}/${h.si}`).join(" ")}\n${c.g.players.map((p) => `    ${p.key} ${p.manual != null ? `typed ${p.manual}` : `index ${p.idx10 / 10}, ${p.slope}, ${p.rating10 / 10}`} group ${p.group} start ${p.start} team ${p.team}${p.out ? " OUT" : ""}: ${p.scores.map((x) => x ?? "-").join(" ")}`).join("\n")}${c.game.foursomes ? `\n    ${JSON.stringify(c.game.foursomes)}` : ""}`);
};
const appSays = (s: { thru: number; lead: number; result: string | null; decided: boolean; noResult?: boolean }): Outcome =>
  ({ thru: s.thru, lead: s.lead, text: s.decided ? String(s.result).toLowerCase().replace(/\s+/g, "") : "", decided: s.decided, none: !!s.noResult });

function course(): H[] {
  const si = shuffle(Array.from({ length: 18 }, (_, i) => i + 1)), all = si.map((s, i) => ({ n: i + 1, par: pick([3, 4, 4, 4, 5]), si: s })), r = rnd();
  return r < 0.8 ? all : r < 0.9 ? all.slice(0, 9) : all.slice(9);
}
/** Rounds as they happen: a group plays from its start hole, some stop early, some leave a hole blank. */
function rounds(hs: H[], n: number, o: { ended: boolean; groupsOf?: (i: number) => number; sameStart?: boolean; whole?: boolean; blanks?: boolean }): RP[] {
  const starts = new Map<number, number | null>(), stops = new Map<number, number>(); const N = hs.length;
  const first = chance(0.6) ? (chance(0.5) ? null : hs[0].n) : hs[int(0, N - 1)].n, early = !o.whole && chance(0.35), slope = int(95, 150), rating = int(660, 760);
  const out: RP[] = Array.from({ length: n }, (_, i) => {
    const group = o.groupsOf ? o.groupsOf(i) : 1;
    if (!starts.has(group)) { starts.set(group, o.sameStart === false && first != null && group > 1 && chance(0.5) ? hs[int(0, N - 1)].n : first); stops.set(group, early ? int(0, N) : N); }
    const start = starts.get(group)!, at = Math.max(0, hs.findIndex((h) => h.n === start)), stop = stops.get(group)!;
    const manual = chance(0.2) ? int(-4, 40) : null, idx10 = chance(0.12) ? int(-50, -1) : int(0, 400), good = (manual ?? idx10 / 10) / 18, blank = o.blanks === false ? 0 : chance(0.25) ? 0.08 : 0;
    const tees = chance(0.2) ? { slope: int(95, 150), rating10: int(660, 760) } : { slope, rating10: rating };
    const scores = hs.map((h, k) => ((k - at + N) % N >= stop || chance(blank) ? null : Math.max(1, h.par + Math.round(good) + pick([-2, -1, -1, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 5]))));
    return { key: `u${i + 1}`, name: `P${String(i + 1).padStart(2, "0")}`, idx10, ...tees, manual, out: false, scores, start, group, team: null };
  });
  // with no start hole on file nothing can tell a skipped hole from a start further round, so those cards are filled in as far as they go
  for (const p of out) if (p.start == null && out.some((q) => q.group === p.group && q.scores.slice(0, stops.get(p.group)!).some((x) => x == null))) for (const q of out) if (q.group === p.group) q.start = hs[0].n;
  return out;
}
const toPlayers = (ps: RP[]): Player[] => ps.map((p) => ({ id: `row-${p.key}`, game_id: "g", user_id: p.key, display_name: p.name, handicap_index: p.idx10 / 10, slope: p.slope, rating: p.rating10 / 10, tee_name: "Blue", course_handicap: p.manual, course_handicap_source: p.manual != null ? "manual" : "derived", nine: p.nine ? { rating: p.nine.rating10 / 10, slope: p.nine.slope, par: p.nine.par } : null,
  scores: p.scores, putts: [], fairways: [], team: p.team, no_show: p.out, plays_along: false, tee_group: p.group, start_hole: p.start }) as unknown as Player);
function make(f: string, ps: RP[], hs: H[], ended: boolean, extra: Partial<Game> = {}, pct = pick([100, 100, 100, 95, 90, 85, 80, 75, 50])): Ctx {
  games++; if (hs.length === 9) { const has = new Map<string, RP["nine"]>(), np = hs.reduce((s, h) => s + h.par, 0); for (const p of ps) { const k = `${p.slope}/${p.rating10}`; if (!has.has(k)) has.set(k, chance(0.5) ? { rating10: int(330, 385), slope: int(100, 150), par: np } : null); p.nine = has.get(k); if (p.nine) note("nines with their own rating"); } }
  const par = hs.length === 18 ? hs.reduce((s, h) => s + h.par, 0) : int(68, 73);
  const g: G = { holes: hs, par, pct, ended, players: ps };
  note(ended ? "ended" : "in play"); if (hs.length === 9) note("nine holes"); if (pct !== 100) note("allowance below 100%"); if (ps.some((p) => p.manual == null && p.idx10 < 0)) note("plus handicaps"); if (ps.some((p) => p.start != null && p.start !== hs[0].n)) note("started on another hole");
  if (ps.some((p) => p.out)) note("somebody dropped out"); if (ps.some((p) => p.scores.some((x) => x == null))) note("holes without a score"); if (ps.some((p) => p.manual != null)) note("typed handicaps");
  return { f, g, no: games, players: toPlayers(ps), game: { id: "g", code: "1", name: "t", course: "c", course_par: par, holes_meta: hs, game_type: f, allowance_pct: pct, pairings: [], status: ended ? "ended" : "active", teams: null, foursomes: null, created_by: "u1", created_at: "", ...extra } as unknown as Game };
}
const TEAMS = [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }];
const cup = (c: Ctx, ms: { o: Outcome; aTeam: "A" | "B" }[], rows: unknown[] = []) => {
  const each = pick([0.25, 0.5, 1, 1, 2]), s = scoreCompetitionGame(c.game, c.players, rows as never, each), want = R.cupPoints(ms, each);
  same(c, "Cup points", { A: s.decidedA, B: s.decidedB, matches: s.matchCount, decided: s.decidedCount, none: s.voidCount }, { A: want.A, B: want.B, matches: ms.length, decided: ms.filter((m) => m.o.decided).length, none: ms.filter((m) => m.o.none).length });
};
const sides = (ps: RP[], flip = false) => ps.forEach((p, i) => { p.team = (i % 2 === 0) !== flip ? "A" : "B"; });
const drop = (ps: RP[], c: G["holes"], p = 0.12) => { if (!chance(p)) return; const who = pick(ps), at = Math.max(0, c.findIndex((h) => h.n === who.start)), k = int(1, c.length - 1); who.out = true; who.scores = who.scores.map((x, i) => ((i - at + c.length) % c.length >= k ? null : x)); };
const done = () => chance(0.75);

const FORMATS: Record<string, () => void> = {
  "stroke play and Stableford": () => {
    const hs = course(), e = done(), f = pick(["stableford", "stroke"]), basis = pick(["net", "gross"] as const), ps = rounds(hs, int(2, 12), { ended: e, groupsOf: (i) => Math.floor(i / 4) + 1, sameStart: false }), c = make(f, ps, hs, e, { stroke_basis: basis } as Partial<Game>);
    const rank = ps.map((p) => { const n = R.ownNets(c.g, p), on = p.scores.map((x) => x != null), par = hs.reduce((s, h, i) => s + (on[i] ? h.par : 0), 0), thru = on.filter(Boolean).length, sum = (v: (number | null)[]) => v.reduce<number>((s, x) => s + (x ?? 0), 0);
      return { thru, gross: sum(p.scores), net: sum(n), pts: R.stableford(c.g, p), v: !thru ? Infinity : f === "stroke" ? (basis === "gross" ? sum(p.scores) : sum(n)) - par : 2 * thru - R.stableford(c.g, p) }; });
    c.players.forEach((p, i) => { same(c, "totals", { thru: playerThru(p), gross: playerGross(p, c.game), net: playerNet(p, c.game), pts: playerPoints(p, c.game) }, { thru: rank[i].thru, gross: rank[i].gross, net: rank[i].net, pts: rank[i].pts });
      if (rank[i].thru) same(c, "place", [posWithin(p, c.players, c.game), tiedWithin(p, c.players, c.game)], [1 + rank.filter((x) => x.v < rank[i].v).length, rank.filter((x) => x.v === rank[i].v).length > 1]); });
  },
  "skins, everyone": () => {
    const hs = course(), e = done(), split = chance(0.4), ps = rounds(hs, int(2, 8), { ended: e, groupsOf: (i) => Math.floor(i / 4) + 1 }), _ = drop(ps, hs), c = make("skins", ps, hs, e, { skins_mode: split ? "split" : "carryover" } as Partial<Game>), r = R.fieldSkins(c.g, ps, split), a = skinsTotals(c.game, c.players), near = (x: number) => Math.round(x * 1e6) / 1e6;
    same(c, "skins", { won: ps.map((p) => near(a.byPlayer[p.key])), left: a.carry }, { won: ps.map((p) => near(r.won.get(p.key)!)), left: split ? 0 : r.left });
  },
  "skins, one against one": () => {
    const hs = course(), e = done(), share = chance(0.4), n = int(1, 4), ps = rounds(hs, n * 2, { ended: e, groupsOf: (i) => Math.floor(i / 4) + 1 }); sides(ps); const c = make("skins", ps, hs, e, { skins_mode: share ? "split" : "carryover", teams: TEAMS, pairings: Array.from({ length: n }, (_, i) => ({ a: ps[2 * i].key, b: ps[2 * i + 1].key })) } as Partial<Game>);
    const a = skinsTotals(c.game, c.players), want: Record<string, number> = {}; let left = 0, A = 0, B = 0;
    for (let i = 0; i < n; i++) { const x = ps[2 * i], y = ps[2 * i + 1], hc = [x, y].map((p) => R.playing(p, c.g.par, hs.length, c.g.pct)), lo = Math.min(...hc), [p, q, l] = R.sideSkins(c.g, [x], [y], R.nets(x, R.shots(hs, hc[0] - lo)), R.nets(y, R.shots(hs, hc[1] - lo)), share); want[x.key] = p; want[y.key] = q; left += l; A += p; B += q; }
    same(c, "skins", { p: ps.map((p) => a.byPlayer[p.key]), t: a.byTeam, left: a.carry }, { p: ps.map((p) => want[p.key]), t: { A, B }, left });
  },
  "skins, two against two": () => {
    const hs = course(), e = done(), share = chance(0.4), both = chance(0.4), ps = rounds(hs, 4, { ended: e }); sides(ps); drop(ps, hs); const c = make("skins", ps, hs, e, { skins_mode: share ? "split" : "carryover", team_score_mode: both ? "aggregate" : "best_ball", teams: TEAMS, foursomes: [{ id: "f", name: "f", a: ["u1", "u3"], b: ["u2", "u4"] }] } as Partial<Game>);
    const [x, y] = R.sideNumbers(c.g, [ps[0], ps[2]], [ps[1], ps[3]], both), [A, B, left] = R.sideSkins(c.g, [ps[0], ps[2]], [ps[1], ps[3]], x, y, share), a = skinsTotals(c.game, c.players);
    same(c, "skins", { t: a.byTeam, left: a.carry }, { t: { A, B }, left });
  },
  "singles": () => {
    const hs = course(), e = done(), n = int(1, 4), apart = chance(0.25), ps = rounds(hs, n * 2, { ended: e, groupsOf: (i) => (apart ? (i % 2) + 1 : Math.floor(i / 4) + 1) }), flip = chance(0.3); sides(ps, flip); if (apart) note("opponents in different groups");
    const prs = Array.from({ length: n }, (_, i) => [ps[2 * i], ps[2 * i + 1]]); if (n > 1 && chance(0.2)) prs.push([ps[0], ps[3]]); const c = make("match", ps, hs, e, { teams: TEAMS, pairings: prs.map(([a, b]) => ({ a: a.key, b: b.key })) } as Partial<Game>);
    const want = prs.map(([a, b]) => R.singles(c.g, a, b)); same(c, "match", gameMatches(c.game, c.players).map((m) => appSays(m.status)), want); cup(c, want.map((o) => ({ o, aTeam: flip ? "B" : "A" })));
  },
  "four-ball": () => {
    const hs = course(), e = done(), both = chance(0.25), short = chance(0.15), ps = rounds(hs, short ? 3 : 4, { ended: e }), flip = chance(0.3); sides(ps, flip); drop(ps, hs); const a = [ps[0], ...(ps.length > 2 ? [ps[2]] : [])], b = [ps[1], ...(ps[3] ? [ps[3]] : [])]; if (short) note("two against one");
    const c = make("fourball", ps, hs, e, { team_score_mode: both ? "aggregate" : "best_ball", teams: TEAMS, foursomes: [{ id: "f", name: "f", a: a.map((p) => p.key), b: b.map((p) => p.key) }] } as Partial<Game>), o = R.fourBall(c.g, a, b, both);
    same(c, "match", gameMatches(c.game, c.players).map((m) => appSays(m.status)), [o]); cup(c, [{ o, aTeam: flip ? "B" : "A" }]);
  },
  "trifecta": () => {
    const hs = course(), e = done(), short = chance(0.2), cross = chance(0.4), ps = rounds(hs, short ? 3 : 4, { ended: e }), flip = chance(0.3); sides(ps, flip); drop(ps, hs); const a = [ps[0], ps[2]], b = [ps[1], ...(ps[3] ? [ps[3]] : [])]; if (short) note("two against one");
    const c = make("trifecta", ps, hs, e, { team_score_mode: "best_ball", teams: TEAMS, foursomes: [{ id: "f", name: "f", a: a.map((p) => p.key), b: b.map((p) => p.key), swap: cross }] } as Partial<Game>), o = R.trifecta(c.g, a, b, false, cross);
    same(c, "three contests", gameMatches(c.game, c.players).map((m) => appSays(m.status)), o); cup(c, o.map((x) => ({ o: x, aTeam: flip ? "B" : "A" })));
  },
  "alternate shot": () => {
    const hs = course(), e = done(), ps = rounds(hs, 4, { ended: e }); sides(ps); ps[2].scores = ps[0].scores; ps[3].scores = ps[1].scores; /* one ball: the app writes it on both partners' rows */ const pct = pick([50, 50, 50, 40, 60, 100]), c = make("alt_shot", ps, hs, e, { teams: TEAMS, foursomes: [{ id: "f", name: "f", a: ["u1", "u3"], b: ["u2", "u4"] }] } as Partial<Game>, pct);
    const rows = (["a", "b"] as const).flatMap((side, k) => ps[k].scores.map((x, i) => ({ foursome_id: "f", side, hole_index: i, strokes: x })).filter((r) => r.strokes != null)), o = R.alternateShot(c.g, [ps[0], ps[2]], [ps[1], ps[3]], ps[0].scores, ps[1].scores);
    same(c, "match", gameMatches(c.game, c.players, rows as never).map((m) => appSays(m.status)), [o]); cup(c, [{ o, aTeam: "A" }], rows);
  },
  "scramble": () => {
    const hs = course(), e = done(), size = int(2, 4), vs = chance(0.6), n = vs ? 2 * int(1, 2) : int(2, 4), apart = vs && chance(0.5), own = chance(0.2) ? Array.from({ length: size }, () => int(0, 50)) : null, agreed = !own && chance(0.2); if (apart) note("opponents in different groups");
    const ps = rounds(hs, size * n, { ended: e, sameStart: false, groupsOf: (i) => { const t = Math.floor(i / size); return !vs || apart ? t + 1 : Math.floor(t / 2) + 1; } }), team = (t: number) => ps.slice(t * size, (t + 1) * size); ps.forEach((p, i) => { p.team = vs ? (Math.floor(i / size) % 2 ? "B" : "A") : null; });
    const typed = Array.from({ length: n }, () => int(-3, 20)), fs = vs ? Array.from({ length: n / 2 }, (_, m) => ({ id: `m${m}`, name: `Match ${m + 1}`, a: team(2 * m).map((p) => p.key), b: team(2 * m + 1).map((p) => p.key), ...(agreed ? { a_hcp: typed[2 * m], b_hcp: typed[2 * m + 1] } : {}) })) : Array.from({ length: n }, (_, t) => ({ id: `m${t}`, name: `Team ${t + 1}`, a: team(t).map((p) => p.key), b: [], ...(agreed ? { a_hcp: typed[t] } : {}) }));
    const c = make("scramble", ps, hs, e, { scramble_mode: vs ? "match" : "field", scramble_team_size: size, scramble_handicap: agreed ? "agreed" : "usga", scramble_allowance: own ? { [size]: own } : null, teams: vs ? TEAMS : null, foursomes: fs } as unknown as Partial<Game>, 100);
    const ball = (t: number) => team(t)[0].scores, hc = Array.from({ length: n }, (_, t) => (agreed ? typed[t] : R.scrambleHcp(c.g, team(t), own))), rows = Array.from({ length: n }, (_, t) => ball(t).map((x, i) => ({ foursome_id: vs ? `m${Math.floor(t / 2)}` : `m${t}`, side: vs && t % 2 ? "b" : "a", hole_index: i, strokes: x })).filter((r) => r.strokes != null)).flat();
    const r = scrambleResults(c.game, c.players, rows as never); same(c, "team handicaps", r.teams.map((t) => t.handicap), hc);
    const card = hc.map((h, t) => { const v = R.nets({ scores: ball(t) }, R.shots(hs, h)); return { thru: v.filter((x) => x != null).length, net: v.reduce<number>((s, x, i) => s + (x == null ? 0 : x - hs[i].par), 0) }; });
    r.teams.forEach((t, i) => { const row = r.board.find((b) => b.key === t.key)!; same(c, "leaderboard", card[i].thru ? [row.thru, row.netToPar, row.rank] : [row.thru], card[i].thru ? [card[i].thru, card[i].net, 1 + card.filter((x) => x.thru && x.net < card[i].net).length] : [0]); });
    if (vs) { const o = fs.map((_, m) => R.scrambleMatch(c.g, team(2 * m), team(2 * m + 1), ball(2 * m), ball(2 * m + 1), hc[2 * m], hc[2 * m + 1])); same(c, "match", gameMatches(c.game, c.players, rows as never).map((m) => appSays(m.status)), o); cup(c, o.map((x) => ({ o: x, aTeam: "A" })), rows); }
  },
  "colosseum": () => {
    const hs = course(), e = done(), two = chance(0.5), ps = rounds(hs, int(3, 8), { ended: e, groupsOf: (i) => Math.floor(i / 4) + 1 }); if (two) sides(ps); drop(ps, hs); if (ps.length > 4) note("opponents in different groups"); const c = make("colosseum", ps, hs, e, { teams: two ? TEAMS : null } as Partial<Game>);
    const on = ps.filter((p) => !p.out || p.scores.some((x) => x != null)), ms: { a: string; b: string; o: Outcome; aTeam: "A" | "B" }[] = []; on.forEach((a, i) => on.slice(i + 1).forEach((b) => { if (!two || a.team !== b.team) ms.push({ a: a.key, b: b.key, o: R.colosseumMatch(c.g, a, b), aTeam: a.team ?? "A" }); }));
    same(c, "matches", gameMatches(c.game, c.players).map((m) => appSays(m.status)), ms.map((m) => m.o));
    const t = R.table(on.map((p) => p.key), ms), s = colosseumStandings(c.game as never, c.players as never); t.forEach((r) => { const x = s.rows.find((q) => q.key === r.key)!; same(c, "table", [x.points, x.holes, x.rank], [r.pts, r.holes, r.place]); });
    if (two) cup(c, ms);
  },
  "lowdown": () => {
    const hs = course(), e = done(), two = chance(0.5), n = two ? 2 : int(2, 4), sizes = Array.from({ length: n }, () => int(2, 4)); if (chance(0.5)) sizes.fill(sizes[0]); const count = int(1, Math.min(...sizes)), rot = chance(0.8), apart = chance(0.4), of = sizes.flatMap((s, t) => Array(s).fill(t) as number[]);
    const ps = rounds(hs, of.length, { ended: e, groupsOf: (i) => (apart ? of[i] + 1 : 1) }), team = (t: number) => ps.filter((_, i) => of[i] === t); ps.forEach((p, i) => { p.team = two ? (of[i] ? "B" : "A") : null; }); drop(ps, hs); if (new Set(sizes).size > 1) note("uneven teams");
    const fs = two ? [{ id: "m", name: "Match 1", a: team(0).map((p) => p.key), b: team(1).map((p) => p.key) }] : sizes.map((_, t) => ({ id: `t${t}`, name: `Team ${t + 1}`, a: team(t).map((p) => p.key), b: [] }));
    const c = make("lowdown", ps, hs, e, { lowdown_count: count, lowdown_mode: two ? "match" : "stroke", lowdown_rotation: rot, teams: two ? TEAMS : null, foursomes: fs } as unknown as Partial<Game>);
    const live = sizes.map((_, t) => team(t).filter((p) => !p.out || p.scores.some((x) => x != null)).length).filter((x) => x > 0), pool = Math.min(...live), rotate = rot && new Set(live).size > 1, w = sizes.map((_, t) => R.lowdownTeam(c.g, team(t), count, pool, rotate)), cards = lowdownCards(c.game as never, c.players as never);
    same(c, "team scores", cards.map((x) => [x.thru, x.toPar]), w.map((x) => [x.thru, x.toPar]));
    if (two) { const o = R.lowdownMatch(c.g, team(0), team(1), w[0].value, w[1].value); same(c, "match", gameMatches(c.game, c.players).map((m) => appSays(m.status)), [o]); cup(c, [{ o, aTeam: "A" }]); }
    else { const b = lowdownLeaderboard(cards); w.forEach((x, t) => { if (x.thru) same(c, "place", b.find((r) => r.key === cards[t].key)!.rank, 1 + w.filter((y) => y.thru && y.toPar < x.toPar).length); }); }
  },
};

// ── 212.217: after the games. Each is as slow as a season, so fewer of them ──
const least = <T,>(xs: T[], f: (x: T) => number) => (xs.length ? Math.min(...xs.map(f)) : null);
Object.assign(FORMATS, {
  "sixes and nines": () => {
    const hs = course(), e = done(), stroke = chance(0.5), scheme = pick(["sixes", "nines"] as const), ps = rounds(hs, int(2, 8), { ended: e, groupsOf: (i) => Math.floor(i / 4) + 1 }), c = make(stroke ? "stroke" : "stableford", ps, hs, e, { leg_config: { scheme } } as unknown as Partial<Game>);
    const ranges = segRanges(indivSegScheme(c.game, false), hs.length), app = segLeadersFor(c.players.map((p) => ({ p, seg: segValues(p, c.game, ranges) })), c.game, ranges), ref = R.stretches(c.g, ps, scheme === "sixes" ? 6 : 9, stroke);
    same(c, "who leads each stretch", app.map((x) => [x.who, x.complete]), ref.map((x) => [x.won.map((k) => ps.find((p) => p.key === k)!.name), x.done]));
    if (scheme === "sixes" && hs.length === 18) same(c, "the sixes of a money game", segLeadersFrom(c.players.map((p) => ({ p, seg: segOf(p, c.game) })), c.game).map((x) => [x.who, x.complete]), app.map((x) => [x.who, x.complete]));
  },
  "a match, hole by hole": () => {
    const hs = course(), e = done(), ps = rounds(hs, 2, { ended: e }); sides(ps); const c = make("match", ps, hs, e, { pairings: [{ a: "u1", b: "u2" }] } as unknown as Partial<Game>), hc = ps.map((p) => R.playing(p, c.g.par, hs.length, c.g.pct)), low = Math.min(...hc), got = hc.map((h) => R.shots(hs, h - low));
    const h = headToHead(matchHoles(c.game, c.players, ["u1", "u2"]) as never, { name: "a", gross: ps[0].scores, strokes: got[0] }, { name: "b", gross: ps[1].scores, strokes: got[1] }), o = R.singles(c.g, ps[0], ps[1]); same(c, "the result", appSays(h.status), o);
    const n = ps.map((p, i) => R.nets(p, got[i])), ord = R.order(hs, ps[0].start), reach = R.gotTo(c.g, ps, ord), any = ps.every((p) => p.scores.some((x) => x != null)); let up = 0, at = 0; const line = hs.map(() => null as number | null);
    for (const i of ord) { if (o.decided && at === o.thru) break; const [x, y] = [n[0][i], n[1][i]]; if ((x == null || y == null) && !(e && reach[i] && any)) continue; up += x == null ? (y == null ? 0 : -1) : y == null || x < y ? 1 : x > y ? -1 : 0; at++; line[i] = up; }
    if (!o.none) same(c, "the running state on every hole", h.rows.map((r) => r.lead), line); same(c, "the nets on every hole", h.rows.map((r) => [r.aNet, r.bNet]), hs.map((_, i) => [n[0][i], n[1][i]]));
    if (!o.decided && !o.none) { const left = hs.length - o.thru, wins = (d: number) => { for (let w = 0; ; w++) if (d + w - (left - w) > 0) return w; }; same(c, "needed to win", [h.needed.aWins, h.needed.bWins], [wins(o.lead), wins(-o.lead)]); }
  },
  "season standings": () => {
    const list: Game[] = [], by: Record<string, Player[]> = {}, want = new Map<string, { games: number; wins: number; top3: number; w: number; l: number; h: number; pts: number; n: number; gross: number[]; net: number[]; b: number; e: number; seg: number }>(); let last!: Ctx; const twins = chance(0.3);
    const of = (k: string) => { if (!want.has(k)) want.set(k, { games: 0, wins: 0, top3: 0, w: 0, l: 0, h: 0, pts: 0, n: 0, gross: [], net: [], b: 0, e: 0, seg: 0 }); return want.get(k)!; };
    for (let k = 0, N = int(3, 12); k < N; k++) {
      const type = pick(["stableford", "stroke", "fourball", "trifecta", "skins"]), team = type === "fourball" || type === "trifecta", hs = course(), e = chance(0.9), ps = rounds(hs, team ? 4 : int(2, 8), { ended: e, blanks: chance(0.2) }); if (team) sides(ps); drop(ps, hs); if (twins && ps[1]) ps[1].name = ps[0].name;
      const scheme = pick(["sixes", "nines", "none"]), c = make(type, ps, hs, e, { ...(team ? { team_score_mode: "best_ball", teams: TEAMS, foursomes: [{ id: "f", name: "f", a: ["u1", "u3"], b: ["u2", "u4"] }] } : { leg_config: { scheme } }) } as unknown as Partial<Game>); last = c;
      const id = `g${k}`; list.push({ ...c.game, id }); by[id] = c.players; if (!e || type === "skins") continue;
      const fin = ps.filter((p) => !p.out && p.scores.every((x) => x != null && x > 0)); if (!fin.length) continue; const full = { ...c.g, pct: 100 };
      for (const p of fin) { const r = of(p.key), g = p.scores.reduce<number>((s, x) => s + x!, 0), n = R.ownNets(full, p); r.games++; n.forEach((x, i) => { const d = x! - hs[i].par; if (d <= -2) r.e++; else if (d === -1) r.b++; });
        if (hs.length === 18) { r.gross.push(g); r.net.push(g - R.playing(p, c.g.par, 18, 100)); r.pts += R.stableford(full, p); r.n++; } }
      if (!team) { const v = new Map(fin.map((p) => [p.key, type === "stroke" ? R.ownNets(c.g, p).reduce<number>((s, x) => s + x!, 0) : -R.stableford(c.g, p)]));
        for (const p of fin) { const place = 1 + fin.filter((q) => v.get(q.key)! < v.get(p.key)!).length; if (place === 1) of(p.key).wins++; if (place <= 3 && fin.length >= 5) of(p.key).top3++; }
        if (scheme !== "none") for (const s of R.stretches(c.g, fin, scheme === "sixes" ? 6 : 9, type === "stroke")) if (s.done) s.won.forEach((w) => of(w).seg++); }
      else { const A = [ps[0], ps[2]], B = [ps[1], ps[3]], ms: [RP[], RP[], Outcome][] = type === "fourball" ? [[A, B, R.fourBall(c.g, A, B, false)]] : R.trifecta(c.g, A, B, false, false).map((o, i) => [i < 2 ? [A[i]] : A, i < 2 ? [B[i]] : B, o]);
        for (const [a, b, o] of ms) if (o.decided) for (const [side, d] of [[a, o.lead], [b, -o.lead]] as const) for (const p of side) { const r = of(p.key); if (d > 0) { r.w++; r.wins++; } else if (d < 0) r.l++; else r.h++; } }
    }
    if (!last) return; const app = new Map(seasonStandings(list, by).map((r) => [r.userId, r]));
    same(last, "who is in it", [...app.keys()].sort(), [...want.keys()].sort());
    for (const [k, w] of want) { const r = app.get(k); if (!r) continue; same(last, "games, wins, top-3s", [r.games, r.wins, r.top3], [w.games, w.wins, w.top3]); same(last, "match record", [r.matchW, r.matchL, r.matchH], [w.w, w.l, w.h]); same(last, "net birdies and eagles", [r.birdies, r.eagles], [w.b, w.e]);
      same(last, "segments won", r.segments, w.seg); same(last, "best gross and net", [r.bestGross, r.bestNet], [least(w.gross, (x) => x), least(w.net, (x) => x)]); same(last, "average points", r.avgPts, w.games >= 5 && w.n ? Math.round((w.pts / w.n) * 10) / 10 : null); }
  },
  "personal bests and the index": () => {
    const hs = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), c = make("stableford", rounds(hs, 1, { ended: true, whole: true }), hs, true), N = int(1, 26), rs: Round[] = [], cards: { id: string; day: number; hs: H[]; s: number[]; ch: number; diff: number; putts: number[] | null }[] = [];
    const days = shuffle(Array.from({ length: 60 }, (_, i) => i)); for (let k = 0; k < N; k++) {
      const all = Array.from({ length: 18 }, (_, i) => i + 1), sis = shuffle(all), h = all.map((n, i) => ({ n, par: pick([3, 4, 4, 5]), si: sis[i] })), par = h.reduce((s, x) => s + x.par, 0), nine = chance(0.15), idx10 = int(-20, 360), slope = int(95, 150), rating10 = nine ? int(330, 385) : par * 10 + int(-40, 40), on = nine ? (chance(0.5) ? h.slice(0, 9) : h.slice(9)) : h;
      const p = { idx10, slope, rating10, manual: null } as RP, ch = nine ? int(-1, 20) : R.playing(p, par, 18, 100), s = on.map((x) => Math.max(1, x.par + Math.round(ch / (nine ? 9 : 18)) + pick([-1, 0, 0, 1, 1, 2, 5]))), putts = chance(0.6) ? on.map(() => int(0, 3)) : null, day = days[k], got = R.shots(on, ch);
      const adj = s.reduce((t, x, i) => t + Math.min(x, on[i].par + 2 + got[i]), 0), diff = (1130 * (adj * 10 - rating10)) / (slope * 100) + (nine ? Math.max(0, (idx10 + 30) / 20) : 0), id = `r${k}`;
      cards.push({ id, day, hs: on, s, ch, diff, putts }); rs.push(prepareRound({ id, status: "final", course: "X", tee_name: "Blue", played_at: new Date(Date.UTC(2026, 5, 1 + day)).toISOString().slice(0, 10), rating: rating10 / 10, slope, course_par: nine ? on.reduce((t, x) => t + x.par, 0) : par, handicap_index: idx10 / 10, course_handicap: ch, course_handicap_source: "manual", gross_score: null, holes: on.map((x, i) => ({ hole_number: x.n, par: x.par, stroke_index: x.si, strokes: s[i], putts: putts?.[i] ?? null, fairway: null, penalties: null, sand: null })) } as unknown as Round)); }
    const pb = Object.fromEntries(personalBests(rs, new Date(Date.UTC(2026, 11, 1))).bests.map((b) => [b.key, b.value])), full = cards.filter((x) => x.s.length === 18), sum = (x: number[]) => x.reduce((a, b) => a + b, 0), most = <T,>(xs: T[], f: (x: T) => number, floor: number) => { const v = xs.map(f).filter((x) => x >= floor); return v.length ? Math.max(...v) : null; };
    const w = { gross: least(full, (x) => sum(x.s)), net: least(full, (x) => sum(x.s) - x.ch), points: most(full, (x) => x.s.reduce((t, v, i) => t + Math.max(0, x.hs[i].par + 2 - (v - R.shots(x.hs, x.ch)[i])), 0), 1), birdies: most(full, (x) => x.s.filter((v, i) => v < x.hs[i].par).length, 1),
      nine: least(cards.flatMap((x) => (x.s.length === 18 ? [sum(x.s.slice(0, 9)), sum(x.s.slice(9))] : [sum(x.s)])), (x) => x), putts: least(full.filter((x) => x.putts && sum(x.putts) > 0), (x) => sum(x.putts!)), streak: most(full, (x) => Math.max(...x.s.map((v, i) => v <= x.hs[i].par ? 1 : 0).join("").split("0").map((q) => q.length)), 3) };
    same(c, "personal bests", Object.fromEntries(Object.keys(w).map((k) => [k, pb[k] ?? null])), w);
    const order = [...cards].sort((a, b) => b.day - a.day), near = (x: number) => Math.round(x * 1e6); same(c, "differentials", order.filter((x) => !(Math.abs((roundDifferential(rs.find((r) => r.id === x.id)!) ?? NaN) * 10 - R.diff10(near(x.diff))) < 1e-6)).length, 0);
    const app = runningHandicap(rs), ref = R.indexFrom(order.map((x) => near(x.diff))); same(c, "the index", app.index == null ? null : [Math.round(app.index * 10), app.used], ref && [ref.index10, ref.best]);
  },
});
const SLOW = new Set(["season standings", "personal bests and the index"]);
for (const [name, play] of Object.entries(FORMATS)) { if (ONLY && !name.includes(ONLY)) continue; const g0 = games, c0 = compared, w0 = wrong; for (let i = 0; i < (SLOW.has(name) ? Math.ceil(PER / 12) : PER); i++) play(); console.log(`  ${name}: ${(games - g0).toLocaleString("en-US")} games, ${(compared - c0).toLocaleString("en-US")} results compared, ${wrong - w0} different`); }
console.log(`  among them: ${[...seen].map(([k, n]) => `${k} ${n.toLocaleString("en-US")}`).join(", ")}`);
if (shown.length) console.log(shown.join("\n"));
if (kinds.size) console.log([...kinds].map(([k, n]) => `  ${k}: ${n}`).join("\n"));
console.log(`the referee against the app: ${games.toLocaleString("en-US")} games, ${(compared - wrong).toLocaleString("en-US")} passed, ${wrong} failed`);
process.exit(wrong ? 1 : 0);
