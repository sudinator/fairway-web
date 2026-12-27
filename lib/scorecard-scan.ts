// lib/scorecard-scan.ts — 212.180 (owner, Dec 26): "upload a picture of a scorecard and that data is then captured to
// create a course in the app". The model reads the card into ScanResult (below); this file is the contract on both
// sides of that read — what the server accepts from the model, what the review screen checks before a course can be
// saved, and how a checked scan becomes a Course (lib/courses) in the same shape the course directory gives us.
// Owner's rules: any member; 18 holes with par and stroke index and one tee with rating and slope are required
// (yardages optional) — anything missing is flagged; printed totals must match before saving.
import type { Course, CourseHole, CourseTee } from "@/lib/courses";

export type ScanTee = {
  name: string;
  /** men's / unisex rating and slope as printed; null when not on the card */
  rating: number | null; slope: number | null;
  /** women's rating and slope when the card prints a second pair for the tee */
  rating_w: number | null; slope_w: number | null;
  yardages: (number | null)[];              // 18, null where unreadable
  printed_out: number | null; printed_in: number | null; printed_total: number | null;
};
export type ScanResult = {
  facility: string; layout: string; location: string;
  pars: (number | null)[];                  // 18
  stroke_index: (number | null)[];          // 18, the men's / main index
  stroke_index_forward: (number | null)[] | null;   // a second index row printed for forward tees, when there is one
  printed_par_out: number | null; printed_par_in: number | null; printed_par_total: number | null;
  tees: ScanTee[];
  /** 0–18 hole numbers the model was unsure about (any row) */
  unsure: number[];
  notes: string;                            // anything the reader wants a human to know (routing changes, two cards, …)
};

const n18 = () => Array.from({ length: 18 }, () => null as number | null);
const int = (v: unknown, lo: number, hi: number): number | null => {
  const x = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^0-9.\-]/g, "")) : NaN;
  if (!Number.isFinite(x)) return null;
  const r = Math.round(x);
  return r >= lo && r <= hi ? r : null;
};
const dec = (v: unknown, lo: number, hi: number): number | null => {
  const x = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^0-9.\-]/g, "")) : NaN;
  return Number.isFinite(x) && x >= lo && x <= hi ? Math.round(x * 10) / 10 : null;
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const arr18 = (v: unknown, lo: number, hi: number): (number | null)[] => {
  const out = n18();
  if (Array.isArray(v)) for (let i = 0; i < 18; i++) out[i] = int(v[i], lo, hi);
  return out;
};

/** The model's JSON → a ScanResult, or null when it isn't one. Everything is bounded and typed; free text is trimmed. */
export function parseScan(raw: unknown): ScanResult | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const tees: ScanTee[] = (Array.isArray(o.tees) ? o.tees : []).slice(0, 8).map((t: unknown) => {
    const x = (t && typeof t === "object" ? t : {}) as Record<string, unknown>;
    return {
      name: str(x.name, 24) || "Tee",
      rating: dec(x.rating, 50, 90), slope: int(x.slope, 55, 155),
      rating_w: dec(x.rating_w, 50, 90), slope_w: int(x.slope_w, 55, 155),
      yardages: arr18(x.yardages, 50, 800),
      printed_out: int(x.printed_out, 500, 5000), printed_in: int(x.printed_in, 500, 5000), printed_total: int(x.printed_total, 1000, 9000),
    };
  });
  const facility = str(o.facility, 80);
  if (!facility && !tees.length) return null;
  return {
    facility, layout: str(o.layout, 60), location: str(o.location, 80),
    pars: arr18(o.pars, 3, 6),
    stroke_index: arr18(o.stroke_index, 1, 18),
    stroke_index_forward: Array.isArray(o.stroke_index_forward) && (o.stroke_index_forward as unknown[]).some((v) => v != null) ? arr18(o.stroke_index_forward, 1, 18) : null,
    printed_par_out: int(o.printed_par_out, 25, 45), printed_par_in: int(o.printed_par_in, 25, 45), printed_par_total: int(o.printed_par_total, 50, 90),
    tees,
    unsure: Array.isArray(o.unsure) ? Array.from(new Set((o.unsure as unknown[]).map((v) => int(v, 1, 18)).filter((v): v is number => v != null))).sort((a, b) => a - b) : [],
    notes: str(o.notes, 400),
  };
}

