"use client";
// The Season Wrapped story (205.0): one card per fact. 212.171: the player (20 s a card, countdown, ‹ › and pause) is
// components/story-player, shared with the club's story, and every figure opens the rounds behind it (onDrill). All copy comes from
// lib/season-summary; this file only lays it out. `autoplay={false}` renders every card at once
// (the render harness and the look-back page use that).
import React from "react";
import { C } from "@/lib/golf";
import { fmtMatchDate } from "@/lib/lineup-meta";
import type { SeasonSummary, SeasonCard, SeasonDrill } from "@/lib/season-summary";
import { StoryPlayer, Tap } from "@/components/story-player";
import { FormBars, withRolling } from "@/components/charts/form-bars";

const Big = ({ children }: { children: React.ReactNode }) => <div style={{ fontFamily: "Georgia, serif", fontSize: 56, fontWeight: 800, color: C.cream, lineHeight: 1 }}>{children}</div>;
const Eyebrow = ({ children }: { children: React.ReactNode }) => <div style={{ color: C.gold, fontSize: 11, letterSpacing: 2.4, fontWeight: 800 }}>{children}</div>;
const Line = ({ children, dim }: { children: React.ReactNode; dim?: boolean }) => <div style={{ color: dim ? C.sage : C.cream, fontSize: 16, lineHeight: 1.45, marginTop: 10 }}>{children}</div>;

function IndexSpark({ series }: { series: { date: string; index: number }[] }) {
  if (series.length < 2) return null;
  const w = 300, h = 80, pad = 6;
  const xs = series.map((_, i) => pad + (i * (w - 2 * pad)) / (series.length - 1));
  const lo = Math.min(...series.map((s) => s.index)), hi = Math.max(...series.map((s) => s.index));
  const y = (v: number) => (hi === lo ? h / 2 : pad + ((v - lo) * (h - 2 * pad)) / (hi - lo));
  const d = series.map((s, i) => `${i ? "L" : "M"}${xs[i].toFixed(1)},${y(s.index).toFixed(1)}`).join(" ");
  const li = series.reduce((a, b, i, arr) => (b.index < arr[a].index ? i : a), 0);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} style={{ marginTop: 14 }} aria-hidden>
      <path d={d} fill="none" stroke={C.cream} strokeWidth={2.5} strokeLinejoin="round" />
      <circle cx={xs[li]} cy={y(series[li].index)} r={5} fill={C.gold} />
    </svg>
  );
}

// The Dashboard's Scoring Form chart (shared component), sized for a story card.
function SeasonForm({ points, label, lowerBetter = true }: { points: { date: string; course: string; value: number }[]; label: string; lowerBetter?: boolean }) {
  if (points.length < 3) return null;
  const data = withRolling(points.map((p) => ({ value: p.value, course: p.course, name: fmtMatchDate(p.date.slice(0, 10)) || p.date, playedAt: p.date })));
  const avg = points.reduce((s, p) => s + p.value, 0) / points.length;
  return (
    <div data-season-chart={label} style={{ marginTop: 14 }}>
      <div style={{ height: 182 }}><FormBars data={data} avg={avg} lowerBetter={lowerBetter} height={182} /></div>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>Each bar is one round, in date order · green beat your season average ({Math.round(avg * 10) / 10}), red didn't · the cream line is your 5-round average</div>
    </div>
  );
}

/** 212.172 (owner): rounds in the club's games, and solo rounds filed under the club, told apart — a solo round is filed
 *  under whatever club was selected when it was logged, so it never reads as a club round. */
/** the split is shown only when it accounts for every filed round (a game not yet ended, or a game that failed to load,
 *  would otherwise go missing from both numbers); else the plain line */
