"use client";
import { noSplit } from "@/lib/no-split";
import { holeSkip } from "@/lib/hole-skip";

import { strokeKeyLabel, type StrokeBasisKey } from "@/lib/game-shape";
import React, { useState } from "react";
import {
  C, Hole, Round, stablefordPts, ptsColor, adjustedGross, roundDifferential, differentialParts, handicapView, isGrossOnly, played, fmtDate, roundHoleCount, maxHoleScore, holePenalties } from "@/lib/golf";
import { ShortRoundSteps } from "@/components/ended-early";

// Player avatar: circular photo when one exists, otherwise a colored circle with
// the player's initials so the layout is always consistent (never a broken image).
const initialsOf = (name: string) =>
  (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "?";

// A stable, pleasant color derived from the name when no team accent is supplied.
// Each colour is paired with the ink that is actually readable on it. Initials used to be #fff
// on all seven, which fails AA on four — worst 2.40:1 on the teal, i.e. barely visible. The blue
// is 8% darker than the original #5A7BC0 because at that value NEITHER white nor dark ink cleared
// 4.5:1. Worst case across the palette is now 4.67:1.
const AVATAR_PALETTE: { bg: string; ink: string }[] = [
  { bg: "#16503D", ink: "#FFFFFF" },  // 9.34:1
  { bg: "#5271B0", ink: "#FFFFFF" },  // 4.83:1  (was #5A7BC0 at 4.18:1)
  { bg: "#B05B5B", ink: "#FFFFFF" },  // 4.67:1
  { bg: "#4FB8A8", ink: "#0E241B" },  // 6.80:1  (was #fff at 2.40:1)
  { bg: "#C9A227", ink: "#0E241B" },  // 6.75:1  (was #fff at 2.42:1)
  { bg: "#7A5BB0", ink: "#FFFFFF" },  // 5.32:1
  { bg: "#C77B3A", ink: "#0E241B" },  // 4.91:1  (was #fff at 3.32:1)
];
const avatarColors = (name: string) => {
  let h = 0;
  for (let i = 0; i < (name || "").length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
};
/** Kept for callers that only want the fill (team accents, chips). */
const colorFor = (name: string) => avatarColors(name).bg;

export function Avatar({ src, name, size = 32, accent, enlargeable = true, cssSize }: {
  src?: string | null; name: string; size?: number; accent?: string | null; enlargeable?: boolean;
  cssSize?: string; // responsive width (e.g. "min(65px, 90%)"); overrides fixed `size`
}) {
  const [open, setOpen] = useState(false);
  const ring = accent || "transparent";
  const common: React.CSSProperties = cssSize
    ? { width: cssSize, aspectRatio: "1 / 1", borderRadius: "50%", flexShrink: 0, boxShadow: accent ? `0 0 0 2px ${ring}` : "none" }
    : { width: size, height: size, borderRadius: "50%", flexShrink: 0, boxShadow: accent ? `0 0 0 2px ${ring}` : "none" };
  const initialsFont = cssSize ? 22 : Math.max(11, Math.round(size * 0.4));

  // Only real photos are tappable-to-enlarge (no point zooming an initials circle).
  const canEnlarge = !!src && enlargeable;

  const lightbox = open ? (
    <div
      onClick={(e) => { e.stopPropagation(); setOpen(false); }}
      style={{
        position: "fixed", inset: 0, background: "rgba(8,20,15,0.93)", zIndex: 1000,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: "pointer",
      }}
    >
      <img
        src={src!}
        alt={name}
        referrerPolicy="no-referrer"
        style={{ width: "min(80vw, 360px)", height: "min(80vw, 360px)", borderRadius: 14, objectFit: "cover", boxShadow: "0 12px 44px rgba(0,0,0,0.5)" }}
      />
      <div style={{ color: C.cream, fontSize: 18, fontWeight: 700, marginTop: 16 }}>{name}</div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>tap anywhere to close</div>
    </div>
  ) : null;

  const node = src ? (
    <img
      src={src}
      alt={name}
      style={{ ...common, objectFit: "cover", background: C.greenMid, cursor: canEnlarge ? "pointer" : "default" }}
      referrerPolicy="no-referrer"
      onClick={canEnlarge ? (e) => { e.stopPropagation(); setOpen(true); } : undefined}
    />
  ) : (
    <div
      style={{
        ...common,
        background: accent || avatarColors(name).bg,
        // Paired with the fill. A supplied team accent keeps white, since its contrast is the
        // caller's to own — that path is covered separately by the contrast guards.
        color: accent ? "#fff" : avatarColors(name).ink,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: initialsFont,
        fontFamily: "system-ui, sans-serif",
      }}
      aria-label={name}
    >
      {initialsOf(name)}
    </div>
  );

  return (<>{node}{lightbox}</>);
}

// Button roles. The app has 172 hand-rolled buttons in 129 distinct shapes, and HALF of them are
// "ghost" (transparent, text-only) — a role this helper never offered, so people invented one each
// time, each with its own padding, size and colour. Adding the missing roles is what stops that
// recurring; migrating the existing ones is separate work.
//
//   btn()                      secondary, standard
//   btn(true)                  primary, standard
//   btn("ghost")               transparent, C.sage
//   btn("danger")              destructive
//   btn("primary", "compact")  for buttons inline with text or inside a table row
//
// The boolean form is kept deliberately: 243 call sites use it and none should have to change.
export type BtnRole = "primary" | "secondary" | "ghost" | "danger";
export type BtnSize = "standard" | "compact";

const BTN_ROLE: Record<BtnRole, { background: string; color: string }> = {
  primary:   { background: C.gold,        color: C.green },
  secondary: { background: C.greenLight,  color: C.cream },
  ghost:     { background: "transparent", color: C.sage },
  danger:    { background: C.danger,      color: C.cream },
};

const BTN_SIZE: Record<BtnSize, { borderRadius: number; padding: string; fontSize: number; fontWeight: number }> = {
  standard: { borderRadius: 10, padding: "11px 20px", fontSize: 14, fontWeight: 800 },
  compact:  { borderRadius: 8,  padding: "7px 12px",  fontSize: 12, fontWeight: 700 },
};

export const btn = (
  role?: boolean | BtnRole,
  size: BtnSize = "standard",
): React.CSSProperties => {
  const r: BtnRole =
    role === true ? "primary" : role === false || role === undefined ? "secondary" : role;
  return { ...BTN_ROLE[r], ...BTN_SIZE[size], border: "none", cursor: "pointer" };
};

// APP_RULES #25: editable fields use C.field, not C.card. A field should read as a
// filled-in slot, not a sheet of paper — C.card is reserved for scorecards and score
// entry. C.cream was tried at 177.59 and is only 1.09:1 against C.card: invisible.
export const inputStyle: React.CSSProperties = {
  background: C.field, border: `1px solid ${C.fieldLine}`, borderRadius: 10,
  padding: "10px 13px", fontSize: 16, color: C.ink, width: "100%", boxSizing: "border-box",
};

// 212.145: plain-text labels end on a phrase (lib/no-split); anything richer is left as given
const phrase = (c: React.ReactNode) => (typeof c === "string" ? noSplit(c) : c);
export const Eyebrow = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <div style={{ color: C.gold, fontSize: 11, letterSpacing: 3, fontWeight: 700, marginTop: 16, marginBottom: 8, ...style }}>{phrase(children)}</div>
);

// Quiet secondary label bolted to a form control (a tier below Eyebrow section headers).
// Sage, uppercase, tight bottom margin so it sits right above its input.
export const FieldLabel = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", marginBottom: 5, ...style }}>{phrase(children)}</div>
);

// Standard bottom-sheet popup. Docks to the bottom, but its content ALWAYS clears the bottom nav bar
// + the iOS home indicator (paddingBottom), and never slides under the notch/status bar (maxHeight caps
// against safe-area-inset-top). Every bottom popup should use this so the last button is never hidden
// behind the nav bar. Pass panelStyle only for genuine per-sheet tweaks (e.g. textAlign).
export const SHEET_PANEL_BOTTOM = "calc(72px + env(safe-area-inset-bottom))"; // clears the ~56px nav + home indicator

/**
 * The ONE popup primitive. It knows the on-screen PERIMETER — the safe usable rectangle: top clears the
 * notch (env(safe-area-inset-top)), bottom clears the nav (72px) + iOS home indicator, with an equal
 * `margin` off every edge — and docks the card at the bottom of that rectangle. The card can NEVER exceed
 * the perimeter because it is POSITIONED to it, not sized by height math (no maxHeight/dvh/box-model
 * guesswork — that is what kept clipping under the notch). Same primitive as the red test frame. Optional
 * sticky `header` stays put while `children` scroll. Every popup should be built on this. It ALWAYS renders a
 * top-right × close control (APP_RULES #18) — do not add your own ×. APP_RULES #17.
 */
// Warn before losing unsaved edits on an intentional exit. beforeunload covers a browser
// refresh / tab-close / desktop reload; the shared UnsavedChangesSheet below covers an in-app
// back/cancel. (Mobile lock/background doesn't fire beforeunload — persistence via
// saveEditorDraft is what protects that case.)
export function useUnsavedGuard(dirty: boolean): void {
  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
}

