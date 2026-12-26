-- 0260_tee_invites_kinds.sql
-- 212.179 (owner, Dec 26 — Release C): two things on Tee Times.
--   1. Invite-only tee times — "create a tee time and invite certain people from the club". tee_times.invite_only +
--      tee_time_invites (who). Only the invited see it, get the notice and the reminders (plus the poster and the club's
--      admins, as for a Cup tee time, 0258). "The ability to invite more people should always be there": the poster or
--      an admin adds people later (they get the notice then; existing responses stay) or opens it to the whole club.
--   2. Tee time types per club — "Scheduled, Major, Friendly doesn't always apply … customizable for each club by the
--      admin". groups.tee_kinds: [{k, label, color, is_default}], up to six, one default. Null = the built-in three with
--      "Club game" as the default label for the 'scheduled' key (existing tee times keep their key).
-- AUTHORIZATION: visibility goes through tee_time_visible_to(tee, user) / tee_time_readable_to(tee, user), used by the
-- tee_times and tee_time_rsvps policies, the notices, the reminders and upsert_tee_time_rsvp. Invites are written only
-- through invite_tee_time_members / open_tee_time_to_club (poster or club admin; SECURITY DEFINER). Kinds are written only
-- through set_group_tee_kinds (club admin/owner). The invite table is readable by whoever can read the tee time.
-- TESTS: ci/assert-tee-invites-kinds.sql; the fresh-database chain; lib/tee-kinds.test.tsx.

alter table public.tee_times add column if not exists invite_only boolean not null default false;

create table if not exists public.tee_time_invites (
  tee_time_id uuid not null references public.tee_times(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tee_time_id, user_id)
);
alter table public.tee_time_invites enable row level security;
grant select on public.tee_time_invites to authenticated;

-- (SECURITY DEFINER: the tee_times policy calls these, so they must read tee_times without going through that policy.)
-- Who may act on (RSVP to) a tee time: an active member of the club; on the Cup's roster when it is a Cup tee time;
-- invited when it is invite-only. The poster is always in.
create or replace function public.tee_time_visible_to(p_tee uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tee_times t
    join public.group_members gm on gm.group_id = t.group_id and gm.user_id = p_user and gm.status = 'active'
    where t.id = p_tee
      and (t.competition_id is null or exists (select 1 from public.competition_players cp where cp.competition_id = t.competition_id and cp.user_id = p_user))
      and (not t.invite_only or t.created_by = p_user or exists (select 1 from public.tee_time_invites i where i.tee_time_id = t.id and i.user_id = p_user))
  );
$$;
revoke all on function public.tee_time_visible_to(uuid, uuid) from public, anon;
grant execute on function public.tee_time_visible_to(uuid, uuid) to authenticated;

