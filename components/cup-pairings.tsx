"use client";
// components/cup-pairings.tsx — 212.178 (owner, Dec 26, the January trip): the captains' pairings on a Cup session that
// has no game yet. Each captain fills their OWN side's slots, match by match, from their players who are in; the other
// side is read-only to them; the organizer or an admin edits either. "Confirm" per side; a change clears that side's
// confirmation. Alternate shot's extra player is marked "plays along" (not scored, not in the game). The organizer sets
// up the game once both sides are confirmed — the plan becomes the game's groups (lib/cup-pairings planToLineup).
import { pairingHints, pickHint, type CupMatch } from "@/lib/cup-report";
import { shortNamer } from "@/lib/short-names";
import { waitingInMatches, waitingSentence } from "@/lib/tee-field";
import { noSplit } from "@/lib/no-split";
import React, { useMemo, useState } from "react";
import { C } from "@/lib/golf";
import { btn, inputStyle } from "@/components/ui";
import { TeamTag } from "@/components/game/team-tag";
import { fmtCompetitionPoints, type CompetitionPlayer, type CompetitionSession } from "@/lib/competition";
import { checkPlan, emptyPlan, matchesEach, planRows, planStatus, rosterNames, sideSize, unevenRule, type PairingsPlan, type PlanMatch } from "@/lib/cup-pairings";

export type PairingsPanelProps = {
  session: CompetitionSession;
  teamA: string; teamB: string; aColor: string; bColor: string;
  roster: CompetitionPlayer[];
  /** the field: who is in, by team (from the tee time's sign-ups); null when the session has no tee time (whole roster) */
  inA: string[]; inB: string[];
  plan: PairingsPlan | null;
  /** 212.206: user id → place on the tee time's waitlist */ waitlist?: Map<string, number>; onOpenTeeTime?: () => void; teeTimeSeq?: number | null;
  /** what the viewer may do */
  canEditA: boolean; canEditB: boolean; canPlayAlong: boolean;
  /** 212.199: the Cup's earlier matches — who has been partners, who has met */
  past?: CupMatch[];
  onSetSide: (side: "A" | "B", slots: { n: number; ids: string[] }[]) => Promise<void>;
  onConfirm: (side: "A" | "B", confirmed: boolean) => Promise<void>;
  onPlayAlong: (ids: string[]) => Promise<void>;
  /** 212.187: a session with NO tee time — who is in this round is ticked here (absent = unticked) */
  onSetAbsent?: (ids: string[]) => Promise<void>;
  /** 212.200 (owner, Dec 28): take a matchup away; `rows` = how many are on screen now */
  onRemove?: (n: number, rows: number) => Promise<void>;
  /** 212.200: Undo — the rows back, then both sides as they were */
  onRestore?: (rows: number, matches: PlanMatch[]) => Promise<string | undefined | void>;
  /** 212.200: the organizer may take away any matchup; a captain only one the other side hasn't filled */
  canRemoveAny?: boolean;
  /** 212.200: players left over after a Remove who aren't playing at all (out of this round, or Out on the tee time) */
  onNotPlaying?: (ids: string[]) => Promise<void>;
};

