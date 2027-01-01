-- assert-scoring-takeover.sql — 0248 (212.150): the organizer OR a system admin takes over a group's scoring on a live game,
-- fixes any card in it (scores and stats), and hands it back; one holder at a time; the holder is recorded server-side only.
begin;
insert into auth.users(id, email) values
 ('24800000-0000-0000-0000-0000000000a0', 'org@w.test'), ('24800000-0000-0000-0000-0000000000a1', 'player@w.test'),
 ('24800000-0000-0000-0000-0000000000a2', 'cadmin@w.test'), ('24800000-0000-0000-0000-0000000000a3', 'member@w.test'),
 ('24800000-0000-0000-0000-0000000000a4', 'outsider@w.test'), ('24800000-0000-0000-0000-0000000000a5', 'sysadmin@w.test');
insert into public.profiles(id, display_name, account_status, is_admin)
select id, split_part(email, '@', 1), 'active', email like 'sysadmin@%' from auth.users where email like '%@w.test';
insert into public.groups(id, name, created_by) values ('24800000-0000-0000-0000-00000000c1b0', 'Who Club', '24800000-0000-0000-0000-0000000000a2');
insert into public.group_members(group_id, user_id, email, role, status)
select '24800000-0000-0000-0000-00000000c1b0', id, email, case when email like 'cadmin@%' then 'admin' else 'member' end, 'active'
  from auth.users where email in ('org@w.test', 'player@w.test', 'cadmin@w.test', 'member@w.test');
insert into public.scoring_devices(user_id, token) select id, id from auth.users where email like '%@w.test';

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', json_build_object('x-bnn-scoring-device', u)::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true); end $$;
-- did the server let this person do it? (always rolled back, so every attempt starts from the same game)
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;

do $$
declare org uuid := '24800000-0000-0000-0000-0000000000a0'; adm uuid := '24800000-0000-0000-0000-0000000000a5'; outs uuid := '24800000-0000-0000-0000-0000000000a4'; pl uuid := '24800000-0000-0000-0000-0000000000a1'; mem uuid := '24800000-0000-0000-0000-0000000000a3';
  g uuid := '24801000-0000-0000-0000-000000000001';
  orow uuid := '24802000-0000-0000-0000-000000000001'; prow uuid := '24802000-0000-0000-0000-000000000002'; mrow uuid := '24802000-0000-0000-0000-000000000003';
  guest2 uuid := '24802000-0000-0000-0000-000000000004'; guest1 uuid := '24802000-0000-0000-0000-000000000005';
  holes jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i);
  v int; c_rows int; got boolean; bad text := ''; c record; phase text;
