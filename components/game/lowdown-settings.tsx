"use client";
// The Lowdown's settings (212.141) — Create's Format step and Setup → Format (until scoring starts). Team size (the
// balanced-teams suggestion; teams may still mix sizes), the scores that count on each hole ("Best 2 of 3"), the sit-out
// rotation for uneven teams, and the handicap allowance that follows from them — USGA's figure where it publishes one,
// the owner's BNN default for teams of three (lib/lowdown lowdownDefaultAllowance). The allowance itself stays editable
// in the usual allowance field; changing these settings moves it to the new default.
import React from "react";
import { C } from "@/lib/golf";
import { btn } from "@/components/ui";
import { lowdownDefaultAllowance, lowdownSubtitle, type LowdownMode } from "@/lib/lowdown";

export type LowdownSettingsValue = { teamSize: 2 | 3 | 4; count: 1 | 2 | 3 | 4; rotation: boolean };
export type LowdownSettingsPatch = Partial<LowdownSettingsValue>;

/** The allowance line under the settings: "90% — BNN default for best 2 of 3 (USGA publishes none for teams of three)". */
export function lowdownAllowanceNote(count: number, size: number, mode: LowdownMode, pct: number | null | undefined): string {
  const d = lowdownDefaultAllowance(count, size, mode);
  const best = lowdownSubtitle(count, size).toLowerCase();
  const why = d.source === "usga"
    ? `USGA's recommendation for ${mode === "match" && count === 1 && size > count ? "four-ball match play" : best}`
    : `the BNN default for ${best} (USGA publishes none for teams of three)`;
  return pct != null && pct !== d.pct ? `Allowance ${pct}% — changed from ${d.pct}%, ${why}.` : `Allowance ${d.pct}% — ${why}.`;
}

export function LowdownSettings({ value, mode, allowancePct, cupSize, pool, readOnly, onChange }: {
  value: LowdownSettingsValue; mode: LowdownMode; allowancePct: number | null | undefined;
  /** the scores a team actually chooses from once teams exist (the smallest team, with the rotation) — sets the note */
  pool?: number | null;
  /** a Ryder Cup session: the team size is the session's */
  cupSize?: number | null; readOnly?: boolean; onChange: (patch: LowdownSettingsPatch) => void;
}) {
  const size = (cupSize ?? value.teamSize) as 2 | 3 | 4;
  const head = (t: string, first = false) => <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: first ? 0 : 12 }}>{t}</div>;
  return (
    <div data-lowdown-settings style={{ background: C.greenLight, borderRadius: 12, padding: 12, marginTop: 10 }}>
      {cupSize ? (
        <>
          {head(`RYDER CUP · ${cupSize} V ${cupSize}`, true)}
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Every match is one Lowdown team from each side, {cupSize} players each — team v team, hole by hole, own ball.</div>
        </>
      ) : (
        <>
          {head("TEAM SIZE", true)}
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            {([2, 3, 4] as const).map((n) => (
              <button key={n} data-lowdown-size={n} disabled={readOnly} onClick={() => onChange({ teamSize: n, count: (Math.min(value.count, n - 1 || 1) || 1) as 1 | 2 | 3 | 4 })} style={{ ...btn(value.teamSize === n), flex: 1, fontSize: 13 }}>{n} players</button>
            ))}
          </div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>The balanced teams start at this size; the field may leave some teams a player short or over.</div>
        </>
      )}
      {head("SCORES THAT COUNT ON EACH HOLE")}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        {([1, 2, 3, 4] as const).filter((n) => n <= size).map((n) => (
          <button key={n} data-lowdown-count={n} disabled={readOnly} onClick={() => onChange({ count: n })} style={{ ...btn(value.count === n), flex: 1, fontSize: 13 }}>{n === size ? `All ${n}` : `Best ${n}`}</button>
        ))}
      </div>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>{lowdownSubtitle(Math.min(value.count, pool ?? size), pool ?? size)}{pool && pool !== size ? ` with these teams (the smallest has ${pool})` : ""} — everyone plays their own ball; each hole the team adds its {value.count === 1 ? "lowest net score" : `${Math.min(value.count, size)} lowest net scores`}.</div>
      {!cupSize ? (
        <>
          {head("UNEVEN TEAMS")}
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button data-lowdown-rotation="on" disabled={readOnly} onClick={() => onChange({ rotation: true })} style={{ ...btn(value.rotation), flex: 1, fontSize: 13 }}>Rotate sit-outs</button>
            <button data-lowdown-rotation="off" disabled={readOnly} onClick={() => onChange({ rotation: false })} style={{ ...btn(!value.rotation), flex: 1, fontSize: 13 }}>Count everyone</button>
          </div>
          <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>{value.rotation
            ? "A bigger team sits one player out on each hole, in turn, so every team counts from the same number of scores. The line-up shows who sits out which holes."
            : "Every player counts on every hole — a bigger team chooses its best scores from more players."}</div>
        </>
      ) : null}
      <div data-lowdown-allowance style={{ color: C.cream, fontSize: 12, marginTop: 12 }}>{lowdownAllowanceNote(Math.min(value.count, pool ?? size), pool ?? size, mode, allowancePct)}</div>
    </div>
  );
}
