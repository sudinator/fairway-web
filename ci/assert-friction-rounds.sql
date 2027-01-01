-- assert-friction-rounds.sql — 0275 (212.221). Admin → Friction review: a flag on several rounds opens, names the one to keep, and can be cleared. Since 0092
-- the read failed every time ("created_at" could mean two things), and no test called it.
begin;
insert into auth.users(id, email) values ('27500000-0000-0000-0000-0000000000a0', 'admin@fr.test'), ('27500000-0000-0000-0000-0000000000a1', 'member@fr.test');
insert into public.profiles(id, display_name, account_status, email) values ('27500000-0000-0000-0000-0000000000a0', 'Fr Admin', 'active', 'admin@fr.test'), ('27500000-0000-0000-0000-0000000000a1', 'Fr Member', 'active', 'member@fr.test')
  on conflict (id) do update set display_name = excluded.display_name, account_status = 'active';
update public.profiles set is_admin = true where id = '27500000-0000-0000-0000-0000000000a0';
insert into public.groups(id, name, created_by) values ('27500000-0000-0000-0000-00000000c1b0', 'Fr Club', '27500000-0000-0000-0000-0000000000a0');
insert into public.scoring_devices(user_id, token) values ('27500000-0000-0000-0000-0000000000a0', '27509999-0000-0000-0000-000000000001');
-- three drafts: the second has the most holes; the third as many as the first but later
insert into public.rounds(id, user_id, group_id, course, course_par, status, played_at, created_at) values
  ('27501000-0000-0000-0000-000000000001', '27500000-0000-0000-0000-0000000000a1', '27500000-0000-0000-0000-00000000c1b0', 'Oak', 72, 'in_progress', now(), now() - interval '3 hours'),
  ('27501000-0000-0000-0000-000000000002', '27500000-0000-0000-0000-0000000000a1', '27500000-0000-0000-0000-00000000c1b0', 'Oak', 72, 'in_progress', now(), now() - interval '2 hours'),
  ('27501000-0000-0000-0000-000000000003', '27500000-0000-0000-0000-0000000000a1', '27500000-0000-0000-0000-00000000c1b0', 'Oak', 72, 'in_progress', now(), now() - interval '1 hour');
insert into public.holes(round_id, hole_number, par, stroke_index, strokes) select '27501000-0000-0000-0000-000000000002', i, 4, i, 5 from generate_series(1, 3) i;
insert into public.friction_items(id, signature, kind, subject_user, round_ids, detail) values ('27502000-0000-0000-0000-000000000001', 'fr-test-1', 'multi_draft', '27500000-0000-0000-0000-0000000000a1',
  array['27501000-0000-0000-0000-000000000001', '27501000-0000-0000-0000-000000000002', '27501000-0000-0000-0000-000000000003']::uuid[], 'three drafts');
do $$
declare got text; r jsonb; n int;
begin
  perform set_config('request.jwt.claim.sub', '27500000-0000-0000-0000-0000000000a0', true); perform set_config('request.jwt.claims', '{"sub":"27500000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
  perform set_config('request.headers', '{"x-bnn-scoring-device":"27509999-0000-0000-0000-000000000001"}', true);
  execute 'set local role authenticated';
  select string_agg(right(round_id::text, 1) || ':' || scored || ':' || recommended, ' ') into got from public.get_friction_rounds('27502000-0000-0000-0000-000000000001');
  if got is distinct from '1:0:false 2:3:true 3:0:false' then raise exception 'FAIL the rounds, oldest first, keep the one with most holes: %', got; end if;
  r := public.resolve_friction('27502000-0000-0000-0000-000000000001', 'cleared', 'test', '27501000-0000-0000-0000-000000000002', true);
  execute 'reset role';
  select count(*) into n from public.rounds where id::text like '27501000%' and deleted_at is null;
  if (r ->> 'deleted')::int <> 2 or n <> 1 then raise exception 'FAIL cleared: % taken away, % left', r, n; end if;
  -- a member may not look
  perform set_config('request.jwt.claim.sub', '27500000-0000-0000-0000-0000000000a1', true); perform set_config('request.jwt.claims', '{"sub":"27500000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin perform * from public.get_friction_rounds('27502000-0000-0000-0000-000000000001'); raise exception 'FAIL a member read it'; exception when others then if sqlerrm is distinct from 'admins only' then raise; end if; end;
  execute 'reset role';
  raise notice 'FRICTION_ROUNDS_PASS';
end $$;
rollback;
