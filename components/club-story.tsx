"use client";
// The "Club <year>" story (212.168, owner Dec 24 2026): the club's year as a story — one card per fact,
// auto-advancing with a progress bar, tap right to skip, left to go back, hold to pause — the same mechanics
// as Season Wrapped (components/season-story). The cards come from lib/club-story, which reads the published
// year-edition club report; this file only lays them out. Entry points: the club page card, the Dec 31 push
// (/?clubstory=<year>&club=<id>), and the admin preview (any club, any year, from the real games — sends nothing).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { C } from "@/lib/golf";
import { btn, BottomSheet } from "@/components/ui";
import { createClient } from "@/lib/supabase";
import { failureMessage } from "@/lib/errors";
import { useCardExport } from "@/components/share-card";
import { buildClubStory, clubStoryShareText, monthName, MONTHS, type ClubStory as Story, type ClubStoryCard } from "@/lib/club-story";
import { completedRoundsNote, basis, type ClubReport } from "@/lib/club-report";

const Big = ({ children }: { children: React.ReactNode }) => <div style={{ fontFamily: "Georgia, serif", fontSize: 52, fontWeight: 800, color: C.cream, lineHeight: 1 }}>{children}</div>;
const Eyebrow = ({ children }: { children: React.ReactNode }) => <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2.4, fontWeight: 800 }}>{children}</div>;
const Line = ({ children, dim }: { children: React.ReactNode; dim?: boolean }) => <div style={{ color: dim ? C.sage : C.cream, fontSize: 15, lineHeight: 1.45, marginTop: 10 }}>{children}</div>;
/** 212.170: a short ranked list — name on the left, figure on the right; the first row in gold. */
const List = ({ rows }: { rows: [string, string][] }) => (
  <div data-club-list style={{ marginTop: 6 }}>
    {rows.map(([a, b], i) => (<div key={`${a}${i}`} style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "8px 0", borderTop: i ? "1px solid rgba(255,255,255,0.06)" : undefined }}>
      <div style={{ color: C.sage, fontSize: 12, width: 16 }}>{i + 1}</div>
      <div style={{ flex: 1, color: i === 0 ? C.gold : C.cream, fontSize: 15, fontWeight: 800, minWidth: 0, overflowWrap: "anywhere" }}>{a}</div>
      <div style={{ color: C.cream, fontSize: 13, whiteSpace: "nowrap" }}>{b}</div>
    </div>))}
  </div>
);
const Row = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string | null }) => (
  <div style={{ paddingTop: 8, paddingBottom: value ? 8 : 0, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
    <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{label}</div>
    {value ? <div style={{ color: C.cream, fontSize: 20, fontWeight: 800, marginTop: 2 }}>{value}</div> : null}
    {sub ? <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{sub}</div> : null}
  </div>
);
const day = (d: string | null | undefined) => (d ? new Date(d + "T12:00:00").toLocaleDateString(undefined, { month: "long", day: "numeric" }) : "");
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** a 212.169 snapshot has no rungs: rebuild them from its fixed ladder, dropping zero and repeated rows */
const ladderFallback = (l: { atLeast1: number; atLeast2: number; atLeast10: number; atLeast50: number }) => {
  const out = [{ atLeast: 1, members: l.atLeast1 }];
  for (const [t, n] of [[2, l.atLeast2], [10, l.atLeast10], [50, l.atLeast50]] as [number, number][]) if (n > 0 && n < out[out.length - 1].members) out.push({ atLeast: t, members: n });
  return out;
};
const daysInYear = (y: number) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);

function MonthBars({ gamesByMonth, busiest }: { gamesByMonth: number[]; busiest: { month: number; games: number } | null }) {
  const max = Math.max(1, ...gamesByMonth);
  return (
    <div data-club-months style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 120 }}>
        {gamesByMonth.map((n, i) => (
          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
            <div style={{ color: C.cream, fontSize: 11, marginBottom: 2 }}>{n || ""}</div>
            <div style={{ width: "100%", height: `${Math.max(2, (n / max) * 100)}%`, background: busiest && busiest.month === i + 1 ? C.gold : C.greenMid, borderRadius: 6 }} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        {MONTHS.map((m) => <div key={m} style={{ flex: 1, textAlign: "center", color: C.sage, fontSize: 11 }}>{m[0]}</div>)}
      </div>
    </div>
  );
}

/** 212.169 — small layouts for the rounds cards: a ladder of members, bands of scores, the six hole results, tiles. */
function Ladder({ rows }: { rows: [number, string][] }) {
  const max = Math.max(1, ...rows.map((r) => r[0]));
  return (<div data-club-ladder style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
    {rows.map(([n, label]) => (<div key={label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ flex: 1 }}><div style={{ width: `${Math.max(3, (n / max) * 100)}%`, height: 12, background: C.gold, borderRadius: 6 }} /></div>
      <div style={{ color: C.cream, fontSize: 13, whiteSpace: "nowrap", minWidth: 150 }}><b>{n}</b> {label}</div>
    </div>))}
  </div>);
}
function Bands({ rows, wide }: { rows: [string, number][]; wide?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (<div data-club-bands style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 9 }}>
    {rows.map(([label, n]) => (<div key={label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ width: wide ? 90 : 70, color: C.sage, fontSize: 13, textAlign: "right" }}>{label}</div>
      <div style={{ flex: 1, height: 14, background: "rgba(255,255,255,0.08)", borderRadius: 6, overflow: "hidden" }}><div style={{ width: `${(n / max) * 100}%`, height: "100%", background: C.gold }} /></div>
      <div style={{ width: 44, color: C.cream, fontSize: 13, fontWeight: 800 }}>{n.toLocaleString()}</div>
    </div>))}
  </div>);
}
function HoleBars({ results }: { results: { eagle: number; birdie: number; par: number; bogey: number; double: number; worse: number } }) {
  const items: [string, number, boolean][] = [["Eagle", results.eagle, true], ["Birdie", results.birdie, true], ["Par", results.par, true], ["Bogey", results.bogey, false], ["Double", results.double, false], ["Worse", results.worse, false]];
  const max = Math.max(1, ...items.map((i) => i[1]));
  return (<div data-club-holes style={{ marginTop: 14 }}>
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120 }}>
      {items.map(([label, n, good]) => (<div key={label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
        <div style={{ color: C.cream, fontSize: 11, marginBottom: 2 }}>{n.toLocaleString()}</div>
        <div style={{ width: "100%", height: `${Math.max(2, (n / max) * 100)}%`, background: good ? C.gold : C.greenMid, borderRadius: 6 }} />
      </div>))}
    </div>
    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>{items.map(([label]) => <div key={label} style={{ flex: 1, textAlign: "center", color: C.sage, fontSize: 11 }}>{label}</div>)}</div>
  </div>);
}
function Tiles({ items }: { items: ([string, string, string] | null)[] }) {
  const list = items.filter((x): x is [string, string, string] => x != null);
  if (list.length === 0) return null;
  return (<div data-club-tiles style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
    {list.map(([label, value, sub]) => (<div key={label} style={{ flex: "1 1 30%", minWidth: 96, boxSizing: "border-box", background: "rgba(255,255,255,0.06)", borderRadius: 10, padding: "8px 12px" }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{label}</div>
      <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800, marginTop: 2 }}>{value}</div>
      {sub ? <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{sub}</div> : null}
    </div>))}
  </div>);
}

