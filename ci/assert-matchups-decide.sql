-- assert-matchups-decide.sql — 0266 (212.200): the matchups decide a Cup session's match count; who may remove one; the
-- locked schedule only changes through the logged functions; a deleted game gives the count back.
begin;
insert into auth.users(id, email) select ('26600000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'm' || i || '@t.test' from generate_series(0, 9) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like 'm%@t.test';
insert into public.groups(id, name, created_by) values ('26600000-0000-0000-0000-00000000c1b0', 'Trip Club', '26600000-0000-0000-0000-000000000000');
insert into public.group_members(group_id, user_id, email, role, status)
select '26600000-0000-0000-0000-00000000c1b0', id, email, case when email = 'm0@t.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'm%@t.test';
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('26600000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
create or replace function pg_temp.slots(variadic i int[]) returns jsonb language sql immutable as $$   -- pairs: match 1 = first two, …
  select jsonb_agg(jsonb_build_object('n', n, 'ids', jsonb_build_array(pg_temp.u(i[2 * n - 1]), pg_temp.u(i[2 * n])))) from generate_series(1, array_length(i, 1) / 2) n $$;
do $$
declare org uuid := pg_temp.u(0); club uuid := '26600000-0000-0000-0000-00000000c1b0'; cup uuid; s uuid; roster jsonb; n int; pp record; gid uuid := '26603000-0000-0000-0000-000000000001'; rem text; ev int;
begin
  perform pg_temp.as_user(org);
  select jsonb_agg(jsonb_build_object('user_id', pg_temp.u(k), 'team_key', case when k <= 4 then 'A' else 'B' end, 'display_name', 'M' || k)) into roster from generate_series(1, 8) k;
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue', roster);
  update public.competition_players set is_captain = true where competition_id = cup and user_id in (pg_temp.u(1), pg_temp.u(5));
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R1', 'trifecta', 1, date '2027-01-15', 3) returning id into s;
  perform public.lock_competition_schedule(cup);
  rem := format('select public.remove_session_match(%L, 1, 2)', s);
  -- one side's picks change nothing; both sides filled is more than the session said
  perform pg_temp.as_user(pg_temp.u(1)); perform public.set_session_pairings(s, 'A', pg_temp.slots(1, 2, 3, 4));
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 3 then raise exception 'FAIL: one side alone changed the count to %', n; end if;
  if not pg_temp.allowed(rem) then raise exception 'FAIL: a captain could not remove a matchup only they had filled'; end if;
  perform pg_temp.as_user(pg_temp.u(5)); if pg_temp.allowed(rem) then raise exception 'FAIL: the other captain removed Red''s matchup'; end if;
  perform public.set_session_pairings(s, 'B', pg_temp.slots(5, 6, 7, 8));
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 6 then raise exception 'FAIL: two trifecta groups are six matches, got %', n; end if;
  -- a full matchup: the organizer only
  if pg_temp.allowed(rem) then raise exception 'FAIL: a captain removed a matchup both sides had filled'; end if;
  perform pg_temp.as_user(pg_temp.u(9)); if pg_temp.allowed(rem) or pg_temp.allowed(format('select public.set_session_match_rows(%L, 1)', s)) then raise exception 'FAIL: a member who is no captain changed the matchups'; end if;
  perform pg_temp.as_user(org);
  perform public.confirm_session_pairings(s, 'A', true); perform public.remove_session_match(s, 1, 2);
  select * into pp from public.competition_session_pairings where session_id = s;
  select planned_match_count into n from public.competition_sessions where id = s;
  if n <> 3 or pp.row_count <> 1 or jsonb_array_length(pp.matches) <> 1 or (pp.matches -> 0 ->> 'n')::int <> 1 or not (pp.matches -> 0 -> 'a' ? pg_temp.u(3)::text) or pp.a_confirmed_at is not null then raise exception 'FAIL: remove: % matches, %', n, pp; end if;
  if pg_temp.allowed(format('select public.remove_session_match(%L, 1, 1)', s)) then raise exception 'FAIL: the last matchup was removed'; end if;
  -- Undo
  perform public.set_session_match_rows(s, 2); perform public.set_session_pairings(s, 'A', pg_temp.slots(1, 2, 3, 4)); perform public.set_session_pairings(s, 'B', pg_temp.slots(5, 6, 7, 8));
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 6 then raise exception 'FAIL: undo gave % matches', n; end if;
  select count(*) into ev from public.competition_schedule_events where session_id = s and action = 'matches_adjusted'; if ev < 3 then raise exception 'FAIL: the changes were not logged (%)', ev; end if;
  if pg_temp.allowed(format('update public.competition_sessions set planned_match_count = 9 where id = %L', s)) or pg_temp.allowed(format('update public.competition_sessions set matches_before_game = 9 where id = %L', s)) then raise exception 'FAIL: a direct edit got past the locked schedule'; end if;
  -- asked of the catalogue, never by calling it: a refused call crashes the CI image (HANDOFF rule, 208.4)
  if has_function_privilege('authenticated', 'public.apply_session_matches(uuid, integer, text)', 'execute') or has_function_privilege('anon', 'public.apply_session_matches(uuid, integer, text)', 'execute') then raise exception 'FAIL: the internal writer is open to members'; end if;
  -- the game: its own count, then deleted
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, teams, created_by)
  values (gid, '266001', 'G', 'C', club, 'trifecta', 'active', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb, org);
  update public.competition_sessions set game_id = gid where id = s;
  perform public.set_session_actual_matches(s, 9, 'more'); perform public.set_session_actual_matches(s, 3, 'fewer');
  if pg_temp.allowed(rem) then raise exception 'FAIL: a matchup was removed from the plan after the game was made'; end if;
  perform public.delete_competition_session_game(gid);
  select planned_match_count into n from public.competition_sessions where id = s and game_id is null and matches_before_game is null; if n is distinct from 6 then raise exception 'FAIL: the count before the game was not put back: %', n; end if;
  if coalesce(current_setting('bnn.adjust_matches', true), '') = 'on' then raise exception 'FAIL: the adjust setting leaked'; end if;
  if pg_temp.allowed(format('update public.competition_sessions set planned_match_count = 9 where id = %L', s)) then raise exception 'FAIL: the lock stayed open after a game was deleted'; end if;
  raise notice 'PASS: matchups decide — filled, removed, undone and confirmed; captains'' limits; locked and logged; a deleted game gives the count back';
end $$;
rollback;
