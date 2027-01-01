-- assert-test-club-island.sql — 212.158: the test club (App Testing) is an island. Owner, Dec 23 2026: "Test rounds in
-- App Testing are not touching ANY part of BNN just live on their own little island."
--
-- Method: a real club and a test club get IDENTICAL activity — an ended stableford game with scores for two members
-- (the real club's posts rounds; the test club's must not), a nine-hole game, an ended scramble (a team round) — and every cross-club
-- aggregate the app or an admin can read is snapshotted BEFORE the test club's twin exists and AFTER. The two
-- snapshots must be byte-identical: the test club's activity leaves no trace anywhere outside the test club.
-- Inside the test club (its own standings, its own game list) the activity is visible, which is the island.
--
-- Covered, and exercised by the fixture: season_wrapped_preview, team_rounds_in_year, get_admin_analytics, get_admin_extra_stats,
-- get_admin_engagement, get_ops_metrics, analytics_participation, get_power_users, admin_stat_users (every stat; the
-- active/installed/notification ones are empty with this fixture), club_round_standings_data for the REAL club, the member's
-- rounds (BNN index, personal bests, Rounds list). Snapshotted but not exercised by the fixture (they would catch a
-- regression only if a future fixture writes them): member badges (app-written, from rounds), activity-log counts,
-- notifications to someone outside the club.
-- Add a new cross-club reader here when it is written; ci/check_test_club_island.py keeps the app-side list.
begin;
insert into auth.users(id, email) values
 ('25800000-0000-0000-0000-0000000000a0', 'org-isl@w.test'), ('25800000-0000-0000-0000-0000000000a1', 'player-isl@w.test'),
 ('25800000-0000-0000-0000-0000000000a2', 'sysadmin-isl@w.test');
insert into public.profiles(id, display_name, account_status, is_admin, is_owner)
select id, split_part(email, '@', 1), 'active', email like 'sysadmin%', email like 'sysadmin%' from auth.users where email like '%-isl@w.test';
insert into public.groups(id, name, created_by, is_test) values
 ('25800000-0000-0000-0000-00000000c1b0', 'Real Club', '25800000-0000-0000-0000-0000000000a0', false),
 ('25800000-0000-0000-0000-00000000c1b1', 'App Testing', '25800000-0000-0000-0000-0000000000a0', true);
insert into public.group_members(group_id, user_id, email, role, status)
select g, u.id, u.email, case when u.email like 'org%' then 'admin' else 'member' end, 'active'
  from auth.users u, (values ('25800000-0000-0000-0000-00000000c1b0'::uuid), ('25800000-0000-0000-0000-00000000c1b1'::uuid)) v(g)
 where u.email in ('org-isl@w.test', 'player-isl@w.test');
insert into public.scoring_devices(user_id, token) select id, id from auth.users where email like '%-isl@w.test';

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', json_build_object('x-bnn-scoring-device', u)::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true); end $$;
-- The admin reads: identity of the system admin (is_admin() reads auth.uid()) but the maintenance role, because
-- some of them (team_rounds_in_year) are server-only and the app reaches them through a definer path.
create or replace function pg_temp.as_admin_identity(u uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
end $$;

-- The same activity in a club: an 18-hole stableford ended with scores, a side contest, a 9-hole game ended.
create or replace function pg_temp.play_in(club uuid, g18 uuid, g9 uuid, gsc uuid, code18 text, code9 text, codesc text) returns void language plpgsql as $$
declare org uuid := '25800000-0000-0000-0000-0000000000a0'; pl uuid := '25800000-0000-0000-0000-0000000000a1';
  holes18 jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i);
  holes9 jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 9) i);
