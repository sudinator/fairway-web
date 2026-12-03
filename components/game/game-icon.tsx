"use client";
/**
 * 212.147 — THE GAME ICONS (owner, Dec 3 2026: "these are the new icons"). One gold-line family drawn by the app, so it
 * looks the same on every phone (an emoji is drawn by each phone's own set). The drawings are copied exactly from the
 * project doc specs/game-icons.md (212.147: the "v" and "+2" redrawn as strokes rather than tiny text, so they stay
 * legible at list size and inside the 11px font floor), with the gold replaced by currentColor so a caller can show an unselected game in
 * sage. Used on the game's header bar, the game picker rows in Create / Manage Game, and before each game's name in the
 * Games list. Team Singles uses Singles', Team Skins uses Skins'; a Shootout uses its base game's.
 * ci/check_game_icons.py: every game type has an icon, and no game header goes back to an emoji.
 */
import * as React from "react";

export const GAME_ICON_KEYS = ["stableford", "stroke", "skins", "match", "fourball", "alt_shot", "trifecta", "lowdown", "scramble", "colosseum"] as const;
export type GameIconKey = (typeof GAME_ICON_KEYS)[number];

/** a game type (or a picker row's key) → its icon */
export function gameIconKey(type: string | null | undefined): GameIconKey | null {
  const t = type === "team_singles" ? "match" : type === "team_skins" ? "skins" : type;
  return (GAME_ICON_KEYS as readonly string[]).includes(t ?? "") ? (t as GameIconKey) : null;
}

