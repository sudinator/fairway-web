-- assert-test-club-rounds.sql — 0251 (212.157): a test club never produces a row in rounds.
-- The 0106 rule was lost when 0109/0110/0139/0161 recreated post_game_rounds_internal (owner found App Testing
-- rounds in his Rounds list and BNN index, Dec 23 2026). Through the REAL path (create_game_complete →
-- finish_game_and_post_rounds): the real club's game posts a round per player; the test club's identical game
-- posts none. The table trigger refuses a personal round in a test club and a direct insert tied to a test-club
-- game; an outsider who cannot see the game is refused too. Leaving a test club (soft delete, detach on club deletion,
-- merge into a real club, delete_group_safely itself) is allowed; moving INTO one is refused. Negative-tested at 0250.
begin;
insert into auth.users(id, email) values
 ('25100000-0000-0000-0000-0000000000a0', 'org-tcr@w.test'), ('25100000-0000-0000-0000-0000000000a1', 'player-tcr@w.test');
insert into public.profiles(id, display_name, account_status) select id, split_part(email, '@', 1), 'active' from auth.users where email like '%-tcr@w.test';
insert into public.groups(id, name, created_by, is_test) values
 ('25100000-0000-0000-0000-00000000c1b0', 'Real Club', '25100000-0000-0000-0000-0000000000a0', false),
 ('25100000-0000-0000-0000-00000000c1b1', 'App Testing', '25100000-0000-0000-0000-0000000000a0', true);
insert into public.group_members(group_id, user_id, email, role, status)
select g, u.id, u.email, 'admin', 'active' from auth.users u, (values ('25100000-0000-0000-0000-00000000c1b0'::uuid), ('25100000-0000-0000-0000-00000000c1b1'::uuid)) v(g)
 where u.email like '%-tcr@w.test';
insert into public.scoring_devices(user_id, token) select id, id from auth.users where email like '%-tcr@w.test';

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', json_build_object('x-bnn-scoring-device', u)::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true); end $$;
create or replace function pg_temp.refused(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlerrm; end $$;

do $$
declare org uuid := '25100000-0000-0000-0000-0000000000a0'; pl uuid := '25100000-0000-0000-0000-0000000000a1';
  real_club uuid := '25100000-0000-0000-0000-00000000c1b0'; test_club uuid := '25100000-0000-0000-0000-00000000c1b1';
  holes jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i);
  c record; n_real int; n_test int; msg text;
