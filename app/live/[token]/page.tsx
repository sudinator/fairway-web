"use client";

import { unplayedLabel, C, clinchState, toParStr, trifectaRowState } from "@/lib/golf";
import { noSplit } from "@/lib/no-split";
import React, { useMemo, useState } from "react";
import { fmtSkins } from "@/lib/skins-format";
import { useParams } from "next/navigation";
import { clockOf, ConnectionNotice, usePublicFeed } from "@/lib/public-feed";
import { Avatar, strokeGlyph, StrokeMarks } from "@/components/ui";
import { liveResults, liveGroups, liveOrder, liveDots, type LiveGroup, type LiveResults, type LiveCard } from "@/lib/live-results";   // 212.205: every result on this page
import type { LiveFeed } from "@/lib/live-game";
import type { LiveLeg } from "@/lib/live-scoring";
import type { Game, Player } from "@/lib/game-types";
import { scrambleMethodOf, strokeKeyLabel } from "@/lib/game-shape";
import { lowdownSubtitle } from "@/lib/lowdown";
import { LowdownMatchLedger } from "@/components/game/lowdown-ledger";   // 212.188
import { shortNamer } from "@/lib/short-names";
import type { TrifectaRowSide } from "@/lib/golf";

export const dynamic = "force-dynamic";

type LiveMeta = { n: number; par: number; si: number | null };
type PStat = LiveCard;

const TEAM_COLOR: Record<string, string> = {
  red: "#E0695B", blue: "#5AA9E6", green: "#5BD08A", black: "#9AA0A6", white: "#D9D4C7",
  yellow: "#E8C84A", gold: "#D8B24A", orange: "#E0915B", purple: "#B084E0", pink: "#E08AB8",
};
const teamColor = (name: string | null | undefined, i: number) =>
  TEAM_COLOR[(name || "").trim().toLowerCase()] || (i === 0 ? "#5AA9E6" : "#E0915B");
const fmtHalf = (n: number) => { const w = Math.floor(n + 1e-9); const half = (n - w) >= 0.5 - 1e-9; if (w === 0 && half) return "\u00bd"; return `${w}${half ? "\u00bd" : ""}`; };

/** 212.205: it said "USGA allowance" for agreed handicaps and for the organizer's own percentages too */
function scrambleHow(game: Game): string {
  const method = scrambleMethodOf(game as never), byHole = (game as { scramble_mode?: string | null }).scramble_mode === "match" ? "in each match the lower team plays off 0 and the other gets the difference." : "strokes are taken hole by hole.";
  if (method === "gross") return "Gross — no handicap strokes.";
  if (method === "agreed") return `Team handicaps were agreed by the players; ${byHole}`;
  return game.scramble_allowance ? `Team handicaps are worked out from the players' course handicaps with this game's own percentages; ${byHole}` : `Team handicaps use the USGA scramble allowance; ${byHole}`;
}
function summaryText(game: Game, teamNames: string[] | null): string {
  const a = game.allowance_pct ?? 100;
  const allow = a !== 100 ? ` Handicaps play at ${a}%.` : "";
  const named = teamNames && teamNames.length >= 2 ? teamNames.join(" vs ") : null;
  const both = game.team_score_mode === "aggregate";
  switch (game.game_type) {
    case "stableford": return `Stableford — each hole scores points by net result vs par (par = 2 points, birdie = 3, bogey = 1, and so on). Most points wins.${allow}`;
    case "match": return named
      ? `Team match play — ${named}. Each pairing is its own match; winning earns a point for your team and a halved match is \u00bd each. Most team points wins.${allow}`
      : `Singles match play — win more holes than your opponent on net score. Each player's match status is shown below.${allow}`;
    case "fourball": return named
      ? `Four-ball — ${named}. ${both ? "Both partners\u2019 net scores are added on every hole (aggregate); the lower total wins it." : "Each side counts its better net ball on every hole."} Each foursome (2 v 2) is a match worth a point for the winning team, \u00bd for a halved match.${allow}`
      : `Four-ball match play — ${both ? "each 2-player side adds both partners\u2019 net scores on every hole (aggregate)" : "each 2-player side counts its better net ball on every hole"}; win more holes to win the match.${allow}`;
    case "alt_shot": return `Alternate Shot${named ? ` — ${named}` : ""} — one ball per side: partners alternate shots, so each side posts a single score per hole. Strokes are the difference between the two SIDES (each side plays off ${a}% of its two course handicaps added together), and the lower side plays scratch.`;
    case "trifecta": return `Trifecta${named ? ` — ${named}` : ""} — every 2-v-2 foursome plays three matches worth one point each: two singles (each player vs one opponent, strokes off that opponent) plus a team match (${game.team_score_mode === "aggregate" ? "both partners' nets added" : "the side's better net ball"}, off the foursome's lowest handicap). Points roll up to the team total.${allow}`;
    case "stroke": return `Stroke play — lowest ${game.stroke_basis === "gross" ? "gross" : "net"} total over the round wins.${allow}`;
    case "skins": return `Skins — the lowest net score on a hole wins the skin; ${game.skins_mode === "split" ? "on a tied hole the players who tied share it" : "a tied hole carries the pot forward to the next"}.${allow}`;
    case "lowdown": return `Lowdown — teams across the field, everyone playing their own ball; each hole a team counts its best ${game.lowdown_count ?? 2} net score${(game.lowdown_count ?? 2) === 1 ? "" : "s"}. ${game.lowdown_mode === "match" || (game.teams || []).length === 2 ? "Team v team: the lower team total wins the hole." : "Every team on one leaderboard, net to par."}${game.lowdown_rotation === false ? "" : " Uneven teams sit one player out a hole, in turn."}${allow}`;
    case "colosseum": return `Colosseum${named ? ` — ${named}` : " — everyone plays everyone"}: ${named ? "every player has a match against everyone on the other side" : "every pair of players is a match"}, read off the cards everyone keeps. A hole goes to the lower net score (each player's own strokes). 1 point a win, ½ a halve; the table decides.${allow}`;
    case "scramble": return `Scramble — every player hits, the team picks the best shot and everyone plays from there, so each team posts one score per hole. ${game.scramble_mode === "match" ? "Teams play team v team, hole by hole." : "Every team on one leaderboard."} ${scrambleHow(game)}`;
    default: return "";
  }
}

