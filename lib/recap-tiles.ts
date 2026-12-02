/**
 * 212.143 (owner, Dec 2: "in the case of an odd number of tiles, or if the tile itself has a lot of data, it should be on
 * its own row rather than take up a lot of vertical space"): which recap tiles take a full row. A "heavy" tile — several
 * names (a tie: "Raj · Dev · Sam"), a pair ("A & B"), or a long line — spans the row wherever it falls; the short tiles
 * pair up two across around it (the grid packs densely, so no gap is left); an odd short one out spans the row too.
 */
export type TileLike = { who: string; what: string; label?: string };
export const HEAVY_CHARS = 28;
export const isHeavyTile = (t: TileLike) => /\s·\s|\s&\s/.test(t.who) || t.who.length + t.what.length > HEAVY_CHARS;
/** 1 = half the row, 2 = the whole row — in the tiles' own order (the grid places them, densely packed). */
export function tileSpans(tiles: TileLike[]): (1 | 2)[] {
  const spans: (1 | 2)[] = tiles.map((t) => (isHeavyTile(t) ? 2 : 1));
  const shorts = spans.map((s, i) => (s === 1 ? i : -1)).filter((i) => i >= 0);
  if (shorts.length % 2 === 1) spans[shorts[shorts.length - 1]] = 2;
  return spans;
}
/** Two "top 3" boxes side by side only when every name is short and there's no tie at the cut (more than 3 rows). */
export function topThreeSideBySide(boxes: { names: string[] }[], maxName = 16): boolean {
  return boxes.every((b) => b.names.length <= 3 && b.names.every((n) => n.length <= maxName));
}

/** 212.143 (cold review): the rows themselves — the app and the email lay tiles out identically. A heavy tile is a row of
 *  its own where it falls; short tiles pair in order (a short one waiting for its partner lets a heavy tile go ahead);
 *  a short one left over at the end takes a row. Each row is a list of tile indexes (1 = full width, 2 = halves). */
export function tileRows(tiles: TileLike[]): number[][] {
  const rows: number[][] = [];
  let pending: number | null = null;
  tiles.forEach((t, i) => {
    if (isHeavyTile(t)) rows.push([i]);
    else if (pending != null) { rows.push([pending, i]); pending = null; }
    else pending = i;
  });
  if (pending != null) rows.push([pending]);
  return rows;
}
