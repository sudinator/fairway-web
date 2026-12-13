-- 0247: a tee group's start hole from the order its holes were first scored. Disposable fixtures roll back.
begin;
-- The rule on a fixture matrix. ci/test-start-hole-parity.cjs runs the SAME rows through lib/start-hole.ts.
-- Each row: name | holes scored, in the order they were first scored | expected start.
-- BEGIN START MATRIX
create temp table start_matrix(name text, entry_order int[], expected int) on commit drop;
insert into start_matrix values
 ('795575: 10..18 then 1..9',                   array[10,11,12,13,14,15,16,17,18,1,2,3,4,5,6,7,8,9], 10),
 ('normal 1..18',                               array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18], 1),
 ('in progress on 10, thru 13',                 array[10,11,12,13], 10),
 ('10 tapped by mistake, then 2, 3, 4',         array[10,2,3,4], 1),
 ('1 tapped by mistake, then 11, 12, 13',       array[1,11,12,13], 10),
 ('shotgun on 15, thru 3',                      array[15,16,17,18,1,2,3], 15),
 ('one hole scored',                            array[7], 7),
 ('start 10, a stray 1 first, 1 replayed later', array[1,10,11,12,13,14,15,16,17,18,2,3,4,5,6,7,8,9], 10),
 ('start 1, one hole fixed at the end',         array[1,2,3,4,5,6,8,9,10,11,12,13,14,15,16,17,18,7], 1),
 ('start 10, two holes entered late',           array[10,11,13,14,15,12,16,17,18,1,2,3,5,6,7,8,9,4], 10),
 ('445262 group 2: 11 keyed before 10',          array[11,10,12,13,14,15,16,17,18,1,2,3,4,5,6,7,8,9], 10),
 ('start 1, hole 1 re-entered after 9',          array[2,3,4,5,6,7,8,9,1,10,11,12,13,14,15,16,17,18], 1);
-- END START MATRIX
do $$
declare r record; t double precision[]; got int; k int;
begin
  for r in select * from start_matrix loop
    t := array_fill(null::double precision, array[18]);
    for k in 1 .. array_length(r.entry_order, 1) loop t[r.entry_order[k]] := k; end loop;
    got := public.compute_start_hole(array(select generate_series(1, 18)), t);
    if got is distinct from r.expected then raise exception 'FAIL: start hole "%" gave %, expected %', r.name, got, r.expected; end if;
  end loop;
  if public.compute_start_hole(array(select generate_series(1, 18)), array_fill(null::double precision, array[18])) is not null then
    raise exception 'FAIL: nothing scored should give no start hole'; end if;
end $$;

-- From the audit log to the player rows: a group scoring 10 → 18 → 1 → 9, a second group on 1, a game reset.
insert into auth.users(id) values ('24700000-0000-0000-0000-000000000001');
insert into profiles(id, display_name, account_status) values ('24700000-0000-0000-0000-000000000001', 'Start owner', 'active');
insert into games(id, code, name, course, created_by, status, game_type, course_par, holes_meta)
  select '24700000-0000-0000-0000-000000000010', '247010', 'Start fixture', 'Course', '24700000-0000-0000-0000-000000000001', 'active', 'match', 72,
         jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'si', n) order by n) from generate_series(1, 18) n;
insert into game_players(id, game_id, display_name, tee_group, scores, start_hole) values
  ('24700000-0000-0000-0000-000000000021', '24700000-0000-0000-0000-000000000010', 'A', 1, '[]', 5),   -- a sent start_hole is ignored
  ('24700000-0000-0000-0000-000000000022', '24700000-0000-0000-0000-000000000010', 'B', 1, '[]', null),
  ('24700000-0000-0000-0000-000000000023', '24700000-0000-0000-0000-000000000010', 'C', 2, '[]', null);
do $$ begin
  if exists (select 1 from game_players where game_id = '24700000-0000-0000-0000-000000000010' and start_hole is not null) then
    raise exception 'FAIL: a start hole sent on insert was stored'; end if;