export function ClubStoryCardView({ card }: { card: ClubStoryCard }) {
  switch (card.kind) {
    case "cover": return (<><Eyebrow>THE CLUB&apos;S YEAR</Eyebrow><Big>{card.year}</Big><Line>{card.club}</Line>
      {card.firstGame && card.lastGame && <Line dim>{card.members != null ? `${plural(card.members, "member")} teed it up this year` : plural(card.games, "game")}, from {day(card.firstGame)} to {day(card.lastGame)}.</Line>}</>);
    case "numbers": return (<><Eyebrow>BY THE NUMBERS</Eyebrow><Big>{card.games} games</Big>
      <Line>{plural(card.rounds, "round")} by {plural(card.members, "member")} — {card.regulars} of them five rounds or more.</Line>
      <Line dim>{card.holesPlayed.toLocaleString()} holes scored, over {plural(card.courses, "course")}.</Line></>);
    case "months": return (<><Eyebrow>MONTH BY MONTH</Eyebrow>
      {card.busiest ? <><Big>{monthName(card.busiest.month)}</Big><Line dim>the busiest month — {plural(card.busiest.games, "game")}</Line></> : <Big>The season</Big>}
      <MonthBars gamesByMonth={card.gamesByMonth} busiest={card.busiest} /></>);
    case "courses": return (<><Eyebrow>WHERE WE PLAYED</Eyebrow><Big>{plural(card.courses, "course")}</Big>
      {card.mostPlayed && <Line>Home course: <b>{card.mostPlayed.course}</b> — {plural(card.mostPlayed.games, "game")}.</Line>}
      {card.toughest && <Line dim>Toughest: {card.toughest.course}, the field averaged {card.toughest.fieldGap.toFixed(1)} over its handicap{card.toughest.games ? ` (${plural(card.toughest.games, "game")})` : ""}.</Line>}</>);
    case "regular": return card.topRounds && card.topRounds.length > 0 ? (<><Eyebrow>THE REGULARS</Eyebrow>
      <Line dim>Most club rounds this year.</Line>
      <List rows={card.topRounds.map((r) => [r.name, plural(r.count, "round")])} />
      {card.topStreaks && card.topStreaks.length > 0 && <><Row label="LONGEST STREAKS" value="" /><List rows={card.topStreaks.map((s) => [s.name, `${plural(s.weeks, "week")} in a row`])} /></>}</>)
      : (<><Eyebrow>THE REGULARS</Eyebrow>
      {card.mostRounds ? <><Big>{card.mostRounds.count}</Big><Line>rounds for <b>{card.mostRounds.name}</b> — the most in the club.</Line></> : <Big>Every week</Big>}
      {card.streak && <Line dim>Longest streak: {card.streak.name}, {plural(card.streak.weeks, "week")} in a row.</Line>}</>);
    case "scores": return (<><Eyebrow>THE BEST ROUNDS</Eyebrow>
      {card.bestGross ? <><Big>{card.bestGross.score}</Big><Line>gross — <b>{card.bestGross.name}</b> at {card.bestGross.course}, {day(card.bestGross.date)}.</Line></> : null}
      {card.bestNet && <Row label="BEST NET" value={`${card.bestNet.score} · ${card.bestNet.name}`} sub={`${card.bestNet.course} · ${day(card.bestNet.date)}`} />}
      <Line dim>{completedRoundsNote({ shortenedRounds: card.shortenedRounds })}</Line></>);
    case "birdies": return (<><Eyebrow>{card.inGames ? "BIRDIES IN CLUB GAMES" : "BIRDIES"}</Eyebrow><Big>{card.grossBirdies}</Big><Line dim>birdies or better{card.inGames ? " in club games" : ", club-wide"}, on members&apos; own cards.</Line>
      {card.mostNetBirdies && <Row label="MOST NET BIRDIES" value={`${card.mostNetBirdies.count} · ${card.mostNetBirdies.name}`} sub={card.mostNetBirdies.rounds ? `in ${plural(card.mostNetBirdies.rounds, "round")}` : null} />}
      {card.mostBirdiedHole && <Row label="FRIENDLIEST HOLE" value={`${card.mostBirdiedHole.course} · hole ${card.mostBirdiedHole.hole}`} sub={`${plural(card.mostBirdiedHole.birdies, "birdie")}${card.mostBirdiedHole.rounds ? ` in ${plural(card.mostBirdiedHole.rounds, "round")}` : ""}`} />}
      {card.nemesisHole && <Row label="NEMESIS HOLE" value={`${card.nemesisHole.course} · hole ${card.nemesisHole.hole}, par ${card.nemesisHole.par}`} sub={`+${card.nemesisHole.vsPar.toFixed(1)} against par on average${card.nemesisHole.rounds ? ` · ${plural(card.nemesisHole.rounds, "round")}` : ""}`} />}</>);
    case "improved": return (<><Eyebrow>ON THE WAY UP</Eyebrow>
      {card.topImproved && card.topImproved.length > 1 && <><Line dim>Handicap index, first reading to last.</Line><List rows={card.topImproved.map((x) => [x.name, `${x.from.toFixed(1)} → ${x.to.toFixed(1)}`])} /></>}
      {card.topImproved && card.topImproved.length > 1 ? null : card.mostImproved ? <><Big>{card.mostImproved.from.toFixed(1)} → {card.mostImproved.to.toFixed(1)}</Big><Line>Most improved: <b>{card.mostImproved.name}</b>{card.mostImproved.readings ? ` — over ${plural(card.mostImproved.readings, "round")}` : ""}.</Line></> : <Big>{card.standouts.count}</Big>}
      {card.standouts.count > 0 && <Line dim>{plural(card.standouts.count, "standout round")} this year{card.standouts.best ? ` — the best, ${card.standouts.best.name}, ${card.standouts.best.better.toFixed(1)} better than their handicap on ${day(card.standouts.best.date)}` : ""}.</Line>}</>);
    case "rivalry": return card.topRivalries && card.topRivalries.length > 1 ? (<><Eyebrow>CLOSEST RIVALRIES</Eyebrow>
      <List rows={card.topRivalries.map((r) => [`${r.a} v ${r.b}`, `${r.aWins}–${r.bWins}${r.halved ? `–${r.halved}` : ""} · ${plural(r.matches, "match", "matches")}`])} /></>)
      : card.rivalry ? (<><Eyebrow>CLOSEST RIVALRY</Eyebrow><Big>{card.rivalry.aWins}–{card.rivalry.bWins}{card.rivalry.halved ? `–${card.rivalry.halved}` : ""}</Big>
      <Line><b>{card.rivalry.a}</b> and <b>{card.rivalry.b}</b>{card.rivalry.matches ? `, over ${plural(card.rivalry.matches, "match", "matches")}` : ""}.</Line></>) : null;
    case "standings": return (<><Eyebrow>SEASON STANDINGS</Eyebrow>
      <div data-club-standings style={{ marginTop: 8 }}>
        {card.rows.slice(0, 5).map((row, i) => (
          <div key={row.name} style={{ display: "flex", alignItems: "baseline", gap: 10, paddingTop: 7, paddingBottom: 7, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <span style={{ color: C.gold, fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 800, width: 28 }}>{i + 1}</span>
            <span style={{ flex: 1, color: C.cream, fontSize: 15, fontWeight: 800 }}>{row.name}</span>
            <span style={{ color: C.sage, fontSize: 13, whiteSpace: "nowrap" }}>{plural(row.wins, "win")} · {plural(row.games, "game")}</span>
          </div>
        ))}
      </div><Line dim>Players with five or more games.</Line></>);
    case "quiet": return (<><Eyebrow>THE CLUB&apos;S YEAR</Eyebrow><Big>{card.year}</Big><Line>{card.club}</Line><Line dim>{card.games < 0 ? "This edition has no year summary." : card.games === 0 ? "No finished games this year." : `${plural(card.games, "game")} — the full story starts at five.`}</Line></>);
    // 212.169 — the club's year in rounds
    case "golf": { const x = card.rounds; return (<><Eyebrow>HOW MUCH GOLF WE PLAYED</Eyebrow><Big>{plural(x.rounds, "round")}</Big>
      <Line dim>{x.holes.toLocaleString()} holes, by {plural(x.members, "member")}.</Line>
      <Ladder rows={(x.rungs && x.rungs.length > 0 ? x.rungs : ladderFallback(x.ladder)).map((r) => [r.members, r.atLeast === 1 ? "played a round" : `played ${r.atLeast} or more`])} />
      {card.games > 0 && <Row label="CLUB GAMES" value={plural(card.games, "game")} sub={`${plural(x.rounds, "individual round")} recorded by ${plural(x.members, "member")}`} />}</>); }
    case "strokes": { const x = card.rounds, st = x.stats; const per = x.holes > 0 ? (x.strokes / x.holes).toFixed(2) : null; return (<><Eyebrow>EVERY STROKE WE TOOK</Eyebrow><Big>{x.strokes.toLocaleString()}</Big>
      <Line dim>strokes, club-wide{per ? ` — ${per} per hole` : ""}.</Line>
      <Tiles items={[
        st.putts.holes > 0 ? ["PUTTS", st.putts.total.toLocaleString(), `${(st.putts.total / st.putts.holes).toFixed(2)} per hole`] : null,
        st.penalties.holes > 0 ? ["PENALTIES", st.penalties.total.toLocaleString(), st.penalties.total === 0 ? "none recorded" : st.penalties.holes / st.penalties.total >= 2 ? `one every ${Math.round(st.penalties.holes / st.penalties.total)} holes` : "on the recorded holes"] : null,
        st.sand.holes > 0 ? ["SAND", st.sand.total.toLocaleString(), "bunkers visited"] : null,
        st.fairways.holes > 0 ? ["FAIRWAYS", `${Math.round((st.fairways.hit / st.fairways.holes) * 100)}%`, "of tee shots hit"] : null,
      ]} />
      <Line dim>{x.holes.toLocaleString()} holes are {plural(x.rounds, "trip")} around the course{x.rounds >= 365 ? ` — enough to play every day for ${(x.rounds / 365).toFixed(1)} years` : ""}.</Line>
      {(st.putts.holes > 0 || st.penalties.holes > 0) && <Line dim><span style={{ fontSize: 11 }}>Putts, penalties, sand and fairways count only holes where they were recorded.</span></Line>}</>); }
    case "gross": { const x = card.rounds, g = x.gross, b = g.bands; const u80 = x.rounds > 0 ? Math.round((b.under80 / x.rounds) * 100) : 0; return (<><Eyebrow>HOW WE SCORED — GROSS</Eyebrow><Big>{g.avg ?? "—"}</Big>
      <Line dim>the club&apos;s average gross score{g.avgToPar != null ? `, ${g.avgToPar > 0 ? "+" : ""}${g.avgToPar} to par` : ""}.</Line>
      <Bands rows={[["under 80", b.under80], ["80s", b.eighties], ["90s", b.nineties], ["100+", b.hundredPlus]]} />
      <Tiles items={[g.best ? ["BEST", String(g.best.score), `${g.best.name} · ${g.best.course || "—"} · ${day(g.best.date)}`] : null, g.median != null ? ["MEDIAN", String(g.median), "half the rounds beat it"] : null, ["UNDER 80", `${u80}%`, "of all rounds"]]} />
      <Line dim><span style={{ fontSize: 11 }}>Completed 18-hole rounds only. The best round names its player; the rest is the club as a whole.</span></Line></>); }
    case "net": { const x = card.rounds, n = x.net, b = n.bands; const up = x.rounds > 0 ? Math.round((b.underPar / x.rounds) * 100) : 0; const tp = (v: number) => (v > 0 ? `+${v}` : v === 0 ? "level" : `${v}`); return (<><Eyebrow>HOW WE SCORED — NET</Eyebrow><Big>{n.avgToPar == null ? "—" : n.avgToPar > 0 ? `+${n.avgToPar}` : n.avgToPar}</Big>
      <Line dim>the club&apos;s average net score to par{n.avgToPar != null && Math.abs(n.avgToPar) <= 3 ? " — the handicaps are about right" : ""}.</Line>
      <Bands rows={[["under par", b.underPar], ["level to +4", b.levelTo4], ["+5 to +9", b.five2nine], ["+10 or worse", b.tenPlus]]} wide />
      <Tiles items={[n.best ? ["BEST NET", `${tp(n.best.toPar)}${n.best.gross != null ? ` (${n.best.gross})` : ""}`, `${n.best.name} · ${n.best.course || "—"} · ${day(n.best.date)}`] : null, ["UNDER PAR", `${up}%`, "of all rounds"], ["NET BIRDIES", n.birdies.toLocaleString(), x.rounds > 0 ? `or better · ${(n.birdies / x.rounds).toFixed(1)} a round` : "or better"]]} />
      <Line dim><span style={{ fontSize: 11 }}>Net off each round&apos;s course handicap, strokes allocated by stroke index — the same arithmetic as the Rounds tab.</span></Line></>); }
    case "holes": { const x = card.rounds, h = x.holeResults; const bob = h.eagle + h.birdie; return (<><Eyebrow>{x.holes.toLocaleString()} HOLES, HOLE BY HOLE</Eyebrow><Big>{bob.toLocaleString()}</Big>
      <Line dim>birdies or better{bob > 0 && x.holes / bob >= 2 ? ` — one every ${Math.round(x.holes / bob)} holes` : ""}.{h.eagle > 0 ? ` And ${plural(h.eagle, "eagle")}.` : ""}</Line>
      <HoleBars results={h} />
      {x.parOrBetterPct != null && <Row label="PAR OR BETTER" value={`${x.parOrBetterPct}% of all holes`} />}
      {(x.friendliestHoles ?? (x.friendliest ? [x.friendliest] : [])).length > 0 && <><Row label="FRIENDLIEST HOLES" value="" sub="birdie or better, club-wide" /><List rows={(x.friendliestHoles ?? [x.friendliest!]).map((f) => [`${f.course} · hole ${f.hole}`, `${f.pct}% of the time`])} /></>}
      {(x.nemesisHoles ?? (x.nemesis ? [x.nemesis] : [])).length > 0 && <><Row label="NEMESIS HOLES" value="" sub="against par on average, club-wide" /><List rows={(x.nemesisHoles ?? [x.nemesis!]).map((n) => [`${n.course} · hole ${n.hole}`, `+${n.vsPar.toFixed(1)}`])} /></>}</>); }
    case "roundMonths": { const x = card.rounds; return (<><Eyebrow>MONTH BY MONTH</Eyebrow>
      {x.busiestMonth ? <><Big>{monthName(x.busiestMonth.month)}</Big><Line dim>the busiest month — {plural(x.busiestMonth.rounds, "round")}, {plural(x.busiestMonth.members, "member")} out.</Line></> : <Big>The year</Big>}
      <MonthBars gamesByMonth={x.roundsByMonth} busiest={x.busiestMonth ? { month: x.busiestMonth.month, games: x.busiestMonth.rounds } : null} />
      <Tiles items={[x.busiestDay ? ["BUSIEST DAY", day(x.busiestDay.date), `${plural(x.busiestDay.rounds, "round")} in one day`] : null, ["WINTER GOLF", plural(x.winterRounds, "round"), "December to February"]]} />
      <Line dim>We played on {x.daysPlayed} of {daysInYear(card.rounds.year)} days.</Line></>); }
    case "games": return (<><Eyebrow>WHEN WE PLAYED TOGETHER</Eyebrow><Big>{plural(card.games, "club game")}</Big>
      <Line dim>{plural(card.rounds, "round")} by {plural(card.members, "member")}{card.firstGame && card.lastGame ? `, ${day(card.firstGame)} to ${day(card.lastGame)}` : ""}.</Line>
      {card.regulars > 0 && <Row label="REGULARS" value={plural(card.regulars, "member")} sub="five club rounds or more" />}</>);
    case "closing": return (<><Eyebrow>{card.year + 1}</Eyebrow><Big>See you out there</Big><Line>{card.club}</Line><Line dim>Same tee, same crew.</Line></>);
  }
}

export function ClubStoryView({ story, autoplay = true, intervalMs = 20000 }: { story: Story; autoplay?: boolean; intervalMs?: number }) {
  // 212.170 (owner): 20 s a card, a countdown on the current segment, ‹ › arrows, a pause/play button; hold still pauses.
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);       // finger down
  const [stopped, setStopped] = useState(false); // the pause button
  const [progress, setProgress] = useState(0);   // 0–1 of the current card's time
  const n = story.cards.length;
  const paused = held || stopped;
  const startRef = useRef<number>(Date.now());
  const doneRef = useRef<number>(0);             // ms already spent on this card when paused
  useEffect(() => { startRef.current = Date.now(); doneRef.current = 0; setProgress(0); }, [i]);
  useEffect(() => {
    if (!autoplay) return;
    if (paused) { doneRef.current += Date.now() - startRef.current; return; }
    startRef.current = Date.now();
    const t = setInterval(() => {
      const spent = doneRef.current + (Date.now() - startRef.current);
      if (spent >= intervalMs) { if (i + 1 >= n) { setProgress(1); setStopped(true); } else setI((x) => x + 1); }
      else setProgress(spent / intervalMs);
    }, 100);
    return () => clearInterval(t);
  }, [autoplay, paused, n, intervalMs, i]);
  const go = (d: number) => { setStopped(false); setI((v) => Math.max(0, Math.min(n - 1, v + d))); };
  const shell = (k: number, child: React.ReactNode) => (
    // 212.169: the rounds cards can be taller than a short phone — the card scrolls (margin auto centres a short one, never clips a tall one)
    <div key={k} data-club-card={story.cards[k].kind} style={{ background: C.green, color: C.cream, borderRadius: autoplay ? 0 : 14, padding: autoplay ? "40px 16px 56px" : 16, minHeight: autoplay ? "100%" : 220, height: autoplay ? "100%" : undefined, overflowY: autoplay ? "auto" : undefined, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
      <div style={{ margin: "auto 0" }}>{child}</div>
    </div>
  );
  if (!autoplay) return <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{story.cards.map((c, k) => shell(k, <ClubStoryCardView card={c} />))}</div>;
  const ctl: React.CSSProperties = { background: "rgba(255,255,255,0.1)", color: C.cream, border: "1px solid rgba(255,255,255,0.18)", borderRadius: 999, width: 44, height: 44, fontSize: 20, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" };
  return (
    <div data-club-story style={{ position: "relative", height: "100%", minHeight: 420, background: C.green, overflow: "hidden", userSelect: "none", touchAction: "manipulation" }}
      onPointerDown={() => setHeld(true)}
      onPointerCancel={() => setHeld(false)}
      onPointerUp={(e) => { setHeld(false); const box = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = (e.clientX - box.left) / Math.max(1, box.width); go(x < 0.35 ? -1 : 1); }}>
      <div data-club-progress style={{ position: "absolute", top: 10, left: 12, right: 52, display: "flex", gap: 4 }}>
        {story.cards.map((_, k) => (<div key={k} style={{ flex: 1, height: 3, borderRadius: 999, background: C.greenMid, overflow: "hidden" }}>
          <div style={{ width: k < i ? "100%" : k === i ? `${Math.round(progress * 100)}%` : "0%", height: "100%", background: C.gold }} />
        </div>))}
      </div>
      {shell(i, <ClubStoryCardView card={story.cards[i]} />)}
      <div data-club-controls style={{ position: "absolute", left: 12, right: 12, bottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between" }}
        onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Previous" onClick={() => go(-1)} disabled={i === 0} style={{ ...ctl, opacity: i === 0 ? 0.35 : 1 }}>‹</button>
        <button type="button" aria-label={stopped ? "Play" : "Pause"} aria-pressed={stopped} onClick={() => setStopped((v) => !v)} style={{ ...ctl, width: "auto", padding: "6px 12px", fontSize: 13, letterSpacing: 1.2 }}>{stopped ? "▶ PLAY" : "❚❚ PAUSE"}</button>
        <button type="button" aria-label="Next" onClick={() => go(1)} disabled={i === n - 1} style={{ ...ctl, opacity: i === n - 1 ? 0.35 : 1 }}>›</button>
      </div>
    </div>
  );
}

/** The one shareable card: the club's headline numbers. Never a member's score, never rank, never money. */
export function ClubShareCard({ story }: { story: Story }) {
  const s = story.share;
  const stat = (label: string, value: React.ReactNode) => (
    <div style={{ flex: "1 1 30%", minWidth: 100, background: "rgba(255,255,255,0.06)", borderRadius: 10, padding: "8px 12px" }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{label}</div>
      <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800, marginTop: 2 }}>{value}</div>
    </div>
  );
  return (
    <div data-club-share style={{ background: C.green, borderRadius: 14, padding: 16, color: C.cream }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2.4, fontWeight: 800 }}>{story.year} · THE CLUB&apos;S YEAR</div>
      <div style={{ fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800, marginTop: 2 }}>{story.club}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {s.holes > 0
          ? <>{stat("ROUNDS", s.rounds)}{stat("HOLES", s.holes.toLocaleString())}{stat("STROKES", s.strokes.toLocaleString())}{stat("MEMBERS", s.members)}{stat("CLUB GAMES", s.games)}{stat("BIRDIES", s.birdies.toLocaleString())}</>
          : <>{stat("GAMES", s.games)}{stat("ROUNDS", s.rounds)}{stat("MEMBERS", s.members)}{stat("COURSES", s.courses)}{stat("BIRDIES", s.birdies)}</>}
        {s.busiestMonth ? stat("BUSIEST", s.busiestMonth) : null}
      </div>
      {s.mostPlayedCourse && <div style={{ color: C.sage, fontSize: 12, marginTop: 12 }}>Home course: <b style={{ color: C.cream }}>{s.mostPlayedCourse}</b></div>}
      <div style={{ color: C.sage, fontSize: 11, marginTop: 12, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.10)", textAlign: "center" }}>Birdie Num Num · Club {story.year}</div>
    </div>
  );
}

/** The story in a sheet, from a report already in hand (the admin preview) or loaded by club and year. */
export function ClubStoryModal({ report, groupId, year, livePreview, onClose }: { report?: ClubReport | null; groupId?: string; year?: number; livePreview?: boolean; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [loaded, setLoaded] = useState<ClubReport | null>(report ?? null);
  const [isLive, setIsLive] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<"story" | "all">("story");
  useEffect(() => {
    if (report || !groupId || !year) return;
    let live = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from("club_reports").select("snapshot").eq("group_id", groupId).eq("period_key", `${year}-YEAR`).not("snapshot", "is", null).maybeSingle();
        if (error) throw error;
        if (!live) return;
        if (data?.snapshot) { setLoaded(data.snapshot as ClubReport); return; }
        // 212.170: not published yet — the server builds "so far" for a member of the club (app/api/club-story)
        if (!livePreview) { setErr(`The club's ${year} story isn't published yet.`); return; }
        const res = await fetch(`/api/club-story?club=${encodeURIComponent(groupId)}&year=${year}`);
        const body = await res.json().catch(() => ({}));
        if (!live) return;
        if (!res.ok || !body?.report) { if (live) setErr(body?.error || `Couldn't put the club's ${year} story together.`); return; }
        setIsLive(true); setLoaded(body.report as ClubReport);
      } catch (e: any) { if (live) setErr(failureMessage("Couldn't load the club's story", e)); }
    })();
    return () => { live = false; };
  }, [supabase, report, groupId, year, livePreview]);
  const story = useMemo(() => (loaded ? buildClubStory(loaded) : null), [loaded]);
  const liveNote = isLive ? <div data-club-story-live style={{ position: "absolute", top: 18, left: 0, right: 0, zIndex: 2, textAlign: "center", color: C.sage, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, pointerEvents: "none" }}>SO FAR THIS YEAR · PUBLISHED DECEMBER 31</div> : null;
  const shareRef = useRef<HTMLDivElement | null>(null);
  const { shareImage, busy, msg } = useCardExport(shareRef, story ? `club-${story.year}` : "club", story ? `${story.club} · ${story.year}` : "Club", () => (story ? clubStoryShareText(story) : ""));
  return (
    <BottomSheet onClose={onClose} panelStyle={{ height: "92vh", maxHeight: 760, padding: 0, background: C.green }} bodyStyle={{ padding: 0, height: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <button type="button" aria-label="Close" onClick={onClose} style={{ position: "absolute", top: 6, right: 8, zIndex: 2, background: "transparent", border: "none", color: C.cream, fontSize: 22, padding: 6 }}>×</button>
        {!story && !err && <div style={{ color: C.sage, textAlign: "center", marginTop: "30vh" }}>Putting the club&apos;s year together…</div>}
        {err && <div style={{ color: C.gold, textAlign: "center", marginTop: "30vh", padding: 16 }}>{err}</div>}
        {liveNote}
        {story && mode === "story" && <div style={{ flex: 1, minHeight: 0 }}><ClubStoryView story={story} /></div>}
        {story && mode === "all" && <div style={{ padding: 16, paddingTop: 44, overflow: "auto" }}><ClubStoryView story={story} autoplay={false} /></div>}
        {msg && <div style={{ textAlign: "center", color: C.sage, fontSize: 12, padding: 4 }}>{msg}</div>}
        {story && (
          <div style={{ display: "flex", gap: 8, padding: "8px 12px", paddingBottom: "max(8px, env(safe-area-inset-bottom))", background: C.green }}>
            <button type="button" onClick={() => setMode(mode === "story" ? "all" : "story")} style={{ ...btn(false), flex: 1, fontSize: 13 }}>{mode === "story" ? "See it all at once" : "Play it as a story"}</button>
            <button type="button" onClick={() => void shareImage()} disabled={busy} style={{ ...btn(true), flex: 1, fontSize: 13 }}>{busy ? "Sharing…" : "Share the card"}</button>
          </div>
        )}
      </div>
      {story && <div aria-hidden style={{ position: "absolute", left: -10000, top: 0, width: 402 }}><div ref={shareRef}><ClubShareCard story={story} /></div></div>}
    </BottomSheet>
  );
}

/** The club page card: "The club's <year> story" for every published year — and, 212.170, the current year "so far"
 *  before it is published (built on request by the server; only for a member of the club). */
export function ClubStoryEntry({ groupId, openYear, onOpened, today }: { groupId: string; openYear?: number | null; onOpened?: () => void; today?: Date }) {
  const thisYear = (today ?? new Date()).getFullYear();
  const supabase = useMemo(() => createClient(), []);
  const [years, setYears] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const { data } = await supabase.from("club_reports").select("period_key").eq("group_id", groupId).like("period_key", "%-YEAR").not("snapshot", "is", null).order("period_key", { ascending: false }).limit(50); // bounded: one row per published year for one club
        if (live) setYears(((data || []) as { period_key: string }[]).map((r) => Number(r.period_key.slice(0, 4))).filter((y) => y > 2000));
      } catch { /* the card is optional */ }
    })();
    return () => { live = false; };
  }, [supabase, groupId]);
  useEffect(() => { if (openYear) { setOpen(openYear); onOpened?.(); } }, [openYear, onOpened]);
  const published = new Set(years);
  const list = published.has(thisYear) ? years : [thisYear, ...years];
  const modal = open != null ? <ClubStoryModal groupId={groupId} year={open} livePreview={!published.has(open)} onClose={() => setOpen(null)} /> : null;
  return (
    <>
      {list.map((y) => (
        <button key={y} type="button" data-club-story-entry={y} data-club-story-live={published.has(y) ? undefined : "1"} onClick={() => setOpen(y)} style={{ ...btn(true), width: "100%", marginTop: 12, padding: "13px 16px", fontSize: 15, textAlign: "left", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 22 }}>🏆</span><span style={{ flex: 1 }}>The club&apos;s {y} story{published.has(y) ? "" : " — so far"}</span><span>▶</span>
        </button>
      ))}
      {modal}
    </>
  );
}