// Confirm sheet shown when the user tries to leave a form with unsaved changes.
export function UnsavedChangesSheet({ open, saving, message, onSave, onDiscard, onKeepEditing }: {
  open: boolean;
  saving?: boolean;
  message?: string;
  onSave?: () => void;            // omit to offer only Discard / Keep editing
  onDiscard: () => void;
  onKeepEditing: () => void;
}) {
  if (!open) return null;
  return (
    <BottomSheet onClose={onKeepEditing} maxWidth={420} panelStyle={{ background: C.greenMid }}
      header={<div style={{ padding: "14px 44px 10px 16px", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
        <div style={{ color: C.cream, fontSize: 16, fontWeight: 800 }}>Unsaved changes</div>
      </div>}>
      <div style={{ color: C.sage, fontSize: 13.5, lineHeight: 1.5, marginBottom: 14 }}>
        {message || "You have edits that haven't been saved. Leaving now will lose them."}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {onSave && <button disabled={saving} onClick={onSave} style={{ ...btn(true), width: "100%" }}>{saving ? "Saving…" : "Save changes"}</button>}
        <button onClick={onDiscard} style={{ ...btn(false), width: "100%", color: C.overRedDark }}>Discard &amp; leave</button>
        <button onClick={onKeepEditing} style={{ ...btn(false), width: "100%" }}>Keep editing</button>
      </div>
    </BottomSheet>
  );
}

// Backdrop dismiss that survives a scroll.
//
// APP_RULES #26: a scrollable overlay must not close on a backdrop tap. The failure is subtle —
// `onClick` fires on whatever sits under the finger when it lifts, so a scroll that starts inside
// the panel and drifts onto the scrim registers as a backdrop tap and discards what the user was
// entering. `stopPropagation` on the panel does not help: the click target really is the backdrop.
//
// The fix is to require that the gesture BEGAN on the backdrop too, and that the finger did not
// travel far. Spread onto the element that owns the scrim:
//
//     <div {...backdropDismiss(onClose)} style={{ position: "fixed", inset: 0, ... }}>
//
// Pass undefined to make an overlay non-dismissible.
export function backdropDismiss(onClose?: () => void) {
  if (!onClose) return {};
  let startedHere = false;
  let sx = 0, sy = 0;
  return {
    onPointerDown: (e: React.PointerEvent) => {
      startedHere = e.target === e.currentTarget;
      sx = e.clientX; sy = e.clientY;
    },
    onClick: (e: React.MouseEvent) => {
      if (e.target !== e.currentTarget) return;          // a click inside the panel
      if (!startedHere) return;                          // gesture began on the panel — a scroll
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) return;  // a drag, not a tap
      onClose();
    },
  };
}

export function BottomSheet({ onClose, children, header, panelStyle, bodyStyle, maxWidth = 520, margin = 12, scrim = "rgba(8,26,20,.72)", dismissOnBackdrop = true }: {
  onClose?: () => void;
  children: React.ReactNode;
  header?: React.ReactNode;
  panelStyle?: React.CSSProperties;
  bodyStyle?: React.CSSProperties;
  maxWidth?: number;
  margin?: number;
  scrim?: string;
  dismissOnBackdrop?: boolean;
}) {
  return (
    <>
      <div aria-hidden onClick={dismissOnBackdrop ? onClose : undefined} style={{ position: "fixed", inset: 0, background: scrim, zIndex: 80 }} />
      <div style={{ position: "fixed",
        top: `calc(env(safe-area-inset-top, 0px) + ${margin}px)`,
        bottom: `calc(72px + env(safe-area-inset-bottom, 0px) + ${margin}px)`,
        left: margin, right: margin, zIndex: 81,
        display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", pointerEvents: "none" }}>
        <div onClick={(e) => e.stopPropagation()} style={{
          pointerEvents: "auto", position: "relative", width: "100%", maxWidth, flex: "0 1 auto", minHeight: 0, overflow: "hidden",
          background: C.greenLight, borderRadius: 14, boxShadow: "0 8px 40px rgba(0,0,0,.55)",
          display: "flex", flexDirection: "column", ...panelStyle,
        }}>
          {onClose && (
            <button onClick={onClose} aria-label="Close" style={{ position: "absolute", top: 10, right: 10, zIndex: 3, background: "rgba(255,255,255,0.14)", border: "none", color: C.cream, width: 30, height: 30, borderRadius: 14, fontSize: 17, fontWeight: 800, lineHeight: 1, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
          )}
          {header != null && <div style={{ flexShrink: 0 }}>{header}</div>}
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "18px 16px", ...bodyStyle }}>{children}</div>
        </div>
      </div>
    </>
  );
}

// Compact date field: shows a short M/D/YY date in the page font (so it matches
// every other input) with a real native date picker layered transparently on top.
// Tappable explainer for a round's Score Differential — shows the WHS formula with this round's actual
// numbers substituted, step by step. Built on the BottomSheet perimeter primitive.
export function DifferentialSheet({ round: saved, onClose }: { round: Round; onClose: () => void }) {
  const round = handicapView(saved);   // 212.213: nine holes of an eighteen are read on the nine's rating
  const short = differentialParts(saved), isShort = !!short && (!!short.finish || short.played === 9);   // 212.214: 9 to 17 holes have their own two steps
  const ag = adjustedGross(round);
  const cr = round.rating;
  const sl = round.slope;
  const diff = roundDifferential(round);
  const gross = isGrossOnly(round);
  const canCalc = ag != null && cr != null && sl != null && diff != null;

  const InputRow = ({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) => (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "6px 0" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: C.cream, fontSize: 13 }}>{label}</div>
        {note && <div style={{ color: C.sage, fontSize: 11, marginTop: 1, lineHeight: 1.4 }}>{note}</div>}
      </div>
      <div style={{ color: C.cream, fontSize: 16, fontWeight: 800, fontFamily: "Georgia, serif", flexShrink: 0 }}>{value}</div>
    </div>
  );

  return (
    <BottomSheet onClose={onClose} maxWidth={460} panelStyle={{ background: C.greenMid }}
      header={
        <div style={{ padding: "14px 44px 10px 16px", borderBottom: `1px solid rgba(255,255,255,0.12)` }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", fontWeight: 700 }}>How this differential is calculated</div>
          <div style={{ color: C.cream, fontSize: 15, fontWeight: 500, marginTop: 4 }}>{round.course}{round.tee_name ? ` · ${round.tee_name}` : ""}</div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{fmtDate(round.played_at)}</div>
        </div>
      }>
      {!canCalc ? (
        <div style={{ color: C.sage, fontSize: 13, lineHeight: 1.6 }}>
          This round can’t show a differential — it needs a course rating, a slope, and an adjusted gross score. Add those to the round and it’ll appear here.
        </div>
      ) : isShort ? <ShortRoundSteps round={saved} /> : (
        <>
          <div style={{ color: C.cream, fontSize: 13.5, fontWeight: 700, textAlign: "center", fontFamily: "Georgia, serif", lineHeight: 1.5 }}>
            Differential = (113 ÷ Slope) × (Adjusted Gross − Course Rating)
          </div>

          <div style={{ background: C.greenLight, borderRadius: 12, padding: "8px 14px", marginTop: 14 }}>
            <InputRow label="Adjusted gross" value={ag}
              note={gross ? "Total score entered (no per-hole cap available)" : "Each hole capped at net double bogey (par + 2 + strokes received)"} />
            <div style={{ height: 1, background: "rgba(255,255,255,0.10)" }} />
            <InputRow label="Course rating" value={cr} note="The expected score for a scratch golfer" />
            <div style={{ height: 1, background: "rgba(255,255,255,0.10)" }} />
            <InputRow label="Slope" value={sl} note="Difficulty for a bogey golfer (113 = standard)" />
          </div>

          <div style={{ marginTop: 14, fontFamily: "Georgia, serif", fontSize: 15, color: C.cream, lineHeight: 2 }}>
            <div style={{ color: C.sage, fontSize: 11, fontFamily: "system-ui, sans-serif", letterSpacing: 0.4, textTransform: "uppercase", marginBottom: 2 }}>Step by step</div>
            <div>= (113 ÷ {sl}) × ({ag} − {cr})</div>
            <div>= {(113 / (sl as number)).toFixed(4)} × {((ag as number) - (cr as number)).toFixed(1)}</div>
            <div>= {((113 / (sl as number)) * ((ag as number) - (cr as number))).toFixed(3)}</div>
            <div style={{ color: C.gold, fontWeight: 800 }}>= {diff.toFixed(1)} <span style={{ color: C.sage, fontSize: 11, fontWeight: 500, fontFamily: "system-ui, sans-serif" }}>(rounded to one decimal)</span></div>
          </div>

          <div style={{ color: C.sage, fontSize: 11.5, lineHeight: 1.6, marginTop: 14 }}>
            The differential measures your round against a standard-difficulty course, so rounds at different courses compare fairly. Your Handicap Index is the average of your lowest 8 differentials from your last 20 rounds.
          </div>
        </>
      )}
    </BottomSheet>
  );
}

export function ShortDateInput({ value, onChange, max }: { value: string; onChange: (v: string) => void; max?: string }) {
  const fmt = (iso: string) => {
    if (!iso) return "Pick date";
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d) return iso;
    return `${m}/${d}/${String(y).slice(2)}`;
  };
  return (
    <div style={{ position: "relative", display: "flex", width: "fit-content", marginTop: 6 }}>
      <div style={{ ...inputStyle, width: 116, fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: value ? C.ink : C.faint }}>{fmt(value)}</span>
        <span aria-hidden style={{ color: C.faint, fontSize: 12 }}>▾</span>
      </div>
      <input data-field-exception="date-overlay" aria-label="Pick date" type="date" value={value} max={max} onChange={(e) => onChange(e.target.value)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, border: "none", padding: 0, margin: 0, cursor: "pointer", background: "transparent" }} />
    </div>
  );
}

export function StatCard({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div style={{ background: C.greenLight, borderRadius: 14, padding: "14px 16px", flex: 1, minWidth: 118 }}>
      <div style={{ color: C.cream, fontSize: 26, fontWeight: 800, fontFamily: "Georgia, serif" }}>{value}</div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 3 }}>{noSplit(label)}</div>
      {sub ? <div style={{ color: C.sage, fontSize: 11, opacity: 0.7, marginTop: 2 }}>{noSplit(sub)}</div> : null}
    </div>
  );
}

export function ScoreMark({ hole }: { hole: Hole }) {
  if (!hole.strokes) return <span style={{ color: C.line }}>·</span>;
  const d = hole.strokes - hole.par;
  const base: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, fontWeight: 700, fontSize: 13 };
  // Double-ring marks use REAL nested borders (not box-shadow) so they survive PNG
  // export — html-to-image does not rasterize box-shadow. Outer span = outer ring +
  // gap (shows the card behind it), inner span = inner ring + number. Footprint stays 26x26.
  const doubleRing = (color: string, shape: "circle" | "square", fill?: string) => {
    const ri = shape === "circle" ? "50%" : 4;
    const ro = shape === "circle" ? "50%" : 6;
    return (
      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, border: `1.5px solid ${color}`, borderRadius: ro, padding: 1.5, boxSizing: "border-box" }}>
        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", border: `1.5px solid ${color}`, borderRadius: ri, color, fontWeight: 700, fontSize: 12, background: fill || "transparent" }}>{hole.strokes}</span>
      </span>
    );
  };
  // Birdie or better: circle (eagle gets a double circle).
  if (d <= -2) return doubleRing(C.birdie, "circle");
  if (d === -1) return <span style={{ ...base, border: `1.5px solid ${C.birdie}`, borderRadius: "50%", color: C.birdie }}>{hole.strokes}</span>;
  // Double bogey or worse: double square; triple+ (d>=3) adds a translucent blue fill.
  if (d >= 3) return doubleRing(C.bogey, "square", "rgba(46,90,184,0.22)");
  if (d === 2) return doubleRing(C.bogey, "square");
  if (d === 1) return <span style={{ ...base, border: `1.5px solid ${C.bogey}`, borderRadius: 6, color: C.bogey }}>{hole.strokes}</span>;
  return <span style={{ ...base, color: C.ink }}>{hole.strokes}</span>;
}

const cardTd = (head?: boolean): React.CSSProperties => ({
  border: `1px solid ${C.borderCard}`, textAlign: "center", padding: "5px 4px",
  fontSize: head ? 10 : 13, color: head ? C.faint : C.ink,
  fontWeight: head ? 700 : 400, letterSpacing: head ? 1 : 0, minWidth: 32,
});

