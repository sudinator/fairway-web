-- assert-scores-in-order.sql — 0268 (212.209): an older save that arrives late changes nothing, in every format and in a solo
-- round; another phone's saves count; a refused save leaves no mark. And: a club admin's change of a member's handicap.
begin;
insert into auth.users(id, email) select ('26800000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 's' || i || '@so.test' from generate_series(0, 5) i;
insert into public.profiles(id, display_name, account_status, is_admin, handicap_index) select id, upper(split_part(email, '@', 1)), 'active', email = 's5@so.test', 12.3 from auth.users where email like 's%@so.test';
insert into public.groups(id, name, created_by) values ('26800000-0000-0000-0000-00000000c1b0', 'Order Club', '26800000-0000-0000-0000-000000000000'), ('26800000-0000-0000-0000-00000000c1b1', 'Other Club', '26800000-0000-0000-0000-000000000003');
insert into public.group_members(group_id, user_id, email, role, status)
select '26800000-0000-0000-0000-00000000c1b0', id, email, case when email = 's0@so.test' then 'admin' else 'member' end, 'active' from auth.users where email in ('s0@so.test','s1@so.test','s2@so.test','s4@so.test');
insert into public.group_members(group_id, user_id, email, role, status) values ('26800000-0000-0000-0000-00000000c1b1', '26800000-0000-0000-0000-000000000003', 's3@so.test', 'admin', 'active');
insert into public.scoring_devices(user_id, token) values ('26800000-0000-0000-0000-000000000000', '26809999-0000-0000-0000-000000000001');
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('26800000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
create or replace function pg_temp.as_user(u uuid, seq text default null, dev text default '26809999-0000-0000-0000-000000000001') returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', jsonb_strip_nulls(jsonb_build_object('x-bnn-scoring-device', dev, 'x-bnn-save-seq', seq))::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true); end $$;
create or replace function pg_temp.said(q text) returns text language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm; end $$;
do $$
declare o uuid := pg_temp.u(0); club uuid := '26800000-0000-0000-0000-00000000c1b0'; other uuid := '26800000-0000-0000-0000-00000000c1b1';
  sc uuid := '26801000-0000-0000-0000-000000000001'; al uuid := '26801000-0000-0000-0000-000000000002'; st uuid := '26801000-0000-0000-0000-000000000003'; pl uuid; rd uuid := '26801000-0000-0000-0000-000000000004';
  meta jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i); fs jsonb; got text; v jsonb; r jsonb; dev2 text := '26809999-0000-0000-0000-000000000002';
begin
  fs := jsonb_build_array(jsonb_build_object('id', 'f1', 'a', jsonb_build_array(o, pg_temp.u(1)), 'b', jsonb_build_array(pg_temp.u(2), pg_temp.u(4))));
  insert into public.games(id, name, code, group_id, created_by, game_type, status, holes_meta, foursomes, course, course_par) values
    (sc, 'Scr', 'SOTSCR', club, o, 'scramble', 'active', meta, fs, 'Oak', 72), (al, 'Alt', 'SOTALT', club, o, 'alt_shot', 'active', meta, fs, 'Oak', 72), (st, 'Str', 'SOTSTR', club, o, 'stroke', 'active', meta, null, 'Oak', 72);
  insert into public.game_players(game_id, user_id, display_name) select g, pg_temp.u(i), 'S' || i from unnest(array[sc, al, st]) g, unnest(array[0, 1, 2, 4]) i;
  select id into pl from public.game_players where game_id = st and user_id = o;

  -- scramble: 4 then 5; the 4 (number 1) lands after the 5 (number 2). The drive goes with it.
  perform pg_temp.as_user(o, '1002'); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 0, 5, o::text);
  perform pg_temp.as_user(o, '1001'); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 0, 4, null);
  perform pg_temp.as_maintenance(); select strokes || ':' || coalesce(drive_key, '-') into got from public.game_alt_shot_scores where game_id = sc and side = 'a' and hole_index = 0;
  if got is distinct from '5:' || o then raise exception 'FAIL: a late scramble save undid the correction: %', got; end if;
  -- another hole and the other team have their own numbers; a clear is a save too
  perform pg_temp.as_user(o, '1000'); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'b', 0, 3, null); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 1, 6, null);
  perform pg_temp.as_user(o, '1004'); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 1, null, null);
  perform pg_temp.as_user(o, '1003'); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 1, 6, null);
  perform pg_temp.as_maintenance(); select string_agg(side || hole_index || '=' || coalesce(strokes::text, 'x'), ' ' order by side, hole_index) into got from public.game_alt_shot_scores where game_id = sc;
  if got is distinct from 'a0=5 a1=x b0=3' then raise exception 'FAIL: scramble holes: %', got; end if;
  -- alternate shot
  perform pg_temp.as_user(o, '1002'); perform public.save_alt_shot_score_fenced(al, 0, 'f1', 'a', 0, 5);
  perform pg_temp.as_user(o, '1001'); perform public.save_alt_shot_score_fenced(al, 0, 'f1', 'a', 0, 4);
  -- a player's card
  perform pg_temp.as_user(o, '1002'); v := public.save_game_score_bundle(pl, 0, '{"scores":[5]}', false); if v ? 'late' then raise exception 'FAIL: the newest save called late'; end if;
  perform pg_temp.as_user(o, '1001'); v := public.save_game_score_bundle(pl, 0, '{"scores":[4]}', false); if v ->> 'late' is distinct from 'true' or v -> 'scores' <> '[5]' then raise exception 'FAIL: a late card save: %', v; end if;
  perform pg_temp.as_maintenance(); select (select strokes::text from public.game_alt_shot_scores where game_id = al) || (select scores::text from public.game_players where id = pl) into got; if got is distinct from '5[5]' then raise exception 'FAIL: alternate shot and a card: %', got; end if;
  -- a refused save leaves no mark, so the next one with a lower number still counts
  perform pg_temp.as_user(o, '9000'); got := pg_temp.said(format('select public.save_alt_shot_score_fenced(%L, 0, %L, %L, 1, 99)', al, 'f1', 'a')); if got is null or got not like '%between 1 and 30%' then raise exception 'FAIL: bad score: %', got; end if;
  perform pg_temp.as_user(o, '1010'); perform public.save_alt_shot_score_fenced(al, 0, 'f1', 'a', 1, 4);
  perform pg_temp.as_maintenance(); if not exists (select 1 from public.game_alt_shot_scores where game_id = al and hole_index = 1 and strokes = 4) then raise exception 'FAIL: a refused save blocked the next'; end if;
  -- an app without numbers is accepted, as before
  perform pg_temp.as_user(o, null); perform public.save_alt_shot_score_fenced(al, 0, 'f1', 'a', 1, 6);
  perform pg_temp.as_maintenance(); if not exists (select 1 from public.game_alt_shot_scores where game_id = al and hole_index = 1 and strokes = 6) then raise exception 'FAIL: no number = accepted'; end if;
  -- a second phone takes over: its lower numbers count, and the first phone is refused outright
  update public.scoring_devices set token = dev2::uuid where user_id = o;
  perform pg_temp.as_user(o, '5', dev2); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 0, 7, null);
  perform pg_temp.as_user(o, '1005'); got := pg_temp.said(format('select public.save_scramble_score_fenced(%L, 0, %L, %L, 0, 4, null)', sc, 'f1', 'a')); if got is null or got not like '%another device%' then raise exception 'FAIL: the old phone: %', got; end if;
  perform pg_temp.as_maintenance(); if not exists (select 1 from public.game_alt_shot_scores where game_id = sc and side = 'a' and hole_index = 0 and strokes = 7) then raise exception 'FAIL: the new phone''s save was ignored'; end if;
  -- a reset clears the card; the next score counts, and one from before the reset is refused by its version
  perform pg_temp.as_user(o, '6', dev2); perform public.reset_game_scores(sc); got := pg_temp.said(format('select public.save_scramble_score_fenced(%L, 0, %L, %L, 0, 4, null)', sc, 'f1', 'a')); if got is null or got not like '%were reset%' then raise exception 'FAIL: before the reset: %', got; end if;
  perform pg_temp.as_user(o, '7', dev2); perform public.save_scramble_score_fenced(sc, 1, 'f1', 'a', 0, 4, null);
  -- a solo round
  r := jsonb_build_object('course', 'Oak', 'played_at', '2026-12-30', 'group_id', club, 'holes', jsonb_build_array(jsonb_build_object('hole_number', 1, 'par', 4, 'strokes', 4)));
  perform pg_temp.as_user(o, '10', dev2); perform public.save_personal_round(rd, r, false);
  perform pg_temp.as_user(o, '12', dev2); perform public.save_personal_round(rd, jsonb_set(r, '{holes,0,strokes}', '5'), false);
  perform pg_temp.as_user(o, '11', dev2); v := public.save_personal_round(rd, r, false); if v ->> 'late' is distinct from 'true' then raise exception 'FAIL: a late round save: %', v; end if;
  perform pg_temp.as_maintenance(); if (select strokes from public.holes where round_id = rd) is distinct from 5 then raise exception 'FAIL: a late save undid a solo round''s correction'; end if;
  -- a later migration that rebuilds one of these from an old copy must not lose the check
  select string_agg(proname, ', ') into got from pg_proc where pronamespace = 'public'::regnamespace and proname in ('save_game_score_bundle', 'save_scramble_score_fenced', 'save_alt_shot_score_fenced', 'save_personal_round') and prosrc not like '%score_save_is_late%';
  if got is not null then raise exception 'FAIL: these save scores without checking the number: %', got; end if;
  -- the marks are nobody's to read or write
  if has_table_privilege('authenticated', 'public.score_save_marks', 'select') or has_table_privilege('authenticated', 'public.score_save_marks', 'insert') or has_function_privilege('anon', 'public.score_save_is_late(text)', 'execute') then raise exception 'FAIL: marks are private'; end if;

  -- club handicap: an admin of the club; nobody else
  perform pg_temp.as_user(pg_temp.u(1)); got := pg_temp.said(format('select public.set_member_handicap(%L, %L, 14, 12.3)', club, pg_temp.u(2))); if got is null or got not like 'Only a club admin%' then raise exception 'FAIL: a member changed another''s handicap: %', got; end if;
  perform pg_temp.as_user(pg_temp.u(3)); got := pg_temp.said(format('select public.set_member_handicap(%L, %L, 14, 12.3)', club, pg_temp.u(2))); if got is null or got not like 'Only a club admin%' then raise exception 'FAIL: another club''s admin: %', got; end if;
  got := pg_temp.said(format('select public.set_member_handicap(%L, %L, 14, 12.3)', other, pg_temp.u(2))); if got is null or got not like '%not an active member%' then raise exception 'FAIL: somebody outside the club: %', got; end if;
  perform pg_temp.as_user(o); got := pg_temp.said(format('select public.set_member_handicap(%L, %L, 14, 11)', club, pg_temp.u(2))); if got is null or got not like '%just changed to 12.3%' then raise exception 'FAIL: an old number on screen: %', got; end if;
  got := pg_temp.said(format('select public.set_member_handicap(%L, %L, 99, 12.3)', club, pg_temp.u(2))); if got is null or got not like '%between +10 and 54%' then raise exception 'FAIL: 99: %', got; end if;
  v := public.set_member_handicap(club, pg_temp.u(2), 14.0, 12.3); perform pg_temp.as_maintenance();
  if (select handicap_index from public.profiles where id = pg_temp.u(2)) <> 14 or v ->> 'changed' <> 'true' then raise exception 'FAIL: not changed: %', v; end if;
  select message || ' | ' || detail || ' | ' || link into got from public.notifications where user_id = pg_temp.u(2) and type = 'handicap_changed';
  if got is distinct from 'S0 changed your handicap from 12.3 to 14.0. | Order Club club admin. If it isn''t right, you can change it in your Profile. | /?tab=profile' then raise exception 'FAIL: what the member is told: %', got; end if;
  if (select summary from public.activity_log where action = 'handicap_changed' and target_user_id = pg_temp.u(2)) is distinct from 'Changed S2''s handicap from 12.3 to 14.0' then raise exception 'FAIL: activity log'; end if;
  if exists (select 1 from public.game_players where user_id = pg_temp.u(2) and handicap_index is not null) then raise exception 'FAIL: a game already set up changed'; end if;
  -- the same number again: nobody is told twice; a system admin may; a blank and a plus handicap read right
  perform pg_temp.as_user(o); v := public.set_member_handicap(club, pg_temp.u(2), 14, 14); if v ->> 'changed' <> 'false' then raise exception 'FAIL: same number: %', v; end if;
  perform pg_temp.as_user(pg_temp.u(5)); perform public.set_member_handicap(club, pg_temp.u(2), -1.2, 14); perform public.set_member_handicap(club, pg_temp.u(2), null, -1.2);
  perform pg_temp.as_maintenance(); select string_agg(message, ' ' order by message) into got from public.notifications where user_id = pg_temp.u(2) and type = 'handicap_changed';
  if got is distinct from 'S0 changed your handicap from 12.3 to 14.0. S5 changed your handicap from 14.0 to +1.2. S5 removed your handicap (it was +1.2).' then raise exception 'FAIL: wording: %', got; end if;
  -- the policy itself is as strict as before: a club admin can't write the profile directly
  perform pg_temp.as_user(o); update public.profiles set handicap_index = 1 where id = pg_temp.u(1); perform pg_temp.as_maintenance();
  if (select handicap_index from public.profiles where id = pg_temp.u(1)) <> 12.3 then raise exception 'FAIL: the profile policy widened'; end if;
  -- typed for this game; another member in that place starts clean
  update public.game_players set handicap_set_for_game = true, handicap_index = 9 where id = pl; if not (select handicap_set_for_game from public.game_players where id = pl) then raise exception 'FAIL: the mark did not keep'; end if;
  update public.game_players set user_id = pg_temp.u(3) where id = pl; if (select handicap_set_for_game from public.game_players where id = pl) then raise exception 'FAIL: the mark followed the place, not the player'; end if;
end $$;
rollback;