begin
  -- One identical game in each club, ended through the real path.
  for c in select * from (values ('25101000-0000-0000-0000-000000000001'::uuid, real_club, '251001'), ('25101000-0000-0000-0000-000000000002'::uuid, test_club, '251002')) v(g, club, code) loop
    perform pg_temp.as_user(org);
    perform public.create_game_complete(jsonb_build_object('id', c.g, 'code', c.code, 'name', 'G', 'course', 'C', 'holes_meta', holes, 'course_par', 72, 'game_type', 'stableford', 'group_id', c.club),
      jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'user_id', org, 'display_name', 'Org'), jsonb_build_object('id', gen_random_uuid(), 'user_id', pl, 'display_name', 'Player')), '[]', '[]', null, true);
    perform pg_temp.as_maintenance();
    update public.game_players set scores = (select jsonb_agg(5) from generate_series(1, 18)) where game_id = c.g;
    perform pg_temp.as_user(org);
    perform public.finish_game_and_post_rounds(c.g);
    perform pg_temp.as_maintenance();
  end loop;
  select count(*) into n_real from public.rounds where game_id = '25101000-0000-0000-0000-000000000001';
  select count(*) into n_test from public.rounds where game_id = '25101000-0000-0000-0000-000000000002';
  if n_real <> 2 then raise exception 'real club: expected 2 posted rounds, got %', n_real; end if;
  if n_test <> 0 then raise exception 'TEST CLUB POSTED % ROUND(S) — the 0106 rule is lost again', n_test; end if;
  if (select status from public.games where id = '25101000-0000-0000-0000-000000000002') <> 'ended' then raise exception 'the test-club game should still end normally'; end if;

  -- The table rule, whatever the path: a personal round saved while the test club is active is refused …
  perform pg_temp.as_user(pl);
  msg := pg_temp.refused(format('insert into public.rounds(user_id, group_id, course, status, gross_score) values (%L, %L, ''C'', ''final'', 90)', pl, test_club));
  perform pg_temp.as_maintenance();
  if msg is null or msg not like '%test club%' then raise exception 'a personal round in a test club was not refused (%)', coalesce(nullif(msg, ''), 'inserted'); end if;
  -- … and the same round in the real club is fine.
  perform pg_temp.as_user(pl);
  msg := pg_temp.refused(format('insert into public.rounds(user_id, group_id, course, status, gross_score) values (%L, %L, ''C'', ''final'', 90)', pl, real_club));
  perform pg_temp.as_maintenance();
  if msg is distinct from '' then raise exception 'a personal round in the real club was refused: %', msg; end if;
  -- A direct insert tied to the test-club game (any role, any future function) is refused too.
  msg := pg_temp.refused(format('insert into public.rounds(user_id, group_id, game_id, course, status, gross_score) values (%L, %L, %L, ''C'', ''final'', 90)', pl, real_club, '25101000-0000-0000-0000-000000000002'::uuid));
  if msg is null or msg not like '%test club%' then raise exception 'a round tied to a test-club game was not refused (%)', coalesce(nullif(msg, ''), 'inserted'); end if;
  -- Re-posting (organizer correction / stale-game job) a test-club game stays silent.
  perform public.post_game_rounds_internal('25101000-0000-0000-0000-000000000002', true);
  select count(*) into n_test from public.rounds where game_id = '25101000-0000-0000-0000-000000000002';
  if n_test <> 0 then raise exception 'a re-post created % test-club round(s)', n_test; end if;
  -- An OUTSIDER (not a member of the test club, so cannot see its game under RLS) pointing a round at the
  -- test-club game is refused too: the game's club is read through a definer helper.
  insert into auth.users(id, email) values ('25100000-0000-0000-0000-0000000000a9', 'outsider-tcr@w.test');
  insert into public.profiles(id, display_name, account_status) values ('25100000-0000-0000-0000-0000000000a9', 'Outsider', 'active');
  insert into public.group_members(group_id, user_id, email, role, status) values (real_club, '25100000-0000-0000-0000-0000000000a9', 'outsider-tcr@w.test', 'member', 'active');
  insert into public.scoring_devices(user_id, token) values ('25100000-0000-0000-0000-0000000000a9', '25100000-0000-0000-0000-0000000000a9');
  perform pg_temp.as_user('25100000-0000-0000-0000-0000000000a9');
  msg := pg_temp.refused(format('insert into public.rounds(user_id, group_id, game_id, course, status, gross_score) values (%L, %L, %L, ''C'', ''final'', 90)', '25100000-0000-0000-0000-0000000000a9'::uuid, real_club, '25101000-0000-0000-0000-000000000002'::uuid));
  perform pg_temp.as_maintenance();
  if msg is null or msg not like '%test club%' then raise exception 'an outsider could tie a round to a test-club game (%)', coalesce(nullif(msg, ''), 'inserted'); end if;
  -- LEAVING a test club is always allowed: the repair's soft delete, a detach (club deletion), a merge to a real club.
  alter table public.rounds disable trigger rounds_refuse_test_club;
  insert into public.rounds(id, user_id, group_id, game_id, course, status, gross_score) values ('25102000-0000-0000-0000-000000000009', pl, test_club, '25101000-0000-0000-0000-000000000002', 'C', 'final', 90);  -- a row 0109..0250 would have written
  alter table public.rounds enable trigger rounds_refuse_test_club;
  msg := pg_temp.refused('update public.rounds set deleted_at = now() where id = ''25102000-0000-0000-0000-000000000009''');
  if msg is distinct from '' then raise exception 'soft-deleting a test-club round was refused: %', msg; end if;
  msg := pg_temp.refused('update public.rounds set deleted_at = null, group_id = null where id = ''25102000-0000-0000-0000-000000000009''');
  if msg is distinct from '' then raise exception 'detaching a test-club round (club deletion path) was refused: %', msg; end if;
  msg := pg_temp.refused(format('update public.rounds set group_id = %L where id = ''25102000-0000-0000-0000-000000000009''', real_club));
  if msg is distinct from '' then raise exception 'merging a test-club round into a real club was refused: %', msg; end if;
  msg := pg_temp.refused(format('update public.rounds set group_id = %L where id = ''25102000-0000-0000-0000-000000000009''', test_club));
  if msg is null or msg not like '%test club%' then raise exception 'moving a round INTO a test club was not refused (%)', coalesce(nullif(msg, ''), 'moved'); end if;
  -- The real club-deletion function on the test club (its rounds detached first) must succeed.
  delete from public.group_members where group_id = test_club and user_id <> org;   -- the function wants the deleting admin to be the last member
  perform pg_temp.as_user(org);
  msg := pg_temp.refused(format('select public.delete_group_safely(%L)', test_club));
  perform pg_temp.as_maintenance();
  if msg is distinct from '' then raise exception 'delete_group_safely on a test club with rounds was refused: %', msg; end if;
  raise notice 'test-club rounds: PASS (real club posted %, test club posted 0, trigger refuses both paths)', n_real;
end $$;
rollback;
