-- 0276_side_contest_entries_in_the_game.sql
-- 212.221. A side contest result is for somebody in the game. Whoever plays along or didn't turn up wins nothing (owner, Dec 29), side contests included,
-- but a result could still be logged for them, for a club member not in the game, and by an organizer who isn't playing for himself.
-- AUTHORIZATION: unchanged (a player for himself; a scorer or the organizer for others), and one check more: the person is in the game. Grants stay as they are.
-- TESTS: ci/assert-side-contest-field.sql
-- Safe to run again.
create or replace function public.log_contest_entry(p_contest uuid, p_hole integer, p_player uuid, p_guest uuid, p_player_name text, p_value numeric)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare gid uuid; new_id uuid; is_member boolean; is_scorer boolean; v_in boolean; v_name text := coalesce(nullif(btrim(p_player_name), ''), 'Player');
begin
  select game_id into gid from game_contests where id = p_contest;
  if gid is null then raise exception 'no such contest'; end if;
  if p_value is null then raise exception 'value required'; end if;

  select exists (select 1 from game_players gp where gp.game_id = gid and gp.user_id = auth.uid()) into is_member;
  select exists (select 1 from game_players gp where gp.game_id = gid and gp.user_id = auth.uid() and gp.is_marker = true) into is_scorer;

  -- self-entry (a member logging their own attempt) OR logging for others as organizer/scorer
  if p_player is not distinct from auth.uid() and p_guest is null then
    if not (is_member or public.is_game_organizer(gid)) then raise exception 'join the event to log your own attempt'; end if;
  else
    if not (public.is_game_organizer(gid) or is_scorer) then raise exception 'only a scorer or organizer can log for others'; end if;
  end if;

  -- a guest is known by name only (two guests may share one: either being in the game is enough)
  select exists (select 1 from game_players gp where gp.game_id = gid and not coalesce(gp.no_show, false) and not coalesce(gp.plays_along, false)
    and case when p_player is not null then gp.user_id = p_player else gp.user_id is null and coalesce(nullif(btrim(gp.display_name), ''), 'Player') = v_name end) into v_in;
  if not v_in then raise exception '% isn''t playing in this game, so can''t win a side contest.', v_name using errcode = 'P0001'; end if;

  insert into game_contest_entries(contest_id, hole, player_id, guest_id, player_name, value)
    values (p_contest, p_hole, p_player, p_guest, v_name, p_value)
    returning id into new_id;
  return new_id;
end $function$;
select public.record_migration('0276_side_contest_entries_in_the_game');
