-- assert-trip-signups.sql — 0258 (212.177): a tee time "for" a Ryder Cup is seen, RSVP'd, noticed and reminded by the Cup's
-- roster alone; a session made from a tee time; one captain per team, changeable after the roster locks.
begin;
insert into auth.users(id, email) values
 ('25800000-0000-0000-0000-0000000000a0', 'cadmin@t.test'), ('25800000-0000-0000-0000-0000000000a1', 'red1@t.test'),
 ('25800000-0000-0000-0000-0000000000a2', 'blue1@t.test'), ('25800000-0000-0000-0000-0000000000a3', 'rest@t.test'),
 ('25800000-0000-0000-0000-0000000000a4', 'other@t.test'), ('25800000-0000-0000-0000-0000000000a5', 'other2@t.test');
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@t.test';
insert into public.groups(id, name, created_by) values ('25800000-0000-0000-0000-00000000c1b0', 'Trip Club', '25800000-0000-0000-0000-0000000000a0'),
                                                        ('25800000-0000-0000-0000-00000000c1b1', 'Other Club', '25800000-0000-0000-0000-0000000000a4');
insert into public.group_members(group_id, user_id, email, role, status)
select '25800000-0000-0000-0000-00000000c1b0', id, email, case when email like 'cadmin@%' then 'admin' else 'member' end, 'active'
  from auth.users where email in ('cadmin@t.test', 'red1@t.test', 'blue1@t.test', 'rest@t.test');
insert into public.group_members(group_id, user_id, email, role, status) values ('25800000-0000-0000-0000-00000000c1b1', '25800000-0000-0000-0000-0000000000a4', 'other@t.test', 'admin', 'active'), ('25800000-0000-0000-0000-00000000c1b1', '25800000-0000-0000-0000-0000000000a5', 'other2@t.test', 'member', 'active');

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;

do $$
declare adm uuid := '25800000-0000-0000-0000-0000000000a0'; red uuid := '25800000-0000-0000-0000-0000000000a1'; blue uuid := '25800000-0000-0000-0000-0000000000a2';
        rest uuid := '25800000-0000-0000-0000-0000000000a3'; other uuid := '25800000-0000-0000-0000-0000000000a4';
        club uuid := '25800000-0000-0000-0000-00000000c1b0'; oclub uuid := '25800000-0000-0000-0000-00000000c1b1';
        cup uuid; ocup uuid; tt uuid; club_tt uuid; n int; s uuid;