const BODY: Record<GameIconKey, React.ReactNode> = {
  // Stableford
  stableford: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d="M14 19.5 H4.5 a2 2 0 0 1 -2 -2 V4.5 a2 2 0 0 1 2 -2 H19.5 a2 2 0 0 1 2 2 V9.5" /><path d="M2.5 7.5 H21.5 M9 2.5 V19.5 M15.5 2.5 V11"/></g><circle cx="20" cy="16" r="5.6" fill="currentColor" /><path d="M15.9 16 h3 M17.4 14.5 v3 M19.8 14.6 q0.3 -1.2 1.4 -1.2 q1.4 0 1.3 1.3 q-0.1 0.9 -2.7 3.2 h2.9" fill="none" stroke="#0E3B2E" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" /></>,
  // Stroke Play
  stroke: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><circle cx="7" cy="11" r="5.5" /><path d="M15 6 v10 M18 6 v10 M21 6 v10 M24 6 v10 M14 15 L25 7"/></g><path d="M3.81 11.55 A3.19 3.19 0 0 1 6.72 7.81" fill="none" stroke="currentColor" strokeWidth="1.54" strokeLinecap="round" /></>,
  // Skins (and Team Skins)
  skins: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><circle cx="13" cy="9" r="7.5" /><path d="M11 13.5 V4.5 L16.5 6.6 L11 8.6" /><path d="M8.5 15 L6.5 21 L9.5 19.6 L11 21.5 L12 16.4 M17.5 15 L19.5 21 L16.5 19.6 L15 21.5 L14 16.4"/></g></>,
  // Singles (and Team Singles)
  match: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><circle cx="5" cy="6" r="3.6" /><circle cx="21" cy="16" r="3.6"/></g><path d="M2.91 6.36 A2.09 2.09 0 0 1 4.82 3.91" fill="none" stroke="currentColor" strokeWidth="1.01" strokeLinecap="round" /><path d="M18.91 16.36 A2.09 2.09 0 0 1 20.82 13.91" fill="none" stroke="currentColor" strokeWidth="1.01" strokeLinecap="round" /><path d="M10.7 9.9 L12.6 14.3 L15.4 9.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></>,
  // Four-Ball
  fourball: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><circle cx="5" cy="6" r="3.6" /><circle cx="5" cy="16" r="3.6" /><circle cx="21" cy="6" r="3.6" /><circle cx="21" cy="16" r="3.6"/></g><path d="M2.91 6.36 A2.09 2.09 0 0 1 4.82 3.91" fill="none" stroke="currentColor" strokeWidth="1.01" strokeLinecap="round" /><path d="M2.91 16.36 A2.09 2.09 0 0 1 4.82 13.91" fill="none" stroke="currentColor" strokeWidth="1.01" strokeLinecap="round" /><path d="M18.91 6.36 A2.09 2.09 0 0 1 20.82 3.91" fill="none" stroke="currentColor" strokeWidth="1.01" strokeLinecap="round" /><path d="M18.91 16.36 A2.09 2.09 0 0 1 20.82 13.91" fill="none" stroke="currentColor" strokeWidth="1.01" strokeLinecap="round" /><path d="M10.7 9.9 L12.6 14.3 L15.4 9.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></>,
  // Alternate Shot
  alt_shot: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><circle cx="13" cy="11" r="3.6" /><path d="M4 9 A9.5 9.5 0 0 1 20 4.2" /><path d="M20 4.2 l-3.4 -0.4 M20 4.2 l-0.9 3.2" /><path d="M22 13 A9.5 9.5 0 0 1 6 17.8" /><path d="M6 17.8 l3.4 0.4 M6 17.8 l0.9 -3.2"/></g></>,
  // Trifecta
  trifecta: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d="M13 4.5 L21.5 18 H4.5 Z" strokeDasharray="2 2" /><circle cx="13" cy="4.5" r="3" /><circle cx="4.5" cy="18" r="3" /><circle cx="21.5" cy="18" r="3" /></g></>,
  // Lowdown
  lowdown: <><circle cx="4" cy="14.5" r="2.9" fill="currentColor" stroke="currentColor" strokeWidth="1.6" /><circle cx="13" cy="14.5" r="2.9" fill="currentColor" stroke="currentColor" strokeWidth="1.6" /><circle cx="22" cy="14.5" r="2.9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /><path d="M20.32 14.79 A1.68 1.68 0 0 1 21.86 12.82" fill="none" stroke="currentColor" strokeWidth="1.00" strokeLinecap="round" /><path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" d="M2 7.6 H15 M2 7.6 v2.6 M15 7.6 v2.6" /></>,
  // Scramble
  scramble: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d="M2 4 Q10 5 16.5 10.4 M2 11 H16.4 M2 18 Q10 17 16.5 11.6" /><circle cx="20" cy="11" r="3.6" /></g><g fill="currentColor"><circle cx="2" cy="4" r="1.2" /><circle cx="2" cy="11" r="1.2" /><circle cx="2" cy="18" r="1.2"/></g></>,
  // Colosseum
  colosseum: <><g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d="M1.5 20.5 H24.5 V13 L20 12 V8 L15 6.5 V3.5 Q8 3 1.5 5.5 Z" /><path d="M1.5 10 Q8 8 15 9 M1.5 15 Q13 12.5 24.5 16" /><path d="M5 20.5 v-3 a1.6 1.6 0 0 1 3.2 0 v3 M11.4 20.5 v-3 a1.6 1.6 0 0 1 3.2 0 v3 M17.8 20.5 v-3 a1.6 1.6 0 0 1 3.2 0 v3"/></g></>,
};

/** the icon at `size` px tall (26:22, a little wider than tall); gold unless `color` says otherwise */
export function GameIcon({ type, size = 20, color = "#C9A227", style }: { type: string | null | undefined; size?: number; color?: string; style?: React.CSSProperties }) {
  const k = gameIconKey(type);
  if (!k) return null;
  return (
    <svg data-game-icon={k} width={Math.round((size * 26) / 22)} height={size} viewBox="0 0 26 22" aria-hidden="true" focusable="false"
      style={{ color, flex: "none", display: "inline-block", verticalAlign: "middle", ...style }}>
      {BODY[k]}
    </svg>
  );
}
