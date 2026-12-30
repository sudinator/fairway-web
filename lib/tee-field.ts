/** 212.206 (owner, Dec 29: "the wait listed player is a problem - we need to handle this properly"): who is playing and who is
 * waiting on a tee time. The ONE rule for every screen; the database has the same one (0267 tee_time_field), which decides.
 *
 * Whoever said In, in signup order, takes one spot plus one for each guest. The first who goes past the limit is on the
 * waitlist, and so is everyone after them. No limit = everybody plays. */
export type FieldRsvp = { id?: string; user_id: string; choice: string; guest_names?: string[] | null; signup_order?: number | null };
export type TeeField<R> = { playing: R[]; waiting: R[]; /** 1 for the first on the waitlist */ place: Map<string, number>; /** spots taken by those playing, guests included */ spots: number };

export const spotsOf = (r: { guest_names?: string[] | null }): number => 1 + (r.guest_names?.length || 0);
export const inOrder = <R extends FieldRsvp>(rsvps: R[]): R[] =>
  rsvps.filter((r) => r.choice === "in").sort((a, b) => (a.signup_order || 0) - (b.signup_order || 0) || ((a.id || "") < (b.id || "") ? -1 : (a.id || "") > (b.id || "") ? 1 : 0));

export function teeField<R extends FieldRsvp>(rsvps: R[], maxSpots: number | null | undefined): TeeField<R> {
  const playing: R[] = [], waiting: R[] = []; let upto = 0, spots = 0;
  for (const r of inOrder(rsvps)) { upto += spotsOf(r); if (maxSpots != null && upto > maxSpots) waiting.push(r); else { playing.push(r); spots = upto; } }
  return { playing, waiting, spots, place: new Map(waiting.map((r, i) => [r.user_id, i + 1])) };
}

/** "Sam is on the waitlist but is in match 3." — for a plan that can't be used until it's fixed. */
export function waitingInMatches(matches: { n: number; a: string[]; b: string[] }[] | null | undefined, waiting: Iterable<string>): { id: string; n: number; side: "A" | "B" }[] {
  const w = new Set(waiting);
  return (matches || []).flatMap((m) => [...m.a.filter((id) => w.has(id)).map((id) => ({ id, n: m.n, side: "A" as const })), ...m.b.filter((id) => w.has(id)).map((id) => ({ id, n: m.n, side: "B" as const }))]);
}
export function waitingSentence(hits: { id: string; n: number }[], nameOf: (id: string) => string, word = "match"): string {
  return hits.map((h) => `${nameOf(h.id)} is on the waitlist but is in ${word} ${h.n}.`).join(" ");
}
