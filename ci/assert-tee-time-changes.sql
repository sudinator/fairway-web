-- assert-tee-time-changes.sql — 0264 (212.198): a changed or cancelled tee time is told to the right people, with their own
-- group's time; group n plays the nth time as entered.
begin;
insert into auth.users(id, email) select ('26400000-0000-0000-0000-0000000000a' || i)::uuid, 't' || i || '@t264.test' from generate_series(0, 5) i;
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@t264.test' on conflict (id) do nothing;
insert into public.groups(id, name, created_by) values ('26400000-0000-0000-0000-00000000c1b0', 'Trip Club', '26400000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status)
select '26400000-0000-0000-0000-00000000c1b0', id, email, case when email like 't0@%' then 'admin' else 'member' end, 'active' from auth.users where email like '%@t264.test';
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.told(tt uuid) returns text language sql security definer as $$
  select coalesce(string_agg(p.display_name, ',' order by p.display_name), '') from public.notifications n join public.profiles p on p.id = n.user_id where n.type = 'tee_change' and n.link = '/?tt=' || tt::text $$;
create or replace function pg_temp.said(tt uuid, u uuid) returns text language sql security definer as $$ select max(message) from public.notifications where type = 'tee_change' and link = '/?tt=' || tt::text and user_id = u $$;
create or replace function pg_temp.wipe() returns void language sql security definer as $$ delete from public.notifications where type in ('tee_change', 'tee_reminder') $$;
do $$
declare u uuid[] := array(select ('26400000-0000-0000-0000-0000000000a' || i)::uuid from generate_series(0, 5) i); club uuid := '26400000-0000-0000-0000-00000000c1b0';
        gid uuid := '26403000-0000-0000-0000-000000000001'; tt uuid; inv uuid; d date := (now() at time zone 'America/New_York')::date; m text;
begin
  -- a club-wide tee time: In and Maybe are told; Out and no answer are not; nor is whoever made the change
  perform pg_temp.as_user(u[1]);
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times) values (club, u[1], 'Oak Hollow', d + 7, '{9:50,10:00}') returning id into tt;
  perform public.upsert_tee_time_rsvp(tt, u[1], 'in');
  perform pg_temp.as_user(u[2]); perform public.upsert_tee_time_rsvp(tt, u[2], 'in'); perform pg_temp.as_user(u[3]); perform public.upsert_tee_time_rsvp(tt, u[3], 'maybe');
  perform pg_temp.as_user(u[4]); perform public.upsert_tee_time_rsvp(tt, u[4], 'out');
  perform pg_temp.as_user(u[1]);
  update public.tee_times set notes = 'bring cash', updated_at = now() where id = tt;
  if pg_temp.told(tt) <> '' then raise exception 'FAIL: a note change told %', pg_temp.told(tt); end if;
  update public.tee_times set tee_off_times = '{11:00,11:10}' where id = tt;
  if pg_temp.told(tt) <> 't1,t2' then raise exception 'FAIL: club change told %', pg_temp.told(tt); end if;
  m := pg_temp.said(tt, u[2]);
  if m is distinct from 'Tee time changed: Oak Hollow, ' || to_char(d + 7, 'Dy Mon FMDD') || ' — now 11:00, 11:10 (was 9:50, 10:00).' then raise exception 'FAIL: text %', m; end if;
  perform pg_temp.wipe();
  -- with a sent game: group 2 is told the second time; a draft game's groups stay the organizer's own
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, created_by, players_notified_at)
  values (gid, '264001', 'G', 'Oak Hollow', club, 'stableford', 'in_progress', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, u[1], null);
  insert into public.game_players(game_id, user_id, display_name, tee_group) values (gid, u[1], 't0', 1), (gid, u[2], 't1', 2), (gid, u[3], 't2', 3);
  perform public.link_tee_time_game(tt, gid);
  update public.tee_times set tee_off_times = '{8:00,8:10}' where id = tt;
  if pg_temp.said(tt, u[2]) like '%Group%' then raise exception 'FAIL: a draft game''s groups were told'; end if;
  perform pg_temp.wipe(); perform pg_temp.as_maintenance(); update public.games set players_notified_at = now() where id = gid; perform pg_temp.as_user(u[1]);
  update public.tee_times set tee_off_times = '{9:00,9:10}', play_date = d where id = tt;
  m := pg_temp.said(tt, u[2]);
  if m is null or m not like '%now ' || to_char(d, 'Dy Mon FMDD') || ' (was %); now 9:00, 9:10 (was 8:00, 8:10). You''re in Group 2, 9:10.' then raise exception 'FAIL: group text %', m; end if;
  if pg_temp.said(tt, u[3]) like '%Group%' then raise exception 'FAIL: group 3 has no time but was given one: %', pg_temp.said(tt, u[3]); end if;
  -- the day-of reminder gives the group's own time, and every time to someone without one
  perform pg_temp.as_maintenance(); perform public.send_tee_reminders();
  select message into m from public.notifications where user_id = u[2] and link = '/?tt=' || tt::text || '&r=day';
  if m is distinct from 'Tee time today: Oak Hollow at 9:10 (you''re in Group 2) — 2 playing.' then raise exception 'FAIL: day-of %', m; end if;
  perform pg_temp.wipe(); perform pg_temp.as_user(u[1]);
  -- cancelled: told once; editing a cancelled one tells nobody
  update public.tee_times set status = 'cancelled' where id = tt;
  if pg_temp.told(tt) <> 't1,t2' or coalesce(pg_temp.said(tt, u[2]), '') not like 'Tee time cancelled: Oak Hollow, % at 9:00, 9:10.' then raise exception 'FAIL: cancel told % — %', pg_temp.told(tt), pg_temp.said(tt, u[2]); end if;
  perform pg_temp.wipe(); update public.tee_times set tee_off_times = '{7:00}' where id = tt; if pg_temp.told(tt) <> '' then raise exception 'FAIL: a cancelled tee time told people again'; end if;
  -- invite-only: everyone invited who hasn't said Out, answered or not; nobody else
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times, invite_only) values (club, u[1], 'Oak Hollow', d + 9, '{8:00}', true) returning id into inv;
  perform public.invite_tee_time_members(inv, array[u[2], u[3], u[4]]);
  perform pg_temp.as_user(u[4]); perform public.upsert_tee_time_rsvp(inv, u[4], 'out'); perform pg_temp.as_user(u[1]);
  update public.tee_times set course = 'Pine Ridge' where id = inv;
  if pg_temp.told(inv) <> 't1,t2' or coalesce(pg_temp.said(inv, u[2]), '') not like '%now at Pine Ridge (was Oak Hollow).' then raise exception 'FAIL: invite-only told % — %', pg_temp.told(inv), pg_temp.said(inv, u[2]); end if;
  -- the helpers are not callable by the app
  if has_function_privilege('authenticated', 'public.tee_time_group_of(uuid, uuid)', 'execute') or has_function_privilege('anon', 'public.notify_tee_change()', 'execute') then raise exception 'FAIL: a helper is callable'; end if;
  raise notice 'TEE_TIME_CHANGES_PASS';
end $$;
rollback;