export function NumPicker({ value, from, to, onChange, width = 46, dash = true, accent }: {
  value: number | null; from: number; to: number;
  onChange: (v: number | null) => void; width?: number; dash?: boolean; accent?: boolean;
}) {
  const opts: number[] = [];
  for (let n = from; n <= to; n++) opts.push(n);
  // Always include the current value as an option, even if it falls outside
  // from..to. A controlled <select> renders BLANK when its value has no matching
  // <option> (and WebKit is especially fussy on resume), so this guarantees the
  // saved score is always displayable.
  if (value != null && !opts.includes(value)) {
    opts.push(value);
    opts.sort((a, b) => a - b);
  }
  return (
    // DOCUMENTED EXCEPTION (owner, Oct 22 2026): the score-entry number picker keeps its own compact look — score
    // entry is its own surface family. Reviewed and kept; see DISPLAY_RULES.md §2 "Field-style exceptions".
    <select data-field-exception="score-picker"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : parseInt(e.target.value, 10))}
      style={{
        background: accent ? C.cream : C.card, border: `1px solid ${C.borderCard}`, borderRadius: 8,
        padding: "6px 2px", fontSize: 15, color: C.ink, width, textAlign: "center", textAlignLast: "center",
      } as React.CSSProperties}
    >
      {dash && <option value="">–</option>}
      {opts.map((n) => <option key={n} value={n}>{n}</option>)}
    </select>
  );
}

// FIT-TO-WIDTH — measures its content's natural width and scales it down to fit
// the available width (never up), so a scorecard never runs off-screen. Wrap any
// card that could exceed the viewport in this.
export function FitToWidth({ children }: { children: React.ReactNode }) {
  const outerRef = React.useRef<HTMLDivElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);
  const [st, setSt] = React.useState<{ scale: number; width: number | string; height?: number }>({ scale: 1, width: "100%" });
  React.useLayoutEffect(() => {
    const measure = () => {
      const o = outerRef.current, i = innerRef.current;
      if (!o || !i) return;
      const pw = i.style.width, pt = i.style.transform;
      i.style.width = "max-content"; i.style.transform = "none";
      const natural = i.scrollWidth;
      const avail = o.clientWidth;
      i.style.width = pw; i.style.transform = pt;
      const scale = natural > 0 && natural > avail ? avail / natural : 1;
      const width: number | string = scale < 1 ? natural : "100%";
      const height = scale < 1 ? Math.ceil(i.offsetHeight * scale) : undefined;
      setSt((c) => (c.scale === scale && c.width === width && c.height === height ? c : { scale, width, height }));
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(measure); if (outerRef.current) ro.observe(outerRef.current); }
    window.addEventListener("resize", measure);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [children]);
  return (
    <div ref={outerRef} style={{ width: "100%", overflow: "hidden", height: st.height }}>
      <div ref={innerRef} style={{ width: st.width, transformOrigin: "top left", transform: st.scale < 1 ? `scale(${st.scale})` : undefined }}>
        {children}
      </div>
    </div>
  );
}

// ---------------- Shared vertical scorecards ----------------
// A single per-hole row model used by every entry scorecard (individual & group).
export type EntryHole = {
  n: number; par: number; si: number | null; yards?: number | null;
  strokes: number | null; putts: number | null; fairway: "hit" | "miss" | "left" | "right" | null;
  penalties?: number | null;
  sand?: boolean | null; // greenside bunker this hole
  /**
   * Every stroke basis in play for this player on this hole, from lib/game-shape.strokeSets.
   * ONE source: a dot cannot be drawn without a basis and a written label (185.0). Optional so
   * legacy callers that only supply recv/indRecv still render their single set.
   */
  sets?: { key: StrokeBasisKey; strokes: number; gives: number; label: string }[];   // 212.1: the shared type (it had its own copy)
  recv: number; // handicap strokes received on this hole (relative/match basis for match & trifecta)
  indRecv?: number; // individual (full playing handicap) strokes — low-net / Stableford side game
  gives?: number; // strokes GIVEN on this hole (match play, lower-handicap player)
};