begin
  perform pg_temp.as_user(org);
  perform public.create_game_complete(jsonb_build_object('id', g18, 'code', code18, 'name', 'Saturday', 'course', 'Forest', 'holes_meta', holes18, 'course_par', 72, 'game_type', 'stableford', 'group_id', club),
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'user_id', org, 'display_name', 'Org'), jsonb_build_object('id', gen_random_uuid(), 'user_id', pl, 'display_name', 'Player')), '[]', '[]', null, true);
  perform public.create_game_complete(jsonb_build_object('id', g9, 'code', code9, 'name', 'Nine', 'course', 'Forest', 'holes_meta', holes9, 'course_par', 36, 'game_type', 'stableford', 'group_id', club),
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'user_id', org, 'display_name', 'Org'), jsonb_build_object('id', gen_random_uuid(), 'user_id', pl, 'display_name', 'Player')), '[]', '[]', null, true);
  perform pg_temp.as_maintenance();
  update public.game_players set scores = (select jsonb_agg(4 + (i % 3)) from generate_series(1, 18) i), putts = (select jsonb_agg(2) from generate_series(1, 18)) where game_id = g18;
  update public.game_players set scores = (select jsonb_agg(5) from generate_series(1, 9)) where game_id = g9;
  perform pg_temp.as_user(org);
  perform public.finish_game_and_post_rounds(g18);
  perform public.finish_game_and_post_rounds(g9);
  perform pg_temp.as_maintenance();
  -- and a scramble (a TEAM round: games-derived, not rounds-derived — the island must hold there too, 0249)
  insert into public.games(id, group_id, created_by, name, course, code, game_type, status, played_at, holes_meta, course_par, foursomes)
  values (gsc, club, org, 'Scramble', 'Forest', codesc, 'scramble', 'ended', current_date, holes18, 72, jsonb_build_array(jsonb_build_object('id', 'f1', 'a', jsonb_build_array(org, pl), 'b', '[]'::jsonb)));
  insert into public.game_players(game_id, user_id, display_name, tee_group) values (gsc, org, 'Org', 1), (gsc, pl, 'Player', 1);
  insert into public.game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes) select gsc, 'f1', 'a', i, 4 from generate_series(0, 17) i;
end $$;

-- Everything a member or an admin can read ACROSS clubs, as one JSON document.
create or replace function pg_temp.snapshot() returns jsonb language plpgsql as $$
declare pl uuid := '25800000-0000-0000-0000-0000000000a1'; sa uuid := '25800000-0000-0000-0000-0000000000a2'; real_club uuid := '25800000-0000-0000-0000-00000000c1b0';
  yr int := extract(year from current_date)::int; /* 212.218: the year of the games above, which are dated current_date */ j jsonb := '{}'::jsonb; stat record;
