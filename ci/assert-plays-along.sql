-- assert-plays-along.sql — 0261 (212.186): a player who plays along; the session's planned matches follow what was made,
-- logged, and only downward while the schedule is locked.
begin;
insert into auth.users(id, email) values
 ('26100000-0000-0000-0000-0000000000a0', 'org@t.test'), ('26100000-0000-0000-0000-0000000000a1', 'p1@t.test'),
 ('26100000-0000-0000-0000-0000000000a2', 'p2@t.test'), ('26100000-0000-0000-0000-0000000000a3', 'stranger@t.test');
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@t.test';
insert into public.groups(id, name, created_by) values ('26100000-0000-0000-0000-00000000c1b0', 'Trip Club', '26100000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status)
select '26100000-0000-0000-0000-00000000c1b0', id, email, case when email like 'org@%' then 'admin' else 'member' end, 'active'
  from auth.users where email in ('org@t.test', 'p1@t.test', 'p2@t.test', 'stranger@t.test');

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
declare org uuid := '26100000-0000-0000-0000-0000000000a0'; p1 uuid := '26100000-0000-0000-0000-0000000000a1'; p2 uuid := '26100000-0000-0000-0000-0000000000a2';
        stranger uuid := '26100000-0000-0000-0000-0000000000a3'; club uuid := '26100000-0000-0000-0000-00000000c1b0';
        gid uuid := '26103000-0000-0000-0000-000000000001'; cup uuid; s uuid; row_id uuid; n int; live jsonb; ev record;
begin
  perform pg_temp.as_user(org);
  -- a team singles game: org v p1, p2 plays along
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, teams, created_by)
  values (gid, '261001', 'G', 'C', club, 'match', 'in_progress', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72,
          '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb, org);
  insert into public.game_players(game_id, user_id, display_name, team, tee_group) values (gid, org, 'Org', 'A', 1), (gid, p1, 'P1', 'B', 1);
  insert into public.game_players(game_id, user_id, display_name, team, tee_group, plays_along) values (gid, p2, 'P2', 'A', 1, true) returning id into row_id;

  -- 1. the flag is organizer-only: the player can't clear it, the organizer can set and clear it
  perform pg_temp.as_user(p2);
  if pg_temp.allowed(format('update public.game_players set plays_along = false where id = %L', row_id)) then raise exception 'FAIL: a player cleared plays_along on their own row'; end if;
  perform pg_temp.as_user(org);
  update public.game_players set plays_along = false where id = row_id;
  update public.game_players set plays_along = true where id = row_id;
  select count(*) into n from public.game_players where game_id = gid and plays_along;
  if n <> 1 then raise exception 'FAIL: expected one plays-along row, got %', n; end if;

  -- 2. the live page carries it
  perform public.set_game_share(gid, true);
  perform pg_temp.as_maintenance();
  select public.get_live_scorecard(g.share_token) into live from public.games g where g.id = gid;
  select count(*) into n from jsonb_array_elements(live -> 'players') p where (p ->> 'plays_along')::boolean;
  if n <> 1 then raise exception 'FAIL: live page lost plays_along: %', live -> 'players'; end if;

  -- 3. a Cup session: planned matches follow what was made, logged; unlocked any count, locked only down
  perform pg_temp.as_user(org);
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue',
    jsonb_build_array(jsonb_build_object('user_id', org, 'team_key', 'A', 'display_name', 'Org'), jsonb_build_object('user_id', p2, 'team_key', 'A', 'display_name', 'P2'),
                      jsonb_build_object('user_id', p1, 'team_key', 'B', 'display_name', 'P1')));
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count) values (cup, 'R1', 'match', 1, date '2027-01-15', 2) returning id into s;
  if pg_temp.allowed(format('select public.set_session_actual_matches(%L, 1, %L)', s, '')) then raise exception 'FAIL: a change with no reason went through'; end if;
  perform public.set_session_actual_matches(s, 3, 'one more pair');   -- unlocked: up is fine
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 3 then raise exception 'FAIL: unlocked up change not applied: %', n; end if;
  -- the linked game's organizer (not a Cup manager) may adjust it; a stranger may not
  update public.competition_sessions set game_id = gid where id = s;
  perform pg_temp.as_maintenance(); update public.games set created_by = p1 where id = gid;
  perform pg_temp.as_user(stranger);
  if pg_temp.allowed(format('select public.set_session_actual_matches(%L, 2, %L)', s, 'x')) then raise exception 'FAIL: a stranger adjusted the session'; end if;
  perform pg_temp.as_user(p1);
  perform public.set_session_actual_matches(s, 2, 'game organizer: one pair short');
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 2 then raise exception 'FAIL: the game organizer''s change not applied: %', n; end if;
  perform pg_temp.as_user(org);
  perform public.set_session_actual_matches(s, 3, 'back to three');
  perform public.lock_competition_schedule(cup);
  if not pg_temp.allowed(format('select public.set_session_actual_matches(%L, 4, %L)', s, 'more')) then raise exception 'FAIL: 0266: a locked schedule refused more matches before the first score'; end if;
  if pg_temp.allowed(format('update public.competition_sessions set planned_match_count = 1 where id = %L', s)) then raise exception 'FAIL: a direct edit got past the lock'; end if;
  perform public.set_session_actual_matches(s, 1, 'P2 plays along');
  select planned_match_count into n from public.competition_sessions where id = s; if n <> 1 then raise exception 'FAIL: locked down change not applied: %', n; end if;
  select * into ev from public.competition_schedule_events where competition_id = cup and action = 'matches_adjusted' and new_count = 1;
  if ev.session_id is distinct from s or ev.old_count <> 3 or ev.new_count <> 1 or ev.reason <> 'P2 plays along' or ev.actor_id <> org then raise exception 'FAIL: the log line is wrong: %', ev; end if;
  if current_setting('bnn.adjust_matches', true) = 'on' then raise exception 'FAIL: the adjust setting leaked'; end if;

  raise notice 'PASS: plays along — organizer-only flag, live page, logged match-count changes, locked = through the logged function only';
end $$;
rollback;
