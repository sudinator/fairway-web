-- 0264_tee_time_changes.sql
-- 212.198 (owner, Dec 27: "the posted tee times should match the groups assigned, ie group 1 gets the first tee time, group 2
-- the second, and so on" — and people are told when a tee time changes or is cancelled).
--   1. tee_time_group_line(tee, user): "You're in Group 2, 9:10." — the user's group in the tee time's game and that group's
--      time (group n plays the nth time, in the order the times were entered). Null without a sent game, a group or a time.
--   2. notify_tee_change: an AFTER UPDATE trigger on tee_times. The date, the times or the course changed, or it was
--      cancelled → type 'tee_change' to those it concerns, not to whoever made the change. A Cup's or an invite-only tee
--      time: everyone who can see it except those who said Out. A club-wide one: those who said In or Maybe.
--      Nothing for a past date, a cancelled tee time edited again, or one whose game is complete.
--   3. send_tee_reminders: the day-of line gives the player's own group and time when there is one.
--   Times read in the order entered (they were sorted as text, so "10:00" came before "8:10").
-- AUTHORIZATION: no table, policy or grant changes. The helpers are internal (no app role can call them); the trigger
--   function is SECURITY DEFINER because it writes other members' notifications, as notify_tee_new does.
-- TESTS: ci/assert-tee-time-changes.sql; ci/assert-notifications.sql; the fresh-database chain.

create or replace function public.tee_times_label(p_times text[]) returns text
language sql immutable set search_path = public as $$
  select string_agg(x, ', ' order by o) from unnest(coalesce(p_times, '{}')) with ordinality as u(x, o) where btrim(x) <> '';
$$;
revoke all on function public.tee_times_label(text[]) from public, anon, authenticated;

-- the user's group in the tee time's game, and the time that group plays — only once the game has been sent to its players
create or replace function public.tee_time_group_of(p_tee uuid, p_user uuid, out group_no integer, out tee_off text)
language sql stable security definer set search_path = public as $$
  select gp.tee_group, nullif(btrim(t.tee_off_times[gp.tee_group]), '')
    from public.tee_times t
    join public.games g on g.id = t.game_id and g.players_notified_at is not null
    join public.game_players gp on gp.game_id = g.id and gp.user_id = p_user and gp.tee_group is not null
   where t.id = p_tee
   limit 1;
$$;
revoke all on function public.tee_time_group_of(uuid, uuid) from public, anon, authenticated;

create or replace function public.tee_new_message(t public.tee_times)
returns text language sql stable set search_path = public as $$
  select 'New tee time: ' || coalesce(nullif(t.course, ''), nullif(t.title, ''), 'course TBA') || ', ' ||
         to_char(t.play_date, 'Dy Mon FMDD') ||
         coalesce(' at ' || public.tee_times_label(t.tee_off_times), '') ||
         ', posted by ' || public.person_label(t.created_by) ||
         case when t.signup_deadline is not null
              then ' — RSVP by ' || to_char(t.signup_deadline at time zone 'America/New_York', 'Dy Mon FMDD')
              else ' — tap to RSVP' end || '.';
$$;
revoke all on function public.tee_new_message(public.tee_times) from public, anon, authenticated;

create or replace function public.notify_tee_change() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare
  v_name text := coalesce(nullif(new.course, ''), nullif(new.title, ''), 'your tee time');
  v_day text := to_char(new.play_date, 'Dy Mon FMDD');
  v_old text := public.tee_times_label(old.tee_off_times); v_new text := public.tee_times_label(new.tee_off_times);
  v_bits text[] := '{}'; v_message text; v_cancelled boolean := new.status = 'cancelled' and old.status is distinct from 'cancelled';
begin
  if old.status = 'cancelled' or greatest(old.play_date, new.play_date) < (now() at time zone 'America/New_York')::date
     or exists (select 1 from public.games g where g.id = new.game_id and g.status = 'ended') then return null; end if;
  if v_cancelled then
    v_message := 'Tee time cancelled: ' || v_name || ', ' || v_day || coalesce(' at ' || v_new, '') || '.';
  else
    if new.play_date is distinct from old.play_date then v_bits := v_bits || format('now %s (was %s)', v_day, to_char(old.play_date, 'Dy Mon FMDD')); end if;
    if v_new is distinct from v_old then v_bits := v_bits || format('now %s (was %s)', coalesce(v_new, 'no time'), coalesce(v_old, 'no time')); end if;
    if coalesce(new.course, '') is distinct from coalesce(old.course, '') and nullif(old.course, '') is not null then
      v_bits := v_bits || format('now at %s (was %s)', coalesce(nullif(new.course, ''), 'a course to be decided'), old.course); end if;
    if cardinality(v_bits) = 0 then return null; end if;
    v_message := 'Tee time changed: ' || v_name || ', ' || v_day || ' — ' || array_to_string(v_bits, '; ') || '.';
  end if;
  insert into public.notifications (user_id, message, group_id, type, link)
  select gm.user_id,
         v_message || case when v_cancelled then '' else coalesce((
           select ' You''re in Group ' || x.group_no || ', ' || x.tee_off || '.' from public.tee_time_group_of(new.id, gm.user_id) x where x.group_no is not null and x.tee_off is not null), '') end,
         new.group_id, 'tee_change', '/?tt=' || new.id::text
    from public.group_members gm
    left join public.tee_time_rsvps r on r.tee_time_id = new.id and r.user_id = gm.user_id
   where gm.group_id = new.group_id and gm.status = 'active' and gm.user_id is not null
     and gm.user_id is distinct from auth.uid()
     and public.tee_time_visible_to(new.id, gm.user_id)
     and case when new.competition_id is not null or new.invite_only then coalesce(r.choice, '') <> 'out' else r.choice in ('in', 'maybe') end;
  return null;
end $fn$;
revoke all on function public.notify_tee_change() from public, anon, authenticated;
drop trigger if exists trg_notify_tee_change on public.tee_times;
create trigger trg_notify_tee_change after update of play_date, tee_off_times, course, status on public.tee_times
  for each row execute function public.notify_tee_change();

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
         coalesce(' at ' || public.tee_times_label(t.tee_off_times), '') ||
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
         coalesce((select ' at ' || x.tee_off || ' (you''re in Group ' || x.group_no || ')' from public.tee_time_group_of(t.id, r.user_id) x where x.group_no is not null and x.tee_off is not null),
                  ' at ' || public.tee_times_label(t.tee_off_times), '') ||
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

select public.record_migration('0264_tee_time_changes');
