-- 0258_trip_signups.sql
-- 212.177 (owner, Dec 26 — a 12-player trip in January, six rounds, not everyone plays each round):
--   "the tee time function will get people to select the rounds they are playing … include these rounds as part of
--    the selected Ryder Cup … the captains will decide the players and match ups" and "the tee time notifications
--    should go only to the people in the trip, not the whole club".
-- Release A (sign-ups). Everything here is a small addition to what exists (0057/0075 tee times, 0142 Cups):
--   1. tee_times.competition_id — a tee time "for" a Cup: only the Cup's roster sees it, is told about it, is reminded.
--      NULL = the whole club, exactly as before. Must be a Cup of the same club (trigger).
--   2. competition_sessions.tee_time_id — a session made FROM a tee time: its field is whoever is "in" on the tee time
--      (∩ the roster), shown by team; the session's game is seeded with that field instead of the whole roster.
--      One session per tee time; same club; a trip-only tee time can only feed its own Cup (trigger).
--   3. competition_players.is_captain — one captain per team, named on the Cup. Changing captains is allowed after the
--      roster locks (it changes no team or player).
-- AUTHORIZATION: tee-time SELECT (and the RSVP policies that test membership) now also require Cup-roster membership
-- when a tee time is for a Cup — a narrowing, never a widening; organizers/admins/creators keep their write rights.
-- notify_tee_new and send_tee_reminders filter the same way. No new grants; the helper is SECURITY INVOKER and
-- reads only group_members / competition_players, which members can already read.
-- The organizer who posted it and club admins always see a tee time (they may not be on the roster). A tee time can't be
-- re-targeted to another Cup while a session uses it; switching a club tee time to a Cup drops non-roster RSVPs.
-- TESTS: ci/assert-trip-signups.sql; the fresh-database chain.

alter table public.tee_times add column if not exists competition_id uuid references public.competitions(id) on delete set null;
create index if not exists tee_times_competition_idx on public.tee_times(competition_id) where competition_id is not null;

alter table public.competition_sessions add column if not exists tee_time_id uuid references public.tee_times(id) on delete set null;
create unique index if not exists competition_sessions_tee_time_uniq on public.competition_sessions(tee_time_id) where tee_time_id is not null;

alter table public.competition_players add column if not exists is_captain boolean not null default false;
create unique index if not exists competition_players_one_captain_per_team on public.competition_players(competition_id, team_key) where is_captain;

-- Who may see a tee time: an active member of its club, and, when it is for a Cup, on that Cup's roster.
create or replace function public.tee_time_visible(p_group uuid, p_competition uuid, p_user uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from public.group_members gm where gm.group_id = p_group and gm.user_id = p_user and gm.status = 'active')
     and (p_competition is null or exists (select 1 from public.competition_players cp where cp.competition_id = p_competition and cp.user_id = p_user));
$$;
revoke all on function public.tee_time_visible(uuid, uuid, uuid) from public, anon;
grant execute on function public.tee_time_visible(uuid, uuid, uuid) to authenticated;

-- A tee time for a Cup must be a Cup of the same club; it can't move to another Cup under a session; switching a club tee
-- time to a Cup drops the RSVPs of members who are not on the roster (they can no longer see or withdraw them).
create or replace function public.guard_tee_time_competition()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.competition_id is not null and not exists (select 1 from public.competitions c where c.id = new.competition_id and c.group_id = new.group_id) then
    raise exception 'A tee time for a Ryder Cup must belong to that Cup''s club';
  end if;
  if tg_op = 'UPDATE' and old.competition_id is distinct from new.competition_id then
    if new.competition_id is not null and exists (select 1 from public.competition_sessions s where s.tee_time_id = new.id and s.competition_id <> new.competition_id) then
      raise exception 'This tee time is a session of another Ryder Cup';
    end if;
    if new.competition_id is not null then
      delete from public.tee_time_rsvps r where r.tee_time_id = new.id
        and not exists (select 1 from public.competition_players cp where cp.competition_id = new.competition_id and cp.user_id = r.user_id);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_tee_time_competition() from public, anon, authenticated;
drop trigger if exists tee_time_competition_contract on public.tee_times;
create trigger tee_time_competition_contract before insert or update of competition_id, group_id on public.tee_times
for each row execute function public.guard_tee_time_competition();

-- A session's tee time: same club as the Cup, and a trip-only tee time only feeds its own Cup.
create or replace function public.guard_session_tee_time()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_group uuid; v_tt public.tee_times%rowtype;
begin
  if new.tee_time_id is null then return new; end if;
  select group_id into v_group from public.competitions where id = new.competition_id;
  select * into v_tt from public.tee_times where id = new.tee_time_id;
  if v_tt.id is null then raise exception 'Tee time not found'; end if;
  if v_tt.group_id is distinct from v_group then raise exception 'A Cup session''s tee time must belong to the same club'; end if;
  if v_tt.competition_id is not null and v_tt.competition_id <> new.competition_id then raise exception 'That tee time is for another Ryder Cup'; end if;
  return new;