export default function LiveScorecardPage() {
  // Next 16: the params prop is async; useParams() returns it synchronously in a client component.
  const params = useParams();
  const token = String((params as any)?.token || "");
  const feed = usePublicFeed<LiveFeed>("get_live_scorecard", token), { data, state } = feed;   // 212.206
  const final = data?.game.status === "ended";   // nothing in a finished game goes out of date

  return (
    // The public route renders OUTSIDE .app-shell, and globals.css locks the document for iOS bounce
    // prevention (html{overflow:hidden}; body{position:fixed;overflow:hidden}) — so this page had no
    // scrolling element at all and anything below the fold was unreachable on every share link.
    // It establishes its own scroll container instead of relaxing the global rules, which would
    // reintroduce rubber-banding in the installed app. overscroll-behavior stops it chaining to body.
    <div className="live-scroll" style={{ position: "fixed", inset: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", background: C.green, color: C.cream, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}>
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "20px 14px 60px" }}>
        <div style={{ textAlign: "center", paddingTop: 8 }}>
          <span style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.cream }}>Birdie</span>
          <span style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.gold }}> Num Num</span>
        </div>
        {state === "loading" && <Centered text="Loading the live scorecard…" />}
        {state === "missing" && <Centered text="This live scorecard isn't available. The link may have been turned off, or the game ended more than 3 days ago." />}
        {final ? null : <ConnectionNotice feed={feed} what="These scores are" />}
        {state === "ok" && data && <Scorecard data={data} asOf={feed.stale && !final ? feed.at : null} />}
        <div style={{ textAlign: "center", color: C.sage, fontSize: 11, marginTop: 28, opacity: 0.7 }}>Read-only live view · refreshes automatically</div>
      </div>
    </div>
  );
}

function Centered({ text }: { text: string }) {
  return <div style={{ background: C.greenLight, borderRadius: 14, padding: 28, marginTop: 40, textAlign: "center", color: C.sage, fontSize: 15, lineHeight: 1.5 }}>{text}</div>;
}
function SectionTitle({ children }: { children: string }) {
  return <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2, fontWeight: 800, margin: "24px 4px 10px" }}>{children.toUpperCase()}</div>;
}

