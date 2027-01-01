"use client";
// The game recap's content (207.2) — ONE component for the in-app recap and the share image, so they
// can never drift apart. mode "share": the 9:16 image for the group (no personal line, no money, top-5
// net birdies). mode "app": everything, plus the viewer's own day and the full net-birdie list.
// Every number comes from lib/game-recap (highlights + format sections). Names wrap; nothing truncates.
import { noSplit } from "@/lib/no-split";
import { rankTies } from "@/lib/game-highlights";
import { shortenedNote } from "@/lib/round-rules";
import { fmtSkins } from "@/lib/skins-format";
import type { CupLine } from "@/lib/cup-standing";
import React from "react";
import { C } from "@/lib/golf";
import { tileRows, topThreeSideBySide } from "@/lib/recap-tiles";
import { shortNamer } from "@/lib/short-names";
import { CountedMark } from "@/components/game/counted-mark";
import { fmtHalf } from "@/lib/colosseum";
import { teamAccent, teamColour } from "@/lib/game-colors";
import { fmtMatchDate } from "@/lib/lineup-meta";
import type { Recap } from "@/lib/game-recap";
import type { Game } from "@/lib/game-types";

export type RecapContest = { label: string; hole: number; name: string; value: string };
const FORMAT: Record<string, string> = { lowdown: "Lowdown", colosseum: "Colosseum", match: "Singles", fourball: "Four-ball", alt_shot: "Alternate shot", scramble: "Scramble", trifecta: "Trifecta", stableford: "Stableford", stroke: "Stroke play", skins: "Skins" };
const SCR_COLS = "24px minmax(0, 1fr) 44px 44px 48px";   // 212.15: the scramble leaderboard's columns
const S = {
  eye: { color: C.gold, fontSize: 11, letterSpacing: 2, fontWeight: 800 } as React.CSSProperties,
  th: { color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1.2, marginBottom: 4 } as React.CSSProperties,
  box: { background: C.greenMid, borderRadius: 10, padding: "8px 12px" } as React.CSSProperties,
  row: { display: "flex", alignItems: "flex-start", gap: 8, paddingTop: 4, paddingBottom: 4, borderTop: `1px solid ${C.green}`, fontSize: 13, color: C.cream, lineHeight: 1.3 } as React.CSSProperties,
  pos: { color: C.gold, fontWeight: 800, minWidth: 24 } as React.CSSProperties,
  name: { flex: 1, minWidth: 0, overflowWrap: "anywhere" } as React.CSSProperties,
  num: { fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 16, whiteSpace: "nowrap" } as React.CSSProperties,
  line: { color: C.sage, fontSize: 12.5, lineHeight: 1.4 } as React.CSSProperties,
};
/** 212.71: "+1.2", "E", "−0.4" against par; a nine's par is the sum of its holes' pars. */
const vsParLabel = (d: number) => Math.abs(d) < 0.05 ? "E" : `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}`;
const ninePar = (game: Game, from: number) => (game.holes_meta ?? []).slice(from, from + 9).reduce((s, h) => s + (h.par ?? 0), 0);
const teamColor = (game: Game, key: string | null) => {
  const teams = Array.isArray(game.teams) ? game.teams : [];
  const i = teams.findIndex((t: any) => t.key === key);
  return i >= 0 ? teamColour(teams[i], i) : C.sage;
};
const andList = (xs: string[]) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const Dot = ({ color }: { color: string }) => <span aria-hidden style={{ display: "inline-block", width: 8, height: 8, borderRadius: 999, background: color, marginRight: 6, marginTop: 4, flexShrink: 0 }} />;

