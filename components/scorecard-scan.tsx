"use client";
// components/scorecard-scan.tsx — 212.180 (owner, Dec 26): "upload a picture of a scorecard and that data is then
// captured to create a course in the app". Pick photos (or a PDF) → the server reads them (app/api/courses/scan) →
// a scorecard-shaped review where every cell can be changed → Save hands a Course to the caller once the checks pass
// (lib/scorecard-scan: 18 pars + stroke index, a rated tee, printed totals matching). Photos are shrunk on the phone
// before upload and never stored.
import { quiet } from "@/lib/db-read";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import { C } from "@/lib/golf";
import { btn, inputStyle } from "@/components/ui";
import { askConfirm } from "@/components/confirm";
import type { Course } from "@/lib/courses";
import { checkScan, parseScan, scanToCourse, type ScanResult, type ScanTee } from "@/lib/scorecard-scan";

const MAX_EDGE = 1800;          // px — plenty for a card, keeps a photo ≈ 300–600 KB
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const MAX_FILES = 4;

type Picked = { name: string; mime: string; data: string; bytes: number };

async function shrinkImage(file: File): Promise<Picked> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(`${file.name}: couldn't open this image (HEIC? take the photo as JPEG, or screenshot it)`)); i.src = url; });
    const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const data = dataUrl.split(",")[1] || "";
    return { name: file.name, mime: "image/jpeg", data, bytes: Math.round(data.length * 0.75) };
  } finally { URL.revokeObjectURL(url); }
}
async function readPdf(file: File): Promise<Picked> {
  if (file.size > MAX_PDF_BYTES) throw new Error("That PDF is over 3 MB — photograph the card instead.");
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { name: file.name, mime: "application/pdf", data: btoa(bin), bytes: file.size };
}

