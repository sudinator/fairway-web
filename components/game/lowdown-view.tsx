"use client";
/**
 * The Lowdown on the game screen (212.141, owner — spec: specs/colosseum-and-lowdown.md). Numbers from lib/lowdown —
 * the same as the recap, the live page and the Cup. Nothing here enters a score: everyone keeps their own card on the
 * existing group scorecard.
 *   * Stroke play: the team leaderboard — Pos, team, thru, net to par. Tap a team for its card, hole by hole: every
 *     member's net, the scores that counted in bold, a sit-out marked "out", the team's total for the hole.
 *   * Match play: two teams → the match; three or more → the round-robin table (the Colosseum's rule) and every match.
 *   * Ryder Cup: the standard BNN team score (TeamRunningScore) and each group's match.
 * Every table is fixed-layout at full width (212.140: nothing scrolls sideways on a phone).
 */
import { CountedMark } from "@/components/game/counted-mark";
import React, { useState } from "react";
import { unplayedLabel, C } from "@/lib/golf";
import { Eyebrow, btn } from "@/components/ui";
import { lowdownResults, lowdownSubtitle, lowdownSidePoints, type LowdownTeamCard, type LowdownMatch } from "@/lib/lowdown";
import { matchStateLabel } from "@/lib/head-to-head";
import { TeamRunningScore } from "@/components/game/scoring-views";
import { IndividualLeaderboard } from "@/components/game/individual-leaderboard";
import { ResultsSection } from "@/components/game/colosseum-view";
import { fmtHalf } from "@/lib/colosseum";
import { pkey } from "@/lib/game-shape";
import { shortNamer } from "@/lib/short-names";
import { LowdownMatchLedger } from "@/components/game/lowdown-ledger";   // 212.188
import { teamColour } from "@/lib/game-colors";
import type { Game, Player } from "@/lib/game-types";

const toPar = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : String(n));
const clip: React.CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const wrap: React.CSSProperties = { whiteSpace: "normal", overflowWrap: "anywhere" };
/** 212.143: a team's name where space is tight — "Sud +3" for 3–4 players, the full name for a pair or a nickname */
const tight = (t: { name: string; short?: string; members: string[] }) => (t.members.length >= 3 && t.short ? t.short : t.name);
const th: React.CSSProperties = { color: C.sage, fontSize: 11, fontWeight: 700, textAlign: "right", padding: "8px 0" };
const td: React.CSSProperties = { borderTop: `1px solid ${C.borderGreen}`, padding: "8px 0", textAlign: "right", fontSize: 13, color: C.cream, fontVariantNumeric: "tabular-nums" };