export function RecapBody({ game, recap, mode, contests = [], myLine, myScore, cup, netBirdiesTop, extraTiles = [], afterTiles }: {
  game: Game; recap: Recap; mode: "share" | "app"; contests?: RecapContest[];
  /** 212.71: the share image's net-birdies rows (default: the engine's top 5); extra tiles join the tile grid; sections after it. */
  netBirdiesTop?: number; extraTiles?: { label: string; who: string; what: string }[]; afterTiles?: React.ReactNode;
  myLine?: string | null; myScore?: string | null;   // 212.71 (owner): never money
  /** 209.5: a Cup session — the Cup's standing after it (lib/cup-standing; numbers made there, shown here). */
  cup?: CupLine | null;
}) {
  const { highlights: h, sections: s } = recap;
  const share = mode === "share";
  // 212.71 (owner, Oct 29: the share image is one phone screen — "tighten the spacing of the leaderboard and net birdie boxes")
  const rowS: React.CSSProperties = share ? { ...S.row, paddingTop: 2, paddingBottom: 2 } : S.row;
  const live = (game as any).players_count as number | undefined; // set by the caller
  const meta = [(game as any).played_at ? fmtMatchDate(String((game as any).played_at).slice(0, 10)) : null, FORMAT[game.game_type] || game.game_type, cup ? (cup.sessionCount ? `Session ${cup.sessionNo} of ${cup.sessionCount}` : `Session ${cup.sessionNo}`) : null, live ? `${live} players` : null].filter(Boolean).join(" · ");
  const head = recap.headline.match(/^(.*?)([\d½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞.]+–[\d½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞.]+|net \d+|[\d½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞.]+ skins?|\d+ points)$/);   // 212.37: skins counts can be fractions (lib/skins-format)
  const nbRows = share ? (netBirdiesTop != null ? h.netBirdies.top.filter((r) => Number(String(r.pos).replace("T", "")) <= netBirdiesTop) : h.netBirdies.top) : rankTies(h.netBirdies.all, r => `${r.birdies + r.eagles}|${r.eagles}`, Infinity);
  return (
    <div data-recap-body={mode} style={{ display: "flex", flexDirection: "column", gap: 10, color: C.cream }}>
      <div>
        <div style={S.eye}>{noSplit(`${recap.endedEarly ? "FINAL · ENDED EARLY" : "FINAL"} · ${(game.name || game.course || "").toUpperCase()}`)}</div>
        <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{meta}</div>
      </div>
      <div data-recap-headline style={{ fontFamily: "Georgia, serif", fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>
        {head ? noSplit(head[1].trimEnd(), <>{head[1].endsWith(" ") ? " " : ""}<span style={{ color: C.gold, whiteSpace: "nowrap" }}>{head[2]}</span></>, 0) : noSplit(recap.headline)}
      </div>
      {s.sub && !(share && s.sub === "Tied at the top") ? <div style={{ color: C.sage, fontSize: 13, marginTop: -4 }}>{noSplit(s.sub)}</div> : null}
      {recap.notes.map((n, i) => <div key={i} style={{ color: C.gold, fontSize: 12.5 }}>{noSplit(n)}</div>)}
      {cup ? (
        <div data-recap-cup style={{ ...S.box, border: `1px solid ${C.gold}` }}>
          <div style={S.th}>{cup.name.toUpperCase()} · {cup.final ? "FINAL" : "AFTER THIS SESSION"}</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            <span style={{ color: cup.aColour }}>{cup.aName} {cup.a}</span> – <span style={{ color: cup.bColour }}>{cup.bName} {cup.b}</span>
          </div>
          <div style={{ color: C.sage, fontSize: 12.5, marginTop: 3 }}>{noSplit(cup.detail)}</div>
        </div>
      ) : null}

      {!share && (myLine || myScore) ? (
        <div data-recap-you style={S.box}>
          <div style={S.th}>YOUR DAY</div>
          {myLine ? <div style={{ fontSize: 14 }}>{myLine.charAt(0).toUpperCase() + myLine.slice(1)}.</div> : null}
          {myScore ? <div style={{ ...S.line, marginTop: 2 }}>{myScore}</div> : null}
        </div>
      ) : null}

      {/* The format's own section */}
      {s.matches && s.matches.rows.length ? (
        <div style={S.box} data-recap-matches>
          <div style={S.th}>{s.matches.title}</div>
          {s.matches.rows.map((r, i) => (
            <div key={i} style={S.row}>
              {r.team ? <Dot color={teamColor(game, r.team)} /> : null}
              <span style={S.name}>{r.halved ? noSplit(`${r.winners.join(" & ")} halved with ${r.losers.join(" & ")}`) : <><b>{r.winners.join(" & ")}</b> {noSplit(`beat ${r.losers.join(" & ")}`)}</>}</span>
              <span style={{ color: C.gold, fontWeight: 800, whiteSpace: "nowrap" }}>{r.result}</span>
            </div>
          ))}
        </div>
      ) : null}
      {s.skins && s.skins.length ? (
        <div style={S.box} data-recap-skins>
          <div style={S.th}>SKINS WON · {game.holes_meta?.length ?? 18} IN PLAY</div>
          {s.skins.map((r) => (
            <div key={r.name} style={S.row}>
              <span style={S.name}>{r.name}<span style={{ color: C.sage, fontSize: 12 }}> · {r.holes.map((x) => `#${x.n}${x.value > 1 ? ` (${x.value})` : ""}`).join(", ")}</span></span>
              <span style={S.num}>{fmtSkins(r.skins)}</span>
            </div>
          ))}
        </div>
      ) : null}
      {s.skinMatches && s.skinMatches.rows.length ? (
        <div style={S.box} data-recap-skin-matches>
          <div style={S.th}>{s.skinMatches.title}</div>
          {s.skinMatches.rows.map((r, i) => {
            const aWin = r.aSkins > r.bSkins;
            return (
              <div key={i} style={S.row}>
                {r.winnerTeam ? <Dot color={teamColor(game, r.winnerTeam)} /> : null}
                <span style={S.name}>{r.winnerTeam ? <><b>{(aWin ? r.a : r.b).join(" & ")}</b> {noSplit(`beat ${(aWin ? r.b : r.a).join(" & ")}`)}</> : noSplit(`${r.a.join(" & ")} and ${r.b.join(" & ")} split`)}</span>
                <span style={S.num}>{fmtSkins(Math.max(r.aSkins, r.bSkins))}–{fmtSkins(Math.min(r.aSkins, r.bSkins))}</span>
              </div>
            );
          })}
        </div>
      ) : null}
      {s.scramble ? (
        <div style={S.box} data-recap-scramble>
          <div style={S.th}>{s.scramble.mode === "match" ? "SCRAMBLE · TEAM V TEAM" : `SCRAMBLE · ${s.scramble.gross ? "GROSS" : "NET"}`}</div>
          {s.scramble.mode === "match"
            ? s.scramble.matches.map((m, i) => (
              // 212.16: the match name, its result, and who played (it was one bare line)
              <div key={i} data-recap-scramble-match style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 8, paddingBottom: 8 }}>
                <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>{m.name.toUpperCase()}</div>
                <div style={{ color: C.cream, fontSize: 16, fontWeight: 800, marginTop: 2 }}>{noSplit(m.line)}</div>
                <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{m.a}</div>
                <div style={{ color: C.sage, fontSize: 12 }}>{m.b}</div>
              </div>
            ))
            : (
              // 212.15 (owner): a leaderboard table — net (the ranking) biggest, gross and ± in their own short
              // columns, and the members on a full-width line, so names don't wrap into a sliver
              <div data-recap-scramble-board>
                <div style={{ display: "grid", gridTemplateColumns: SCR_COLS, gap: 6, color: C.sage, fontSize: 11, fontWeight: 700, paddingBottom: 4 }}>
                  <span>Pos</span><span>Team</span>
                  {s.scramble.gross ? <span style={{ textAlign: "right", gridColumn: "span 2" }}>Gross</span> : <><span style={{ textAlign: "right" }}>Net</span><span style={{ textAlign: "right" }}>Gross</span></>}
                  <span style={{ textAlign: "right" }}>±</span>
                </div>
                {s.scramble.rows.map((r, i) => {
                  const pm = r.toPar === 0 ? "E" : r.toPar > 0 ? `+${r.toPar}` : String(r.toPar);
                  const thru = r.holes != null && r.thru < r.holes ? r.thru : null;
                  return (
                    <div key={i} data-recap-scramble-row style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 8, paddingBottom: 8 }}>
                      <div style={{ display: "grid", gridTemplateColumns: SCR_COLS, gap: 6, alignItems: "baseline" }}>
                        <span style={{ color: C.gold, fontSize: 15, fontWeight: 800 }}>{r.pos}</span>
                        <span style={{ color: C.cream, fontSize: 15, fontWeight: 800, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
                        {s.scramble!.gross
                          ? <span style={{ textAlign: "right", gridColumn: "span 2", color: C.cream, fontSize: 20, fontWeight: 800 }}>{r.gross}</span>
                          : <><span style={{ textAlign: "right", color: C.cream, fontSize: 20, fontWeight: 800 }}>{r.net}</span><span style={{ textAlign: "right", color: C.sage, fontSize: 14 }}>{r.gross}</span></>}
                        <span style={{ textAlign: "right", color: C.cream, fontSize: 14, fontWeight: 700 }}>{pm}{thru != null ? <span style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 500 }}>thru {thru}</span> : null}</span>
                      </div>
                      <div style={{ color: C.sage, fontSize: 12, marginTop: 2, marginLeft: 30, lineHeight: 1.4 }}>{r.members.split(", ").join(" · ")}</div>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      ) : null}
      {s.lowdown ? (
        // 212.141: the Lowdown — the team leaderboard (stroke play), the round-robin table, or the matches
        <div style={S.box} data-recap-lowdown>
          <div style={{ ...S.th, display: "flex", justifyContent: "space-between" }}><span>LOWDOWN · {s.lowdown.best.toUpperCase()}</span><span>{s.lowdown.mode === "stroke" ? "net" : "match play"}</span></div>
          {s.lowdown.board.map((r, i) => (
            <div key={i} data-recap-lowdown-row style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 8, paddingBottom: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}><span style={S.pos}>{r.pos}</span><span style={{ ...S.name, fontWeight: 800 }}>{r.name}</span><span style={S.num}>{r.score}</span></div>
              <div style={{ color: C.sage, fontSize: 12, marginTop: 2, marginLeft: 32, lineHeight: 1.4 }}>{r.members}</div>
            </div>
          ))}
          {s.lowdown.table.map((r, i) => (
            <div key={i} data-recap-lowdown-row style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 8, paddingBottom: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}><span style={S.pos}>{r.pos}</span><span style={{ ...S.name, fontWeight: 800 }}>{r.name}</span>
                <span style={{ color: C.sage, fontSize: 12, whiteSpace: "nowrap" }}>{r.won}-{r.lost}-{r.halved} · {r.holes > 0 ? `+${r.holes}` : r.holes}</span><span style={S.num}>{fmtHalf(r.points)}</span></div>
              <div style={{ color: C.sage, fontSize: 12, marginTop: 2, marginLeft: 32, lineHeight: 1.4 }}>{r.members}</div>
            </div>
          ))}
          {s.lowdown.matches.map((m, i) => (
            <div key={i} data-recap-lowdown-match style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 8, paddingBottom: 8 }}>
              <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>{m.name.toUpperCase()}</div>
              <div style={{ color: C.cream, fontSize: 15, fontWeight: 800, marginTop: 2 }}>{noSplit(m.line)}</div>
              <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{m.a}</div>
              <div style={{ color: C.sage, fontSize: 12 }}>{m.b}</div>
            </div>
          ))}
          {/* 212.142 (owner): who counted — positive framing only. The share image keeps just the ★ line. */}
          {(s.lowdown.credits ?? []).map((t, ti) => {
            const stars = t.members.filter((x) => x.star);
            // 212.143: the share image's ★ line names the team short ("Sud +3") — the player who carried it is named already
            const starLine = stars.length ? `★ ${andList(stars.map((x) => x.name))} carried ${share ? t.teamShort : t.team}` : null;
            if (share) return starLine ? <div key={ti} data-recap-lowdown-star style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 6, paddingBottom: 6, color: C.cream, fontSize: 13 }}><span aria-hidden>★</span>{starLine.slice(1)}</div> : null;
            return (
              <div key={ti} data-recap-lowdown-credits={t.team} style={{ borderTop: `1px solid ${C.borderGreen}`, paddingTop: 8, paddingBottom: 8 }}>
                <div style={{ color: C.cream, fontSize: 14, fontWeight: 800 }}>{t.team} · who counted</div>
                {t.members.map((m, mi) => (
                  <div key={mi} data-recap-credit={m.name} style={{ marginTop: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                      <span style={{ color: C.cream, fontWeight: 700, overflowWrap: "anywhere" }}>{m.star ? <span aria-hidden>★ </span> : null}{m.name}{m.star ? <span style={{ color: C.sage, fontWeight: 500 }}> · carried the team</span> : null}</span>
                    </div>
                    <div style={{ color: C.sage, fontSize: 12 }}>{noSplit(m.line)}</div>
                    <div aria-hidden style={{ height: 6, borderRadius: 999, background: C.green, marginTop: 4, overflow: "hidden" }}>
                      <div style={{ width: `${Math.round(m.share * 100)}%`, height: "100%", background: C.countedRing, borderRadius: 999 }} />
                    </div>
                  </div>
                ))}
                <details data-recap-every-hole style={{ marginTop: 8 }}>
                  <summary style={{ color: C.sage, fontSize: 12, cursor: "pointer" }}>Show every hole</summary>
                  <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse", marginTop: 6, background: C.card, color: C.ink, borderRadius: 10 }}>
                    <thead><tr>
                      <th style={{ color: C.faint, fontSize: 11, padding: "8px 0", textAlign: "center" }}>HOLE</th>
                      {(() => { const short = shortNamer(t.members.map((m) => m.name)); return t.members.map((m, mi) => <th key={mi} style={{ color: C.faint, fontSize: 11, padding: "8px 0", textAlign: "center", overflowWrap: "anywhere", lineHeight: 1.25 }}>{short(m.name, "?")}</th>); })()}
                      <th style={{ color: C.faint, fontSize: 11, padding: "8px 0", textAlign: "center" }}>TEAM</th>
                    </tr></thead>
                    <tbody>
                      {t.holes.map((h) => (
                        <tr key={h.n} data-recap-hole={h.n} style={{ borderTop: `1px solid ${C.line}` }}>
                          <td style={{ textAlign: "center", fontSize: 12, padding: "8px 0" }}><b>{h.n}</b></td>
                          {h.cells.map((c, ci) => <td key={ci} style={{ textAlign: "center", fontSize: 12, padding: "8px 0", color: c.out ? C.faint : C.ink }}>{c.out ? "out" : c.net == null ? "·" : c.counted ? <CountedMark>{c.net}</CountedMark> : c.net}</td>)}
                          <td style={{ textAlign: "center", fontSize: 12, padding: "8px 0", fontWeight: 800 }}>{h.toPar == null ? "·" : h.toPar === 0 ? "E" : h.toPar > 0 ? `+${h.toPar}` : h.toPar}</td>
                        </tr>
                      ))}
                      <tr style={{ borderTop: `1px solid ${C.line}`, background: C.cellChip }}>
                        <td style={{ textAlign: "center", fontSize: 11, fontWeight: 800, padding: "8px 0" }}>TOT</td>
                        {t.holes[0]?.cells.map((_, ci) => <td key={ci} style={{ textAlign: "center", fontSize: 11, padding: "8px 0" }}>{t.holes.filter((h) => h.cells[ci]?.counted).length}</td>)}
                        <td style={{ textAlign: "center", fontSize: 12, fontWeight: 800, padding: "8px 0" }}>{t.toPar == null ? "·" : t.toPar === 0 ? "E" : t.toPar > 0 ? `+${t.toPar}` : t.toPar}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Green = the score counted. TOT under a player = holes counted.</div>
                </details>
              </div>
            );
          })}
        </div>
      ) : null}
      {s.colosseum ? (
        <div style={S.box} data-recap-colosseum>
          <div style={{ ...S.th, display: "flex", justifyContent: "space-between" }}><span>COLOSSEUM · THE TABLE</span><span>{s.colosseum.matches} matches</span></div>
          {s.colosseum.rows.map((r, i) => (
            <div key={i} style={rowS}><span style={S.pos}>{r.pos}</span><span style={S.name}>{r.name}</span>
              <span style={{ color: C.sage, fontSize: 12, whiteSpace: "nowrap" }}>{r.won}-{r.lost}-{r.halved} · {r.holes > 0 ? `+${r.holes}` : r.holes}</span>
              <span style={S.num}>{fmtHalf(r.points)}</span></div>
          ))}
        </div>
      ) : null}
      {s.leaderboard && !s.flights?.length ? (
        <div style={S.box} data-recap-leaderboard>
          <div style={S.th}>LEADERBOARD · {s.leaderboard.basis === "points" ? "POINTS" : s.leaderboard.basis.toUpperCase()}</div>
          {s.leaderboard.rows.map((r, i) => (
            <div key={i} style={rowS}><span style={S.pos}>{r.pos}</span><span style={S.name}>{r.item.name}</span>
              {s.leaderboard!.basis === "net" ? <span style={{ color: C.sage, fontSize: 12, whiteSpace: "nowrap" }}>{r.item.gross} gross</span> : null}
              <span style={S.num}>{r.item.score}</span></div>
          ))}
        </div>
      ) : null}
      {s.flights?.map((f) => (
        <div key={f.name} style={S.box} data-recap-flight>
          <div style={{ ...S.th, display: "flex", justifyContent: "space-between" }}><span>{f.name.toUpperCase()}</span><span>{f.players} players</span></div>
          {f.rows.map((r, i) => <div key={i} style={S.row}><span style={S.pos}>{r.pos}</span><span style={S.name}>{r.item.name}</span><span style={S.num}>{r.item.score}</span></div>)}
        </div>
      ))}
      {s.pairs ? (
        // 212.143: pair names are long — gross and net stack, each the full width
        <div data-recap-pairs style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
          {([["TOP 3 PAIRS · GROSS", s.pairs.gross], [s.pairs.full ? "TOP 3 PAIRS · NET, FULL TEAM HANDICAP" : "TOP 3 PAIRS · NET", s.pairs.net]] as const).map(([t, rows]) => (
            <div key={t} style={S.box}><div style={S.th}>{t}</div>
              {rows.map((r, i) => <div key={i} style={S.row}><span style={S.pos}>{r.pos}</span><span style={S.name}>{r.item.names.join(" & ")}</span><span style={S.num}>{r.item.score}</span></div>)}
            </div>
          ))}
        </div>
      ) : null}

      {/* 209.0 order (owner, Oct 2026): how the field played → highlights → standout rounds → top 3 → net birdies */}
      {s.individualStats ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, textAlign: "center" }} data-recap-scoring>
          {([["birdies+", h.scoring.birdies], ["pars", h.scoring.pars], ["bogeys", h.scoring.bogeys], ["doubles+", h.scoring.doublesPlus]] as const).map(([l, v]) => (
            <div key={l} style={{ color: C.sage, fontSize: 11 }}><div style={{ ...S.num, fontSize: 20, color: C.cream }}>{v}</div>{l}</div>
          ))}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }} data-recap-course>
        {/* 212.71 (owner): "Field average (net) · 73.2 (+1.2) · front 36.6 (E) · back 36.6 (+0.6)" — each against its par */}
        {/* 212.74 (owner): ONE line — "Field avg (net) 70.8 (−1.3) · out 35.3 (−0.8) · in 35.5 (−0.5)" */}
        {/* 212.143 (owner's default): one line where it fits, wrapping on a small phone rather than running off it */}
        {s.individualStats && (h.fieldNet != null || h.frontBackNet) ? (
          <div style={S.line} data-recap-field>Field avg (net){h.fieldNet != null ? <> <b style={{ color: C.cream }}>{h.fieldNet.toFixed(1)}</b> ({vsParLabel(h.fieldNet - (game.course_par ?? 72))})</> : null}{h.frontBackNet ? <> · out <b style={{ color: C.cream }}>{h.frontBackNet.front.toFixed(1)}</b> ({vsParLabel(h.frontBackNet.front - ninePar(game, 0))}) · in <b style={{ color: C.cream }}>{h.frontBackNet.back.toFixed(1)}</b> ({vsParLabel(h.frontBackNet.back - ninePar(game, 9))})</> : null}</div>
        ) : null}
        {/* 212.71: the share image puts toughest and easiest on one line */}
        {share && h.toughest ? (() => { const d = (h: { par: number; avg: number; vsPar: number; parsOrBetter: number; birdies: number }) => `par ${h.par}, avg ${h.avg.toFixed(1)}, ${h.vsPar >= 0 ? "+" : ""}${h.vsPar.toFixed(1)}; ${h.parsOrBetter === 0 ? "nobody made par" : `${h.parsOrBetter} made par or better${h.birdies ? `, ${h.birdies} birdie${h.birdies === 1 ? "" : "s"}` : ""}`}`; return <div style={S.line}>Toughest <b style={{ color: C.cream }}>hole {h.toughest.n}</b> ({d(h.toughest)}){h.easiest && h.easiest.n !== h.toughest.n ? <> · easiest <b style={{ color: C.cream }}>hole {h.easiest.n}</b> ({d(h.easiest)})</> : null}</div>; })() : null}
        {!share && h.toughest ? <div style={S.line}>Toughest: <b style={{ color: C.cream }}>Hole {h.toughest.n}</b> · par {h.toughest.par}{h.toughest.si ? `, stroke index ${h.toughest.si}` : ""} · field averaged <b style={{ color: C.cream }}>{h.toughest.avg.toFixed(1)} ({h.toughest.vsPar >= 0 ? "+" : ""}{h.toughest.vsPar.toFixed(1)})</b>{h.toughest.parsOrBetter === 0 ? " — nobody made par" : ""}</div> : null}
        {!share && h.easiest && h.easiest.n !== h.toughest?.n ? <div style={S.line}>Easiest: <b style={{ color: C.cream }}>Hole {h.easiest.n}</b> · par {h.easiest.par}{h.easiest.si ? `, stroke index ${h.easiest.si}` : ""} · field averaged <b style={{ color: C.cream }}>{h.easiest.avg.toFixed(1)} ({h.easiest.vsPar >= 0 ? "+" : ""}{h.easiest.vsPar.toFixed(1)})</b>{h.easiest.birdies || h.easiest.pars ? ` — ${h.easiest.birdies} birdie${h.easiest.birdies === 1 ? "" : "s"}, ${h.easiest.pars} par${h.easiest.pars === 1 ? "" : "s"}` : ""}</div> : null}
        {s.individualStats && h.netEagleHole ? <div style={S.line}>Net eagles: <b style={{ color: C.cream }}>{h.netEagleHole.total}</b> — <b style={{ color: C.cream }}>{h.netEagleHole.count} on hole {h.netEagleHole.n}</b> (par {h.netEagleHole.par}{h.netEagleHole.si ? `, stroke index ${h.netEagleHole.si}` : ""})</div> : null}
        {contests.length ? <div style={S.line} data-recap-contests>{contests.map((c, i) => <span key={i}>{i ? " · " : ""}{c.label} #{c.hole} <b style={{ color: C.cream }}>{c.name}</b> {c.value}</span>)}</div> : null}
        {/* 212.71 (owner, Oct 29): the game's segments — a line on the share image, their own box in the app */}
        {s.segments && share ? (
          <div style={S.line} data-recap-segments>
            <b style={{ color: C.cream }}>{s.segments.length === 3 ? "Sixes" : "Nines"}</b> · {s.segments.every((x) => x.who.length === 1 && x.who[0] === s.segments![0].who[0])
              ? <><b style={{ color: C.cream }}>{s.segments[0].who[0]}</b> swept all {s.segments.length} ({s.segments.map((x) => x.val).join(" · ")} {s.segments[0].unit})</>
              : <>{s.segments.map((x, i) => <span key={x.label}>{i ? " · " : ""}{x.short} <b style={{ color: C.cream }}>{x.who.map((w) => w.split(" ")[0]).join(" & ")}</b> {x.val}</span>)} {s.segments[0].unit}</>}
          </div>
        ) : null}
      </div>
      {s.tiles.length || extraTiles.length || s.statTiles.length ? (
        // 212.143 (owner): a heavy tile, or an odd one out, takes the whole row (lib/recap-tiles) — the grid packs densely
        (() => {
          const all = [...s.tiles, ...(share ? s.statTiles.filter((t) => t.notable).slice(0, 2) : s.statTiles), ...extraTiles];
          // 212.143 (cold review): explicit rows (lib/recap-tiles tileRows) — the same layout as the email
          const full = (t: (typeof all)[number]) => (
            <div key={t.label} data-recap-tile="full" style={{ ...S.box, display: "flex", gap: 10, alignItems: "baseline" }}>
              <span style={{ color: C.sage, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5, flex: "0 0 34%" }}>{noSplit(t.label)}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                {/* 212.145: a short value ("17–1", "−4", "7 & 6") rides with the last name; a longer one keeps its own phrase */}
                {String(t.what).length <= 5
                  ? <b style={{ fontSize: 13, overflowWrap: "anywhere" }}>{noSplit(t.who, <span style={{ color: C.gold, fontSize: 12, fontWeight: 700 }}>{" \u00b7 "}{t.what}</span>)}</b>
                  : <><b style={{ fontSize: 13, overflowWrap: "anywhere" }}>{noSplit(t.who, <span style={{ color: C.gold, fontSize: 12, fontWeight: 700 }}>{" \u00b7"}</span>)}</b>
                    <span style={{ color: C.gold, fontSize: 12, fontWeight: 700 }}>{" "}{String(t.what).length <= 12 ? <span data-no-split style={{ whiteSpace: "nowrap" }}>{t.what}</span> : noSplit(t.what)}</span></>}
              </span>
            </div>
          );
          const half = (t: (typeof all)[number]) => (
            <div key={t.label} data-recap-tile="half" style={{ ...S.box, display: "flex", flexDirection: "column" }}>
              <span style={{ color: C.sage, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5 }}>{noSplit(t.label)}</span>
              <b style={{ fontSize: 13.5, overflowWrap: "anywhere" }}>{noSplit(t.who)}</b>
              <span style={{ color: C.gold, fontSize: 12, fontWeight: 700 }}>{noSplit(t.what)}</span>
            </div>
          );
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }} data-recap-tiles>
              {tileRows(all).map((row, ri) => row.length === 1 ? <React.Fragment key={ri}>{full(all[row[0]])}</React.Fragment> : (
                <div key={ri} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>{row.map((k) => half(all[k]))}</div>
              ))}
            </div>
          );
        })()
      ) : null}
      {afterTiles ?? null}
      {s.segments && !share ? (
        <div style={S.box} data-recap-segments-box>
          <div style={S.th}>SEGMENTS · {s.segments.length === 3 ? "THREE SIXES" : "TWO NINES"} · {s.segments[0].unit === "pts" ? "STABLEFORD POINTS" : "NET STROKES"}</div>
          {s.segments.map((x) => <div key={x.label} style={S.row}><span style={{ ...S.pos, minWidth: 64 }}>{x.short}</span><span style={S.name}>{andList(x.who)}{x.who.length > 1 ? " tied" : ""}</span><span style={S.num}>{x.val} {x.unit}</span></div>)}
        </div>
      ) : null}
      {s.individualStats && h.standouts && h.standouts.rows.length ? (
        <div data-recap-standouts style={{ ...S.box, border: `1px solid ${C.gold}` }}>
          {/* 212.114 (owner, Nov 15, option 1): the heading names the basis — the field with 8+ scored, otherwise their own handicap */}
          <div style={S.th}>STANDOUT ROUNDS<span style={{ color: C.sage, fontWeight: 500, letterSpacing: 0 }}>{h.standouts.basis === "field" && h.standouts.fieldGap != null
            ? ` · best against the field (8+ scored), on a course that played ${Math.abs(Math.round(h.standouts.fieldGap - 3))} shot${Math.abs(Math.round(h.standouts.fieldGap - 3)) === 1 ? "" : "s"} ${h.standouts.fieldGap - 3 >= 0.5 ? "hard" : h.standouts.fieldGap - 3 <= -0.5 ? "easy" : "about normal"}`
            : " · best against their own handicap (fewer than 8 scored, so not against the field)"}</span></div>
          {h.standouts.rows.map((r, i) => (
            <div key={r.name} style={S.row}><span style={S.name}>{noSplit(`${r.name}${r.exceptional ? " · exceptional round" : ""}`)}</span>
              <span style={{ color: C.gold, fontWeight: 800, whiteSpace: "nowrap" }}>{r.better.toFixed(1)} better{i === 0 && h.standouts!.basis === "field" ? " than the field" : h.standouts!.basis === "own" ? " than handicap" : ""}</span></div>
          ))}
          {h.standouts.basis === "field" && h.standouts.fieldGap != null ? (
            <div style={{ color: C.sage, fontSize: 11, marginTop: 4, lineHeight: 1.4 }}>The field averaged {h.standouts.fieldGap.toFixed(1)} over its handicaps (a normal day is about 3).</div>
          ) : null}
        </div>
      ) : null}
      {/* Shared sections */}
      {s.individualStats && !s.leaderboard && h.topGross.length ? (
        // 212.143: side by side only when every name is short and nobody ties at the cut; otherwise they stack
        <div style={{ display: "grid", gridTemplateColumns: topThreeSideBySide([h.topGross, h.topNet].map((rows) => ({ names: rows.map((r) => r.item.name) }))) ? "1fr 1fr" : "1fr", gap: 8 }} data-recap-top3>
          {([["TOP 3 GROSS", h.topGross], ["TOP 3 NET", h.topNet]] as const).map(([t, rows]) => (
            <div key={t} style={S.box}><div style={S.th}>{t}</div>
              {rows.map((r, i) => <div key={i} style={S.row}><span style={S.pos}>{r.pos}</span><span style={S.name}>{r.item.name}</span><span style={S.num}>{r.item.score}</span></div>)}
            </div>
          ))}
        </div>
      ) : null}
      {/* 210.6 (owner): only completed rounds count toward exceptional play — said plainly, by name. */}
      {shortenedNote(h.shortened) ? <div data-recap-shortened style={{ color: C.sage, fontSize: 12, lineHeight: 1.45 }}>{shortenedNote(h.shortened)}</div> : null}
      {s.individualStats && h.netBirdies.players && !(share && h.standouts && h.standouts.rows.length) ? (   // 212.71: the share image gives net birdies' place to standout rounds
        <div style={S.box} data-recap-net-birdies>
          <div style={S.th}>NET BIRDIES &amp; EAGLES{share ? ` · TOP ${netBirdiesTop ?? 5}` : ""}</div>
          {<div style={{ ...S.row, borderTop: "none", color: C.sage, fontSize: 11 }}><span style={S.pos} /><span style={S.name} /><span style={{ width: 60, textAlign: "right" }}>Net birdies</span><span style={{ width: 60, textAlign: "right" }}>Net eagles</span></div>}
          {nbRows.map((r, i) => (
            <div key={i} style={rowS}><span style={S.pos}>{r.pos}</span><span style={S.name}>{r.item.name}</span>
              <span style={{ ...S.num, width: 60, textAlign: "right" }}>{r.item.birdies}</span><span style={{ ...S.num, width: 60, textAlign: "right" }}>{r.item.eagles || "–"}</span></div>
          ))}
          <div style={{ color: C.gold, fontSize: 12, fontWeight: 700, marginTop: 4 }} data-recap-nb-footer>
            {h.netBirdies.birdies} net birdie{h.netBirdies.birdies === 1 ? "" : "s"} and {h.netBirdies.eagles} net eagle{h.netBirdies.eagles === 1 ? "" : "s"} by {h.netBirdies.players} player{h.netBirdies.players === 1 ? "" : "s"}{share && h.netBirdies.all.length > h.netBirdies.top.length ? " · full list in the game recap in Birdie Num Num" : ""}
          </div>
        </div>
      ) : null}
      {!share ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }} data-recap-app-extra>
        {!share && h.roundMinutes ? <div style={S.line}>Scoring window: <b style={{ color: C.cream }}>{Math.floor(h.roundMinutes / 60)} h {h.roundMinutes % 60} m</b>, first score entry to last recorded finish</div> : null}
        </div>
      ) : null}
      <div style={{ color: C.sage, fontSize: 11, textAlign: "right", marginTop: share ? "auto" : 0 }}>{s.individualStats ? <>{(h.allowancePct ?? 100) !== 100 ? <>Net uses each player&apos;s playing handicap — their Course Handicap at the game&apos;s {h.allowancePct}% allowance, as the matches do.</> : <>Net uses each player&apos;s full Course Handicap — you against the course.</>}<br /></> : null}⛳ Birdie Num Num</div>
    </div>
  );
}
