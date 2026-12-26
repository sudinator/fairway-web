-- assert-cup-pairings.sql — 0259 (212.178): the captains plan a session's matchups, own side each, from the field; the organizer
-- can edit either side; confirmations clear on change; frozen once the game exists; the live page carries the plan.
begin;
insert into auth.users(id, email) values
 ('25900000-0000-0000-0000-0000000000a0', 'cadmin@t.test'), ('25900000-0000-0000-0000-0000000000a1', 'red1@t.test'),
 ('25900000-0000-0000-0000-0000000000a2', 'blue1@t.test'), ('25900000-0000-0000-0000-0000000000a3', 'rest@t.test'),
 ('25900000-0000-0000-0000-0000000000a4', 'other@t.test'), ('25900000-0000-0000-0000-0000000000a5', 'other2@t.test');
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@t.test';
insert into public.groups(id, name, created_by) values ('25900000-0000-0000-0000-00000000c1b0', 'Trip Club', '25900000-0000-0000-0000-0000000000a0'),
                                                        ('25900000-0000-0000-0000-00000000c1b1', 'Other Club', '25900000-0000-0000-0000-0000000000a4');
insert into public.group_members(group_id, user_id, email, role, status)
select '25900000-0000-0000-0000-00000000c1b0', id, email, case when email like 'cadmin@%' then 'admin' else 'member' end, 'active'
  from auth.users where email in ('cadmin@t.test', 'red1@t.test', 'blue1@t.test', 'rest@t.test');
insert into public.group_members(group_id, user_id, email, role, status) values ('25900000-0000-0000-0000-00000000c1b1', '25900000-0000-0000-0000-0000000000a4', 'other@t.test', 'admin', 'active'), ('25900000-0000-0000-0000-00000000c1b1', '25900000-0000-0000-0000-0000000000a5', 'other2@t.test', 'member', 'active');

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
declare adm uuid := '25900000-0000-0000-0000-0000000000a0'; red uuid := '25900000-0000-0000-0000-0000000000a1'; blue uuid := '25900000-0000-0000-0000-0000000000a2';
        rest uuid := '25900000-0000-0000-0000-0000000000a3'; club uuid := '25900000-0000-0000-0000-00000000c1b0';
        cup uuid; tt uuid; s uuid; plan jsonb; live jsonb;
