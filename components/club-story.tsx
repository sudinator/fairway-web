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
const Row = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string | null }) => (
  <div style={{ paddingTop: 8, paddingBottom: 8, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
    <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{label}</div>
    <div style={{ color: C.cream, fontSize: 20, fontWeight: 800, marginTop: 2 }}>{value}</div>
    {sub ? <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{sub}</div> : null}
  </div>
);
const day = (d: string | null | undefined) => (d ? new Date(d + "T12:00:00").toLocaleDateString(undefined, { month: "long", day: "numeric" }) : "");
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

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

export function ClubStoryCardView({ card }: { card: ClubStoryCard }) {
  switch (card.kind) {
    case "cover": return (<><Eyebrow>THE CLUB&apos;S YEAR</Eyebrow><Big>{card.year}</Big><Line>{card.club}</Line>
      {card.firstGame && card.lastGame && <Line dim>{plural(card.games, "game")}, from {day(card.firstGame)} to {day(card.lastGame)}.</Line>}</>);
    case "numbers": return (<><Eyebrow>BY THE NUMBERS</Eyebrow><Big>{card.games} games</Big>
      <Line>{plural(card.rounds, "round")} by {plural(card.members, "member")} — {card.regulars} of them five rounds or more.</Line>
      <Line dim>{card.holesPlayed.toLocaleString()} holes scored, over {plural(card.courses, "course")}.</Line></>);
    case "months": return (<><Eyebrow>MONTH BY MONTH</Eyebrow>
      {card.busiest ? <><Big>{monthName(card.busiest.month)}</Big><Line dim>the busiest month — {plural(card.busiest.games, "game")}</Line></> : <Big>The season</Big>}
      <MonthBars gamesByMonth={card.gamesByMonth} busiest={card.busiest} /></>);
    case "courses": return (<><Eyebrow>WHERE WE PLAYED</Eyebrow><Big>{plural(card.courses, "course")}</Big>
      {card.mostPlayed && <Line>Home course: <b>{card.mostPlayed.course}</b> — {plural(card.mostPlayed.games, "game")}.</Line>}
      {card.toughest && <Line dim>Toughest: {card.toughest.course}, the field averaged {card.toughest.fieldGap.toFixed(1)} over its handicap{card.toughest.games ? ` (${plural(card.toughest.games, "game")})` : ""}.</Line>}</>);
    case "regular": return (<><Eyebrow>THE REGULARS</Eyebrow>
      {card.mostRounds ? <><Big>{card.mostRounds.count}</Big><Line>rounds for <b>{card.mostRounds.name}</b> — the most in the club.</Line></> : <Big>Every week</Big>}
      {card.streak && <Line dim>Longest streak: {card.streak.name}, {plural(card.streak.weeks, "week")} in a row.</Line>}</>);
    case "scores": return (<><Eyebrow>THE BEST ROUNDS</Eyebrow>
      {card.bestGross ? <><Big>{card.bestGross.score}</Big><Line>gross — <b>{card.bestGross.name}</b> at {card.bestGross.course}, {day(card.bestGross.date)}.</Line></> : null}
      {card.bestNet && <Row label="BEST NET" value={`${card.bestNet.score} · ${card.bestNet.name}`} sub={`${card.bestNet.course} · ${day(card.bestNet.date)}`} />}
      <Line dim>{completedRoundsNote({ shortenedRounds: card.shortenedRounds })}</Line></>);
    case "birdies": return (<><Eyebrow>BIRDIES</Eyebrow><Big>{card.grossBirdies}</Big><Line dim>birdies or better, club-wide, on members&apos; own cards.</Line>
      {card.mostNetBirdies && <Row label="MOST NET BIRDIES" value={`${card.mostNetBirdies.count} · ${card.mostNetBirdies.name}`} sub={card.mostNetBirdies.rounds ? `in ${plural(card.mostNetBirdies.rounds, "round")}` : null} />}
      {card.mostBirdiedHole && <Row label="FRIENDLIEST HOLE" value={`${card.mostBirdiedHole.course} · hole ${card.mostBirdiedHole.hole}`} sub={`${plural(card.mostBirdiedHole.birdies, "birdie")}${card.mostBirdiedHole.rounds ? ` in ${plural(card.mostBirdiedHole.rounds, "round")}` : ""}`} />}
      {card.nemesisHole && <Row label="NEMESIS HOLE" value={`${card.nemesisHole.course} · hole ${card.nemesisHole.hole}, par ${card.nemesisHole.par}`} sub={`+${card.nemesisHole.vsPar.toFixed(1)} against par on average${card.nemesisHole.rounds ? ` · ${plural(card.nemesisHole.rounds, "round")}` : ""}`} />}</>);
    case "improved": return (<><Eyebrow>ON THE WAY UP</Eyebrow>
      {card.mostImproved ? <><Big>{card.mostImproved.from.toFixed(1)} → {card.mostImproved.to.toFixed(1)}</Big><Line>Most improved: <b>{card.mostImproved.name}</b>{card.mostImproved.readings ? ` — over ${plural(card.mostImproved.readings, "round")}` : ""}.</Line></> : <Big>{card.standouts.count}</Big>}
      {card.standouts.count > 0 && <Line dim>{plural(card.standouts.count, "standout round")} this year{card.standouts.best ? ` — the best, ${card.standouts.best.name}, ${card.standouts.best.better.toFixed(1)} better than their handicap on ${day(card.standouts.best.date)}` : ""}.</Line>}</>);
    case "rivalry": return card.rivalry ? (<><Eyebrow>CLOSEST RIVALRY</Eyebrow><Big>{card.rivalry.aWins}–{card.rivalry.bWins}{card.rivalry.halved ? `–${card.rivalry.halved}` : ""}</Big>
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
    case "closing": return (<><Eyebrow>{card.year + 1}</Eyebrow><Big>See you out there</Big><Line>{card.club}</Line><Line dim>Same tee, same crew.</Line></>);
  }
}

export function ClubStoryView({ story, autoplay = true, intervalMs = 6000 }: { story: Story; autoplay?: boolean; intervalMs?: number }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = story.cards.length;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!autoplay) return;
    if (timer.current) clearInterval(timer.current);
    if (paused) return;
    timer.current = setInterval(() => setI((x) => (x + 1 < n ? x + 1 : x)), intervalMs);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [autoplay, paused, n, intervalMs]);
  const shell = (k: number, child: React.ReactNode) => (
    <div key={k} data-club-card={story.cards[k].kind} style={{ background: C.green, color: C.cream, borderRadius: autoplay ? 0 : 14, padding: 16, minHeight: autoplay ? "100%" : 220, boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      {child}
    </div>
  );
  if (!autoplay) return <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{story.cards.map((c, k) => shell(k, <ClubStoryCardView card={c} />))}</div>;
  return (
    <div data-club-story style={{ position: "relative", height: "100%", minHeight: 420, background: C.green, overflow: "hidden", userSelect: "none", touchAction: "manipulation" }}
      onPointerDown={() => setPaused(true)}
      onPointerCancel={() => setPaused(false)}
      onPointerUp={(e) => { setPaused(false); const box = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = (e.clientX - box.left) / Math.max(1, box.width); setI((v) => (x < 0.35 ? Math.max(0, v - 1) : Math.min(n - 1, v + 1))); }}>
      <div style={{ position: "absolute", top: 10, left: 12, right: 52, display: "flex", gap: 4 }}>
        {story.cards.map((_, k) => <div key={k} style={{ flex: 1, height: 3, borderRadius: 999, background: k <= i ? C.gold : C.greenMid }} />)}
      </div>
      {shell(i, <ClubStoryCardView card={story.cards[i]} />)}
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
        {stat("GAMES", s.games)}{stat("ROUNDS", s.rounds)}{stat("MEMBERS", s.members)}{stat("COURSES", s.courses)}{stat("BIRDIES", s.birdies)}
        {s.busiestMonth ? stat("BUSIEST", s.busiestMonth) : null}
      </div>
      {s.mostPlayedCourse && <div style={{ color: C.sage, fontSize: 12, marginTop: 12 }}>Home course: <b style={{ color: C.cream }}>{s.mostPlayedCourse}</b></div>}
      <div style={{ color: C.sage, fontSize: 11, marginTop: 12, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.10)", textAlign: "center" }}>Birdie Num Num · Club {story.year}</div>
    </div>
  );
}

/** The story in a sheet, from a report already in hand (the admin preview) or loaded by club and year. */
export function ClubStoryModal({ report, groupId, year, onClose }: { report?: ClubReport | null; groupId?: string; year?: number; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [loaded, setLoaded] = useState<ClubReport | null>(report ?? null);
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
        if (!data?.snapshot) setErr(`The club's ${year} story isn't published yet.`); else setLoaded(data.snapshot as ClubReport);
      } catch (e: any) { if (live) setErr(failureMessage("Couldn't load the club's story", e)); }
    })();
    return () => { live = false; };
  }, [supabase, report, groupId, year]);
  const story = useMemo(() => (loaded ? buildClubStory(loaded) : null), [loaded]);
  const shareRef = useRef<HTMLDivElement | null>(null);
  const { shareImage, busy, msg } = useCardExport(shareRef, story ? `club-${story.year}` : "club", story ? `${story.club} · ${story.year}` : "Club", () => (story ? clubStoryShareText(story) : ""));
  return (
    <BottomSheet onClose={onClose} panelStyle={{ height: "92vh", maxHeight: 760, padding: 0, background: C.green }} bodyStyle={{ padding: 0, height: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <button type="button" aria-label="Close" onClick={onClose} style={{ position: "absolute", top: 6, right: 8, zIndex: 2, background: "transparent", border: "none", color: C.cream, fontSize: 22, padding: 6 }}>×</button>
        {!story && !err && <div style={{ color: C.sage, textAlign: "center", marginTop: "30vh" }}>Putting the club&apos;s year together…</div>}
        {err && <div style={{ color: C.gold, textAlign: "center", marginTop: "30vh", padding: 16 }}>{err}</div>}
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

/** The club page card: "The club's <year> story is ready" — shown when a year edition is published for this club. */
export function ClubStoryEntry({ groupId, openYear, onOpened }: { groupId: string; openYear?: number | null; onOpened?: () => void }) {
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
  const modal = open != null ? <ClubStoryModal groupId={groupId} year={open} onClose={() => setOpen(null)} /> : null;
  if (!years.length) return modal;
  return (
    <>
      {years.map((y) => (
        <button key={y} type="button" data-club-story-entry={y} onClick={() => setOpen(y)} style={{ ...btn(true), width: "100%", marginTop: 12, padding: "13px 16px", fontSize: 15, textAlign: "left", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 22 }}>🏆</span><span style={{ flex: 1 }}>The club&apos;s {y} story</span><span>▶</span>
        </button>
      ))}
      {modal}
    </>
  );
}