begin
  perform pg_temp.as_user(org);
  perform public.create_game_complete(jsonb_build_object('id', g, 'code', '248001', 'name', 'G', 'course', 'C', 'holes_meta', holes, 'course_par', 72, 'game_type', 'fourball', 'group_id', '24800000-0000-0000-0000-00000000c1b0',
      'teams', '[{"key":"A","name":"Reds"},{"key":"B","name":"Blues"}]'::jsonb),
    jsonb_build_array(jsonb_build_object('id', orow, 'user_id', org, 'display_name', 'Org'), jsonb_build_object('id', prow, 'user_id', pl, 'display_name', 'Player'), jsonb_build_object('id', mrow, 'user_id', mem, 'display_name', 'Member')),
    jsonb_build_array(jsonb_build_object('player', orow, 'team', 'A'), jsonb_build_object('player', prow, 'team', 'B'), jsonb_build_object('player', mrow, 'team', 'B')),
    jsonb_build_array(jsonb_build_object('player', orow, 'group', 1), jsonb_build_object('player', prow, 'group', 2), jsonb_build_object('player', mrow, 'group', 2)), null, true);
  perform pg_temp.as_maintenance();
  insert into public.game_players(id, game_id, display_name, is_guest, tee_group, team) values (guest2, g, 'Guest Two', true, 2, 'A'), (guest1, g, 'Guest One', true, 1, 'B');
  v := (select scoring_version from public.games where id = g);
  update public.game_players set is_marker = true where id = mrow;   -- the member keeps score for group 2

  -- who may take over: not a player, not an outsider; the organizer and a system admin may
  perform pg_temp.as_user(pl);   got := pg_temp.allowed(format('select public.organizer_take_group_scoring(%L, 2::smallint)', g)); perform pg_temp.as_maintenance();
  if got then bad := bad || E'\n  a player took over a group'; end if;
  perform pg_temp.as_user(outs); got := pg_temp.allowed(format('select public.organizer_take_group_scoring(%L, 2::smallint)', g)); perform pg_temp.as_maintenance();
  if got then bad := bad || E'\n  an outsider took over a group'; end if;

  -- the system admin takes over group 2 from its scorer, who is told
  perform pg_temp.as_user(adm); perform public.organizer_take_group_scoring(g, 2::smallint); perform pg_temp.as_maintenance();
  if (select organizer_scoring_holders ->> '2' from public.games where id = g) is distinct from adm::text or not (select 2 = any(organizer_scoring_groups) from public.games where id = g) then
    bad := bad || E'\n  the admin''s take-over was not recorded'; end if;
  if (select is_marker from public.game_players where id = mrow) then bad := bad || E'\n  the old scorer is still the marker'; end if;
  if not exists (select 1 from public.notifications where user_id = mem and type = 'scoring_taken_over') then bad := bad || E'\n  the old scorer was not told'; end if;

  for c in select * from (values
    ('admin fixes the player''s score',              adm, prow, false, '{"scores":[4]}',            true),
    ('admin fixes the player''s putts and penalties', adm, prow, false, '{"putts":[2],"penalties":[null]}', true),
    ('organizer saves a score the admin holds',      org, prow, false, '{"scores":[3]}',            false),
    ('old scorer saves a score in the held group',   mem, prow, false, '{"scores":[5]}',            false),
    ('old scorer still saves own stats',             mem, mrow, true,  '{"putts":[1]}',             true),
    ('admin saves a score in a group it does not hold', adm, orow, false, '{"scores":[4]}',         false)
  ) as t(what, actor, prow_id, stats_only, patch, want) loop
    perform pg_temp.as_user(c.actor);
    got := pg_temp.allowed(format('select public.save_game_score_bundle(%L::uuid, %s, %L::jsonb, %L)', c.prow_id, v, c.patch, c.stats_only));
    perform pg_temp.as_maintenance();
    if got is distinct from c.want then bad := bad || format(E'\n  %s was %s (expected %s)', c.what, case when got then 'ALLOWED' else 'refused' end, case when c.want then 'allowed' else 'refused' end); end if;
  end loop;

  -- nobody in the group claims it back while it is held
  perform pg_temp.as_user(mem); got := pg_temp.allowed(format('select public.claim_group_marker(%L)', g)); perform pg_temp.as_maintenance();
  if got then bad := bad || E'\n  a group member claimed a held group'; end if;
  -- the organizer can't name a holder directly (kept silently)
  perform pg_temp.as_user(org); update public.games set organizer_scoring_holders = jsonb_build_object('2', pl) where id = g; perform pg_temp.as_maintenance();
  if (select organizer_scoring_holders ->> '2' from public.games where id = g) is distinct from adm::text then bad := bad || E'\n  a direct write changed the holder'; end if;
  -- 0249: the held groups can't be changed directly either (the organizer dropping group 2 by API write is ignored)
  perform pg_temp.as_user(org); update public.games set organizer_scoring_groups = '{}' where id = g; perform pg_temp.as_maintenance();
  if not (select 2 = any(organizer_scoring_groups) from public.games where id = g) then bad := bad || E'\n  a direct write released a held group'; end if;

  -- the organizer takes it over from the admin; the admin can no longer save; a player can't hand it back; the admin can
  perform pg_temp.as_user(org); perform public.organizer_take_group_scoring(g, 2::smallint); perform pg_temp.as_maintenance();
  if (select organizer_scoring_holders ->> '2' from public.games where id = g) is distinct from org::text then bad := bad || E'\n  the organizer did not take over from the admin'; end if;
  if not exists (select 1 from public.notifications where user_id = adm and type = 'scoring_taken_over' and message like '%from you.') then bad := bad || E'\n  the admin who lost the group was not told'; end if;
  perform pg_temp.as_user(adm); got := pg_temp.allowed(format('select public.save_game_score_bundle(%L::uuid, %s, %L::jsonb, false)', prow, v, '{"scores":[6]}')); perform pg_temp.as_maintenance();
  if got then bad := bad || E'\n  the admin saved after the organizer took over'; end if;
  perform pg_temp.as_user(pl); got := pg_temp.allowed(format('select public.organizer_release_group_scoring(%L, 2::smallint)', g)); perform pg_temp.as_maintenance();
  if got then bad := bad || E'\n  a player handed back a held group'; end if;
  perform pg_temp.as_user(adm); perform public.organizer_release_group_scoring(g, 2::smallint); perform pg_temp.as_maintenance();
  if (select (2 = any(organizer_scoring_groups)) or organizer_scoring_holders ? '2' from public.games where id = g) then bad := bad || E'\n  hand-back left the group held'; end if;
  perform pg_temp.as_user(mem); got := pg_temp.allowed(format('select public.claim_group_marker(%L)', g)); perform pg_temp.as_maintenance();
  if not got then bad := bad || E'\n  after hand-back the group could not choose a scorer'; end if;

  -- "I'll keep score" after a take-over is refused and leaves no marker. (The simultaneous case is serialised by 0249's
  -- KEY SHARE lock on the game row against the take-over's FOR UPDATE — a lock-order property this one-session test can't
  -- exercise; this checks the outcome the lock guarantees.)
  perform pg_temp.as_user(adm); perform public.organizer_take_group_scoring(g, 2::smallint); perform pg_temp.as_maintenance();
  perform pg_temp.as_user(mem); got := pg_temp.allowed(format('select public.claim_group_marker(%L)', g)); perform pg_temp.as_maintenance();
  if got then bad := bad || E'\n  a claim after a take-over was allowed'; end if;
  if exists (select 1 from public.game_players where game_id = g and tee_group = 2 and is_marker) then bad := bad || E'\n  a held group has a marker'; end if;
  perform pg_temp.as_user(adm); perform public.organizer_release_group_scoring(g, 2::smallint); perform pg_temp.as_maintenance();

  -- a hold ends with the game: an admin who never handed back can't write the group's rows once it has ended
  update public.game_players set is_marker = false where game_id = g;
  perform pg_temp.as_user(adm); perform public.organizer_take_group_scoring(g, 2::smallint); perform pg_temp.as_maintenance();
  update public.games set status = 'ended' where id = g;
  perform pg_temp.as_user(adm);
  -- 0272: an admin may correct an ended game, but only through the save function (assert-club-admins-fix-scores); straight to the table is refused
  begin update public.game_players set putts = '[1]'::jsonb where id = prow; get diagnostics c_rows = row_count; exception when others then c_rows := 0; end;
  perform pg_temp.as_maintenance();
  if c_rows <> 0 then bad := bad || E'\n  the holder still wrote straight to the table after the game ended'; end if;

  if bad is distinct from '' then raise exception 'SCORING TAKEOVER mismatch:%', bad; end if;
  raise notice 'SCORING_TAKEOVER_PASS admin and organizer take over (players and outsiders refused), holder recorded and told, holder fixes scores and stats, others refused, no claim while held, no direct holder write, take-over between organizer and admin, hand-back by admin';
end $$;
rollback;
