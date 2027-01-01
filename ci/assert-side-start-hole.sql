-- assert-side-start-hole.sql — 0250 (212.152): alternate-shot and scramble groups get the hole they teed off on, from the
-- order their team scores were first received. Disposable fixtures roll back.
begin;
insert into auth.users(id) values ('25000000-0000-0000-0000-000000000001');
insert into profiles(id, display_name, account_status) values ('25000000-0000-0000-0000-000000000001', 'Side owner', 'active');
insert into games(id, code, name, course, created_by, status, game_type, course_par, holes_meta, foursomes)
  select '25000000-0000-0000-0000-000000000010', '250010', 'Shotgun scramble', 'Course', '25000000-0000-0000-0000-000000000001', 'active', 'scramble', 72,
         jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'si', n) order by n),
         '[{"id":"g1","a":["25000000-0000-0000-0000-0000000000a1"],"b":["25000000-0000-0000-0000-0000000000b1"]},
           {"id":"g2","a":["25000000-0000-0000-0000-0000000000a2"],"b":["25000000-0000-0000-0000-0000000000b2"]},
           {"id":"g3","a":["25000000-0000-0000-0000-0000000000a3"],"b":["25000000-0000-0000-0000-0000000000b3"]},
           {"id":"g4","a":["25000000-0000-0000-0000-0000000000a4"],"b":["25000000-0000-0000-0000-0000000000b4"]}]'::jsonb
    from generate_series(1, 18) n;
insert into game_players(id, game_id, display_name, tee_group, is_guest)
  select ('25000000-0000-0000-0000-0000000000' || s || g)::uuid, '25000000-0000-0000-0000-000000000010', 'P' || s || g, g, true
    from unnest(array['a', 'b']) s, generate_series(1, 4) g;

do $$
declare h int; got int; bad text := ''; v_t timestamptz;
  game uuid := '25000000-0000-0000-0000-000000000010';
  ins text := 'insert into public.game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes) values ($1, $2, $3, $4, 4)';