begin
  perform pg_temp.as_admin_identity(sa);
  j := j || jsonb_build_object(
    'season_wrapped_preview', (select coalesce(jsonb_agg(to_jsonb(s) order by to_jsonb(s)::text), '[]') from public.season_wrapped_preview(yr) s),
    'team_rounds_in_year',    (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]') from public.team_rounds_in_year(yr) t),
    'admin_analytics',        public.get_admin_analytics(),
    'admin_extra_stats',      public.get_admin_extra_stats(),
    'admin_engagement',       public.get_admin_engagement(),
    'ops_metrics',            public.get_ops_metrics() - 'generated_at' - 'as_of',
    'participation',          (select coalesce(jsonb_agg(to_jsonb(p) order by to_jsonb(p)::text), '[]') from public.analytics_participation() p),
    'power_users',            (select coalesce(jsonb_agg(to_jsonb(p) order by to_jsonb(p)::text), '[]') from public.get_power_users(365) p),
    'admin_todos',            public.get_admin_todos());
  perform pg_temp.as_admin_identity(pl);   -- the club standings are read as a member of the real club
  j := j || jsonb_build_object('real_club_standings', public.club_round_standings_data(real_club, yr));
  perform pg_temp.as_admin_identity(sa);
  for stat in select v.s from (values ('active_dau'), ('active_day'), ('active_mau'), ('active_wau'), ('ai_summaries'), ('avatars_set'), ('browser'), ('failing_subs'), ('guests'), ('installed'), ('lapsed'), ('mute'), ('never_joined_group'), ('notif_off'), ('notif_on'), ('rounds_day'), ('rounds_done'), ('rounds_started'), ('share_off'), ('share_on'), ('unfinished'), ('users_new_30d'), ('users_total')) v(s) loop   -- every p_stat admin_stat_users answers (0235)
    begin
      j := j || jsonb_build_object('admin_stat_' || stat.s, (select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]') from public.admin_stat_users(stat.s, null) x));
    exception when others then j := j || jsonb_build_object('admin_stat_' || stat.s, 'n/a: ' || sqlerrm); end;
  end loop;
  perform pg_temp.as_maintenance();
  -- the member's own world
  j := j || jsonb_build_object(
    'member_rounds',   (select coalesce(jsonb_agg(jsonb_build_object('course', course, 'gross', gross_score, 'club', group_id, 'game', game_id) order by played_at, id), '[]') from public.rounds where user_id = pl and deleted_at is null),
    'member_badges',   (select coalesce(jsonb_agg(to_jsonb(b) - 'awarded_at' - 'created_at' order by to_jsonb(b)::text), '[]') from public.member_badges b where user_id = pl),
    -- notifications: the test club's own game notifies its own players (that is how pushes get tested) — inside the
    -- island. Nobody OUTSIDE the test club may be notified by it.
    'notifs_outside_test_club', (select count(*) from public.notifications n where n.user_id = '25800000-0000-0000-0000-0000000000a2'),
    'activity_log_real', (select count(*) from public.activity_log where group_id = real_club),
    'activity_log_noclub', (select count(*) from public.activity_log where group_id is null and actor_id in (pl, '25800000-0000-0000-0000-0000000000a0')));
  return j;
end $$;

do $$
declare before_j jsonb; after_j jsonb; k text; diffs text := ''; n_test_rounds int; n_test_games int;
begin
  -- Real-club activity first: this is what every aggregate should show.
  perform pg_temp.play_in('25800000-0000-0000-0000-00000000c1b0', '25801000-0000-0000-0000-000000000001', '25801000-0000-0000-0000-000000000002', '25801000-0000-0000-0000-000000000003', '258001', '258002', '258003');
  before_j := pg_temp.snapshot();
  if before_j->'member_rounds' = '[]'::jsonb then raise exception 'setup: the real club posted no rounds — the snapshot would be vacuous'; end if;
  if before_j->'team_rounds_in_year' = '[]'::jsonb then raise exception 'setup: the real club has no team round — team_rounds_in_year would be vacuous'; end if;
  -- The twin in the test club.
  perform pg_temp.play_in('25800000-0000-0000-0000-00000000c1b1', '25801000-0000-0000-0000-000000000011', '25801000-0000-0000-0000-000000000012', '25801000-0000-0000-0000-000000000013', '258011', '258012', '258013');
  select count(*) into n_test_games from public.games where group_id = '25800000-0000-0000-0000-00000000c1b1' and status = 'ended';
  if n_test_games <> 3 then raise exception 'setup: the test club''s games did not end (%)', n_test_games; end if;   -- the island still WORKS inside
  select count(*) into n_test_rounds from public.rounds r where public.is_test_group(r.group_id) or public.is_test_group((select group_id from public.games where id = r.game_id));
  if n_test_rounds <> 0 then raise exception 'the test club posted % round(s) (0251)', n_test_rounds; end if;
  after_j := pg_temp.snapshot();
  for k in select jsonb_object_keys(after_j) loop
    if after_j->k is distinct from before_j->k then
      diffs := diffs || format(E'\n  %s: before %s | after %s', k, left(before_j->>k, 300), left(after_j->>k, 300));
    end if;
  end loop;
  if diffs is distinct from '' then raise exception E'TEST CLUB LEAKED into cross-club reads:%', diffs; end if;
  raise notice 'test-club island: PASS (% cross-club reads unchanged by the test club''s twin activity)', (select count(*) from jsonb_object_keys(after_j));
end $$;
rollback;
