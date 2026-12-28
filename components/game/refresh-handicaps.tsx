"use client";
// 212.197 (owner, Dec 27): "Refresh handicaps from the club" at the top of Manage Game → Players, and the summary it opens —
// what is different, a tick per player, nothing saved until Update. The rules are lib/handicap-refresh.
import React, { useState } from "react";
import { C } from "@/lib/golf";
import { btn, BottomSheet } from "@/components/ui";
import { handicapRefresh, refreshBlocked, refreshStatus, strokesLine, type ClubIndexes, type HandicapRefresh } from "@/lib/handicap-refresh";
import type { Game, Player } from "@/lib/game-types";

export type RefreshHandicapsProps = {
  game: Game; players: Player[];
  /** what the profiles said when the screen opened; null while loading or when they couldn't be read */
  clubIndexes: ClubIndexes | null;
  /** read the profiles again, now — null when it fails (the caller says so) */
  onLoad: () => Promise<ClubIndexes | null>;
  /** save these (player row id → index); returns false when something was refused */
  onApply: (changes: { id: string; to: number }[]) => Promise<boolean>;
};
const one = (n: number | null) => (n == null ? "none" : n < 0 ? `+${Math.abs(n).toFixed(1)}` : n.toFixed(1));   // a plus handicap is written +1.2

export function RefreshHandicaps({ game, players, clubIndexes, onLoad, onApply }: RefreshHandicapsProps) {
  const [open, setOpen] = useState<HandicapRefresh | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const why = refreshBlocked(game, players);
  const start = async () => {
    if (busy || why) return;
    setBusy(true);
    try {
      const club = await onLoad(); if (!club) return;
      const r = handicapRefresh(game, players, club);
      setPicked(new Set(r.changes.filter((c) => !c.byHand).map((c) => c.id))); setOpen(r);
    } finally { setBusy(false); }
  };
  const apply = async () => {
    if (!open || busy || !picked.size) return;
    setBusy(true);
    try { if (await onApply(open.changes.filter((c) => picked.has(c.id)).map((c) => ({ id: c.id, to: c.to })))) setOpen(null); } finally { setBusy(false); }
  };
  const now = !why && clubIndexes ? handicapRefresh(game, players, clubIndexes) : null;
  const n = open?.changes.length ?? 0;
  return (
    <div data-refresh-handicaps style={{ marginTop: 10, marginBottom: 12 }}>
      {why ? <div data-refresh-off style={{ color: C.sage, fontSize: 12, lineHeight: 1.45 }}>{why}</div> : <>
        <button type="button" data-refresh-handicaps-button disabled={busy} onClick={() => void start()} style={{ ...btn(true), width: "100%", minHeight: 48, fontSize: 15 }}>{busy && !open ? "Checking…" : "↻ Refresh handicaps from the club"}</button>
        {now ? <div data-refresh-status style={{ color: now.changes.length ? C.cream : C.sage, fontSize: 12, marginTop: 6 }}>{now.changes.length ? "" : now.same ? "✓ " : ""}{refreshStatus(now)}</div> : null}
      </>}
      {open ? (
        <BottomSheet dismissOnBackdrop={false} onClose={() => { if (!busy) setOpen(null); }} maxWidth={440} bodyStyle={{ paddingTop: 0, paddingBottom: 0 }}
          header={<div style={{ padding: "13px 16px", marginRight: 32, color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 700 }}>{n ? `${n} ${n === 1 ? "handicap is" : "handicaps are"} different` : open.same ? "Nothing has changed" : "No club handicaps to check"}</div>}>
          <div data-refresh-summary>
            <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.45 }}>{n ? `${open.same ? `${open.same} other${open.same === 1 ? " already matches" : "s already match"} the club. ` : ""}Untick anyone you want to leave as is.` : open.same ? "Every handicap in this game matches the club's." : ""}</div>
            {open.changes.map((c) => (
              <label key={c.id} data-handicap-change={c.name} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, padding: "8px 0", marginTop: 8, borderTop: `1px solid ${C.borderGreen}`, cursor: "pointer" }}>
                <input type="checkbox" aria-label={`Update ${c.name}`} checked={picked.has(c.id)} disabled={busy} onChange={(e) => { const on = e.target.checked; setPicked((s) => { const next = new Set(s); if (on) next.add(c.id); else next.delete(c.id); return next; }); }} style={{ width: 22, height: 22, flex: "0 0 auto", accentColor: "#D8B24A" }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", color: C.cream, fontSize: 15, fontWeight: 700 }}>{c.name}</span>
                  <span style={{ display: "block", color: C.sage, fontSize: 12, lineHeight: 1.4 }}>{strokesLine(c)}</span>
                  {c.byHand ? <span style={{ display: "block", color: "#E4CF86", fontSize: 12 }}>Course handicap {c.chFrom} was set by hand</span> : null}
                  {c.flight ? <span style={{ display: "block", color: "#E4CF86", fontSize: 12 }}>Now fits Flight {c.flight.would} — stays in Flight {c.flight.now}</span> : null}
                </span>
                <span style={{ color: C.cream, fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>{one(c.from)} → {one(c.to)}</span>
              </label>
            ))}
            {open.notChecked.length ? <div data-refresh-not-checked style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 12, paddingTop: 8, borderTop: `1px solid ${C.borderGreen}` }}>Not checked: {open.notChecked.map((x) => `${x.name} (${x.why})`).join(", ")}</div> : null}
            {/* pinned: with twelve changes the button must still be on the screen (owner, Dec 27: "ensure that it is") */}
            <div style={{ display: "flex", gap: 10, marginTop: 8, position: "sticky", bottom: 0, background: C.greenLight, padding: "8px 0", borderTop: `1px solid ${C.borderGreen}` }}>
              <button type="button" disabled={busy} onClick={() => setOpen(null)} style={{ ...btn(false), flex: 1, minHeight: 44 }}>{n ? "Cancel" : "Close"}</button>
              {n ? <button type="button" data-refresh-apply disabled={busy || !picked.size} onClick={() => void apply()} style={{ ...btn(true), flex: 1.4, minHeight: 44 }}>{busy ? "Saving…" : picked.size ? `Update ${picked.size} ${picked.size === 1 ? "handicap" : "handicaps"}` : "Nothing ticked"}</button> : null}
            </div>
          </div>
        </BottomSheet>
      ) : null}
    </div>
  );
}
