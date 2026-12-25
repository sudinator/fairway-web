// Load a club's members' rounds for a year, with their holes (212.169) — for the club's year story. Works with the
// server's client (publishing) and, because admins read all rounds and holes, the admin preview.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll, fetchAllIn } from "@/lib/fetch-all";
import type { YearRoundRow, YearHoleRow } from "@/lib/club-year-rounds";

export async function loadClubRounds(db: SupabaseClient, groupId: string, year: number): Promise<{ rounds: YearRoundRow[]; holes: YearHoleRow[] }> {
  // members of the club (anyone not removed — the Rounds tab's rule) who share their rounds with the club
  const members = await fetchAll<{ user_id: string | null }>((from, to) => db.from("group_members").select("user_id").eq("group_id", groupId).neq("status", "removed").order("id").range(from, to));
  const ids = [...new Set(members.flatMap((m) => (m.user_id ? [m.user_id] : [])))];
  if (ids.length === 0) return { rounds: [], holes: [] };
  const profiles: { id: string; display_name: string | null; share_rounds_with_club: boolean | null }[] = [];
  for (let i = 0; i < ids.length; i += 100) profiles.push(...await fetchAll<{ id: string; display_name: string | null; share_rounds_with_club: boolean | null }>((from, to) =>
    db.from("profiles").select("id,display_name,share_rounds_with_club").in("id", ids.slice(i, i + 100)).order("id").range(from, to)));
  const sharing = profiles.filter((p) => p.share_rounds_with_club !== false);
  const names = new Map(sharing.map((p) => [p.id, p.display_name?.trim() || "A member"]));
  const rounds: YearRoundRow[] = [];
  for (let i = 0; i < sharing.length; i += 100) {
    const rows = await fetchAll<Omit<YearRoundRow, "display_name">>((from, to) => db.from("rounds").select("id,user_id,played_at,course,course_handicap,game_id,group_id")
      .in("user_id", sharing.slice(i, i + 100).map((p) => p.id)).eq("status", "final").is("deleted_at", null)
      .gte("played_at", `${year}-01-01T00:00:00Z`).lt("played_at", `${year + 1}-01-01T00:00:00Z`).order("id").range(from, to));   // the UTC calendar year, whatever the session zone (0238)
    rounds.push(...rows.map((r) => ({ ...r, display_name: names.get(r.user_id) || "A member" })));
  }
  // 212.172 (owner, Dec 25): a round counts for THIS club only if it was played in one of this club's games, or is a solo
  // round filed under this club — a member's rounds in another club's games are that club's story, not this one's
  const clubGames = new Set((await fetchAll<{ id: string }>((from, to) => db.from("games").select("id").eq("group_id", groupId).order("id").range(from, to))).map((g) => g.id));
  const mine = rounds.filter((r) => (r.game_id ? clubGames.has(r.game_id) : r.group_id === groupId));
  const holes = await fetchAllIn<YearHoleRow>(db, "holes", "round_id", mine.map((r) => r.id));
  return { rounds: mine, holes };
}
