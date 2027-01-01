-- 0270 (212.212; owner, Dec 30: "we need to capitalize the c in colosseum. check if there is any other inconsistency like this"): the bell's line
-- about a game you were added to printed the format as the database keeps it ("stableford", "fourball", "alt shot"). It now has the names the
-- app uses (lib/game-create gameTypeLabel). Only that wording changes; the rest is 0219's. Notices already sent stay as they are.
-- AUTHORIZATION: game_added_note stays an internal helper, not callable by anon or authenticated. No table grants change.
-- TESTS: ci/assert-create-game-announce.sql. Idempotent; safe to re-run.
create or replace function public.game_added_note(p_game uuid, p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g record; p record; v_self boolean;
begin
  select id, name, course, game_type, code, created_by, group_id, created_at into g from games where id = p_game;
  select user_id, tee_name, course_handicap into p from game_players where id = p_player and game_id = p_game;
  if g.id is null or p.user_id is null then return null; end if;
  v_self := g.created_by is not null and p.user_id = g.created_by;
  return jsonb_build_object(
    'message', case when v_self
               then 'You set up "' || coalesce(g.name, 'a game') || '". Tap to open the game.'
               else public.person_label(g.created_by) || ' added you to "' || coalesce(g.name, 'a game') || '". Tap to open the game.' end,
    'group_id', g.group_id,
    'link', case when g.code is not null then '/?game=' || g.code else '/?tab=games' end,
    'detail', coalesce(g.course, '') ||
          case when g.course is not null then ' · ' else '' end ||
          'set up ' || to_char(g.created_at at time zone 'America/New_York', 'Dy Mon FMDD') ||
          ' · ' || case g.game_type when 'stableford' then 'Stableford' when 'stroke' then 'Stroke Play' when 'match' then 'Match Play' when 'fourball' then 'Four-Ball'
            when 'alt_shot' then 'Alternate Shot' when 'trifecta' then 'Trifecta' when 'scramble' then 'Scramble' when 'colosseum' then 'Colosseum'
            when 'lowdown' then 'Lowdown' when 'skins' then 'Skins' else 'Game' end ||
          case when g.code is not null then ' · code ' || g.code else '' end ||
          case when p.tee_name is not null then ' · you play the ' || p.tee_name || ' tees' else '' end ||
          case when p.course_handicap is not null then ' (CH ' || p.course_handicap || ')' else '' end);
end $$;
revoke all on function public.game_added_note(uuid, uuid) from public, anon, authenticated;

select public.record_migration('0270_format_names_in_notices');
