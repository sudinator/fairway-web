-- assert-singles-double-up.sql — 0263 (212.191): singles with uneven sides — one player of the smaller side may play two
-- matches; nobody else twice; not in other formats; not on the bigger side.
begin;
insert into auth.users(id, email)
select ('26400000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'd' || i || '@t.test' from generate_series(0, 5) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like 'd%@t.test';
insert into public.groups(id, name, created_by) values ('26400000-0000-0000-0000-00000000c1b0', 'Trip Club', '26400000-0000-0000-0000-000000000000');
insert into public.group_members(group_id, user_id, email, role, status)
select '26400000-0000-0000-0000-00000000c1b0', id, email, case when email = 'd0@t.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'd%@t.test';
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('26400000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
do $$
declare org uuid := pg_temp.u(0); club uuid := '26400000-0000-0000-0000-00000000c1b0'; cup uuid; s uuid; s2 uuid; plan jsonb;
begin
  perform pg_temp.as_user(org);
  -- Red: d1, d2, d3 (three); Blue: d4, d5 (two)
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue',
    jsonb_build_array(jsonb_build_object('user_id', pg_temp.u(1), 'team_key', 'A', 'display_name', 'D1'), jsonb_build_object('user_id', pg_temp.u(2), 'team_key', 'A', 'display_name', 'D2'),
                      jsonb_build_object('user_id', pg_temp.u(3), 'team_key', 'A', 'display_name', 'D3'), jsonb_build_object('user_id', pg_temp.u(4), 'team_key', 'B', 'display_name', 'D4'),
                      jsonb_build_object('user_id', pg_temp.u(5), 'team_key', 'B', 'display_name', 'D5')));
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R1', 'match', 1, date '2027-01-15', 3) returning id into s;
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R2', 'fourball', 2, date '2027-01-16', 1) returning id into s2;
  -- Red (the bigger side) places three; Blue (smaller) places d4 twice and d5 once → three matches, nobody sits out
  perform public.set_session_pairings(s, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(1))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(2))), jsonb_build_object('n', 3, 'ids', jsonb_build_array(pg_temp.u(3)))));
  plan := public.set_session_pairings(s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(4))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(5))), jsonb_build_object('n', 3, 'ids', jsonb_build_array(pg_temp.u(4)))));
  if jsonb_array_length(plan) <> 3 or plan -> 2 -> 'b' <> jsonb_build_array(pg_temp.u(4)) then raise exception 'FAIL: the double-up was not stored: %', plan; end if;
  -- the bigger side can't double; two players can't both double; three matches for one player is too many
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(1))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(1)))))) then raise exception 'FAIL: a bigger-side player doubled up'; end if;
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(4))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(5))), jsonb_build_object('n', 3, 'ids', jsonb_build_array(pg_temp.u(4))), jsonb_build_object('n', 4, 'ids', jsonb_build_array(pg_temp.u(5)))))) then raise exception 'FAIL: two players doubled up'; end if;
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(4))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(4))), jsonb_build_object('n', 3, 'ids', jsonb_build_array(pg_temp.u(4)))))) then raise exception 'FAIL: one player in three matches'; end if;
  -- four-ball: still refused
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s2, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(pg_temp.u(4), pg_temp.u(5))), jsonb_build_object('n', 2, 'ids', jsonb_build_array(pg_temp.u(4)))))) then raise exception 'FAIL: a four-ball player was placed twice'; end if;
  raise notice 'PASS: singles double-up — one smaller-side player in two matches; bigger side, two players, three matches and other formats refused';
end $$;
rollback;
