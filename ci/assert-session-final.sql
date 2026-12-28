-- assert-session-final.sql — 0262 (212.187): a tee time whose game is complete is closed; a session whose game is complete
-- is final; who is in a round without a tee time (absent).
begin;
insert into auth.users(id, email) values
 ('26200000-0000-0000-0000-0000000000a0', 'org@t.test'), ('26200000-0000-0000-0000-0000000000a1', 'p1@t.test'),
 ('26200000-0000-0000-0000-0000000000a2', 'p2@t.test'), ('26200000-0000-0000-0000-0000000000a3', 'p3@t.test');
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@t.test';
insert into public.groups(id, name, created_by) values ('26200000-0000-0000-0000-00000000c1b0', 'Trip Club', '26200000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status)
select '26200000-0000-0000-0000-00000000c1b0', id, email, case when email like 'org@%' then 'admin' else 'member' end, 'active'
  from auth.users where email in ('org@t.test', 'p1@t.test', 'p2@t.test', 'p3@t.test');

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

do $$
declare org uuid := '26200000-0000-0000-0000-0000000000a0'; p1 uuid := '26200000-0000-0000-0000-0000000000a1'; p2 uuid := '26200000-0000-0000-0000-0000000000a2';
        p3 uuid := '26200000-0000-0000-0000-0000000000a3'; club uuid := '26200000-0000-0000-0000-00000000c1b0';
        gid uuid := '26203000-0000-0000-0000-000000000001'; cup uuid; s uuid; s2 uuid; tt uuid; n int; plan record;
begin
  perform pg_temp.as_user(org);
  -- 1. a tee time with a game: responses change until the game is complete, then the server refuses them
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times) values (club, org, 'Streamsong Red', current_date + 7, '{8:10}') returning id into tt;
  perform public.upsert_tee_time_rsvp(tt, org, 'in'); perform pg_temp.as_user(p1); perform public.upsert_tee_time_rsvp(tt, p1, 'in');
  perform pg_temp.as_user(org);
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, created_by)
  values (gid, '262001', 'G', 'C', club, 'match', 'in_progress', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, org);
  update public.games set teams = '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb where id = gid;
  insert into public.game_players(game_id, user_id, display_name, team) values (gid, org, 'Org', 'A'), (gid, p1, 'P1', 'B');
  update public.tee_times set game_id = gid where id = tt;
  perform public.upsert_tee_time_rsvp(tt, p1, 'maybe');   -- still open
  perform pg_temp.as_maintenance(); update public.games set status = 'ended', ended_at = now() where id = gid; perform pg_temp.as_user(org);
  if pg_temp.allowed(format('select public.upsert_tee_time_rsvp(%L, %L, %L)', tt, p1, 'out')) then raise exception 'FAIL: the organizer changed a response after the game was complete'; end if;
  perform pg_temp.as_user(p1);
  if pg_temp.allowed(format('select public.upsert_tee_time_rsvp(%L, %L, %L)', tt, p1, 'out')) then raise exception 'FAIL: a player changed their response after the game was complete'; end if;
  select choice into plan from public.tee_time_rsvps where tee_time_id = tt and user_id = p1; if plan.choice <> 'maybe' then raise exception 'FAIL: response changed'; end if;

  -- 2. a Cup session whose game is complete is final; one still open is not
  perform pg_temp.as_user(org);
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue',
    jsonb_build_array(jsonb_build_object('user_id', org, 'team_key', 'A', 'display_name', 'Org'), jsonb_build_object('user_id', p2, 'team_key', 'A', 'display_name', 'P2'),
                      jsonb_build_object('user_id', p1, 'team_key', 'B', 'display_name', 'P1'), jsonb_build_object('user_id', p3, 'team_key', 'B', 'display_name', 'P3')));
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R1', 'match', 1, date '2027-01-15', 2) returning id into s;
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R2', 'fourball', 2, date '2027-01-16', 2) returning id into s2;
  update public.competition_sessions set game_id = gid where id = s;
  if pg_temp.allowed(format('update public.competition_sessions set points_per_match = 2 where id = %L', s)) then raise exception 'FAIL: a final session''s points changed'; end if;
  if pg_temp.allowed(format('update public.competition_sessions set play_date = date ''2027-01-20'' where id = %L', s)) then raise exception 'FAIL: a final session''s date changed'; end if;
  if pg_temp.allowed(format('delete from public.competition_sessions where id = %L', s)) then raise exception 'FAIL: a final session was deleted'; end if;
  if pg_temp.allowed(format('select public.set_session_actual_matches(%L, 1, %L)', s, 'x')) then raise exception 'FAIL: a final session''s matches changed'; end if;
  update public.competition_sessions set points_per_match = 2 where id = s2;   -- the open session is still editable
  select points_per_match into n from public.competition_sessions where id = s2; if n <> 2 then raise exception 'FAIL: open session not editable'; end if;
  -- the lock follows the game: reopened → editable again
  perform pg_temp.as_maintenance(); update public.games set status = 'in_progress', ended_at = null where id = gid; perform pg_temp.as_user(org);
  update public.competition_sessions set points_per_match = 2 where id = s;
  select points_per_match into n from public.competition_sessions where id = s; if n <> 2 then raise exception 'FAIL: reopened game did not unfreeze the session'; end if;

  -- 3. who is in a round with no tee time: captains tick; refused with a tee time; a placed player can't be marked out;
  --    marking someone out also takes them off plays-along
  perform public.set_session_play_along(s2, array[p3]);
  perform public.set_session_absent(s2, array[p3, p2]);
  select absent, play_along into plan from public.competition_session_pairings where session_id = s2;
  if plan.absent <> jsonb_build_array(p3, p2) or plan.play_along <> '[]'::jsonb then raise exception 'FAIL: absent not stored / plays-along not cleared: % %', plan.absent, plan.play_along; end if;
  perform public.set_session_absent(s2, '{}');
  perform public.set_session_pairings(s2, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(org, p2))));
  if pg_temp.allowed(format('select public.set_session_absent(%L, %L)', s2, array[p2])) then raise exception 'FAIL: a placed player was marked out'; end if;
  update public.competition_sessions set tee_time_id = tt where id = s2;
  if pg_temp.allowed(format('select public.set_session_absent(%L, %L)', s2, array[p3])) then raise exception 'FAIL: absent set on a session with a tee time'; end if;
  update public.competition_sessions set tee_time_id = null where id = s2;
  perform pg_temp.as_user(p1);   -- not a captain, not the organizer
  begin perform public.set_session_absent(s2, array[p3]); raise exception 'FAIL: a plain player set who is in';
  exception when others then if sqlstate is distinct from '42501' then raise; end if; end;
  -- a stale captain can't place an absent player, or mark them as playing along
  perform pg_temp.as_user(org);
  perform public.set_session_pairings(s2, 'A', '[]'::jsonb);
  perform public.set_session_absent(s2, array[p2]);
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s2, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(org, p2))))) then raise exception 'FAIL: an absent player was placed in a match'; end if;
  if pg_temp.allowed(format('select public.set_session_play_along(%L, %L)', s2, array[p2])) then raise exception 'FAIL: an absent player was marked as playing along'; end if;
  -- the closed tee time refuses a direct write on the member's own row too
  perform pg_temp.as_maintenance(); update public.games set status = 'ended', ended_at = now() where id = gid; perform pg_temp.as_user(p1);
  if pg_temp.allowed(format('update public.tee_time_rsvps set choice = %L where tee_time_id = %L and user_id = %L', 'out', tt, p1)) then raise exception 'FAIL: a direct write changed a closed tee time''s response'; end if;
  -- deleting a complete game still takes its session with it (the FK cascade), final or not
  perform pg_temp.as_maintenance(); delete from public.games where id = gid;
  if exists (select 1 from public.competition_sessions where id = s) then raise exception 'FAIL: the session outlived its deleted game'; end if;
  perform pg_temp.as_user(org);
  raise notice 'PASS: session final — closed tee time, final session follows the game, who is in a round without a tee time';
end $$;
rollback;