export type ScanCheck = {
  /** blocks saving */
  missing: string[];
  /** blocks saving: a printed total that doesn't match what was read */
  mismatches: string[];
  /** worth a look, doesn't block */
  warnings: string[];
  ok: boolean;
};

const sum = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);
const complete = (xs: (number | null)[]) => xs.every((x) => x != null);

/** What the review must settle before a course is saved. */
export function checkScan(s: ScanResult): ScanCheck {
  const missing: string[] = [], mismatches: string[] = [], warnings: string[] = [];
  if (!s.facility.trim()) missing.push("Course name");
  const parsMissing = s.pars.map((p, i) => (p == null ? i + 1 : 0)).filter(Boolean);
  if (parsMissing.length) missing.push(`Par on hole${parsMissing.length === 1 ? "" : "s"} ${parsMissing.join(", ")}`);
  const siMissing = s.stroke_index.map((p, i) => (p == null ? i + 1 : 0)).filter(Boolean);
  if (siMissing.length) missing.push(`Stroke index on hole${siMissing.length === 1 ? "" : "s"} ${siMissing.join(", ")}`);
  if (complete(s.stroke_index)) {
    const seen = new Set(s.stroke_index as number[]);
    if (seen.size !== 18) {
      const dup = (s.stroke_index as number[]).filter((v, i, a) => a.indexOf(v) !== i);
      mismatches.push(`Stroke index must use 1–18 once each — ${Array.from(new Set(dup)).join(", ")} repeated`);
    }
  }
  if (s.stroke_index_forward && complete(s.stroke_index_forward) && new Set(s.stroke_index_forward as number[]).size !== 18) {
    mismatches.push("Forward stroke index must use 1–18 once each");
  }
  if (complete(s.pars)) {
    const out = sum(s.pars.slice(0, 9)), inn = sum(s.pars.slice(9)), tot = out + inn;
    if (s.printed_par_out != null && s.printed_par_out !== out) mismatches.push(`Front nine par adds to ${out}; the card prints ${s.printed_par_out}`);
    if (s.printed_par_in != null && s.printed_par_in !== inn) mismatches.push(`Back nine par adds to ${inn}; the card prints ${s.printed_par_in}`);
    if (s.printed_par_total != null && s.printed_par_total !== tot) mismatches.push(`Par adds to ${tot}; the card prints ${s.printed_par_total}`);
    if (s.printed_par_out == null && s.printed_par_in == null && s.printed_par_total == null) warnings.push("No printed par total to check against");
  }
  const rated = s.tees.filter((t) => (t.rating != null && t.slope != null) || (t.rating_w != null && t.slope_w != null));
  if (!s.tees.length) missing.push("At least one tee");
  else if (!rated.length) missing.push("Rating and slope for at least one tee");
  if (s.stroke_index_forward && !complete(s.stroke_index_forward)) {
    const fm = s.stroke_index_forward.map((p, i) => (p == null ? i + 1 : 0)).filter(Boolean);
    missing.push(`Forward stroke index on hole${fm.length === 1 ? "" : "s"} ${fm.join(", ")} (or remove that row)`);
  }
  for (const t of s.tees) {
    if (t.rating == null || t.slope == null) {
      if (t.rating_w != null && t.slope_w != null) warnings.push(`${t.name}: only a women's rating/slope on the card`);
      else warnings.push(`${t.name}: no rating/slope on the card — type them or remove the tee`);
    }
    if (complete(t.yardages)) {
      const out = sum(t.yardages.slice(0, 9)), inn = sum(t.yardages.slice(9)), tot = out + inn;
      if (t.printed_out != null && t.printed_out !== out) mismatches.push(`${t.name} front nine adds to ${out}; the card prints ${t.printed_out}`);
      if (t.printed_in != null && t.printed_in !== inn) mismatches.push(`${t.name} back nine adds to ${inn}; the card prints ${t.printed_in}`);
      if (t.printed_total != null && t.printed_total !== tot) mismatches.push(`${t.name} adds to ${tot}; the card prints ${t.printed_total}`);
    } else if (t.yardages.some((y) => y != null)) {
      warnings.push(`${t.name}: some yardages unreadable (holes ${t.yardages.map((y, i) => (y == null ? i + 1 : 0)).filter(Boolean).join(", ")})`);
    }
  }
  if (s.unsure.length) warnings.push(`The reader was unsure about hole${s.unsure.length === 1 ? "" : "s"} ${s.unsure.join(", ")} — check them`);
  if (s.notes) warnings.push(s.notes);
  return { missing, mismatches, warnings, ok: !missing.length && !mismatches.length };
}

