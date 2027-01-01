"use client";
// 212.216 (owner, Dec 31: "should that be shown permanently? … probably can be made expandable"; mockup D): "Need to fix a score?" is one line until
// it is tapped. While scores are being corrected it stays open, so "Done correcting" can't be lost.
import React, { useState } from "react";
import { C } from "@/lib/golf";

export function FixAScore({ kind, busy = false, children }: { kind: "live" | "ended"; busy?: boolean; children: React.ReactNode }) {
  const [tapped, setTapped] = useState(false);
  const open = busy || tapped;
  return (
    <div data-fix-score={kind} style={{ background: C.greenLight, border: `1px solid ${busy ? C.gold : C.borderGreen}`, borderRadius: 12, padding: open ? "4px 14px 14px" : "4px 14px", marginTop: 16 }}>
      <button type="button" aria-expanded={open} disabled={busy} onClick={() => setTapped((v) => !v)}
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%", minHeight: 44, background: "none", border: "none", padding: 0, textAlign: "left", color: C.cream, fontSize: 14, fontWeight: 800, cursor: busy ? "default" : "pointer" }}>
        <span>{busy ? "Correcting scores" : "Need to fix a score?"}</span>{busy ? null : <span aria-hidden="true" style={{ color: C.gold }}>{open ? "▴" : "▾"}</span>}
      </button>
      {open ? children : null}
    </div>
  );
}
