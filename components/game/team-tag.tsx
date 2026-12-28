"use client";
// 212.195 (owner, Dec 27: the team name after each player "for all screens with Groups selection that have team match
// play"): ONE tag for every group / team picker, so a new screen can't show it differently or forget how to find the team.
//   * a game with two teams (Ryder Cup or club): the player's side, in the team's colour
//   * a club Lowdown (no sides): the Lowdown team they score with — it lives in the game's foursomes, not on the player
import React from "react";
import { nameColour, teamColour, TEAM_PALETTE } from "@/lib/game-colors";
import { lowdownTeamsOf } from "@/lib/lowdown";
import { pkey } from "@/lib/game-shape";

type TagGame = { game_type?: string | null; teams?: unknown; foursomes?: unknown };
type TagPlayer = { id: string; user_id?: string | null; display_name?: string | null; team?: string | null };
export type PlayerTeam = { key: string; name: string; colour: string };

/** Each player's team in this game, or null when they have none. Build once per screen, then ask per player. */
export function playerTeams(game: TagGame, players: TagPlayer[]): (p: TagPlayer) => PlayerTeam | null {
  const sides = Array.isArray(game.teams) && game.teams.length === 2 ? (game.teams as { key: string; name: string; color?: string | null }[]) : null;
  if (sides) return (p) => { const i = sides.findIndex((t) => t.key === p.team); return i < 0 ? null : { key: sides[i].key, name: sides[i].name, colour: teamColour(sides[i], i) }; };
  if (game.game_type !== "lowdown") return () => null;
  const of = new Map<string, PlayerTeam>();
  lowdownTeamsOf(game as never, players).forEach((t, i) => t.members.forEach((k) => of.set(k, { key: t.key, name: t.short, colour: nameColour(t.name) ?? TEAM_PALETTE[i % TEAM_PALETTE.length].hex })));
  return (p) => of.get(pkey(p as never)) ?? null;
}

/** The team's name after a player's name. `plain` = in the surrounding text's colour (inside a button that turns gold). */
export function TeamTag({ team, plain = false }: { team: PlayerTeam | null; plain?: boolean }) {
  if (!team) return null;
  return <span data-team-tag={team.key} style={{ ...(plain ? null : { color: team.colour }), fontSize: 11, fontWeight: 800, letterSpacing: .6, marginLeft: 6, display: "inline-block", maxWidth: "100%" }}>{team.name.toUpperCase()}</span>;
}
