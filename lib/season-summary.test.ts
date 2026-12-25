function eq(a: unknown, b: unknown, m: string) { if (a !== b) throw new Error(`${m}: expected ${String(b)}, got ${String(a)}`); }
import { buildSeasonSummary } from "./season-summary";
import { runningHandicap, handicapRounds, type Round } from "./golf";
import { prepareRounds } from "./round-prep";
// 20 identical rounds with one triple-bogey hole on SI 1. A 19-handicap receives a stroke there, so
// net double bogey caps it at par+3, not par+2. Without stroke allocation the season builder capped
// it lower and understated the index (real data: 11.9 against the Dashboard's 12.8, 2026-10-13).
const pars = [4,4,3,5,4,3,4,5,4, 4,3,5,4,4,3,4,5,4];
const mk = (i: number): Round => ({ id: `r${i}`, course: "Test CC", tee_name: "Blue", rating: 72, slope: 130, course_par: 72, handicap_index: 16, course_handicap: 19,
  played_at: `2026-${String(4 + Math.floor(i / 4)).padStart(2, "0")}-${String(1 + (i % 4) * 7).padStart(2, "0")}`, status: "final",
  holes: pars.map((par, h) => ({ hole_number: h + 1, par, stroke_index: h + 1, strokes: h === 0 ? par + 3 : par + 1, putts: 2, fairway: null, penalties: 0 })) });
const rounds = Array.from({ length: 20 }, (_, i) => mk(i));
const s = buildSeasonSummary({ year: 2026, name: "T", rounds });
const idx = (s.cards.find((c) => c.kind === "index") as any).end;
eq(idx, runningHandicap(handicapRounds(prepareRounds(rounds))).index, "season index equals the Dashboard computation");
eq(idx !== runningHandicap(handicapRounds(rounds)).index, true, "and differs from the unallocated computation (the bug)");
eq(s.cards.some((c) => (c as any).kind === "money"), false, "no money card");
// 212.151 (owner, Dec 13): rounds entered as a gross score only weren't "played" in BNN — the headline says how many were
// scored hole by hole; BNN's calculated index is shown beside GHIN's; no "index after it" before BNN's index is established.
{
  const scoreOnly = (i: number): Round => ({ ...mk(i), id: `g${i}`, holes: [], gross_score: 92, played_at: `2026-11-0${i + 1}` } as Round);
  const s2 = buildSeasonSummary({ year: 2026, name: "T", rounds: [...rounds, scoreOnly(0), scoreOnly(1)], ghinIndex: 14.6 });
  const head = s2.cards.find((c) => c.kind === "headline") as any;
  eq(head.rounds, 22, "every round counts as played");
  eq(head.scoredInBnn, 20, "20 of them scored hole by hole in BNN");
  const ix = s2.cards.find((c) => c.kind === "index") as any;
  eq(ix.ghin, 14.6, "the GHIN index is on the index card");
  eq(s2.share.ghin, 14.6, "and on the share card");
  const early = buildSeasonSummary({ year: 2026, name: "T", rounds: rounds.slice(0, 10) });
  eq((early.cards.find((c) => c.kind === "best") as any).indexAfter, null, "no 'index after it' while BNN's index is still building");
  eq((early.cards.find((c) => c.kind === "index") as any).ghin, null, "no GHIN entered: none shown");
  eq((s.cards.find((c) => c.kind === "headline") as any).scoredInBnn, 20, "all hole by hole: scored in BNN = rounds");
}
// 212.171 (owner, Dec 25): every figure keeps the rounds behind it
{
  const hd = s.cards.find((c) => c.kind === "headline") as any;
  eq(hd.drills.rounds.roundIds.length, 20, "headline rounds drill: every season round");
  eq(hd.drills.courses.courses[0].course, "Test CC", "courses drill groups by course");
  eq(hd.drills.courses.courses[0].roundIds.length, 20, "…with the rounds at it");
  const ix = s.cards.find((c) => c.kind === "index") as any;
  eq(ix.diffs.every((d: any) => typeof d.roundId === "string"), true, "every differential carries its round");
  eq(ix.drills.diffs.roundIds.length, 20, "diffs drill: every round with a differential");
  const best = s.cards.find((c) => c.kind === "best") as any;
  eq(typeof best.roundId, "string", "best day carries its round");
  const bd = s.cards.find((c) => c.kind === "badges") as any;
  eq(bd.earned.every((b: any) => typeof b.roundId === "string"), true, "every badge names the round that earned it");
  // clubs with ids get a rounds drill from the rounds' group_id; matches with gameIds get a games drill
  const clubRounds = rounds.map((r, i) => ({ ...r, group_id: i % 2 ? "g1" : "g2" } as Round));
  const s3 = buildSeasonSummary({ year: 2026, name: "T", rounds: clubRounds, clubs: [{ id: "g1", name: "A", totalRounds: 50, members: 9, myRounds: 10, myRank: 1 }, { name: "B (no id)", totalRounds: 5, members: 3, myRounds: 1, myRank: null }],
    matches: [{ opponent: "X", result: "won", played_at: "2026-05-01", gameId: "game1" }, { opponent: "X", result: "lost", played_at: "2026-06-01", gameId: "game2" }, { opponent: "Y", result: "halved", played_at: "2026-07-01" }],
    playedWithMost: { name: "X", rounds: 2, gameIds: ["game1", "game2"] } });
  const cl = s3.cards.find((c) => c.kind === "club") as any;
  eq(cl.clubs[0].drill.roundIds.length, 10, "club rounds drill: the rounds with that group_id");
  // 212.172: a game round counts for the GAME's club; a solo round filed here is "on your own"
  const mixed = rounds.map((r, i) => ({ ...r, group_id: i % 2 ? "g1" : "g2", game_id: i < 4 ? `gm${i}` : null } as Round));
  const s4 = buildSeasonSummary({ year: 2026, name: "T", rounds: mixed, clubs: [{ id: "g1", name: "A", totalRounds: 50, members: 9, myRounds: 10, myRank: 1 }], gameClubs: { gm0: "g1", gm1: "g1", gm2: "g1", gm3: "g2" } });
  const c4 = (s4.cards.find((c) => c.kind === "club") as any).clubs[0];
  eq(c4.gameRounds, 3, "three of the four game rounds were in club A's games (one was filed under A but played in a B game → not counted for A)");
  eq(c4.soloRounds, 8, "solo rounds filed under A: the odd-indexed rounds without a game (i=5,7,…,19)");
  eq(c4.gameDrill.roundIds.length, 3, "game drill lists those three"); eq(c4.soloDrill.roundIds.length, 8, "solo drill lists those eight");
  eq(cl.clubs[1].drill, undefined, "a club without an id has no drill");
  eq(cl.playedWithMost.drill.games.length, 2, "played-with-most drill: the games together");
  const h2h = s3.cards.find((c) => c.kind === "headToHead") as any;
  eq(h2h.drills.won.games.length, 1, "won drill: the game"); eq(h2h.drills.halved.games.length, 0, "a match without a gameId is not in the drill");
  eq(h2h.drills.rival.games.length, 2, "rival drill: both matches");
  const short = buildSeasonSummary({ year: 2026, name: "T", rounds: rounds.slice(0, 3) }).cards[0] as any;
  eq(short.kind === "short" && short.drill.roundIds.length, 3, "a short season's rounds are still behind the number");
}
console.log("season-summary tests passed");
