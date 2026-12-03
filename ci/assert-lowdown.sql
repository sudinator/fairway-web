-- assert-lowdown.sql — 0244 (212.141): the Lowdown at the server. Its settings are stored and checked; they lock once
-- scoring starts (as its teams do); a Lowdown can't be switched to another format after scoring; a Ryder Cup Lowdown is
-- team v team with no team larger than the session's size; both public feeds carry the settings; the players' setup line
-- names their team and teammates.
begin;
insert into auth.users(id, email) values
 ('24400000-0000-0000-0000-0000000000a0', 'o@ld.test'), ('24400000-0000-0000-0000-0000000000a1', 'p1@ld.test'),
 ('24400000-0000-0000-0000-0000000000a2', 'p2@ld.test'), ('24400000-0000-0000-0000-0000000000a3', 'p3@ld.test'),
 ('24400000-0000-0000-0000-0000000000a4', 'p4@ld.test');
insert into public.profiles(id, display_name, account_status) select id, 'P' || right(id::text, 1), 'active' from auth.users where email like '%@ld.test';
insert into public.groups(id, name, created_by) values ('24400000-0000-0000-0000-00000000c1b0', 'Lowdown Club', '24400000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status)
select '24400000-0000-0000-0000-00000000c1b0', id, email, 'member', 'active' from auth.users where email like '%@ld.test';
insert into public.scoring_devices(user_id, token) values ('24400000-0000-0000-0000-0000000000a0', '24409999-0000-0000-0000-000000000001');
create or replace function pg_temp.as_org() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '24400000-0000-0000-0000-0000000000a0', true);
  perform set_config('request.jwt.claims', '{"sub":"24400000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
  perform set_config('request.headers', '{"x-bnn-scoring-device":"24409999-0000-0000-0000-000000000001"}', true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true);
end $$;
create or replace function pg_temp.refused(q text, words text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return sqlerrm ilike '%' || words || '%'; end $$;

do $$
declare
  o uuid := '24400000-0000-0000-0000-0000000000a0'; u1 uuid := '24400000-0000-0000-0000-0000000000a1'; u2 uuid := '24400000-0000-0000-0000-0000000000a2';
  u3 uuid := '24400000-0000-0000-0000-0000000000a3'; u4 uuid := '24400000-0000-0000-0000-0000000000a4';
  ld uuid := '24401000-0000-0000-0000-000000000001';
  holes jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i);
  -- a team of 3 and a team of 2 (uneven: the rotation sits one of the three out each hole)
  teams jsonb := '[{"id":"t1","name":"Team 1","a":["24400000-0000-0000-0000-0000000000a0","24400000-0000-0000-0000-0000000000a1","24400000-0000-0000-0000-0000000000a2"],"b":[]},{"id":"t2","name":"Team 2","a":["24400000-0000-0000-0000-0000000000a3","24400000-0000-0000-0000-0000000000a4"],"b":[]}]';
  pl jsonb := jsonb_build_array(
    jsonb_build_object('id', '24402000-0000-0000-0000-000000000001', 'user_id', o, 'display_name', 'Org Player'), jsonb_build_object('id', '24402000-0000-0000-0000-000000000002', 'user_id', u1, 'display_name', 'Raj Mehta'),
    jsonb_build_object('id', '24402000-0000-0000-0000-000000000003', 'user_id', u2, 'display_name', 'Dev Kapoor'), jsonb_build_object('id', '24402000-0000-0000-0000-000000000004', 'user_id', u3, 'display_name', 'Sam Lee'),
    jsonb_build_object('id', '24402000-0000-0000-0000-000000000005', 'user_id', u4, 'display_name', 'Bo Li'));
  line text; feed jsonb;
begin
  -- created in ONE step as the app does (create_game_complete) — the settings are ordinary game columns
  perform pg_temp.as_org();
  perform public.create_game_complete(jsonb_build_object('id', ld, 'code', '244001', 'name', 'Lowdown', 'course', 'C', 'holes_meta', holes, 'course_par', 72, 'game_type', 'lowdown',
      'group_id', '24400000-0000-0000-0000-00000000c1b0', 'allowance_pct', 90, 'lowdown_count', 2, 'lowdown_mode', 'stroke', 'lowdown_rotation', true, 'lowdown_team_size', 3, 'foursomes', '[]'::jsonb), pl,
    '[]', jsonb_build_array(jsonb_build_object('player', '24402000-0000-0000-0000-000000000001', 'group', 1), jsonb_build_object('player', '24402000-0000-0000-0000-000000000002', 'group', 1),
                            jsonb_build_object('player', '24402000-0000-0000-0000-000000000003', 'group', 1), jsonb_build_object('player', '24402000-0000-0000-0000-000000000004', 'group', 2),
                            jsonb_build_object('player', '24402000-0000-0000-0000-000000000005', 'group', 2)), teams, false);
  perform pg_temp.as_maintenance();
  if (select (lowdown_count, lowdown_mode, lowdown_rotation, lowdown_team_size) from public.games where id = ld) is distinct from (2::smallint, 'stroke'::text, true, 3::smallint) then raise exception 'the Lowdown settings were not stored'; end if;
  -- the checks
  if not pg_temp.refused(format('update public.games set lowdown_count = 5 where id = %L', ld), 'lowdown_count') then raise exception 'five scores that count were accepted'; end if;
  if not pg_temp.refused(format('update public.games set lowdown_mode = %L where id = %L', 'skins', ld), 'lowdown_mode') then raise exception 'an unknown Lowdown mode was accepted'; end if;
  if not pg_temp.refused(format('update public.games set lowdown_team_size = 1 where id = %L', ld), 'lowdown_team_size') then raise exception 'a team size of 1 was accepted'; end if;
  -- the players' setup line: the team and teammates, like a one-leaderboard scramble
  line := public.game_setup_line(ld, '24402000-0000-0000-0000-000000000004');
  if line is distinct from 'Your team with Bo Li · Group 2' then raise exception 'setup line wording: %', line; end if;   -- 0245: a placeholder name isn't said
  -- BEFORE scores the organizer may change the settings
  perform pg_temp.as_org();
  update public.games set lowdown_count = 1, lowdown_rotation = false where id = ld;
  update public.games set lowdown_count = 2, lowdown_rotation = true where id = ld;
  -- a score arrives
  perform pg_temp.as_maintenance();
  update public.game_players set scores = '[4]'::jsonb where id = '24402000-0000-0000-0000-000000000002';
  perform pg_temp.as_org();
  if not pg_temp.refused(format('update public.games set lowdown_count = 1 where id = %L', ld), 'locked once scoring starts') then raise exception 'the scores that count changed after scoring'; end if;
  if not pg_temp.refused(format('update public.games set lowdown_rotation = false where id = %L', ld), 'locked once scoring starts') then raise exception 'the rotation changed after scoring'; end if;
  if not pg_temp.refused(format('update public.games set lowdown_mode = %L where id = %L', 'match', ld), 'locked once scoring starts') then raise exception 'stroke play became match play after scoring'; end if;
  if not pg_temp.refused(format('update public.games set foursomes = %L::jsonb where id = %L', '[{"id":"t1","name":"Team 1","a":["24400000-0000-0000-0000-0000000000a0"],"b":[]}]', ld), 'Foursomes are frozen') then raise exception 'the teams changed after scoring'; end if;
  if not pg_temp.refused(format('update public.games set game_type = %L where id = %L', 'stableford', ld), 'switch between team and individual') then raise exception 'a Lowdown became Stableford after scoring'; end if;
  -- confirm-level changes stay allowed: the allowance, a team's display name
  update public.games set allowance_pct = 85 where id = ld;
  update public.games set foursomes = jsonb_set(foursomes, '{0,name}', '"Eagles"') where id = ld;
  -- the public feed carries the settings (the live page ranks with them)
  perform pg_temp.as_maintenance();
  update public.games set share_token = 'lowdown-share-token-0244' where id = ld;
  feed := public.get_live_scorecard('lowdown-share-token-0244');
  if (feed->'game'->>'lowdown_count') is distinct from '2' or (feed->'game'->>'lowdown_mode') is distinct from 'stroke' or (feed->'game'->>'lowdown_rotation') is distinct from 'true' then
    raise exception 'the live feed lacks the Lowdown settings: %', feed->'game';
  end if;
  if jsonb_array_length(feed->'foursomes') <> 2 then raise exception 'the live feed lacks the Lowdown teams'; end if;
  raise notice 'LOWDOWN_PASS settings stored and checked; locked with the teams once scoring starts; no format switch after scoring; allowance and team names still editable; the live feed carries them; the setup line names the team';
end $$;

-- a Ryder Cup Lowdown session: team v team, no team larger than the session's size; the Cup feed carries the settings
do $$
declare cg uuid := '24400000-0000-0000-0000-0000000000c9'; cp uuid := '24400000-0000-0000-0000-0000000000f9'; gm uuid := '24400000-0000-0000-0000-0000000000b9';
        o uuid := '24400000-0000-0000-0000-0000000000a0'; ok boolean; feed jsonb;
begin
  insert into public.groups(id, name, status, created_by) values (cg, 'Cup Club 244', 'active', o);
  insert into public.competitions(id, group_id, name, start_date, created_by, team_a_name, team_b_name, share_token) values (cp, cg, 'Cup 244', current_date, o, 'Reds', 'Blues', 'cup-lowdown-share-token-244');
  insert into public.games(id, code, name, course, holes_meta, game_type, status, created_by, group_id, lowdown_mode, lowdown_count, lowdown_team_size, teams, foursomes) values
    (gm, '244244', 'Cup Lowdown', 'C', '[]', 'lowdown', 'active', o, cg, 'match', 1, 2, '[{"key":"A","name":"Reds"},{"key":"B","name":"Blues"}]', '[]');
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, scramble_team_size, lowdown_count, game_id) values (cp, 'Saturday Lowdown', 'lowdown', 1, current_date, 2, 1, gm);
  -- the session's checks
  begin update public.competition_sessions set lowdown_count = 6 where game_id = gm; ok := false; exception when check_violation then ok := true; end;
  if not ok then raise exception 'a session counting six scores was accepted'; end if;
  -- 2 v 2 is fine
  update public.games set foursomes = '[{"id":"m1","name":"Match 1","a":["x1","x2"],"b":["y1","y2"]}]' where id = gm;
  -- a team of 3 in a session of 2 is refused
  begin update public.games set foursomes = '[{"id":"m1","name":"Match 1","a":["x1","x2","x3"],"b":["y1","y2"]}]' where id = gm; ok := false;
  exception when others then ok := sqlerrm like '%2 players each%'; end;
  if not ok then raise exception 'a 3-player team was accepted in a Ryder Cup Lowdown session of 2'; end if;
  -- a Cup Lowdown is team v team (the trigger fires on lowdown_mode)
  begin update public.games set lowdown_mode = 'stroke' where id = gm; ok := false; exception when others then ok := sqlerrm like '%team v team%'; end;
  if not ok then raise exception 'a Ryder Cup Lowdown was switched to one leaderboard'; end if;
  feed := public.get_live_competition('cup-lowdown-share-token-244');
  if (feed->'sessions'->0->'game'->>'lowdown_count') is distinct from '1' or (feed->'sessions'->0->'game'->>'lowdown_mode') is distinct from 'match' then raise exception 'the Cup feed lacks the Lowdown settings: %', feed->'sessions'->0->'game'; end if;
  raise notice 'CUP_LOWDOWN_PASS a Cup Lowdown session: 2 v 2 accepted; a team of 3, leaderboard mode and six scores refused; the Cup feed carries the settings';
end $$;
rollback;