export function ScorecardScan({ by: byIn, onCourse, onCancel }: { by?: string | null; onCourse: (c: Course) => void; onCancel: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [by, setBy] = useState<string | null>(byIn ?? null);
  useEffect(() => {   // "checked by Amit" on the saved course
    if (byIn) return;
    let live = true;
    (async () => { try { const { data: { user } } = await supabase.auth.getUser(); if (!user) return; const r = await quiet(supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(), "the name beside \"checked by\"");   // bounded: one row
      if (live && r?.data?.display_name) setBy(String(r.data.display_name)); } catch { /* quiet: the name beside "checked by" */ } })();
    return () => { live = false; };
  }, [supabase, byIn]);
  const [files, setFiles] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list) return;
    setErr(null);
    try {
      const next: Picked[] = [];
      for (const f of Array.from(list).slice(0, MAX_FILES - files.length)) {
        if (f.type === "application/pdf") next.push(await readPdf(f));
        else if (f.type.startsWith("image/")) next.push(await shrinkImage(f));
        else throw new Error(`${f.name}: not a photo or PDF`);
      }
      setFiles((cur) => [...cur, ...next].slice(0, MAX_FILES));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const totalBytes = files.reduce((s, f) => s + f.data.length, 0);
  const tooBig = totalBytes > 3.8 * 1024 * 1024;
  const read = async () => {
    if (tooBig) { setErr("Those files add up to more than the 4 MB a scan can take — remove one."); return; }
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/courses/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files: files.map((f) => ({ mime: f.mime, data: f.data })) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Couldn't read the scorecard.");
      setScan(j.scan as ScanResult); if (typeof j.limit === "number") setLimit(j.limit);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  if (scan) return <ScanReview scan={scan} by={by} onChange={setScan} onBack={() => setScan(null)} onSave={(c) => onCourse(c)} />;

  return (
    <div data-scorecard-scan style={{ background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 14, padding: 16, marginTop: 14 }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>SCAN A SCORECARD</div>
      <div style={{ color: C.cream, fontSize: 13, lineHeight: 1.5, marginTop: 6 }}>Take a photo of the scorecard — both sides if the back nine or the tees are on the back, or a PDF. The app reads the pars, handicaps, tees and yardages; you check them before anything is saved.</div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      <input ref={inputRef} type="file" accept="image/*,application/pdf" multiple style={{ display: "none" }} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        <button type="button" data-scan-camera disabled={busy || files.length >= MAX_FILES} onClick={() => cameraRef.current?.click()} style={{ ...btn(true), fontSize: 13, minHeight: 44 }}>📷 Take a photo</button>
        <button type="button" data-scan-pick disabled={busy || files.length >= MAX_FILES} onClick={() => inputRef.current?.click()} style={{ ...btn(false), fontSize: 13, minHeight: 44 }}>Choose photos or PDF</button>
      </div>
      {files.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {files.map((f, i) => (
            <div key={i} style={{ background: C.green, borderRadius: 8, padding: "8px 12px", fontSize: 12, color: C.cream, display: "flex", alignItems: "center", gap: 8, minHeight: 44 }}>
              <span>{f.mime === "application/pdf" ? "📄" : "🖼"} {f.name.length > 22 ? f.name.slice(0, 20) + "…" : f.name} · {Math.round(f.bytes / 1024)} KB</span>
              <button type="button" aria-label={`Remove ${f.name}`} disabled={busy} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} style={{ background: "none", border: "none", color: C.sage, fontSize: 15, cursor: "pointer", minWidth: 44, minHeight: 44 }}>✕</button>
            </div>
          ))}
        </div>
      )}
      <button type="button" data-scan-read disabled={busy || !files.length} onClick={() => void read()} style={{ ...btn(true), width: "100%", marginTop: 10, fontSize: 13, minHeight: 44, opacity: files.length ? 1 : .5 }}>{busy ? "Reading the card…" : "Read the scorecard"}</button>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Photos are read once and not kept. {limit != null ? `${limit} scans` : "A couple of scans"} a day per member.{tooBig ? " These files are over the 4 MB limit." : ""}</div>
      {err && <div style={{ color: "#ffd9cf", fontSize: 12, marginTop: 8 }}>{err}</div>}
      <button type="button" onClick={onCancel} disabled={busy} style={{ ...btn(false), marginTop: 10, fontSize: 12, minHeight: 44 }}>Cancel</button>
    </div>
  );
}

// ---------------- REVIEW ----------------
// a grid cell is the standard field, narrowed (light field on the green card so the grid reads like a card)
const cellIn: React.CSSProperties = { ...inputStyle, width: 56, minHeight: 44, textAlign: "center", fontSize: 13, fontWeight: 700, padding: "6px 12px" };

export function ScanReview({ scan: scanIn, by, onChange, onBack, onSave }: { scan: ScanResult; by: string | null; onChange: (s: ScanResult) => void; onBack: () => void; onSave: (c: Course) => void }) {
  // every edit goes back through the same bounds the reader's output did (a par of 9 or a slope of 300 becomes a missing cell)
  const scan = useMemo(() => parseScan(scanIn) ?? scanIn, [scanIn]);
  const check = useMemo(() => checkScan(scan), [scan]);
  const unsure = new Set(scan.unsure);
  const num = (v: string): number | null => { const x = Number(v); return v.trim() === "" || !Number.isFinite(x) ? null : x; };
  const setArr = (key: "pars" | "stroke_index" | "stroke_index_forward", i: number, v: string) => {
    const cur = (scan[key] || Array.from({ length: 18 }, () => null)) as (number | null)[];
    onChange({ ...scan, [key]: cur.map((x, j) => (j === i ? num(v) : x)) });
  };
  const setTee = (ti: number, patch: Partial<ScanTee>) => onChange({ ...scan, tees: scan.tees.map((t, j) => (j === ti ? { ...t, ...patch } : t)) });
  const setYard = (ti: number, i: number, v: string) => setTee(ti, { yardages: scan.tees[ti].yardages.map((x, j) => (j === i ? num(v) : x)) });
  const tot = (xs: (number | null)[], a: number, b: number) => xs.slice(a, b).reduce<number>((s, x) => s + (x ?? 0), 0);
  const flag = (i: number, v: number | null) => v == null ? { background: C.danger, color: C.overRedDark } : unsure.has(i + 1) ? { background: "#5a3a10", color: "#f6d98a" } : {};
  const rowOf = (key: string, label: string, sub: string | null, vals: (number | null)[], set: (i: number, v: string) => void, totals?: { out: number | null; inn: number | null; total: number | null }, setPrinted?: (k: 0 | 1 | 2, v: string) => void) => (
    <tr key={key}>
      <th style={{ textAlign: "left", padding: "4px 10px", color: C.sage, fontWeight: 800, whiteSpace: "nowrap", fontSize: 12 }}>{label}{sub ? <div style={{ fontWeight: 500, fontSize: 11 }}>{sub}</div> : null}</th>
      {vals.map((v, i) => <td key={i} style={{ padding: 2 }}><input aria-label={`${label} hole ${i + 1}`} inputMode="numeric" value={v ?? ""} onChange={(e) => set(i, e.target.value)} style={{ ...cellIn, ...flag(i, v) }} /></td>)}
      {[tot(vals, 0, 9), tot(vals, 9, 18), tot(vals, 0, 18)].map((t, k) => {
        const printed = totals ? [totals.out, totals.inn, totals.total][k] : null;
        const bad = printed != null && printed !== t;
        return <td key={k} style={{ padding: "4px 10px", textAlign: "center", fontWeight: 800, fontSize: 12, color: bad ? "#ffd9cf" : C.cream, whiteSpace: "nowrap" }}>{t}{totals ? <div style={{ fontSize: 11, fontWeight: 500, color: bad ? "#ffd9cf" : C.sage, display: "flex", alignItems: "center", gap: 2, justifyContent: "center" }}>card <input aria-label={`${label} printed ${["out", "in", "total"][k]}`} inputMode="numeric" value={printed ?? ""} placeholder="—" onChange={(e) => setPrinted?.(k as 0 | 1 | 2, e.target.value)} style={{ ...cellIn, width: 64, fontSize: 11, fontWeight: 500 }} /></div> : null}</td>;
      })}
    </tr>
  );
  const ratingIn = (v: number | null, on: (x: number | null) => void, label: string, w = 60) => <input aria-label={label} inputMode="decimal" value={v ?? ""} onChange={(e) => on(num(e.target.value))} style={{ ...inputStyle, width: w, fontSize: 13, textAlign: "center", padding: "6px 12px" }} />;

  return (
    <div data-scan-review style={{ background: C.greenLight, border: `1px solid ${C.gold}`, borderRadius: 14, padding: 12, marginTop: 14 }}>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800 }}>REVIEW WHAT WAS READ</div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>Tap a cell to change it — the "card" totals too, if the reader misread one. Amber = the reader wasn't sure, red = missing. Nothing is saved until the checks pass.</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
        <label style={{ fontSize: 11, color: C.sage }}>Course / facility<input value={scan.facility} onChange={(e) => onChange({ ...scan, facility: e.target.value })} style={{ ...inputStyle, width: "100%", marginTop: 2 }} /></label>
        <label style={{ fontSize: 11, color: C.sage }}>Layout (optional)<input value={scan.layout} placeholder="e.g. Meadow/Lake" onChange={(e) => onChange({ ...scan, layout: e.target.value })} style={{ ...inputStyle, width: "100%", marginTop: 2 }} /></label>
        <label style={{ fontSize: 11, color: C.sage, gridColumn: "1 / -1" }}>Location<input value={scan.location} placeholder="City, ST" onChange={(e) => onChange({ ...scan, location: e.target.value })} style={{ ...inputStyle, width: "100%", marginTop: 2 }} /></label>
      </div>
      <div style={{ overflowX: "auto", marginTop: 10, WebkitOverflowScrolling: "touch" }}>
        <table style={{ borderCollapse: "collapse" }}>
          <thead><tr><th></th>{Array.from({ length: 18 }, (_, i) => <th key={i} style={{ color: C.gold, fontSize: 11, padding: 2 }}>{i + 1}</th>)}<th style={{ color: C.gold, fontSize: 11 }}>OUT</th><th style={{ color: C.gold, fontSize: 11 }}>IN</th><th style={{ color: C.gold, fontSize: 11 }}>TOT</th></tr></thead>
          <tbody>
            {rowOf("par", "Par", null, scan.pars, (i, v) => setArr("pars", i, v), { out: scan.printed_par_out, inn: scan.printed_par_in, total: scan.printed_par_total }, (k, v) => onChange({ ...scan, [(["printed_par_out", "printed_par_in", "printed_par_total"] as const)[k]]: num(v) }))}
            {rowOf("si", "Stroke index", null, scan.stroke_index, (i, v) => setArr("stroke_index", i, v))}
            {scan.tees.map((t, ti) => rowOf(`tee${ti}`, t.name, [t.rating != null && t.slope != null ? `${t.rating} / ${t.slope}` : "", t.rating_w != null && t.slope_w != null ? `W ${t.rating_w} / ${t.slope_w}` : ""].filter(Boolean).join(" · ") || null, t.yardages, (i, v) => setYard(ti, i, v), { out: t.printed_out, inn: t.printed_in, total: t.printed_total }, (k, v) => setTee(ti, { [(["printed_out", "printed_in", "printed_total"] as const)[k]]: num(v) })))}
            {scan.stroke_index_forward ? rowOf("fsi", "Forward SI", "kept for the forward tee", scan.stroke_index_forward, (i, v) => setArr("stroke_index_forward", i, v)) : null}
          </tbody>
        </table>
      </div>
      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, marginTop: 10 }}>TEES · {scan.tees.length}</div>
      {scan.tees.map((t, ti) => (
        <div key={ti} data-scan-tee={ti} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 6, background: C.green, borderRadius: 10, padding: "6px 12px" }}>
          <input aria-label="Tee name" value={t.name} onChange={(e) => setTee(ti, { name: e.target.value })} style={{ ...inputStyle, width: 110, fontSize: 13, padding: "6px 12px" }} />
          <span style={{ color: C.sage, fontSize: 11 }}>rating</span>{ratingIn(t.rating, (x) => setTee(ti, { rating: x }), `${t.name} rating`)}
          <span style={{ color: C.sage, fontSize: 11 }}>slope</span>{ratingIn(t.slope, (x) => setTee(ti, { slope: x }), `${t.name} slope`, 52)}
          <span style={{ color: C.sage, fontSize: 11 }}>· W rating</span>{ratingIn(t.rating_w, (x) => setTee(ti, { rating_w: x }), `${t.name} women's rating`)}
          <span style={{ color: C.sage, fontSize: 11 }}>slope</span>{ratingIn(t.slope_w, (x) => setTee(ti, { slope_w: x }), `${t.name} women's slope`, 52)}
          <button type="button" aria-label={`Remove ${t.name}`} onClick={() => void (async () => { if (await askConfirm({ title: `Remove the ${t.name || "unnamed"} tees from this scan?`, message: "What was read for them is lost. This can\u2019t be undone, but you can scan the card again.", confirmLabel: "Remove tee", cancelLabel: "Keep it", danger: true })) onChange({ ...scan, tees: scan.tees.filter((_, j) => j !== ti) }); })()} style={{ ...btn(false), minHeight: 44, padding: "6px 12px", fontSize: 13, background: "none", color: C.overRedDark, border: `1px solid ${C.overRedDark}` }}>Remove tee</button>
        </div>
      ))}
      <button type="button" data-scan-add-tee onClick={() => onChange({ ...scan, tees: [...scan.tees, { name: "Tee", rating: null, slope: null, rating_w: null, slope_w: null, yardages: Array.from({ length: 18 }, () => null), printed_out: null, printed_in: null, printed_total: null }] })} style={{ ...btn(false), marginTop: 6, fontSize: 12, minHeight: 44 }}>＋ Add a tee</button>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 6, lineHeight: 1.5 }}>A tee with a women's rating/slope is saved as its own "(W)" tee, as the course directory does.</div>

      <div style={{ color: C.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: 800, marginTop: 10 }}>CHECKS</div>
      <div data-scan-checks style={{ fontSize: 12, lineHeight: 1.7, marginTop: 4 }}>
        {check.missing.map((m) => <div key={m} style={{ color: "#ffd9cf" }}>✕ Missing: {m}</div>)}
        {check.mismatches.map((m) => <div key={m} style={{ color: "#ffd9cf" }}>✕ {m}</div>)}
        {check.warnings.map((m) => <div key={m} style={{ color: "#f6d98a" }}>▲ {m}</div>)}
        {check.ok && !check.warnings.length ? <div style={{ color: "#7EE0A3" }}>✓ Pars, stroke index and every tee's totals match the card.</div> : null}
        {check.ok && check.warnings.length ? <div style={{ color: "#7EE0A3" }}>✓ Totals match the card — the notes above are for you to judge.</div> : null}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" data-scan-save disabled={!check.ok} onClick={() => onSave(scanToCourse(scan, by))} style={{ ...btn(true), flex: 1, fontSize: 13, minHeight: 44, opacity: check.ok ? 1 : .5 }}>{check.ok ? "Use this course" : `Fix ${check.missing.length + check.mismatches.length} thing${check.missing.length + check.mismatches.length === 1 ? "" : "s"} first`}</button>
        <button type="button" onClick={onBack} style={{ ...btn(false), fontSize: 13, minHeight: 44 }}>Re-read with another photo</button>
      </div>
    </div>
  );
}