end $$;
revoke all on function public.guard_session_tee_time() from public, anon, authenticated;
drop trigger if exists competition_session_tee_time_contract on public.competition_sessions;
create trigger competition_session_tee_time_contract before insert or update of tee_time_id, competition_id on public.competition_sessions
for each row execute function public.guard_session_tee_time();

-- Captains may change after the roster locks: an update that touches only is_captain passes the 0143 guard.
create or replace function public.guard_competition_roster_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_comp uuid;
begin
  if tg_table_name = 'competitions' then
    v_comp := case when tg_op = 'DELETE' then old.id else new.id end;
  else
    v_comp := case when tg_op = 'DELETE' then old.competition_id else new.competition_id end;
  end if;
  if exists (select 1 from public.competition_sessions where competition_id = v_comp and game_id is not null) then
    if tg_table_name = 'competition_players' then
      if tg_op = 'UPDATE' and (to_jsonb(old) - 'is_captain') = (to_jsonb(new) - 'is_captain') then
        return new;   -- 0258: only is_captain changed
      end if;
      raise exception 'Cup roster is locked after the first session is linked';
    elsif old.team_a_name is distinct from new.team_a_name or old.team_b_name is distinct from new.team_b_name then
      raise exception 'Cup team names are locked after the first session is linked';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.guard_competition_roster_change() from public, anon, authenticated;

-- A locked schedule keeps its sessions' tee times too (0143's guard, plus tee_time_id).
create or replace function public.guard_locked_competition_schedule()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_comp uuid := case when tg_op = 'DELETE' then old.competition_id else new.competition_id end;
  v_locked boolean;
begin
  select schedule_status = 'locked' into v_locked from public.competitions where id = v_comp;
  if not coalesce(v_locked, false) then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'INSERT' or tg_op = 'DELETE' then
    raise exception 'The Cup schedule is locked. Reopen it with a reason before changing sessions';
  end if;
  if old.competition_id is distinct from new.competition_id
     or old.name is distinct from new.name
     or old.format is distinct from new.format
     or old.session_order is distinct from new.session_order
     or old.play_date is distinct from new.play_date
     or old.points_per_match is distinct from new.points_per_match
     or old.planned_match_count is distinct from new.planned_match_count
     or old.tee_time_id is distinct from new.tee_time_id then
    raise exception 'The Cup schedule is locked. Reopen it with a reason before changing session scoring';
  end if;
  -- Linking the already-planned row to its game remains allowed while locked.
  return new;
end;
$$;
revoke all on function public.guard_locked_competition_schedule() from public, anon, authenticated;

-- Visibility: the select policies, and the membership leg of the RSVP write policies, go through tee_time_visible.
-- Who sees a tee time: the roster (or the club), plus whoever posted it and the club's admins — they run it.
create or replace function public.tee_time_readable(p_group uuid, p_competition uuid, p_created_by uuid, p_user uuid)
returns boolean language sql stable set search_path = public as $$
  select public.tee_time_visible(p_group, p_competition, p_user)
      or (p_created_by = p_user and exists (select 1 from public.group_members gm where gm.group_id = p_group and gm.user_id = p_user and gm.status = 'active'))
      or exists (select 1 from public.group_members gm where gm.group_id = p_group and gm.user_id = p_user and gm.status = 'active' and gm.role in ('admin','owner'));
