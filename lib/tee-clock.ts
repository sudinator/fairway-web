// 212.222 (owner, Jan 1): the Tee Times list is in order of date, then of the first tee-off time, and shows the times large. Tee-off times are typed text
// ("8:10 AM", "1:30", "0800"), so they are read here, once.
type Timed = { play_date: string; tee_off_times?: string[] | null; seq?: number | null };

/** Minutes after midnight, or null. No AM or PM: nobody tees off at 1 to 4 in the morning, so 1:30 is the afternoon and 5:50 to 11:59 the morning. */
export function minutesOf(text: string | null | undefined): number | null {
  const m = /^\s*(\d{1,2})(?:[:.]?(\d{2}))?\s*([ap])?\.?\s*(?:m\.?)?\s*$/i.exec(text || ""); if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] || 0), half = m[3]?.toLowerCase(); if (h > 23 || min > 59) return null;
  if (half === "p" && h < 12) h += 12; else if (half === "a" && h === 12) h = 0; else if (!half && h >= 1 && h < 5) h += 12;
  return h * 60 + min;
}
const first = (t: Timed) => (t.tee_off_times || []).map(minutesOf).find((x) => x != null) ?? null;
/** "Thu Jan 28 · 8:10 AM": the day and the first tee-off time (212.224). */
export function dayAndFirst(t: Timed): string {
  const day = new Date(`${t.play_date.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", ""), times = (t.tee_off_times || []).map((x) => x.trim()).filter(Boolean);
  return `${day} · ${times.find((x) => minutesOf(x) != null) ?? times[0] ?? "time not set"}`;
}
/** By date, then by Group 1's time; a tee time without one comes last that day; then by number. */
export const byTeeOff = (a: Timed, b: Timed): number =>
  a.play_date.slice(0, 10).localeCompare(b.play_date.slice(0, 10)) || (first(a) ?? 1e9) - (first(b) ?? 1e9) || (a.seq ?? 0) - (b.seq ?? 0);
/** "8:10, 8:20 AM": AM or PM once when they all share it, as typed otherwise. */
export function timesLabel(times: string[] | null | undefined): string {
  const all = (times || []).map((t) => t.trim()).filter(Boolean), end = (t: string) => /\s*([ap])\.?m?\.?$/i.exec(t)?.[1]?.toUpperCase() ?? "";
  const same = all.length > 1 && !!end(all[0]) && all.every((t) => end(t) === end(all[0]));
  return same ? `${all.map((t) => t.replace(/\s*[ap]\.?m?\.?$/i, "")).join(", ")} ${end(all[0])}M` : all.join(", ");
}
