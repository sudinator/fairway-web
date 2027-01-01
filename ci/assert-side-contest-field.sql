-- assert-side-contest-field.sql — 0276 (212.221). A side contest result is for somebody in the game: not for a player who plays along or didn't turn up,
-- a guest who plays along, a club member who isn't in it, or an organizer who isn't playing.
begin;
insert into auth.users(id, email) select ('27600000-0000-0000-0000-0000000000a' || i)::uuid, 'sc' || i || '@sc.test' from generate_series(0, 4) i;
insert into public.profiles(id, display_name, account_status, email) select ('27600000-0000-0000-0000-0000000000a' || i)::uuid, 'Sc ' || i, 'active', 'sc' || i || '@sc.test' from generate_series(0, 4) i
  on conflict (id) do update set display_name = excluded.display_name, account_status = 'active';
insert into public.groups(id, name, created_by) values ('27600000-0000-0000-0000-00000000c1b0', 'Sc Club', '27600000-0000-0000-0000-0000000000a0');
insert into public.games(id, code, name, course, created_by, group_id, status, game_type, course_par, holes_meta) values ('27601000-0000-0000-0000-000000000001', '276001', 'Sc game', 'Oak', '27600000-0000-0000-0000-0000000000a0', '27600000-0000-0000-0000-00000000c1b0', 'active', 'stableford', 72, '[]');
-- the organizer (0) isn't in it; 1 plays, 2 plays along, 3 didn't turn up, 4 is only in the club
insert into public.game_players(game_id, user_id, display_name, plays_along, no_show, is_guest) values
  ('27601000-0000-0000-0000-000000000001', '27600000-0000-0000-0000-0000000000a1', 'Sc 1', false, false, false), ('27601000-0000-0000-0000-000000000001', '27600000-0000-0000-0000-0000000000a2', 'Sc 2', true, false, false),
  ('27601000-0000-0000-0000-000000000001', '27600000-0000-0000-0000-0000000000a3', 'Sc 3', false, true, false), ('27601000-0000-0000-0000-000000000001', null, 'Guest In ', false, false, true), ('27601000-0000-0000-0000-000000000001', null, 'Guest Along', true, false, true);
insert into public.game_contests(id, game_id, kind, label, holes, unit, better, created_by) values ('27602000-0000-0000-0000-000000000001', '27601000-0000-0000-0000-000000000001', 'ctp', 'Closest', array[3], 'ft_in', 'low', '27600000-0000-0000-0000-0000000000a0');
do $$
declare x record; said text; got text := '';
begin
  for x in select * from (values (1, 0, 1, 'Sc 1', true), (2, 0, null, 'Guest In', true), (3, 1, 1, 'Sc 1', true), (4, 0, 2, 'Sc 2', false), (5, 0, 3, 'Sc 3', false), (6, 0, 4, 'Sc 4', false), (7, 0, 0, 'Sc 0', false), (8, 0, null, 'Guest Along', false), (9, 2, 2, 'Sc 2', false)) v(n, caller, who, name, fine) order by n loop
    perform set_config('request.jwt.claim.sub', '27600000-0000-0000-0000-0000000000a' || x.caller, true); perform set_config('request.jwt.claims', '{"sub":"27600000-0000-0000-0000-0000000000a' || x.caller || '","role":"authenticated"}', true);
    said := null;
    begin
      execute 'set local role authenticated';
      perform public.log_contest_entry('27602000-0000-0000-0000-000000000001', 3, case when x.who is null then null else ('27600000-0000-0000-0000-0000000000a' || x.who)::uuid end, null, x.name, 40);
    exception when others then said := sqlerrm; end;
    execute 'reset role';
    if x.fine and said is not null then raise exception 'FAIL case %: % refused: %', x.n, x.name, said; end if;
    if not x.fine and (said is null or said not like '%isn''t playing in this game%') then raise exception 'FAIL case %: % was let through or refused for another reason: %', x.n, x.name, coalesce(said, 'let through'); end if;
  end loop;
  if (select count(*) from public.game_contest_entries where contest_id = '27602000-0000-0000-0000-000000000001') <> 3 then raise exception 'FAIL three results expected'; end if;
  raise notice 'SIDE_CONTEST_FIELD_PASS';
end $$;
rollback;
