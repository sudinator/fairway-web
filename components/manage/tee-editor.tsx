"use client";
/** 212.206 (owner, Dec 29; mockup screens 5–7): the course editor's tees. The list shows OUT / IN / TOTAL and labelled buttons ("today
 * the small red x after the tee can be mistaken as dismiss"); one tee is edited on its own screen, so cards don't change places
 * under the typing; deleting always asks. */
import React from "react";
import { C } from "@/lib/golf";
import { btn, inputStyle, Eyebrow } from "@/components/ui";
import { askConfirm } from "@/components/confirm";
import type { Course, CourseTee } from "@/lib/courses";
import { nineRating, ninesProblem, type TeeNines } from "@/lib/nine-holes";
import { isWomensTee, teeBaseName, teeGroups, teeNameFor, teeYards } from "@/lib/tee-order";
import { teeLabelStyle } from "@/components/tee-picker";

const icon = (d: string) => <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: -3, marginRight: 7 }}><path d={d} /></svg>;
const PENCIL = "M4 20l1-4L16 5l3 3L8 19z", BIN = "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5";
const plain: React.CSSProperties = { ...btn(false), flex: 1, minHeight: 44, fontSize: 14, border: `1px solid ${C.sage}` };
const red: React.CSSProperties = { ...plain, background: "none", color: C.overRedDark, border: `1px solid ${C.overRedDark}` };

function Yards({ tee, holes, big }: { tee: CourseTee; holes: number; big?: boolean }) {
  const y = teeYards(tee.yardages, holes), cell = (label: string, v: number, gold = false) => (
    <div key={label} style={{ flex: 1, textAlign: "center" }}><div style={{ color: gold ? C.gold : C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1.2 }}>{label}</div>
      <div data-yards={label} style={{ color: C.cream, fontSize: big ? 20 : 15, fontWeight: 800, marginTop: 3 }}>{v ? v.toLocaleString() : "—"}</div></div>);
  return <div>
    <div style={{ display: "flex", background: C.green, borderRadius: 10, padding: "8px 0" }}>{holes > 9 ? [cell("OUT", y.out), cell("IN", y.in)] : null}{cell("TOTAL", y.total, true)}</div>
    {y.total > 0 && y.blanks > 0 ? <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>{y.blanks} {y.blanks === 1 ? "hole has" : "holes have"} no yardage, so the total is short.</div> : null}
  </div>;
}

export async function confirmDeleteTee(tee: CourseTee): Promise<boolean> {
  const has = [tee.rating ? `rating ${tee.rating}` : "", tee.slope ? `slope ${tee.slope}` : ""].filter(Boolean).join(", "), yards = (tee.yardages || []).some((v) => !!v);
  const what = [has, yards ? "all its yardages" : ""].filter(Boolean).join(" and "), who = isWomensTee(tee.name) ? "women\u2019s" : "men\u2019s";
  return askConfirm({ title: `Delete the ${who} ${teeBaseName(tee.name).trim() || "unnamed"} tees?`, danger: true, confirmLabel: "Delete tee", cancelLabel: "Keep it",
    message: `${what ? `${what[0].toUpperCase()}${what.slice(1)} will be deleted. ` : ""}Once you save the course, this can\u2019t be undone.` });
}

const ninesText = (tee: CourseTee) => { const bad = ninesProblem(tee.nines, tee.rating, tee.slope), f = bad ? null : tee.nines?.front, b = bad ? null : tee.nines?.back;
  return !f && !b ? "Nine-hole handicaps are estimated" : [f ? `Front ${f.rating.toFixed(1)} / ${f.slope}` : "Front estimated", b ? `Back ${b.rating.toFixed(1)} / ${b.slope}` : "Back estimated"].join(" · "); };

/** 212.213 (owner, Dec 30; mockup approved, folded away when there is nothing to show): the front and back nine's own rating and slope. Kept as
 *  typed while typing; a nine counts once both numbers are in and could be a nine's, and it is estimated until then. */
