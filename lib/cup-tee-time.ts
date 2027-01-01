/** 212.217 (owner, Dec 31): there is one kind of Ryder Cup tee time: the Cup's players only, no guests. A club tee time becomes one when it is
 *  edited or picked for a Cup session. The database does the change (0274); this is the question asked first, naming who comes off. */
import type { createClient } from "@/lib/supabase";
import type { ConfirmOptions } from "@/components/confirm";
import { must } from "@/lib/db-read";
import { rpcAll } from "@/lib/fetch-all";
import { shortNamer } from "@/lib/short-names";
import { inOrder, type FieldRsvp } from "@/lib/tee-field";

const list = (xs: string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const short = (xs: string[], most = 6): string[] => (xs.length <= most ? xs : [...xs.slice(0, most - 1), `${xs.length - most + 1} others`]);

export function cupTeeTimeQuestion(rsvps: FieldRsvp[], roster: ReadonlySet<string>, nameOf: (id: string) => string, me: string): ConfirmOptions {
  const answered = [...inOrder(rsvps), ...rsvps.filter((r) => r.choice === "maybe")];   // whoever said Out isn't signed up
  const first = shortNamer(answered.map((r) => nameOf(r.user_id)));   // "Ken", and "Ken C" when there are two of them
  const off = answered.filter((r) => !roster.has(r.user_id)), told = answered.filter((r) => r.user_id !== me && (!roster.has(r.user_id) || r.guest_names?.length));   // a host is told about the guest
  const guests = answered.flatMap((r) => { const g = (r.guest_names || []).map((x) => x.trim() || "a guest"); return g.length ? [`${r.user_id === me ? "your" : `${first(nameOf(r.user_id))}'s`} guest${g.length > 1 ? "s" : ""} ${list(g)}`] : []; });
  const names = short(off.map((r) => (r.user_id === me ? "you" : nameOf(r.user_id)))), who = [...names, ...short(guests)];
  const taken = who.length ? ` ${who.length > 1 && guests.length === 1 ? `${list(names)}, and ${guests[0]},` : list(who)} will be taken off.` : "";
  const tell = told.length ? ` ${told.length > 3 ? "They" : list(told.map((r) => first(nameOf(r.user_id))))} will be told.` : "";
  return { title: "Make this a Ryder Cup tee time?", message: `Only the Cup's players will see it and can sign up.${taken.replace(/^ (\w)/, (_, c: string) => ` ${c.toUpperCase()}`)}${tell}`, confirmLabel: "Make it a Ryder Cup tee time", cancelLabel: "Cancel" };
}

/** Reads who is signed up now and builds the question. Throws when it can't be read: nobody is taken off without being named. */
export async function readCupTeeTimeQuestion(supabase: ReturnType<typeof createClient>, p: { teeTimeId: string; cupId: string; groupId: string; me: string }): Promise<ConfirmOptions> {
  const [rsvps, roster, members] = await Promise.all([
    must(supabase.from("tee_time_rsvps").select("id, user_id, choice, guest_names, signup_order").eq("tee_time_id", p.teeTimeId)),   // bounded: one tee time's answers
    must(supabase.from("competition_players").select("user_id").eq("competition_id", p.cupId)),   // bounded: one Cup's players
    must(rpcAll<{ id: string; display_name: string | null }>(supabase, "group_roster", { p_group: p.groupId }, "id")),
  ]);
  const names = new Map((members || []).map((m) => [m.id, m.display_name || "a member"]));
  return cupTeeTimeQuestion((rsvps || []) as FieldRsvp[], new Set(((roster || []) as { user_id: string }[]).map((r) => r.user_id)), (id) => names.get(id) || "a member", p.me);
}
