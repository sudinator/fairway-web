-- 0278_club_merge_moves_everything.sql
-- 212.222 (owner, Jan 1: "yes start on it"). Merging club A into club B moved members, rounds, games and courses, then deleted A, and with A its tee times, Ryder Cups,
-- Buckets, expenses, payments and guests (0032 is older than all of them). A club with a played Ryder Cup session couldn't be merged at all. Now everything moves:
--   Ryder Cups, tee times (a number already used in B gets B's next one), Money (A's General becomes a Bucket "General (A)" when B has its own; archived Buckets stay
--   archived; no balance changes), guests, reports (B's own stays where both have one), course corrections and requests, the activity and money history.
--   Somebody in both clubs stays once; if B had removed them but they are active in A, they are active in B. B's role stands for them.
--   A course name both have: B keeps its own, and A's stays in BNN (it was deleted, also from any other club that used it).
--   Refused: a test club with a real one, a club that isn't active as the target. At the end nothing of A's may be left, or the whole merge is undone.
--   Nobody is told that somebody "joined", and links in older notices open the club that is left.
--   Tee time numbers go on after 99 in a year (27100); the hundredth was refused.
-- AUTHORIZATION: system admins only, as before; anyone else is now told so (it did nothing, without a word). The three guards below let a row through only inside this
--   function and only when its club is the one thing that changes.
-- TESTS: ci/assert-club-merge.sql
-- Safe to run again.

CREATE OR REPLACE FUNCTION public._guard_expense_frozen_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_closed boolean;
begin
  -- 0278: its whole Bucket moves to another club with it (admin_merge_group), and nothing else about it changes
  if tg_op = 'UPDATE' then
    if current_setting('bnn.club_merge', true) = '1' and (to_jsonb(new) - 'group_id') = (to_jsonb(old) - 'group_id') then return new; end if;
  end if;
  -- Block edits/deletes of an expense that currently sits in a CLOSED event.
  if tg_op in ('UPDATE','DELETE') and old.event_id is not null then
    select (status = 'closed') into v_closed from group_events where id = old.event_id;
    if coalesce(v_closed, false) then
      raise exception 'this expense is in a closed event — reopen the event to change it';
    end if;
  end if;
  -- Block adding/moving an expense INTO a closed or cross-group event.
  if tg_op in ('INSERT','UPDATE') and new.event_id is not null then
    select (status = 'closed') into v_closed from group_events
      where id = new.event_id and group_id = new.group_id;
    if not found then
      raise exception 'event not found for this group';
    end if;
    if coalesce(v_closed, false) then
      raise exception 'cannot add or move an expense into a closed event — reopen it first';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $function$;

CREATE OR REPLACE FUNCTION public._money_audit_expense()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_action text; v_eid uuid; v_gid uuid;
begin
  if tg_op = 'UPDATE' then   -- 0278: moved with its club, not edited
    if current_setting('bnn.club_merge', true) = '1' and (to_jsonb(new) - 'group_id') = (to_jsonb(old) - 'group_id') then return new; end if;
  end if;
  if tg_op = 'INSERT' then v_action := 'created'; v_eid := new.id; v_gid := new.group_id;
  elsif tg_op = 'UPDATE' then v_action := 'edited'; v_eid := new.id; v_gid := new.group_id;
  else v_action := 'deleted'; v_eid := old.id; v_gid := old.group_id;
  end if;
  begin
    insert into public.money_audit (group_id, expense_id, actor_id, action, snapshot)
      values (v_gid, v_eid, auth.uid(), v_action, public._money_snapshot(v_eid));
  exception when others then
    null;  -- auditing must never block the underlying write
  end;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_competition_game_structure()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cs public.competition_sessions%rowtype;
  c public.competitions%rowtype;
begin
  select * into cs from public.competition_sessions where game_id = old.id limit 1;
  if not found then return new; end if;
  select * into c from public.competitions where id = cs.competition_id;
  if new.group_id is distinct from c.group_id then raise exception 'Cup session game must remain in the Cup club'; end if;
  -- 0278: the game moves with its Cup (admin_merge_group). An old game isn't judged again by today's rules
  if current_setting('bnn.club_merge', true) = '1' and (to_jsonb(new) - 'group_id') = (to_jsonb(old) - 'group_id') then return new; end if;
  if new.game_type::text <> cs.format then raise exception 'Cup session format cannot change after linking'; end if;
  if cs.format = 'trifecta' and not public.valid_cup_trifecta_structure(new) then
    raise exception 'Cup Trifecta requires complete 2-v-2 foursomes, match scoring and best ball';
  end if;
  -- 0212: a Cup scramble is team v team, and no team may be larger than the session's size (owner: the two teams in
  -- a match have the same number of players; setup requires every match to be exactly N v N before play).
  if cs.format = 'scramble' then
    if new.scramble_mode is distinct from 'match' then raise exception 'A Ryder Cup scramble is team v team'; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(new.foursomes, '[]'::jsonb)) f
                where jsonb_array_length(coalesce(f -> 'a', '[]'::jsonb)) > coalesce(cs.scramble_team_size, 2)
                   or jsonb_array_length(coalesce(f -> 'b', '[]'::jsonb)) > coalesce(cs.scramble_team_size, 2)) then
      raise exception 'Teams in this Ryder Cup scramble have % players each', coalesce(cs.scramble_team_size, 2);
    end if;
  end if;
  -- 0244: a Cup Lowdown is team v team (one match per group), and no team larger than the session's size
  if cs.format = 'lowdown' then
    if new.lowdown_mode is distinct from 'match' then raise exception 'A Ryder Cup Lowdown is team v team'; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(new.foursomes, '[]'::jsonb)) f
                where jsonb_array_length(coalesce(f -> 'a', '[]'::jsonb)) > coalesce(cs.scramble_team_size, 2)
                   or jsonb_array_length(coalesce(f -> 'b', '[]'::jsonb)) > coalesce(cs.scramble_team_size, 2)) then
      raise exception 'Teams in this Ryder Cup Lowdown have % players each', coalesce(cs.scramble_team_size, 2);
    end if;
  end if;
  if jsonb_array_length(coalesce(to_jsonb(new.teams), '[]'::jsonb)) <> 2
     or coalesce(new.teams->0->>'key','') <> 'A'
     or coalesce(new.teams->1->>'key','') <> 'B'
     or coalesce(new.teams->0->>'name','') <> c.team_a_name
     or coalesce(new.teams->1->>'name','') <> c.team_b_name then
    raise exception 'Cup session team names cannot change after linking';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_group_member()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare nm text; cn text; v_other integer; v_signed timestamptz; v_who text;