function NineFields({ tee, onPatch, onProblem }: { tee: CourseTee; onPatch: (p: Partial<CourseTee>) => void; onProblem: (problem: string | null) => void }) {
  const txt = (v: number | undefined) => (v == null ? "" : String(v)), has = !!(tee.nines?.front || tee.nines?.back);
  const [open, setOpen] = React.useState(has);
  const [t, setT] = React.useState({ fr: txt(tee.nines?.front?.rating), fs: txt(tee.nines?.front?.slope), br: txt(tee.nines?.back?.rating), bs: txt(tee.nines?.back?.slope) });
  const read = (n: typeof t): TeeNines | null => { const front = nineRating(n.fr, n.fs), back = nineRating(n.br, n.bs); return front || back ? { ...(front ? { front } : {}), ...(back ? { back } : {}) } : null; };
  const half = (r: string, s: string) => (r !== "" || s !== "") && !nineRating(r, s);
  const nines = read(t), wrong = half(t.fr, t.fs) || half(t.br, t.bs) ? "Each nine needs both numbers: a rating from 20 to 45 and a slope from 55 to 155." : ninesProblem(nines, tee.rating, tee.slope);
  // only numbers that pass go on the tee; checked again when the 18-hole rating or slope is changed
  const pass = JSON.stringify(wrong ? null : nines);
  React.useEffect(() => { onProblem(open ? wrong : null); if (open && pass !== JSON.stringify(tee.nines ?? null)) onPatch({ nines: JSON.parse(pass) }); }, [open, wrong, pass]);
  const change = (k: keyof typeof t, raw: string) => { if (raw !== "" && !(k[1] === "r" ? /^\d*\.?\d*$/ : /^\d*$/).test(raw)) return; setT({ ...t, [k]: raw }); };
  const box: React.CSSProperties = { ...inputStyle, minHeight: 44, marginTop: 5 }, lab: React.CSSProperties = { flex: 1, minWidth: 0, color: C.sage, fontSize: 13 };
  if (!open) return <div style={{ marginTop: 14 }}><div style={{ color: C.sage, fontSize: 13 }}>Nine-hole handicaps are estimated from these numbers.</div>
    <button type="button" data-nines-add onClick={() => setOpen(true)} style={{ ...plain, width: "100%", marginTop: 8 }}>Add nine-hole ratings</button></div>;
  const row = (name: string, r: "fr" | "br", s: "fs" | "bs") => <div key={name} style={{ marginTop: 14 }}><div style={{ ...teeLabelStyle }}>{name}</div>
    <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
      <label style={lab}>Rating<input data-nine={r} inputMode="decimal" placeholder={tee.rating ? (tee.rating / 2).toFixed(1) : "36.0"} value={t[r]} onChange={(e) => change(r, e.target.value)} style={box} /></label>
      <label style={lab}>Slope<input data-nine={s} inputMode="numeric" placeholder={tee.slope ? String(tee.slope) : "130"} value={t[s]} onChange={(e) => change(s, e.target.value)} style={box} /></label></div></div>;
  return <div data-nine-fields>{row("FRONT NINE", "fr", "fs")}{row("BACK NINE", "br", "bs")}
    {wrong ? <div role="alert" data-nine-bad style={{ color: C.overRedDark, fontSize: 13, lineHeight: 1.5, marginTop: 10 }}>{wrong} Check for a typo. Until it’s right, nine-hole handicaps are estimated.</div>
      : nines?.front && nines.back ? <div data-nine-ok style={{ color: C.cream, fontSize: 13, marginTop: 10 }}>✓ They match the 18-hole rating and slope.</div> : null}
    <div style={{ color: C.sage, fontSize: 13, marginTop: 10 }}>Used for nine-hole rounds. Leave them blank if you don’t have them, and BNN estimates from the 18-hole numbers.</div></div>;
}

