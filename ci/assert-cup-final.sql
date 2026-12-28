-- assert-cup-final.sql — 0265 (212.199): a Ryder Cup is complete when its locked schedule is played out, active again when a
-- game or the schedule is reopened; the result is told once, again only when it changes.
begin;
insert into auth.users(id, email) select ('26500000-0000-0000-0000-0000000000a' || i)::uuid, 'c' || i || '@t265.test' from generate_series(0, 1) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@t265.test' on conflict (id) do nothing;
insert into public.groups(id, name, created_by) values ('26500000-0000-0000-0000-00000000c1b0', 'Trip Club', '26500000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status) select '26500000-0000-0000-0000-00000000c1b0', id, email, case when email like 'c0@%' then 'admin' else 'member' end, 'active' from auth.users where email like '%@t265.test';
do $$
declare a uuid := '26500000-0000-0000-0000-0000000000a0'; b uuid := '26500000-0000-0000-0000-0000000000a1'; club uuid := '26500000-0000-0000-0000-00000000c1b0';
        cup uuid; s1 uuid; s2 uuid; g uuid[] := array['26503000-0000-0000-0000-000000000001', '26503000-0000-0000-0000-000000000002']::uuid[]; i int; st text; at timestamptz; r text; n int;
        rows jsonb; upd jsonb;
begin
  perform set_config('request.jwt.claim.sub', a::text, true); perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  cup := public.create_team_competition(club, 'Trip Cup', null, current_date, 'Red', 'Blue', jsonb_build_array(jsonb_build_object('user_id', a, 'team_key', 'A'), jsonb_build_object('user_id', b, 'team_key', 'B')));
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, points_per_match, planned_match_count) values (cup, 'Day 1', 'match', 1, current_date, 1, 1) returning id into s1;
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, points_per_match, planned_match_count) values (cup, 'Day 2', 'match', 2, current_date, 1, 1) returning id into s2;
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true);
  for i in 1..2 loop
    insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, created_by, teams)
    values (g[i], '26500' || i, 'G' || i, 'C', club, 'match', 'in_progress', (select jsonb_agg(jsonb_build_object('n', x, 'par', 4, 'si', x)) from generate_series(1, 18) x), 72, a, '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]');
    insert into public.game_players(game_id, user_id, display_name, team) values (g[i], a, 'c0', 'A'), (g[i], b, 'c1', 'B');
    update public.competition_sessions set game_id = g[i] where id = case i when 1 then s1 else s2 end;
  end loop;
  update public.games set status = 'ended' where id = any(g);
  select status into st from public.competitions where id = cup; if st is distinct from 'active' then raise exception 'FAIL: final with an unlocked schedule (%)', st; end if;
  update public.competitions set schedule_status = 'locked' where id = cup;   -- locking last finishes it
  select status, completed_at into st, at from public.competitions where id = cup; if st is distinct from 'complete' or at is null then raise exception 'FAIL: locked with every game ended is % / %', st, at; end if;
  update public.games set status = 'in_progress' where id = g[2];
  select status, completed_at into st, at from public.competitions where id = cup; if st is distinct from 'active' or at is not null then raise exception 'FAIL: a reopened game left the Cup %', st; end if;
  update public.games set status = 'ended' where id = g[2];
  select status into st from public.competitions where id = cup; if st is distinct from 'complete' then raise exception 'FAIL: ended again is %', st; end if;

  rows := jsonb_build_array(jsonb_build_object('user_id', b, 'group_id', club, 'type', 'cup_final', 'message', 'FIRST', 'link', '/?cup=' || cup)); upd := jsonb_build_array(jsonb_build_object('user_id', b, 'group_id', club, 'type', 'cup_final', 'message', 'SECOND', 'link', '/?cup=' || cup));
  begin perform public.announce_cup_final(cup, 'x', rows, upd); raise exception 'BNN_ALLOWED'; exception when others then if sqlerrm = 'BNN_ALLOWED' then raise exception 'FAIL: not only the server can announce'; end if; end;
  execute 'set local role service_role';
  r := public.announce_cup_final(cup, '1:1', rows, upd) || public.announce_cup_final(cup, '1:1', rows, upd) || public.announce_cup_final(cup, '2:0', rows, upd);
  execute 'reset role';
  if r is distinct from 'finalsameupdated' then raise exception 'FAIL: claims %', r; end if;
  select count(*) filter (where message = 'FIRST') * 10 + count(*) filter (where message = 'SECOND') into n from public.notifications where user_id = b and type = 'cup_final';
  if n is distinct from 11 then raise exception 'FAIL: told %', n; end if;
  update public.competitions set final_signature = 'past' where id = cup; execute 'set local role service_role';
  r := public.announce_cup_final(cup, '3:0', rows, upd); execute 'reset role';
  if r is distinct from 'recorded' or (select count(*) from public.notifications where user_id = b and type = 'cup_final') <> 2 then raise exception 'FAIL: a Cup from before told people (%)', r; end if;
  update public.competitions set schedule_status = 'draft' where id = cup; execute 'set local role service_role';
  r := public.announce_cup_final(cup, '4:0', rows, upd); execute 'reset role'; if r is distinct from 'not_final' then raise exception 'FAIL: announced while open (%)', r; end if;
  if has_function_privilege('authenticated', 'public.announce_cup_final(uuid, text, jsonb, jsonb)', 'execute') or has_function_privilege('authenticated', 'public.refresh_cup_status(uuid)', 'execute') then raise exception 'FAIL: callable by the app'; end if;
  raise notice 'CUP_FINAL_PASS';
end $$;
rollback;
