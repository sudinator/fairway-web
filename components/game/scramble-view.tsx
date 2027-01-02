"use client";
// The scramble results on the game screen (211.1): the leaderboard (one leaderboard) or the matches (team v team).
// Numbers from lib/scramble-game — the same as the recap.
import { noSplit } from "@/lib/no-split";
import React, { useState } from "react";
import { C } from "@/lib/golf";
import { Eyebrow } from "@/components/ui";
import { scrambleResults, scrambleMatchSides } from "@/lib/scramble-game";
import { scoreCompetitionGame } from "@/lib/competition";
import { HeadToHeadCard } from "@/components/game/head-to-head-card";
import { TeamRunningScore } from "@/components/game/scoring-views";
import type { Game, Player } from "@/lib/game-types";
import type { AltShotScoreRow } from "@/lib/alt-shot-side-scores";

const toPar = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));


export function ScrambleView({ game, players, altShotScores, meKey }: { /** the signed-in player (pkey): his own team comes first in an opened match */ meKey?: string | null; game: Game; players: Player[]; altShotScores: AltShotScoreRow[] }) {
  const r = scrambleResults(game, players, altShotScores);
  const [open, setOpen] = useState<string | null>(null);   // one match open at a time, as in every other format
  const two = r.mode === "match" && Array.isArray(game.teams) && game.teams.length === 2 ? game.teams : null, sc = two ? scoreCompetitionGame(game as never, players as never, altShotScores as never, 1) : null;
  const th: React.CSSProperties = { color: C.sage, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "4px 10px" };
  const td: React.CSSProperties = { borderTop: `1px solid ${C.borderGreen}`, padding: "4px 10px", textAlign: "right", fontSize: 13, color: C.cream };
  if (!r.teams.length) return <div style={{ color: C.sage, fontSize: 13, marginTop: 14 }}>Make the teams first — Setup → Teams.</div>;
  return (
    <div data-scramble-view style={{ marginTop: 18 }}>
      {r.mode === "match" ? (
        <>
          {/* 212.224 (owner): the team score every two-team format shows, then each match, opening to its holes */}
          {two && sc && sc.matches.length ? <TeamRunningScore label="SCRAMBLE · RUNNING SCORE" teams={[two[0], two[1]] as never} decided={{ A: sc.decidedA, B: sc.decidedB }} projected={{ A: sc.projectedA, B: sc.projectedB }} out={sc.matchCount - sc.decidedCount - (sc.voidCount ?? 0)} /> : null}
          <Eyebrow>SCRAMBLE · TEAM V TEAM{r.gross ? " · GROSS" : ""}</Eyebrow>
          {r.matches.map((m) => (
            <div key={m.groupId} data-scramble-match style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", marginTop: 8 }}>
              <button type="button" data-scramble-open aria-expanded={open === m.groupId} onClick={() => setOpen(open === m.groupId ? null : m.groupId)} style={{ display: "block", width: "100%", minHeight: 44, background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span data-scramble-match-name style={{ color: C.cream, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>{m.name.toUpperCase()}</span><span style={{ color: C.gold, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>{open === m.groupId ? "Hide holes ▾" : "Hole by hole ▸"}</span></span>
              <div data-scramble-status style={{ color: C.gold, fontWeight: 800, fontSize: 12, marginTop: 2 }}>{noSplit(m.line)}</div>
              {[m.a, m.b].map((t) => {
                const leading = m.status.thru > 0 && (m.status.lead > 0 ? t.key === m.a.key : m.status.lead < 0 && t.key === m.b.key);
                const nameColor = leading ? C.gold : C.cream;
                return (
                  <div key={t.key} data-scramble-roster={t.side} style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>
                    <b style={{ color: nameColor }}>{t.name}</b> · <span data-scramble-members style={{ color: leading ? C.gold : C.sage, fontWeight: leading ? (m.status.decided ? 800 : 700) : 500 }}>{t.memberNames.join(" · ")}</span>{r.gross ? "" : ` · team hcp ${t.handicap} · ${t.strokes > 0 ? `gets ${t.strokes}` : "plays off 0"}`}
                  </div>
                );
              })}
              </button>
              {open === m.groupId ? (() => { const d = scrambleMatchSides(m, players, (game.foursomes || []) as never, meKey); return <div data-scramble-holes style={{ borderTop: `1px solid ${C.borderGreen}`, marginTop: 8 }}><HeadToHeadCard holes={m.holes} a={d.a} b={d.b} aIsViewer={d.viewer} basis="opponent" stakes={d.stakes} host="greenLight" />{m.split ? <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>The teams are out in different groups: a hole counts once both have played it.</div> : null}</div>; })() : null}
            </div>
          ))}
        </>
      ) : (
        <>
          <Eyebrow>SCRAMBLE · LEADERBOARD · {r.gross ? "GROSS" : "NET"}</Eyebrow>
          <table data-scramble-board style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
            <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>Thru</th><th style={th}>Gross</th>{r.gross ? null : <th style={th}>Hcp</th>}<th style={th}>{r.gross ? "To par" : "Net"}</th></tr></thead>
            <tbody>{r.board.map((row) => {
              const t = r.teams.find((x) => x.key === row.key)!;
              return (
                <React.Fragment key={row.key}>
                <tr>
                  <td style={{ ...td, textAlign: "left", color: C.gold, fontWeight: 800 }}>{row.pos}</td>
                  <td style={{ ...td, textAlign: "left", overflowWrap: "anywhere" }}><b>{noSplit(row.name)}</b></td>
                  <td style={td}>{row.thru || "—"}</td>
                  <td style={td}>{row.thru ? row.gross : "—"}</td>
                  {r.gross ? null : <td style={td}>{row.handicap}</td>}
                  <td style={{ ...td, fontWeight: 800 }}>{row.thru ? toPar(r.gross ? row.grossToPar : row.netToPar) : "—"}</td>
                </tr>
                {/* 212.15: the members on a full-width line, so names don't wrap into a narrow column */}
                <tr><td /><td colSpan={r.gross ? 4 : 5} style={{ color: C.sage, fontSize: 12, paddingBottom: 8, textAlign: "left" }}>{t.memberNames.join(" · ")}</td></tr>
                </React.Fragment>
              );
            })}</tbody>
          </table>
          {r.gross ? null : <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Net to par, with each team&apos;s strokes taken hole by hole — fair while teams are on different holes.</div>}
        </>
      )}
      <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Scramble scores belong to the team — they don&apos;t count as anyone&apos;s individual round.</div>
    </div>
  );
}
