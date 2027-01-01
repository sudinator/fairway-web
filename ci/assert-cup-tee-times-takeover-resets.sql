-- assert-cup-tee-times-takeover-resets.sql — 0274 (212.217). People: 0 admin and Cup organizer, 1 and 2 in the Cup, 3 and 4 in the club but not the Cup.
begin;
insert into auth.users(id, email) select ('27400000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'd' || i || '@ct.test' from generate_series(0, 4) i;
insert into public.profiles(id, display_name, account_status, handicap_index) select id, 'D' || substr(email, 2, 1) || ' Player', 'active', 10 from auth.users where email like 'd%@ct.test'
  on conflict (id) do update set display_name = excluded.display_name, account_status = 'active';
insert into public.groups(id, name, created_by) values ('27400000-0000-0000-0000-00000000c1b0', 'CT Club', '27400000-0000-0000-0000-000000000000');
insert into public.group_members(group_id, user_id, email, role, status) select '27400000-0000-0000-0000-00000000c1b0', id, email, case when email = 'd0@ct.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'd%@ct.test';
insert into public.scoring_devices(user_id, token) select id, '27409999-0000-0000-0000-000000000001' from auth.users where email like 'd%@ct.test';
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('27400000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
create or replace function pg_temp.as_user(i int) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', pg_temp.u(i)::text, true); perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(i), 'role', 'authenticated')::text, true);
  perform set_config('request.headers', '{"x-bnn-scoring-device":"27409999-0000-0000-0000-000000000001"}', true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true); end $$;
create or replace function pg_temp.said(q text) returns text language plpgsql as $$
begin execute q; raise exception 'BNN_OK'; exception when others then return case when sqlerrm = 'BNN_OK' then 'ok' else sqlerrm end; end $$;
create or replace function pg_temp.want(what text, got text, pat text) returns void language plpgsql as $$
begin if got is null or got not like pat then raise exception 'FAIL %: %', what, got; end if; end $$;
create or replace function pg_temp.field(t uuid) returns text language sql security definer as $$
  select coalesce(string_agg(right(user_id::text, 1) || ':' || choice || '+' || cardinality(coalesce(guest_names, '{}')), ' ' order by user_id), '-') from public.tee_time_rsvps where tee_time_id = t $$;
do $$
declare club uuid := '27400000-0000-0000-0000-00000000c1b0'; cup uuid; tt uuid; tt2 uuid; tt3 uuid; s uuid; g uuid := '27401000-0000-0000-0000-000000000001'; g2 uuid := '27401000-0000-0000-0000-000000000002'; n int; x text;
  meta jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i); rsvp text := 'select public.upsert_tee_time_rsvp(%L, %L, %L, %L)';
begin
  perform pg_temp.as_user(0);
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', (now() + interval '9 days')::date, 'Red', 'Blue', jsonb_build_array(jsonb_build_object('user_id', pg_temp.u(0), 'team_key', 'A', 'display_name', 'D0'),
    jsonb_build_object('user_id', pg_temp.u(1), 'team_key', 'A', 'display_name', 'D1'), jsonb_build_object('user_id', pg_temp.u(2), 'team_key', 'B', 'display_name', 'D2')));
  insert into public.tee_times(group_id, created_by, course, play_date, max_spots, competition_id) values (club, pg_temp.u(0), 'Oak', (now() + interval '9 days')::date, 12, cup) returning id into tt;
  insert into public.tee_times(group_id, created_by, course, play_date, max_spots) values (club, pg_temp.u(0), 'Pine', (now() + interval '10 days')::date, 12) returning id into tt2;
  insert into public.tee_times(group_id, created_by, course, play_date, max_spots) values (club, pg_temp.u(0), 'Elm', (now() + interval '11 days')::date, 12) returning id into tt3;

  -- 1. no guests on a Cup tee time: the member, the organizer for him, and straight to the table; a club tee time takes them
  perform pg_temp.as_user(1); perform pg_temp.want('a guest on a Cup tee time', pg_temp.said(format(rsvp, tt, pg_temp.u(1), 'in', '{Sam}')), 'Ryder Cup tee time: players only%');
  perform public.upsert_tee_time_rsvp(tt, pg_temp.u(1), 'in', '{}'); perform pg_temp.want('straight to the table', pg_temp.said(format('update public.tee_time_rsvps set guest_names = %L where tee_time_id = %L', '{Sam}', tt)), 'Ryder Cup tee time: players only%');
  perform pg_temp.as_user(0); perform pg_temp.want('by the organizer', pg_temp.said(format(rsvp, tt, pg_temp.u(2), 'in', '{Sam}')), 'Ryder Cup tee time: players only%');
  -- one from before 0274 stays until it is taken off, and the organizer's change to that sign-up goes through
  perform pg_temp.as_maintenance(); perform set_config('session_replication_role', 'replica', true); update public.tee_time_rsvps set guest_names = '{Sam,Joe}' where tee_time_id = tt; perform set_config('session_replication_role', 'origin', true);
  perform pg_temp.as_user(0); perform public.upsert_tee_time_rsvp(tt, pg_temp.u(1), 'in', '{Sam,Joe}'); perform public.upsert_tee_time_rsvp(tt, pg_temp.u(1), 'in', '{Sam}');
  perform pg_temp.want('one more', pg_temp.said(format(rsvp, tt, pg_temp.u(1), 'in', '{Sam,Joe}')), 'Ryder Cup tee time: players only%');
  perform pg_temp.as_user(1); perform public.upsert_tee_time_rsvp(tt2, pg_temp.u(1), 'in', '{Sam,Joe}'); perform pg_temp.as_user(2); perform public.upsert_tee_time_rsvp(tt2, pg_temp.u(2), 'maybe', '{}');
  perform pg_temp.as_user(3); perform public.upsert_tee_time_rsvp(tt2, pg_temp.u(3), 'in', '{}'); perform pg_temp.as_user(4); perform public.upsert_tee_time_rsvp(tt2, pg_temp.u(4), 'out', '{}');
  if pg_temp.field(tt2) <> '1:in+2 2:maybe+0 3:in+0 4:out+0' then raise exception 'FAIL: before: %', pg_temp.field(tt2); end if;

  -- 2. picked for a session: the Cup's own from then on; the others and the guests come off, whoever was In or Maybe is told once
  perform pg_temp.as_user(0);
  insert into public.competition_sessions(competition_id, session_order, name, format, play_date, points_per_match, planned_match_count, tee_time_id) values (cup, 1, 'S1', 'match', (now() + interval '10 days')::date, 1, 1, tt2) returning id into s;
  perform pg_temp.as_maintenance();
  if (select competition_id from public.tee_times where id = tt2) is distinct from cup then raise exception 'FAIL: still a club tee time'; end if;
  if pg_temp.field(tt2) <> '1:in+0 2:maybe+0' then raise exception 'FAIL: after: %', pg_temp.field(tt2); end if;
  select string_agg(right(user_id::text, 1) || ' ' || message, ' | ') into x from public.notifications where message like '%you''re no longer signed up%';
  if (select count(*) from public.notifications where message like '%now a Ryder Cup tee time: players only, so Sam and Joe are no longer signed up. You still are.' and user_id = pg_temp.u(1)) <> 1 or (select count(*) from public.notifications where message like '%now a Ryder Cup tee time%') <> 1 then raise exception 'FAIL: the host is told'; end if;
  if x is null or x not like '3 Tee time #% at Pine, %, is now for the players in Trip Cup only, so you''re no longer signed up.' or x like '%|%' then raise exception 'FAIL: who was told: %', x; end if;
  perform pg_temp.as_user(3); perform pg_temp.want('not in the Cup', pg_temp.said(format(rsvp, tt2, pg_temp.u(3), 'in', '{}')), 'active group member required');
  -- a session given a club tee time before 0274: converted when it is next saved
  perform pg_temp.as_maintenance(); perform set_config('session_replication_role', 'replica', true); update public.tee_times set competition_id = null where id = tt2; perform set_config('session_replication_role', 'origin', true);
  perform pg_temp.as_user(0); update public.competition_sessions set name = 'S1b', tee_time_id = tt2 where id = s;
  if (select competition_id from public.tee_times where id = tt2) is distinct from cup then raise exception 'FAIL: one picked before 0274 is converted when the session is saved'; end if;
  perform pg_temp.as_user(1); perform pg_temp.want('a guest there', pg_temp.said(format(rsvp, tt2, pg_temp.u(1), 'in', '{Sam}')), 'Ryder Cup tee time: players only%');
  -- edited into a Cup tee time: the same
  perform pg_temp.as_user(3); perform public.upsert_tee_time_rsvp(tt3, pg_temp.u(3), 'maybe', '{}'); perform pg_temp.as_user(1); perform public.upsert_tee_time_rsvp(tt3, pg_temp.u(1), 'in', '{Sam}');
  perform pg_temp.as_user(0); update public.tee_times set captain_user_id = pg_temp.u(3) where id = tt3; update public.tee_times set competition_id = cup where id = tt3;
  perform pg_temp.as_maintenance(); if pg_temp.field(tt3) <> '1:in+0' or (select captain_user_id from public.tee_times where id = tt3) is not null then raise exception 'FAIL: edited: %', pg_temp.field(tt3); end if;
  if (select count(*) from public.notifications where user_id = pg_temp.u(3) and message like '%at Elm%no longer signed up%') <> 1 then raise exception 'FAIL: edited: not told'; end if;

  -- 3. somebody in the group takes over: the old scorer is told once, the new one isn't
  insert into public.games(id, name, code, group_id, created_by, game_type, status, holes_meta, course, course_par, players_notified_at) values (g, 'Str', '740001', club, pg_temp.u(0), 'stroke', 'active', meta, 'Oak', 72, now()), (g2, 'Scr', '740002', club, pg_temp.u(0), 'scramble', 'active', meta, 'Oak', 72, now());
  insert into public.game_players(game_id, user_id, display_name, tee_group, rating, slope, course_handicap, handicap_index, is_marker) select g, pg_temp.u(i), 'D' || i, 1, 72, 113, 10, 10, i = 1 from unnest(array[0, 1, 2]) i;
  perform pg_temp.as_user(2); perform public.claim_group_marker(g); perform public.claim_group_marker(g);
  perform pg_temp.as_maintenance();
  select string_agg(right(user_id::text, 1) || ' ' || message || ' / ' || detail, ' | ') into x from public.notifications where type = 'scoring_taken_over';
  if x is distinct from '1 D2 Player took over scoring for Group 1 in "Str". / D2 Player''s card counts now. Scores your phone hadn''t sent aren''t added. You can still enter your own stats.' then raise exception 'FAIL: takeover: %', x; end if;

  -- everybody scores their own: nobody is told that somebody took over, and nobody keeps the card
  delete from public.notifications where type = 'scoring_taken_over'; update public.games set marker_user_id = pg_temp.u(0) where id = g; perform pg_temp.as_user(1); perform public.everyone_scores_own(g); perform pg_temp.as_maintenance();
  if exists (select 1 from public.notifications where type = 'scoring_taken_over') or exists (select 1 from public.game_players where game_id = g and is_marker) or (select marker_user_id from public.games where id = g) is not null then raise exception 'FAIL: everyone scores their own'; end if;
  update public.games set marker_user_id = pg_temp.u(1) where id = g2; perform pg_temp.as_user(2); perform public.claim_marker(g2); perform public.claim_marker(g2); perform pg_temp.as_maintenance();
  if (select count(*) from public.notifications where type = 'scoring_taken_over' and user_id = pg_temp.u(1) and message = 'D2 Player took over scoring in "Scr".') <> 1 or (select marker_user_id from public.games where id = g2) <> pg_temp.u(2) then raise exception 'FAIL: takeover without groups'; end if;

  -- 4. resets: one line, only when there was something, with who did it; readable with the rest
  perform pg_temp.as_user(0); perform public.reset_game_scores(g2); perform pg_temp.as_maintenance(); if exists (select 1 from public.score_audit where game_id = g2) then raise exception 'FAIL: an empty reset was logged'; end if;
  insert into public.game_alt_shot_scores(game_id, foursome_id, side, hole_index, strokes) values (g2, 'f1', 'a', 0, 5);
  perform pg_temp.as_user(0); perform public.reset_game_scores(g2);
  select count(*) into n from public.admin_score_audit(g2) where field = 'reset' and hole_index is null and changed_by_name = 'D0 Player'; if n <> 1 then raise exception 'FAIL: reset lines: %', n; end if;
  perform pg_temp.as_maintenance(); if exists (select 1 from public.game_alt_shot_scores where game_id = g2) then raise exception 'FAIL: not reset'; end if;
  raise notice 'CUP_TEE_TIMES_TAKEOVER_RESETS_PASS';
end $$;
rollback;
