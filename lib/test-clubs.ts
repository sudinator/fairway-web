/**
 * 212.70 (owner, Oct 29): "exclude all matches played by the app testing group — that is literally meant for testing
 * only, all stats in that club must be excluded like they don't exist." Test clubs (groups.is_test, release 106) never
 * post rounds — enforced since 0251 (212.157) by a trigger on the rounds table itself, after 0109..0250 had silently
 * lost the posting function's guard and test rounds reached the Rounds list and the BNN index — so everything built
 * on the Rounds table leaves them out. Anything built on the GAMES themselves must drop them here: head-to-head
 * records, Season Wrapped, and whatever comes next (personal bests, streaks). 212.158: ci/check_test_club_island.py
 * fails the build for a new cross-club reader without this filter; ci/assert-test-club-island.sql proves the database side.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/** The ids of every test club (readable by any signed-in member). */
export async function fetchTestClubIds(supabase: SupabaseClient): Promise<Set<string>> {
  // bounded: test clubs — a handful of rows, ever
  const { data, error } = await supabase.from("groups").select("id").eq("is_test", true);
  // 212.158: fail CLOSED. Returning an empty set on error would let every caller silently show test clubs;
  // callers decide what to do with a failure (the standout watch shows its error, the round-setup nag is skipped).
  if (error) throw error;
  return new Set((data ?? []).map((g: { id: string }) => g.id));
}

/** Drop every game that belongs to a test club. */
export function withoutTestClubs<T extends { group_id?: string | null }>(games: T[], testClubs: Set<string>): T[] {
  return testClubs.size ? games.filter((g) => !g.group_id || !testClubs.has(g.group_id)) : games;
}