end $$;
-- group 1: A and B score 10..18 then 1..9, one minute apart; B's hole-10 entry is a stray hour later (median keeps A's)
insert into score_audit(game_id, game_player_id, hole_index, field, old_value, new_value, changed_at)
  select '24700000-0000-0000-0000-000000000010', p, h - 1, 'score', null, 4,
         timestamptz '2026-12-12 12:00' + make_interval(mins => ((h - 10 + 18) % 18) * 10 + case when p::text like '%22' and h = 10 then 60 else 0 end)
    from unnest(array['24700000-0000-0000-0000-000000000021', '24700000-0000-0000-0000-000000000022']::uuid[]) p, generate_series(1, 18) h;
-- group 2: C on 1..5
insert into score_audit(game_id, game_player_id, hole_index, field, old_value, new_value, changed_at)
  select '24700000-0000-0000-0000-000000000010', '24700000-0000-0000-0000-000000000023', h - 1, 'score', null, 4, timestamptz '2026-12-12 12:00' + make_interval(mins => h * 10)
    from generate_series(1, 5) h;
do $$ begin
  if (select array_agg(start_hole order by display_name) from game_players where game_id = '24700000-0000-0000-0000-000000000010') is distinct from array[10, 10, 1] then
    raise exception 'FAIL: stored start holes %, expected {10,10,1}', (select array_agg(start_hole order by display_name) from game_players where game_id = '24700000-0000-0000-0000-000000000010'); end if;
end $$;
-- a member write can't change it (kept silently, the rest of the write goes through)
update game_players set start_hole = 3, display_name = 'A2' where id = '24700000-0000-0000-0000-000000000021';
do $$ begin
  if (select (start_hole, display_name) from game_players where id = '24700000-0000-0000-0000-000000000021') is distinct from (10, 'A2'::text) then
    raise exception 'FAIL: a direct write changed start_hole or was refused'; end if;
end $$;
-- C moves to group 1 (organizer's change): both groups are worked out again — C now plays group 1's order
update game_players set tee_group = 1 where id = '24700000-0000-0000-0000-000000000023';
do $$ begin
  if (select start_hole from game_players where id = '24700000-0000-0000-0000-000000000023') is distinct from 10 then
    raise exception 'FAIL: a player moved to another group kept the old group''s start hole'; end if;
end $$;
update game_players set tee_group = 2 where id = '24700000-0000-0000-0000-000000000023';
-- after a reset only new entries count: group 2 starts again on 12
update games set scores_reset_at = timestamptz '2026-12-12 15:00' where id = '24700000-0000-0000-0000-000000000010';
insert into score_audit(game_id, game_player_id, hole_index, field, old_value, new_value, changed_at)
  select '24700000-0000-0000-0000-000000000010', '24700000-0000-0000-0000-000000000023', h - 1, 'score', null, 5, timestamptz '2026-12-12 16:00' + make_interval(mins => (h - 12) * 10)
    from generate_series(12, 14) h;
do $$ begin
  if (select start_hole from game_players where id = '24700000-0000-0000-0000-000000000023') is distinct from 12 then
    raise exception 'FAIL: entries from before the reset still decided the start hole'; end if;
  if has_function_privilege('authenticated', 'public.recompute_start_holes(uuid,integer)', 'execute')
     or has_function_privilege('anon', 'public.compute_start_hole(integer[],double precision[])', 'execute') then
    raise exception 'FAIL: a start-hole function is callable by members or visitors'; end if;
  if position('start_hole' in pg_get_functiondef('public.get_live_scorecard'::regproc)) = 0
     or position('start_hole' in pg_get_functiondef('public.get_live_competition'::regproc)) = 0 then
    raise exception 'FAIL: a live feed does not send start_hole'; end if;
  raise notice 'START_HOLE_PASS rule matrix, audit → rows per tee group, stray entry outvoted, member write kept, reset honoured, group move recomputed, functions private, live feeds carry it';
end $$;
rollback;