begin
  -- g1 tees off on 10 and plays 10 → 18 (both teams); g2 is a shotgun on 15 (15, 16, 17); g4 starts on 10 (10, 11, 12);
  -- g3 has one hole in — unclear, so it takes the start the clear groups share (10: g1 and g4 against g2's 15)
  foreach h in array array[10, 11, 12, 13, 14, 15, 16, 17, 18] loop
    execute ins using game, 'g1', 'a', h - 1; execute ins using game, 'g1', 'b', h - 1; end loop;
  foreach h in array array[15, 16, 17] loop execute ins using game, 'g2', 'a', h - 1; end loop;
  foreach h in array array[10, 11, 12] loop execute ins using game, 'g4', 'a', h - 1; end loop;
  execute ins using game, 'g3', 'a', 3;
  for got in select distinct start_hole from game_players where game_id = game and tee_group = 1 loop
    if got is distinct from 10 then bad := bad || E'\n  g1 (10 → 18) should start on 10, got ' || coalesce(got::text, 'null'); end if; end loop;
  if (select count(*) from game_players where game_id = game and tee_group = 2 and start_hole = 15) <> 2 then bad := bad || E'\n  g2 (shotgun on 15) should start on 15, both teams'; end if;
  if (select count(*) from game_players where game_id = game and tee_group = 4 and start_hole = 10) <> 2 then bad := bad || E'\n  g4 should start on 10'; end if;
  if (select count(*) from game_players where game_id = game and tee_group = 3 and start_hole = 10) <> 2 then bad := bad || E'\n  g3 (one hole: unclear) should take the start the clear groups share (10)'; end if;

  -- a correction keeps the hole's first time; a client can't write the time
  select first_scored_at into v_t from game_alt_shot_scores where game_id = game and foursome_id = 'g1' and side = 'a' and hole_index = 9;
  update game_alt_shot_scores set strokes = 5, first_scored_at = '2000-01-01' where game_id = game and foursome_id = 'g1' and side = 'a' and hole_index = 9;
  if (select first_scored_at from game_alt_shot_scores where game_id = game and foursome_id = 'g1' and side = 'a' and hole_index = 9) is distinct from v_t then
    bad := bad || E'\n  a correction (or a client value) changed the first-scored time'; end if;
  insert into game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes, first_scored_at) values (game, 'g2', 'b', 0, 4, '2000-01-01');
  if (select first_scored_at from game_alt_shot_scores where game_id = game and foursome_id = 'g2' and side = 'b' and hole_index = 0) < now() - interval '1 day' then
    bad := bad || E'\n  an insert kept a client-supplied first-scored time'; end if;
  if (select count(*) from game_players where game_id = game and tee_group = 1 and start_hole = 10) <> 2 then bad := bad || E'\n  g1 moved off 10 after a correction'; end if;

  -- a row saved before 0250 (no first time): its last-updated time stands in
  alter table game_alt_shot_scores disable trigger stamp_side_score_first;
  -- their last-updated times, in play order from 15 (15, 16, 17, then hole 1): the start must come from these alone
  update game_alt_shot_scores set first_scored_at = null, updated_at = clock_timestamp() + ((hole_index - 14 + 18) % 18) * interval '1 minute'
   where game_id = game and foursome_id = 'g2';
  perform set_config('bnn.start_hole', 'on', true);   -- the start hole is server-written (0247): clear it the server's way
  update game_players set start_hole = null where game_id = game and tee_group = 2;   -- so the recompute has to find it
  perform set_config('bnn.start_hole', '', true);
  if exists (select 1 from game_players where game_id = game and tee_group = 2 and start_hole is not null) then bad := bad || E'\n  (setup) could not clear g2'; end if;
  alter table game_alt_shot_scores enable trigger stamp_side_score_first;
  perform public.recompute_side_start_holes(game);
  if (select count(*) from game_players where game_id = game and tee_group = 2 and start_hole = 15) <> 2 then bad := bad || E'\n  legacy rows (updated_at only) lost g2''s start'; end if;

  -- after a reset nothing is timed: every group keeps what it had (never cleared to null by this rule)
  update games set scores_reset_at = clock_timestamp() + interval '1 minute' where id = game;
  perform public.recompute_side_start_holes(game);
  if exists (select 1 from game_players where game_id = game and start_hole is null) then bad := bad || E'\n  a reset with nothing scored since cleared a start hole'; end if;

  -- 0247's per-tee-group rule leaves this game alone: a player's own score write doesn't move the group's start
  update game_players set scores = jsonb_build_array(null, null, null, null, null, null, null, null, null, 4)
   where id = '25000000-0000-0000-0000-0000000000a2';
  if (select count(*) from game_players where game_id = game and tee_group = 2 and start_hole = 15) <> 2 then
    bad := bad || E'\n  an own-score write let 0247 overwrite the team-score start'; end if;

  -- 0269: a match whose teams are out in DIFFERENT groups — each team has its own start; the match sharing a group is as before
  insert into games(id, code, name, course, created_by, status, game_type, course_par, holes_meta, foursomes)
    select '25000000-0000-0000-0000-000000000040', '250040', 'Split teams', 'Course', '25000000-0000-0000-0000-000000000001', 'active', 'scramble', 72,
           jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'si', n) order by n),
           '[{"id":"s1","a":["25000000-0000-0000-0000-0000000000f1"],"b":["25000000-0000-0000-0000-0000000000f2"]},{"id":"s2","a":["25000000-0000-0000-0000-0000000000f3"],"b":["25000000-0000-0000-0000-0000000000f4"]}]'::jsonb
      from generate_series(1, 18) n;
  insert into game_players(id, game_id, display_name, tee_group, is_guest) values
    ('25000000-0000-0000-0000-0000000000f1', '25000000-0000-0000-0000-000000000040', 'F1', 1, true), ('25000000-0000-0000-0000-0000000000f2', '25000000-0000-0000-0000-000000000040', 'F2', 2, true),
    ('25000000-0000-0000-0000-0000000000f3', '25000000-0000-0000-0000-000000000040', 'F3', 3, true), ('25000000-0000-0000-0000-0000000000f4', '25000000-0000-0000-0000-000000000040', 'F4', 3, true);
  for h in 0 .. 5 loop
    execute ins using '25000000-0000-0000-0000-000000000040'::uuid, 's1', 'a', h; execute ins using '25000000-0000-0000-0000-000000000040'::uuid, 's1', 'b', (h + 9) % 18;
    execute ins using '25000000-0000-0000-0000-000000000040'::uuid, 's2', case when h % 2 = 0 then 'a' else 'b' end, (h + 4) % 18;
  end loop;
  if (select string_agg(start_hole::text, ',' order by display_name) from game_players where game_id = '25000000-0000-0000-0000-000000000040') is distinct from '1,10,5,5' then
    bad := bad || E'\n  teams in different groups should each keep their own start (1 and 10), and a shared group one (5): got '
        || coalesce((select string_agg(coalesce(start_hole::text, 'null'), ',' order by display_name) from game_players where game_id = '25000000-0000-0000-0000-000000000040'), 'none'); end if;
  -- one team clear, the other two holes in: the first team's start isn't lent to it (its card would call holes 1-9 missing)
  perform set_config('bnn.start_hole', 'on', true); update game_players set start_hole = null where game_id = '25000000-0000-0000-0000-000000000040'; perform set_config('bnn.start_hole', '', true);
  delete from game_alt_shot_scores where game_id = '25000000-0000-0000-0000-000000000040' and (foursome_id = 's2' or (side = 'b' and hole_index > 10));
  update games set foursomes = jsonb_build_array(foursomes -> 0), share_token = 'side-start-hole-share-token' where id = '25000000-0000-0000-0000-000000000040';
  perform public.recompute_side_start_holes('25000000-0000-0000-0000-000000000040');
  if (select string_agg(coalesce(start_hole::text, 'null'), ',' order by display_name) from game_players where game_id = '25000000-0000-0000-0000-000000000040' and display_name in ('F1', 'F2')) is distinct from '1,null' then
    bad := bad || E'\n  a team two holes into a shotgun was lent its opponents'' start'; end if;
  -- the public scorecard: each group's last score is its own team's
  update game_alt_shot_scores set updated_at = now() - interval '2 hours' where game_id = '25000000-0000-0000-0000-000000000040' and side = 'b';
  if (select count(*) from jsonb_array_elements(public.get_live_scorecard('side-start-hole-share-token') -> 'groups') x where (x ->> 'tee_group' = '1' and (x ->> 'last_score_at')::timestamptz > now() - interval '1 hour')
        or (x ->> 'tee_group' = '2' and (x ->> 'last_score_at')::timestamptz < now() - interval '1 hour')) <> 2 then bad := bad || E'\n  a team that stopped scoring takes its opponents'' last score time: ' || coalesce((public.get_live_scorecard('side-start-hole-share-token') -> 'groups')::text, 'no feed'); end if;
  if exists (select 1 from pg_proc where proname = 'side_tee_group' and has_function_privilege('authenticated', oid, 'execute')) then bad := bad || E'\n  side_tee_group is callable by app users'; end if;

  -- internal only
  if exists (select 1 from pg_proc where proname = 'recompute_side_start_holes' and has_function_privilege('authenticated', oid, 'execute')) then
    bad := bad || E'\n  recompute_side_start_holes is callable by app users'; end if;


  -- ALTERNATE SHOT, members keyed by user id, scored through UPDATEs (a hole row created empty, then scored)
  insert into auth.users(id) values ('25000000-0000-0000-0000-0000000000c1'), ('25000000-0000-0000-0000-0000000000c2');
  insert into profiles(id, display_name, account_status) values ('25000000-0000-0000-0000-0000000000c1', 'M1', 'active'), ('25000000-0000-0000-0000-0000000000c2', 'M2', 'active');
  insert into games(id, code, name, course, created_by, status, game_type, course_par, holes_meta, foursomes)
    select '25000000-0000-0000-0000-000000000020', '250020', 'Alt shot', 'Course', '25000000-0000-0000-0000-000000000001', 'active', 'alt_shot', 36,
           jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'si', n) order by n),
           '[{"id":"f1","a":["25000000-0000-0000-0000-0000000000c1"],"b":["25000000-0000-0000-0000-0000000000c2"]}]'::jsonb
      from generate_series(1, 9) n;   -- a nine-hole game
  insert into game_players(id, game_id, user_id, display_name, tee_group) values
    ('25000000-0000-0000-0000-0000000000d1', '25000000-0000-0000-0000-000000000020', '25000000-0000-0000-0000-0000000000c1', 'M1', 1),
    ('25000000-0000-0000-0000-0000000000d2', '25000000-0000-0000-0000-000000000020', '25000000-0000-0000-0000-0000000000c2', 'M2', 1);
  insert into game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes) select '25000000-0000-0000-0000-000000000020', 'f1', 'a', i, null from generate_series(0, 8) i;
  foreach h in array array[5, 6, 7, 8, 9] loop
    update game_alt_shot_scores set strokes = 4 where game_id = '25000000-0000-0000-0000-000000000020' and side = 'a' and hole_index = h - 1; end loop;
  if (select count(*) from game_players where game_id = '25000000-0000-0000-0000-000000000020' and start_hole = 5) <> 2 then
    bad := bad || E'\n  alternate shot (members, 9 holes, scored by update) should start on 5'; end if;

  -- EARLY IN A SHOTGUN: one group clear of three — the others aren't given its start yet
  insert into games(id, code, name, course, created_by, status, game_type, course_par, holes_meta, foursomes)
    select '25000000-0000-0000-0000-000000000030', '250030', 'Early shotgun', 'Course', '25000000-0000-0000-0000-000000000001', 'active', 'scramble', 72,
           jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'si', n) order by n),
           '[{"id":"e1","a":["25000000-0000-0000-0000-0000000000e1"],"b":[]},{"id":"e2","a":["25000000-0000-0000-0000-0000000000e2"],"b":[]},{"id":"e3","a":["25000000-0000-0000-0000-0000000000e3"],"b":[]}]'::jsonb
      from generate_series(1, 18) n;
  insert into game_players(id, game_id, display_name, tee_group, is_guest) values
    ('25000000-0000-0000-0000-0000000000e1', '25000000-0000-0000-0000-000000000030', 'E1', 1, true),
    ('25000000-0000-0000-0000-0000000000e2', '25000000-0000-0000-0000-000000000030', 'E2', 2, true),
    ('25000000-0000-0000-0000-0000000000e3', '25000000-0000-0000-0000-000000000030', 'E3', 3, true);
  foreach h in array array[1, 2, 3, 4, 5, 6] loop execute ins using '25000000-0000-0000-0000-000000000030'::uuid, 'e1', 'a', h - 1; end loop;
  execute ins using '25000000-0000-0000-0000-000000000030'::uuid, 'e3', 'a', 14;
  if (select start_hole from game_players where id = '25000000-0000-0000-0000-0000000000e3') is not null then
    bad := bad || E'\n  early in a shotgun, one clear group set another group''s start'; end if;

  -- A CORRECTION AFTER THE END, on rows from before 0250: hole 1 edited after the game ended doesn't make the start 2
  alter table game_alt_shot_scores disable trigger stamp_side_score_first;
  update game_alt_shot_scores set first_scored_at = null, updated_at = clock_timestamp() + hole_index * interval '1 minute'
   where game_id = '25000000-0000-0000-0000-000000000030' and foursome_id = 'e1';
  update games set status = 'ended' where id = '25000000-0000-0000-0000-000000000030';
  -- the end stamp: after the round's last first-entry (an end trigger stamps its own time on the status change)
  update games set ended_at = (select max(updated_at) from game_alt_shot_scores where game_id = '25000000-0000-0000-0000-000000000030') + interval '1 minute'
   where id = '25000000-0000-0000-0000-000000000030';
  update game_alt_shot_scores set updated_at = clock_timestamp() + interval '1 hour'
   where game_id = '25000000-0000-0000-0000-000000000030' and foursome_id = 'e1' and hole_index = 0;
  alter table game_alt_shot_scores enable trigger stamp_side_score_first;
  perform set_config('bnn.start_hole', 'on', true);   -- clear e1's start so the recompute must find it again
  update game_players set start_hole = null where id = '25000000-0000-0000-0000-0000000000e1';
  perform set_config('bnn.start_hole', '', true);
  perform public.recompute_side_start_holes('25000000-0000-0000-0000-000000000030');
  if (select start_hole from game_players where id = '25000000-0000-0000-0000-0000000000e1') is distinct from 1 then
    bad := bad || E'\n  a post-end correction to hole 1 moved the start (got ' || coalesce((select start_hole from game_players where id = '25000000-0000-0000-0000-0000000000e1')::text, 'null') || ')'; end if;

  if bad is distinct from '' then raise exception 'SIDE START HOLE mismatch:%', bad; end if;
  raise notice 'SIDE_START_HOLE_PASS shotgun and 10-start groups detected per group, an unclear group takes the shared start, corrections and client times can''t move it, legacy rows use their last-updated time, resets honoured, internal only';
end $$;
rollback;
