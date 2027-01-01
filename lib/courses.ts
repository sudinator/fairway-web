// A small starter set of well-known courses so the app is useful immediately,
// plus helpers to build a standard course when someone enters their own.
// Stroke index follows the common allocation (odd holes front nine, even back).
import { normalizeCourseProviderId } from "./course-provider-id";
//
// NOTE: ratings/slopes here are representative published values; players should
// confirm against the physical scorecard, which is the authoritative source.

// Par and stroke index belong to the HOLE (same across all tees).
// Only rating and slope differ by tee — that's what changes the course handicap.
export type CourseTee = { name: string; rating: number; slope: number; par: number; yardages?: (number | null)[];
  /** 212.213: the front and back nine's own rating and slope, when the provider or an admin gives them; without them nine-hole handicaps are estimated */
  nines?: import("./nine-holes").TeeNines | null };
export type CourseHole = { n: number; par: number; si: number | null };
export type Course = {
  id: string;
  externalId?: string | null; // golfcourseapi canonical course id — anchors dedup
  club?: string;              // facility name (e.g., "Neshanic Valley Golf Course")
  name: string;               // layout/course name (e.g., "Meadow/Lake")
  location: string;
  corrected?: boolean;        // locally corrected (pars/SI/rating verified by a member)
  tees: CourseTee[];
  holes: CourseHole[];
};

// Display label: "Facility — Layout" when we have a distinct facility, else just
// the name. Keeps multi-layout facilities (e.g. Neshanic Valley) unambiguous.
export function courseLabel(c: { club?: string | null; name: string }): string {
  const club = (c.club || "").trim();
  const name = (c.name || "").trim();
  if (club && name && club.toLowerCase() !== name.toLowerCase() && !name.toLowerCase().includes(club.toLowerCase())) {
    return `${club} — ${name}`;
  }
  return name || club;
}

// Standard 18-hole par-72 layout with conventional stroke-index allocation.
function standardHoles(pars: number[]): CourseHole[] {
  // Allocate stroke index 1..18: hardest holes get lowest SI. We use a simple
  // conventional spread (odds on the front, evens on the back) as a sensible default.
  const frontOdd = [1, 3, 5, 7, 9, 11, 13, 15, 17];
  const backEven = [2, 4, 6, 8, 10, 12, 14, 16, 18];
  return pars.map((par, i) => ({
    n: i + 1,
    par,
    si: i < 9 ? frontOdd[i] : backEven[i - 9],
  }));
}

const P72 = [4, 4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4];

// NOTE: The old STARTER_COURSES list (Bethpage/Pebble/Torrey/St Andrews/Sawgrass)
// was removed. The app never surfaced it — courses come from golfcourseapi search
// and from buildCustomCourse — and its representative pars/ratings were a source
// of subtle handicap errors. Do not re-introduce a hardcoded course list.

// Build a generic course when a user types one we don't have.
export function buildCustomCourse(name: string, location: string, par: number, rating: number, slope: number): Course {
  // Distribute pars to hit the requested total around a par-72 shape. We loop
  // (rather than a single pass) so low pars (par-3/executive courses) and high
  // pars are both reachable, bounded by par 3 and par 5 per hole.
  const base = [...P72];
  let total = base.reduce((s, p) => s + p, 0);
  let guard = 0;
  while (total > par && guard < 18 * 5) {
    let moved = false;
    for (let i = 0; i < 18 && total > par; i++) { if (base[i] > 3) { base[i]--; total--; moved = true; } }
    if (!moved) break; // every hole already at par 3 — can't go lower
    guard++;
  }
  guard = 0;
  while (total < par && guard < 18 * 5) {
    let moved = false;
    for (let i = 0; i < 18 && total < par; i++) { if (base[i] < 5) { base[i]++; total++; moved = true; } }
    if (!moved) break; // every hole already at par 5 — can't go higher
    guard++;
  }
  return {
    id: "custom-" + Date.now().toString(36),
    name,
    location,
    tees: [{ name: "Default", rating, slope, par: total }],
    holes: standardHoles(base),
  };
}

// Group ↔ course is many-to-many via the group_courses link table.
// Returns the favorite_courses rows linked to a given group (one shared record per course).
/** 212.213: a club's own copy of a course takes a tee's nine-hole ratings from the library when it has none and the 18-hole figures are the same (SQL: tee_nines). */
function withLibraryNines(own: any, library: any): any {
  if (!Array.isArray(own?.tees) || !Array.isArray(library?.tees)) return own;
  return { ...own, tees: own.tees.map((t: any) => { const l = t?.nines ? null : library.tees.find((x: any) => x?.name === t?.name && x.rating === t.rating && x.slope === t.slope && x.nines); return l ? { ...t, nines: l.nines } : t; }) };
}

