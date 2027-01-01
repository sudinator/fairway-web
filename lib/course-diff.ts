import type { Course } from "@/lib/courses";
import { courseLabel } from "@/lib/courses";

function normalizeText(v: any): string {
  return String(v ?? "").trim();
}

export function sameValue(a: any, b: any): boolean {
  // Treat null/undefined/""/whitespace as genuinely empty BEFORE any numeric
  // coercion — otherwise JS's Number(null)===0 makes a blank→0 change look
  // unchanged, hiding it from the field-level diff.
  const aEmpty = normalizeText(a) === "";
  const bEmpty = normalizeText(b) === "";
  if (aEmpty && bEmpty) return true;
  if (aEmpty !== bEmpty) return false; // one side blank, the other not → real change
  const na = Number(a), nb = Number(b);
  if ((Number.isFinite(na) && normalizeText(a) !== "") || (Number.isFinite(nb) && normalizeText(b) !== "")) {
    return Number.isFinite(na) && Number.isFinite(nb) && Math.abs(na - nb) < 0.001;
  }
  return normalizeText(a) === normalizeText(b);
}

function changeLine(label: string, before: any, after: any): string | null {
  if (sameValue(before, after)) return null;
  const b = normalizeText(before) || "—";
  const a = normalizeText(after) || "—";
  return `${label}: ${b} → ${a}`;
}