export function PairingsPanel({ session, teamA, teamB, aColor, bColor, roster, inA, inB, plan: planIn, canEditA, canEditB, canPlayAlong, past = [], onSetSide, onConfirm, onPlayAlong, onSetAbsent, onRemove, onRestore, canRemoveAny, onNotPlaying, waitlist, onOpenTeeTime, teeTimeSeq }: PairingsPanelProps) {
  const plan = planIn ?? emptyPlan();
  const names = useMemo(() => rosterNames(roster), [roster]);
  const size = sideSize(session.format, session.scramble_team_size);
  const rule = unevenRule(session.format);
  // 212.192: rows follow who is actually in matches — plays-along players don't count, and singles with uneven sides
  // shows a row for every player on the BIGGER side (the smaller side's player takes the extra one as his 2nd match)
  const alongSet = new Set(plan.play_along);
  const fieldA = inA.filter((id) => !alongSet.has(id)).length, fieldB = inB.filter((id) => !alongSet.has(id)).length;
  const rows = planRows(plan, session.format, fieldA, fieldB, session.scramble_team_size);
  // "+ Add a match" keeps an empty row on screen until someone is put in it (the server drops empty trailing matches)
  const [extra, setExtra] = useState(0);
  const shown = rows + extra;
  const [removed, setRemoved] = useState<{ n: number; rows: number; matches: PlanMatch[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const check = checkPlan(plan, session.format, inA, inB, names, session.scramble_team_size, waitlist?.keys());
  if (!size) return <div data-cup-pairings style={{ color: C.sage, fontSize: 12, marginTop: 9 }}>Colosseum: everyone on one side plays everyone on the other — nothing to pair.</div>;

  const matchAt = (n: number): PlanMatch => plan.matches.find((m) => m.n === n) ?? { n, a: [], b: [] };
  const earlier = past.filter((m) => m.sessionId !== session.id && (m.winner || m.result));
  const short = shortNamer(roster), nick = (id: string) => short(roster.find((p) => p.user_id === id), names[id] || "?");
  const used = (side: "A" | "B") => new Set(plan.matches.flatMap((m) => (side === "A" ? m.a : m.b)));
  const run = async (key: string, f: () => Promise<void>) => { setBusy(key); setErr(null); try { await f(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); } };
  const setSlot = (side: "A" | "B", n: number, k: number, id: string) => run(`${side}${n}${k}`, async () => {
    const field = new Set(side === "A" ? inA : inB);
    // a placed player who has gone out is dropped from what is sent, so the side can be fixed at all
    const slots = Array.from({ length: shown }, (_, i) => { const m = matchAt(i + 1); const ids = [...(side === "A" ? m.a : m.b)].filter((x) => field.has(x) || waitlist?.has(x)); return { n: i + 1, ids }; });   // 212.206: somebody on the waitlist stays until the captain changes that match — never dropped without being told
    const mine = slots[n - 1].ids;
    while (mine.length < k) mine.push("");
    if (id) mine[k] = id; else mine.splice(k, 1);
    await onSetSide(side, slots.map((s) => ({ n: s.n, ids: s.ids.filter(Boolean) })));
    setRemoved(null);
    if (id && n > rows) setExtra((x) => Math.max(0, x - 1));
  });
  const along = new Set(plan.play_along), keepAlong = plan.play_along.filter((id) => !waitlist?.has(id));
  const queued = waitingInMatches(plan.matches, waitlist?.keys() ?? []);
  // a side with somebody waiting isn't confirmed any more, whatever was tapped before the spot was lost
  const confirmedAt = { A: queued.some((q) => q.side === "A") ? null : plan.a_confirmed_at, B: queued.some((q) => q.side === "B") ? null : plan.b_confirmed_at };
  const goTo = (q: { n: number; side: "A" | "B" }) => { const el = document.querySelector<HTMLElement>(`[data-pairing-match="${q.n}"][data-pairing-side="${q.side}"] select`); el?.scrollIntoView?.({ block: "center", behavior: "smooth" }); el?.focus(); };
  // 212.200: remove a matchup. One added on this screen and never saved just goes; anything else goes on the server
  const word = session.format === "trifecta" ? "group" : "match";
  const mayRemove = (m: PlanMatch) => !!onRemove && shown > 1 && (canRemoveAny || (canEditA && !m.b.length) || (canEditB && !m.a.length));
  const remove = (n: number) => run(`rm${n}`, async () => {
    if (n > rows) { setExtra((x) => Math.max(0, x - 1)); return; }
    const before = { n, rows, matches: plan.matches };
    await onRemove!(n, rows); setRemoved(before);
  });
  const worth = rows * matchesEach(session.format), each = Number(session.points_per_match || 1);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  // who is left over once every remaining matchup is full
  const open = Array.from({ length: shown }, (_, i) => matchAt(i + 1)).some((m) => m.a.length < Math.min(size, 1) || m.b.length < Math.min(size, 1));
  const over = !open && plan.matches.length ? [...check.unplacedA, ...check.unplacedB] : [];

  // 212.195: chips mix both sides — the team after each name (in the button's own colour: a ticked chip is gold)
  const sideTag = (id: string) => { const k = roster.find((p) => p.user_id === id)?.team_key; return k ? <TeamTag plain team={{ key: k, name: k === "A" ? teamA : teamB, colour: k === "A" ? aColor : bColor }} /> : null; };

  const sideBox = (side: "A" | "B", m: PlanMatch) => {
    const ids = side === "A" ? m.a : m.b;
    const field = side === "A" ? inA : inB;
    const can = side === "A" ? canEditA : canEditB;
    const taken = used(side);
    // 212.191: singles — a player on the SMALLER side may be picked for a second match (one player, two matches at most)
    const smallerSide = session.format === "match" && (side === "A" ? inA.length < inB.length : inB.length < inA.length);
    const counts = new Map<string, number>(); plan.matches.flatMap((x) => (side === "A" ? x.a : x.b)).forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
    const someoneDoubled = [...counts.values()].some((n) => n > 1);
    const mayDouble = (id: string) => smallerSide && !someoneDoubled && (counts.get(id) ?? 0) === 1;
    const slots = Math.max(size, ids.length);
    return (
      <div data-pairing-side={side} data-pairing-match={m.n} style={{ background: C.green, border: `1px solid ${can ? (side === "A" ? aColor : bColor) : C.borderGreen}`, borderRadius: 10, padding: 8, minHeight: 44 }}>
        {Array.from({ length: slots }, (_, k) => {
          const cur = ids[k] || "";
          const wait = cur ? waitlist?.get(cur) : undefined, gone = !!cur && !field.includes(cur) && !wait;
          if (!can) return <div key={k} style={{ color: cur ? C.cream : C.sage, fontSize: 13, fontWeight: cur ? 800 : 500, padding: "8px 0", textDecoration: gone ? "line-through" : "none", ...(wait ? { background: C.noticeBg, color: "#26251F", borderRadius: 8, padding: "8px 12px" } : {}) }}>{cur ? names[cur] || "—" : "—"}{gone ? " (out)" : ""}{wait ? <span data-waitlisted={wait} style={{ display: "block", fontSize: 12, fontWeight: 700 }}>Waitlist #{wait}</span> : null}</div>;
          return (
            <select key={k} aria-label={`Match ${m.n}, ${side === "A" ? teamA : teamB} slot ${k + 1}`} disabled={!!busy} value={cur} onChange={(e) => void setSlot(side, m.n, k, e.target.value)}
              style={{ ...inputStyle, width: "100%", marginTop: k ? 6 : 0, fontSize: 13, minHeight: 44, ...(wait ? { background: C.noticeBg, border: `2px solid ${C.gold}`, fontWeight: 800 } : {}) }}>
              <option value="">{k < size ? "— pick —" : "— remove —"}</option>
              {wait ? <option value={cur}>{names[cur] || cur} · Waitlist #{wait}</option> : null}
              {gone ? <option value={cur}>{names[cur] || cur} (dropped out — replace)</option> : null}
              {field.filter((id) => id === cur || (!taken.has(id) && !along.has(id)) || mayDouble(id)).map((id) => <option key={id} value={id}>{names[id] || id}{id !== cur && taken.has(id) ? " (2nd match)" : ""}{id !== cur ? pickHint(earlier, id, ids.filter((x) => x !== cur), side === "A" ? m.b : m.a, nick) : ""}</option>)}
            </select>
          );
        })}
      </div>
    );
  };

  const confirmBtn = (side: "A" | "B") => {
    const can = side === "A" ? canEditA : canEditB;
    const at = confirmedAt[side];
    const name = side === "A" ? teamA : teamB;
    if (!can) return <div style={{ color: at ? C.cream : C.sage, fontSize: 12 }}>{name}: {at ? "confirmed ✓" : "not confirmed yet"}</div>;
    return <button type="button" data-confirm-side={side} disabled={!!busy || (!at && queued.some((q) => q.side === side))} onClick={() => void run(`c${side}`, () => onConfirm(side, !at))} style={{ ...btn(!at), fontSize: 12, minHeight: 44 }}>{at ? `${name} confirmed ✓ — change` : `Confirm ${name}'s side`}</button>;
  };

  return (
    <div data-cup-pairings style={{ marginTop: 10, background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 12, padding: 12 }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>PAIRINGS · {planStatus(planIn && { ...planIn, a_confirmed_at: confirmedAt.A, b_confirmed_at: confirmedAt.B }, teamA, teamB).toUpperCase()}</div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>
        {plan.matches.length || plan.row_count ? <div data-session-worth style={{ background: "#16503d", borderRadius: 10, color: C.cream, fontSize: 14, fontWeight: 800, padding: "12px 14px", margin: "8px 0" }}>{noSplit(`${session.format === "trifecta" ? `${count(rows, "group", "groups")} · ` : ""}${count(worth, "match", "matches")} · ${fmtCompetitionPoints(worth * each)} ${worth * each > 0 && worth * each <= 1 ? "point" : "points"}`)}</div> : null}
        {inA.length} v {inB.length} in · {size} a side{rule === "one_v_two" ? " · an odd player takes on two (1 v 2), or plays along" : session.format === "match" && inA.length !== inB.length ? " · the odd player plays along, or one on the smaller side plays two matches" : " · an odd player plays along, not scored"}
      </div>
      {/* 212.187: no tee time → the captains say who is playing; unticked = not in this round (the roster is 12, the field may be 9) */}
      {!session.tee_time_id && (onSetAbsent || (plan.absent ?? []).length) ? (() => {
        const absent = new Set(plan.absent ?? []);
        const row = (p: CompetitionPlayer) => <button key={p.user_id} type="button" data-in-round={p.user_id} aria-pressed={!absent.has(p.user_id)} disabled={!onSetAbsent || !!busy || used("A").has(p.user_id) || used("B").has(p.user_id)}
          title={used("A").has(p.user_id) || used("B").has(p.user_id) ? "In a match" : undefined}
          onClick={() => void run(`ab${p.user_id}`, () => onSetAbsent!(absent.has(p.user_id) ? [...absent].filter((x) => x !== p.user_id) : [...absent, p.user_id]))}
          style={{ ...btn(!absent.has(p.user_id)), border: `1px solid ${absent.has(p.user_id) ? C.sage : C.gold}`, fontSize: 12, minHeight: 44, padding: "6px 12px" }}>{names[p.user_id] || p.user_id}{sideTag(p.user_id)}{absent.has(p.user_id) ? "" : " ✓"}</button>;
        return <div data-in-this-round style={{ marginTop: 10 }}>
          <div style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>IN THIS ROUND — NO TEE TIME, SO TICK WHO IS PLAYING</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>{roster.filter((p) => p.team_key === "A").map(row)}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>{roster.filter((p) => p.team_key === "B").map(row)}</div>
        </div>;
      })() : null}
      {/* 212.206 (owner, mockup 11) */}
      {queued.length ? <div data-waitlist-in-match role="status" style={{ background: C.noticeBg, color: "#26251F", border: `1px solid ${C.gold}`, borderRadius: 12, padding: "12px 14px", marginTop: 12, fontSize: 14, lineHeight: 1.5 }}>
        <b>{waitingSentence(queued, (id) => names[id] || "A player", word)}</b><br />Pick someone else{new Set(queued.map((q) => q.side)).size === 1 ? ` for ${queued[0].side === "A" ? teamA : teamB}` : ""}, or make room on the tee time.
        <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
          {(queued[0].side === "A" ? canEditA : canEditB) ? <button type="button" data-change-match onClick={() => goTo(queued[0])} style={{ ...btn(true), flex: 1, minHeight: 44, padding: "8px 12px", fontSize: 13 }}>Change {word} {queued[0].n}</button> : null}
          {onOpenTeeTime ? <button type="button" onClick={onOpenTeeTime} style={{ ...btn(false), flex: 1, minHeight: 44, padding: "8px 12px", fontSize: 13 }}>Open tee time{teeTimeSeq != null ? ` #${teeTimeSeq}` : ""}</button> : null}
        </div>
      </div> : null}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, marginTop: 8 }}>
        <div style={{ color: aColor, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{teamA.toUpperCase()}</div>
        <div style={{ color: bColor, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>{teamB.toUpperCase()}</div>
      </div>
      {Array.from({ length: shown }, (_, i) => { const m = matchAt(i + 1); return (
        <div key={i} style={{ marginTop: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 44 }}>
            <div style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>{session.format === "trifecta" ? "GROUP" : "MATCH"} {i + 1}{m.a.length && m.b.length ? ` · ${m.a.length} v ${m.b.length}` : ""}</div>
            {mayRemove(m) ? <button type="button" data-remove-match={i + 1} aria-label={`Remove ${word} ${i + 1}`} disabled={!!busy} onClick={() => void remove(i + 1)} style={{ minHeight: 44, padding: "8px 0", background: "none", border: "none", color: C.cream, fontSize: 13, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>Remove</button> : null}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, marginTop: 4 }}>{sideBox("A", m)}{sideBox("B", m)}</div>
          {/* 212.199 (owner, Dec 27): who has already played whom — for information; any pairing can be repeated */}
          {(() => { const h = pairingHints(earlier, m.a, m.b, nick); return h.length ? <div data-pairing-history style={{ color: "#E4CF86", fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>{h.slice(0, 4).map((x) => <div key={x}>{noSplit(x)}</div>)}{h.length > 4 ? <div>and {h.length - 4} more</div> : null}</div> : null; })()}
        </div>); })}
      {removed && onRestore && canRemoveAny ? <div data-match-removed style={{ display: "flex", alignItems: "center", justifyContent: "space-between", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", marginTop: 8, color: C.cream, fontSize: 13 }}>
        <span>{word === "group" ? "Group" : "Match"} {removed.n} removed</span>
        <button type="button" data-undo-remove disabled={!!busy} onClick={() => void run("undo", async () => { const said = await onRestore(removed.rows, removed.matches); setRemoved(null); if (said) setErr(said); })} style={{ minHeight: 44, padding: "8px 0", background: "none", border: "none", color: C.gold, fontSize: 13, fontWeight: 800, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>Undo</button>
      </div> : null}
      {over.length && canPlayAlong ? <div data-not-in-match style={{ border: `1px solid ${C.gold}`, borderRadius: 10, padding: "12px 14px", marginTop: 8 }}>
        <div style={{ color: C.gold, fontSize: 11, fontWeight: 800 }}>NOT IN A MATCH</div>
        <div style={{ color: C.cream, fontSize: 14, fontWeight: 700, lineHeight: 1.45, marginTop: 4 }}>{over.map((id) => names[id] || "a player").join(", ")}</div>
        <div style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>They can still play and keep a card. Their scores won&apos;t count for the Cup.</div>
        <button type="button" data-over-along disabled={!!busy} onClick={() => void run("oa", async () => { setRemoved(null); await onPlayAlong([...keepAlong, ...over]); })} style={{ ...btn(false), border: `1px solid ${C.sage}`, width: "100%", minHeight: 44, marginTop: 8, fontSize: 13 }}>{over.length === 1 ? "Plays along" : over.length === 2 ? "Both play along" : `All ${over.length} play along`}</button>
        {onNotPlaying ? <button type="button" data-over-out disabled={!!busy} onClick={() => void run("oo", async () => { setRemoved(null); await onNotPlaying(over); })} style={{ ...btn(false), border: `1px solid ${C.sage}`, width: "100%", minHeight: 44, marginTop: 8, fontSize: 13 }}>{over.length === 1 ? "Isn't playing" : "They aren't playing"}</button> : null}
      </div> : null}
      {(canEditA || canEditB) && <button type="button" data-add-match disabled={!!busy} onClick={() => setExtra((x) => x + 1)} style={{ ...btn(false), border: `1px solid ${C.sage}`, width: "100%", marginTop: 8, fontSize: 12, minHeight: 44 }}>＋ Add a {session.format === "trifecta" ? "group" : "match"}</button>}
      {canPlayAlong && (   /* 212.187: every format — on the course on their own card, in no match */
        <div style={{ marginTop: 10 }}>
          <div style={{ color: C.sage, fontSize: 11, fontWeight: 800 }}>PLAYS ALONG — OWN CARD, IN NO MATCH</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
            {[...inA, ...inB].map((id) => <button key={id} type="button" data-play-along={id} disabled={!!busy || used("A").has(id) || used("B").has(id)} title={used("A").has(id) || used("B").has(id) ? "In a match" : undefined} onClick={() => void run(`pa${id}`, () => onPlayAlong(along.has(id) ? keepAlong.filter((x) => x !== id) : [...keepAlong, id]))}
              style={{ ...btn(along.has(id)), border: `1px solid ${along.has(id) ? C.gold : C.sage}`, fontSize: 12, minHeight: 44, padding: "6px 12px" }}>{names[id] || id}{sideTag(id)}{along.has(id) ? " ✓" : ""}</button>)}
          </div>
        </div>
      )}
      {plan.play_along.length && !canPlayAlong ? <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>Plays along, not scored: {plan.play_along.map((id) => names[id] || id).join(", ")}</div> : null}
      {check.oneVTwo.length ? <div style={{ color: C.gold, fontSize: 12, marginTop: 8 }}>Match{check.oneVTwo.length === 1 ? "" : "es"} {check.oneVTwo.join(", ")}: one player takes on two.</div> : null}
      {check.problems.length ? <div data-plan-problems style={{ color: C.sage, fontSize: 12, marginTop: 8, lineHeight: 1.5 }}>{check.problems.map((p) => <div key={p}>· {p}</div>)}</div> : <div data-plan-ok style={{ color: C.cream, fontSize: 12, marginTop: 8 }}>✓ Every player who is in has a match.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, marginTop: 10, alignItems: "center" }}>{confirmBtn("A")}{confirmBtn("B")}</div>
      {err ? <div style={{ color: C.overRedDark, fontSize: 12, marginTop: 8 }}>{err}</div> : null}
    </div>
  );
}