// SCORE ENTRY — vertical, one row per hole, fits screen width (no horizontal scroll).
// Used by both individual stroke play and group play so the card is identical everywhere.
// UNIFIED HOLE EDITOR — one popup to enter score, fairway, putts, sand & penalty.
// Reused by the group scorecard, the personal score-entry card, the solo round
// editor and the match card. Writes each change live via onPatch; the optional
// onNext advances (next player on the group card, next hole on a personal card).
export function HoleScoreModal({ title, par, si, yardage, strokes, putts, fairway, penalties, sand, recv, showFairway = true, showPutts = true, showPenalties = true, scoreLocked = false, lockedByName, onPatch, onNext, onClose, belowPicker, sets }: {
  /** 212.223: every stroke mark the card shows on this hole; without it, the plain course-handicap dot */
  sets?: MarkSet[];
  title: string;
  par: number;
  si: number | null;
  yardage?: number | null;
  strokes: number | null;
  putts: number | null;
  fairway: "hit" | "miss" | "left" | "right" | null;
  penalties: number | null;
  sand: boolean;
  recv: number;
  showFairway?: boolean;
  showPutts?: boolean;
  showPenalties?: boolean;
  scoreLocked?: boolean;
  lockedByName?: string | null;
  onPatch: (patch: { strokes?: number | null; putts?: number | null; fairway?: "hit" | "miss" | "left" | "right" | null; penalties?: number | null; sand?: boolean | null }) => void;
  onNext?: () => void;
  onClose: () => void;
  belowPicker?: React.ReactNode;
}) {
  const net = strokes != null && strokes > 0 ? strokes - recv : null;
  const netDouble = par + 2 + recv;
  const clampG = (v: number) => Math.max(1, Math.min(maxHoleScore(par), v));
  const sfPts = stablefordPts(strokes, par, recv);
  const picks = Array.from(new Set([par - 1, par, par + 1, par + 2].filter((v) => v >= 1 && v <= netDouble)));
  const fwBtns: [("hit" | "left" | "right"), string][] = [["hit", "✓ Hit"], ["left", "◀ Left"], ["right", "Right ▶"]];
  // 212.148: once any stat is on the hole, an untouched penalty count reads as 0 (none); before that, nothing is picked.
  const penSel = holePenalties({ putts, fairway, penalties, sand });
  return (
    <div data-hole-editor {...backdropDismiss(onClose)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 300, maxWidth: "100%", maxHeight: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 32px)", overflowY: "auto", background: C.card, borderRadius: 14, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ color: C.ink, fontWeight: 800, fontSize: 15 }}>{title}</div>
          {recv > 0 && (
            <div style={{ color: C.faint, fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
              <StrokeMarks sets={sets?.length ? sets : [{ key: "course", strokes: recv, gives: 0 }]} max={3} style={{ width: 28, height: 30 }} />
              gets {recv} stroke{recv === 1 ? "" : "s"}
            </div>
          )}
        </div>
        <div style={{ color: C.faint, fontSize: 11, marginTop: 2 }}>Par {par}{yardage ? ` · ${yardage} yds` : ""} · SI {si ?? "–"}</div>

        <div style={{ color: C.ink, fontSize: 13, marginTop: 14, marginBottom: 5 }}>Score (gross){scoreLocked && <span style={{ color: C.faint }}> · 🔒 kept by {lockedByName || "the scorer"}</span>}</div>
        {scoreLocked ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#F1EFE8", border: "1px solid #E4DFCF", borderRadius: 10, padding: "10px 12px" }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: net == null ? C.faint : net < par ? "#1B7A4B" : net === par ? "#1E5B8A" : "#C0392B" }}>{strokes && strokes > 0 ? strokes : "–"}</span>
            {net != null && <span style={{ color: C.faint, fontSize: 12 }}> · net {net}</span>}
            {strokes != null && strokes > 0 && <span style={{ color: "#0E3B2E", fontSize: 12, fontWeight: 800, background: "#E7EFE9", borderRadius: 6, padding: "1px 7px" }}>{sfPts ?? 0} pts</span>}
            <span style={{ marginLeft: "auto", color: C.faint, fontSize: 11 }}>view only</span>
          </div>
        ) : (<>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => onPatch({ strokes: clampG((strokes || par) - 1) })} style={{ width: 38, height: 38, borderRadius: 8, border: `0.5px solid ${C.borderCard}`, background: C.card, color: C.ink, fontSize: 20, cursor: "pointer" }}>−</button>
          <div style={{ flex: 1, textAlign: "center" }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: net == null ? "#C7C2B0" : net < par ? "#1B7A4B" : net === par ? "#1E5B8A" : "#C0392B" }}>{strokes && strokes > 0 ? strokes : par}</span>
            {net != null && <span style={{ color: C.faint, fontSize: 12 }}> · net {net}</span>}
            {strokes != null && strokes > 0 ? <span style={{ color: "#0E3B2E", fontSize: 12, fontWeight: 800, background: "#E7EFE9", borderRadius: 6, padding: "1px 7px", marginLeft: 6 }}>{sfPts ?? 0} pts</span> : <span style={{ color: C.faint, fontSize: 11, marginLeft: 6 }}>· grey = par, tap to record</span>}
          </div>
          <button onClick={() => onPatch({ strokes: clampG((strokes || par) + 1) })} style={{ width: 38, height: 38, borderRadius: 8, border: "none", background: strokes != null && strokes >= maxHoleScore(par) ? "#9BB8AC" : C.green, color: "#fff", fontSize: 20, cursor: "pointer" }}>+</button>
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          {picks.map((v) => {
            const on = strokes === v;
            return <button key={v} onClick={() => onPatch({ strokes: v })} style={{ flex: 1, textAlign: "center", padding: "7px 0", borderRadius: 8, border: `0.5px solid ${on ? C.green : C.borderCard}`, background: on ? C.green : "#FBF8EE", color: on ? "#fff" : "#5C5847", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{v}</button>;
          })}
          <button onClick={() => onPatch({ strokes: netDouble })} style={{ flex: 1, textAlign: "center", padding: "7px 0", borderRadius: 8, border: `0.5px solid ${strokes === netDouble ? "#8B6A12" : "#E0CC8A"}`, background: strokes === netDouble ? "#EAD79A" : "#F6EFD8", color: "#8B6A12", fontWeight: 700, fontSize: 11, cursor: "pointer" }}>pickup</button>
        </div>
        </>)}

        {showFairway && (<>
          <div style={{ color: C.ink, fontSize: 13, marginTop: 14, marginBottom: 5 }}>Fairway {par < 4 ? <span style={{ color: C.faint }}>· n/a on a par 3</span> : ""}</div>
          <div style={{ display: "flex", gap: 6, opacity: par < 4 ? 0.62 : 1, pointerEvents: par < 4 ? "none" : "auto" }}>
            {fwBtns.map(([val, label]) => {
              const on = fairway === val; const isHit = val === "hit";
              return <button key={val} onClick={() => onPatch({ fairway: fairway === val ? null : val })} style={{ flex: 1, padding: "9px 0", borderRadius: 8, border: `0.5px solid ${on ? (isHit ? "#156B47" : C.birdie) : C.borderCard}`, background: on ? (isHit ? "#C7E6D1" : "#F2CFCB") : C.card, color: on ? (isHit ? "#0F5436" : C.birdie) : C.faint, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{label}</button>;
            })}
          </div>
        </>)}

        {showPutts && (<>
          <div style={{ color: C.ink, fontSize: 13, marginTop: 14, marginBottom: 5 }}>Putts {putts == null ? <span style={{ color: C.faint, fontWeight: 500 }}>· grey 2 = not recorded, tap to start</span> : ""}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button onClick={() => onPatch({ putts: putts == null ? 2 : Math.max(0, putts - 1) })} style={{ width: 34, height: 34, borderRadius: 8, border: `0.5px solid ${C.borderCard}`, background: C.card, color: C.ink, fontSize: 18, cursor: "pointer" }}>−</button>
            <span onClick={() => { if (putts == null) onPatch({ putts: 2 }); }} style={{ fontSize: 18, fontWeight: 700, minWidth: 20, textAlign: "center", color: putts == null ? "#C7C2B0" : C.ink, cursor: putts == null ? "pointer" : "default" }}>{putts == null ? 2 : putts}</span>
            <button onClick={() => onPatch({ putts: putts == null ? 2 : Math.min(10, putts + 1) })} style={{ width: 34, height: 34, borderRadius: 8, border: "none", background: C.green, color: "#fff", fontSize: 18, cursor: "pointer" }}>+</button>
            {putts != null && <span onClick={() => onPatch({ putts: null })} style={{ color: "#B0AB98", fontSize: 11, textDecoration: "underline", cursor: "pointer", marginLeft: 4 }}>clear</span>}
          </div>
        </>)}

        {showPenalties && (<>
          <div style={{ color: C.ink, fontSize: 13, marginTop: 14, marginBottom: 5 }}>Sand / Penalty {penSel == null ? <span style={{ color: C.faint, fontWeight: 500 }}>· none is assumed once putts or a fairway are in</span> : ""}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <button onClick={() => onPatch({ sand: !sand })} style={{ border: `1px solid ${sand ? "#C9A227" : C.borderCard}`, background: sand ? "#EFE2C0" : C.card, color: sand ? "#7A5A12" : C.faint, borderRadius: 8, padding: "8px 12px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{sand ? "S · bunker" : "S"}</button>
            <span style={{ color: C.line }}>|</span>
            {[0, 1, 2, 3].map((nn) => (
              <button key={nn} onClick={() => onPatch({ penalties: nn })} style={{ width: 34, padding: "8px 0", textAlign: "center", border: `1px solid ${penSel === nn ? C.birdie : C.borderCard}`, background: penSel === nn ? "#F6DEDB" : C.card, color: penSel === nn ? C.birdie : C.faint, borderRadius: 8, fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{nn}</button>
            ))}
          </div>
        </>)}

        {belowPicker}

        <div style={{ display: "flex", gap: 6, marginTop: 16 }}>
          <button onClick={() => onPatch({ strokes: null, putts: null, fairway: null, penalties: null, sand: null })} style={{ flex: 1, background: C.greenLight, color: C.cream, border: "none", borderRadius: 8, padding: "11px 4px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>Clear</button>
          {onNext && <button onClick={onNext} style={{ flex: 1.3, background: C.gold, color: C.ink, border: "none", borderRadius: 8, padding: "11px 4px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>Save &amp; next ▸</button>}
          <button onClick={onClose} style={{ flex: 1, background: C.green, color: C.cream, border: "none", borderRadius: 8, padding: "11px 4px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>Done</button>
        </div>
        <div style={{ color: C.faint, fontSize: 11, textAlign: "center", marginTop: 8 }}>Only the score is required · every stroke counts. For handicap, each hole caps at net double bogey ({netDouble}).</div>
      </div>
    </div>
  );
}

/**
 * The stroke-dot glyph for one basis. ONE definition for every surface — the personal card, the
 * group scorecard and the public share card all draw this, so a basis looks the same everywhere.
 *
 * Shape carries the meaning and colour reinforces it: no trio of hues separates three categories at
 * 6px for colour-blind readers (measured — the best available trio reaches dE ~12 against the ~35
 * needed), and shape also survives greyscale and a phone screen in sunlight.
 *   circle = course handicap   triangle = off your opponent   square = off the foursome low
 * `gives` outlines the SAME shape instead of filling it: a hollow triangle is "you give a stroke".
 */
export type MarkSet = { key: string; strokes: number; gives: number };
export const MARK_COLOR: Record<string, string> = {
  course: C.basisCourse, opponent: C.basisOpponent, group_low: C.basisGroupLow, alt_side: C.basisOpponent, team: C.basisOpponent,
  opponent2: "#7B4FA3", opponent3: "#7B4FA3",   // a second match's strokes, told apart from the first's
};
/**
 * 212.223 (owner, Jan 1): on EVERY card the triangle is top left, the square middle left and the dot bottom left. A mark that isn't there
 * leaves its place empty; the others never move up. The one place that lays marks out: no card stacks or centres its own.
 */
export function StrokeMarks({ sets, max = 2, gap = 2, style }: { sets: MarkSet[]; max?: number; gap?: number; style?: React.CSSProperties }) {
  const slot = (k: string) => (k === "course" ? 2 : k === "group_low" ? 1 : 0);
  return (
    <span data-stroke-marks style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-start", lineHeight: 0, flex: "none", ...style }}>
      {[0, 1, 2].map((n) => (
        <span key={n} data-slot={["top", "middle", "bottom"][n]} style={{ display: "flex", flexDirection: "column", minHeight: 8 }}>
          {sets.filter((r) => slot(r.key) === n && (r.strokes > 0 || r.gives > 0)).map((r) => (
            <span key={r.key} data-mark={r.key} style={{ display: "flex", gap }}>
              {Array.from({ length: Math.min(Math.max(r.strokes, r.gives), max) }).map((_, d) => strokeGlyph(r.key.startsWith("opponent") ? "opponent" : r.key, MARK_COLOR[r.key], r.strokes === 0, d))}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export function strokeGlyph(key: string, color: string, gives = false, i: number | string = 0) {
  // EVERY glyph occupies the same 8x8 box and centres inside it. The shapes have different natural
  // heights — a 7px triangle against a 6px circle and square — so drawing them bare left the rows
  // fractionally out of line, and nudging one by a pixel only moved the problem. A fixed box makes
  // the vertical rhythm identical by construction, whatever the shape.
  const BOX: React.CSSProperties = {
    width: 8, height: 8, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none", lineHeight: 0,
  };
  if (key === "opponent" || key === "alt_side" || key === "team") {
    return (
      <span key={i} style={BOX}>
        <svg width={8} height={7} viewBox="0 0 8 7" style={{ display: "block" }} aria-hidden>
          <polygon points="4,0.5 7.5,6.5 0.5,6.5" fill={gives ? "none" : color} stroke={color} strokeWidth={gives ? 1.2 : 0} strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  const shape: React.CSSProperties = { width: 6, height: 6, display: "block", borderRadius: key === "group_low" ? 1 : 999 };
  return (
    <span key={i} style={BOX}>
      <span style={gives ? { ...shape, border: `1.2px solid ${color}` } : { ...shape, background: color }} />
    </span>
  );
}

export function ScoreEntryCard({ readOnly = false, holes, hasHandicap, onSet, savingHole, showFairway = true, showPutts = true, showPenalties = true, opp, oppLabel, matchRun, matchMode = false, showSixes = false, strokeSixes = false, uncap = false, showIndivDots = false, matchStrokeLabel, scoreLocked = false, lockedByName, onActiveHole, resumeHole, opponents, allowancePct }: {
  /** 212.223: the game's allowance, for the key */
  allowancePct?: number | null;
  readOnly?: boolean;
  /** 212.202: one per opponent when the player has two — strokes, net and running score against each, under every hole */
  opponents?: { key: string; name: string; strokes: number[]; gives: number[]; run: string[] }[];
  holes: EntryHole[];
  hasHandicap: boolean;
  onSet: (i: number, patch: { strokes?: number | null; putts?: number | null; fairway?: "hit" | "miss" | "left" | "right" | null; penalties?: number | null; sand?: boolean | null }) => void;
  savingHole?: number | null;
  showFairway?: boolean;
  showPutts?: boolean;
  showPenalties?: boolean;
  opp?: (number | null)[];     // optional opponent gross per hole (match play) — read-only column
  oppLabel?: string;           // short opponent name for the column header
  matchRun?: (string | null)[]; // optional per-hole running match status labels (e.g. "1↑", "AS")
  matchMode?: boolean;          // when true (1:1 match), render one card per hole instead of the wide grid
  showSixes?: boolean;          // TGC: show Front/Middle/Last six net-Stableford subtotals at the top
  strokeSixes?: boolean;     // stroke games: show net-score (lowest) subtotals, not Stableford
  /** @deprecated 212.21 — every format now records the real score (maxHoleScore); kept so callers still compile */
  uncap?: boolean;
  showIndivDots?: boolean;      // relative games (match/four-ball/trifecta): also show blue individual (full-handicap) dots
  matchStrokeLabel?: string;
  scoreLocked?: boolean;        // group scoring: someone else owns my gross score — view-only, stats still editable
  lockedByName?: string | null; // who keeps the score, for the "kept by X" note
  onActiveHole?: (i: number) => void; // fires when a hole's editor opens, so the parent can persist the resume point
  resumeHole?: number | null;         // on mount, scroll this hole into view (lock/refresh resume)
}) {
  const two = opponents && opponents.length > 1 ? opponents : null;
  const showOpp = Array.isArray(opp) && !two;
  const showRun = Array.isArray(matchRun) && !two;
  // iOS WebKit can paint a controlled <select> blank when its value is set as the
  // screen first renders (e.g. resuming a round). Flipping this flag right after
  // mount forces the dropdowns to re-render so they show their saved value.
  const [hydrated, setHydrated] = React.useState(false);
  const [edit, setEdit] = React.useState<number | null>(null); // hole index whose editor popup is open
  React.useEffect(() => { if (readOnly) setEdit(null); }, [readOnly]);
  // 212.114 (owner, Nov 17): the skipped-hole check for PERSONAL rounds too — the same rule as the group card (lib/hole-skip);
  // here "the group" is just this card's holes. "Next hole" from the editor never skips, so only a tap is checked.
  const [skipAsk, setSkipAsk] = React.useState<{ openedIdx: number; expectedIdx: number } | null>(null);
  const skipDismissed = React.useRef<Set<number>>(new Set());
  const openEditNow = (i: number) => { if (readOnly) return; setEdit(i); onActiveHole?.(i); };
  const openEdit = (i: number) => {
    if (readOnly) return;
    const skip = skipDismissed.current.has(i) ? null : holeSkip([holes.map((h) => h.strokes)], holes.length, i);
    if (skip) { setSkipAsk({ openedIdx: i, expectedIdx: skip.expectedIdx }); return; }
    openEditNow(i);
  };
  const nextHole = () => { if (edit == null) return; const ni = edit + 1; if (ni < holes.length) openEditNow(ni); else setEdit(null); };
  const restoredRef = React.useRef(false);
  React.useEffect(() => {
    if (restoredRef.current || resumeHole == null || resumeHole <= 0 || !holes.length) return;
    restoredRef.current = true;
    requestAnimationFrame(() => setTimeout(() => {
      const el = document.getElementById(`sehole-${resumeHole}`);
      if (!el) return;
      const hdr = document.getElementById("scorecard-sticky");
      el.style.scrollMarginTop = `${(hdr?.offsetHeight ?? 72) + 10}px`;
      el.scrollIntoView({ block: "start", behavior: "auto" });
    }, 60));
  }, [resumeHole, holes.length]);
  React.useEffect(() => {
    const r = requestAnimationFrame(() => setHydrated(true));
    return () => cancelAnimationFrame(r);
  }, []);
  const cycleFw = (i: number, cur: "hit" | "miss" | "left" | "right" | null, par: number) => {
    if (par < 4) return;
    if (readOnly) return;
    onSet(i, { fairway: cur == null ? "hit" : cur === "hit" ? "left" : cur === "left" ? "right" : null });
  };
  // Basis → colour, one mapping for every surface (185.0). Light-ground variants: these rows are
  // cream, where the old C.dot was 3.00:1 and C.indivDot only 1.83:1 — the second set was barely
  // visible on this card at all.
  const BASIS_COLOR: Record<string, string> = {
    course: C.basisCourse, opponent: C.basisOpponent, group_low: C.basisGroupLow, alt_side: C.basisOpponent, team: C.basisOpponent,
  };
  /** The sets this hole actually draws, in basis order, skipping ones with nothing to show. */
  const setsOf = (h: EntryHole) => (h.sets && h.sets.length
    ? h.sets
    : [
        // A caller that supplies only `recv` and no `sets` is a SOLO ROUND — round-editor.tsx is the
        // only one left — and those strokes ARE the player's course handicap.
        //
        // This is why the solo round kept drawing a triangle across three attempts: matchStrokeLabel
        // DEFAULTED to "team match", so every caller looked like a match whether or not it was one.
        // A default that asserts a fact about the caller is a lie the caller never told; the label is
        // now undefined unless a caller passes it, and the basis follows from that.
        matchStrokeLabel
          ? { key: "opponent" as const, strokes: h.recv || 0, gives: h.gives || 0, label: matchStrokeLabel }
          : { key: "course" as const, strokes: h.recv || 0, gives: h.gives || 0, label: "course hcp" },
        ...(showIndivDots ? [{ key: "course" as const, strokes: h.indRecv || 0, gives: 0, label: "course hcp" }] : []),
      ]).filter((x) => (x.strokes > 0 || x.gives > 0) && !(two && x.key === "opponent"));
  /** Stableford points are always scored off the COURSE handicap, never a match-relative basis. */
  const courseRecv = (h: EntryHole) => {
    const c = (h.sets || []).find((x) => x.key === "course");
    return c ? c.strokes : (showIndivDots ? (h.indRecv || 0) : (h.recv || 0));
  };
  const anyStroke = holes.some((h) => setsOf(h).length > 0);
  const hasDots = anyStroke && hasHandicap;
  // Stableford is scored on the INDIVIDUAL (full course handicap) strokes on relative games
  // (match/four-ball/trifecta), matching the group scorecard; otherwise the game's own recv.
  const sfRecv = (h: EntryHole) => courseRecv(h);
  const headStyle: React.CSSProperties = { color: C.faint, fontSize: 11, letterSpacing: 0.5, fontWeight: 700, textTransform: "uppercase" };
  /** 212.202: a box per opponent — strokes, net, running score — for holes [from, to): one hole, or OUT / IN / TOTAL. */
  const twoStrip = (from: number, to: number) => two ? (
    <div data-two-opponents={to - from === 1 ? "hole" : "total"} style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, margin: "6px 2px 2px" }}>
      {two.map((o) => {
        const one = to - from === 1, sum = (a: number[]) => a.slice(from, to).reduce((x, y) => x + (y || 0), 0);
        const n = sum(o.strokes), g = sum(o.gives), played = holes.slice(from, to).some((h) => h.strokes);
        const net = holes.slice(from, to).reduce((x, h, k) => x + (h.strokes ? h.strokes - (o.strokes[from + k] || 0) : 0), 0);
        const run = o.run.slice(from, to).filter(Boolean).pop() ?? "", col = !run || run === "AS" ? C.ink : run.includes("UP") ? C.greenMid : C.birdie;
        return (
          <div key={o.key} data-vs={o.name} style={{ background: C.cell, border: `1px solid ${C.borderCard}`, borderRadius: 8, padding: "4px 10px", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4, color: C.ink, fontSize: 11, fontWeight: 700, minWidth: 0 }}>{/* 212.223: the mark first, top left, as on every card */}{one ? Array.from({ length: Math.min(Math.max(n, g), 3) }).map((_, d) => strokeGlyph("opponent", BASIS_COLOR.opponent, n === 0 && g > 0, d)) : null}
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>v {o.name}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 13, fontWeight: 800, color: C.ink, whiteSpace: "nowrap" }}><span>net {played ? net : "–"}</span><span style={{ color: col }}>{run || "·"}</span></div>
          </div>
        );
      })}
    </div>
  ) : null;

  const block = (from: number, to: number, label: string) => {
    const seg = holes.slice(from, to);
    if (seg.length === 0) return null;
    const sPar = seg.reduce((s, h) => s + (h.par || 0), 0);
    const sScore = seg.reduce((s, h) => s + (h.strokes || 0), 0);
    const sPutts = seg.reduce((s, h) => s + (h.putts || 0), 0);
    const sPen = seg.reduce((s, h) => s + (h.penalties || 0), 0);
    const sPts = seg.reduce((s, h) => s + (stablefordPts(h.strokes, h.par, sfRecv(h)) || 0), 0);
    const sYds = seg.reduce((s, h) => s + (h.yards || 0), 0);
    const sFwElig = seg.filter((h) => h.par >= 4 && h.fairway != null).length;
    const sFwHit = seg.filter((h) => h.par >= 4 && h.fairway === "hit").length;
    const sGirTot = seg.filter((h) => h.putts != null).length;
    const sGirHit = seg.filter((h) => h.putts != null && h.strokes != null && (h.strokes - h.putts) <= (h.par - 2)).length;
    // Option B: Hole no. + yardage (this player's tee) + S.I. on a top line; the
    // interactive scoring cells get their own full-width row beneath.
    const cols = `0.8fr${showOpp ? " 0.9fr" : ""}${hasDots ? " 0.7fr" : ""} 1.35fr${showFairway ? " 0.85fr" : ""}${showPutts ? " 0.8fr 1.15fr" : ""}${showPenalties ? " 1fr" : ""} 0.75fr${showRun ? " 0.95fr" : ""}`;
    const GridRow = (cells: React.ReactNode[], opts?: { header?: boolean }) => (
      <div style={{ display: "grid", gridTemplateColumns: cols, alignItems: "center", gap: 4, padding: opts?.header ? "0 2px 4px" : "3px 2px 0" }}>{cells}</div>
    );
    return (
      <div style={{ background: C.card, borderRadius: 12, padding: 10, flex: 1, minWidth: 300, border: `1px solid ${C.borderCard}` }}>
      {skipAsk ? (
        <BottomSheet dismissOnBackdrop={false} onClose={() => setSkipAsk(null)} maxWidth={440}
          header={<div style={{ padding: 16, marginRight: 32, color: C.cream, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 700 }}>Hole {skipAsk.openedIdx + 1}?</div>}>
          <div data-hole-skip-ask style={{ color: C.cream, fontSize: 14, lineHeight: 1.5 }}>
            Hole {skipAsk.expectedIdx + 1} hasn’t been scored yet. You’re probably on hole {skipAsk.expectedIdx + 1}.
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button type="button" data-hole-skip-anyway onClick={() => { skipDismissed.current.add(skipAsk.openedIdx); openEditNow(skipAsk.openedIdx); setSkipAsk(null); }} style={{ ...btn(false), flex: 1 }}>Score hole {skipAsk.openedIdx + 1}</button>
            <button type="button" data-hole-skip-switch onClick={() => { openEditNow(skipAsk.expectedIdx); setSkipAsk(null); }} style={{ ...btn(true), flex: 1 }}>Score hole {skipAsk.expectedIdx + 1}</button>
          </div>
        </BottomSheet>
      ) : null}
        <div style={{ position: "sticky", top: 0, zIndex: 3, background: C.green, margin: "-11px -11px 4px -11px" }}>
        <div style={{ background: C.card, padding: "10px 11px 5px 11px", borderTopLeftRadius: 12, borderTopRightRadius: 12, borderTop: `1px solid ${C.borderCard}`, borderLeft: `1px solid ${C.borderCard}`, borderRight: `1px solid ${C.borderCard}`, boxShadow: "0 7px 9px -9px rgba(0,0,0,0.5)" }}>
        <div style={{ color: C.green, fontSize: 11, letterSpacing: 2, fontWeight: 800, marginBottom: 6 }}>{label}</div>
        {GridRow([
          <div key="p" style={{ ...headStyle, textAlign: "center" }}>Par</div>,
          ...(showOpp ? [<div key="op" style={{ ...headStyle, textAlign: "center", color: C.gold }}>{oppLabel || "Opp"}</div>] : []),
          ...(hasDots ? [<div key="d" style={{ ...headStyle, textAlign: "center" }}>Hcp</div>] : []),
          <div key="sc" style={{ ...headStyle, textAlign: "center" }}>Score</div>,
          ...(showFairway ? [<div key="fw" style={{ ...headStyle, textAlign: "center" }}>FW</div>] : []),
          ...(showPutts ? [<div key="gir" style={{ ...headStyle, textAlign: "center" }}>GIR</div>] : []),
          ...(showPutts ? [<div key="pu" style={{ ...headStyle, textAlign: "center" }}>Putt</div>] : []),
          ...(showPenalties ? [<div key="pe" style={{ ...headStyle, textAlign: "center" }}>Sand/Pen</div>] : []),
          <div key="pt" style={{ ...headStyle, textAlign: "center" }}>Pts</div>,
          ...(showRun ? [<div key="ms" style={{ ...headStyle, textAlign: "center", color: C.gold }}>Match</div>] : []),
        ], { header: true })}
        </div>
        </div>
        {seg.map((h, j) => {
          const i = from + j;
          const maxStrokes = maxHoleScore(h.par);   // 212.21: the real score, every format (caps live in the calculations)
          const maxPutts = h.strokes != null && h.strokes > 0 ? Math.min(h.strokes, 6) : 6;
          const pts = stablefordPts(h.strokes, h.par, sfRecv(h));
          return (
            <div key={i} id={`sehole-${i}`} onClick={() => openEdit(i)} style={{ borderBottom: `1px solid ${C.borderCard}`, paddingBottom: 5, marginTop: j === 0 ? 0 : 4, borderRadius: 8, background: edit === i ? "#EDF3EE" : "transparent", cursor: readOnly ? "default" : "pointer" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "0 2px", flexWrap: "wrap" }}>
                <span style={{ color: C.ink, fontWeight: 800, fontSize: 14 }}>Hole {h.n}</span>
                <span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{h.yards ? <>· <b style={{ color: C.green }}>{h.yards}</b> yds </> : null}· S.I. {h.si ?? "–"}</span>
              </div>
              {GridRow([
                <div key="p" style={{ textAlign: "center", color: C.parBlue, fontWeight: 700, fontSize: 14 }}>{h.par}</div>,
                ...(showOpp ? [(() => {
                  const ov = opp![i] ?? null;
                  const mine = h.strokes;
                  const col = ov == null || mine == null ? C.faint : ov < mine ? C.birdie : ov > mine ? C.greenMid : C.ink;
                  return <div key="op" style={{ textAlign: "center", color: col, fontWeight: 800, fontSize: 15 }}>{ov ?? "·"}</div>;
                })()] : []),
                ...(hasDots ? [(() => {
                  // One line per basis, coloured by basis and explained by name in the legend below.
                  // Filled = strokes received; hollow = strokes GIVEN (pair bases, lower plays scratch).
                  const rows = setsOf(h);
                  if (!rows.length) return <div key="d" />;
                  return <div key="d" style={{ display: "flex", justifyContent: "center" }}><StrokeMarks sets={rows} max={3} style={{ width: 30, height: 32 }} /></div>;
                })()] : []),
                <div key="sc" style={{ textAlign: "center" }}>
                  {h.strokes
                    ? <ScoreMark hole={h as any} />
                    : <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: 36, height: 30, border: `1px dashed ${C.borderCard}`, borderRadius: 8, color: "#C7C2B0", fontWeight: 700, fontSize: 16, lineHeight: 1 }}>{h.par}</span>}
                </div>,
                ...(showFairway ? [
                  <div key="fw" style={{ textAlign: "center" }}>
                    <span style={{ fontWeight: 800, fontSize: 13, color: h.fairway === "hit" ? C.greenMid : (h.fairway === "left" || h.fairway === "right" || h.fairway === "miss") ? C.birdie : C.faint }}>{h.par < 4 ? "—" : h.fairway === "hit" ? "✓" : h.fairway === "left" ? "L" : h.fairway === "right" ? "R" : h.fairway === "miss" ? "✗" : "·"}</span>
                  </div>,
                ] : []),
                ...(showPutts ? [(() => {
                  const girHit = h.putts != null && h.strokes != null && (h.strokes - h.putts) <= (h.par - 2);
                  return (
                    <div key="gir" style={{ textAlign: "center" }}>
                      <span style={{ fontWeight: 800, fontSize: 13, color: h.putts == null ? C.faint : girHit ? C.greenMid : C.birdie }}>{h.putts == null ? "·" : girHit ? "✓" : "✗"}</span>
                    </div>
                  );
                })()] : []),
                ...(showPutts ? [
                  <div key="pu" style={{ textAlign: "center" }}>
                    <span style={{ color: C.faint, fontSize: 13 }}>{h.putts ?? "·"}</span>
                  </div>,
                ] : []),
                ...(showPenalties ? [(() => {
                  const penN = h.penalties || 0;
                  const sandOn = !!h.sand;
                  const disp = sandOn && penN > 0 ? "*" : sandOn ? "S" : penN > 0 ? String(penN) : "·";
                  const active = sandOn || penN > 0;
                  return (
                    <div key="pe" style={{ textAlign: "center" }}>
                      <span style={{ color: active ? C.birdie : C.faint, fontWeight: active ? 800 : 400, fontSize: disp === "*" ? 16 : 13 }}>{disp}</span>
                    </div>
                  );
                })()] : []),
                <div key="pt" style={{ textAlign: "center", color: ptsColor(pts), fontWeight: 800, fontSize: 14 }}>{pts ?? "·"}</div>,
                ...(showRun ? [(() => {
                  const lbl = matchRun![i] || "";
                  const col = lbl === "" ? C.faint : lbl === "AS" ? C.ink : lbl.includes("UP") ? C.greenMid : C.birdie;
                  return <div key="ms" style={{ textAlign: "center", color: col, fontWeight: 800, fontSize: 13 }}>{lbl || "·"}</div>;
                })()] : []),
              ])}
              {twoStrip(i, i + 1)}
            </div>
          );
        })}
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "6px 2px 0" }}>
          <span style={{ color: C.gold, fontWeight: 800, fontSize: 12 }}>{from === 0 ? "OUT" : "IN"}</span>
          {sYds > 0 ? <span style={{ color: C.faint, fontSize: 11 }}>· {sYds} yds</span> : null}
        </div>
        {GridRow([
          <div key="p" style={{ textAlign: "center", color: C.ink, fontWeight: 800, fontSize: 13 }}>{sPar}</div>,
          ...(showOpp ? [(() => {
            const oSum = opp!.slice(from, to).reduce((s: number, v) => s + (v || 0), 0);
            return <div key="op" style={{ textAlign: "center", color: C.gold, fontWeight: 800, fontSize: 14 }}>{oSum || "–"}</div>;
          })()] : []),
          ...(hasDots ? [<div key="d" />] : []),
          <div key="sc" style={{ textAlign: "center", color: C.green, fontWeight: 800, fontSize: 15 }}>{sScore || "–"}</div>,
          ...(showFairway ? [<div key="fw" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 11 }}>{sFwElig ? `${sFwHit}/${sFwElig}` : "–"}</div>] : []),
          ...(showPutts ? [<div key="gir" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 11 }}>{sGirTot ? `${sGirHit}/${sGirTot}` : "–"}</div>] : []),
          ...(showPutts ? [<div key="pu" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 13 }}>{sPutts || "–"}</div>] : []),
          ...(showPenalties ? [<div key="pe" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 13 }}>{sPen || "–"}</div>] : []),
          <div key="pt" style={{ textAlign: "center", color: C.green, fontWeight: 800, fontSize: 14 }}>{sPts}</div>,
          ...(showRun ? [(() => {
            let lbl = "";
            for (let k = to - 1; k >= from; k--) { if (matchRun![k]) { lbl = matchRun![k] as string; break; } }
            const col = lbl === "" ? C.faint : lbl === "AS" ? C.ink : lbl.includes("UP") ? C.greenMid : C.birdie;
            return <div key="ms" style={{ textAlign: "center", color: col, fontWeight: 800, fontSize: 13 }}>{lbl || "–"}</div>;
          })()] : []),
        ])}
        {twoStrip(from, to)}
      </div>
    );
  };

  // ---- Match-play layout: one compact card per hole (header strip + one field band) ----
  const mCell = (label: string, node: React.ReactNode) => (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2, minWidth: 0, padding: "0 1px" }}>
      <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: C.faint, letterSpacing: 0.2, whiteSpace: "nowrap" }}>{label}</span>
      {node}
    </div>
  );
  const valBox = (content: React.ReactNode, color: string, size = 16): React.ReactNode => (
    <div style={{ height: 34, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: size, color }}>{content}</div>
  );
  const matchCard = (i: number) => {
    const h = holes[i];
    const maxStrokes = maxHoleScore(h.par);   // 212.21: the real score, every format (caps live in the calculations)
    const maxPutts = h.strokes != null && h.strokes > 0 ? Math.min(h.strokes, 6) : 6;
    const pts = stablefordPts(h.strokes, h.par, sfRecv(h));
    const penN = h.penalties || 0; const sandOn = !!h.sand;
    const spDisp = sandOn && penN > 0 ? "*" : sandOn ? "S" : penN > 0 ? String(penN) : "·";
    const spActive = sandOn || penN > 0;
    const ov = showOpp ? (opp![i] ?? null) : null;
    const run = showRun ? (matchRun![i] || "") : "";
    const runCol = run === "" ? C.faint : run === "AS" ? C.ink : (run.includes("UP") || run.includes("↑")) ? C.greenMid : C.birdie;
    const yds = h.yards ?? null;
    return (
      <div key={h.n} id={`sehole-${i}`} onClick={() => openEdit(i)} style={{ background: C.card, border: `1px solid ${edit === i ? C.gold : C.borderCard}`, borderRadius: 12, overflow: "hidden", cursor: readOnly ? "default" : "pointer" }}>
        <div style={{ background: C.green, color: C.cream, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px" }}>
          <span style={{ fontSize: 16, fontWeight: 800 }}>{h.n}</span>
          <span style={{ fontSize: 12, color: C.sage, fontWeight: 500, flex: 1, marginLeft: 10 }}>Par <b style={{ color: "#EDE7D4" }}>{h.par}</b>{yds ? <> · <b style={{ color: "#EDE7D4" }}>{yds}</b> yds</> : null} · S.I. <b style={{ color: "#EDE7D4" }}>{h.si ?? "–"}</b></span>
          <span style={{ fontSize: 11, color: "#EDE7D4", fontWeight: 700, whiteSpace: "nowrap" }}>
            {two ? null : h.recv > 0 ? `you get ${h.recv}` : (h.gives || 0) > 0 ? `you give ${h.gives}` : <span style={{ color: C.sage }}>—</span>}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", padding: "5px 4px 6px", gap: 3 }}>
          <div style={{ flex: "none", alignSelf: "flex-end", paddingLeft: 4 }}><StrokeMarks sets={two ? setsOf(h).filter((r) => r.key === "course") : setsOf(h)} max={2} gap={1} style={{ width: 18, height: 32, marginBottom: 1 }} /></div>
          {mCell("Score", h.strokes ? <div style={{ height: 34, display: "flex", alignItems: "center", justifyContent: "center" }}><ScoreMark hole={h as any} /></div> : <div style={{ height: 34, display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: 34, height: 30, border: `1px dashed ${C.borderCard}`, borderRadius: 8, color: "#C7C2B0", fontWeight: 700, fontSize: 16, lineHeight: 1 }}>{h.par}</span></div>)}
          {mCell("FW", valBox(h.par < 4 ? "—" : h.fairway === "hit" ? "✓" : h.fairway === "left" ? "L" : h.fairway === "right" ? "R" : h.fairway === "miss" ? "✗" : "·", h.fairway === "hit" ? "#0F7A45" : (h.fairway === "left" || h.fairway === "right" || h.fairway === "miss") ? C.birdie : C.faint, 14))}
          {mCell("GIR", valBox(h.putts == null ? "·" : ((h.strokes != null && (h.strokes - h.putts) <= (h.par - 2)) ? "✓" : "✗"), h.putts == null ? C.faint : ((h.strokes != null && (h.strokes - h.putts) <= (h.par - 2)) ? C.greenMid : C.birdie), 14))}
          {mCell("Putt", valBox(h.putts ?? "·", C.faint, 15))}
          {mCell("S/Pen", valBox(spDisp, spActive ? C.birdie : C.faint, spDisp === "*" ? 18 : 15))}
          {two ? null : <div style={{ display: "flex", alignItems: "flex-end", gap: 3, background: "#F3EFE2", borderRadius: 8, borderLeft: `1px solid ${C.borderCard}`, marginLeft: 3, paddingLeft: 2 }}>
            {mCell("Match", valBox(run || "·", runCol, 13))}
            {mCell("Opp", valBox(ov ?? "·", ov == null ? C.faint : C.ink))}
            {mCell("Gets", valBox((h.gives || 0) > 0 ? <span style={{ display: "inline-flex", gap: 1 }}>{Array.from({ length: Math.min(h.gives || 0, 3) }).map((_, d) => strokeGlyph("opponent", C.basisOpponent, false, d))}</span> : "–", C.sage, 13))}
          </div>}
        </div>
        {two ? <div style={{ margin: "0 4px 6px" }}>{twoStrip(i, i + 1)}</div> : null}
      </div>
    );
  };
  const matchSummary = (from: number, to: number, label: string) => {
    const seg = holes.slice(from, to);
    const sScore = seg.reduce((a, h) => a + (h.strokes || 0), 0);
    const sPutts = seg.reduce((a, h) => a + (h.putts || 0), 0);
    const sPts = seg.reduce((a, h) => a + (stablefordPts(h.strokes, h.par, sfRecv(h)) || 0), 0);
    let run = ""; if (showRun) { for (let k = to - 1; k >= from; k--) { if (matchRun![k]) { run = matchRun![k] as string; break; } } }
    const runCol = run === "" ? C.sage : run === "AS" ? "#fff" : (run.includes("UP") || run.includes("↑")) ? "#7FE3A6" : "#F0A39A";
    const item = (k: string, v: React.ReactNode, col = "#fff") => (
      <div style={{ textAlign: "center" }}><div style={{ fontSize: 11, color: C.sage, fontWeight: 700, textTransform: "uppercase" }}>{k}</div><div style={{ fontSize: 16, fontWeight: 800, color: col, marginTop: 1 }}>{v}</div></div>
    );
    return (
      <div key={"sum-" + label} style={{ background: C.green, color: C.cream, borderRadius: 12, padding: "11px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{label}</span>
        <div style={{ display: "flex", gap: 15 }}>
          {item("Score", sScore || "–")}
          {item("Putts", sPutts || "–")}
          {showRun && item("Match", run || "–", runCol)}
          {two?.map((o) => { const v = o.run.slice(from, to).filter(Boolean).pop() ?? ""; return <React.Fragment key={o.key}>{item(`v ${o.name}`, v || "–", !v ? C.sage : v === "AS" ? "#fff" : v.includes("UP") ? "#7FE3A6" : "#F0A39A")}</React.Fragment>; })}
        </div>
      </div>
    );
  };
  const matchRows: React.ReactNode[] = (() => {
    const rows: React.ReactNode[] = [];
    holes.forEach((h, i) => {
      rows.push(matchCard(i));
      if (i === 8 && holes.length > 9) rows.push(matchSummary(0, 9, "OUT"));
    });
    if (holes.length > 9) { rows.push(matchSummary(9, holes.length, "IN")); rows.push(matchSummary(0, holes.length, "TOTAL")); }
    else rows.push(matchSummary(0, holes.length, "TOTAL"));
    return rows;
  })();

  const out = holes.slice(0, 9).reduce((s, h) => s + (h.strokes || 0), 0);
  const inn = holes.slice(9, 18).reduce((s, h) => s + (h.strokes || 0), 0);
  const has18 = holes.length > 9;

  return (
    <>
      {showSixes && !matchMode && holes.length >= 12 && (() => {
        const segPts = (from: number, to: number) => strokeSixes
          ? holes.slice(from, to).reduce((acc, h) => acc + (h.strokes && h.strokes > 0 ? h.strokes - (h.recv || 0) : 0), 0)
          : holes.slice(from, to).reduce((acc, h) => acc + (stablefordPts(h.strokes, h.par, sfRecv(h)) || 0), 0);
        const segs = [
          { lbl: "Front 6", sub: "1\u20136", v: segPts(0, 6) },
          { lbl: "Middle 6", sub: "7\u201312", v: segPts(6, 12) },
          { lbl: "Last 6", sub: "13\u201318", v: segPts(12, 18) },
        ];
        return (
          <div style={{ marginTop: 10 }}>
            <div style={{ color: C.faint, fontSize: 11, letterSpacing: 0.5, fontWeight: 800, textTransform: "uppercase", marginBottom: 6 }}>{strokeSixes ? "Sixes · net score" : "Sixes · net stableford"}</div>
            <div style={{ display: "flex", gap: 8 }}>
              {segs.map((sg) => (
                <div key={sg.lbl} style={{ flex: 1, background: C.greenLight, borderRadius: 12, padding: "9px 6px", textAlign: "center" }}>
                  <div style={{ color: C.sage, fontSize: 11, fontWeight: 700 }}>{sg.lbl}</div>
                  <div style={{ color: C.gold, fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 20, marginTop: 2 }}>{sg.v}</div>
                  <div style={{ color: C.sage, fontSize: 11 }}>holes {sg.sub}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}
      {anyStroke && hasHandicap && (() => {
        // Every basis drawn above is NAMED here — in a Trifecta that is three different numbers on
        // the same hole (your single, the team leg, your course handicap), and colour alone cannot
        // say which is which. The legend shows a basis only if some hole actually draws it.
        // Rendered in match mode too: before 185.0 it was suppressed there, so a singles match drew
        // a second colour with no key at all.
        const seen = new Map<string, string>();
        for (const h of holes) for (const r of setsOf(h)) if (!seen.has(r.key)) seen.set(r.key, r.label);
        const givesOnly = holes.every((h) => setsOf(h).every((r) => r.strokes === 0));
        return (
          <div style={{ color: C.gold, fontSize: 12, marginTop: 8, display: "flex", gap: 10, flexWrap: "wrap" }}>
            {Array.from(seen.entries()).map(([key, label]) => (
              <span key={key} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{strokeGlyph(key, BASIS_COLOR[key], false, key)} {strokeKeyLabel(key, allowancePct, label)}</span>
            ))}
            {givesOnly ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{strokeGlyph("opponent", BASIS_COLOR.opponent, true, "g")} you give a stroke</span> : null}
          </div>
        );
      })()}
      {two && hasHandicap ? <div data-two-strokes style={{ background: C.greenLight, borderRadius: 10, padding: "8px 12px", marginTop: 10, color: "#EDE7D4", fontSize: 13, lineHeight: 1.5 }}>
        {two.map((o) => { const n = o.strokes.reduce((x, y) => x + y, 0), g = o.gives.reduce((x, y) => x + y, 0); return <div key={o.key}><b>v {o.name}</b>: {n ? `you get ${n}` : g ? `${o.name} gets ${g}` : "level, no strokes"}</div>; })}
      </div> : null}
      {matchMode && !two && hasHandicap && (() => {
        const totRecv = holes.reduce((sum, h) => sum + (h.recv || 0), 0);
        const totGives = holes.reduce((sum, h) => sum + (h.gives || 0), 0);
        let body: React.ReactNode;
        if (totRecv > 0) body = <>You get <b style={{ color: "#fff" }}>{totRecv}</b> <span style={{ display: "inline-flex", gap: 2 }}>{Array.from({ length: Math.min(totRecv, 6) }).map((_, d) => strokeGlyph("opponent", C.basisOpponentDark, false, d))}</span> · opponent plays scratch</>;
        else if (totGives > 0) body = <>Opponent gets <b style={{ color: "#fff" }}>{totGives}</b> · you play scratch</>;
        else body = <>Level match — no strokes given</>;
        return (
          <div style={{ background: C.greenLight, borderRadius: 10, padding: "8px 12px", marginTop: 10, color: "#EDE7D4", fontSize: 12.5, fontWeight: 500 }}>
            <span style={{ color: C.sage, fontWeight: 800, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", marginRight: 8 }}>Match strokes</span>{body}
          </div>
        );
      })()}
      {matchMode ? (
        <FitToWidth>
          <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 10 }}>
            {matchRows}
          </div>
        </FitToWidth>
      ) : (
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 10 }}>
        {block(0, Math.min(9, holes.length), "FRONT NINE")}
        {has18 && block(9, 18, "BACK NINE")}
      </div>
      )}
      {!matchMode && has18 && (out > 0 || inn > 0) && (
        <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
          <div style={{ background: C.card, borderRadius: 10, padding: "8px 18px", textAlign: "center" }}>
            <div style={{ color: C.faint, fontSize: 11, letterSpacing: 2 }}>OUT</div>
            <div style={{ color: C.ink, fontWeight: 800, fontSize: 20, fontFamily: "Georgia, serif" }}>{out || "–"}</div>
          </div>
          <div style={{ background: C.card, borderRadius: 10, padding: "8px 18px", textAlign: "center" }}>
            <div style={{ color: C.faint, fontSize: 11, letterSpacing: 2 }}>IN</div>
            <div style={{ color: C.ink, fontWeight: 800, fontSize: 20, fontFamily: "Georgia, serif" }}>{inn || "–"}</div>
          </div>
          <div style={{ background: C.green, borderRadius: 10, padding: "8px 18px", textAlign: "center" }}>
            <div style={{ color: C.cream, fontSize: 11, letterSpacing: 2 }}>TOTAL</div>
            <div style={{ color: "#fff", fontWeight: 800, fontSize: 20, fontFamily: "Georgia, serif" }}>{out + inn || "–"}</div>
          </div>
        </div>
      )}

      {!readOnly && edit != null && holes[edit] && (() => {
        const h = holes[edit!];
        return (
          <HoleScoreModal
            title={`Hole ${h.n}`}
            par={h.par}
            si={h.si ?? null}
            yardage={h.yards ?? null}
            strokes={h.strokes}
            putts={h.putts ?? null}
            fairway={h.fairway ?? null}
            penalties={h.penalties ?? null}
            sand={!!h.sand}
            recv={h.recv || 0}
            sets={setsOf(h)}
            showFairway={showFairway}
            showPutts={showPutts}
            showPenalties={showPenalties}
            scoreLocked={scoreLocked}
            lockedByName={lockedByName}
            onPatch={(patch) => { if (scoreLocked) { const { strokes: _s, ...statsOnly } = patch; onSet(edit!, statsOnly); } else { onSet(edit!, patch); } }}
            onNext={edit! + 1 < holes.length ? nextHole : undefined}
            onClose={() => setEdit(null)}
          />
        );
      })()}
    </>
  );
}

// READ-ONLY VIEW — vertical scorecard for a completed round. Fits screen width.
export function ScoreViewCard({ round }: { round: Round }) {
  const hasPutts = round.holes.some((h) => h.putts != null);
  const hasPens = round.holes.some((h) => (h.penalties || 0) > 0 || !!h.sand);
  const hasDots = round.holes.some((h) => (h.recv || 0) > 0);
  const hasFw = round.holes.some((h) => h.fairway != null);

  const headStyle: React.CSSProperties = { color: C.faint, fontSize: 11, letterSpacing: 0.5, fontWeight: 700, textTransform: "uppercase" };

  const block = (from: number, to: number, label: string) => {
    const seg = round.holes.slice(from, to);
    if (seg.length === 0) return null;
    const sPar = seg.reduce((s, h) => s + h.par, 0);
    const sStr = seg.reduce((s, h) => s + (h.strokes || 0), 0);
    const sPutts = seg.reduce((s, h) => s + (h.putts || 0), 0);
    const sPen = seg.reduce((s, h) => s + (h.penalties || 0), 0);
    const sPts = seg.reduce((s, h) => s + (stablefordPts(h.strokes, h.par, h.recv || 0) || 0), 0);
    const sYds = seg.reduce((s, h) => s + (h.yardage || 0), 0);
    const fwElig = seg.filter((h) => h.par >= 4 && h.fairway != null).length;
    const fwHit = seg.filter((h) => h.par >= 4 && h.fairway === "hit").length;
    const girTot = seg.filter((h) => h.putts != null).length;
    const girHitN = seg.filter((h) => h.putts != null && h.strokes != null && (h.strokes - h.putts) <= (h.par - 2)).length;
    // Two rows per hole (Option B): top line = fixed facts (Hole no., yardage, S.I.);
    // scoring row beneath. Keeps score cells uncrowded on a phone.
    const cols = `1fr${hasDots ? " 0.8fr" : ""} 1.2fr${hasFw ? " 0.9fr" : ""}${hasPutts ? " 0.9fr 1fr" : ""}${hasPens ? " 1fr" : ""} 1fr`;
    const GridRow = (cells: React.ReactNode[], opts?: { header?: boolean }) => (
      <div style={{ display: "grid", gridTemplateColumns: cols, alignItems: "center", gap: 4, padding: opts?.header ? "0 4px 6px" : "2px 4px 0" }}>{cells}</div>
    );
    return (
      <div style={{ background: C.card, borderRadius: 12, padding: 12, flex: 1, minWidth: 300 }}>
        <div style={{ color: C.green, fontSize: 11, letterSpacing: 2, fontWeight: 800, marginBottom: 8 }}>{label}</div>
        {GridRow([
          <div key="p" style={{ ...headStyle, textAlign: "center" }}>Par</div>,
          ...(hasDots ? [<div key="d" style={{ ...headStyle, textAlign: "center" }}>Hcp</div>] : []),
          <div key="sc" style={{ ...headStyle, textAlign: "center" }}>Score</div>,
          ...(hasFw ? [<div key="fw" style={{ ...headStyle, textAlign: "center" }}>FW</div>] : []),
          ...(hasPutts ? [<div key="gir" style={{ ...headStyle, textAlign: "center" }}>GIR</div>] : []),
          ...(hasPutts ? [<div key="pu" style={{ ...headStyle, textAlign: "center" }}>Putt</div>] : []),
          ...(hasPens ? [<div key="pe" style={{ ...headStyle, textAlign: "center", lineHeight: 1.05 }}>Sand<br />Pen</div>] : []),
          <div key="pt" style={{ ...headStyle, textAlign: "center" }}>Pts</div>,
        ], { header: true })}
        {seg.map((h, j) => {
          const recv = h.recv || 0;
          const pts = stablefordPts(h.strokes, h.par, h.recv || 0);
          const penN = h.penalties || 0; const sandOn = !!h.sand;
          const spDisp = sandOn && penN > 0 ? "*" : sandOn ? "S" : penN > 0 ? String(penN) : "·";
          const spCol = sandOn || penN > 0 ? C.birdie : C.faint;
          return (
            <div key={j} style={{ borderBottom: `1px solid ${C.borderCard}`, paddingBottom: 6, marginTop: j === 0 ? 0 : 4 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "0 4px", flexWrap: "wrap" }}>
                <span style={{ color: C.ink, fontWeight: 800, fontSize: 14 }}>Hole {h.hole_number}</span>
                <span style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>
                  {h.yardage ? <>· <b style={{ color: C.green }}>{h.yardage}</b> yds </> : null}· S.I. {h.stroke_index ?? "–"}
                </span>
              </div>
              {GridRow([
                <div key="p" style={{ textAlign: "center", color: C.parBlue, fontWeight: 700, fontSize: 14 }}>{h.par}</div>,
                // Solo round: one basis only (your course handicap), so orange is correct here under
                // the 185.0 scheme and there is no second set to show.
                ...(hasDots ? [<div key="d" style={{ display: "flex", justifyContent: "center" }}><StrokeMarks sets={recv > 0 ? [{ key: "course", strokes: recv, gives: 0 }] : []} max={3} style={{ width: 30, height: 32 }} /></div>] : []),
                <div key="sc" style={{ textAlign: "center" }}><ScoreMark hole={h} /></div>,
                ...(hasFw ? [<div key="fw" style={{ textAlign: "center", fontWeight: 800, fontSize: 13, color: h.fairway === "hit" ? C.greenMid : h.fairway === "miss" ? C.birdie : C.faint }}>{h.par < 4 ? "—" : h.fairway === "hit" ? "✓" : h.fairway === "left" ? "L" : h.fairway === "right" ? "R" : h.fairway === "miss" ? "✗" : "·"}</div>] : []),
                ...(hasPutts ? [(() => { const girHit = h.putts != null && h.strokes != null && (h.strokes - h.putts) <= (h.par - 2); return <div key="gir" style={{ textAlign: "center", fontWeight: 800, fontSize: 13, color: h.putts == null ? C.faint : girHit ? C.greenMid : C.birdie }}>{h.putts == null ? "·" : girHit ? "✓" : "✗"}</div>; })()] : []),
                ...(hasPutts ? [<div key="pu" style={{ textAlign: "center", color: C.faint, fontSize: 13 }}>{h.putts ?? "·"}</div>] : []),
                ...(hasPens ? [<div key="pe" style={{ textAlign: "center", color: spCol, fontWeight: spDisp === "*" ? 800 : 400, fontSize: spDisp === "*" ? 16 : 13 }}>{spDisp}</div>] : []),
                <div key="pt" style={{ textAlign: "center", color: ptsColor(pts), fontWeight: 800, fontSize: 14 }}>{pts ?? "·"}</div>,
              ])}
            </div>
          );
        })}
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "8px 4px 0" }}>
          <span style={{ color: C.gold, fontWeight: 800, fontSize: 12 }}>{from === 0 ? "OUT" : "IN"}</span>
          {sYds > 0 ? <span style={{ color: C.faint, fontSize: 11 }}>· {sYds} yds</span> : null}
        </div>
        {GridRow([
          <div key="p" style={{ textAlign: "center", color: C.ink, fontWeight: 800, fontSize: 13 }}>{sPar}</div>,
          ...(hasDots ? [<div key="d" />] : []),
          <div key="sc" style={{ textAlign: "center", color: C.ink, fontWeight: 800, fontSize: 15 }}>{sStr || "—"}</div>,
          ...(hasFw ? [<div key="fw" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 11 }}>{fwElig ? `${fwHit}/${fwElig}` : "—"}</div>] : []),
          ...(hasPutts ? [<div key="gir" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 11 }}>{girTot ? `${girHitN}/${girTot}` : "—"}</div>] : []),
          ...(hasPutts ? [<div key="pu" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 13 }}>{sPutts || "—"}</div>] : []),
          ...(hasPens ? [<div key="pe" style={{ textAlign: "center", color: C.faint, fontWeight: 700, fontSize: 13 }}>{sPen || "—"}</div>] : []),
          <div key="pt" style={{ textAlign: "center", color: C.green, fontWeight: 800, fontSize: 14 }}>{sPts}</div>,
        ])}
      </div>
    );
  };

  const out = round.holes.slice(0, 9).reduce((s, h) => s + (h.strokes || 0), 0);
  const inn = round.holes.slice(9, 18).reduce((s, h) => s + (h.strokes || 0), 0);
  const has18 = round.holes.length > 9;
  const playedN = round.holes.filter((h) => h.strokes != null && h.strokes > 0).length;
  const partial = playedN > 0 && playedN < 18;
  const summaryBox = (label: string, val: number, primary?: boolean, sub?: string) => (
    <div style={{ background: primary ? C.gold : C.card, borderRadius: 10, padding: "8px 20px", textAlign: "center", minWidth: 70 }}>
      <div style={{ color: primary ? "#3B2A00" : C.faint, fontSize: 11, letterSpacing: 2, fontWeight: 700 }}>{label}</div>
      <div style={{ color: primary ? "#3B2A00" : C.ink, fontWeight: 800, fontSize: 22, fontFamily: "Georgia, serif" }}>{val || "–"}</div>
      {sub ? <div style={{ color: primary ? "#3B2A00" : C.faint, fontSize: 11, letterSpacing: 1.5, fontWeight: 800, marginTop: 1 }}>{sub}</div> : null}
    </div>
  );

  return (
    <div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {block(0, Math.min(9, round.holes.length), "FRONT NINE")}
        {has18 && block(9, 18, "BACK NINE")}
      </div>
      {has18 && (out > 0 || inn > 0) && (
        <>
          <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap", justifyContent: "center" }}>
            {summaryBox("OUT", out)}
            {summaryBox("IN", inn)}
            {summaryBox("TOTAL", out + inn, true, partial ? `THRU ${playedN}` : undefined)}
          </div>
          {partial && <div style={{ textAlign: "center", color: C.gold, fontSize: 11, fontWeight: 700, marginTop: 6 }}>Through {playedN} holes — not a full 18</div>}
        </>
      )}
    </div>
  );
}

// ================= Brand wordmark =================
// Dark green badge with gold accents — "Birdie / Num Num" in serif.
export function Wordmark({ width = 280 }: { width?: number }) {
  const h = width * (150 / 400);
  return (
    <svg width={width} height={h} viewBox="0 0 400 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Birdie Num Num">
      <rect x="1.5" y="1.5" width="397" height="147" rx="18" fill="#0E3B2E" stroke="#C9A227" strokeWidth="2.5" />
      <line x1="40" y1="42" x2="120" y2="42" stroke="#C9A227" strokeWidth="1.5" />
      <circle cx="200" cy="42" r="3.5" fill="#C9A227" />
      <line x1="280" y1="42" x2="360" y2="42" stroke="#C9A227" strokeWidth="1.5" />
      <text x="200" y="78" textAnchor="middle" fontFamily="Georgia, serif" fontSize="40" fontWeight="700" fill="#F7F3E8">Birdie</text>
      <text x="200" y="116" textAnchor="middle" fontFamily="Georgia, serif" fontSize="30" fontWeight="700" fontStyle="italic" fill="#C9A227">Num Num</text>
      <line x1="40" y1="130" x2="360" y2="130" stroke="#16503D" strokeWidth="1" />
    </svg>
  );
}


/**
 * Segmented — the ONE control for choosing a view or a sort (212.123, owner, Nov 17: "i think i like square buttons
 * better than rounded pills"). Square buttons, modelled on the dashboard's Last 5 / Last 20 / Season / All: radius 6,
 * 12px, the chosen one gold with green 700 text, the rest greenLight with sage text. equal: options share the row
 * (few options); otherwise they wrap at their natural width (many options, e.g. the standings sort).
 */
export function Segmented<K extends string>({ options, value, onChange, ariaLabel, equal = false, attr, onCard = false }: {
  options: { key: K; label: React.ReactNode }[]; value: K; onChange: (k: K) => void; ariaLabel: string; equal?: boolean; attr?: string;
  /** true when the control sits ON a card (greenLight) — the unchosen buttons then take the darker greenMid so they still read as buttons */
  onCard?: boolean;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} data-segmented style={{ display: "flex", gap: 6, flexWrap: equal ? "nowrap" : "wrap" }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button key={o.key} type="button" role="tab" aria-selected={on} {...(attr ? { [attr]: o.key } : {})} onClick={() => onChange(o.key)}
            style={{ flex: equal ? 1 : "none", textAlign: "center", fontSize: 12, borderRadius: 6, padding: "8px 12px", border: "none", cursor: "pointer", fontFamily: "inherit",
              background: on ? C.gold : onCard ? C.greenMid : C.greenLight, color: on ? C.green : C.sage, fontWeight: on ? 700 : 500 }}>{o.label}</button>
        );
      })}
    </div>
  );
}
