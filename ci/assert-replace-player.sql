-- assert-replace-player.sql — 0265 (212.199): replace a player before the round starts.
begin;
insert into auth.users(id, email) select ('26510000-0000-0000-0000-0000000000a' || i)::uuid, 'r' || i || '@t2651.test' from generate_series(0, 6) i;
insert into public.profiles(id, display_name, account_status, is_admin, handicap_index) select id, split_part(email, '@', 1), 'active', false, 10 from auth.users where email like '%@t2651.test' on conflict (id) do update set handicap_index = 10;
update public.profiles set handicap_index = 11.2 where id = '26510000-0000-0000-0000-0000000000a5';
insert into public.groups(id, name, created_by) values ('26510000-0000-0000-0000-00000000c1b0', 'Trip Club', '26510000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status) select '26510000-0000-0000-0000-00000000c1b0', id, email, case when email like 'r0@%' then 'admin' else 'member' end, 'active' from auth.users where email like '%@t2651.test';
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.refused(q text, why text) returns void language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then if sqlerrm = 'BNN_ALLOWED' or sqlerrm not like '%' || why || '%' then raise exception 'FAIL: % — got: %', why, sqlerrm; end if; end $$;
do $$
declare u uuid[] := array(select ('26510000-0000-0000-0000-0000000000a' || i)::uuid from generate_series(0, 6) i); club uuid := '26510000-0000-0000-0000-00000000c1b0';
        g uuid := '26513000-0000-0000-0000-000000000001'; cup uuid; s uuid; tt uuid; row1 uuid; p record; t text; call text := 'select public.replace_game_player(%L, %L, %L)';
begin
  -- Red: 0, 1 and spare 5; Blue: 2, 3 and spare 4; 6 is in the club but not in the Cup
  perform pg_temp.as_user(u[1]);
  cup := public.create_team_competition(club, 'Trip Cup', null, current_date, 'Red', 'Blue', (select jsonb_agg(jsonb_build_object('user_id', u[i + 1], 'team_key', case when i in (0, 1, 5) then 'A' else 'B' end)) from generate_series(0, 5) i));
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times, competition_id) values (club, u[1], 'Oak Hollow', current_date + 5, '{8:00,8:10}', cup) returning id into tt;
  perform public.upsert_tee_time_rsvp(tt, u[i + 1], 'in') from generate_series(0, 3) i; perform public.upsert_tee_time_rsvp(tt, u[6], 'maybe');
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, points_per_match, planned_match_count, tee_time_id) values (cup, 'Day 1', 'fourball', 1, current_date + 5, 1, 1, tt) returning id into s;
  perform pg_temp.as_maintenance();
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, created_by, teams, foursomes, players_notified_at)
  values (g, '265101', 'Day 1', 'Oak Hollow', club, 'fourball', 'in_progress', (select jsonb_agg(jsonb_build_object('n', x, 'par', 4, 'si', x)) from generate_series(1, 18) x), 72, u[1], '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]',
    jsonb_build_array(jsonb_build_object('id', 'f1', 'name', 'Match 1', 'a', jsonb_build_array(u[1], u[2]), 'b', jsonb_build_array(u[3], u[4]), 'a_first', u[2])), null);
  insert into public.game_players(game_id, user_id, display_name, team, tee_group, rating, slope, tee_name, handicap_index, course_handicap, course_handicap_source)
  select g, u[i + 1], 'r' || i, case when i < 2 then 'A' else 'B' end, 2, 71.4, 130, 'Blue', 12, 14, case when i = 1 then 'manual' else 'derived' end from generate_series(0, 3) i;
  update public.competition_sessions set game_id = g where id = s; update public.tee_times set game_id = g where id = tt; update public.games set players_notified_at = now() where id = g;
  select id into row1 from public.game_players where game_id = g and user_id = u[2]; delete from public.notifications;

  -- who, whom and when
  perform pg_temp.as_user(u[2]); perform pg_temp.refused(format(call, g, row1, u[6]), 'Only the organizer');
  perform pg_temp.as_user(u[1]); perform pg_temp.refused(format(call, g, row1, u[5]), 'same team'); perform pg_temp.refused(format(call, g, row1, u[7]), 'same team');
  perform pg_temp.refused(format(call, g, row1, u[1]), 'already in this game'); perform pg_temp.refused(format(call, g, row1, gen_random_uuid()), 'active member');

  perform public.replace_game_player(g, row1, u[6]); perform pg_temp.as_maintenance();
  select * into p from public.game_players where id = row1;
  if (p.user_id, p.display_name, p.team, p.tee_group::int, p.tee_name, p.handicap_index, p.course_handicap, p.course_handicap_source) is distinct from (u[6], 'r5', 'A', 2, 'Blue', 11.2, 12, 'derived') then raise exception 'FAIL: the row is %', to_jsonb(p); end if;
  select foursomes::text into t from public.games where id = g;
  if t like '%' || u[2] || '%' or (select foursomes -> 0 -> 'a' ->> 1 from public.games where id = g) is distinct from u[6]::text or (select foursomes -> 0 ->> 'a_first' from public.games where id = g) is distinct from u[6]::text then raise exception 'FAIL: the match still names the old player: %', t; end if;
  select string_agg(choice, ',' order by user_id) into t from public.tee_time_rsvps where tee_time_id = tt and user_id in (u[2], u[6]); if t is distinct from 'out,in' then raise exception 'FAIL: sign-ups %', t; end if;
  if (select signup_order from public.tee_time_rsvps where tee_time_id = tt and user_id = u[6]) is distinct from 2 then raise exception 'FAIL: the new player lost the place in the order'; end if;
  select string_agg(pr.display_name || ': ' || n.message, ' | ' order by pr.display_name) into t from public.notifications n join public.profiles pr on pr.id = n.user_id;
  if t is distinct from 'r1: r5 has taken your place in "Day 1". | r2: r5 replaces r1 in your match in "Day 1". | r3: r5 replaces r1 in your match in "Day 1". | r5: You''re in "Day 1", taking r1''s place.' then raise exception 'FAIL: told %', t; end if;
  if (select detail from public.notifications where user_id = u[6]) not like '%Group 2 · 8:10%' then raise exception 'FAIL: detail %', (select detail from public.notifications where user_id = u[6]); end if;

  -- a draft tells nobody; after the first score it is refused
  delete from public.notifications; update public.games set players_notified_at = null where id = g; perform pg_temp.as_user(u[1]); perform public.replace_game_player(g, row1, u[2]); perform pg_temp.as_maintenance();
  if exists (select 1 from public.notifications) then raise exception 'FAIL: a draft told people'; end if;
  update public.game_players set scores = '[4]' where game_id = g and user_id = u[3]; perform pg_temp.as_user(u[1]); perform pg_temp.refused(format(call, g, row1, u[6]), 'round has started');
  raise notice 'REPLACE_PLAYER_PASS';
end $$;
rollback;
