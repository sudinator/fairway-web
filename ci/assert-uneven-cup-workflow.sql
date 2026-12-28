-- assert-uneven-cup-workflow.sql — 212.190 (owner, Dec 27): the Ryder Cup with UNEVEN sides, followed all the way through
-- on the database: a 5 v 4 trifecta (the owner's case). Roster → session (no tee time: who is in this round) → the captains'
-- plan with the fifth Red playing along → create_game_complete with the rider on a card of his own → the session link (the
-- validate trigger accepts a plays-along row) → the planned count follows (9 → 6, logged) → scores → the game complete →
-- the session final and the tee-less session's plan frozen. The app-side chain is lib/uneven-cup-workflow.test.tsx.
begin;
insert into auth.users(id, email)
select ('26300000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'u' || i || '@t.test' from generate_series(0, 9) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like 'u%@t.test';
insert into public.groups(id, name, created_by) values ('26300000-0000-0000-0000-00000000c1b0', 'Trip Club', '26300000-0000-0000-0000-000000000000');
insert into public.group_members(group_id, user_id, email, role, status)
select '26300000-0000-0000-0000-00000000c1b0', id, email, case when email = 'u0@t.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'u%@t.test';

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('26300000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;

do $$
declare org uuid := pg_temp.u(0); club uuid := '26300000-0000-0000-0000-00000000c1b0'; cup uuid; s uuid; gid uuid := '26303000-0000-0000-0000-000000000001';
        holes jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i);
        roster jsonb; pl jsonb; teams jsonb; groups jsonb; fours jsonb; plan record; n int; ev record; rider uuid := pg_temp.u(5); i int;
begin
  -- Red: u1..u5 (five), Blue: u6..u9 (four); org (u0) runs the Cup and is not on the roster
  perform pg_temp.as_user(org);
  select jsonb_agg(jsonb_build_object('user_id', pg_temp.u(k), 'team_key', case when k <= 5 then 'A' else 'B' end, 'display_name', 'U' || k)) into roster from generate_series(1, 9) k;
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue', roster);
  update public.competition_players set is_captain = true where competition_id = cup and user_id in (pg_temp.u(1), pg_temp.u(6));
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R3', 'trifecta', 3, date '2027-01-17', 9) returning id into s;

  -- 1. the captains' plan: Red's captain places four, marks the fifth as playing along; Blue's captain places four
  perform pg_temp.as_user(pg_temp.u(1));
  perform public.set_session_pairings(s, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(1), pg_temp.u(2))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(3), pg_temp.u(4)))));
  perform public.set_session_play_along(s, array[rider]);
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'A', jsonb_build_array(jsonb_build_object('n', 3, 'ids', jsonb_build_array(rider))))) then raise exception 'FAIL: a plays-along player was placed in a match'; end if;
  perform pg_temp.as_user(pg_temp.u(6));
  perform public.set_session_pairings(s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(6), pg_temp.u(7))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(8), pg_temp.u(9)))));
  perform public.confirm_session_pairings(s, 'B'); perform pg_temp.as_user(pg_temp.u(1)); perform public.confirm_session_pairings(s, 'A');
  select * into plan from public.competition_session_pairings where session_id = s;
  if plan.a_confirmed_at is null or plan.b_confirmed_at is null or plan.play_along <> jsonb_build_array(rider) then raise exception 'FAIL: plan not as set: %', plan; end if;

  -- 2. Create Game: nine rows (the rider with plays_along, on his own card: group 3), two foursomes, team from the Cup
  perform pg_temp.as_user(org);
  select jsonb_agg(jsonb_build_object('id', ('26302000-0000-0000-0000-0000000000' || lpad(k::text, 2, '0'))::uuid, 'user_id', pg_temp.u(k), 'display_name', 'U' || k, 'tee_name', 'Blue', 'course_handicap', 10,
           'plays_along', k = 5)) into pl from generate_series(1, 9) k;
  select jsonb_agg(jsonb_build_object('player', ('26302000-0000-0000-0000-0000000000' || lpad(k::text, 2, '0'))::uuid, 'team', case when k <= 5 then 'A' else 'B' end)) into teams from generate_series(1, 9) k;
  select jsonb_agg(jsonb_build_object('player', ('26302000-0000-0000-0000-0000000000' || lpad(k::text, 2, '0'))::uuid, 'group', case when k in (1, 2, 6, 7) then 1 when k in (3, 4, 8, 9) then 2 else 3 end)) into groups from generate_series(1, 9) k;
  fours := jsonb_build_array(
    jsonb_build_object('id', 'g1', 'name', 'Group 1', 'a', jsonb_build_array(pg_temp.u(1), pg_temp.u(2)), 'b', jsonb_build_array(pg_temp.u(6), pg_temp.u(7))),
    jsonb_build_object('id', 'g2', 'name', 'Group 2', 'a', jsonb_build_array(pg_temp.u(3), pg_temp.u(4)), 'b', jsonb_build_array(pg_temp.u(8), pg_temp.u(9))));
  perform public.create_game_complete(
    jsonb_build_object('id', gid, 'code', '263001', 'name', 'Trip Cup · R3', 'course', 'Streamsong Red', 'holes_meta', holes, 'game_type', 'trifecta', 'group_id', club,
                       'teams', '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb, 'foursomes', fours, 'allowance_pct', 85, 'course_par', 72),
    pl, teams, groups, fours, false);
  perform pg_temp.as_maintenance();
  select count(*) into n from public.game_players where game_id = gid; if n <> 9 then raise exception 'FAIL: expected 9 player rows, got %', n; end if;
  select count(*) into n from public.game_players where game_id = gid and plays_along; if n <> 1 then raise exception 'FAIL: expected one plays-along row, got %', n; end if;
  select tee_group into n from public.game_players where game_id = gid and user_id = rider; if n <> 3 then raise exception 'FAIL: the rider has no card of his own (group %)', n; end if;
  perform pg_temp.as_user(org);
  -- 3. the session link: the validate trigger accepts a plays-along row (on the roster, on his side); the plan is frozen
  update public.competition_sessions set game_id = gid where id = s and game_id is null;
  select game_id into plan from public.competition_sessions where id = s; if plan.game_id is distinct from gid then raise exception 'FAIL: session not linked'; end if;
  if pg_temp.allowed(format('select public.set_session_play_along(%L, %L)', s, array[rider])) then raise exception 'FAIL: the plan changed after the game exists'; end if;
  -- 4. the count followed the captains' confirmed matchups (0266): two foursomes = 6 trifecta matches, 9 → 6, logged once
  perform public.set_session_actual_matches(s, 6, 'U5 plays along');
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 6 then raise exception 'FAIL: planned count not 6: %', n; end if;
  select * into ev from public.competition_schedule_events where session_id = s and action = 'matches_adjusted';
  if ev.old_count <> 9 or ev.new_count <> 6 or ev.reason <> 'Matchups changed' then raise exception 'FAIL: the log line: %', ev; end if;
  -- 5. the round: everyone scores, the rider too (his card is his own); the game completes; the session is final
  perform pg_temp.as_maintenance();
  update public.game_players gp set scores = (select jsonb_agg(v) from (select case when gp.user_id = rider then 1 when gp.user_id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(3), pg_temp.u(4)) then 4 else 5 end as v from generate_series(1, 18)) x) where gp.game_id = gid;
  update public.games set status = 'ended', ended_at = now() where id = gid;
  perform pg_temp.as_user(org);
  if pg_temp.allowed(format('update public.competition_sessions set points_per_match = 2 where id = %L', s)) then raise exception 'FAIL: the final session was edited'; end if;
  if pg_temp.allowed(format('select public.set_session_actual_matches(%L, 5, %L)', s, 'x')) then raise exception 'FAIL: the final session''s count changed'; end if;
  perform pg_temp.as_maintenance();
  select count(*) into n from public.game_players where game_id = gid and plays_along and jsonb_array_length(scores) = 18; if n <> 1 then raise exception 'FAIL: the rider''s card did not take scores (%)', (select scores from public.game_players where game_id = gid and plays_along); end if;
  raise notice 'PASS: uneven Cup workflow on the database — 5 v 4 trifecta: plan with a rider, game with his own card, link, count 9 → 6 logged, scored, final';
end $$;
rollback;