export function TeeList({ course, onAdd, onEdit, onDelete }: { course: Course; onAdd: () => void; onEdit: (i: number) => void; onDelete: (i: number) => void }) {
  const holes = course.holes.length, groups = teeGroups(course.tees);
  return <div data-tee-list style={{ marginTop: 16 }}>
    <div style={{ color: C.sage, fontSize: 13 }}>{course.tees.length} {course.tees.length === 1 ? "tee" : "tees · hardest first"}</div>
    {groups.map((g) => <div key={g.key} data-tee-group={g.key} style={{ marginTop: 12 }}>
      <div style={teeLabelStyle}>{g.label}</div>
      {g.rows.map(({ tee, i }) => <div key={i} data-tee-card={i} style={{ background: C.greenLight, borderRadius: 12, padding: "12px 14px", marginTop: 8, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
          <div style={{ color: C.cream, fontSize: 15, fontWeight: 800, overflowWrap: "anywhere" }}>{teeBaseName(tee.name).trim() || "No name"}</div>
          <div style={{ color: C.sage, fontSize: 14 }}>Rating <b style={{ color: C.cream }}>{tee.rating || "—"}</b> · Slope <b style={{ color: C.cream }}>{tee.slope || "—"}</b></div>
        </div>
        {holes > 9 ? <div data-tee-nines={i} style={{ color: C.sage, fontSize: 13 }}>{ninesText(tee)}</div> : null}
        <Yards tee={tee} holes={holes} />
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" data-tee-edit={i} onClick={() => onEdit(i)} style={plain}>{icon(PENCIL)}Edit tee</button>
          {course.tees.length > 1 ? <button type="button" data-tee-delete={i} onClick={() => onDelete(i)} style={red}>{icon(BIN)}Delete tee</button> : null}
        </div>
      </div>)}
    </div>)}
    <button type="button" data-tee-add onClick={onAdd} style={{ ...plain, width: "100%", marginTop: 12 }}>＋ Add a tee</button>
  </div>;
}

export function TeeEditor({ course, i, ratingText, onPatch, onRating, onYard, onDone, onDelete }: {
  course: Course; i: number; ratingText: string; onPatch: (p: Partial<CourseTee>) => void; onRating: (raw: string) => void; onYard: (hole: number, raw: string) => void; onDone: () => void; onDelete: () => void;
}) {
  const tee = course.tees[i], w = isWomensTee(tee.name), base = teeBaseName(tee.name), holes = course.holes.length, y = teeYards(tee.yardages, holes);
  // 212.213: leaving with nine-hole numbers that don't fit says so; they are never saved quietly wrong, or quietly dropped
  const problem = React.useRef<string | null>(null);
  const done = async () => { if (!problem.current || await askConfirm({ title: "Leave out the nine-hole ratings?", message: `${problem.current} If you go on, they aren’t saved and nine-hole handicaps are estimated.`, confirmLabel: "Leave them out", cancelLabel: "Go back and fix" })) onDone(); };
  const field: React.CSSProperties = { ...inputStyle, minHeight: 44, marginTop: 5 }, lab: React.CSSProperties = { flex: 1, minWidth: 0, color: C.sage, fontSize: 13 };
  const nine = (from: number, to: number, label: string, total: number) => <div key={label} style={{ marginTop: 16 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}><div style={teeLabelStyle}>{label}</div><div style={{ color: C.cream, fontSize: 16, fontWeight: 800 }}>{total ? total.toLocaleString() : "—"}</div></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>{course.holes.slice(from, to).map((h, k) => <label key={h.n} style={{ color: C.sage, fontSize: 12, textAlign: "center" }}>Hole {h.n}
      <input inputMode="numeric" data-yard={from + k} value={tee.yardages?.[from + k] ?? ""} placeholder="—" onChange={(e) => onYard(from + k, e.target.value)} style={{ ...field, marginTop: 4, textAlign: "center", padding: "8px 0" }} /></label>)}</div>
  </div>;
  return <div data-tee-editor style={{ maxWidth: 700 }}>
    <Eyebrow>EDIT COURSE</Eyebrow>
    <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 25, fontWeight: 700, marginTop: 4, overflowWrap: "anywhere" }}>{base.trim() || "New"} tees</div>
    <div style={{ color: C.sage, fontSize: 13, marginTop: 4 }}>{course.name}</div>
    <label style={{ ...lab, display: "block", marginTop: 14 }}>Tee name<input data-tee-name value={base} onChange={(e) => onPatch({ name: teeNameFor(e.target.value, w) })} style={field} /></label>
    <div role="group" aria-label="Whose rating is this?" style={{ marginTop: 14 }}><div style={{ color: C.sage, fontSize: 13, marginBottom: 5 }}>Whose rating is this?</div>
      <div style={{ display: "flex", gap: 10 }}>{([[false, "Men\u2019s"], [true, "Women\u2019s"]] as const).map(([v, t]) => <button key={t} type="button" data-tee-whose={v ? "women" : "men"} aria-pressed={w === v} onClick={() => onPatch({ name: teeNameFor(base, v) })} style={{ ...btn(w === v), flex: 1, minHeight: 44, fontSize: 15 }}>{t}</button>)}</div></div>
    <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
      <label style={lab}>Rating<input data-tee-rating inputMode="decimal" placeholder="72.1" value={ratingText} onChange={(e) => onRating(e.target.value)} style={field} /></label>
      <label style={lab}>Slope<input data-tee-slope inputMode="numeric" placeholder="130" value={tee.slope || ""} onChange={(e) => onPatch({ slope: e.target.value === "" ? 0 : parseInt(e.target.value, 10) || 0 })} style={field} /></label>
    </div>
    {holes > 9 ? <NineFields key={i} tee={tee} onPatch={onPatch} onProblem={(p) => { problem.current = p; }} /> : null}
    <div style={{ color: C.sage, fontSize: 13, margin: "14px 0 6px" }}>Yardage, updates as you type</div>
    <Yards tee={tee} holes={holes} big />
    {holes > 9 ? [nine(0, 9, "OUT", y.out), nine(9, holes, "IN", y.in)] : nine(0, holes, "HOLES", y.total)}
    <div style={{ color: C.sage, fontSize: 13, marginTop: 12 }}>Leave a hole blank if you don’t know it.</div>
    <button type="button" data-tee-done onClick={() => void done()} style={{ ...btn(true), width: "100%", minHeight: 48, marginTop: 14 }}>Done</button>
    <div style={{ color: C.sage, fontSize: 12, textAlign: "center", marginTop: 8 }}>Nothing changes until you save the course.</div>
    {course.tees.length > 1 ? <button type="button" data-tee-delete={i} onClick={onDelete} style={{ ...red, width: "100%", marginTop: 14 }}>{icon(BIN)}Delete tee</button> : null}
  </div>;
}