begin
  -- Cup: Red = adm (captain), red1; Blue = blue1 (captain), rest. Tee time for the Cup; adm, red1, blue1 in; rest out.
  perform pg_temp.as_user(adm);
  cup := public.create_team_competition(club, 'Trip Cup', 'Streamsong', date '2027-01-15', 'Red', 'Blue',
    jsonb_build_array(jsonb_build_object('user_id', adm, 'team_key', 'A', 'display_name', 'Adm'), jsonb_build_object('user_id', red, 'team_key', 'A', 'display_name', 'Red1'),
                      jsonb_build_object('user_id', blue, 'team_key', 'B', 'display_name', 'Blue1'), jsonb_build_object('user_id', rest, 'team_key', 'B', 'display_name', 'Rest')));
  update public.competition_players set is_captain = true where competition_id = cup and user_id in (red, blue);   -- captains: red1 (Red), blue1 (Blue); adm is the organizer
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times, competition_id) values (club, adm, 'Streamsong Red', date '2027-01-15', '{8:10}', cup) returning id into tt;
  perform public.upsert_tee_time_rsvp(tt, adm, 'in'); perform pg_temp.as_user(red); perform public.upsert_tee_time_rsvp(tt, red, 'in');
  perform pg_temp.as_user(blue); perform public.upsert_tee_time_rsvp(tt, blue, 'in'); perform pg_temp.as_user(rest); perform public.upsert_tee_time_rsvp(tt, rest, 'out');
  perform pg_temp.as_user(adm);
  insert into public.competition_sessions(competition_id, name, format, session_order, play_date, planned_match_count, tee_time_id) values (cup, 'Round 1', 'fourball', 1, date '2027-01-15', 1, tt) returning id into s;

  -- 1. Red's captain sets Red's side; Blue's side is untouched; Red is unconfirmed until confirmed.
  perform pg_temp.as_user(red);
  plan := public.set_session_pairings(s, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(adm, red))));
  if plan -> 0 -> 'a' <> jsonb_build_array(adm, red) or plan -> 0 -> 'b' <> '[]'::jsonb then raise exception 'FAIL: Red side not set as given: %', plan; end if;
  -- 2. Red's captain can't set Blue's side.
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue))))) then raise exception 'FAIL: Red captain set Blue side'; end if;
  -- 3. Blue's captain sets Blue's side; a player who is OUT is refused; a player of the other team is refused; the same player twice is refused.
  perform pg_temp.as_user(blue);
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue, rest))))) then raise exception 'FAIL: a player who is out was accepted'; end if;
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(red))))) then raise exception 'FAIL: a Red player accepted on Blue side'; end if;
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue)), jsonb_build_object('n', 2, 'ids', jsonb_build_array(blue))))) then raise exception 'FAIL: one player in two matches accepted'; end if;
  plan := public.set_session_pairings(s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue))));
  if plan -> 0 -> 'a' <> jsonb_build_array(adm, red) or plan -> 0 -> 'b' <> jsonb_build_array(blue) then raise exception 'FAIL: Blue side set lost Red side: %', plan; end if;
  -- 4. Confirm: each side its own; a change clears that side's confirmation only.
  perform public.confirm_session_pairings(s, 'B');
  if pg_temp.allowed(format('select public.confirm_session_pairings(%L, %L)', s, 'A')) then raise exception 'FAIL: Blue captain confirmed Red side'; end if;
  perform pg_temp.as_user(red); perform public.confirm_session_pairings(s, 'A');
  if (select a_confirmed_at is null or b_confirmed_at is null from public.competition_session_pairings where session_id = s) then raise exception 'FAIL: both sides should be confirmed'; end if;
  plan := public.set_session_pairings(s, 'A', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(red, adm))));
  if (select a_confirmed_at is not null or b_confirmed_at is null from public.competition_session_pairings where session_id = s) then raise exception 'FAIL: a Red change should clear Red''s confirmation only'; end if;
  -- 5. The organizer (adm manages the Cup) can set either side; a plain member (rest, Blue, not captain) can't set anything.
  perform pg_temp.as_user(adm);
  plan := public.set_session_pairings(s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue))));
  perform pg_temp.as_user(rest);
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', '[]'::jsonb)) then raise exception 'FAIL: a non-captain member set pairings'; end if;
  if (select count(*) from public.competition_session_pairings where session_id = s) <> 1 then raise exception 'FAIL: a club member should read the plan'; end if;
  -- 6. Play along: a captain sets it; must be on the roster, in the field, and not in a match; it clears both confirmations;
  --    a play-along player can't then be placed; the organizer can clear it.
  perform pg_temp.as_user(blue);
  if pg_temp.allowed(format('select public.set_session_play_along(%L, %L)', s, array['25900000-0000-0000-0000-0000000000a4'::uuid])) then raise exception 'FAIL: play-along off the roster accepted'; end if;
  if pg_temp.allowed(format('select public.set_session_play_along(%L, %L)', s, array[rest])) then raise exception 'FAIL: play-along of a player who is out accepted'; end if;
  if pg_temp.allowed(format('select public.set_session_play_along(%L, %L)', s, array[blue])) then raise exception 'FAIL: play-along of a player in a match accepted'; end if;
  perform public.set_session_pairings(s, 'B', '[]'::jsonb);
  perform public.confirm_session_pairings(s, 'B');
  perform public.set_session_play_along(s, array[blue]);
  if (select b_confirmed_at is not null from public.competition_session_pairings where session_id = s) then raise exception 'FAIL: play-along should clear confirmations'; end if;
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue))))) then raise exception 'FAIL: a play-along player was placed in a match'; end if;
  perform pg_temp.as_user(adm); perform public.set_session_play_along(s, '{}');
  perform public.set_session_pairings(s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', jsonb_build_array(blue)), jsonb_build_object('n', 2, 'ids', '[]'::jsonb)));
  if (select jsonb_array_length(matches) from public.competition_session_pairings where session_id = s) <> 1 then raise exception 'FAIL: a trailing empty match should be dropped'; end if;
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'B', jsonb_build_array(jsonb_build_object('n', 1, 'ids', '[]'::jsonb), jsonb_build_object('n', 1, 'ids', '[]'::jsonb)))) then raise exception 'FAIL: a match listed twice accepted'; end if;
  -- 7. The live page carries the field, the plan and the captains.
  perform pg_temp.as_maintenance();
  update public.competitions set share_token = 'pairings-test-token-0259', share_slug = 'pairings-test-slug-0259' where id = cup;
  live := public.get_live_competition('pairings-test-token-0259');
  if live -> 'sessions' -> 0 -> 'plan' -> 'matches' -> 0 -> 'b' <> jsonb_build_array(blue) then raise exception 'FAIL: live page lacks the plan: %', live -> 'sessions' -> 0 -> 'plan'; end if;
  if jsonb_array_length(live -> 'sessions' -> 0 -> 'field') <> 3 then raise exception 'FAIL: live page field should list the 3 who are in'; end if;
  if live -> 'sessions' -> 0 -> 'tee_time' ->> 'course' <> 'Streamsong Red' then raise exception 'FAIL: live page lacks the tee time'; end if;
  if (select count(*) from jsonb_array_elements(live -> 'players') p where (p ->> 'is_captain')::boolean) <> 2 then raise exception 'FAIL: live page should mark two captains'; end if;
  -- 8. Once the game exists the plan is frozen.
  insert into public.games(id, code, name, course, group_id, game_type, status, holes_meta, course_par, teams, created_by) values ('25903000-0000-0000-0000-000000000001', '259001', 'G', 'C', club, 'fourball', 'in_progress', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i), 72, '[{"key":"A","name":"Red"},{"key":"B","name":"Blue"}]'::jsonb, adm);
  update public.competition_sessions set game_id = '25903000-0000-0000-0000-000000000001' where id = s;
  perform pg_temp.as_user(adm);
  if pg_temp.allowed(format('select public.set_session_pairings(%L, %L, %L)', s, 'A', '[]'::jsonb)) then raise exception 'FAIL: plan changed after the game exists'; end if;
  if pg_temp.allowed(format('select public.confirm_session_pairings(%L, %L)', s, 'A')) then raise exception 'FAIL: confirmation changed after the game exists'; end if;
  raise notice 'PASS: cup pairings — own side, validation, confirmations, organizer override, play along, live page, frozen after the game';
end $$;
rollback;
