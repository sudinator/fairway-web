import type { Player, Game } from "./game-types";

export type FinishGap = { name: string; noScores: boolean; missScores: number[]; missPutts: number[]; missFw: number[] };

// Format a list of hole numbers for the "you're still missing X" prompt; collapse past 8.
export function finishListFmt(a: number[]): string {
  return a.length > 8 ? `${a.length} holes` : a.join(", ");
}

// For each player in scope, what's still MISSING before finishing: no scores at all, holes without a
// score, and — only if the group tracks putts/fairways — putts on played holes and fairways on played
// par-4+ holes. No-shows are skipped. Pure given the players + the course's holes_meta.
export function computeFinishGaps(scope: Player[], holesMeta: Game["holes_meta"]): FinishGap[] {
  const meta = holesMeta || [];
  const out: FinishGap[] = [];
  for (const pl of scope) {
    if (pl.no_show || pl.plays_along) continue;
    const sc = pl.scores || []; const pu = pl.putts || []; const fw = pl.fairways || [];
    const cells = meta.map((m, i) => ({ i, par: m.par, n: m.n, s: sc[i] }));
    const entered = cells.filter((c) => c.s != null && (c.s as number) > 0);
    if (entered.length === 0) { out.push({ name: pl.display_name, noScores: true, missScores: [], missPutts: [], missFw: [] }); continue; }
    const missScores = cells.filter((c) => c.s == null || (c.s as number) <= 0).map((c) => c.n);
    const tracks = pu.some((v) => v != null) || fw.some((v) => v != null);
    const missPutts = tracks ? entered.filter((c) => pu[c.i] == null).map((c) => c.n) : [];
    const missFw = tracks ? entered.filter((c) => c.par >= 4 && fw[c.i] == null).map((c) => c.n) : [];
    if (missScores.length || missPutts.length || missFw.length) out.push({ name: pl.display_name, noScores: false, missScores, missPutts, missFw });
  }
  return out;
}

/** 212.143 (owner, Dec 2): what ending the game does to a hole that's still missing a score — said before it happens.
 *  Match play: the side without a score loses the hole (halved if neither side has one); the Lowdown's leaderboard:
 *  the team counts its best N from those who scored; everything else: the hole simply doesn't count. */
export function missingScoreEffect(game: { game_type: string; scramble_mode?: string | null; lowdown_mode?: string | null; lowdown_count?: number | null; teams?: unknown; foursomes?: unknown; pairings?: unknown }): string {
  const t = game.game_type;
  const cup = Array.isArray(game.teams) && (game.teams as unknown[]).length === 2;
  const lowdownMatch = t === "lowdown" && (cup || game.lowdown_mode === "match");
  const skinsMatch = t === "skins" && ((Array.isArray(game.pairings) && (game.pairings as unknown[]).length > 0) || (Array.isArray(game.foursomes) && (game.foursomes as unknown[]).length > 0));
  const match = t === "match" || t === "fourball" || t === "alt_shot" || t === "trifecta" || t === "colosseum" || lowdownMatch || skinsMatch || (t === "scramble" && game.scramble_mode === "match");
  if (match) return "A score missing before the last hole played loses that hole for the side without one (halved if neither side has a score). A match with 9 or more holes played counts as it stands; with fewer there's no result.";
  if (t === "lowdown") { const n = Number(game.lowdown_count) || 2; return `If the game ends with a score still missing, the team counts its best ${n === 1 ? "score" : `${n} scores`} from those who scored that hole; a hole with too few scores doesn't count.`; }
  return "If the game ends with a score still missing, that hole doesn't count.";
}

/** "10–18", "4, 7 and 12–14" (212.206): runs of holes, so a long list stays one line. */
export function holeRanges(holes: number[]): string {
  const h = [...new Set(holes)].sort((a, b) => a - b), runs: string[] = [];
  for (let i = 0; i < h.length;) { let j = i; while (j + 1 < h.length && h[j + 1] === h[j] + 1) j++; if (j - i >= 2) runs.push(`${h[i]}–${h[j]}`); else for (let k = i; k <= j; k++) runs.push(String(h[k])); i = j + 1; }
  return runs.length < 2 ? runs.join("") : `${runs.slice(0, -1).join(", ")} and ${runs[runs.length - 1]}`;
}
/** 212.206 (owner, mockup 4): players missing the same things share one row — twelve players used to be twelve rows. No scores last. */
export function groupFinishGaps(gaps: FinishGap[]): { names: string[]; text: string; noScores: boolean }[] {
  const by = new Map<string, { names: string[]; text: string; noScores: boolean }>();
  for (const g of gaps) {
    const text = g.noScores ? "no scores entered" : [g.missScores.length ? `scores on ${holeRanges(g.missScores)}` : null, g.missPutts.length ? `putts on ${holeRanges(g.missPutts)}` : null, g.missFw.length ? `fairways on ${holeRanges(g.missFw)}` : null].filter(Boolean).join(" · ");
    const row = by.get(text) || { names: [], text, noScores: g.noScores }; row.names.push(g.name); by.set(text, row);
  }
  return [...by.values()].sort((a, b) => Number(a.noScores) - Number(b.noScores));
}

/** 212.214 (owner, mockup 2): what an early end does to each player's index. Empty when nobody is short of a score, or when the format has one ball a side
 *  (migration 0271 posts no rounds for those). Players in different positions are named. */
export function indexEffect(gaps: FinishGap[], holeCount: number, gameType: string): string[] {
  if (gameType === "alt_shot" || gameType === "scramble") return [];
  const short = gaps.filter((g) => !g.noScores && g.missScores.length), at = (g: FinishGap) => holeCount - g.missScores.length;
  const same = (l: FinishGap[]) => new Set(l.map((g) => g.missScores.join())).size === 1;
  const typical = short.filter((g) => at(g) >= 10), oneNine = (g: FinishGap) => holeCount < 18 || g.missScores.every((h) => h <= 9) || g.missScores.every((h) => h >= 10);
  const nine = short.filter((g) => at(g) === 9 && oneNine(g)), mixed = short.filter((g) => at(g) === 9 && !oneNine(g)), few = short.filter((g) => at(g) < 9);
  const rows: [FinishGap[], string][] = [
    [typical, `${typical.length && same(typical) ? `Hole${typical[0].missScores.length === 1 ? "" : "s"} ${holeRanges(typical[0].missScores)} count${typical[0].missScores.length === 1 ? "s" : ""}` : "Holes without a score count"} as a typical finish: 3 strokes worse than their handicap over 18 holes, or a sixth of a stroke a hole.`],
    [nine, "Nine holes count as a nine-hole round."],
    [mixed, "Nine holes count toward an index only when they're the front nine or the back nine."],
    [few, "Fewer than 9 holes don't count toward an index."],
  ];
  const used = rows.filter(([l]) => l.length);
  return used.map(([l, t]) => (used.length > 1 ? `${l.map((g) => g.name).join(", ")}: ${t}` : t));
}