begin
  -- A Cup with Red (adm, red1) and Blue (blue1); `rest` is a club member not on the roster.
  perform pg_temp.as_user(adm);
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue',
    jsonb_build_array(jsonb_build_object('user_id', adm, 'team_key', 'A', 'display_name', 'Adm'), jsonb_build_object('user_id', red, 'team_key', 'A', 'display_name', 'Red1'), jsonb_build_object('user_id', blue, 'team_key', 'B', 'display_name', 'Blue1')));
  perform pg_temp.as_user(other);
  ocup := public.create_team_competition(oclub, 'Other Cup', null, date '2027-01-15', 'X', 'Y',
    jsonb_build_array(jsonb_build_object('user_id', other, 'team_key', 'A', 'display_name', 'O'), jsonb_build_object('user_id', '25800000-0000-0000-0000-0000000000a5', 'team_key', 'B', 'display_name', 'O2')));

  -- 1. A trip-only tee time and a club tee time. The club one posts a notice to everyone but the poster; the trip one only to the roster.
  perform pg_temp.as_user(adm);
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times, competition_id) values (club, adm, 'Streamsong Red', date '2027-01-15', '{8:10}', cup) returning id into tt;
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times) values (club, adm, 'Essex County', date '2027-01-20', '{9:00}') returning id into club_tt;
  perform pg_temp.as_maintenance();
  select count(*) into n from public.notifications where type = 'tee_new' and link = '/?tt=' || tt::text;
  if n <> 2 then raise exception 'FAIL: trip tee time notice went to % people (want 2: red1, blue1)', n; end if;
  if exists (select 1 from public.notifications where type = 'tee_new' and link = '/?tt=' || tt::text and user_id = rest) then raise exception 'FAIL: trip notice reached a non-roster member'; end if;
  select count(*) into n from public.notifications where type = 'tee_new' and link = '/?tt=' || club_tt::text;
  if n <> 3 then raise exception 'FAIL: club tee time notice went to % (want 3)', n; end if;

  -- 2. Visibility: roster members see the trip tee time; `rest` sees only the club one; nobody from another club sees either.
  perform pg_temp.as_user(red);
  if (select count(*) from public.tee_times where group_id = club) <> 2 then raise exception 'FAIL: roster member should see both tee times'; end if;
  perform pg_temp.as_user(rest);
  if (select count(*) from public.tee_times where group_id = club) <> 1 then raise exception 'FAIL: non-roster member should see only the club tee time'; end if;
  if exists (select 1 from public.tee_times where id = tt) then raise exception 'FAIL: non-roster member can see the trip tee time'; end if;
  perform pg_temp.as_user(other);
  if exists (select 1 from public.tee_times where group_id = club) then raise exception 'FAIL: another club sees the tee times'; end if;

  -- 3. RSVP: roster members can; `rest` can't RSVP to the trip tee time (by RPC or by insert), but can to the club one.
  perform pg_temp.as_user(red);
  perform public.upsert_tee_time_rsvp(tt, red, 'in');
  perform pg_temp.as_user(blue);
  perform public.upsert_tee_time_rsvp(tt, blue, 'out');
  perform pg_temp.as_user(rest);
  if pg_temp.allowed(format('select public.upsert_tee_time_rsvp(%L, %L, %L)', tt, rest, 'in')) then raise exception 'FAIL: non-roster member RSVP''d to the trip tee time'; end if;
  if pg_temp.allowed(format('insert into public.tee_time_rsvps(tee_time_id, user_id, choice) values (%L, %L, %L)', tt, rest, 'in')) then raise exception 'FAIL: non-roster member inserted an RSVP on the trip tee time'; end if;
  perform public.upsert_tee_time_rsvp(club_tt, rest, 'in');
  perform pg_temp.as_user(adm);
  if pg_temp.allowed(format('select public.upsert_tee_time_rsvp(%L, %L, %L)', tt, rest, 'in')) then raise exception 'FAIL: admin RSVP''d a non-roster member onto the trip tee time'; end if;
  perform pg_temp.as_user(red);
  if (select count(*) from public.tee_time_rsvps where tee_time_id = tt) <> 2 then raise exception 'FAIL: roster member should see the trip RSVPs'; end if;
  perform pg_temp.as_user(rest);
  if exists (select 1 from public.tee_time_rsvps where tee_time_id = tt) then raise exception 'FAIL: non-roster member sees trip RSVPs'; end if;

  -- 4. The deadline reminder goes to roster members who haven't answered (adm), not to `rest`.
  perform pg_temp.as_maintenance();
  update public.tee_times set signup_deadline = now() + interval '2 hours' where id in (tt, club_tt);
  perform public.send_tee_reminders();
  select count(*) into n from public.notifications where type = 'tee_reminder' and link = '/?tt=' || tt::text || '&r=deadline';
  if n <> 1 then raise exception 'FAIL: trip deadline reminder went to % (want 1: adm)', n; end if;
  if exists (select 1 from public.notifications where type = 'tee_reminder' and link = '/?tt=' || tt::text || '&r=deadline' and user_id = rest) then raise exception 'FAIL: trip reminder reached a non-roster member'; end if;
  select count(*) into n from public.notifications where type = 'tee_reminder' and link = '/?tt=' || club_tt::text || '&r=deadline';
  if n <> 3 then raise exception 'FAIL: club deadline reminder went to % (want 3: adm, red1, blue1 — rest answered)', n; end if;

  -- 4b. The poster and club admins see a trip tee time even off the roster: `rest` posts one for the Cup and still sees it.
  perform pg_temp.as_user(rest);
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times, competition_id) values (club, rest, 'Posted by rest', date '2027-01-17', '{9:00}', cup) returning id into s;
  if not exists (select 1 from public.tee_times where id = s) then raise exception 'FAIL: the poster can''t see the trip tee time they posted'; end if;
  perform pg_temp.as_maintenance(); delete from public.tee_times where id = s; perform pg_temp.as_user(adm);
  -- 4c. A club tee time switched to the Cup drops non-roster RSVPs (rest was in on club_tt).
  update public.tee_times set competition_id = cup where id = club_tt;
  if exists (select 1 from public.tee_time_rsvps where tee_time_id = club_tt and user_id = rest) then raise exception 'FAIL: non-roster RSVP survived the switch to a Cup'; end if;
  update public.tee_times set competition_id = null where id = club_tt;

  -- 5. A tee time for another club's Cup is refused.
  perform pg_temp.as_user(adm);
  if pg_temp.allowed(format('insert into public.tee_times(group_id, created_by, course, play_date, competition_id) values (%L, %L, %L, %L, %L)', club, adm, 'X', date '2027-01-16', ocup)) then raise exception 'FAIL: tee time for another club''s Cup accepted'; end if;

  -- 6. A session from the tee time; one session per tee time; a trip tee time can't feed another Cup; same club only.
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count, tee_time_id) values (cup, 'Round 1', 'fourball', 1, date '2027-01-15', 1, tt) returning id into s;
  if pg_temp.allowed(format('insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count, tee_time_id) values (%L, %L, %L, 2, %L, 1, %L)', cup, 'Dup', 'fourball', date '2027-01-15', tt)) then raise exception 'FAIL: two sessions on one tee time'; end if;
  perform pg_temp.as_user(other);
  if pg_temp.allowed(format('insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count, tee_time_id) values (%L, %L, %L, 1, %L, 1, %L)', ocup, 'Steal', 'fourball', date '2027-01-15', tt)) then raise exception 'FAIL: another Cup took a trip tee time'; end if;
  if pg_temp.allowed(format('insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count, tee_time_id) values (%L, %L, %L, 1, %L, 1, %L)', ocup, 'Steal', 'fourball', date '2027-01-20', club_tt)) then raise exception 'FAIL: another club''s Cup took a club tee time'; end if;

  -- 6b. A tee time under a session can't be re-targeted to another Cup; and a locked schedule keeps its tee time.
  perform pg_temp.as_maintenance();
  insert into public.competitions(id, group_id, name, start_date, team_a_name, team_b_name, created_by) values ('25804000-0000-0000-0000-000000000001', club, 'Second Cup', date '2027-02-01', 'P', 'Q', adm);
  perform pg_temp.as_user(adm);
  if pg_temp.allowed(format('update public.tee_times set competition_id = %L where id = %L', '25804000-0000-0000-0000-000000000001', tt)) then raise exception 'FAIL: tee time re-targeted under a linked session'; end if;
  perform public.lock_competition_schedule(cup);
  if pg_temp.allowed(format('update public.competition_sessions set tee_time_id = null where id = %L', s)) then raise exception 'FAIL: locked schedule let the session''s tee time change'; end if;
  perform public.reopen_competition_schedule(cup, 'test');

  -- 7. Captains: one per team; a second on the same team is refused; the flag changes after the roster is locked by a linked game.
  perform pg_temp.as_user(adm);
  update public.competition_players set is_captain = true where competition_id = cup and user_id = adm;
  update public.competition_players set is_captain = true where competition_id = cup and user_id = blue;
  if pg_temp.allowed(format('update public.competition_players set is_captain = true where competition_id = %L and user_id = %L', cup, red)) then raise exception 'FAIL: two captains on one team'; end if;
  perform pg_temp.as_maintenance();
  -- lock the roster the way a linked game does
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, teams, created_by) values ('25803000-0000-0000-0000-000000000001', '258001', 'G', 'C', club, 'fourball', 'in_progress', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb, adm);
  update public.competition_sessions set game_id = '25803000-0000-0000-0000-000000000001' where id = s;
  perform pg_temp.as_user(adm);
  update public.competition_players set is_captain = false where competition_id = cup and user_id = adm;
  update public.competition_players set is_captain = true where competition_id = cup and user_id = red;
  if (select user_id from public.competition_players where competition_id = cup and team_key = 'A' and is_captain) <> red then raise exception 'FAIL: captain change after lock did not take'; end if;
  if pg_temp.allowed(format('update public.competition_players set team_key = %L where competition_id = %L and user_id = %L', 'B', cup, red)) then raise exception 'FAIL: roster change after lock accepted'; end if;
  raise notice 'PASS: trip sign-ups — audience, visibility, RSVP, notices, reminders, session from tee time, captains';
end $$;
rollback;
