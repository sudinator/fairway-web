-- 0271: nine-hole handicaps. The TABLE is lib/nine-holes.test.tsx's: keep them the same. Then real games: the tee's nines reach the player's row,
-- follow a change of holes, tee or course, can't be sent by a client, and a posted round carries exactly what the game played with.
begin;
do $$
declare
  t record; v jsonb; r record; org uuid := '27100000-0000-0000-0000-0000000000a1'; b uuid := '27100000-0000-0000-0000-0000000000a2'; club uuid; crs uuid; gm uuid; n int;
  front jsonb := (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i * 2 - 1) order by i) from generate_series(1, 9) i);
  back jsonb := (select jsonb_agg(jsonb_build_object('n', i + 9, 'par', case when i = 9 then 5 else 4 end, 'si', i * 2) order by i) from generate_series(1, 9) i);
begin
  for t in select * from (values
    (8.7, 121, 70.6, 72, '{"rating":35.3,"slope":121,"par":36}'::jsonb, 4), (15, 128, 69.4, 72, '{"rating":35.1,"slope":132,"par":36}', 8), (15, 128, 69.4, 72, '{"rating":34.3,"slope":123,"par":36}', 6),
    (15, 128, 69.4, 72, null, 7), (14.7, 133, 72.3, 70, '{"rating":36.3,"slope":135,"par":35}', 10), (20, 132, 70.7, 70, null, 12), (10.4, 133, 72.3, 70, null, 7), (-4.5, 133, 72.3, 70, null, -1),
    (0, 113, 72, 72, null, 0), (36, 113, 72, 72, null, 18), (15, 120, 35.2, 36, null, 7), (13, 113, 72, 72, null, 7), (-3, 113, 72, 72, null, -1)) x(i, s, r, p, nine, want) loop
    if public.nine_course_handicap(t.i, t.s, t.r, t.p, t.nine, 99) is distinct from t.want then raise exception 'nine-hole handicap % / % / % / % / %: % instead of %', t.i, t.s, t.r, t.p, t.nine, public.nine_course_handicap(t.i, t.s, t.r, t.p, t.nine, 99), t.want; end if;
  end loop;
  -- typos never get used: rating, slope, nines, right or wrong
  for t in select * from (values (72.3, 133, '{"front":{"rating":36.0,"slope":131},"back":{"rating":36.3,"slope":135}}'::jsonb, true), (76.8, 146, '{"front":{"rating":38.1,"slope":144},"back":{"rating":38.7,"slope":148}}', true),
    (69.4, 128, '{"front":{"rating":35.1,"slope":132},"back":{"rating":34.3,"slope":123}}', true), (68.3, 126, '{"front":{"rating":32.8,"slope":121},"back":{"rating":35.5,"slope":131}}', true), (72.3, 133, '{"front":{"rating":36.0,"slope":131}}', true),
    (72.3, 133, '{"front":{"rating":36.0,"slope":131},"back":{"rating":33.6,"slope":135}}', false), (72.3, 133, '{"front":{"rating":36.0,"slope":131},"back":{"rating":36.3,"slope":153}}', false), (72.3, 133, '{"front":{"rating":36.0,"slope":131},"back":{"rating":36.3,"slope":139}}', false),
    (72.3, 133, '{"front":{"rating":26.0,"slope":131}}', false), (72.3, 133, '{"front":{"rating":36.0,"slope":101}}', false)) x(r, s, n, good) loop
    if (public.checked_nines(t.n, t.r, t.s) is not null) is distinct from t.good then raise exception 'typo check % / % %: %', t.r, t.s, t.n, public.checked_nines(t.n, t.r, t.s); end if;
  end loop;
  if public.nine_course_handicap(null, null, null, 72, null, 15) <> 8 then raise exception 'no index: half the stored figure'; end if;

  insert into auth.users(id, email) values (org, 'org271@w.test'), (b, 'b271@w.test') on conflict do nothing;
  insert into public.profiles(id, display_name, account_status) values (org, 'Org', 'active'), (b, 'Bea', 'active') on conflict (id) do nothing;
  insert into public.groups(name, created_by) values ('Nine Club 271', org) returning id into club;
  insert into public.favorite_courses(user_id, name, data) values (org, 'Nine Oaks 271', jsonb_build_object('name', 'Nine Oaks 271', 'holes', front || back, 'tees', jsonb_build_array(
    jsonb_build_object('name', 'Blue', 'rating', 69.4, 'slope', 128, 'par', 73, 'nines', '{"front":{"rating":35.1,"slope":132},"back":{"rating":34.3,"slope":123}}'::jsonb),
    jsonb_build_object('name', 'White', 'rating', 67.0, 'slope', 120, 'par', 73)))) returning id into crs;

  insert into public.games(code, name, course, group_id, created_by, game_type, holes_meta, course_par, status) values ('271001', 'Back nine', 'Nine Oaks 271', club, org, 'stableford', back, 73, 'active') returning id into gm;
  insert into public.game_players(game_id, user_id, display_name, handicap_index, tee_name, rating, slope, course_handicap, scores, nine) values
    (gm, org, 'Org', 15, 'Blue', 69.4, 128, 13, '[5,5,5,5,5,5,5,5,5]', '{"rating":20,"slope":55,"par":1}'), (gm, b, 'Bea', 10.4, 'White', 67.0, 120, 5, '[5,5,5,5,5,5,5,5,5]', '{"rating":20,"slope":55,"par":1}');
  select nine into v from public.game_players where game_id = gm and user_id = org; if v is distinct from '{"par":37,"slope":123,"rating":34.3}'::jsonb then raise exception 'the back nine of the tee: %', v; end if;
  select nine into v from public.game_players where game_id = gm and user_id = b; if v is not null then raise exception 'a tee without nines is estimated, whatever the client sends: %', v; end if;
  update public.game_players set nine = '{"rating":20,"slope":55,"par":1}' where game_id = gm; if exists (select 1 from public.game_players where game_id = gm and nine->>'slope' = '55') then raise exception 'a client could write a nine'; end if;

  update public.games set holes_meta = front where id = gm; select nine into v from public.game_players where game_id = gm and user_id = org; if v->>'slope' is distinct from '132' or v->>'par' <> '36' then raise exception 'changed to the front nine: %', v; end if;
  update public.games set holes_meta = front || back where id = gm; if exists (select 1 from public.game_players where game_id = gm and nine is not null) then raise exception '18 holes have no nine'; end if;
  update public.games set holes_meta = back where id = gm;
  update public.favorite_courses set data = jsonb_set(data, '{tees,0,nines,back,slope}', '125') where id = crs;   -- the library edited while the game is on
  update public.game_players set scores = '[5,5,5,5,5,5,5,5,6]' where game_id = gm; select nine into v from public.game_players where game_id = gm and user_id = org; if v->>'slope' <> '123' then raise exception 'a library edit changed a game under way: %', v; end if;

  perform public.post_game_rounds_internal(gm, false);
  select * into r from public.rounds where game_id = gm and user_id = org;
  if (r.rating, r.slope, r.course_par, r.course_handicap) is distinct from (34.3::numeric, 123::numeric, 37, 5) then raise exception 'posted on the nine''s own rating: % % % %', r.rating, r.slope, r.course_par, r.course_handicap; end if;   -- 7.5 x 123/113 - 2.7 = 5.46
  select * into r from public.rounds where game_id = gm and user_id = b;
  if (r.rating, r.slope, r.course_handicap) is distinct from (34::numeric, 120::numeric, 3) then raise exception 'posted on the estimate: % % %', r.rating, r.slope, r.course_handicap; end if;   -- 5.2 x 120/113 - 3 = 2.52

  -- an 18-hole round keeps its rating and carries the tee's two nines, for when only one is played
  insert into public.rounds(user_id, course, tee_name, rating, slope, course_par, status, nines) values (org, 'Nine Oaks 271', 'Blue', 69.4, 128, 73, 'final', '{"front":{"rating":20,"slope":55}}') returning nines into v;
  if v->'front'->>'rating' is distinct from '35.1' or v->'back'->>'slope' is distinct from '125' then raise exception 'a round''s nines: %', v; end if;
  insert into public.rounds(user_id, course, tee_name, rating, slope, course_par, status) values (org, 'Nine Oaks 271', 'Blue', 70, 128, 73, 'final') returning nines into v; if v is not null then raise exception 'another rating is another tee: %', v; end if;

  -- the provider's nines: only where there are none and the 18-hole figures agree
  n := public.fill_course_nines(crs, '{"tees":[{"name":"blue","rating":69.4,"slope":128,"nines":{"front":{"rating":30,"slope":100}}},{"name":"White","rating":67.0,"slope":120,"nines":{"front":{"rating":33.4,"slope":118},"back":{"rating":99,"slope":122}}}]}');
  select data into v from public.favorite_courses where id = crs;
  if n <> 1 or v #>> '{tees,0,nines,front,rating}' <> '35.1' or v #> '{tees,1,nines}' is distinct from '{"front":{"rating":33.4,"slope":118}}'::jsonb or v #>> '{tees,1,slope}' <> '120' or jsonb_array_length(v->'holes') <> 18 then raise exception 'the provider''s nines: % %', n, v->'tees'; end if;
  if public.fill_course_nines(crs, '{"tees":[{"name":"White","rating":67.0,"slope":120,"nines":{"front":{"rating":31,"slope":110}}}]}') <> 0 or public.fill_course_nines(crs, '{}') <> 0 then raise exception 'filled twice'; end if;
  if (select source from public.course_versions where course_id = crs order by version desc limit 1) <> 'nine_ratings' then raise exception 'the course history should say where the nines came from'; end if;
  if has_function_privilege('authenticated', 'public.fill_course_nines(uuid, jsonb)', 'execute') or has_function_privilege('anon', 'public.tee_nines(text, uuid, text, numeric, numeric)', 'execute') then raise exception 'an internal helper is open to browsers'; end if;
  raise notice 'NINE_HOLE_PASS the table, the tee''s nine on the row, posting, own rounds, the provider''s nines';
end $$;
rollback;