export function LowdownView({ game, players, user, embedded = false }: { game: Game; players: Player[]; user: { id: string };
  /** inside LowdownResults, whose section heading names it — no eyebrow, no top margin */
  embedded?: boolean }) {
  const r = lowdownResults(game as never, players as never);
  const [open, setOpen] = useState<string | null>(null);
  const [openMatch, setOpenMatch] = useState<string | null>(null);   // 212.188: a match's ledger ("a-b")
  const me = players.find((p) => p.user_id === user.id);
  const myKey = me ? pkey(me) : null;
  const mine = r.cards.find((c) => myKey && c.members.includes(myKey)) ?? null;
  const nameOf = (k: string) => players.find((p) => pkey(p) === k)?.display_name ?? "—";
  // first names, unless two players share one (lib/short-names — the one shortening rule)
  const short = shortNamer(players);
  const members = (c: { members: string[] }) => c.members.map((k) => short(nameOf(k))).join(" · ");
  const best = lowdownSubtitle(r.count, r.pool);
  const opened = open ? r.cards.find((c) => c.key === open) : null;
  if (!r.cards.length) return <div data-lowdown-view style={{ color: C.sage, fontSize: 13, marginTop: embedded ? 8 : 18 }}>The teams aren&apos;t made yet — Setup → Teams.</div>;
  if (opened) return <TeamCard game={game} card={opened} nameOf={(k) => short(nameOf(k))} onBack={() => { setOpen(null); }} />;
  // 212.188 (owner, Dec 27: "I cannot see the scores for the opposing team … I cannot follow how we got there"): tap a
  // match → its ledger, both teams hole by hole; each team's card is one tap further
  const om = openMatch ? r.matches.find((m) => `${m.a}-${m.b}` === openMatch) : null;
  if (om) {
    const a = r.cards.find((c) => c.key === om.a)!, b = r.cards.find((c) => c.key === om.b)!;
    const ts = Array.isArray(game.teams) && game.teams.length === 2 ? (game.teams as { key: string; name: string; color?: string | null }[]) : null;
    const colA = ts && a.side === "a" ? teamColour(ts[0], 0) : undefined, colB = ts && b.side === "b" ? teamColour(ts[1], 1) : undefined;
    return (
      <div data-lowdown-match-ledger style={{ marginTop: embedded ? 8 : 18 }}>
        <button type="button" data-lowdown-back onClick={() => setOpenMatch(null)} style={{ ...btn(false), fontSize: 13 }}>‹ Lowdown</button>
        <div style={{ color: C.cream, fontSize: 15, fontWeight: 800, marginTop: 8 }}>{om.name ? `${om.name} · ` : ""}{a.name} v {b.name}</div>
        <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{om.status.thru === 0 ? unplayedLabel(om.status) : matchStateLabel(om.status, om.status.lead)}{!om.status.decided && om.status.thru ? ` · thru ${om.status.thru}` : ""} · {best}</div>
        <div style={{ marginTop: 8 }}><LowdownMatchLedger a={a} b={b} match={om} holes={(game.holes_meta || []) as { n: number; par: number }[]} nameOf={(k) => short(nameOf(k))} aColor={colA} bColor={colB} /></div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button type="button" data-lowdown-open-card={a.key} onClick={() => setOpen(a.key)} style={{ ...btn(false), flex: 1, fontSize: 12 }}>{a.name} card ›</button>
          <button type="button" data-lowdown-open-card={b.key} onClick={() => setOpen(b.key)} style={{ ...btn(false), flex: 1, fontSize: 12 }}>{b.name} card ›</button>
        </div>
      </div>
    );
  }

  const head = embedded
    ? <div style={{ color: C.sage, fontSize: 11 }}>{r.cards.length} teams · {best}{r.rotation ? " · sit-outs rotate" : ""}</div>
    : <Eyebrow>LOWDOWN · {best.toUpperCase()} · {r.mode === "stroke" ? "NET" : r.cup ? "RYDER CUP" : r.cards.length > 2 ? "EVERYONE PLAYS EVERYONE" : "TEAM V TEAM"}</Eyebrow>;

  return (
    <div data-lowdown-view style={{ marginTop: embedded ? 8 : 18 }}>
      {head}
      {r.cup && Array.isArray(game.teams) && game.teams.length === 2 ? (() => {
        const sp = lowdownSidePoints(r.matches, r.cards);
        return <div style={{ marginTop: 8 }}><TeamRunningScore label="LOWDOWN · RUNNING SCORE" teams={[game.teams[0], game.teams[1]]} decided={{ A: sp.decidedA, B: sp.decidedB }} projected={{ A: sp.A, B: sp.B }} out={sp.open} /></div>;
      })() : null}
      {r.mode === "stroke" ? (
        <table data-lowdown-board style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse", marginTop: 8 }}>
          <colgroup><col style={{ width: "11%" }} /><col style={{ width: "53%" }} /><col style={{ width: "14%" }} /><col style={{ width: "22%" }} /></colgroup>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>Thru</th><th style={th}>Net</th></tr></thead>
          <tbody>
            {r.board.map((c) => (
              <tr key={c.key} data-lowdown-row={c.key} onClick={() => setOpen(c.key)} style={{ cursor: "pointer", background: mine?.key === c.key ? C.greenLight : undefined }}>
                <td style={{ ...td, textAlign: "left", color: mine?.key === c.key ? C.cream : C.gold, fontFamily: "Georgia, serif", fontWeight: 800 }}>{c.pos}</td>
                {/* 212.143: the team is its players — the name wraps rather than "…"; a nicknamed team shows its players under it */}
                <td style={{ ...td, textAlign: "left", ...wrap }}><b>{c.name}</b>{c.nick ? <span style={{ display: "block", color: C.sage, fontSize: 11, ...wrap }}>{members(c)}</span> : null}</td>
                <td style={td}>{c.thru || "—"}</td>
                <td style={{ ...td, fontWeight: 800 }}>{c.thru ? toPar(c.toPar) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : r.standings.length ? (
        <table data-lowdown-table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse", marginTop: 8 }}>
          <colgroup><col style={{ width: "10%" }} /><col style={{ width: "40%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "11%" }} /><col style={{ width: "12%" }} /></colgroup>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>Pos</th><th style={{ ...th, textAlign: "left" }}>Team</th><th style={th}>W</th><th style={th}>L</th><th style={th}>H</th><th style={th}>Pts</th><th style={th}>Holes</th></tr></thead>
          <tbody>
            {r.standings.map((s) => (
              <tr key={s.key} data-lowdown-row={s.key} onClick={() => setOpen(s.key)} style={{ cursor: "pointer", background: mine?.key === s.key ? C.greenLight : undefined }}>
                <td style={{ ...td, textAlign: "left", color: mine?.key === s.key ? C.cream : C.gold, fontFamily: "Georgia, serif", fontWeight: 800 }}>{s.pos}</td>
                <td style={{ ...td, textAlign: "left", ...clip }}><b>{s.name}</b><span style={{ display: "block", color: C.sage, fontSize: 11, ...clip }}>{members(s)}</span></td>
                <td style={td}>{s.won}</td><td style={td}>{s.lost}</td><td style={td}>{s.halved}</td>
                <td style={{ ...td, color: mine?.key === s.key ? C.cream : C.gold, fontFamily: "Georgia, serif", fontWeight: 800 }}>{fmtHalf(s.points)}</td>
                <td style={td}>{s.holes > 0 ? `+${s.holes}` : s.holes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {r.mode === "match" ? (
        <div data-lowdown-matches style={{ marginTop: 10 }}>
          {r.matches.map((m) => <MatchRow key={`${m.a}-${m.b}`} m={m} cards={r.cards} mineKey={mine?.key ?? null} members={members} onOpen={() => setOpenMatch(`${m.a}-${m.b}`)} />)}
        </div>
      ) : null}
      <div style={{ color: C.sage, fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>
        Own ball, net off each player&apos;s card; each hole a team counts its {r.count === 1 ? "best net score" : `best ${r.count} net scores`}{r.mode === "stroke" ? `, shown to par through the holes it has completed` : "; the lower team total wins the hole"}.
        {r.rotation ? " Uneven teams sit one player out a hole, in turn." : ""} {r.mode === "match" ? "Tap a match for its hole-by-hole ledger, both teams." : "Tap a team for its card."}
      </div>
    </div>
  );
}

function MatchRow({ m, cards, mineKey, members, onOpen }: { m: LowdownMatch; cards: LowdownTeamCard[]; mineKey: string | null; members: (c: { members: string[] }) => string; onOpen: (k: string) => void }) {
  const a = cards.find((c) => c.key === m.a)!, b = cards.find((c) => c.key === m.b)!;
  const viewerB = mineKey === m.b;
  const [left, right, lead] = viewerB ? [b, a, -m.status.lead] : [a, b, m.status.lead];
  const state = m.status.thru === 0 ? unplayedLabel(m.status) : matchStateLabel(m.status, lead);
  return (
    <div data-lowdown-match style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", marginTop: 8 }}>
      {/* gold never on greenLight (DISPLAY_RULES 7): the match name in sage */}
      {m.name ? <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>{m.name.toUpperCase()}</div> : null}
      <div data-lowdown-match-open onClick={() => onOpen(left.key)} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", cursor: "pointer", padding: "8px 0" }}>
        {/* 212.143: two teams of 3–4 don't fit side by side — "Sud +3 v Patel +3", the full line-ups below */}
        <span style={{ color: C.cream, fontWeight: 800, fontSize: 14, flex: 1, minWidth: 0, ...wrap }}>{tight(left)} v {tight(right)}</span>
        <span style={{ color: C.cream, fontWeight: 800, fontSize: 14, whiteSpace: "nowrap" }}>{state}{!m.status.decided && m.status.thru ? <span style={{ color: C.sage, fontWeight: 500, fontSize: 12 }}> thru {m.status.thru}</span> : null}</span>
      </div>
      <div style={{ color: C.sage, fontSize: 11, ...wrap }}>{(left as { nick?: boolean }).nick ? members(left) : left.name} v {(right as { nick?: boolean }).nick ? members(right) : right.name}</div>
      {/* 212.142: at 3 v 3 / 4 v 4 the teams play as separate groups, so one can be a hole or two ahead — the match
          counts the holes both have finished, and says where each team is */}
      {!m.status.decided && left.thru !== right.thru ? (
        <div data-lowdown-match-thru style={{ color: C.sage, fontSize: 11, marginTop: 2, ...clip }}>{tight(left)} thru {left.thru} · {tight(right)} thru {right.thru}</div>
      ) : null}
    </div>
  );
}

/** One team's card, hole by hole: each member's net (the counted ones highlighted green), sit-outs marked, the team's hole total. */
function TeamCard({ game, card, nameOf, onBack }: { game: Game; card: LowdownTeamCard; nameOf: (k: string) => string; onBack: () => void }) {
  const holes = game.holes_meta || [];
  const memberW = Math.floor(60 / Math.max(1, card.members.length));
  return (
    <div data-lowdown-team-card style={{ marginTop: 18 }}>
      <button type="button" data-lowdown-back onClick={onBack} style={{ ...btn(false), fontSize: 13 }}>‹ Lowdown</button>
      <div style={{ color: C.cream, fontSize: 15, fontWeight: 800 }}>{card.name}<span style={{ color: C.sage, fontSize: 12, fontWeight: 500 }}> · {card.thru ? `${toPar(card.toPar)} net thru ${card.thru}` : "no complete hole yet"}</span></div>
      <div style={{ background: C.card, color: C.ink, borderRadius: 12, padding: "8px 0", marginTop: 8 }}>
        <table data-lowdown-card-table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}>
          <colgroup><col style={{ width: "16%" }} />{card.members.map((k) => <col key={k} style={{ width: `${memberW}%` }} />)}<col style={{ width: `${84 - memberW * card.members.length}%` }} /></colgroup>
          <thead><tr>
            {/* 212.142: the scorecards' conventions (item 1) — uppercase faint headers, names wrap rather than "…" */}
            <th style={{ ...th, color: C.faint, textAlign: "center" }}>HOLE</th>
            {card.members.map((k) => <th key={k} data-lowdown-member={k} style={{ ...th, color: C.faint, textAlign: "center", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.25, verticalAlign: "bottom" }}>{nameOf(k)}</th>)}
            <th style={{ ...th, color: C.faint, textAlign: "center" }}>TEAM</th>
          </tr></thead>
          <tbody>
            {holes.map((h, i) => {
              const hole = card.holes[i];
              return (
                <tr key={h.n} data-lowdown-hole={h.n}>
                  <td style={{ padding: "8px 0", textAlign: "center", borderTop: `1px solid ${C.line}`, fontSize: 12, color: C.ink }}><b>{h.n}</b><span style={{ display: "block", color: C.faint, fontSize: 11 }}>par {h.par}</span></td>
                  {card.members.map((k) => {
                    const out = hole?.sitting.includes(k);
                    const v = hole?.nets[k];
                    const counted = hole?.counted.includes(k);
                    return <td key={k} data-lowdown-cell={counted ? "counted" : out ? "out" : "other"} style={{ padding: "8px 0", textAlign: "center", borderTop: `1px solid ${C.line}`, fontSize: 13, color: out ? C.faint : C.ink, fontVariantNumeric: "tabular-nums" }}>{out ? "out" : v == null ? "·" : counted ? <CountedMark>{v}</CountedMark> : v}</td>;
                  })}
                  <td style={{ padding: "8px 0", textAlign: "center", borderTop: `1px solid ${C.line}`, fontSize: 13, color: C.ink, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{hole?.complete && hole.net != null ? toPar(hole.net - hole.par) : "·"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>Net scores; the ones that counted are highlighted green. &ldquo;out&rdquo; = sitting this hole out in the rotation. Team = the counted nets to par.</div>
    </div>
  );
}

/** The Lowdown's Results tab: 1 · the teams (the leaderboard, the table or the matches) above 2 · each player's own
 *  card (the leaderboard under the scorecard) — the Colosseum's layout (212.140). */
export function LowdownResults({ game, players, user }: { game: Game; players: Player[]; user: { id: string } }) {
  const r = lowdownResults(game as never, players as never);
  return (
    <div data-lowdown-results>
      <ResultsSection n={1} kind={r.mode === "stroke" ? "TEAMS · STROKE PLAY" : "TEAMS · MATCH PLAY"} title="The Lowdown" what={lowdownSubtitle(r.count, r.pool)}>
        <LowdownView game={game} players={players} user={user} embedded />
      </ResultsSection>
      <div style={{ borderTop: `1px solid ${C.borderGreen}`, marginTop: 22, paddingTop: 18 }}>
        <ResultsSection n={2} kind="STROKE PLAY" title="Individual scores" what="Each player's own card, net to par">
          <IndividualLeaderboard game={game} players={players} user={user} embedded />
        </ResultsSection>
      </div>
    </div>
  );
}
