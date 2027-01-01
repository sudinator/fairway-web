/** 212.199 (owner, Dec 27): "the cup is now final" — told to everyone on the Cup's roster, with the score and their own record.
 * Server only (the service role): the result is worked out here from the database, never sent by a phone, and
 * announce_cup_final (0265) tells it once per result, so calling this again is harmless. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Competition } from "@/lib/competition";
import { loadCups } from "@/lib/cup-load";
import { cupReport, cupScoreLine, cupState, yourRecord, type CupRosterPlayer } from "@/lib/cup-report";

export type CupNotice = { user_id: string; group_id: string; type: "cup_final"; message: string; link: string; detail: string | null };
export function cupNotices(c: Competition, sessions: Parameters<typeof cupState>[1], roster: CupRosterPlayer[], kind: "final" | "updated"): CupNotice[] {
  const st = cupState(c, sessions), r = cupReport(sessions, roster), top = r.top.map((x) => x.name).join(", ");
  const lead = kind === "final" ? `${c.name} is final: ${cupScoreLine(c, st)}.` : `${c.name} result updated: ${cupScoreLine(c, st)}.`;
  return roster.map((p) => ({ user_id: p.user_id, group_id: c.group_id, type: "cup_final" as const, message: [lead, yourRecord(r.players.find((x) => x.userId === p.user_id)), "Tap to see the results."].filter(Boolean).join(" "),
    link: `/?cup=${c.id}&club=${c.group_id}`, detail: top ? `Top scorer: ${top}` : null }));
}
export async function announceCupFinal(admin: SupabaseClient, cupId: string): Promise<string> {
  const { data: c, error: e0 } = await admin.from("competitions").select("*").eq("id", cupId).maybeSingle();
  if (e0) throw new Error("Couldn't read the Cup.");
  if (!c || c.status !== "complete") return "not_final";
  const sessions = (await loadCups(admin, [cupId])).get(cupId) ?? [], st = cupState(c as Competition, sessions);
  if (st.state !== "final") return "not_final";
  // bounded: one Cup's roster
  const { data: roster, error } = await admin.from("competition_players").select("user_id, display_name, team_key").eq("competition_id", cupId);
  if (error || !roster) throw new Error("Couldn't read the Cup's players.");
  const { data, error: e2 } = await admin.rpc("announce_cup_final", { p_cup: cupId, p_signature: `${st.a}:${st.b}`, p_final: cupNotices(c as Competition, sessions, roster as CupRosterPlayer[], "final"), p_updated: cupNotices(c as Competition, sessions, roster as CupRosterPlayer[], "updated") });
  if (e2) throw new Error("Couldn't announce the Cup.");
  return String(data);
}