$$;
revoke all on function public.tee_time_readable(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.tee_time_readable(uuid, uuid, uuid, uuid) to authenticated;

drop policy if exists tt_select on public.tee_times;
create policy tt_select on public.tee_times for select
  using (public.tee_time_readable(tee_times.group_id, tee_times.competition_id, tee_times.created_by, auth.uid()));

drop policy if exists ttr_select on public.tee_time_rsvps;
create policy ttr_select on public.tee_time_rsvps for select
  using (exists (select 1 from public.tee_times t where t.id = tee_time_rsvps.tee_time_id and public.tee_time_readable(t.group_id, t.competition_id, t.created_by, auth.uid())));

drop policy if exists ttr_insert on public.tee_time_rsvps;
create policy ttr_insert on public.tee_time_rsvps for insert
  with check (
    exists (select 1 from public.tee_times t where t.id = tee_time_rsvps.tee_time_id and public.tee_time_visible(t.group_id, t.competition_id, auth.uid()))
    and (
      user_id = auth.uid()
      or exists (select 1 from public.tee_times t2
                   join public.group_members gm2 on gm2.group_id = t2.group_id
                 where t2.id = tee_time_rsvps.tee_time_id and gm2.user_id = auth.uid()
                   and gm2.status = 'active' and gm2.role in ('admin','owner'))
      or exists (select 1 from public.tee_times t3
                 where t3.id = tee_time_rsvps.tee_time_id and t3.created_by = auth.uid())
    ));

-- New-tee-time notice: the club, or the Cup's roster alone.
create or replace function public.notify_tee_new() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare v_times text;
begin
  select string_agg(t, ', ' order by t) into v_times from unnest(coalesce(new.tee_off_times, '{}')) t;
  insert into notifications (user_id, message, group_id, type, link, detail)
  select gm.user_id,
         'New tee time: ' || coalesce(nullif(new.course, ''), nullif(new.title, ''), 'course TBA') || ', ' ||
         to_char(new.play_date, 'Dy Mon FMDD') ||
         case when v_times is not null and v_times <> '' then ' at ' || v_times else '' end ||
         ', posted by ' || public.person_label(new.created_by) ||
         case when new.signup_deadline is not null
              then ' — RSVP by ' || to_char(new.signup_deadline at time zone 'America/New_York', 'Dy Mon FMDD')
              else ' — tap to RSVP' end || '.',
         new.group_id, 'tee_new', '/?tt=' || new.id::text,
         nullif(concat_ws(' · ', nullif(new.title, ''), case when new.max_spots is not null then new.max_spots || ' spots' end, nullif(new.notes, '')), '')
  from group_members gm
  where gm.group_id = new.group_id and gm.status = 'active' and gm.user_id is not null
    and gm.user_id is distinct from new.created_by
    and (new.competition_id is null or exists (select 1 from public.competition_players cp where cp.competition_id = new.competition_id and cp.user_id = gm.user_id));
  return new;
end $fn$;

-- Reminders: the deadline nudge goes to those who may see the tee time and haven't answered; day-of is unchanged (those who are in).
create or replace function public.send_tee_reminders()
returns void language plpgsql security definer set search_path = public as $$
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
    and t.signup_deadline is not null
    and t.signup_deadline between now() and now() + interval '24 hours'
    and (t.competition_id is null or exists (select 1 from public.competition_players cp where cp.competition_id = t.competition_id and cp.user_id = gm.user_id))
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
    and (now() at time zone 'America/New_York')::date = t.play_date
    and not exists (select 1 from public.notifications n where n.user_id = r.user_id and n.type = 'tee_reminder'
                      and n.link = '/?tt=' || t.id::text || '&r=day');
end $$;

-- The RSVP RPC (0130): a member of the club who is not on the Cup's roster can't RSVP to a trip-only tee time, nor be RSVP'd.
create or replace function public.upsert_tee_time_rsvp(
  p_tee_time uuid,
  p_user uuid,
  p_choice text,
  p_guest_names text[] default '{}'
) returns integer language plpgsql security definer set search_path = public as $$
declare v_group uuid; v_creator uuid; v_comp uuid; v_order integer; v_existing integer;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_choice not in ('in','out','maybe') then raise exception 'invalid RSVP choice' using errcode='22023'; end if;
  select group_id,created_by,competition_id into v_group,v_creator,v_comp from tee_times where id=p_tee_time;
  if v_group is null then raise exception 'tee time not found' using errcode='P0002'; end if;
  if not public.tee_time_visible(v_group, v_comp, auth.uid()) then raise exception 'active group member required' using errcode='42501'; end if;
  if p_user is distinct from auth.uid() and auth.uid() is distinct from v_creator and not public.is_group_admin(v_group,auth.uid()) then
    raise exception 'not authorized to RSVP for this member' using errcode='42501';
  end if;
  if not public.tee_time_visible(v_group, v_comp, p_user) then raise exception 'target must be an active group member (and on the Cup roster for a trip tee time)' using errcode='42501'; end if;

  perform pg_advisory_xact_lock(hashtext(p_tee_time::text));
  select signup_order into v_existing from tee_time_rsvps where tee_time_id=p_tee_time and user_id=p_user for update;
  if found then v_order:=v_existing;
  else select coalesce(max(signup_order),0)+1 into v_order from tee_time_rsvps where tee_time_id=p_tee_time;
  end if;

  insert into tee_time_rsvps(tee_time_id,user_id,choice,guest_names,signup_order,responded_at)
  values(p_tee_time,p_user,p_choice,case when p_choice='in' then coalesce(p_guest_names,'{}') else '{}'::text[] end,v_order,now())
  on conflict(tee_time_id,user_id) do update set choice=excluded.choice,guest_names=excluded.guest_names,responded_at=excluded.responded_at;
  return v_order;
end $$;

select public.record_migration('0258_trip_signups');