begin
  if new.user_id is null or new.status is distinct from 'active' then return new; end if;
  if current_setting('bnn.club_merge', true) = '1' then return new; end if;   -- 0278: two clubs became one; nobody "joined"
  if tg_op = 'UPDATE' and old.status is not distinct from 'active' then return new; end if;
  nm := public.person_label(new.user_id);
  select name into cn from groups where id = new.group_id;

  -- 210.9: a support visit is not a join — tell the club's admins, honestly.
  if coalesce(new.is_support, false) then
    insert into notifications (user_id, message, group_id, type, link)
    select gm.user_id, nm || ' (BNN admin) looked in on ' || coalesce(cn, 'your club') || ' to help with support. Support visits are logged.',
           new.group_id, 'support_visit', '/?tab=groups'
      from group_members gm
     where gm.group_id = new.group_id and gm.status = 'active' and gm.role = 'admin' and gm.user_id is not null
       and not coalesce(gm.is_support, false) and gm.user_id is distinct from new.user_id;
    return new;
  end if;

  select count(*) into v_other from group_members
   where user_id = new.user_id and status = 'active' and group_id <> new.group_id and not coalesce(is_support, false);
  select created_at into v_signed from auth.users where id = new.user_id;
  v_who := case
    when v_other = 0 and v_signed > now() - interval '2 days' then ' (new to BNN, signed up ' ||
      case when v_signed::date = current_date then 'today' else 'yesterday' end || ')'
    when v_other = 0 then ' (their first club)'
    else ' (already in ' || v_other || ' other club' || case when v_other = 1 then '' else 's' end || ')'
  end;
  insert into notifications (user_id, message, group_id, type, link)
  select gm.user_id, nm || ' joined ' || coalesce(cn, 'your club') || v_who || '.',
         new.group_id, 'group_member', '/?tab=groups'
    from group_members gm
   where gm.group_id = new.group_id and gm.status = 'active' and gm.user_id is not null
     and not coalesce(gm.is_support, false)          -- 210.9: support visitors aren't told about joins
     and gm.user_id is distinct from new.user_id;
  return new;
end $function$;