function Scorecard({ data, asOf }: { data: LiveFeed; asOf: Date | null }) {
  // 212.205: one set of results for the whole page; everything below only lays it out
  const r = useMemo(() => liveResults(data), [data]);
  const scrambleMatch = (data.game as { scramble_mode?: string | null }).scramble_mode === "match";
  const { game, players, teams: ts, cards } = r, gt = game.game_type, meta = game.holes_meta;
  const ended = game.status === "ended", isStab = gt === "stableford", isSkins = gt === "skins", isStroke = gt === "stroke";
  const strokeNet = isStroke && game.stroke_basis !== "gross"; // null/"net" => net
  const colorOf = (key: string | null | undefined) => { const i = (game.teams || []).findIndex((t) => t.key === key); return i < 0 ? null : teamColor(game.teams![i].name, i); };
  const teamLabel = (n: number) => (isSkins ? fmtSkins(n) : fmtHalf(n));   // 212.37: the shared skins printer

  const fmtLabel: Record<string, string> = { stableford: "Stableford", stroke: "Stroke play", match: "Singles match play", fourball: "Four-ball match play", skins: "Skins", trifecta: "Trifecta", alt_shot: "Alternate shot" };
  const teamFmt: Record<string, string> = { ...fmtLabel, match: "Team match play", fourball: "Four-ball", skins: "Team skins", stableford: "Team Stableford" };
  const label = ts ? teamFmt[gt] : fmtLabel[gt];

  const groups = ts
    ? ts.rows.map((t) => ({ title: t.name as string | null, color: colorOf(t.key), rows: liveOrder(r, players.filter((p) => p.team === t.key)) }))
    : [{ title: null as string | null, color: null as string | null, rows: liveOrder(r, players) }];
  // 212.205: somebody on no team was left out of a team game's scorecards, and whoever plays along out of the one-ball formats
  const oneBall = gt === "scramble" || gt === "alt_shot";
  const others = oneBall ? players.filter((p) => p.plays_along && !p.no_show) : ts ? players.filter((p) => !ts.rows.some((t) => t.key === p.team)) : [];
  if (oneBall) groups.length = 0;
  if (others.length) groups.push({ title: others.every((p) => p.plays_along) ? "Playing along" : "No team", color: null, rows: liveOrder(r, others) });
  const rightOf = (p: Player) => { const c = cards[p.id]; return isStab ? `${c.points} pts` : isSkins ? `${fmtSkins(r.skins[p.id] || 0)} skins` : !c.thru ? "—" : isStroke ? String(Math.round(strokeNet ? c.net : c.gross)) : toParStr(c.toPar); };

  return (
    <div>
      <div style={{ background: C.greenLight, borderRadius: 14, padding: "18px 18px 16px", marginTop: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.5, padding: "3px 8px", borderRadius: 999, background: ended || asOf ? "#3F3414" : "#1f7a52", color: ended || asOf ? "#E4CF86" : "#CFF5E2" }}>{ended ? "FINAL" : asOf ? `AS OF ${clockOf(asOf).toUpperCase()}` : "\u25cf LIVE"}</span>
          <span style={{ color: C.gold, fontSize: 11, letterSpacing: 1.5, fontWeight: 700 }}>{(label || gt).toUpperCase()}</span>
        </div>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.cream, marginTop: 10 }}>{game.name}</div>
        <div style={{ color: C.sage, fontSize: 13, marginTop: 4 }}>{game.course}{data.game.played_at ? ` · ${data.game.played_at}` : ""}</div>
      </div>

      <SectionTitle>How it works</SectionTitle>
      <div style={{ background: "rgba(201,162,39,0.10)", border: "1px solid rgba(201,162,39,0.45)", borderRadius: 12, padding: "12px 14px", color: "#EFE6CD", fontSize: 13, lineHeight: 1.55 }}>
        {summaryText(game, ts ? ts.rows.map((t) => t.name) : null)}
      </div>

      {game.game_type === "scramble" && <LiveScramble r={r} />}
      {game.game_type === "colosseum" && <LiveColosseum r={r} />}
      {game.game_type === "lowdown" && <LiveLowdown r={r} />}

      {ts && (
        <>
          <SectionTitle>Team scores</SectionTitle>
          <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: 14 }}>
            {ts.rows.map((t, i) => (
              <div key={t.key}>
                {i > 0 && <div style={{ height: 1, background: "#E8E2CE", margin: "12px 0" }} />}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 800, fontSize: 15 }}>
                      <span style={{ width: 11, height: 11, borderRadius: 6, background: colorOf(t.key) ?? C.sage, display: "inline-block" }} />{t.name}
                    </div>
                    <div style={{ color: C.faint, fontSize: 12, marginTop: 3 }}>{t.members.join(" · ")}</div>
                  </div>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 28, fontWeight: 800, color: i === 0 ? C.green : C.faint }}>{teamLabel(t.score)}</div>
                </div>
              </div>
            ))}
            {(() => {
              if ((gt === "trifecta" || gt === "match" || gt === "fourball") && ts.rows.length >= 2) {
                const top = ts.rows[0], bot = ts.rows[1];
                const unclaimed = ts.out;
                const cs = clinchState(top.score, bot.score, unclaimed);
                const noun = (n: number) => `match${n === 1 ? "" : "es"}`;
                const tail = "still out";
                return (
                  <>
                    <div style={{ borderTop: "1px solid #E8E2CE", marginTop: 12, paddingTop: 10, textAlign: "center", color: C.faint, fontSize: 12 }}>
                      {unclaimed > 0 ? <><b style={{ color: C.ink }}>{unclaimed}</b> {noun(unclaimed)} {tail}</> : ts.settled ? "All matches in" : r.matches.length ? "No match has a result" : "No matches set yet"}
                    </div>
                    {(cs.clinched || cs.canTie || (cs.decided && ts.settled > 0)) && (
                      <div style={{ marginTop: 10, background: cs.canTie ? C.noticeBg : cs.decided && !cs.leader ? "#F1EFE6" : "#E2F3E8", border: `1px solid ${cs.canTie ? C.gold : cs.decided && !cs.leader ? C.borderCard : "#5BB98A"}`, borderRadius: 10, padding: "9px 12px", textAlign: "center" }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: cs.canTie ? "#7A5A12" : cs.decided && !cs.leader ? C.ink : "#1A7A3C" }}>
                          {cs.decided ? (cs.leader ? `${top.name} wins, ${fmtHalf(top.score)}–${fmtHalf(bot.score)}` : "Match tied") : cs.canTie ? `${top.name} can’t be caught` : `${top.name} has won`}
                        </div>
                        {cs.clinched && !cs.decided && <div style={{ color: C.faint, fontSize: 11, marginTop: 2 }}>{fmtHalf(cs.lead)} ahead with {unclaimed} {tail} — unbeatable</div>}
                      </div>
                    )}
                    {!cs.clinched && !cs.canTie && !cs.decided && cs.lead > 0 && cs.needToClinch > 0 && (
                      <div style={{ color: "#8A6D12", fontSize: 12, fontWeight: 700, textAlign: "center", marginTop: 8 }}>{top.name} wins it with {cs.needToClinch} more {noun(cs.needToClinch)}</div>
                    )}
                  </>
                );
              }
              if (gt === "skins") {
                return ts.unclaimed > 0
                  ? <div style={{ borderTop: "1px solid #E8E2CE", marginTop: 12, paddingTop: 10, textAlign: "center", color: C.faint, fontSize: 12 }}>{ts.unclaimed} skin{ts.unclaimed === 1 ? "" : "s"} still in play</div>
                  : null;
              }
              return ts.out > 0 ? <div style={{ textAlign: "center", color: C.faint, fontSize: 12, marginTop: 10 }}>{ts.out} match{ts.out === 1 ? "" : "es"} still out</div> : null;
            })()}
          </div>
        </>
      )}

      <MatchupsBlock r={r} colorOfTeam={colorOf} />
      <SkinsCarry r={r} />
      <LatestScores groups={asOf ? [] : liveGroups(data, r)} />

      <SectionTitle>Scorecards</SectionTitle>
      {oneBall && r.sides.map((sd) => (
        // one ball a side: a card per SIDE or team. A player's own card is empty by construction (248110, 212.1)
        <SideRow key={sd.key} title={sd.title} colorDot={gt === "scramble" ? C.sage : colorOf(sd.team)} stat={sd.card} meta={meta}
          right={sd.card.thru ? String(sd.card.gross) : "\u2014"}
          status={gt === "scramble" ? (game.scramble_handicap === "gross" ? "gross" : `team hcp ${sd.handicap}${scrambleMatch ? (r.scramble!.teams.find((t) => t.key === sd.key)?.strokes ?? 0) > 0 ? ` · gets ${r.scramble!.teams.find((t) => t.key === sd.key)!.strokes}` : " · plays off 0" : ""}`) : sd.handicap != null ? `side hcp ${Math.round(sd.handicap)}` : ""}
          basis={gt === "scramble" ? { key: "team", label: scrambleMatch ? "vs opponent" : "team strokes" } : { key: "alt_side", label: "the side's strokes" }} />
      ))}
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.title && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "14px 2px 4px" }}>
              <span style={{ width: 11, height: 11, borderRadius: 6, background: g.color || C.sage, display: "inline-block" }} />
              <span style={{ color: C.cream, fontSize: 13, fontWeight: 800, letterSpacing: 1 }}>{g.title.toUpperCase()}</span>
            </div>
          )}
          {g.rows.map(({ player: p, pos }) => (
            <PlayerRow key={p.id} p={p} pos={pos} stat={cards[p.id]} meta={meta} right={rightOf(p)} status={r.status[p.id]} gameType={gt} strokeNet={strokeNet} setsFor={(si) => liveDots(r, p.id, si)} allowance={game.allowance_pct} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** One expandable scorecard row on the public page. Shared by the per-player and per-SIDE rows so
 *  the two look identical and the padding literal exists once, not once per component. */
const SCORE_ROW_CARD: React.CSSProperties = { background: C.card, borderRadius: 12, padding: "12px 14px", marginBottom: 8, cursor: "pointer" };

function SideRow({ title, colorDot, stat, meta, right, status, basis }: {
  title: string; colorDot: string | null; stat: PStat; meta: LiveMeta[]; right: string; status: string; basis: { key: string; label: string };
}) {
  const [open, setOpen] = useState(false);
  return (
    <div onClick={() => setOpen((o) => !o)} style={SCORE_ROW_CARD}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {colorDot ? <span style={{ width: 11, height: 11, borderRadius: 6, background: colorDot, display: "inline-block", flex: "none" }} /> : null}
        <span style={{ flex: 1, color: C.ink, fontWeight: 800, fontSize: 15, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{title}</span>
        <span style={{ color: C.ink, fontWeight: 800, fontSize: 15 }}>{right}</span>
        <span style={{ color: C.faint }}>{open ? "\u25b4" : "\u25be"}</span>
      </div>
      <div style={{ color: C.faint, fontSize: 11, marginTop: 4, marginLeft: colorDot ? 21 : 0 }}>
        {stat.thru ? `thru ${stat.thru} \u00b7 gross ${stat.gross}` : "not started"}{status ? ` \u00b7 ${status}` : ""}
      </div>
      {open && <PlayerDetail stat={stat} meta={meta} gameType="alt_shot" strokeNet={false} basis={basis} />}
    </div>
  );
}

function PlayerRow({ p, pos, stat, meta, right, status, gameType, strokeNet, setsFor, allowance }: { allowance?: number | null; p: Player; pos: string; stat: PStat; meta: LiveMeta[]; right: string; status: string; gameType: string; strokeNet: boolean; setsFor?: (si: number | null) => { key: string; strokes: number; gives: number; label: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div onClick={() => setOpen((o) => !o)} style={{ ...SCORE_ROW_CARD, borderRadius: 14, color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ minWidth: 22, color: C.faint, fontWeight: 700 }}>{pos}</span>
        <Avatar src={p.avatar_url} name={p.display_name} size={28} />
        <span style={{ flex: 1, fontWeight: 800, fontSize: 15 }}>{p.display_name}{p.no_show ? " (out)" : ""}</span>
        <span style={{ fontWeight: 800, color: C.green, marginRight: 8 }}>{right}</span>
        <span style={{ color: C.faint }}>{open ? "\u25b4" : "\u25be"}</span>
      </div>
      <div style={{ color: C.faint, fontSize: 11, marginTop: 4, marginLeft: 26 }}>
        {stat.thru ? `thru ${stat.thru} · gross ${stat.gross}` : "not started"}{status ? ` · ${status}` : ""}
      </div>
      {open && <PlayerDetail stat={stat} meta={meta} gameType={gameType} strokeNet={strokeNet} setsFor={setsFor} allowance={allowance} />}
    </div>
  );
}

function PlayerDetail({ stat, meta, gameType, strokeNet, setsFor, basis = { key: "course", label: "course hcp" }, allowance }: { allowance?: number | null; stat: PStat; meta: LiveMeta[]; gameType: string; strokeNet: boolean; basis?: { key: string; label: string }; setsFor?: (si: number | null) => { key: string; strokes: number; gives: number; label: string }[] }) {
  // Same three bases, same colours and the same labels as the app's cards (185.0). This card sits on
  // a cream panel, so the light-ground variants. Before this it drew ONE hardcoded orange row off the
  // full course handicap and never showed the basis the match was scored on.
  const BASIS_COLOR: Record<string, string> = {
    course: C.basisCourse, opponent: C.basisOpponent, group_low: C.basisGroupLow, alt_side: C.basisOpponent, team: C.basisOpponent,
    opponent2: "#7B4FA3", opponent3: "#7B4FA3",   // a second match's strokes, told apart from the first's
  };
  const glyphOf = (k: string) => (k.startsWith("opponent") ? "opponent" : k);
  const lblCell: React.CSSProperties = { textAlign: "left", padding: "3px 6px", fontWeight: 700 };
  const cCell: React.CSSProperties = { textAlign: "center", padding: "3px 4px", paddingLeft: 13, paddingRight: 2 };
  const totCell: React.CSSProperties = { textAlign: "center", padding: "3px 6px", fontWeight: 800, color: C.green };
  // Only an eighteen-hole card splits. A nine renders as a single row of nine: the old
  // Math.ceil(9/2) gave a 5/4 break labelled OUT and IN, which is wrong on both counts for a
  // back nine (holes 10-18). "TOT" is the honest label for a single-table card.
  const splits: [number, number, string][] = meta.length > 9
    ? [[0, Math.ceil(meta.length / 2), "OUT"], [Math.ceil(meta.length / 2), meta.length, "IN"]]
    : [[0, meta.length, "TOT"]];

  const grid = (from: number, to: number, label: string) => {
    const hs = stat.perHole.slice(from, to);
    const parSum = hs.reduce((a, h) => a + h.par, 0);
    const grossSum = hs.reduce((a, h) => a + (h.gross && h.gross > 0 ? h.gross : 0), 0);
    const ptsSum = hs.reduce((a, h) => a + (h.pts || 0), 0);
    return (
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12, minWidth: hs.length * 28 + 66 }}>
          <tbody>
            <tr style={{ color: C.faint }}><td style={lblCell}>Hole</td>{hs.map((h) => <td key={h.n} style={cCell}>{h.n}</td>)}<td style={totCell}>{label}</td></tr>
            <tr style={{ color: C.faint }}><td style={lblCell}>Par</td>{hs.map((h) => <td key={h.n} style={cCell}>{h.par}</td>)}<td style={cCell}>{parSum}</td></tr>
            <tr><td style={lblCell}>Score</td>{hs.map((h) => {
              const c = h.gross == null ? C.faint : h.gross < h.par ? "#1B7A4B" : h.gross === h.par ? "#1E5B8A" : "#C0392B";
              return (
                <td key={h.n} style={{ ...cCell, position: "relative", height: 34 }}>
                  <StrokeMarks gap={0} style={{ position: "absolute", left: 1, top: 2, bottom: 2 }} sets={setsFor ? setsFor(meta[stat.perHole.indexOf(h)]?.si ?? null).filter((r) => r.strokes > 0) : (h.recv ? [{ ...basis, strokes: Math.max(0, h.recv), gives: Math.max(0, -h.recv) }] : [])} />
                  <div style={{ fontWeight: 800, fontSize: 14, color: c }}>{h.gross && h.gross > 0 ? h.gross : "\u00b7"}</div>
                </td>
              );
            })}<td style={totCell}>{grossSum || "\u00b7"}</td></tr>
            {gameType !== "stroke" && gameType !== "alt_shot" && (
            <tr style={{ background: "#F4F0E1" }}><td style={{ ...lblCell, background: "transparent" }}>Points</td>{hs.map((h) => <td key={h.n} style={{ ...cCell, color: C.green, fontWeight: 700 }}>{h.gross && h.gross > 0 ? (h.pts ?? 0) : "\u00b7"}</td>)}<td style={{ ...cCell, color: C.green, fontWeight: 800 }}>{ptsSum}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  const chips: [string, string][] = [];
  if (stat.fairways != null) chips.push(["Fairways", stat.fairways]);
  if (stat.gir != null) chips.push(["GIR", stat.gir]);
  if (stat.putts != null) chips.push(["Putts", String(stat.putts)]);
  if (stat.penalties != null) chips.push(["Penalties", String(stat.penalties)]);

  return (
    <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 10, borderTop: `1px solid ${C.borderCard}`, paddingTop: 6 }}>
      {splits.map(([from, to, label]) => <React.Fragment key={label}>{grid(from, to, label)}</React.Fragment>)}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 13 }}>
        <span style={{ color: C.faint }}>Gross <b style={{ color: C.ink }}>{stat.gross || "\u00b7"}</b>{stat.thru ? <> · Net <b style={{ color: C.ink }}>{Math.round(stat.net)}</b></> : null}</span>
        {gameType === "alt_shot"
          ? <span style={{ color: C.faint }}>One ball per side</span>
          : gameType === "stroke"
          ? <span style={{ color: C.faint }}>Counts <b style={{ color: C.green }}>{strokeNet ? "net" : "gross"}</b></span>
          : <span style={{ color: C.faint }}>Stableford <b style={{ color: C.green }}>{stat.points} pts</b></span>}
      </div>
      {chips.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>{chips.map(([k, v]) => <div key={k} style={{ background: "#F2EEDF", borderRadius: 8, padding: "7px 11px", fontSize: 12 }}>{k} <b style={{ color: C.green }}>{v}</b></div>)}</div>}
      <div style={{ color: C.faint, fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>{(() => {
        const seen = new Map<string, string>();
        for (const m of meta) for (const r of (setsFor ? setsFor(m.si) : [])) if (!seen.has(r.key)) seen.set(r.key, r.label);
        if (!seen.size) seen.set(basis.key, basis.label);
        const back = !setsFor && stat.perHole.some((h) => h.recv < 0);   // a plus team gives strokes back
        return <>{Array.from(seen.entries()).map(([key, label]) => (
          <span key={key} style={{ marginRight: 10, display: "inline-flex", alignItems: "center", gap: 4 }}>{strokeGlyph(glyphOf(key), BASIS_COLOR[key], false, key)} {strokeKeyLabel(key, allowance, label)}</span>
        ))}<span>{back ? "(outlined = given back) " : ""}(two marks = two strokes). Net score: <b style={{ color: "#1B7A4B" }}>under par</b>, <b style={{ color: "#1E5B8A" }}>par</b>, <b style={{ color: "#C0392B" }}>over par</b>.</span></>;
      })()}</div>
    </div>
  );
}


function matchLabel(st: { thru: number; lead: number; result: string; noResult?: boolean; holesPlayed?: number }): { text: string; color: string } {
  const WIN = "#1B7A4B", LOSE = "#C0392B", TIE = "#1E5B8A", NEU = "#8B8775";
  if (st.thru === 0) return { text: unplayedLabel(st).toLowerCase(), color: NEU };
  if (st.result !== "") {
    if (st.lead === 0 || st.result === "AS") return { text: "halved", color: TIE };
    return st.lead > 0 ? { text: `won ${st.result}`, color: WIN } : { text: `lost ${st.result}`, color: LOSE };
  }
  if (st.lead === 0) return { text: "all square", color: TIE };
  return st.lead > 0 ? { text: `${st.lead} up`, color: WIN } : { text: `${-st.lead} dn`, color: LOSE };
}

// Every Trifecta leg on this page is labelled from the engine's own contest via the shared
// trifectaRowState, so the public page can never drift from Results (183.1). Before 183.1 the
// singles were recomputed here with matchStatus, which is count-based: a match won 4 & 2 on the
// 16th kept counting and rendered "won 4 UP" at 18 while Results said "4 & 2".
function contestLabel(c: { thru: number; lead: number; settled: boolean; result: string; noResult?: boolean; holesPlayed?: number }): { text: string; color: string; aSide: TrifectaRowSide; bSide: TrifectaRowSide } {
  const WIN = "#1B7A4B", TIE = "#1E5B8A", NEU = "#8B8775";
  const st = trifectaRowState(c);
  if (!c.thru) return { text: unplayedLabel(c).toLowerCase(), color: NEU, aSide: st.aSide, bSide: st.bSide };
  if (st.aSide === "level") return { text: c.settled ? "halved" : "all square", color: TIE, aSide: st.aSide, bSide: st.bSide };
  // Read from the WINNING/LEADING side, never the left player's. 184.0 highlighted the winner's name
  // but kept the old left-player wording, so a row could show Christopher's name in bold green next
  // to "lost 4 & 3" — two opposite signals. The highlight says WHO; this says what.
  const text = c.settled ? `won ${st.label}` : `${st.label.replace(" UP", "")} up`;
  return { text, color: WIN, aSide: st.aSide, bSide: st.bSide };
}

function teamLegLabel(st: { lead: number; thru: number; result: string; settled: boolean; noResult?: boolean; holesPlayed?: number }, teamA: string, teamB: string): { text: string; color: string } {
  const WIN = "#1B7A4B", TIE = "#1E5B8A", NEU = "#8B8775";
  const { lead, thru } = st, result = st.settled ? st.result || "" : "";
  if (thru === 0) return { text: unplayedLabel(st).toLowerCase(), color: NEU };
  if (result === "Halved") return { text: "halved", color: TIE };
  if (result && result !== "") return { text: `${(lead > 0 ? teamA : teamB) || "Team"} won ${result}`, color: WIN };
  if (lead === 0) return { text: "all square", color: TIE };
  return { text: `${(lead > 0 ? teamA : teamB) || "Team"} ${Math.abs(lead)} up`, color: WIN };
}

/** 212.206 (owner, mockup 2): when each group's scores last arrived, and a notice once they stop for half an hour. Not shown while
 * this phone itself has lost its connection: then nothing can be said about the groups. */
const agoText = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} ${m < 120 ? "hour" : "hours"}${m % 60 ? ` ${m % 60} min` : ""}`);
function LatestScores({ groups }: { groups: LiveGroup[] }) {
  if (!groups.length) return null;
  return <>
    <SectionTitle>Latest scores</SectionTitle>
    <div data-latest-scores style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "8px 12px" }}>
      {groups.map((g, i) => <div key={g.n ?? "all"} data-group={g.n ?? "all"} style={{ borderTop: i ? "1px solid #E8E2CE" : "none", padding: "8px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}><b>{g.n != null ? `Group ${g.n}` : "Everyone"} · {g.done ? "finished" : `thru ${g.thru}`}</b>{g.quiet == null ? <span style={{ color: C.faint }}>Last score {clockOf(g.last!)}</span> : null}</div>
        {g.quiet != null ? <div data-no-new-scores style={{ background: C.noticeBg, border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", marginTop: 8, fontSize: 14, lineHeight: 1.4 }}><b>No new scores for {agoText(g.quiet)}</b><br />Last score received {clockOf(g.last!)}</div> : null}
      </div>)}
    </div>
    <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.5, margin: "8px 4px 0" }}>Scores appear when a group’s phone has signal. Some courses have weak spots.</div>
  </>;
}

function MatchupsBlock({ r, colorOfTeam }: { r: LiveResults; colorOfTeam: (key: string | null | undefined) => string | null }) {
  const { game, legs } = r, gt = game.game_type;
  if (gt !== "match" && gt !== "fourball" && gt !== "trifecta" && gt !== "alt_shot") return null;
  const byId = Object.fromEntries(r.players.map((p) => [p.id, p])), pairings = game.pairings, foursomes = game.foursomes || [];
  const colorOf = (id?: string | null) => colorOfTeam(id ? byId[id]?.team : null);
  const teamNameOf = (id?: string | null) => { const k = id ? byId[id]?.team : null; return k ? ((game.teams || []).find((t) => t.key === k)?.name || k) : ""; };
  const nm = (id?: string | null) => (id ? (byId[id]?.display_name || "\u2014") : "\u2014");
  const sq = (color: string | null) => color ? <span style={{ width: 9, height: 9, borderRadius: 6, background: color, display: "inline-block", flex: "none" }} /> : null;
  const nameStyle: React.CSSProperties = { fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  const cardStyle: React.CSSProperties = { background: C.card, borderRadius: 14, color: C.ink, padding: "12px 14px", marginTop: 8 };

  const SIDE_EMPHASIS: Record<TrifectaRowSide, React.CSSProperties> = {
    won: { fontWeight: 800, color: "#1B7A4B" },
    leads: { fontWeight: 700, color: "#1B7A4B" },
    lost: { fontWeight: 500, color: "#8B8775" },
    trails: { fontWeight: 700 },
    level: { fontWeight: 700 },
  };
  const Leg = (key: string, first: boolean, leftIds: string[], rightIds: string[], label: { text: string; color: string }, tag?: string, sides?: { aSide: TrifectaRowSide; bSide: TrifectaRowSide }) => (
    <div key={key} style={{ display: "flex", alignItems: "center", padding: "8px 0", borderTop: first ? "none" : `1px solid ${C.line}` }}>
      {tag && <span style={{ color: C.faint, fontSize: 11, fontWeight: 700, width: 48, flex: "none" }}>{tag}</span>}
      <span style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>{sq(colorOf(leftIds[0]))}<span style={{ ...nameStyle, ...(sides ? SIDE_EMPHASIS[sides.aSide] : null) }}>{leftIds.map(nm).join(" & ")}</span></span>
      <span style={{ color: "#B8B19A", fontSize: 11, fontWeight: 700, padding: "0 6px", flex: "none" }}>vs</span>
      <span style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0, justifyContent: "flex-end" }}><span style={{ ...nameStyle, textAlign: "right", ...(sides ? SIDE_EMPHASIS[sides.bSide] : null) }}>{rightIds.map(nm).join(" & ")}</span>{sq(colorOf(rightIds[0]))}</span>
      <span style={{ fontWeight: 800, fontSize: 13, minWidth: 64, paddingLeft: 8, textAlign: "right", flex: "none", color: label.color }}>{label.text}</span>
    </div>
  );

  // every matchup number is a leg of the page's one result (lib/live-results), held against the engines in CI
  let body: React.ReactNode = null;

  if (gt === "match") {
    const prs = pairings;
    if (!prs.length) return null;
    body = (
      <div style={cardStyle}>
        {prs.map((pr, i) => {
          const leg = legs.find((l) => l.aIds[0] === pr.a && l.bIds[0] === pr.b);
          const lbl = leg ? contestLabel(leg) : { text: "not started", color: "#8B8775", aSide: "level" as TrifectaRowSide, bSide: "level" as TrifectaRowSide };
          return Leg(`m${i}`, i === 0, [pr.a as string], [pr.b as string], lbl, undefined, lbl);
        })}
      </div>
    );
  } else if (gt === "fourball") {
    if (!foursomes.length) return null;
    body = <>{foursomes.map((f, i) => {
      const aIds = f.a, bIds = f.b;
      if (!aIds.length || !bIds.length) return null;
      const leg = legs.find((l) => l.kind === "fourball" && l.aIds.join() === aIds.join() && l.bIds.join() === bIds.join());
      const st: Pick<LiveLeg, "lead" | "thru" | "result" | "settled" | "noResult" | "holesPlayed"> = leg || { lead: 0, thru: 0, result: "", settled: false };
      const lbl = teamLegLabel(st, teamNameOf(aIds[0]), teamNameOf(bIds[0]));
      return (
        <div key={`f${i}`} style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontWeight: 800, fontSize: 14 }}><span>{f.name || `Foursome ${i + 1}`}</span><span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{st.thru ? `thru ${st.thru}` : unplayedLabel(st).toLowerCase()}</span></div>
          {Leg(`f${i}r`, true, aIds, bIds, lbl)}
        </div>
      );
    })}</>;
  } else if (gt === "alt_shot") {
    // One ball per SIDE: no individual matchups to draw and no per-player strokes. The side handicap
    // is the difference between the two sides and both partners share it. The leg comes from
    // lib/live-scoring, which reads the side-owned store (0140/0141) exposed to this page by 0151 —
    // before that the format could not be shown publicly at all.
    if (!foursomes.length) return null;
    body = <>{foursomes.map((f, i) => {
      const aIds = f.a, bIds = f.b;
      if (!aIds.length || !bIds.length) return null;
      const leg = legs.find((l) => l.kind === "team" && l.aIds.join() === aIds.join() && l.bIds.join() === bIds.join());
      const st: Pick<LiveLeg, "lead" | "thru" | "result" | "settled" | "noResult" | "holesPlayed"> = leg || { lead: 0, thru: 0, result: "", settled: false };
      const lbl = teamLegLabel(st, teamNameOf(aIds[0]), teamNameOf(bIds[0]));
      return (
        <div key={`as${i}`} style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontWeight: 800, fontSize: 14 }}><span>{f.name || `Foursome ${i + 1}`}</span><span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{st.thru ? `thru ${st.thru}` : unplayedLabel(st).toLowerCase()}</span></div>
          {Leg(`as${i}r`, true, aIds, bIds, lbl)}
        </div>
      );
    })}</>;
  } else {
    if (!foursomes.length) return null;
    const mode = game.team_score_mode || "best_ball";
    body = <>{foursomes.map((f, i) => {
      const aIds = f.a, bIds = f.b;
      if (!aIds.length || !bIds.length) return null;
      const mine = legs.filter((l) => l.aIds.every((x) => aIds.includes(x)) && l.bIds.every((x) => bIds.includes(x)));
      const singles = mine.filter((c) => c.kind === "single");
      const team = mine.find((c) => c.kind === "team");
      const tri = { thru: Math.max(0, ...mine.map((c) => c.thru)), noResult: mine.some((c) => c.noResult), holesPlayed: Math.max(0, ...mine.map((c) => c.holesPlayed ?? 0)) };
      return (
        <div key={`t${i}`} style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontWeight: 800, fontSize: 14 }}><span>{f.name || `Foursome ${i + 1}`}</span><span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{tri.thru ? `thru ${tri.thru}` : unplayedLabel(tri).toLowerCase()}</span></div>
          {singles.map((c, si) => {
            const lbl = contestLabel(c);
            return Leg(`t${i}s${si}`, si === 0, [c.aIds[0]], [c.bIds[0]], lbl, "Single", lbl);
          })}
          {team && (() => {
            const lbl = teamLegLabel(team, teamNameOf(aIds[0]), teamNameOf(bIds[0]));
            return (
              <div style={{ background: "#F4F0E1", borderRadius: 8, padding: "8px 10px", marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Team point <span style={{ color: C.faint, fontWeight: 500 }}>({mode === "aggregate" ? "aggregate" : "better ball"})</span></span>
                <span style={{ fontWeight: 800, fontSize: 13, color: lbl.color }}>{lbl.text}</span>
              </div>
            );
          })()}
        </div>
      );
    })}</>;
  }

  return (<><SectionTitle>Matchups</SectionTitle>{body}</>);
}

function SkinsCarry({ r }: { r: LiveResults }) {
  if (!r.carry) return null;   // 212.36: only individual skins with ties carried have a field-wide pot
  const { carried, big: bigWins, atEnd } = r.carry;
  if (!carried.length && !bigWins.length && atEnd <= 0) return null;
  return (
    <>
      <SectionTitle>Carryovers</SectionTitle>
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "12px 14px", fontSize: 13, lineHeight: 1.5 }}>
        {carried.length > 0 && <div>Holes tied and carried: <b>{carried.join(", ")}</b>.</div>}
        {bigWins.map((b) => <div key={b.hole} style={{ marginTop: 4 }}>{b.who} took a <b>{b.value}-skin</b> pot on hole {b.hole}.</div>)}
        {atEnd > 0 && <div style={{ marginTop: 4, color: C.faint }}>{atEnd} skin{atEnd === 1 ? "" : "s"} still in the pot.</div>}
      </div>
    </>
  );
}


/** 212.136: the Colosseum on the live page — the same engine as the app (lib/colosseum): the table, one row a player. */
function LiveColosseum({ r }: { r: LiveResults }) {
  const { game } = r, st = r.colosseum!;
  if (st.rows.length < 2) return null;
  const half = fmtHalf;   // the page's own half printer (the same rule as lib/colosseum fmtHalf)
  const decided = st.matches.filter((m) => m.status.decided).length;
  const th: React.CSSProperties = { color: C.faint, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "4px 10px" };
  const td: React.CSSProperties = { borderTop: `1px solid ${C.line}`, padding: "6px 12px", textAlign: "right", fontSize: 13, fontVariantNumeric: "tabular-nums" };
  return (
    <>
      <SectionTitle>{`Colosseum${game.teams && game.teams.length === 2 ? " · side v side" : ""} · ${st.rows.length} players · ${decided} of ${st.matchCount} matches decided`}</SectionTitle>
      {/* 212.142: once the game is over, the top of the table is named — "Champion of the Colosseum" */}
      {game.status === "ended" && st.rows[0]?.played ? (
        <div data-live-colosseum-champion style={{ color: C.cream, fontSize: 14, fontWeight: 800, margin: "4px 0 8px" }}>
          {(() => { const lead = st.rows.filter((r) => r.rank === st.rows[0].rank); return lead.length > 1 ? `${lead.map((r) => r.name).join(" and ")} share the Colosseum crown` : `${lead[0].name} is Champion of the Colosseum`; })()}
        </div>
      ) : null}
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "8px 12px" }} data-live-colosseum>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Player</th><th style={th}>W</th><th style={th}>L</th><th style={th}>H</th><th style={th}>Pts</th><th style={th}>Holes</th></tr></thead>
          <tbody>{st.rows.map((r) => (
            <tr key={r.key}>
              <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>{r.pos}</td>
              <td style={{ ...td, textAlign: "left", fontWeight: 700 }}>{r.name}</td>
              <td style={td}>{r.won}</td><td style={td}>{r.lost}</td><td style={td}>{r.halved}</td>
              <td style={{ ...td, fontWeight: 800 }}>{half(r.points)}</td>
              <td style={td}>{r.holes > 0 ? `+${r.holes}` : r.holes}</td>
            </tr>
          ))}</tbody>
        </table>
        <div style={{ color: C.faint, fontSize: 11, marginTop: 6, lineHeight: 1.5 }}>1 point a win, ½ a halve; a match still in play counts as it stands. Ties: the matches between the tied players, then holes up.</div>
      </div>
    </>
  );
}

/** 212.141: the Lowdown on the live page — the same engine as the app (lib/lowdown): the team leaderboard, the round-robin
 *  table, or the matches. Fixed-layout tables at full width (no sideways scroll on a phone). */
function LiveLowdown({ r: res }: { r: LiveResults }) {
  const { players } = res, meta = res.game.holes_meta, r = res.lowdown!;
  if (!r.cards.length) return null;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const short = shortNamer(players);   // first names unless two share one (lib/short-names)
  const name = (id: string) => short(byId[id]?.display_name, "?");
  const toPar = (x: number) => (x === 0 ? "E" : x > 0 ? `+${x}` : String(x));
  const th: React.CSSProperties = { color: C.faint, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "8px 0" };
  const td: React.CSSProperties = { borderTop: `1px solid ${C.line}`, padding: "8px 0", textAlign: "right", fontSize: 13, fontVariantNumeric: "tabular-nums" };
  const clip: React.CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  const best = lowdownSubtitle(r.count, r.pool);
  return (
    <>
      <SectionTitle>{`Lowdown · ${best} · ${r.cards.length} teams`}</SectionTitle>
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: "8px 12px" }} data-live-lowdown>
        {r.mode === "stroke" ? (
          <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
            <colgroup><col style={{ width: "12%" }} /><col style={{ width: "52%" }} /><col style={{ width: "14%" }} /><col style={{ width: "22%" }} /></colgroup>
            <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>Thru</th><th style={th}>Net</th></tr></thead>
            <tbody>{r.board.map((c) => (
              <tr key={c.key}>
                <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>{c.pos}</td>
                <td style={{ ...td, textAlign: "left", ...clip }}><b>{c.name}</b><span style={{ display: "block", color: C.faint, fontSize: 11, ...clip }}>{c.members.map(name).join(" · ")}</span></td>
                <td style={td}>{c.thru || "—"}</td>
                <td style={{ ...td, fontWeight: 800 }}>{c.thru ? toPar(c.toPar) : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : r.standings.length ? (
          <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
            <colgroup><col style={{ width: "11%" }} /><col style={{ width: "41%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "10%" }} /><col style={{ width: "11%" }} /></colgroup>
            <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>W</th><th style={th}>L</th><th style={th}>H</th><th style={th}>Pts</th><th style={th}>Holes</th></tr></thead>
            <tbody>{r.standings.map((s) => (
              <tr key={s.key}>
                <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>{s.pos}</td>
                <td style={{ ...td, textAlign: "left", ...clip }}><b>{s.name}</b><span style={{ display: "block", color: C.faint, fontSize: 11, ...clip }}>{s.members.map(name).join(" · ")}</span></td>
                <td style={td}>{s.won}</td><td style={td}>{s.lost}</td><td style={td}>{s.halved}</td>
                <td style={{ ...td, fontWeight: 800 }}>{fmtHalf(s.points)}</td>
                <td style={td}>{s.holes > 0 ? `+${s.holes}` : s.holes}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : (
          r.matches.map((m) => (
            <div key={`${m.a}-${m.b}`} style={{ borderTop: `1px solid ${C.line}`, padding: "8px 0" }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{m.name ? `${m.name} · ` : ""}{m.aName} v {m.bName}</div>
              {/* 212.188: the match's ledger — both teams hole by hole, as in the app */}
              {m.status.thru > 0 ? <div style={{ marginTop: 6 }}><LowdownMatchLedger a={r.cards.find((c) => c.key === m.a)!} b={r.cards.find((c) => c.key === m.b)!} match={m} holes={meta as { n: number; par: number }[]} nameOf={(k) => name(k)} /></div> : null}
              <div style={{ color: C.faint, fontSize: 12 }}>{noSplit(m.status.thru === 0 ? unplayedLabel(m.status) : m.status.decided ? (m.status.lead === 0 ? "Halved" : `${m.status.lead > 0 ? m.aName : m.bName} won ${m.status.result}`) : m.status.lead === 0 ? `All square thru ${m.status.thru}` : `${m.status.lead > 0 ? m.aName : m.bName} ${Math.abs(m.status.lead)} UP thru ${m.status.thru}`)}</div>
            </div>
          ))
        )}
        <div style={{ color: C.faint, fontSize: 11, marginTop: 6, lineHeight: 1.5 }}>Own ball, net; each hole a team counts its best {r.count}.{r.rotation ? " Uneven teams sit one player out a hole, in turn." : ""}</div>
      </div>
    </>
  );
}

/** 211.1: a scramble on the live page — the app's own results (lib/scramble-game): the leaderboard or the matches. */
function LiveScramble({ r }: { r: LiveResults }) {
  const { gross, teams, board, matches, mode } = r.scramble!;
  const toPar = (x: number) => (x === 0 ? "E" : x > 0 ? `+${x}` : String(x));
  if (!teams.length) return null;
  if (mode === "match") {
    return (
      <>
        <SectionTitle>Scramble matches</SectionTitle>
        <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: 14 }} data-live-scramble>
          {matches.map(({ groupId, a, b, line }) => (
            <div key={groupId} style={{ marginBottom: 10 }}><div style={{ fontWeight: 800, fontSize: 15 }}>{noSplit(line)}</div>
              <div style={{ color: C.faint, fontSize: 12, marginTop: 3 }}>{a.name}: {a.memberNames.join(" · ")} — {b.name}: {b.memberNames.join(" · ")}</div></div>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <SectionTitle>{`Scramble leaderboard · ${gross ? "gross" : "net"}`}</SectionTitle>
      <div style={{ background: C.card, borderRadius: 14, color: C.ink, padding: 14 }} data-live-scramble>
        {board.map((row, i) => {
          const t = teams.find((x) => x.key === row.key)!;
          return (
            <div key={row.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: i ? "1px solid #E8E2CE" : "none", padding: "8px 12px" }}>
              <div><div style={{ fontWeight: 800, fontSize: 15 }}>{row.pos} · {row.name}</div><div style={{ color: C.faint, fontSize: 12, marginTop: 2 }}>{t.memberNames.join(" · ")}{row.thru ? ` · thru ${row.thru}` : ""}</div></div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800, color: i === 0 && row.thru ? C.green : C.faint }}>{row.thru ? toPar(gross ? row.grossToPar : row.netToPar) : "—"}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