-- Who may see it: the above, the poster, or a club admin/owner.
create or replace function public.tee_time_readable_to(p_tee uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.tee_time_visible_to(p_tee, p_user)
      or exists (select 1 from public.tee_times t join public.group_members gm on gm.group_id = t.group_id and gm.user_id = p_user and gm.status = 'active'
                 where t.id = p_tee and (t.created_by = p_user or gm.role in ('admin','owner')));
$$;
revoke all on function public.tee_time_readable_to(uuid, uuid) from public, anon;
grant execute on function public.tee_time_readable_to(uuid, uuid) to authenticated;

drop policy if exists tt_select on public.tee_times;
-- (the poster's own row is checked inline: a STABLE lookup can't see a row the same statement is inserting, and
--  `insert … returning` needs the row to pass this policy)
create policy tt_select on public.tee_times for select
  using ((tee_times.created_by = auth.uid() and public.is_group_member(tee_times.group_id, auth.uid())) or public.tee_time_readable_to(tee_times.id, auth.uid()));

drop policy if exists ttr_select on public.tee_time_rsvps;
create policy ttr_select on public.tee_time_rsvps for select
  using (public.tee_time_readable_to(tee_time_rsvps.tee_time_id, auth.uid()));

drop policy if exists ttr_insert on public.tee_time_rsvps;
create policy ttr_insert on public.tee_time_rsvps for insert
  with check (
    public.tee_time_visible_to(tee_time_rsvps.tee_time_id, auth.uid())
    and (
      user_id = auth.uid()
      or exists (select 1 from public.tee_times t2
                   join public.group_members gm2 on gm2.group_id = t2.group_id
                 where t2.id = tee_time_rsvps.tee_time_id and gm2.user_id = auth.uid()
                   and gm2.status = 'active' and gm2.role in ('admin','owner'))
      or exists (select 1 from public.tee_times t3
                 where t3.id = tee_time_rsvps.tee_time_id and t3.created_by = auth.uid())
    ));

drop policy if exists tti_select on public.tee_time_invites;
create policy tti_select on public.tee_time_invites for select
  using (public.tee_time_readable_to(tee_time_invites.tee_time_id, auth.uid()));

-- Switching an existing tee time to invite-only drops the RSVPs of people who are not invited (they can no longer see
-- or withdraw them) — the poster's stays. Same idea as switching to a Cup (0258).
create or replace function public.guard_tee_time_invite_only()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.invite_only and not coalesce(old.invite_only, false) then
    delete from public.tee_time_rsvps r
     where r.tee_time_id = new.id and r.user_id is distinct from new.created_by
       and not exists (select 1 from public.tee_time_invites i where i.tee_time_id = new.id and i.user_id = r.user_id);
  end if;
  return new;
end $$;
drop trigger if exists tee_time_invite_only_contract on public.tee_times;
create trigger tee_time_invite_only_contract after update of invite_only on public.tee_times
  for each row execute function public.guard_tee_time_invite_only();

-- The notice text for one tee time (shared by the posting trigger, the invite RPC and opening up).
create or replace function public.tee_new_message(t public.tee_times)
returns text language sql stable set search_path = public as $$
  select 'New tee time: ' || coalesce(nullif(t.course, ''), nullif(t.title, ''), 'course TBA') || ', ' ||
         to_char(t.play_date, 'Dy Mon FMDD') ||
         coalesce(' at ' || (select string_agg(x, ', ' order by x) from unnest(coalesce(t.tee_off_times, '{}')) x where x <> ''), '') ||
         ', posted by ' || public.person_label(t.created_by) ||
         case when t.signup_deadline is not null
              then ' — RSVP by ' || to_char(t.signup_deadline at time zone 'America/New_York', 'Dy Mon FMDD')
              else ' — tap to RSVP' end || '.';
$$;
revoke all on function public.tee_new_message(public.tee_times) from public, anon, authenticated;

-- Posting: the club, or the Cup's roster; an invite-only tee time notifies nobody here — invite_tee_time_members does,
-- person by person, as they are invited.
create or replace function public.notify_tee_new() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  if new.invite_only then return new; end if;
  insert into notifications (user_id, message, group_id, type, link, detail)
  select gm.user_id, public.tee_new_message(new),
         new.group_id, 'tee_new', '/?tt=' || new.id::text,
         nullif(concat_ws(' · ', nullif(new.title, ''), case when new.max_spots is not null then new.max_spots || ' spots' end, nullif(new.notes, '')), '')
  from group_members gm
  where gm.group_id = new.group_id and gm.status = 'active' and gm.user_id is not null
    and gm.user_id is distinct from new.created_by
    and (new.competition_id is null or exists (select 1 from public.competition_players cp where cp.competition_id = new.competition_id and cp.user_id = gm.user_id));
  return new;
end $fn$;

-- Invite more: the poster or a club admin adds active members (on the Cup's roster when it is a Cup tee time). People
-- added get the notice now; people already invited keep their response. Returns how many were newly invited.
-- p_make_invite_only: an existing club tee time becomes invite-only HERE, after the invites are in, so the trigger that
-- drops uninvited RSVPs sees the invite list (an update before the invites would drop everyone's).
drop function if exists public.invite_tee_time_members(uuid, uuid[]);
create or replace function public.invite_tee_time_members(p_tee uuid, p_ids uuid[], p_make_invite_only boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare t public.tee_times%rowtype; v_uid uuid := auth.uid(); v_id uuid; v_new uuid[] := '{}';
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into t from public.tee_times where id = p_tee;
  if t.id is null then raise exception 'Tee time not found' using errcode = 'P0002'; end if;
  if not (t.created_by = v_uid or public.is_group_admin(t.group_id, v_uid)) then
    raise exception 'Only the poster or a club admin can invite people' using errcode = '42501';
  end if;
  if not t.invite_only and not p_make_invite_only then raise exception 'This tee time is open to the whole club' using errcode = '22023'; end if;
  if t.status <> 'upcoming' then raise exception 'This tee time is %', t.status using errcode = '22023'; end if;
  foreach v_id in array coalesce(p_ids, '{}') loop
    if not exists (select 1 from public.group_members gm where gm.group_id = t.group_id and gm.user_id = v_id and gm.status = 'active') then
      raise exception 'Not an active member of this club' using errcode = '22023';
    end if;
    if t.competition_id is not null and not exists (select 1 from public.competition_players cp where cp.competition_id = t.competition_id and cp.user_id = v_id) then
      raise exception 'Not on the Cup roster' using errcode = '22023';
    end if;
    insert into public.tee_time_invites(tee_time_id, user_id, invited_by) values (p_tee, v_id, v_uid)
      on conflict (tee_time_id, user_id) do nothing;
    if found then v_new := v_new || v_id; end if;
  end loop;
  if not t.invite_only then
    update public.tee_times set invite_only = true, updated_at = now() where id = p_tee;   -- the trigger drops the uninvited RSVPs now
    t.invite_only := true;
  end if;
  insert into notifications (user_id, message, group_id, type, link, detail)
  select u, public.tee_new_message(t), t.group_id, 'tee_new', '/?tt=' || t.id::text,
         nullif(concat_ws(' · ', nullif(t.title, ''), case when t.max_spots is not null then t.max_spots || ' spots' end, nullif(t.notes, '')), '')
  from unnest(v_new) u
  where u is distinct from t.created_by
    and not exists (select 1 from public.notifications n where n.user_id = u and n.type = 'tee_new' and n.link = '/?tt=' || t.id::text);   -- already told when it was a club tee time
  return coalesce(array_length(v_new, 1), 0);
end $$;
revoke all on function public.invite_tee_time_members(uuid, uuid[], boolean) from public, anon;
grant execute on function public.invite_tee_time_members(uuid, uuid[], boolean) to authenticated;

-- Open it up: the whole club sees it from now on; responses stay; members who never had the notice get it.
create or replace function public.open_tee_time_to_club(p_tee uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t public.tee_times%rowtype; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into t from public.tee_times where id = p_tee;
  if t.id is null then raise exception 'Tee time not found' using errcode = 'P0002'; end if;
  if not (t.created_by = v_uid or public.is_group_admin(t.group_id, v_uid)) then
    raise exception 'Only the poster or a club admin can open a tee time to the club' using errcode = '42501';
  end if;
  if not t.invite_only then return; end if;
  if t.status <> 'upcoming' then raise exception 'This tee time is %', t.status using errcode = '22023'; end if;
  update public.tee_times set invite_only = false, updated_at = now() where id = p_tee;
  t.invite_only := false;
  insert into notifications (user_id, message, group_id, type, link, detail)
  select gm.user_id, public.tee_new_message(t), t.group_id, 'tee_new', '/?tt=' || t.id::text,
         nullif(concat_ws(' · ', nullif(t.title, ''), case when t.max_spots is not null then t.max_spots || ' spots' end, nullif(t.notes, '')), '')
  from group_members gm
  where gm.group_id = t.group_id and gm.status = 'active' and gm.user_id is not null
    and gm.user_id is distinct from t.created_by
    and (t.competition_id is null or exists (select 1 from public.competition_players cp where cp.competition_id = t.competition_id and cp.user_id = gm.user_id))
    and not exists (select 1 from public.tee_time_invites i where i.tee_time_id = t.id and i.user_id = gm.user_id)
    and not exists (select 1 from public.notifications n where n.user_id = gm.user_id and n.type = 'tee_new' and n.link = '/?tt=' || t.id::text);
end $$;
revoke all on function public.open_tee_time_to_club(uuid) from public, anon;
grant execute on function public.open_tee_time_to_club(uuid) to authenticated;

-- Reminders: the deadline nudge goes to whoever may act and hasn't answered; day-of unchanged (those who are in).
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
    and (now() at time zone 'America/New_York')::date = t.play_date
    and not exists (select 1 from public.notifications n where n.user_id = r.user_id and n.type = 'tee_reminder'
                      and n.link = '/?tt=' || t.id::text || '&r=day');
end $$;

-- The RSVP RPC: caller and target must both be able to act on the tee time (member, roster, invited).
create or replace function public.upsert_tee_time_rsvp(
  p_tee_time uuid,
  p_user uuid,
  p_choice text,
  p_guest_names text[] default '{}'
) returns integer language plpgsql security definer set search_path = public as $$
declare v_group uuid; v_creator uuid; v_order integer; v_existing integer;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_choice not in ('in','out','maybe') then raise exception 'invalid RSVP choice' using errcode='22023'; end if;
  select group_id,created_by into v_group,v_creator from tee_times where id=p_tee_time;
  if v_group is null then raise exception 'tee time not found' using errcode='P0002'; end if;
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
end $$;

-- The 0258 helpers are replaced by the two above and referenced nowhere now.
drop function if exists public.tee_time_readable(uuid, uuid, uuid, uuid);
drop function if exists public.tee_time_visible(uuid, uuid, uuid);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Tee time types per club
alter table public.groups add column if not exists tee_kinds jsonb;

-- Validated and saved by a club admin/owner: [{k, label, color, is_default}], 1–6, keys [a-z0-9_-]{1,24}, labels 1–24
-- characters, colours from the app's six readable badge pairs, exactly one default, keys unique; a key that an upcoming
-- tee time of the club uses can't be dropped.
create or replace function public.set_group_tee_kinds(p_group uuid, p_kinds jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); k jsonb; v_keys text[] := '{}'; v_defaults int := 0; v_key text; v_n int;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not public.is_group_admin(p_group, v_uid) then raise exception 'Only a club admin can set tee time types' using errcode = '42501'; end if;
  if p_kinds is null then
    update public.groups set tee_kinds = null where id = p_group; return;
  end if;
  if jsonb_typeof(p_kinds) <> 'array' or jsonb_array_length(p_kinds) < 1 or jsonb_array_length(p_kinds) > 6 then
    raise exception 'Between one and six types' using errcode = '22023';
  end if;
  for k in select * from jsonb_array_elements(p_kinds) loop
    v_key := k ->> 'k';
    if v_key is null or v_key !~ '^[a-z0-9_-]{1,24}$' then raise exception 'Bad type key' using errcode = '22023'; end if;
    if v_key = any(v_keys) then raise exception 'Type keys must be unique' using errcode = '22023'; end if;
    v_keys := v_keys || v_key;
    if length(trim(coalesce(k ->> 'label', ''))) < 1 or length(k ->> 'label') > 24 then raise exception 'A type label is 1 to 24 characters' using errcode = '22023'; end if;
    if coalesce(k ->> 'color', '') not in ('green','amber','blue','gold','rose','slate') then raise exception 'Unknown type colour' using errcode = '22023'; end if;
    if coalesce((k ->> 'is_default')::boolean, false) then v_defaults := v_defaults + 1; end if;
  end loop;
  if v_defaults <> 1 then raise exception 'Exactly one type is the default' using errcode = '22023'; end if;
  select count(*) into v_n from public.tee_times t where t.group_id = p_group and t.status = 'upcoming' and coalesce(t.kind, 'scheduled') <> all(v_keys);
  if v_n > 0 then raise exception '% upcoming tee time% use a type you are removing — change them first', v_n, case when v_n = 1 then '' else 's' end using errcode = '22023'; end if;
  update public.groups set tee_kinds = p_kinds where id = p_group;
end $$;
revoke all on function public.set_group_tee_kinds(uuid, jsonb) from public, anon;
grant execute on function public.set_group_tee_kinds(uuid, jsonb) to authenticated;

-- account merges (0190/0196): an invite moves with the account; two invites to the same tee time collapse into one
insert into public.account_reference_columns(table_name, column_name, rule, key_columns, activity, note) values
  ('tee_time_invites', 'user_id', 'move_dedupe', array['tee_time_id'], false, 'invite to a tee time'),
  ('tee_time_invites', 'invited_by', 'move', null, false, 'who invited')
on conflict (table_name, column_name) do nothing;

select public.record_migration('0260_tee_invites_kinds');