/** A checked scan → a Course in the directory's shape: women's ratings become their own "(W)" tee (as the API's do);
 *  a forward stroke index is kept on the course as `siForward` (the app's holes carry the main index). */
export function scanToCourse(s: ScanResult, by: string | null): Course & { siForward?: (number | null)[] | null; source?: string } {
  const holes: CourseHole[] = s.pars.map((p, i) => ({ n: i + 1, par: p ?? 4, si: s.stroke_index[i] }));
  const par = holes.reduce((t, h) => t + h.par, 0);
  const tees: CourseTee[] = [];
  for (const t of s.tees) {
    const yard = t.yardages.some((y) => y != null) ? t.yardages : undefined;
    if (t.rating != null && t.slope != null) tees.push({ name: t.name, rating: t.rating, slope: t.slope, par, yardages: yard });
    if (t.rating_w != null && t.slope_w != null) tees.push({ name: `${t.name} (W)`, rating: t.rating_w, slope: t.slope_w, par, yardages: yard });
  }
  const facility = s.facility.trim();
  return {
    id: "scan-" + Date.now().toString(36),
    externalId: null,
    club: s.layout.trim() ? facility : undefined,
    name: s.layout.trim() || facility,
    location: s.location.trim(),
    corrected: true,
    tees, holes,
    siForward: s.stroke_index_forward,
    source: `scorecard · checked by ${by || "a member"}`,
  };
}

/** The reader's instructions — one JSON object, nothing else. Kept here so the route and the tests share it. */
export const SCAN_PROMPT = `You are reading a golf scorecard (one or more photos or PDF pages of the same card). Return ONE JSON object and nothing else:
{
 "facility": "club or course name as printed",
 "layout": "the 18-hole layout name when the facility has several (else empty string)",
 "location": "City, ST (or City, Country) when printed, else empty string",
 "pars": [18 integers, hole 1 to 18, null where unreadable],
 "stroke_index": [18 integers 1-18, the men's or only handicap/stroke-index row, null where unreadable],
 "stroke_index_forward": [18 integers] or null — ONLY when the card prints a second, different handicap row for forward/women's tees,
 "printed_par_out": the OUT/front-nine par total as printed or null, "printed_par_in": ..., "printed_par_total": ...,
 "tees": [ for each tee row, in the order printed: { "name": "as printed (e.g. Blue, Championship)",
     "rating": course rating (men's or only) or null, "slope": slope (men's or only) or null,
     "rating_w": women's rating when the tee prints a second pair (often marked W/L/F) else null, "slope_w": ...,
     "yardages": [18 integers, null where unreadable], "printed_out": OUT total as printed or null, "printed_in": ..., "printed_total": ... } ],
 "unsure": [hole numbers whose values you could not read with confidence],
 "notes": "one or two sentences a person should know (a note on the card about routing, missing nine, etc.), else empty string"
}
Rules: copy numbers exactly as printed — never compute a value you cannot read. Hole 1 is the first hole column. Ratings look like 71.8; slopes are whole numbers 55-155. If the card shows a ladies' tee with its own rating/slope but no second row, it is its own tee. Do not invent tees. Ignore scores written by hand.`;