function holeNumber(h: any, fallback: number): number {
  const n = Number(h?.n ?? h?.hole_number ?? h?.holeNumber ?? h?.number ?? h?.hole ?? fallback);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function holeStrokeIndex(h: any): number | null {
  const v = h?.si ?? h?.stroke_index ?? h?.strokeIndex ?? h?.handicap ?? h?.hcp ?? null;
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeHoleForDiff(h: any, fallback: number): { n: number; par: any; si: any } {
  return { n: holeNumber(h, fallback), par: h?.par ?? null, si: holeStrokeIndex(h) };
}

function normalizeHolesForDiff(holes: any[] | undefined | null): { n: number; par: any; si: any }[] {
  return (holes || []).map((h, i) => normalizeHoleForDiff(h, i + 1));
}

function holesFromCourse(course: any): { n: number; par: any; si: any }[] {
  const direct = normalizeHolesForDiff(course?.holes);
  if (direct.length) return direct;
  const teeWithHoles = Array.isArray(course?.tees) ? course.tees.find((t: any) => Array.isArray(t?.holes) && t.holes.length) : null;
  return normalizeHolesForDiff(teeWithHoles?.holes);
}

const nineText = (x: { rating?: unknown; slope?: unknown } | null | undefined): string | null => (x?.rating != null && x?.slope != null ? `${x.rating} / ${x.slope}` : null);

function normalizeTeesForDiff(tees: any[] | undefined | null): any[] {
  return (tees || []).map((t, i) => ({
    key: normalizeText(t?.name ?? t?.tee_name ?? t?.teeName ?? `Tee ${i + 1}`).toLowerCase() || `tee-${i + 1}`,
    name: t?.name ?? t?.tee_name ?? t?.teeName ?? "",
    rating: t?.rating ?? t?.course_rating ?? t?.courseRating ?? null,
    slope: t?.slope ?? t?.slope_rating ?? t?.slopeRating ?? null,
    par: t?.par ?? t?.par_total ?? t?.parTotal ?? null,
    front: nineText(t?.nines?.front), back: nineText(t?.nines?.back),
    yardages: Array.isArray(t?.yardages) ? t.yardages.map((v: any) => (v == null || v === "" ? null : Number(v))) : [],
    holes: normalizeHolesForDiff(t?.holes),
  }));
}

function courseDisplayName(c: any): string {
  if (!c) return "";
  return courseLabel(c as Course);
}

function addUniqueLine(lines: string[], line: string | null) {
  if (line && !lines.includes(line)) lines.push(line);
}

function compareHoleSets(lines: string[], prefix: string, currentHoles: { n: number; par: any; si: any }[], proposedHoles: { n: number; par: any; si: any }[]) {
  const byCurrentHole = new Map(currentHoles.map((h) => [h.n, h]));
  const byProposedHole = new Map(proposedHoles.map((h) => [h.n, h]));
  const holeNums = Array.from(new Set([...Array.from(byCurrentHole.keys()), ...Array.from(byProposedHole.keys())])).sort((a, b) => a - b);
  for (const n of holeNums) {
    const before = byCurrentHole.get(n);
    const after = byProposedHole.get(n);
    const label = prefix ? `${prefix} hole ${n}` : `Hole ${n}`;
    if (!before && after) { addUniqueLine(lines, `Added ${label}: par ${after.par ?? "—"}, S.I. ${after.si ?? "—"}`); continue; }
    if (before && !after) { addUniqueLine(lines, `Removed ${label}`); continue; }
    if (!before || !after) continue;
    addUniqueLine(lines, changeLine(`${label} par`, before.par, after.par));
    addUniqueLine(lines, changeLine(`${label} stroke index`, before.si ?? "—", after.si ?? "—"));
  }
}

function compareTeeYardages(lines: string[], label: string, before: (number | null)[] | undefined, after: (number | null)[] | undefined) {
  const bef = before || [];
  const aft = after || [];
  const n = Math.max(bef.length, aft.length);
  const changed: string[] = [];
  for (let i = 0; i < n; i++) {
    const b = bef[i] ?? null;
    const a = aft[i] ?? null;
    if (!sameValue(b, a)) changed.push(`H${i + 1} ${b ?? "—"}→${a ?? "—"}`);
  }
  if (changed.length) {
    const detail = changed.slice(0, 6).join(", ") + (changed.length > 6 ? `, +${changed.length - 6} more` : "");
    addUniqueLine(lines, `${label} tee yardages: ${changed.length} hole${changed.length === 1 ? "" : "s"} changed (${detail})`);
  }
}

export function courseChangeLines(current: Course | null | undefined, proposed: Course | null | undefined): string[] {  if (!proposed) return ["No proposed course data was included with this request."];
  if (!current) return ["New or missing global baseline — review the proposed course details before approval."];
  const lines: string[] = [];
  const add = (line: string | null) => addUniqueLine(lines, line);

  add(changeLine("Display name", courseDisplayName(current), courseDisplayName(proposed)));
  add(changeLine("Course name", (current as any).name, (proposed as any).name));
  add(changeLine("Location", (current as any).location, (proposed as any).location));
  add(changeLine("Facility/club", (current as any).club ?? (current as any).facility, (proposed as any).club ?? (proposed as any).facility));
  add(changeLine("External course ID", (current as any).externalId ?? (current as any).external_id, (proposed as any).externalId ?? (proposed as any).external_id));
  // Do not treat internal metadata flags such as `corrected` as admin-visible
  // course changes. They can flip during save/link flows even when the golfer
  // did not actually change course data.

  const currentTees = normalizeTeesForDiff((current as any).tees);
  const proposedTees = normalizeTeesForDiff((proposed as any).tees);
  const maxTees = Math.max(currentTees.length, proposedTees.length);
  for (let i = 0; i < maxTees; i++) {
    const before = currentTees[i];
    const after = proposedTees[i];
    const label = after?.name || before?.name || `Tee ${i + 1}`;
    if (!before && after) {
      const ydTot = (after.yardages || []).reduce((s: number, v: any) => s + (Number(v) || 0), 0);
      add(`Added tee ${label}: rating ${after.rating ?? "—"}, slope ${after.slope ?? "—"}, par ${after.par ?? "—"}${ydTot > 0 ? `, ${ydTot} yds` : ""}`); continue;
    }
    if (before && !after) { add(`Removed tee ${label}`); continue; }
    if (!before || !after) continue;
    add(changeLine(`${label} tee name`, before.name, after.name));
    add(changeLine(`${label} rating`, before.rating, after.rating));
    add(changeLine(`${label} slope`, before.slope, after.slope));
    add(changeLine(`${label} tee par`, before.par, after.par));
    add(changeLine(`${label} front nine rating / slope`, before.front ?? "—", after.front ?? "—"));   // 212.213
    add(changeLine(`${label} back nine rating / slope`, before.back ?? "—", after.back ?? "—"));
    compareTeeYardages(lines, label, before.yardages, after.yardages);
  }

  // Compare tee-specific holes by position first. This catches a common edit flow
  // where the user renames a tee and also changes nested hole data in that same tee.
  for (let i = 0; i < maxTees; i++) {
    const before = currentTees[i];
    const after = proposedTees[i];
    if (before && after && (before.holes.length || after.holes.length)) {
      const label = after.name || before.name || `Tee ${i + 1}`;
      compareHoleSets(lines, `${label} tee`, before.holes, after.holes);
    }
  }

  // Also compare tee-specific holes by normalized tee name/key. This catches
  // reordered tees when the tee name stayed the same. addUniqueLine prevents
  // duplicate lines when index and key matching both find the same change.
  const currentByKey = new Map(currentTees.map((t, i) => [t.key || `idx-${i}`, t]));
  const proposedByKey = new Map(proposedTees.map((t, i) => [t.key || `idx-${i}`, t]));
  const teeKeys = Array.from(new Set([...Array.from(currentByKey.keys()), ...Array.from(proposedByKey.keys())]));
  for (const key of teeKeys) {
    const before = currentByKey.get(key);
    const after = proposedByKey.get(key);
    if (before && after) {
      const label = after.name || before.name || "Tee";
      if (before.holes.length || after.holes.length) compareHoleSets(lines, `${label} tee`, before.holes, after.holes);
      compareTeeYardages(lines, label, before.yardages, after.yardages);
    }
  }

  compareHoleSets(lines, "", holesFromCourse(current), holesFromCourse(proposed));

  const fallbackChanged = JSON.stringify(current) !== JSON.stringify(proposed);
  return lines.length ? lines : [fallbackChanged ? "Underlying course data changed, but no mapped field-level difference was detected. Review the side-by-side course details before approval." : "No material field changes detected versus the current global course record."];
}

export function hasMaterialCourseChanges(current: Course | null | undefined, proposed: Course | null | undefined): boolean {
  const lines = courseChangeLines(current, proposed);
  return !lines.some((line) =>
    line === "No material field changes detected versus the current global course record." ||
    line === "Underlying course data changed, but no mapped field-level difference was detected. Review the side-by-side course details before approval."
  );
}

export function buildCourseChangeSummary(current: Course | null | undefined, proposed: Course | null | undefined): string {
  return courseChangeLines(current, proposed).join("\n").slice(0, 4000);
}

// ---- Course-freshness diff: stored library course vs the live API course ----
// Compares each stored tee (matched by name) against the API's tee: rating, slope, and
// per-hole yardages. Used by the daily freshness check to flag upstream changes to admins.
export type TeeFreshness = {
  name: string;
  ratingFrom: number | null; ratingTo: number | null; ratingChanged: boolean;
  slopeFrom: number | null; slopeTo: number | null; slopeChanged: boolean;
  yardageChanges: { hole: number; from: number | null; to: number | null }[];
};
/** 206.0 (review finding 3): the comparison also covers tees added / removed by the provider and
 *  hole par and stroke-index changes — 205.x compared only rating, slope and yardages of tees whose
 *  names matched, so all three read as "unchanged". */
export type FreshnessDiff = {
  hasChanges: boolean;
  tees: TeeFreshness[];
  teesAdded?: string[];
  teesRemoved?: string[];
  holeChanges?: { hole: number; parFrom: number | null; parTo: number | null; siFrom: number | null; siTo: number | null }[];
};

/** Is a provider course complete enough to compare and apply? Returns the problems (empty = complete).
 *  An incomplete response is its own outcome — never "unchanged" and never applicable. */
export function validateProviderCourse(api: Course | null | undefined): string[] {
  const out: string[] = [];
  if (!api) return ["no course in the provider's response"];
  const holes = api.holes || [];
  if (holes.length !== 18 && holes.length !== 9) out.push(`expected 9 or 18 holes, got ${holes.length}`);
  holes.forEach((h, i) => {
    if (!(Number(h.par) >= 3 && Number(h.par) <= 6)) out.push(`hole ${h.n ?? i + 1}: no valid par`);
    if (h.si == null || !(Number(h.si) >= 1 && Number(h.si) <= 18)) out.push(`hole ${h.n ?? i + 1}: no stroke index`);
  });
  const tees = api.tees || [];
  if (!tees.length) out.push("no tees");
  for (const t of tees) {
    if (!normalizeText(t.name)) out.push("a tee with no name");
    if (!(Number(t.rating) > 50 && Number(t.rating) < 90)) out.push(`tee ${t.name || "?"}: no valid course rating`);
    if (!(Number(t.slope) >= 55 && Number(t.slope) <= 155)) out.push(`tee ${t.name || "?"}: no valid slope`);
  }
  return out;
}

const teeKey = (n: any) => normalizeText(n).toLowerCase();

export function buildFreshnessDiff(stored: Course, api: Course): FreshnessDiff {
  const out: TeeFreshness[] = [];
  let hasChanges = false;
  const apiTees = api.tees || [], storedTees = stored.tees || [];
  for (const st of storedTees) {
    const at = apiTees.find((t) => teeKey(t.name) === teeKey(st.name));
    if (!at) continue; // reported below as removed
    const ratingChanged = !sameValue(st.rating, at.rating);
    const slopeChanged = !sameValue(st.slope, at.slope);
    const yardageChanges: { hole: number; from: number | null; to: number | null }[] = [];
    const n = Math.max(st.yardages?.length || 0, at.yardages?.length || 0);
    for (let i = 0; i < n; i++) {
      const from = st.yardages?.[i] ?? null;
      const to = at.yardages?.[i] ?? null;
      if (!sameValue(from, to)) yardageChanges.push({ hole: i + 1, from, to });
    }
    if (ratingChanged || slopeChanged || yardageChanges.length) {
      hasChanges = true;
      out.push({ name: st.name, ratingFrom: st.rating ?? null, ratingTo: at.rating ?? null, ratingChanged,
        slopeFrom: st.slope ?? null, slopeTo: at.slope ?? null, slopeChanged, yardageChanges });
    }
  }
  const teesAdded = apiTees.filter((t) => !storedTees.some((s2) => teeKey(s2.name) === teeKey(t.name))).map((t) => t.name);
  const teesRemoved = storedTees.filter((s2) => !apiTees.some((t) => teeKey(t.name) === teeKey(s2.name))).map((t) => t.name);
  const holeChanges: NonNullable<FreshnessDiff["holeChanges"]> = [];
  const nh = Math.max(stored.holes?.length || 0, api.holes?.length || 0);
  for (let i = 0; i < nh; i++) {
    const a = stored.holes?.[i], b = api.holes?.[i];
    const parFrom = a?.par ?? null, parTo = b?.par ?? null, siFrom = a?.si ?? null, siTo = b?.si ?? null;
    if (!sameValue(parFrom, parTo) || !sameValue(siFrom, siTo)) holeChanges.push({ hole: i + 1, parFrom, parTo, siFrom, siTo });
  }
  if (teesAdded.length || teesRemoved.length || holeChanges.length) hasChanges = true;
  return { hasChanges, tees: out, teesAdded, teesRemoved, holeChanges };
}

// Apply the API's fresh yardages (and, if asked, rating/slope) onto a stored course, returning a
// new course to PLAY this round with. Yardages are display-only; rating/slope affect handicap, so
// they're only applied when includeRatingSlope is true (admin "play with updated data").
export function applyFreshness(stored: Course, api: Course, includeRatingSlope: boolean): Course {
  const tees = (stored.tees || []).map((st) => {
    const at = (api.tees || []).find((t) => normalizeText(t.name).toLowerCase() === normalizeText(st.name).toLowerCase());
    if (!at) return st;
    return {
      ...st,
      yardages: at.yardages ?? st.yardages,
      ...(includeRatingSlope ? { rating: at.rating ?? st.rating, slope: at.slope ?? st.slope } : {}),
    };
  });
  return { ...stored, tees };
}
