-- assert-club-merge.sql — 0278 (212.222). One of everything in club A, merged into B, which clashes with it wherever it can: nothing is lost, nobody's balance changes,
-- nothing of another club moves, and what is refused changes nothing.
begin;
insert into auth.users(id, email) select ('27800000-0000-0000-0000-0000000000a' || i)::uuid, 'cm' || i || '@cm.test' from generate_series(0, 6) i;
insert into public.profiles(id, display_name, account_status, email) select ('27800000-0000-0000-0000-0000000000a' || i)::uuid, 'Cm ' || i, 'active', 'cm' || i || '@cm.test' from generate_series(0, 6) i
  on conflict (id) do update set display_name = excluded.display_name, account_status = 'active';
update public.profiles set is_admin = true where id = '27800000-0000-0000-0000-0000000000a0';
insert into public.scoring_devices(user_id, token) values ('27800000-0000-0000-0000-0000000000a0', '27809999-0000-0000-0000-000000000001');
create function pg_temp.u(i int) returns uuid language sql as $$ select ('27800000-0000-0000-0000-0000000000a' || i)::uuid $$;
create function pg_temp.g(x text) returns uuid language sql as $$ select ('27800000-0000-0000-0000-00000000c1b' || x)::uuid $$;
create function pg_temp.k(n int) returns uuid language sql as $$ select ('27801000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
-- A, B, C (a bystander), D (a test club), E (archived)
insert into public.groups(id, name, created_by, is_test, status) values (pg_temp.g('a'), 'Alpha', pg_temp.u(0), false, 'active'), (pg_temp.g('b'), 'Beta', pg_temp.u(0), false, 'active'), (pg_temp.g('c'), 'Gamma', pg_temp.u(0), false, 'active'), (pg_temp.g('d'), 'Delta', pg_temp.u(0), true, 'active');
insert into public.groups(id, name, created_by, status) values (pg_temp.g('e'), 'Epsilon', pg_temp.u(0), 'archived');
update public.groups set tee_kinds = '[{"k":"major","label":"Big one","color":"amber","is_default":true},{"k":"sat","label":"Saturday","color":"rose","is_default":false},{"k":"never","label":"Never used","color":"blue","is_default":false}]' where id = pg_temp.g('a');
-- 1 only in A (admin); 2 in both; 3 active in A, removed from B; 4 invited to B by e-mail, a member of A; 5 only in B; 0 looks in on A as support
insert into public.group_members(group_id, user_id, email, role, status, is_support) values
  (pg_temp.g('a'), pg_temp.u(0), 'cm0@cm.test', 'admin', 'active', true), (pg_temp.g('a'), pg_temp.u(1), 'cm1@cm.test', 'admin', 'active', false), (pg_temp.g('a'), pg_temp.u(2), 'cm2@cm.test', 'admin', 'active', false),
  (pg_temp.g('a'), pg_temp.u(3), 'cm3@cm.test', 'member', 'active', false), (pg_temp.g('a'), pg_temp.u(4), 'cm4@cm.test', 'member', 'active', false),
  (pg_temp.g('b'), pg_temp.u(2), 'cm2@cm.test', 'member', 'active', false), (pg_temp.g('b'), pg_temp.u(3), 'cm3@cm.test', 'admin', 'removed', false), (pg_temp.g('b'), null, 'CM4@cm.test', 'member', 'invited', false), (pg_temp.g('b'), pg_temp.u(5), 'cm5@cm.test', 'admin', 'active', false),
  (pg_temp.g('c'), pg_temp.u(6), 'cm6@cm.test', 'member', 'active', false);
-- courses: "Oak" in both (two records), one shared with C, one B already lists too and A has corrected
insert into public.favorite_courses(id, user_id, name, data, group_id) values (pg_temp.k(1), pg_temp.u(1), 'Oak', '{"a":1}', pg_temp.g('a')), (pg_temp.k(2), pg_temp.u(5), 'Oak', '{"b":1}', pg_temp.g('b')), (pg_temp.k(3), pg_temp.u(1), 'Pine', '{}', pg_temp.g('a'));
insert into public.group_courses(group_id, course_id) values (pg_temp.g('a'), pg_temp.k(1)), (pg_temp.g('c'), pg_temp.k(1)), (pg_temp.g('b'), pg_temp.k(2)), (pg_temp.g('a'), pg_temp.k(3)), (pg_temp.g('a'), pg_temp.k(2));
insert into public.group_course_overrides(group_id, course_id, name, data) values (pg_temp.g('a'), pg_temp.k(2), 'Oak (Alpha)', '{}'), (pg_temp.g('a'), pg_temp.k(3), 'Pine fixed', '{}');
insert into public.course_change_requests(course_id, group_id, submitted_by, proposed_name, proposed_data) values (pg_temp.k(3), pg_temp.g('a'), pg_temp.u(1), 'Pine', '{}');
-- a Ryder Cup with a played session, its tee time, and club tee times with clashing numbers
insert into public.competitions(id, group_id, name, start_date, status, team_a_name, team_b_name, created_by) values (pg_temp.k(10), pg_temp.g('a'), 'Alpha Cup', '2027-01-05', 'active', 'Red', 'Blue', pg_temp.u(1));
insert into public.competition_players(competition_id, user_id, team_key, display_name) values (pg_temp.k(10), pg_temp.u(1), 'A', 'Cm 1'), (pg_temp.k(10), pg_temp.u(3), 'B', 'Cm 3');
insert into public.games(id, code, name, course, created_by, group_id, status, game_type, course_par, holes_meta, teams) values (pg_temp.k(20), '278020', 'Cup day', 'Oak', pg_temp.u(1), pg_temp.g('a'), 'ended', 'match', 72, '[]', '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'),
  (pg_temp.k(21), '278021', 'Saturday', 'Oak', pg_temp.u(1), pg_temp.g('a'), 'ended', 'stableford', 72, '[]', null);
insert into public.tee_times(id, group_id, created_by, seq, play_date, tee_off_times, status, kind, competition_id) values
  (pg_temp.k(30), pg_temp.g('a'), pg_temp.u(1), 2701, '2027-01-05', '{8:00}', 'upcoming', 'sat', pg_temp.k(10)), (pg_temp.k(31), pg_temp.g('a'), pg_temp.u(1), 2702, '2027-01-06', '{8:00}', 'upcoming', 'major', null),
  (pg_temp.k(32), pg_temp.g('a'), pg_temp.u(1), 2709, '2027-01-07', '{8:00}', 'upcoming', null, null), (pg_temp.k(33), pg_temp.g('b'), pg_temp.u(5), 2701, '2027-02-01', '{8:00}', 'upcoming', null, null), (pg_temp.k(34), pg_temp.g('b'), pg_temp.u(5), 2702, '2027-02-02', '{8:00}', 'upcoming', null, null);
insert into public.tee_time_rsvps(tee_time_id, user_id, choice, guest_names) values (pg_temp.k(30), pg_temp.u(1), 'in', '{}'), (pg_temp.k(31), pg_temp.u(3), 'in', '{Gus}');
insert into public.competition_sessions(id, competition_id, name, format, session_order, play_date, points_per_match, game_id, planned_match_count, tee_time_id) values (pg_temp.k(40), pg_temp.k(10), 'Day 1', 'match', 1, '2027-01-05', 1, pg_temp.k(20), 1, pg_temp.k(30));
insert into public.rounds(id, user_id, group_id, course, course_par, status, played_at) values (pg_temp.k(50), pg_temp.u(1), pg_temp.g('a'), 'Oak', 72, 'final', '2026-12-01');
-- Money: both have a General; A's holds an expense, an archived Bucket another, one is in none; a payment whose key B has too
delete from public.group_events where group_id in (pg_temp.g('a'), pg_temp.g('b'));
insert into public.group_events(id, group_id, name, event_type, status, is_general) values (pg_temp.k(60), pg_temp.g('a'), 'General', 'manual', 'open', true), (pg_temp.k(61), pg_temp.g('b'), 'General', 'manual', 'open', true), (pg_temp.k(62), pg_temp.g('a'), 'Florida', 'manual', 'open', false);
insert into public.group_guests(id, group_id, name, sponsor_user_id) values (pg_temp.k(70), pg_temp.g('a'), 'Gus', pg_temp.u(1));
insert into public.expenses(id, group_id, created_by, payer_user_id, description, category, amount_cents, split_type, event_id) values
  (pg_temp.k(80), pg_temp.g('a'), pg_temp.u(1), pg_temp.u(1), 'Balls', 'other', 3000, 'custom', pg_temp.k(60)), (pg_temp.k(81), pg_temp.g('a'), pg_temp.u(2), pg_temp.u(2), 'House', 'other', 9000, 'custom', pg_temp.k(62)),
  (pg_temp.k(82), pg_temp.g('a'), pg_temp.u(1), pg_temp.u(1), 'Tip', 'other', 1000, 'custom', null), (pg_temp.k(83), pg_temp.g('b'), pg_temp.u(5), pg_temp.u(5), 'Lunch', 'other', 2000, 'custom', pg_temp.k(61));
insert into public.expense_payers(expense_id, user_id, paid_cents) values (pg_temp.k(80), pg_temp.u(1), 3000), (pg_temp.k(81), pg_temp.u(2), 9000), (pg_temp.k(82), pg_temp.u(1), 1000), (pg_temp.k(83), pg_temp.u(5), 2000);
insert into public.expense_shares(expense_id, user_id, guest_id, share_cents, sponsor_user_id) values (pg_temp.k(80), pg_temp.u(2), null, 1500, null), (pg_temp.k(80), null, pg_temp.k(70), 1500, pg_temp.u(1)), (pg_temp.k(81), pg_temp.u(3), null, 9000, null), (pg_temp.k(82), pg_temp.u(2), null, 1000, null), (pg_temp.k(83), pg_temp.u(2), null, 2000, null);
insert into public.settlements(id, group_id, from_user_id, to_user_id, amount_cents, method, event_id, status, dedup_key) values (pg_temp.k(90), pg_temp.g('a'), pg_temp.u(3), pg_temp.u(2), 4000, 'cash', pg_temp.k(62), 'confirmed', 'same'), (pg_temp.k(91), pg_temp.g('b'), pg_temp.u(2), pg_temp.u(5), 500, 'cash', pg_temp.k(61), 'confirmed', 'same');
insert into public.settlement_allocations(settlement_id, group_id, expense_id, amount_cents) values (pg_temp.k(90), pg_temp.g('a'), pg_temp.k(81), 4000);
select set_config('bnn.event_admin', '1', true); update public.group_events set status = 'closed', closed_at = now() where id = pg_temp.k(62); select set_config('bnn.event_admin', '', true);
-- reports, invites, history
insert into public.club_reports(group_id, period_key, period_label, period_from, period_to) values (pg_temp.g('a'), '2026-H1', 'A', '2026-01-01', '2026-06-30'), (pg_temp.g('a'), '2026', 'A year', '2026-01-01', '2026-12-31'), (pg_temp.g('b'), '2026-H1', 'B', '2026-01-01', '2026-06-30');
insert into public.group_invites(group_id, invite_code, created_by, status) values (pg_temp.g('a'), 'CMINV1', pg_temp.u(1), 'active');
insert into public.group_activity(group_id, actor_user_id, action, summary) values (pg_temp.g('a'), pg_temp.u(1), 'x', 'y');
insert into public.feedback(user_id, kind, message, group_id) values (pg_temp.u(1), 'idea', 'm', pg_temp.g('a'));
insert into public.nudges(sender_id, recipient_id, group_id) values (pg_temp.u(1), pg_temp.u(2), pg_temp.g('a'));
update public.profiles set active_group_id = pg_temp.g('a') where id = pg_temp.u(1); update public.profiles set pending_group = pg_temp.g('a') where id = pg_temp.u(6);
insert into public.notifications(user_id, message, group_id, type, link) values (pg_temp.u(1), 'report', pg_temp.g('a'), 'x', '/?clubstory=2026&club=' || pg_temp.g('a'));

do $$
declare x record; said text; n int; before_ text; after_ text; audits int; got text; who int;
  bal constant text := $q$ select string_agg(u || '=' || c, ' ' order by u) from (select right(u::text, 1) u, sum(c) c from (
      select user_id u, paid_cents c from public.expense_payers p join public.expenses e on e.id = p.expense_id where e.id::text like '27801000%' union all
      select coalesce(user_id, sponsor_user_id), -share_cents from public.expense_shares s join public.expenses e on e.id = s.expense_id where e.id::text like '27801000%' union all
      select from_user_id, amount_cents from public.settlements where id::text like '27801000%' union all select to_user_id, -amount_cents from public.settlements where id::text like '27801000%') y group by 1) z $q$;
begin
  perform set_config('request.headers', '{"x-bnn-scoring-device":"27809999-0000-0000-0000-000000000001"}', true);
  execute bal into before_; select count(*) into audits from public.money_audit where expense_id::text like '27801000%';
  for x in select * from (values (1, 'a', 'b', '%Only a system admin%'), (0, 'a', 'a', '%must differ%'), (0, 'a', 'd', '%test club%'), (0, 'd', 'b', '%test club%'), (0, 'a', 'e', '%isn''t an active club%'), (0, 'a', 'f', '%no longer exists%')) v(caller, s, t, want) loop
    perform set_config('request.jwt.claim.sub', pg_temp.u(x.caller)::text, true); perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(x.caller), 'role', 'authenticated')::text, true);
    said := null; begin execute 'set local role authenticated'; perform public.admin_merge_group(('27800000-0000-0000-0000-00000000c1b' || x.s)::uuid, ('27800000-0000-0000-0000-00000000c1b' || x.t)::uuid); exception when others then said := sqlerrm; end; execute 'reset role';
    if said is null or said not like x.want then raise exception 'FAIL % into %: %', x.s, x.t, coalesce(said, 'merged'); end if;
  end loop;
  if (select count(*) from public.tee_times where group_id = pg_temp.g('a')) <> 3 then raise exception 'FAIL a refusal changed something'; end if;

  select count(*) into who from public.notifications;
  perform set_config('request.jwt.claim.sub', pg_temp.u(0)::text, true); perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(0), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated'; perform public.admin_merge_group('27800000-0000-0000-0000-00000000c1ba', '27800000-0000-0000-0000-00000000c1bb'); execute 'reset role';
  if exists (select 1 from public.groups where id = pg_temp.g('a')) then raise exception 'FAIL A is still there'; end if;

  if (select count(*) from public.notifications) <> who then raise exception 'FAIL somebody was sent a notice: %', (select string_agg(message, ' | ') from public.notifications where message like '%joined%'); end if;
  if not exists (select 1 from public.notifications where link = '/?clubstory=2026&club=' || pg_temp.g('b')) or (select pending_group from public.profiles where id = pg_temp.u(6)) is distinct from pg_temp.g('b') then raise exception 'FAIL a link or a waiting sign-up'; end if;
  select string_agg(coalesce(right(user_id::text, 1), '?') || role || ':' || status || case when is_support then ' support' else '' end, ', ' order by user_id) into got from public.group_members where group_id = pg_temp.g('b');
  if got is distinct from '1admin:active, 2member:active, 3member:active, 4member:active, 5admin:active' then raise exception 'FAIL members: %', got; end if;
  select string_agg(right(id::text, 2) || '#' || seq, ' ' order by id) into got from public.tee_times where group_id = pg_temp.g('b');
  if got is distinct from '30#2710 31#2711 32#2709 33#2701 34#2702' then raise exception 'FAIL tee times: %', got; end if;
  if (select competition_id from public.tee_times where id = pg_temp.k(30)) is distinct from pg_temp.k(10) or (select count(*) from public.tee_time_rsvps where tee_time_id in (pg_temp.k(30), pg_temp.k(31))) <> 2
     or (select guest_names from public.tee_time_rsvps where tee_time_id = pg_temp.k(31)) <> '{Gus}' then raise exception 'FAIL sign-ups or the Cup''s tee time'; end if;
  select string_agg(h ->> 'label' || case when (h ->> 'is_default')::boolean then '*' else '' end, ', ') into got from public.groups g, jsonb_array_elements(g.tee_kinds) h where g.id = pg_temp.g('b');
  if got is distinct from 'Club game*, Major, Friendly, Saturday' then raise exception 'FAIL tee time types: %', got; end if;
  if (select c.group_id from public.competitions c join public.competition_sessions s on s.competition_id = c.id where s.game_id = pg_temp.k(20) and s.tee_time_id = pg_temp.k(30)) is distinct from pg_temp.g('b')
     or (select count(*) from public.competition_players where competition_id = pg_temp.k(10)) <> 2 then raise exception 'FAIL the Ryder Cup'; end if;
  if (select count(*) from public.games where group_id = pg_temp.g('b')) <> 2 or (select group_id from public.rounds where id = pg_temp.k(50)) is distinct from pg_temp.g('b') then raise exception 'FAIL games and rounds'; end if;

  execute bal into after_; if before_ is distinct from after_ then raise exception 'FAIL balances: % -> %', before_, after_; end if;
  select string_agg(name || ':' || status || case when is_general then '*' else '' end, ', ' order by id) into got from public.group_events where group_id = pg_temp.g('b');
  if got is distinct from 'General (Alpha):open, General:open*, Florida:closed' then raise exception 'FAIL Buckets: %', got; end if;
  if (select count(*) from public.expenses where group_id = pg_temp.g('b')) <> 4 or (select event_id from public.expenses where id = pg_temp.k(81)) is distinct from pg_temp.k(62) or (select count(*) from public.settlements where group_id = pg_temp.g('b')) <> 2
     or (select group_id from public.settlement_allocations where settlement_id = pg_temp.k(90)) is distinct from pg_temp.g('b') or (select group_id from public.group_guests where id = pg_temp.k(70)) is distinct from pg_temp.g('b') then raise exception 'FAIL Money'; end if;
  if (select count(*) from public.money_audit where expense_id::text like '27801000%') <> audits then raise exception 'FAIL moving an expense reads as editing it'; end if;
  -- the seal on an archived Bucket is back, and nothing else gets through it
  said := null; begin update public.expenses set amount_cents = 1 where id = pg_temp.k(81); exception when others then said := sqlerrm; end; if said is null or said not like '%closed event%' then raise exception 'FAIL an archived Bucket is open to changes: %', said; end if;
  perform set_config('bnn.club_merge', '1', true); said := null; begin update public.expenses set amount_cents = 1, group_id = pg_temp.g('c') where id = pg_temp.k(81); exception when others then said := sqlerrm; end; perform set_config('bnn.club_merge', '', true);
  if said is null or said not like '%closed event%' then raise exception 'FAIL more than the club changed: %', said; end if;

  select string_agg(right(gc.group_id::text, 1) || ':' || c.name || right(c.id::text, 1), ' ' order by gc.group_id, c.id) into got from public.group_courses gc join public.favorite_courses c on c.id = gc.course_id where gc.group_id in (pg_temp.g('b'), pg_temp.g('c'));
  if got is distinct from 'b:Oak2 b:Pine3 c:Oak1' then raise exception 'FAIL courses: %', got; end if;
  select string_agg(name, ', ') into got from public.group_course_overrides where group_id = pg_temp.g('b'); if got is distinct from 'Pine fixed' then raise exception 'FAIL corrections: %', got; end if;
  select string_agg(period_label, ', ' order by period_key) into got from public.club_reports where group_id = pg_temp.g('b'); if got is distinct from 'A year, B' then raise exception 'FAIL reports: %', got; end if;
  if (select active_group_id from public.profiles where id = pg_temp.u(1)) is distinct from pg_temp.g('b') or not exists (select 1 from public.group_invites where invite_code = 'CMINV1' and group_id = pg_temp.g('b')) or not exists (select 1 from public.course_change_requests where group_id = pg_temp.g('b'))
     or not exists (select 1 from public.nudges where group_id = pg_temp.g('b')) or not exists (select 1 from public.feedback where group_id = pg_temp.g('b')) or not exists (select 1 from public.group_activity where group_id = pg_temp.g('b')) then raise exception 'FAIL invites or history'; end if;
  if (select count(*) from public.group_members where group_id = pg_temp.g('c')) <> 1 then raise exception 'FAIL a bystander club changed'; end if;
  for x in select c.table_name t from information_schema.columns c join information_schema.tables b using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'group_id' and b.table_type = 'BASE TABLE' loop
    execute format('select count(*) from public.%I where group_id = $1', x.t) into n using pg_temp.g('a'); if n > 0 then raise exception 'FAIL % rows of % still name the merged club', n, x.t; end if;
  end loop;
  -- the hundredth tee time of a year, and the next
  insert into public.tee_times(group_id, created_by, seq, play_date, tee_off_times, status) values (pg_temp.g('c'), pg_temp.u(6), 2799, '2027-12-30', '{8:00}', 'upcoming');
  insert into public.tee_times(group_id, created_by, play_date, tee_off_times, status) values (pg_temp.g('c'), pg_temp.u(6), '2027-12-30', '{8:00}', 'upcoming'), (pg_temp.g('c'), pg_temp.u(6), '2027-12-31', '{8:00}', 'upcoming'), (pg_temp.g('c'), pg_temp.u(6), '2028-01-01', '{8:00}', 'upcoming');
  select string_agg(seq::text, ' ' order by play_date, seq) into got from public.tee_times where group_id = pg_temp.g('c'); if got is distinct from '2799 27100 27101 2801' then raise exception 'FAIL numbers after 99: %', got; end if;
  raise notice 'CLUB_MERGE_PASS';
end $$;
rollback;
