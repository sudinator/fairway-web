-- 0262_session_final_absent_tee_closed.sql
-- 212.187 (owner, Dec 27, three pieces of feedback from the end-to-end test):
--   1. A tee time whose game is COMPLETE is closed: upsert_tee_time_rsvp refuses a response on it (the app already
--      freezes the screen for members; the organizer could still change answers, and nothing stopped a direct write),
--      and the reminders skip it.
--   2. A Cup SESSION is final once its game is complete: competition_sessions row frozen (format, name, order, date, points,
--      planned matches, tee time, game link) and undeletable while the linked game's status is 'ended'; set_session_actual_matches
--      refuses it too. The lock follows the game — reopening the game unfreezes the session. The schedule-wide lock is unchanged.
--   3. The captains' pairings panel: (a) who is IN THIS ROUND when the session has no tee time — competition_session_pairings.absent
--      [user ids], set by a captain or the organizer through set_session_absent (refused when the session has a tee time: the
--      sign-ups are the field then; refused for a player placed in a match); (b) plays along for every format — the server never
--      limited it (set_session_play_along is unchanged); the app's rule was alternate-shot-only. get_live_competition sends absent.
-- AUTHORIZATION: set_session_absent is SECURITY DEFINER, granted to authenticated, captain-or-organizer like set_session_play_along.
-- The session trigger is SECURITY DEFINER with no grants (a trigger). Nothing else changes hands.
--   Review: set_session_pairings / set_session_play_along refuse an absent player; a trigger on tee_time_rsvps refuses
--   direct writes on a closed tee time (admins and maintenance exempt, as the setup locks are).
-- TESTS: ci/assert-session-final.sql; the fresh-database chain.

