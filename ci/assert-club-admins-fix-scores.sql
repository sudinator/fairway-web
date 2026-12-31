-- assert-club-admins-fix-scores.sql — 0272 (212.216): an admin of the game's own club takes over live scoring and corrects an ended game; scores only,
-- own club only, and only while he is an admin. People: 0 organizer, 1 and 2 players, 3 club admin (not playing), 4 another club's admin, 5 plain member, 6 system admin.
begin;
insert into auth.users(id, email) select ('27200000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'c' || i || '@ca.test' from generate_series(0, 6) i;
insert into public.profiles(id, display_name, account_status, is_admin, handicap_index) select id, upper(split_part(email, '@', 1)), 'active', email = 'c6@ca.test', 10 from auth.users where email like 'c%@ca.test'
  on conflict (id) do update set display_name = excluded.display_name, account_status = 'active', is_admin = excluded.is_admin;
insert into public.groups(id, name, created_by) values ('27200000-0000-0000-0000-00000000c1b0', 'Own Club', '27200000-0000-0000-0000-000000000000'), ('27200000-0000-0000-0000-00000000c1b1', 'Far Club', '27200000-0000-0000-0000-000000000004');
insert into public.group_members(group_id, user_id, email, role, status)
  select '27200000-0000-0000-0000-00000000c1b0'::uuid, id, email, case when email = 'c3@ca.test' then 'admin' else 'member' end, 'active' from auth.users where email in ('c0@ca.test','c1@ca.test','c2@ca.test','c3@ca.test','c5@ca.test')
  union all select '27200000-0000-0000-0000-00000000c1b1'::uuid, id, email, 'admin', 'active' from auth.users where email = 'c4@ca.test';
insert into public.scoring_devices(user_id, token) select id, '27209999-0000-0000-0000-000000000001' from auth.users where email like 'c%@ca.test';
create or replace function pg_temp.u(i int) returns uuid language sql immutable as $$ select ('27200000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
create or replace function pg_temp.as_user(i int, correcting boolean default false) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', pg_temp.u(i)::text, true); perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(i), 'role', 'authenticated')::text, true);
  perform set_config('request.headers', (jsonb_build_object('x-bnn-scoring-device', '27209999-0000-0000-0000-000000000001') || case when correcting then '{"x-bnn-correcting":"1"}'::jsonb else '{}' end)::text, true); execute 'set local role authenticated'; end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', '', true); end $$;
-- runs q; 'ok' or the refusal. Nothing it did is kept.
create or replace function pg_temp.said(q text) returns text language plpgsql as $$
begin execute q; raise exception 'BNN_OK'; exception when others then return case when sqlerrm = 'BNN_OK' then 'ok' else sqlerrm end; end $$;
create or replace function pg_temp.want(what text, got text, pat text) returns void language plpgsql as $$
begin if got is null or got not like pat then raise exception 'FAIL %: %', what, got; end if; end $$;
do $$
declare club uuid := '27200000-0000-0000-0000-00000000c1b0'; st uuid := '27201000-0000-0000-0000-000000000001'; sc uuid := '27201000-0000-0000-0000-000000000002'; al uuid := '27201000-0000-0000-0000-000000000003';
  meta jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i); p1 uuid; v jsonb; n int; who int; save text; fs jsonb;
begin
  fs := jsonb_build_array(jsonb_build_object('id', 'f1', 'name', 'G1', 'a', jsonb_build_array(pg_temp.u(0), pg_temp.u(1)), 'b', jsonb_build_array(pg_temp.u(2), pg_temp.u(5))));
  insert into public.games(id, name, code, group_id, created_by, game_type, status, holes_meta, foursomes, course, course_par, players_notified_at) values
    (st, 'Str', 'CATSTR', club, pg_temp.u(0), 'stroke', 'active', meta, null, 'Oak', 72, now()), (sc, 'Scr', 'CATSCR', club, pg_temp.u(0), 'scramble', 'active', meta, fs, 'Oak', 72, now()), (al, 'Alt', 'CATALT', club, pg_temp.u(0), 'alt_shot', 'active', meta, fs, 'Oak', 72, now());
  insert into public.game_players(game_id, user_id, display_name, tee_group, rating, slope, course_handicap, handicap_index, is_marker) select g, pg_temp.u(i), 'C' || i, 1, 72, 113, 10, 10, i = 1 from unnest(array[st, sc, al]) g, unnest(array[0, 1, 2]) i;
  insert into public.game_players(game_id, user_id, display_name, tee_group, rating, slope, course_handicap, handicap_index) select g, pg_temp.u(5), 'C5', 1, 72, 113, 10, 10 from unnest(array[sc, al]) g;
  select id into p1 from public.game_players where game_id = st and user_id = pg_temp.u(2);
  save := format('select public.save_game_score_bundle(%L, 0, %L, false)', p1, '{"scores":[5]}');

  -- reading: a club admin who isn't playing sees the cards; another club's admin and a plain member don't
  perform pg_temp.as_user(3); select count(*) into n from public.game_players where game_id = st; if n <> 3 then raise exception 'FAIL: the club admin sees % cards', n; end if;
  foreach who in array array[4, 5] loop perform pg_temp.as_user(who); select count(*) into n from public.game_players where game_id = st; if n <> 0 then raise exception 'FAIL: person % sees % cards', who, n; end if; end loop;

  -- LIVE. Without taking over he can't score; nor can anybody else's admin or a member take over
  perform pg_temp.as_user(3); if pg_temp.said(save) = 'ok' then raise exception 'FAIL: scored a live card without taking over'; end if;
  foreach who in array array[4, 5] loop perform pg_temp.as_user(who); perform pg_temp.want('take over, person ' || who, pg_temp.said(format('select public.organizer_take_group_scoring(%L, 1::smallint)', st)), 'only the organizer or an admin%'); end loop;
  perform pg_temp.as_user(3); perform public.organizer_take_group_scoring(st, 1::smallint); v := public.save_game_score_bundle(p1, 0, '{"scores":[5]}', false);
  if v -> 'scores' <> '[5]' then raise exception 'FAIL: the club admin''s score: %', v; end if;
  perform pg_temp.as_maintenance();
  if (select count(*) from public.notifications where user_id = pg_temp.u(1) and type = 'scoring_taken_over') <> 1 then raise exception 'FAIL: the group''s scorer was not told'; end if;
  if not exists (select 1 from public.score_audit where game_id = st and changed_by = pg_temp.u(3)) then raise exception 'FAIL: not in the score history under his name'; end if;
  -- nothing but scores, straight to the table
  perform pg_temp.as_user(3); perform pg_temp.want('a handicap', pg_temp.said(format('update public.game_players set course_handicap = 30 where id = %L', p1)), 'You can correct the scores%');
  perform pg_temp.want('a name', pg_temp.said(format('update public.game_players set display_name = %L where id = %L', 'X', p1)), 'You can correct the scores%');
  -- the organizer takes it from him, and he from the organizer
  perform pg_temp.as_user(0); perform public.organizer_take_group_scoring(st, 1::smallint); perform pg_temp.as_user(3); if pg_temp.said(save) = 'ok' then raise exception 'FAIL: still scoring after the organizer took it'; end if;
  perform pg_temp.as_maintenance(); if not exists (select 1 from public.notifications where user_id = pg_temp.u(3) and message like '%from you.') then raise exception 'FAIL: the club admin was not told it was taken from him'; end if;
  perform pg_temp.as_user(3); perform public.organizer_take_group_scoring(st, 1::smallint); perform pg_temp.want('and back', pg_temp.said(save), 'ok');
  -- no longer an admin: at once, though he still holds the group; the organizer can take it
  perform pg_temp.as_maintenance(); update public.group_members set role = 'member' where group_id = club and user_id = pg_temp.u(3);
  perform pg_temp.as_user(3); perform pg_temp.want('demoted while holding', pg_temp.said(save), 'Player not found%');
  update public.game_players set scores = '[9]' where id = p1; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a demoted admin wrote straight to the table'; end if;
  perform pg_temp.as_maintenance(); update public.group_members set role = 'admin' where group_id = club and user_id = pg_temp.u(3);
  -- hand back
  perform pg_temp.as_user(3); perform public.organizer_release_group_scoring(st, 1::smallint);
  perform pg_temp.as_maintenance(); if (select organizer_scoring_groups from public.games where id = st) <> '{}' then raise exception 'FAIL: not handed back'; end if;

  -- team scores, live: only while holding the group
  perform pg_temp.as_user(3);
  perform pg_temp.want('a live scramble without the group', pg_temp.said(format('select public.save_scramble_score_fenced(%L, 0, %L, %L, 0, 4, null)', sc, 'f1', 'a')), '%not allowed%');
  perform public.organizer_take_group_scoring(sc, 1::smallint); perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 0, 4, null);
  perform public.organizer_take_group_scoring(al, 1::smallint); perform public.save_alt_shot_score_fenced(al, 0, 'f1', 'b', 0, 5);
  select count(*) into n from public.game_alt_shot_scores where game_id in (sc, al); if n <> 2 then raise exception 'FAIL: team scores: %', n; end if;

  -- they are in the score history: the team by its players, the hole, from what to what, who
  perform public.save_scramble_score_fenced(sc, 0, 'f1', 'a', 0, 3, null); perform pg_temp.as_maintenance();
  if (select string_agg(player_name || ' h' || hole_index + 1 || ' ' || coalesce(old_value::text, '-') || '>' || new_value || ' ' || right(changed_by::text, 1), ', ' order by id) from public.score_audit where game_id in (sc, al))
    is distinct from 'C0 & C1 h1 ->4 3, C2 & C5 h1 ->5 3, C0 & C1 h1 4>3 3' then raise exception 'FAIL: team score history: %', (select string_agg(player_name || ' h' || hole_index + 1 || ' ' || coalesce(old_value::text, '-') || '>' || new_value || ' ' || right(changed_by::text, 1), ', ' order by id) from public.score_audit where game_id in (sc, al)); end if;
  -- a system admin holding a live group can still mark a player out
  perform pg_temp.as_user(6); perform public.organizer_take_group_scoring(st, 1::smallint); update public.game_players set no_show = true where id = p1; get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: a system admin could not mark a player out'; end if;
  update public.game_players set no_show = false where id = p1; perform public.organizer_release_group_scoring(st, 1::smallint); perform pg_temp.as_maintenance();
  -- a game not announced yet is its organizer's alone, also through the functions
  update public.games set players_notified_at = null where id = sc; perform pg_temp.as_user(3);
  if public.is_game_club_admin(sc) or (select count(*) from public.admin_score_audit(sc)) <> 0 then raise exception 'FAIL: a draft is open to the club admin'; end if;
  perform pg_temp.want('a draft', pg_temp.said(format('select public.organizer_take_group_scoring(%L, 1::smallint)', sc)), 'only the organizer or an admin%');
  perform pg_temp.as_maintenance(); update public.games set players_notified_at = now() where id = sc;

  -- ENDED
  perform pg_temp.as_maintenance(); update public.games set status = 'ended' where id in (st, sc, al);
  foreach who in array array[1, 4, 5] loop perform pg_temp.as_user(who); if pg_temp.said(save) = 'ok' then raise exception 'FAIL: person % changed an ended card', who; end if;
    perform pg_temp.want('re-post, person ' || who, pg_temp.said(format('select public.repost_game_rounds(%L)', st)), 'only the organizer or an admin%'); end loop;
  -- without "Correct scores": what a phone kept while it was offline is refused as late, for a club admin too; and saying it doesn't help anybody else
  perform pg_temp.as_user(3); perform pg_temp.want('a late score', pg_temp.said(replace(save, '[5]', '[7]')), 'This game has ended%');
  perform pg_temp.want('a late scramble score', pg_temp.said(format('select public.save_scramble_score_fenced(%L, 0, %L, %L, 0, 6, null)', sc, 'f1', 'a')), 'This game has ended%');
  foreach who in array array[1, 4, 5] loop perform pg_temp.as_user(who, true); if pg_temp.said(replace(save, '[5]', '[7]')) = 'ok' then raise exception 'FAIL: person % by saying "correcting"', who; end if; end loop;
  foreach who in array array[3, 6] loop
    perform pg_temp.as_user(who, true); v := public.save_game_score_bundle(p1, 0, jsonb_build_object('scores', jsonb_build_array(who)), false); if v -> 'scores' <> jsonb_build_array(who) then raise exception 'FAIL: ended, person %: %', who, v; end if;
    perform pg_temp.want('ended scramble, person ' || who, pg_temp.said(format('select public.save_scramble_score_fenced(%L, 0, %L, %L, 0, 6, null)', sc, 'f1', 'a')), 'ok');
    perform pg_temp.want('ended alternate shot, person ' || who, pg_temp.said(format('select public.save_alt_shot_score_fenced(%L, 0, %L, %L, 0, 6)', al, 'f1', 'b')), 'ok');
    perform pg_temp.want('an ended handicap, person ' || who, pg_temp.said(format('update public.game_players set course_handicap = 30 where id = %L', p1)), 'You can correct the scores%');
    perform pg_temp.want('the history, person ' || who, pg_temp.said(format('select 1 / (select count(*) from public.admin_score_audit(%L))::int', st)), 'ok');
  end loop;
  perform pg_temp.as_user(4); perform pg_temp.want('the history, another club', pg_temp.said(format('select 1 / (select count(*) from public.admin_score_audit(%L))::int', st)), 'division by zero');
  perform pg_temp.as_user(4); update public.game_players set scores = '[9]' where id = p1; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: another club''s admin wrote to the table'; end if;
  -- the correction is noted, and the rounds can be posted again; the organizer hears of it once
  perform pg_temp.as_maintenance(); if (select scores_corrected_at from public.games where id = st) is null then raise exception 'FAIL: the correction was not noted'; end if;
  perform pg_temp.as_user(3); perform public.repost_game_rounds(st); perform pg_temp.as_user(0); perform public.repost_game_rounds(st);
  perform pg_temp.as_maintenance(); if (select count(*) from public.notifications where user_id = pg_temp.u(0) and type = 'scores_corrected') <> 1 then raise exception 'FAIL: the organizer was not told once'; end if;
  -- the organizer and a player's own rights are as they were
  perform pg_temp.as_user(0); perform pg_temp.want('the organizer, ended', pg_temp.said(save), 'ok');
  raise notice 'CLUB_ADMINS_FIX_SCORES_PASS';
end $$;
rollback;