const splitAddsUp = (c: { myRounds: number; gameRounds?: number; soloRounds?: number }) => c.gameRounds != null && c.soloRounds != null && c.gameRounds + c.soloRounds > 0 && c.gameRounds + c.soloRounds >= c.myRounds;
function ClubSplit({ c, go }: { c: { name: string; gameRounds?: number; soloRounds?: number; gameDrill?: SeasonDrill; soloDrill?: SeasonDrill }; go: (d?: SeasonDrill | null) => (() => void) | undefined }) {
  const parts: React.ReactNode[] = [];
  if (c.gameRounds) parts.push(<Tap key="g" onTap={go(c.gameDrill)}>{c.gameRounds} round{c.gameRounds === 1 ? "" : "s"} in {c.name} games</Tap>);
  if (c.soloRounds) parts.push(<Tap key="s" onTap={go(c.soloDrill)}>{c.soloRounds} on your own, filed here</Tap>);
  if (!parts.length) return <>No rounds here this year</>;
  return <>You played {parts.map((p, i) => <React.Fragment key={i}>{i ? " · " : ""}{p}</React.Fragment>)}</>;
}

export function SeasonCardView({ card, name, year, onDrill }: { card: SeasonCard; name: string; year: number; onDrill?: (d: SeasonDrill) => void }) {
  // 212.171 (owner): every data point opens the rounds behind it. `go(drill)` is undefined when there is nothing to open.
  const go = (d?: SeasonDrill | null) => (onDrill && d && ((d.kind === "rounds" && d.roundIds.length) || (d.kind === "holes" && d.holes.length) || (d.kind === "games" && d.games.length) || (d.kind === "courses" && d.courses.length)) ? () => onDrill(d) : undefined);
  const one = (title: string, roundId?: string): SeasonDrill | null => (roundId ? { kind: "rounds", title, roundIds: [roundId] } : null);
  switch (card.kind) {
    case "headline": return (<><Eyebrow>{year} · {name.toUpperCase()}</Eyebrow><Big><Tap onTap={go(card.drills?.rounds)} label="Your rounds">{card.rounds} rounds</Tap></Big>{card.scoredInBnn != null && card.scoredInBnn > 0 && card.scoredInBnn < card.rounds ? <Line><span data-season-scored-in-bnn><Tap onTap={go(card.drills?.scoredInBnn)}>{card.scoredInBnn} of them scored hole by hole in BNN</Tap></span></Line> : null}<Line><Tap onTap={go(card.drills?.holes)}>{card.holes.toLocaleString()} holes</Tap> at <Tap onTap={go(card.drills?.courses)}>{card.courses} course{card.courses === 1 ? "" : "s"}</Tap>{card.hours != null ? ` · ${card.hours} hours on the course` : ""}</Line>{card.teamRounds ? <div style={{ color: C.sage, fontSize: 14, marginTop: 6 }}>including <Tap onTap={go(card.drills?.teamRounds)}>{card.teamRounds} scramble &amp; alternate-shot round{card.teamRounds === 1 ? "" : "s"}</Tap></div> : null}</>);
    case "index": return card.start == null && card.establishedOn ? (
      <><Eyebrow>HANDICAP INDEX</Eyebrow><Big>{card.end ?? "—"}</Big>{card.ghin != null ? <Line><span data-season-ghin>{card.end != null ? <span style={{ display: "block", whiteSpace: "nowrap" }}>BNN calculated handicap: <b style={{ color: C.gold }}>{card.end}</b></span> : null}<span style={{ display: "block", whiteSpace: "nowrap" }}>GHIN: <b style={{ color: C.gold }}>{card.ghin}</b></span></span></Line> : null}<Line>Established at <b style={{ color: C.gold }}>{card.establishedAt}</b> on {fmtMatchDate(card.establishedOn.slice(0, 10))}, after your 20th round</Line>{card.low != null && card.series.length > 1 && <Line dim>Since then: <Tap onTap={go(card.drills?.low)}>low {card.low}{card.lowDate ? ` on ${fmtMatchDate(card.lowDate.slice(0, 10))}` : ""}</Tap></Line>}<SeasonForm points={card.diffs} label="differentials" />{card.drills?.diffs && <Line dim><Tap onTap={go(card.drills.diffs)}>See every round behind the chart</Tap></Line>}</>
    ) : card.start == null ? (
      <><Eyebrow>HANDICAP INDEX</Eyebrow><Big>{card.end ?? "—"}</Big>{card.ghin != null ? <Line><span data-season-ghin>{card.end != null ? <span style={{ display: "block", whiteSpace: "nowrap" }}>BNN calculated handicap: <b style={{ color: C.gold }}>{card.end}</b></span> : null}<span style={{ display: "block", whiteSpace: "nowrap" }}>GHIN: <b style={{ color: C.gold }}>{card.ghin}</b></span></span></Line> : null}<Line dim>Still building — an index settles after 20 rounds. The trend starts next season.</Line><SeasonForm points={card.diffs} label="differentials" />{card.drills?.diffs && <Line dim><Tap onTap={go(card.drills.diffs)}>See every round behind the chart</Tap></Line>}</>
    ) : (<><Eyebrow>HANDICAP INDEX</Eyebrow><Big>{card.end != null ? `${card.start} → ${card.end}` : card.start}</Big>{card.ghin != null ? <Line><span data-season-ghin>{card.end != null ? <span style={{ display: "block", whiteSpace: "nowrap" }}>BNN calculated handicap: <b style={{ color: C.gold }}>{card.end}</b></span> : null}<span style={{ display: "block", whiteSpace: "nowrap" }}>GHIN: <b style={{ color: C.gold }}>{card.ghin}</b></span></span></Line> : null}{card.low != null && <Line dim><Tap onTap={go(card.drills?.low)}>Season low <b style={{ color: C.gold }}>{card.low}</b>{card.lowDate ? ` on ${fmtMatchDate(card.lowDate.slice(0, 10))}` : ""}</Tap></Line>}<IndexSpark series={card.series} />{card.drills?.series && <Line dim><Tap onTap={go(card.drills.series)}>The rounds that moved your index</Tap></Line>}<SeasonForm points={card.diffs} label="differentials" />{card.drills?.diffs && <Line dim><Tap onTap={go(card.drills.diffs)}>See every round behind the chart</Tap></Line>}</>);
    case "best": return (<><Eyebrow>YOUR BEST DAY</Eyebrow><Big><Tap onTap={go(one("Your best day", card.roundId))} label="Open this round">{card.gross ?? card.differential}{card.gross != null && card.par ? <span style={{ fontSize: 24, color: C.sage, marginLeft: 10 }}>{card.gross - card.par >= 0 ? "+" : ""}{card.gross - card.par}</span> : null}</Tap></Big><Line>{card.course}{card.tee ? ` · ${card.tee} tees` : ""}{card.par ? ` · par ${card.par}` : ""} · {fmtMatchDate(card.date.slice(0, 10))}</Line><Line dim>Differential {card.differential}{card.indexAfter != null ? ` · BNN index ${card.indexAfter} after it` : ""}</Line>
      {card.stats.length > 0 && (
        <div data-best-stats style={{ marginTop: 14 }}>
          <div style={{ display: "flex", color: C.sage, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, paddingBottom: 4 }}>
            <span style={{ flex: 1 }} /><span style={{ width: 70, textAlign: "right" }}>THAT DAY</span><span style={{ width: 84, textAlign: "right" }}>SEASON</span>
          </div>
          {card.stats.map((r) => (
            <div key={r.label} style={{ display: "flex", alignItems: "baseline", paddingTop: 4, paddingBottom: 4, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              <span style={{ flex: 1, color: C.cream, fontSize: 14 }}>{r.label}</span>
              <span style={{ width: 70, textAlign: "right", color: r.better ? "#4ADE80" : C.cream, fontSize: 16, fontWeight: 800, fontFamily: "Georgia, serif" }}>{r.day}</span>
              <span style={{ width: 84, textAlign: "right", color: C.sage, fontSize: 14 }}>{r.season}</span>
            </div>
          ))}
        </div>
      )}</>);
    case "birdies": return (<><Eyebrow>BIRDIES</Eyebrow><Big><Tap onTap={go(card.drills?.all)} label="Every birdie">{card.birdies + card.eaglesOrBetter}</Tap></Big><Line>{card.eaglesOrBetter ? <Tap onTap={go(card.drills?.eagles)}>{`${card.eaglesOrBetter} eagle${card.eaglesOrBetter === 1 ? "" : "s"} or better among them`}</Tap> : "and counting"}</Line>{card.favouriteHole && <Line><Tap onTap={go(card.drills?.favouriteHole)}>Your favourite: hole {card.favouriteHole.hole} at {card.favouriteHole.course}, {card.favouriteHole.count} times</Tap></Line>}
      {card.recent.length > 0 && (
        <div data-birdie-log style={{ marginTop: 14 }}>
          <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, paddingBottom: 4 }}>THE LAST {card.recent.length === 1 ? "ONE" : card.recent.length}</div>
          {card.recent.map((b, i) => (
            <div key={i} data-story-tap={b.roundId && onDrill ? "1" : undefined} onClick={b.roundId && onDrill ? (e) => { e.stopPropagation(); onDrill({ kind: "rounds", title: `${b.strokes <= b.par - 2 ? "Eagle" : "Birdie"} on hole ${b.hole}, ${b.course}`, roundIds: [b.roundId!] }); } : undefined} style={{ display: "flex", alignItems: "baseline", gap: 10, paddingTop: 4, paddingBottom: 4, borderTop: "1px solid rgba(255,255,255,0.08)", cursor: b.roundId && onDrill ? "pointer" : undefined }}>
              <span style={{ color: C.gold, fontSize: 15, fontWeight: 800, fontFamily: "Georgia, serif", width: 54 }}>{b.strokes <= b.par - 2 ? "Eagle" : "Birdie"}</span>
              <span style={{ flex: 1, color: C.cream, fontSize: 14 }}>Hole {b.hole} · par {b.par} · {b.course}</span>
              <span style={{ color: C.sage, fontSize: 12, whiteSpace: "nowrap" }}>{fmtMatchDate(b.date.slice(0, 10))?.replace(/, \d{4}$/, "")}</span>
            </div>
          ))}
        </div>
      )}</>);
    case "grind": return (<><Eyebrow>THE GRIND</Eyebrow>{card.puttsPerRound && <Big><Tap onTap={go(card.drills?.lastFive)} label="Your last five rounds">{card.puttsPerRound.last} putts</Tap></Big>}{card.puttsPerRound && <Line dim>per round in your last five, from <Tap onTap={go(card.drills?.firstFive)}>{card.puttsPerRound.first} in your first five</Tap></Line>}{card.fairwayPct != null && <Line><Tap onTap={go(card.drills?.fairways)}>{card.fairwayPct}% of fairways hit</Tap></Line>}{card.mostImproved && <Line><Tap onTap={go(card.drills?.improved)}>{card.mostImproved}</Tap></Line>}<SeasonForm points={card.putts} label="putts" /></>);
    case "headToHead": return (<><Eyebrow>HEAD TO HEAD</Eyebrow><Big><Tap onTap={go(card.drills?.won)} label="Matches won">{card.won}</Tap>–<Tap onTap={go(card.drills?.lost)} label="Matches lost">{card.lost}</Tap>{card.halved ? <>–<Tap onTap={go(card.drills?.halved)} label="Matches halved">{card.halved}</Tap></> : ""}</Big><Line dim>won–lost{card.halved ? "–halved" : ""} in match play</Line>{card.rival && <Line><Tap onTap={go(card.drills?.rival)}>Your most-played rival: <b>{card.rival.name}</b> — you {card.rival.won > card.rival.lost ? "lead" : card.rival.won < card.rival.lost ? "trail" : "are level"} {card.rival.won}–{card.rival.lost}{card.rival.halved ? `–${card.rival.halved}` : ""}</Tap></Line>}</>);
    case "badges": return (<><Eyebrow>BADGES EARNED</Eyebrow><Big>{card.earned.length}</Big><div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>{card.earned.slice(0, 8).map((b) => <span key={b.key} style={{ background: "rgba(255,255,255,0.08)", borderRadius: 999, padding: "4px 10px", color: C.cream, fontSize: 13 }}><Tap onTap={go(one(`${b.label} — the round that earned it`, b.roundId))}>{b.icon} {b.label}</Tap></span>)}</div>{card.rarest && <Line dim><Tap onTap={go(one(`${card.rarest.label} — the round that earned it`, card.rarest.roundId))}>Rarest: {card.rarest.icon} {card.rarest.label}</Tap></Line>}</>);
    case "club": return (<><Eyebrow>{card.clubs.length === 1 ? card.clubs[0].name.toUpperCase() : "YOUR CLUBS"}</Eyebrow>
      {card.clubs.length === 1 ? (<><Big>{card.clubs[0].totalRounds.toLocaleString()} rounds</Big><Line dim>played by the club this year — {card.clubs[0].members} members</Line>{splitAddsUp(card.clubs[0]) ? <Line><ClubSplit c={card.clubs[0]} go={go} /></Line> : <Line><Tap onTap={go(card.clubs[0].drill)}>{card.clubs[0].myRounds} of them yours</Tap></Line>}{card.clubs[0].topThree && <Line>You were <b style={{ color: C.gold }}>#{card.clubs[0].topThree}</b> in the club for rounds played</Line>}</>) : (
        <div data-season-clubs style={{ marginTop: 6 }}>
          {card.clubs.map((c) => (
            <div key={c.name} style={{ paddingTop: 8, paddingBottom: 8, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              <div style={{ color: C.cream, fontSize: 16, fontWeight: 800 }}>{c.name}</div>
              <div style={{ color: C.sage, fontSize: 13, marginTop: 2 }}>{splitAddsUp(c) ? <ClubSplit c={c} go={go} /> : <Tap onTap={go(c.drill)}>You played {c.myRounds} of the club's {c.totalRounds} rounds</Tap>}{c.topThree ? <> · <b style={{ color: C.gold }}>#{c.topThree}</b> in the club</> : null}</div>
            </div>
          ))}
        </div>
      )}
      {card.playedWithMost && <Line><Tap onTap={go(card.playedWithMost.drill)}>Played most with <b>{card.playedWithMost.name}</b> — {card.playedWithMost.rounds} game{card.playedWithMost.rounds === 1 ? "" : "s"} together</Tap></Line>}</>);
    case "closing": return (<><Eyebrow>{year + 1}</Eyebrow><Big>One number</Big><Line>{card.target}.</Line><Line dim>See you on the first tee.</Line></>);
    case "short": return (<><Eyebrow>{year} · {name.toUpperCase()}</Eyebrow><Big><Tap onTap={go(card.drill)} label="Your rounds">{card.rounds} round{card.rounds === 1 ? "" : "s"}</Tap></Big><Line>A short season — the full story starts at five rounds.</Line><Line dim>See you on the first tee in {year + 1}.</Line></>);
  }
}

export function SeasonStory({ summary, autoplay = true, intervalMs = 20000, onDrill, hold }: { summary: SeasonSummary; autoplay?: boolean; intervalMs?: number; onDrill?: (d: SeasonDrill) => void; hold?: boolean }) {
  // 212.171: the mechanics live in components/story-player (shared with the club's story): 20 s, countdown, ‹ ›, pause
  return <StoryPlayer cards={summary.cards.map((c) => <SeasonCardView key={c.kind} card={c} name={summary.name} year={summary.year} onDrill={onDrill} />)} autoplay={autoplay} intervalMs={intervalMs} kindOf={(k) => summary.cards[k].kind} dataAttr="data-season-card" hold={hold} />;
}
