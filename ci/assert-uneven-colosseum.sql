-- assert-uneven-colosseum.sql — 212.195 (owner, Dec 27): a 5 v 4 Ryder Cup COLOSSEUM on the database — created with no
-- pairings or foursomes, linked to its session, the session's matches following the field both ways (25 → 20, and
-- 16 → 20 while the schedule is open), and a LOCKED schedule growing only before the first score.
begin;
insert into auth.users(id, email)
select ('26500000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'u' || i || '@t.test' from generate_series(0, 9) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like 'u%@t.test';
insert into public.groups(id, name, created_by) values ('26500000-0000-0000-0000-00000000c1b0', 'Trip Club', '26500000-0000-0000-0000-000000000000');
insert into public.group_members(group_id, user_id, email, role, status)
select '26500000-0000-0000-0000-00000000c1b0', id, email, case when email = 'u0@t.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'u%@t.test';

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
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('26500000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;

do $$
declare org uuid := pg_temp.u(0); club uuid := '26500000-0000-0000-0000-00000000c1b0'; cup uuid; s uuid; gid uuid := '26503000-0000-0000-0000-000000000001'; n int; roster jsonb; pl jsonb; teams jsonb;
        holes jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i);
begin
  perform pg_temp.as_user(org);
  select jsonb_agg(jsonb_build_object('user_id', pg_temp.u(k), 'team_key', case when k <= 5 then 'A' else 'B' end, 'display_name', 'U' || k)) into roster from generate_series(1, 9) k;
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue', roster);
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, points_per_match, planned_match_count) values (cup, 'R1', 'colosseum', 1, date '2027-01-15', 0.25, 16) returning id into s;
  select jsonb_agg(jsonb_build_object('id', ('26502000-0000-0000-0000-0000000000' || lpad(k::text, 2, '0'))::uuid, 'user_id', pg_temp.u(k), 'display_name', 'U' || k, 'tee_name', 'Blue', 'course_handicap', 10, 'plays_along', false)),
         jsonb_agg(jsonb_build_object('player', ('26502000-0000-0000-0000-0000000000' || lpad(k::text, 2, '0'))::uuid, 'team', case when k <= 5 then 'A' else 'B' end)) into pl, teams from generate_series(1, 9) k;
  perform public.create_game_complete(jsonb_build_object('id', gid, 'code', '265001', 'name', 'Trip Cup · R1', 'course', 'Streamsong Red', 'holes_meta', holes, 'game_type', 'colosseum', 'group_id', club,
    'teams', '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb, 'allowance_pct', 100, 'course_par', 72), pl, teams, '[]'::jsonb, null, false);
  update public.competition_sessions set game_id = gid where id = s and game_id is null;
  if not exists (select 1 from public.competition_sessions where id = s and game_id = gid) then raise exception 'FAIL: the 5 v 4 Colosseum was not linked'; end if;
  -- the schedule is open: the session follows the bigger field, and a smaller one
  perform public.set_session_actual_matches(s, 20, '20 matches made from the field');
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 20 then raise exception 'FAIL: 16 did not become 20: %', n; end if;
  -- locked: it may grow until the first score, then not (0266)
  perform public.lock_competition_schedule(cup);
  if not pg_temp.allowed(format('select public.set_session_actual_matches(%L, 25, %L)', s, 'x')) then raise exception 'FAIL: a locked schedule refused to grow before the first score'; end if;
  perform pg_temp.as_maintenance(); update public.game_players set scores = '[4]'::jsonb where game_id = gid and user_id = pg_temp.u(1); perform pg_temp.as_user(org);
  if pg_temp.allowed(format('select public.set_session_actual_matches(%L, 25, %L)', s, 'x')) then raise exception 'FAIL: a locked schedule grew after the first score'; end if;
  perform public.set_session_actual_matches(s, 16, 'U5 plays along');
  perform pg_temp.as_maintenance();
  select count(*) into n from public.game_players where game_id = gid and team = 'A'; if n <> 5 then raise exception 'FAIL: Red has % players', n; end if;
  select count(*) into n from public.game_players where game_id = gid and team = 'B'; if n <> 4 then raise exception 'FAIL: Blue has % players', n; end if;
  raise notice 'PASS: uneven Colosseum — 5 v 4 created with no pairings, linked, 16 → 20 while open, a locked schedule grows only before the first score';
end $$;
rollback;
