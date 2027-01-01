-- assert-waitlist.sql — 0267 (212.206): one answer to who is playing and who is waiting on a tee time, and everything on the
-- server that follows it: pairings, confirming, plays along, the captain, reminders, the public pages.
begin;
insert into auth.users(id, email) select ('26700000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'w' || i || '@t.test' from generate_series(0, 11) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, upper(split_part(email, '@', 1)), 'active', false from auth.users where email like 'w%@t.test';
insert into public.groups(id, name, created_by) values ('26700000-0000-0000-0000-00000000c1b0', 'Trip Club', '26700000-0000-0000-0000-000000000000');
insert into public.group_members(group_id, user_id, email, role, status)
select '26700000-0000-0000-0000-00000000c1b0', id, email, case when email = 'w0@t.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'w%@t.test';
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.said(q text) returns text language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('26700000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
create or replace function pg_temp.one(variadic i int[]) returns jsonb language sql immutable as $$   -- singles: match n = player i[n]
  select jsonb_agg(jsonb_build_object('n', n, 'ids', jsonb_build_array(pg_temp.u(i[n])))) from generate_series(1, array_length(i, 1)) n $$;
create or replace function pg_temp.fld(t uuid) returns text language sql as $$   -- "1,2,3 | 4#1,5#2"
  select coalesce(string_agg(right(f.user_id::text, 2)::int::text, ',' order by f.place) filter (where not f.waitlisted), '') || ' | ' || coalesce(string_agg(right(f.user_id::text, 2)::int || '#' || f.wait_no, ',' order by f.place) filter (where f.waitlisted), '') from public.tee_time_field(t) f $$;
do $$
declare org uuid := pg_temp.u(0); club uuid := '26700000-0000-0000-0000-00000000c1b0'; cup uuid; s uuid; t uuid; roster jsonb; got text; p jsonb; gid uuid := '26703000-0000-0000-0000-000000000001'; k int; today date := (now() at time zone 'America/New_York')::date; c record;
begin
  perform pg_temp.as_user(org);
  select jsonb_agg(jsonb_build_object('user_id', pg_temp.u(i), 'team_key', case when i % 2 = 1 then 'A' else 'B' end, 'display_name', 'W' || i)) into roster from generate_series(1, 10) i;   -- odd = Red
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', today, 'Red', 'Blue', roster);
  update public.competition_players set is_captain = true where competition_id = cup and user_id in (pg_temp.u(1), pg_temp.u(2));
  insert into public.tee_times(group_id, created_by, title, course, play_date, tee_off_times, max_spots, competition_id) values (club, org, 'Day 1', 'Oak', today, array['8:00', ' ', '8:10'], 8, cup) returning id into t;
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count, tee_time_id) values (cup, 'R1', 'match', 1, today, 4, t) returning id into s;
  for k in 1..10 loop perform pg_temp.as_user(pg_temp.u(k)); perform public.upsert_tee_time_rsvp(t, pg_temp.u(k), 'in', '{}'); end loop;
  perform pg_temp.as_maintenance();
  got := pg_temp.fld(t); if got is distinct from '1,2,3,4,5,6,7,8 | 9#1,10#2' then raise exception 'FAIL: 10 in, 8 spots: %', got; end if;
  -- a guest tips the last one over; no limit = everyone; the limit lowered; a drop-out moves the next one up; an unanswered guest list
  -- 212.217: a Cup tee time takes no guests now; ones from before 0274 still hold a spot, so they are put there without the rule
  alter table public.tee_time_rsvps disable trigger cup_tee_time_guests;
  update public.tee_time_rsvps set guest_names = array['Bob'] where tee_time_id = t and user_id = pg_temp.u(3); got := pg_temp.fld(t); if got is distinct from '1,2,3,4,5,6,7 | 8#1,9#2,10#3' then raise exception 'FAIL: a guest takes a spot: %', got; end if;
  update public.tee_time_rsvps set guest_names = array['Bob','Cy'] where tee_time_id = t and user_id = pg_temp.u(8); update public.tee_time_rsvps set guest_names = '{}' where tee_time_id = t and user_id = pg_temp.u(3);
  got := pg_temp.fld(t); if got is distinct from '1,2,3,4,5,6,7 | 8#1,9#2,10#3' then raise exception 'FAIL: nobody jumps past somebody waiting with guests: %', got; end if;
  update public.tee_time_rsvps set guest_names = '{}' where tee_time_id = t; alter table public.tee_time_rsvps enable trigger cup_tee_time_guests;
  update public.tee_times set max_spots = null where id = t; got := pg_temp.fld(t); if got is distinct from '1,2,3,4,5,6,7,8,9,10 | ' then raise exception 'FAIL: no limit: %', got; end if;
  update public.tee_times set max_spots = 8 where id = t;
  update public.tee_time_rsvps set choice = 'out' where tee_time_id = t and user_id = pg_temp.u(2); got := pg_temp.fld(t); if got is distinct from '1,3,4,5,6,7,8,9 | 10#1' then raise exception 'FAIL: a drop-out moves the next one up: %', got; end if;
  update public.tee_time_rsvps set choice = 'in' where tee_time_id = t and user_id = pg_temp.u(2);
  if has_function_privilege('authenticated', 'public.tee_time_field(uuid)', 'execute') or has_function_privilege('anon', 'public.tee_time_field(uuid)', 'execute') then raise exception 'FAIL: tee_time_field is callable from outside'; end if;

  -- Red's captain can't pair 9, who waits; nor mark them as playing along
  perform pg_temp.as_user(pg_temp.u(1));
  got := pg_temp.said(format('select public.set_session_pairings(%L, ''A'', %L)', s, pg_temp.one(1, 3, 5, 9))); if got is null or got not like '%on the waitlist%' then raise exception 'FAIL: somebody waiting was paired: %', got; end if;
  got := pg_temp.said(format('select public.set_session_play_along(%L, array[%L]::uuid[])', s, pg_temp.u(9))); if got is null or got not like '%on the waitlist%' then raise exception 'FAIL: somebody waiting plays along: %', got; end if;
  perform public.set_session_pairings(s, 'A', pg_temp.one(1, 3, 5, 7)); perform public.confirm_session_pairings(s, 'A', true);
  -- the limit falls to 6: 7 is waiting but still in match 4 — kept, told, not confirmable; the side's other matches can be edited
  perform pg_temp.as_maintenance(); update public.tee_times set max_spots = 6 where id = t; perform pg_temp.as_user(pg_temp.u(1));
  got := pg_temp.said(format('select public.set_session_pairings(%L, ''A'', %L)', s, pg_temp.one(3, 1, 5, 7))); if got is distinct from 'BNN_ALLOWED' then raise exception 'FAIL: the other matches could not be edited: %', got; end if;
  perform public.set_session_pairings(s, 'A', pg_temp.one(3, 1, 5, 7));
  got := pg_temp.said(format('select public.confirm_session_pairings(%L, ''A'', true)', s)); if got is null or got not like '%on the waitlist but in a match%' then raise exception 'FAIL: confirmed with somebody waiting: %', got; end if;
  perform public.confirm_session_pairings(s, 'A', false);   -- taking a confirmation back always works
  perform public.set_session_pairings(s, 'A', pg_temp.one(3, 1, 5)); perform public.confirm_session_pairings(s, 'A', true);

  -- the captain of the tee time
  perform pg_temp.as_user(org);
  got := pg_temp.said(format('select public.set_tee_time_captain(%L, %L)', t, pg_temp.u(9))); if got is null or got not like '%can''t be on the waitlist%' then raise exception 'FAIL: the captain is waiting: %', got; end if;
  perform public.set_tee_time_captain(t, pg_temp.u(3)); perform public.set_tee_time_captain(t, null);

  -- the reminder on the day: six playing, the seventh told their place
  perform pg_temp.as_maintenance(); update public.tee_times set max_spots = 8 where id = t; delete from public.notifications where user_id in (select id from auth.users where email like 'w%@t.test');
  perform public.send_tee_reminders();
  select * into c from public.notifications where user_id = pg_temp.u(1) and type = 'tee_reminder'; if c.message is distinct from 'Tee time today: Oak at 8:00, 8:10 — 8 playing.' or c.detail like '%W9%' or c.detail not like '%W8%' then raise exception 'FAIL: the reminder counts the waitlist: % / %', c.message, c.detail; end if;
  select * into c from public.notifications where user_id = pg_temp.u(10) and type = 'tee_reminder'; if c.message is null or c.message not like 'You''re #2 on the waitlist for today''s tee time: Oak at %' then raise exception 'FAIL: somebody waiting was reminded as playing: %', c.message; end if;
  select * into c from public.notifications where user_id = pg_temp.u(0) and type = 'tee_reminder'; if found then raise exception 'FAIL: reminded somebody who never answered'; end if;

  -- the public Cup page: who is playing, and how many wait
  update public.competitions set share_token = 'waitlist-token-0123456789' where id = cup; p := public.get_live_competition('waitlist-token-0123456789') -> 'sessions' -> 0;
  if jsonb_array_length(p -> 'field') <> 8 or (p ->> 'waitlisted')::int <> 2 then raise exception 'FAIL: the public Cup page: % / %', p -> 'field', p -> 'waitlisted'; end if;

  -- the public scorecard's groups and the line-up's times
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, created_by, share_token, team_score_mode)
  values (gid, '267001', 'G', 'C', club, 'stroke', 'active', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, org, 'live-token-0123456789abc', 'aggregate');
  insert into public.game_players(game_id, user_id, display_name, tee_group, scores) select gid, pg_temp.u(i), 'W' || i, (i + 1) / 2, '[]'::jsonb from generate_series(1, 4) i;
  update public.tee_times set game_id = gid where id = t;
  p := public.get_live_scorecard('live-token-0123456789abc'); if jsonb_array_length(p -> 'groups') <> 2 or p -> 'groups' -> 0 ->> 'last_score_at' is not null or p ->> 'as_of' is null then raise exception 'FAIL: groups before a score: %', p -> 'groups'; end if;
  update public.game_players set scores = '[4]'::jsonb where game_id = gid and user_id = pg_temp.u(1);
  update public.game_players set putts = '[2]'::jsonb where game_id = gid and user_id = pg_temp.u(3);
  p := public.get_live_scorecard('live-token-0123456789abc'); if p -> 'groups' -> 0 ->> 'last_score_at' is null or p -> 'groups' -> 1 ->> 'last_score_at' is not null then raise exception 'FAIL: only the group that scored: %', p -> 'groups'; end if;
  p := public.get_live_lineup('live-token-0123456789abc'); if p -> 'tee_off_times' <> '["8:00", "8:10"]'::jsonb or p ->> 'team_score_mode' <> 'aggregate' then raise exception 'FAIL: the line-up: % %', p -> 'tee_off_times', p -> 'team_score_mode'; end if;
  update public.game_players set scores = '[]'::jsonb where game_id = gid; update public.games set scores_reset_at = clock_timestamp() where id = gid;
  p := public.get_live_scorecard('live-token-0123456789abc'); if p -> 'groups' -> 0 ->> 'last_score_at' is not null then raise exception 'FAIL: scores were reset, but the last one is still shown: %', p -> 'groups'; end if;
  -- one ball a side: the side's rows count for the group its players are in
  update public.games set game_type = 'alt_shot', teams = '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]', foursomes = jsonb_build_array(jsonb_build_object('id', 'f1', 'name', 'M1', 'a', jsonb_build_array(pg_temp.u(3)), 'b', jsonb_build_array(pg_temp.u(4)))) where id = gid;
  insert into public.game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes) values (gid, 'f1', 'a', 0, 4);
  p := public.get_live_scorecard('live-token-0123456789abc'); if p -> 'groups' -> 1 ->> 'last_score_at' is null then raise exception 'FAIL: a side''s score counts for its group: %', p -> 'groups'; end if;
  raise notice 'waitlist and public details (0267): PASS';
end $$;
rollback;