-- 1. a closed tee time
CREATE OR REPLACE FUNCTION public.upsert_tee_time_rsvp(p_tee_time uuid, p_user uuid, p_choice text, p_guest_names text[] DEFAULT '{}'::text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_group uuid; v_creator uuid; v_order integer; v_existing integer;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_choice not in ('in','out','maybe') then raise exception 'invalid RSVP choice' using errcode='22023'; end if;
  select group_id,created_by into v_group,v_creator from tee_times where id=p_tee_time;
  if v_group is null then raise exception 'tee time not found' using errcode='P0002'; end if;
  -- 0262: a tee time whose game is complete is closed (owner, Dec 27: responses must not change once the game is marked complete)
  if exists (select 1 from tee_times t join games g on g.id = t.game_id where t.id = p_tee_time and g.status = 'ended') then
    raise exception 'This tee time''s game is complete, so the sign-ups are closed' using errcode='55000';
  end if;
  if not (public.tee_time_visible_to(p_tee_time, auth.uid()) or public.is_group_admin(v_group, auth.uid())) then raise exception 'active group member required' using errcode='42501'; end if;
  if p_user is distinct from auth.uid() and auth.uid() is distinct from v_creator and not public.is_group_admin(v_group,auth.uid()) then
    raise exception 'not authorized to RSVP for this member' using errcode='42501';
  end if;
  if not public.tee_time_visible_to(p_tee_time, p_user) then raise exception 'target must be an active group member who can see this tee time (on the Cup roster, or invited)' using errcode='42501'; end if;

  perform pg_advisory_xact_lock(hashtext(p_tee_time::text));
  select signup_order into v_existing from tee_time_rsvps where tee_time_id=p_tee_time and user_id=p_user for update;
  if found then v_order:=v_existing;
  else select coalesce(max(signup_order),0)+1 into v_order from tee_time_rsvps where tee_time_id=p_tee_time;
  end if;

  insert into tee_time_rsvps(tee_time_id,user_id,choice,guest_names,signup_order,responded_at)
  values(p_tee_time,p_user,p_choice,case when p_choice='in' then coalesce(p_guest_names,'{}') else '{}'::text[] end,v_order,now())
  on conflict(tee_time_id,user_id) do update set choice=excluded.choice,guest_names=excluded.guest_names,responded_at=excluded.responded_at;
  return v_order;
end $function$;

CREATE OR REPLACE FUNCTION public.send_tee_reminders()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into notifications (user_id, message, group_id, type, link)
  select gm.user_id,
         'RSVP closes soon: ' || coalesce(nullif(t.course, ''), nullif(t.title, ''), 'tee time') || ', ' ||
         to_char(t.play_date, 'Dy Mon FMDD') ||
         coalesce(' at ' || (select string_agg(x, ', ' order by x) from unnest(t.tee_off_times) x), '') ||
         ' — ' || (select count(*) from tee_time_rsvps r where r.tee_time_id = t.id and r.choice = 'in') || ' in so far.',
         t.group_id, 'tee_reminder', '/?tt=' || t.id::text || '&r=deadline'
  from public.tee_times t
  join public.group_members gm on gm.group_id = t.group_id and gm.status = 'active' and gm.user_id is not null
  where t.status = 'upcoming'
    and not exists (select 1 from public.games g where g.id = t.game_id and g.status = 'ended')   -- 0262: a complete game needs no reminder
    and t.signup_deadline is not null
    and t.signup_deadline between now() and now() + interval '24 hours'
    and public.tee_time_visible_to(t.id, gm.user_id)
    and not exists (select 1 from public.tee_time_rsvps r where r.tee_time_id = t.id and r.user_id = gm.user_id)
    and not exists (select 1 from public.notifications n where n.user_id = gm.user_id and n.type = 'tee_reminder'
                      and n.link = '/?tt=' || t.id::text || '&r=deadline');

  insert into notifications (user_id, message, group_id, type, link, detail)
  select r.user_id,
         'Tee time today: ' || coalesce(nullif(t.course, ''), nullif(t.title, ''), 'see you out there') ||
         coalesce(' at ' || (select string_agg(x, ', ' order by x) from unnest(t.tee_off_times) x), '') ||
         ' — ' || (select count(*) from tee_time_rsvps r2 where r2.tee_time_id = t.id and r2.choice = 'in') || ' playing.',
         t.group_id, 'tee_reminder', '/?tt=' || t.id::text || '&r=day',
         (select string_agg(public.person_label(r3.user_id), ', ' order by public.person_label(r3.user_id))
            from tee_time_rsvps r3 where r3.tee_time_id = t.id and r3.choice = 'in' and r3.user_id is not null)
  from public.tee_times t
  join public.tee_time_rsvps r on r.tee_time_id = t.id and r.choice = 'in' and r.user_id is not null
  where t.status = 'upcoming'
    and not exists (select 1 from public.games g where g.id = t.game_id and g.status = 'ended')   -- 0262: a complete game needs no reminder
    and (now() at time zone 'America/New_York')::date = t.play_date
    and not exists (select 1 from public.notifications n where n.user_id = r.user_id and n.type = 'tee_reminder'
                      and n.link = '/?tt=' || t.id::text || '&r=day');
end $function$;

-- 2. a final session
create or replace function public.session_game_complete(p_game uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.games g where g.id = p_game and g.status = 'ended');
$$;
revoke all on function public.session_game_complete(uuid) from public, anon, authenticated;

create or replace function public.guard_final_competition_session() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.game_id is not null and public.session_game_complete(old.game_id) then
      raise exception 'This session''s game is complete, so the session is final and can''t be deleted' using errcode = '55000';
    end if;
    return old;
  end if;
  if old.game_id is not null and public.session_game_complete(old.game_id)
     and (old.competition_id, old.name, old.format, old.session_order, old.play_date, old.points_per_match, old.planned_match_count, old.tee_time_id, old.game_id,
          old.scramble_team_size, old.lowdown_count)
         is distinct from
         (new.competition_id, new.name, new.format, new.session_order, new.play_date, new.points_per_match, new.planned_match_count, new.tee_time_id, new.game_id,
          new.scramble_team_size, new.lowdown_count) then
    raise exception 'This session''s game is complete, so the session is final. Reopen the game first' using errcode = '55000';
  end if;
  return new;
end $$;
revoke all on function public.guard_final_competition_session() from public, anon, authenticated;
drop trigger if exists final_competition_session on public.competition_sessions;
create trigger final_competition_session
before update or delete on public.competition_sessions
for each row execute function public.guard_final_competition_session();

create or replace function public.set_session_actual_matches(p_session uuid, p_count integer, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s record; v_locked boolean; v_reason text := nullif(btrim(p_reason), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select cs.*, c.schedule_status, c.schedule_revision into s
    from competition_sessions cs join competitions c on c.id = cs.competition_id where cs.id = p_session;
  if s.id is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if not (public.can_manage_competition(s.competition_id, auth.uid())
          or (s.game_id is not null and exists (select 1 from games g where g.id = s.game_id and g.created_by = auth.uid()))) then
    raise exception 'Only the Cup organizer, a club admin or the game''s organizer can change a session''s matches' using errcode = '42501';
  end if;
  -- 0262: a final session (its game complete) keeps its count
  if s.game_id is not null and public.session_game_complete(s.game_id) then
    raise exception 'This session''s game is complete, so the session is final' using errcode = '55000';
  end if;
  if p_count is null or p_count < 1 or p_count > 100 then raise exception 'Planned matches must be 1 to 100' using errcode = '22023'; end if;
  if v_reason is null then raise exception 'Say why the session''s matches changed' using errcode = '22023'; end if;
  if p_count = s.planned_match_count then return; end if;
  v_locked := s.schedule_status = 'locked';
  if v_locked and p_count > s.planned_match_count then
    raise exception 'The Cup schedule is locked: a session''s matches can only go down. Reopen the schedule to add matches' using errcode = '55000';
  end if;
  perform set_config('bnn.adjust_matches', 'on', true);
  update competition_sessions set planned_match_count = p_count where id = p_session;
  perform set_config('bnn.adjust_matches', 'off', true);
  insert into competition_schedule_events(competition_id, revision, action, reason, actor_id, session_id, old_count, new_count)
  values (s.competition_id, coalesce(s.schedule_revision, 0), 'matches_adjusted', v_reason, auth.uid(), p_session, s.planned_match_count, p_count);
end $$;

-- 3. who is in this round, when the session has no tee time
alter table public.competition_session_pairings add column if not exists absent jsonb not null default '[]';   -- [user ids] not playing this round
insert into public.account_reference_columns(table_name, column_name, rule, key_columns, activity, note) values
  ('competition_session_pairings', 'absent', 'game_json', null, false, 'user ids inside the json')
on conflict (table_name, column_name) do nothing;

create or replace function public.set_session_absent(p_session uuid, p_ids uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_comp uuid; v_game uuid; v_tt uuid; v_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select competition_id, game_id, tee_time_id into v_comp, v_game, v_tt from public.competition_sessions where id = p_session;
  if v_comp is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if v_game is not null then raise exception 'This session''s game is set up' using errcode = '42501'; end if;
  if v_tt is not null then raise exception 'This session has a tee time — its sign-ups are the field' using errcode = '22023'; end if;
  if not (public.is_cup_captain(v_comp, 'A', v_uid) or public.is_cup_captain(v_comp, 'B', v_uid) or public.can_manage_competition(v_comp, v_uid)) then
    raise exception 'Only a captain or the Cup organizer can set who is playing' using errcode = '42501';
  end if;
  foreach v_id in array coalesce(p_ids, '{}') loop
    if not exists (select 1 from public.competition_players cp where cp.competition_id = v_comp and cp.user_id = v_id) then raise exception 'Not on the Cup roster' using errcode = '22023'; end if;
    if exists (select 1 from public.competition_session_pairings pp, jsonb_array_elements(coalesce(pp.matches, '[]'::jsonb)) m
                where pp.session_id = p_session and (m -> 'a' ? v_id::text or m -> 'b' ? v_id::text)) then
      raise exception 'A player in a match is playing — take them out of the match first' using errcode = '22023';
    end if;
  end loop;
  -- who plays changes the plan, so both sides confirm again; a player not playing isn't playing along either
  insert into public.competition_session_pairings(session_id, absent, updated_by) values (p_session, coalesce(to_jsonb(p_ids), '[]'::jsonb), v_uid)
    on conflict (session_id) do update set absent = excluded.absent, updated_by = excluded.updated_by, updated_at = now(), a_confirmed_at = null, b_confirmed_at = null,
      play_along = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(competition_session_pairings.play_along) x where not (excluded.absent ? (x #>> '{}')));
end $$;
revoke all on function public.set_session_absent(uuid, uuid[]) from public, anon;
grant execute on function public.set_session_absent(uuid, uuid[]) to authenticated;

-- a captain on a stale screen can't place, or mark as playing along, a player ticked out of the round
CREATE OR REPLACE FUNCTION public.set_session_pairings(p_session uuid, p_side text, p_slots jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid(); s public.competition_sessions%rowtype; v_comp uuid; v_tt uuid; v_cur jsonb; v_next jsonb := '[]'::jsonb;
  v_n int; v_ids jsonb; v_id uuid; v_other text := case when p_side = 'A' then 'b' else 'a' end; v_mine text := lower(p_side);
  v_slot jsonb; v_max int := 0; v_row jsonb; v_seen uuid[] := '{}';
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_side not in ('A','B') then raise exception 'Side must be A or B' using errcode = '22023'; end if;
  select * into s from public.competition_sessions where id = p_session;
  if s.id is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if s.game_id is not null then raise exception 'This session''s game is set up — change the groups in Manage Game' using errcode = '42501'; end if;
  v_comp := s.competition_id;
  if not (public.is_cup_captain(v_comp, p_side, v_uid) or public.can_manage_competition(v_comp, v_uid)) then
    raise exception 'Only this side''s captain or the Cup organizer can set its pairings' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_slots, '[]'::jsonb)) <> 'array' then raise exception 'Slots must be a list' using errcode = '22023'; end if;
  v_tt := s.tee_time_id;
  select coalesce(matches, '[]'::jsonb) into v_cur from public.competition_session_pairings where session_id = p_session;
  v_cur := coalesce(v_cur, '[]'::jsonb);
  -- every id must be on the roster's side, in the field (when there is a tee time), and used once
  for v_slot in select * from jsonb_array_elements(p_slots) loop
    v_n := (v_slot ->> 'n')::int; v_ids := coalesce(v_slot -> 'ids', '[]'::jsonb);
    if v_n is null or v_n < 1 or v_n > 50 then raise exception 'Match number out of range' using errcode = '22023'; end if;
    if exists (select 1 from jsonb_array_elements(p_slots) y where (y ->> 'n')::int = v_n) and (select count(*) from jsonb_array_elements(p_slots) y where (y ->> 'n')::int = v_n) > 1 then
      raise exception 'Match % is listed twice', v_n using errcode = '22023';
    end if;
    if jsonb_array_length(v_ids) > 4 then raise exception 'At most four a side in one match' using errcode = '22023'; end if;
    for v_id in select (x)::uuid from jsonb_array_elements_text(v_ids) x loop
      if exists (select 1 from public.competition_session_pairings pp where pp.session_id = p_session and coalesce(pp.absent, '[]'::jsonb) ? v_id::text) then raise exception 'That player is not in this round' using errcode = '22023'; end if;   -- 0262
      if not exists (select 1 from public.competition_players cp where cp.competition_id = v_comp and cp.user_id = v_id and cp.team_key = p_side) then
        raise exception 'A player in the slots is not on this side of the Cup' using errcode = '22023';
      end if;
      if v_tt is not null and not exists (select 1 from public.tee_time_rsvps r where r.tee_time_id = v_tt and r.user_id = v_id and r.choice = 'in') then
        raise exception 'A player in the slots is not signed up for this round' using errcode = '22023';
      end if;
      if v_id = any(v_seen) then raise exception 'A player is in two matches' using errcode = '22023'; end if;
      if exists (select 1 from public.competition_session_pairings pp where pp.session_id = p_session and coalesce(pp.play_along, '[]'::jsonb) ? v_id::text) then
        raise exception 'A player marked as playing along can''t be in a match' using errcode = '22023';
      end if;
      v_seen := v_seen || v_id;
    end loop;
    v_max := greatest(v_max, v_n);
  end loop;
  -- merge: for each match number present on either side, take my side from p_slots (empty when absent) and keep the other side
  select greatest(v_max, coalesce(max((m ->> 'n')::int), 0)) into v_max from jsonb_array_elements(v_cur) m;
  for v_n in 1..greatest(v_max, 0) loop
    select m into v_row from jsonb_array_elements(v_cur) m where (m ->> 'n')::int = v_n limit 1;
    select v -> 'ids' into v_ids from jsonb_array_elements(p_slots) v where (v ->> 'n')::int = v_n limit 1;
    v_next := v_next || jsonb_build_object('n', v_n,
      v_mine, coalesce(v_ids, '[]'::jsonb),
      v_other, coalesce(v_row -> v_other, '[]'::jsonb));
  end loop;
  -- trailing matches with nobody on either side are dropped, so a match can be taken away again
  while jsonb_array_length(v_next) > 0
    and jsonb_array_length(coalesce(v_next -> -1 -> 'a', '[]'::jsonb)) = 0 and jsonb_array_length(coalesce(v_next -> -1 -> 'b', '[]'::jsonb)) = 0 loop
    v_next := v_next - (jsonb_array_length(v_next) - 1);
  end loop;
  insert into public.competition_session_pairings(session_id, matches, updated_by, updated_at) values (p_session, v_next, v_uid, now())
    on conflict (session_id) do update set matches = excluded.matches, updated_by = excluded.updated_by, updated_at = now(),
      a_confirmed_at = case when p_side = 'A' then null else public.competition_session_pairings.a_confirmed_at end,
      b_confirmed_at = case when p_side = 'B' then null else public.competition_session_pairings.b_confirmed_at end;
  return v_next;
end $function$;

CREATE OR REPLACE FUNCTION public.set_session_play_along(p_session uuid, p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_comp uuid; v_game uuid; v_id uuid; v_tt uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select competition_id, game_id into v_comp, v_game from public.competition_sessions where id = p_session;
  if v_comp is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if v_game is not null then raise exception 'This session''s game is set up' using errcode = '42501'; end if;
  if not (public.is_cup_captain(v_comp, 'A', v_uid) or public.is_cup_captain(v_comp, 'B', v_uid) or public.can_manage_competition(v_comp, v_uid)) then
    raise exception 'Only a captain or the Cup organizer can set who plays along' using errcode = '42501';
  end if;
  select tee_time_id into v_tt from public.competition_sessions where id = p_session;
  foreach v_id in array coalesce(p_ids, '{}') loop
    if not exists (select 1 from public.competition_players cp where cp.competition_id = v_comp and cp.user_id = v_id) then raise exception 'Not on the Cup roster' using errcode = '22023'; end if;
    if exists (select 1 from public.competition_session_pairings pp where pp.session_id = p_session and coalesce(pp.absent, '[]'::jsonb) ? v_id::text) then raise exception 'That player is not in this round' using errcode = '22023'; end if;   -- 0262
    if v_tt is not null and not exists (select 1 from public.tee_time_rsvps r where r.tee_time_id = v_tt and r.user_id = v_id and r.choice = 'in') then
      raise exception 'A player marked as playing along is not signed up for this round' using errcode = '22023';
    end if;
    if exists (select 1 from public.competition_session_pairings pp, jsonb_array_elements(coalesce(pp.matches, '[]'::jsonb)) m
                where pp.session_id = p_session and (m -> 'a' ? v_id::text or m -> 'b' ? v_id::text)) then
      raise exception 'A player in a match can''t also play along' using errcode = '22023';
    end if;
  end loop;
  -- who plays changes the plan, so both sides confirm again
  insert into public.competition_session_pairings(session_id, play_along, updated_by) values (p_session, coalesce(to_jsonb(p_ids), '[]'::jsonb), v_uid)
    on conflict (session_id) do update set play_along = excluded.play_along, updated_by = excluded.updated_by, updated_at = now(), a_confirmed_at = null, b_confirmed_at = null;
end $function$;

-- a closed tee time refuses direct response writes too (the table rules let a member edit their own row)
create or replace function public.guard_closed_tee_time_rsvp() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tee uuid := case when tg_op = 'DELETE' then old.tee_time_id else new.tee_time_id end;
begin
  if public.setup_lock_exempt() then return case when tg_op = 'DELETE' then old else new end; end if;
  if exists (select 1 from public.tee_times t join public.games g on g.id = t.game_id where t.id = v_tee and g.status = 'ended') then
    raise exception 'This tee time''s game is complete, so the sign-ups are closed' using errcode = '55000';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.guard_closed_tee_time_rsvp() from public, anon, authenticated;
drop trigger if exists closed_tee_time_rsvp on public.tee_time_rsvps;
create trigger closed_tee_time_rsvp before insert or update or delete on public.tee_time_rsvps
for each row execute function public.guard_closed_tee_time_rsvp();

-- the live page carries who is out
CREATE OR REPLACE FUNCTION public.get_live_competition(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c        competitions%rowtype;
  v_sessions jsonb;
begin
  if p_token is null or length(p_token) < 16 then
    return null;
  end if;

  select * into c from competitions where share_token = p_token or share_slug = p_token;
  if c.id is null then
    return null;
  end if;
  -- Same retention as a game link: a finished Cup stops resolving after three days.
  if c.status = 'complete' and c.completed_at is not null and c.completed_at < now() - interval '3 days' then
    return null;
  end if;

  select coalesce(jsonb_agg(sess order by sess_order), '[]'::jsonb)
  into v_sessions
  from (
    select
      s.session_order as sess_order,
      jsonb_build_object(
        'id',                  s.id,
        'name',                s.name,
        'format',              s.format,
        'session_order',       s.session_order,
        'play_date',           s.play_date,
        'points_per_match',    s.points_per_match,
        'planned_match_count', s.planned_match_count,
        -- null when the session has no linked game yet: the page shows it as not started.
        'game', case when g.id is null then null else jsonb_build_object(
          'name',             g.name,
          'course',           g.course,
          'course_par',       g.course_par,
          'game_type',        g.game_type,
          'status',           g.status,
          'allowance_pct',    g.allowance_pct,
          'team_score_mode',  g.team_score_mode,
          'trifecta_scoring', g.trifecta_scoring,
          'stroke_basis',     g.stroke_basis,
          'teams',            coalesce(g.teams, '[]'::jsonb),
          'holes_meta',       coalesce(g.holes_meta, '[]'::jsonb),
          'played_at',        g.played_at,
          'ended_at',         g.ended_at,
          -- 0212: a scramble session's handicap method, percentages and mode
          'scramble_mode',      g.scramble_mode,
          'scramble_handicap',  g.scramble_handicap,
          'scramble_allowance', g.scramble_allowance,
          'scramble_team_size', g.scramble_team_size,
          -- 0244: a Lowdown session's scores that count and rotation (match play)
          'lowdown_count',      g.lowdown_count,
          'lowdown_mode',       g.lowdown_mode,
          'lowdown_rotation',   g.lowdown_rotation
        ) end,
        'players',   coalesce(pl.players, '[]'::jsonb),
        'pairings',  coalesce(pr.pairings, '[]'::jsonb),
        'foursomes', coalesce(fo.foursomes, '[]'::jsonb),
        'alt_shot_scores', coalesce(al.rows, '[]'::jsonb),
        -- 0259: before the game exists — the session's tee time, who is in, and the captains' plan
        'tee_time', case when tt.id is null then null else jsonb_build_object('seq', tt.seq, 'course', tt.course, 'play_date', tt.play_date, 'tee_off_times', coalesce(to_jsonb(tt.tee_off_times), '[]'::jsonb)) end,
        'field', coalesce(fd.ids, '[]'::jsonb),
        'plan', case when pp.session_id is null then null else jsonb_build_object('matches', coalesce(pp.matches, '[]'::jsonb), 'play_along', coalesce(pp.play_along, '[]'::jsonb), 'absent', coalesce(pp.absent, '[]'::jsonb), 'a_confirmed_at', pp.a_confirmed_at, 'b_confirmed_at', pp.b_confirmed_at) end
      ) as sess
    from competition_sessions s
    left join games g on g.id = s.game_id
    left join lateral (
      select
        jsonb_agg(jsonb_build_object(
          'id',              gp.id,
          'display_name',    gp.display_name,
          'avatar_url',      gp.avatar_url,
          'course_handicap', gp.course_handicap,
          'course_handicap_source', case when gp.course_handicap_source = 'manual' and gp.course_handicap is not null then 'manual' else 'derived' end,
          -- A MANUAL course handicap is authoritative and must not be re-derived (0153/0155).
          -- Deriving whenever index/slope/rating exist meant the public pages ignored the
          -- entered figure entirely: a manual 12 was scored as 18.87.
          'ch', case
                  when gp.course_handicap_source = 'manual' and gp.course_handicap is not null
                  then gp.course_handicap
                  when gp.handicap_index is not null and gp.slope is not null
                       and gp.rating is not null and g.course_par is not null
                  then gp.handicap_index * (gp.slope / 113.0) + (gp.rating - g.course_par)
                  else coalesce(gp.course_handicap, 0)
                end,
          'team',      gp.team,
          'tee_group', gp.tee_group,
          'no_show',   coalesce(gp.no_show, false),
          'plays_along', coalesce(gp.plays_along, false),   -- 0261
          'scores',    coalesce(gp.scores, '[]'::jsonb),
          'start_hole', gp.start_hole   -- 212.149
        ) order by gp.created_at) as players,
        coalesce(jsonb_object_agg(gp.user_id::text, gp.id::text) filter (where gp.user_id is not null), '{}'::jsonb)
          || coalesce(jsonb_object_agg(gp.id::text, gp.id::text), '{}'::jsonb) as umap
      from game_players gp where gp.game_id = g.id
    ) pl on true
    left join lateral (
      select jsonb_agg(jsonb_build_object('a', pl.umap ->> (x ->> 'a'), 'b', pl.umap ->> (x ->> 'b'))) as pairings
      from jsonb_array_elements(coalesce(g.pairings, '[]'::jsonb)) x
    ) pr on true
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', f ->> 'id', 'name', f ->> 'name',
               'swap', coalesce((f ->> 'swap')::boolean, false),
               'a_hcp', case when jsonb_typeof(f -> 'a_hcp') = 'number' then f -> 'a_hcp' end,
               'b_hcp', case when jsonb_typeof(f -> 'b_hcp') = 'number' then f -> 'b_hcp' end,
               'a', (select coalesce(jsonb_agg(pl.umap ->> uid) filter (where pl.umap ->> uid is not null), '[]'::jsonb)
                     from jsonb_array_elements_text(coalesce(f -> 'a', '[]'::jsonb)) uid),
               'b', (select coalesce(jsonb_agg(pl.umap ->> uid) filter (where pl.umap ->> uid is not null), '[]'::jsonb)
                     from jsonb_array_elements_text(coalesce(f -> 'b', '[]'::jsonb)) uid)
             )) as foursomes
      from jsonb_array_elements(coalesce(g.foursomes, '[]'::jsonb)) f
    ) fo on true
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'foursome_id', a.foursome_id, 'side', a.side,
               'hole_index', a.hole_index, 'strokes', a.strokes
             ) order by a.foursome_id, a.side, a.hole_index) as rows
      from game_alt_shot_scores a where a.game_id = g.id
    ) al on true
    left join tee_times tt on tt.id = s.tee_time_id
    left join competition_session_pairings pp on pp.session_id = s.id
    left join lateral (
      select jsonb_agg(r.user_id order by r.user_id) as ids from tee_time_rsvps r
       where r.tee_time_id = s.tee_time_id and r.choice = 'in'
         and exists (select 1 from competition_players cp where cp.competition_id = c.id and cp.user_id = r.user_id)
    ) fd on true
    where s.competition_id = c.id
  ) q;

  return jsonb_build_object(
    -- The Cup's OWN roster: one row per person with a fixed A/B team, from competition_players.
    -- Deriving the roster from session player rows counts each human once PER SESSION, because
    -- game_players.id is a different row each time — a 6-a-side Cup reported "24 players, 12 v 12"
    -- on the public page (188.4).
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id',        cp.user_id,
               'display_name',   cp.display_name,
               'avatar_url',     cp.avatar_url,
               'team_key',       cp.team_key,
               'handicap_index', cp.handicap_index,
               'is_captain',     coalesce(cp.is_captain, false)   -- 0259
             ) order by cp.team_key, cp.display_name)
      from competition_players cp where cp.competition_id = c.id
    ), '[]'::jsonb),
    'competition', jsonb_build_object(
      'name',            c.name,
      'location',        c.location,
      'start_date',      c.start_date,
      'status',          c.status,
      'team_a_name',     c.team_a_name,
      'team_b_name',     c.team_b_name,
      'tie_rule',        c.tie_rule,
      'schedule_status', c.schedule_status,
      'completed_at',    c.completed_at
    ),
    'sessions', v_sessions
  );
end;
$function$;

select public.record_migration('0262_session_final_absent_tee_closed');
