-- assert-test-clubs.sql — 0231 (212.70): a test club's quarterly report is never emailed; 0249 (212.151): its scrambles
-- and alternate-shot games are not team rounds (Season Wrapped, the club card) (the app drops test clubs' games
-- from head-to-head and Season Wrapped — lib/test-clubs; Rounds-based stats: 0106 — but see 0251 / assert-test-club-rounds: the rule was lost 0109..0250).
begin;
insert into auth.users(id, email) values ('23100000-0000-0000-0000-0000000000a0', 'owner-tc@w.test');
insert into public.profiles(id, display_name, account_status, email, club_report_emails, is_owner) values ('23100000-0000-0000-0000-0000000000a0', 'Owner', 'active', 'owner-tc@w.test', true, true);
insert into public.groups(id, name, created_by, is_test) values ('23100000-0000-0000-0000-00000000c1b0', 'Real Club', '23100000-0000-0000-0000-0000000000a0', false),
  ('23100000-0000-0000-0000-00000000c1b1', 'App Testing', '23100000-0000-0000-0000-0000000000a0', true);
insert into public.group_members(group_id, user_id, email, role, status) values ('23100000-0000-0000-0000-00000000c1b0', '23100000-0000-0000-0000-0000000000a0', 'owner-tc@w.test', 'admin', 'active'),
  ('23100000-0000-0000-0000-00000000c1b1', '23100000-0000-0000-0000-0000000000a0', 'owner-tc@w.test', 'admin', 'active');
insert into public.club_reports(id, group_id, period_key, period_label, period_from, period_to, snapshot, published_at) values
  ('23101000-0000-0000-0000-000000000001', '23100000-0000-0000-0000-00000000c1b0', '2026-Q3', 'Q3 2026', '2026-07-01', '2026-09-30', '{}'::jsonb, now()),
  ('23101000-0000-0000-0000-000000000002', '23100000-0000-0000-0000-00000000c1b1', '2026-Q3', 'Q3 2026', '2026-07-01', '2026-09-30', '{}'::jsonb, now());
-- 0249: a scramble in each club, the owner's team scoring 9 holes — a team round in the real club only
insert into public.games(id, group_id, created_by, name, course, code, game_type, status, played_at, holes_meta, course_par, foursomes) values
  ('23102000-0000-0000-0000-000000000001', '23100000-0000-0000-0000-00000000c1b0', '23100000-0000-0000-0000-0000000000a0', 'S', 'C', '231001', 'scramble', 'ended', '2026-06-01',
   (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, '[{"id":"f1","a":["23100000-0000-0000-0000-0000000000a0"],"b":[]}]'),
  ('23102000-0000-0000-0000-000000000002', '23100000-0000-0000-0000-00000000c1b1', '23100000-0000-0000-0000-0000000000a0', 'S', 'C', '231002', 'scramble', 'ended', '2026-06-02',
   (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, '[{"id":"f1","a":["23100000-0000-0000-0000-0000000000a0"],"b":[]}]');
insert into public.game_players(id, game_id, user_id, display_name, tee_group) values
  ('23103000-0000-0000-0000-000000000001', '23102000-0000-0000-0000-000000000001', '23100000-0000-0000-0000-0000000000a0', 'Owner', 1),
  ('23103000-0000-0000-0000-000000000002', '23102000-0000-0000-0000-000000000002', '23100000-0000-0000-0000-0000000000a0', 'Owner', 1);
insert into public.game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes)
  select gid, 'f1', 'a', i, 4 from unnest(array['23102000-0000-0000-0000-000000000001'::uuid, '23102000-0000-0000-0000-000000000002'::uuid]) gid, generate_series(0, 8) i;
do $$
declare n_real int; n_test int; t_real int; t_test int;
begin
  select count(*) into n_real from public.due_club_report_emails(50) d where d.group_id = '23100000-0000-0000-0000-00000000c1b0';
  select count(*) into n_test from public.due_club_report_emails(50) d where d.group_id = '23100000-0000-0000-0000-00000000c1b1';
  if n_real <> 1 then raise exception 'the real club''s report should be due for its owner (got %)', n_real; end if;
  if n_test <> 0 then raise exception 'the TEST club''s report must never be emailed (got %)', n_test; end if;
  select count(*) into t_real from public.team_rounds_in_year(2026) t where t.group_id = '23100000-0000-0000-0000-00000000c1b0';
  select count(*) into t_test from public.team_rounds_in_year(2026) t where t.group_id = '23100000-0000-0000-0000-00000000c1b1';
  if t_real <> 1 then raise exception 'the real club''s scramble should be a team round (got %)', t_real; end if;
  if t_test <> 0 then raise exception 'a TEST club''s scramble must not be a team round (got %)', t_test; end if;
  raise notice 'TEST_CLUBS_PASS a test club''s report is never emailed and its scrambles are not team rounds; a real club''s are';
end $$;
rollback;
