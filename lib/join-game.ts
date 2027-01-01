import { courseHandicap } from "@/lib/golf";
import { hit, quiet } from "@/lib/db-read";
import { refTee } from "@/lib/game-utils";
import { hasCourseHandicap } from "@/lib/game-shape";

type Joined = { id: string; created_by?: string | null; course_par?: number | null };

/** 212.221: somebody who joined with a code gets the game's tee and the handicap BNN already has for him. Both wait until he is in
 *  the game: the access rules hide its players from anyone who isn't, and his own handicap and tee are his to set while he has none
 *  (guard_player_row_by_non_organizer, "Complete your setup"). He was asked to type a handicap BNN knew, and without it scored off 0.
 *  When something can't be read or saved he still has no handicap, and the game asks him for it, as before. */
export async function bringMyHandicap(db: any, game: Joined, userId: string): Promise<boolean> {
  const mine = await quiet<any>(db.from("profiles").select("handicap_index").eq("id", userId).maybeSingle(), "the game asks for a handicap instead");
  // bounded: one game's players
  const rows = ((await quiet<any>(db.from("game_players").select("id,user_id,handicap_index,rating,slope,tee_name,course_handicap,course_handicap_source").eq("game_id", game.id), "the game asks for a handicap instead"))?.data ?? []) as any[];
  const me = rows.find((r) => r.user_id === userId);
  if (!me || hasCourseHandicap(me, game.course_par ?? null)) return false;
  // the organizer's tee first: he set the course and the tee when he made the game
  const tee = refTee([...rows].sort((a, b) => Number(b.user_id === game.created_by) - Number(a.user_id === game.created_by)) as never);
  const index = (mine?.data?.handicap_index ?? null) as number | null;
  if (index == null && tee.rating == null) return false;
  const ch = index != null && tee.slope != null && tee.rating != null && game.course_par != null ? courseHandicap(index, tee.slope, tee.rating, game.course_par) : null;
  const saved = await quiet<any>(hit(db.from("game_players").update({ handicap_index: index, ...tee, course_handicap: ch }, { count: "exact" }).eq("id", me.id)), "the game asks for a handicap instead");
  return !!saved && !saved.error && ch != null;
}