-- The next tee time number of a club for a year: 2701 … 2799, then 27100, 27101 … (after 2799 it said 2800, which is next year's, then 2800 again, and the tee time was refused)
create or replace function public.next_tee_seq(p_group uuid, p_date date)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare yy int := extract(year from coalesce(p_date, current_date))::int % 100; v int;
begin
  select greatest(coalesce(max(seq), 0) + 1, yy * 100 + 1) into v from public.tee_times where group_id = p_group and seq >= yy * 100 and seq < (yy + 1) * 100;
  if v < (yy + 1) * 100 then return v; end if;
  select greatest(coalesce(max(seq), 0) + 1, yy * 1000 + 100) into v from public.tee_times where group_id = p_group and seq >= yy * 1000 + 100 and seq < (yy + 1) * 1000;
  return v;
end $function$;
revoke all on function public.next_tee_seq(uuid, date) from public, anon, authenticated;
create or replace function public.assign_tee_seq()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if NEW.seq is not null then return NEW; end if;
  perform pg_advisory_xact_lock(hashtext(NEW.group_id::text));
  NEW.seq := public.next_tee_seq(NEW.group_id, NEW.play_date);
  return NEW;
end $function$;

create or replace function public.admin_merge_group(p_source uuid, p_target uuid)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare src public.groups%rowtype; tgt public.groups%rowtype; r record; t record; v_left text; v_n bigint; v_kinds jsonb;
  v_default constant jsonb := '[{"k":"scheduled","label":"Club game","color":"green","is_default":true},{"k":"major","label":"Major","color":"amber","is_default":false},{"k":"friendly","label":"Friendly","color":"blue","is_default":false}]';
begin
  if not public.is_admin() then raise exception 'Only a system admin can merge clubs.' using errcode = '42501'; end if;
  if p_source = p_target then raise exception 'source and target must differ'; end if;
  select * into src from public.groups where id = p_source for update;
  if not found then raise exception 'That club no longer exists.' using errcode = 'P0002'; end if;
  select * into tgt from public.groups where id = p_target for update;
  if not found then raise exception 'The club to merge into no longer exists.' using errcode = 'P0002'; end if;
  if coalesce(tgt.status, 'active') <> 'active' then raise exception '% isn''t an active club. Restore it first.', tgt.name using errcode = 'P0001'; end if;
  if src.is_test is distinct from tgt.is_test then raise exception 'A test club and a real club can''t be merged.' using errcode = 'P0001'; end if;
  perform set_config('bnn.club_merge', '1', true);

  -- members: once each
  delete from public.group_members where group_id = p_source and is_support;
  for r in select s.id, s.status, s.role, s.user_id, d.id as there, d.status as there_status, d.is_support as there_support
             from public.group_members s join lateral (select * from public.group_members x where x.group_id = p_target and (x.user_id = s.user_id
                                                               or ((x.user_id is null or s.user_id is null) and btrim(s.email::text) <> '' and lower(x.email::text) = lower(s.email::text)))
                                                        order by (x.status = 'active') desc, (x.user_id = s.user_id) desc nulls last limit 1) d on true
            where s.group_id = p_source loop
    update public.group_members set user_id = r.user_id where id = r.there and user_id is null and r.user_id is not null;
    if r.status = 'active' and (r.there_status is distinct from 'active' or r.there_support) then
      update public.group_members set status = 'active', is_support = false, role = r.role where id = r.there;   -- as anybody else who moves; an admin right from before they were removed doesn't come back
    end if;
    delete from public.group_members where id = r.id;
  end loop;
  update public.group_members set group_id = p_target where group_id = p_source;

  -- Ryder Cups before their tee times and games, which must be in the Cup's club
  update public.competitions set group_id = p_target where group_id = p_source;
  perform pg_advisory_xact_lock(hashtext(p_target::text));
  update public.tee_times a set group_id = p_target where a.group_id = p_source and a.seq is not null and not exists (select 1 from public.tee_times b where b.group_id = p_target and b.seq = a.seq);
  for r in select id, play_date from public.tee_times where group_id = p_source order by play_date, seq nulls last, id loop
    update public.tee_times set group_id = p_target, seq = public.next_tee_seq(p_target, r.play_date) where id = r.id;
  end loop;
  update public.rounds set group_id = p_target where group_id = p_source;
  update public.games  set group_id = p_target where group_id = p_source;

  -- the tee time types A's tee times use and B doesn't have, while there is room (six at most)
  v_kinds := case when jsonb_typeof(tgt.tee_kinds) = 'array' and jsonb_array_length(tgt.tee_kinds) > 0 then tgt.tee_kinds else v_default end;
  for r in select k from jsonb_array_elements(src.tee_kinds) k where jsonb_typeof(src.tee_kinds) = 'array'
             and exists (select 1 from public.tee_times x where x.group_id = p_target and x.kind = k ->> 'k') loop
    if jsonb_array_length(v_kinds) < 6 and not exists (select 1 from jsonb_array_elements(v_kinds) h where h ->> 'k' = r.k ->> 'k') then
      v_kinds := v_kinds || jsonb_build_array(r.k || '{"is_default": false}');
      update public.groups set tee_kinds = v_kinds where id = p_target;
    end if;
  end loop;

  -- Money: Buckets first, then what is in them
  if exists (select 1 from public.group_events where group_id = p_target and is_general) then
    update public.group_events set is_general = false, name = name || ' (' || src.name || ')' where group_id = p_source and is_general;
  end if;
  update public.group_events set group_id = p_target where group_id = p_source;
  update public.group_guests set group_id = p_target where group_id = p_source;
  update public.expenses set group_id = p_target where group_id = p_source;
  update public.settlements s set dedup_key = null where s.group_id = p_source and s.dedup_key is not null
     and exists (select 1 from public.settlements x where x.group_id = p_target and x.dedup_key = s.dedup_key);
  update public.settlements set group_id = p_target where group_id = p_source;
  update public.settlement_allocations set group_id = p_target where group_id = p_source;

  -- courses: a name B has already stays B's in the club's list; the course itself is never deleted
  delete from public.group_course_overrides s where s.group_id = p_source and (exists (select 1 from public.group_course_overrides x where x.group_id = p_target and x.course_id = s.course_id)
      or exists (select 1 from public.group_courses x where x.group_id = p_target and x.course_id = s.course_id));   -- a course B already has keeps B's data
  delete from public.group_courses s where s.group_id = p_source and exists (
    select 1 from public.group_courses x where x.group_id = p_target and (x.course_id = s.course_id
      or exists (select 1 from public.favorite_courses a, public.favorite_courses b where a.id = s.course_id and b.id = x.course_id and not b.deleted and lower(btrim(a.name)) = lower(btrim(b.name)))));
  update public.group_courses set group_id = p_target where group_id = p_source;
  update public.favorite_courses s set group_id = null where s.group_id = p_source and exists (select 1 from public.favorite_courses x where x.group_id = p_target and x.name = s.name);
  update public.favorite_courses set group_id = p_target where group_id = p_source;
  update public.group_course_overrides set group_id = p_target where group_id = p_source;
  update public.course_change_requests set group_id = p_target where group_id = p_source;

  -- reports: one for each period
  delete from public.club_reports s where s.group_id = p_source and exists (select 1 from public.club_reports x where x.group_id = p_target and x.period_key = s.period_key);
  update public.club_reports set group_id = p_target where group_id = p_source;
  update public.profiles set active_group_id = p_target where active_group_id = p_source;
  update public.profiles set pending_group = p_target where pending_group = p_source;   -- a sign-up waiting to be let in
  update public.notifications set link = replace(link, p_source::text, p_target::text) where link like '%' || p_source::text || '%';

  -- everything else that names a club (invites, notices, activity, history): whatever the table, today's or a later one
  for t in select c.table_name from information_schema.columns c join information_schema.tables b on b.table_schema = c.table_schema and b.table_name = c.table_name and b.table_type = 'BASE TABLE'
            where c.table_schema = 'public' and c.column_name = 'group_id' order by 1 loop
    execute format('update public.%I set group_id = $1 where group_id = $2', t.table_name) using p_target, p_source;
    execute format('select count(*) from public.%I where group_id = $1', t.table_name) into v_n using p_source;
    if v_n > 0 then v_left := concat_ws(', ', v_left, t.table_name); end if;
  end loop;
  if v_left is not null then raise exception 'Not merged: something of % couldn''t be moved (%).', src.name, v_left using errcode = 'P0001'; end if;
  perform set_config('bnn.club_merge', '', true);
  delete from public.groups where id = p_source;
end; $function$;
revoke all on function public.admin_merge_group(uuid, uuid) from public, anon;
grant execute on function public.admin_merge_group(uuid, uuid) to authenticated, service_role;

select public.record_migration('0278_club_merge_moves_everything');