export async function loadCoursesForGroup(supabase: any, groupId: string): Promise<any[]> {
  // bounded: one club's course library
  const { data: links, error: linksError } = await supabase.from("group_courses").select("course_id").eq("group_id", groupId);
  if (linksError) throw linksError;
  const ids = (links || []).map((l: any) => l.course_id).filter(Boolean);
  if (!ids.length) return [];

  // bounded: one club's course library
  const { data, error: coursesError } = await supabase.from("favorite_courses").select("*").in("id", ids);
  if (coursesError) throw coursesError;
  const rows = (data || []).filter((f: any) => !f.deleted);

  // Group-specific course corrections override the global course record inside
  // that group only. This lets one group fix tees/pars/stroke indexes immediately
  // without changing what every other group sees until an app admin approves it.
  // bounded: one club's courses
  const { data: overrides, error: overridesError } = await supabase
    .from("group_course_overrides")
    .select("course_id, name, location, data, updated_at")
    .eq("group_id", groupId)
    .in("course_id", ids);
  if (overridesError) throw overridesError;
  const byCourse = Object.fromEntries((overrides || []).map((o: any) => [o.course_id, o]));

  return rows
    .map((f: any) => {
      const o = byCourse[f.id];
      if (!o) return f;
      return {
        ...f,
        name: o.name || f.name,
        location: o.location ?? f.location,
        data: withLibraryNines(o.data, f.data) || f.data,
        group_override: true,
        group_override_updated_at: o.updated_at,
      };
    })
    // Alphabetical, applied AFTER overrides because an override can rename a course — ordering in
    // SQL alone would fall out of order the moment a group renames one. Matches the player list,
    // which has sorted by display_name with the same collation since it was written.
    .sort((a: any, b: any) =>
      String(a?.name ?? "").localeCompare(String(b?.name ?? ""), undefined, { sensitivity: "base" }),
    );
}

/** The name every course screen shows: the course's own data first, as Create Game and New Round read it. */
const shown = (r: { name?: string | null; data?: any }): string => String(r.data?.name || r.name || "").trim();
/** 212.216: a course list whose choice is kept as TEXT (a tee time's course). The course's own name, and when two of the club's courses share it, the
 * club or the place after it, so they can be told apart — here and when the game is made from the tee time (courseOfChoice). A to Z. */
export function courseChoices<T extends { name?: string | null; club?: string | null; location?: string | null; data?: any }>(rows: T[]): { value: string; row: T }[] {
  const named = rows.filter((r) => shown(r)), low = (x: string) => x.trim().toLowerCase();
  const count = (xs: string[]) => { const m = new Map<string, number>(); xs.forEach((x) => m.set(low(x), (m.get(low(x)) ?? 0) + 1)); return m; };
  const names = count(named.map(shown)), full = (r: T) => courseLabel({ club: r.club ?? r.data?.club, name: shown(r) }), fulls = count(named.map(full));
  const seen = new Set<string>();
  return named.map((r) => {
    const name = shown(r); if (names.get(low(name)) === 1) return { value: name, row: r };
    const label = full(r), where = String(r.location || "").trim();
    return { value: label !== name && fulls.get(low(label)) === 1 ? label : where ? `${name} (${where})` : name, row: r };
  }).filter((c) => !seen.has(low(c.value)) && seen.add(low(c.value))).sort((a, b) => a.value.localeCompare(b.value, undefined, { sensitivity: "base" }));
}
/** The course a tee time's text means; an older tee time has just the name. */
export function courseOfChoice<T extends { name?: string | null; club?: string | null; location?: string | null; data?: any }>(rows: T[], value: string | null | undefined): T | undefined {
  return value ? courseChoices(rows).find((c) => c.value === value)?.row ?? rows.find((r) => r.name === value || shown(r) === value) : undefined;
}

// Ensure a course (by id) is linked to a group. Safe to call repeatedly.
export async function linkCourseToGroup(supabase: any, groupId: string, courseId: string, addedBy: string | null): Promise<void> {
  const { error } = await supabase.from("group_courses").upsert(
    { group_id: groupId, course_id: courseId, added_by: addedBy },
    { onConflict: "group_id,course_id", ignoreDuplicates: true }
  );
  if (error) throw error;
}

// Resolve a canonical course without collapsing distinct facilities/layouts that happen to share a name.
// External API id is authoritative. Manual courses require a matching name plus facility (when known)
// and location (when known); name alone is deliberately NOT treated as globally unique.
export async function findExistingCourseId(
  supabase: any,
  c: { externalId?: string | number | null; club?: string | null; name: string; location?: string | null },
): Promise<string | undefined> {
  const providerId = normalizeCourseProviderId(c.externalId);
  if (providerId) {
    const { data, error } = await supabase.from("favorite_courses").select("id").eq("external_id", providerId).eq("deleted", false).maybeSingle();
    if (error) throw error;
    if (data?.id) return data.id as string;
  }
  const name = (c.name || "").trim();
  if (!name) return undefined;
  const { data: rows, error } = await supabase
    .from("favorite_courses")
    .select("id,name,facility,location")
    .ilike("name", name)
    .eq("deleted", false)
    .limit(25);
  if (error) throw error;
  const norm = (v: unknown) => String(v || "").trim().toLocaleLowerCase();
  const club = norm(c.club);
  const location = norm(c.location);
  const matches = (rows || []).filter((r: any) => {
    if (norm(r.name) !== norm(name)) return false;
    if (club && norm(r.facility) !== club) return false;
    if (location && norm(r.location) !== location) return false;
    // If we know neither facility nor location, a name-only match is ambiguous by definition.
    return !!(club || location);
  });
  return matches.length === 1 ? matches[0].id as string : undefined;
}
