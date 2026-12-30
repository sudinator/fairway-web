-- 0267_waitlist_and_public_details.sql
-- 212.206 (owner, Dec 29: "the wait listed player is a problem - we need to handle this properly"). Everyone who answered In
-- counted as playing in a Ryder Cup session, whatever the tee time's number of spots.
--   1. tee_time_field(tee time): the ONE answer to who is playing and who is waiting. Sign-ups that are In, in signup order,
--      each taking 1 spot plus 1 for each guest; whoever goes past max_spots is waitlisted, and so is everyone after. No limit =
--      everyone plays. lib/tee-field.ts is the same rule for the screens; ci/assert-waitlist.sql and the E2E hold them equal.
--   2. It decides: set_session_pairings and set_session_play_along (nobody waiting is newly added; one already there stays until
--      the captain changes it), confirm_session_pairings (refuses while one is in a match), set_tee_time_captain, the reminders
--      (the waitlist isn't counted as playing, and is told its place), and the public Ryder Cup page.
--   3. Public scorecard: when each group's last score arrived. Public line-up: tee times and the format's settings.
-- AUTHORIZATION: tee_time_field is internal (no grants). Every other function keeps its signature, checks and grants. No table,
--   policy or data changes.
-- TESTS: ci/assert-waitlist.sql; lib/waitlist.test.tsx; lib/cup-e2e.tsx "waitlist".

create or replace function public.tee_time_field(p_tee uuid)
returns table(user_id uuid, place int, waitlisted boolean, wait_no int)
language sql stable security definer set search_path = public as $$
  with ins as (
    select r.user_id, r.id, coalesce(r.signup_order, 0) as so, t.max_spots,
           sum(1 + coalesce(cardinality(r.guest_names), 0)) over (order by coalesce(r.signup_order, 0), r.id rows unbounded preceding) as upto
      from public.tee_time_rsvps r join public.tee_times t on t.id = r.tee_time_id
     where r.tee_time_id = p_tee and r.choice = 'in'
  ), w as (select *, (max_spots is not null and upto > max_spots) as wl from ins)
  select w.user_id, (row_number() over (order by w.so, w.id))::int, w.wl,
         case when w.wl then (row_number() over (partition by w.wl order by w.so, w.id))::int end
    from w order by w.so, w.id;
$$;
comment on function public.tee_time_field(uuid) is '0267: who is playing and who is on the waitlist for a tee time';
revoke all on function public.tee_time_field(uuid) from public, anon, authenticated;

-- the captains' pairings
CREATE OR REPLACE FUNCTION public.set_session_pairings(p_session uuid, p_side text, p_slots jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid(); s public.competition_sessions%rowtype; v_comp uuid; v_tt uuid; v_cur jsonb; v_next jsonb := '[]'::jsonb;
  v_n int; v_ids jsonb; v_id uuid; v_other text := case when p_side = 'A' then 'b' else 'a' end; v_mine text := lower(p_side);
  v_slot jsonb; v_max int := 0; v_row jsonb; v_seen uuid[] := '{}'; v_double uuid; v_mine_n int; v_other_n int;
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
  -- 0263: the field a side (sign-ups when there is a tee time; the roster minus who's out when not) — singles lets ONE
  -- player of the SMALLER side play two matches (owner, Dec 27: "if the captains agree")
  select count(*) filter (where cp.team_key = p_side), count(*) filter (where cp.team_key <> p_side) into v_mine_n, v_other_n
    from public.competition_players cp
    left join public.competition_session_pairings pp on pp.session_id = p_session
   where cp.competition_id = v_comp
     and (v_tt is null or exists (select 1 from public.tee_time_field(v_tt) f where f.user_id = cp.user_id and not f.waitlisted))
     and (v_tt is not null or not (coalesce(pp.absent, '[]'::jsonb) ? cp.user_id::text));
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
      -- 0267: nobody on the waitlist is put in a match. One who was already in when the field changed stays until the captain
      -- changes it (the screens say so), so the side's other matches can still be edited.
      if v_tt is not null and not exists (select 1 from public.tee_time_field(v_tt) f where f.user_id = v_id and not f.waitlisted)
         and not exists (select 1 from jsonb_array_elements(v_cur) m where coalesce(m -> v_mine, '[]'::jsonb) ? v_id::text) then
        raise exception '% is on the waitlist for this tee time, so they can''t be put in a match', public.person_label(v_id) using errcode = '22023';
      end if;
      if v_id = any(v_seen) then
        if s.format <> 'match' then raise exception 'A player is in two matches' using errcode = '22023'; end if;
        if v_mine_n >= v_other_n then raise exception 'Only a player on the smaller side may play two matches' using errcode = '22023'; end if;
        if v_double is not null and v_double <> v_id then raise exception 'Only one player may play two matches' using errcode = '22023'; end if;
        if (select count(*) from unnest(v_seen) x where x = v_id) >= 2 then raise exception 'A player may play two matches at most' using errcode = '22023'; end if;
        v_double := v_id;
      end if;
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

-- plays along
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
    if v_tt is not null and not exists (select 1 from public.tee_time_field(v_tt) f where f.user_id = v_id and not f.waitlisted)
       and not exists (select 1 from public.competition_session_pairings pp where pp.session_id = p_session and coalesce(pp.play_along, '[]'::jsonb) ? v_id::text) then   -- 0267
      raise exception '% is on the waitlist for this tee time', public.person_label(v_id) using errcode = '22023';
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

-- confirming a side
CREATE OR REPLACE FUNCTION public.confirm_session_pairings(p_session uuid, p_side text, p_confirmed boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_comp uuid; v_game uuid; v_wait text;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_side not in ('A','B') then raise exception 'Side must be A or B' using errcode = '22023'; end if;
  select competition_id, game_id into v_comp, v_game from public.competition_sessions where id = p_session;
  if v_comp is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if v_game is not null then raise exception 'This session''s game is set up' using errcode = '42501'; end if;
  if not (public.is_cup_captain(v_comp, p_side, v_uid) or public.can_manage_competition(v_comp, v_uid)) then
    raise exception 'Only this side''s captain or the Cup organizer can confirm its pairings' using errcode = '42501';
  end if;
  -- 0267: a side with somebody on the waitlist in a match isn't ready
  if p_confirmed then
    select public.person_label(f.user_id) into v_wait
      from public.competition_sessions s cross join lateral public.tee_time_field(s.tee_time_id) f
      join public.competition_session_pairings pp on pp.session_id = s.id
     where s.id = p_session and f.waitlisted
       and exists (select 1 from jsonb_array_elements(coalesce(pp.matches, '[]'::jsonb)) m where coalesce(m -> lower(p_side), '[]'::jsonb) ? f.user_id::text)
     order by f.place limit 1;
    if v_wait is not null then raise exception '% is on the waitlist but in a match. Pick someone else, or make room on the tee time', v_wait using errcode = '22023'; end if;
  end if;
  insert into public.competition_session_pairings(session_id, updated_by) values (p_session, v_uid) on conflict (session_id) do nothing;
  update public.competition_session_pairings set
    a_confirmed_at = case when p_side = 'A' then (case when p_confirmed then now() else null end) else a_confirmed_at end,
    b_confirmed_at = case when p_side = 'B' then (case when p_confirmed then now() else null end) else b_confirmed_at end,
    updated_by = v_uid, updated_at = now()
  where session_id = p_session;
end $function$;

-- the tee time's captain
CREATE OR REPLACE FUNCTION public.set_tee_time_captain(p_tee_time_id uuid, p_new_captain uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_group uuid; v_creator uuid; v_captain uuid;
begin
  select group_id, created_by, captain_user_id into v_group, v_creator, v_captain
  from public.tee_times where id = p_tee_time_id;
  if v_group is null then raise exception 'Tee time not found'; end if;
  if not (public.is_group_admin(v_group, v_uid) or v_creator = v_uid or v_captain = v_uid) then
    raise exception 'Not authorized to set the captain';
  end if;
  if p_new_captain is not null and not exists (
       select 1 from public.tee_time_rsvps r
       where r.tee_time_id = p_tee_time_id and r.user_id = p_new_captain and r.choice = 'in') then
    raise exception 'Captain must be signed up as In for this round';
  end if;
  if p_new_captain is not null and p_new_captain is distinct from v_captain   -- 0267
     and exists (select 1 from public.tee_time_field(p_tee_time_id) f where f.user_id = p_new_captain and f.waitlisted) then
    raise exception 'The captain can''t be on the waitlist';
  end if;
  update public.tee_times set captain_user_id = p_new_captain, updated_at = now()
  where id = p_tee_time_id;
end;
$function$;

-- reminders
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
         ' — ' || (select count(*) filter (where not f.waitlisted) || ' in so far' || case when count(*) filter (where f.waitlisted) > 0 then ', ' || count(*) filter (where f.waitlisted) || ' on the waitlist' else '' end
                     from public.tee_time_field(t.id) f) || '.',   -- 0267: the waitlist isn't playing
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
         case when me.waitlisted then 'You''re #' || me.wait_no || ' on the waitlist for today''s tee time: ' else 'Tee time today: ' end || coalesce(nullif(t.course, ''), nullif(t.title, ''), 'see you out there') ||
         coalesce((select ' at ' || x.tee_off || ' (you''re in Group ' || x.group_no || ')' from public.tee_time_group_of(t.id, r.user_id) x where x.group_no is not null and x.tee_off is not null),
                  ' at ' || public.tee_times_label(t.tee_off_times), '') ||
         ' — ' || (select count(*) from public.tee_time_field(t.id) f where not f.waitlisted) || ' playing.',
         t.group_id, 'tee_reminder', '/?tt=' || t.id::text || '&r=day',
         (select string_agg(public.person_label(r3.user_id), ', ' order by public.person_label(r3.user_id))
            from public.tee_time_field(t.id) r3 where not r3.waitlisted and r3.user_id is not null)
  from public.tee_times t
  join public.tee_time_rsvps r on r.tee_time_id = t.id and r.choice = 'in' and r.user_id is not null
  join lateral (select f.waitlisted, f.wait_no from public.tee_time_field(t.id) f where f.user_id = r.user_id) me on true
  where t.status = 'upcoming'
    and not exists (select 1 from public.games g where g.id = t.game_id and g.status = 'ended')   -- 0262: a complete game needs no reminder
    and (now() at time zone 'America/New_York')::date = t.play_date
    and not exists (select 1 from public.notifications n where n.user_id = r.user_id and n.type = 'tee_reminder'
                      and n.link = '/?tt=' || t.id::text || '&r=day');
end $function$;

-- the public Ryder Cup page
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
        'waitlisted', coalesce(fd.waiting, 0),   -- 0267: how many are waiting for a spot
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
      select jsonb_agg(r.user_id order by r.user_id) filter (where not r.waitlisted) as ids, count(*) filter (where r.waitlisted) as waiting
        from public.tee_time_field(s.tee_time_id) r
       where exists (select 1 from competition_players cp where cp.competition_id = c.id and cp.user_id = r.user_id)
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

-- the public scorecard
CREATE OR REPLACE FUNCTION public.get_live_scorecard(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  g           games%rowtype;
  v_players   jsonb;
  v_umap      jsonb;
  v_pairings  jsonb;
  v_foursomes jsonb;
  v_alt       jsonb;
  v_groups    jsonb;
begin
  if p_token is null or length(p_token) < 16 then
    return null;
  end if;

  select * into g from games where share_token = p_token or lineup_slug = p_token;
  if g.id is null then
    return null;
  end if;
  if g.status = 'ended' and g.ended_at is not null and g.ended_at < now() - interval '3 days' then
    return null;
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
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
      'scores',    coalesce(gp.scores,    '[]'::jsonb),
      'start_hole', gp.start_hole,   -- 212.149: play order (the group's start hole)
      'putts',     coalesce(gp.putts,     '[]'::jsonb),
      'fairways',  coalesce(gp.fairways,  '[]'::jsonb),
      'penalties', coalesce(gp.penalties, '[]'::jsonb),
      'sand',      coalesce(gp.sand,      '[]'::jsonb)
    ) order by gp.created_at), '[]'::jsonb),
    -- Both keys. A member is referenced by user_id in pairings/foursomes; a GUEST has no user_id and
    -- is referenced by their game_players.id. Mapping only the former dropped every guest (0151).
    coalesce(
      jsonb_object_agg(gp.user_id::text, gp.id::text) filter (where gp.user_id is not null),
      '{}'::jsonb
    ) || coalesce(jsonb_object_agg(gp.id::text, gp.id::text), '{}'::jsonb)
  into v_players, v_umap
  from game_players gp
  where gp.game_id = g.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'a', v_umap ->> (pr ->> 'a'),
           'b', v_umap ->> (pr ->> 'b')
         )), '[]'::jsonb)
  into v_pairings
  from jsonb_array_elements(coalesce(g.pairings, '[]'::jsonb)) pr;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id',   f ->> 'id',
           'name', f ->> 'name',
           'swap', coalesce((f ->> 'swap')::boolean, false),
           -- 0209: a scramble team handicap entered by the organizer (null = calculated from its players)
           'a_hcp', case when jsonb_typeof(f -> 'a_hcp') = 'number' then f -> 'a_hcp' end,
           'b_hcp', case when jsonb_typeof(f -> 'b_hcp') = 'number' then f -> 'b_hcp' end,
           'a', (select coalesce(jsonb_agg(v_umap ->> uid) filter (where v_umap ->> uid is not null), '[]'::jsonb)
                 from jsonb_array_elements_text(coalesce(f -> 'a', '[]'::jsonb)) uid),
           'b', (select coalesce(jsonb_agg(v_umap ->> uid) filter (where v_umap ->> uid is not null), '[]'::jsonb)
                 from jsonb_array_elements_text(coalesce(f -> 'b', '[]'::jsonb)) uid)
         )), '[]'::jsonb)
  into v_foursomes
  from jsonb_array_elements(coalesce(g.foursomes, '[]'::jsonb)) f;

  -- Alternate Shot side scores. One row per (foursome, side, hole). NULL strokes is a deliberate
  -- clear tombstone and is preserved as json null.
  select coalesce(jsonb_agg(jsonb_build_object(
           'foursome_id', s.foursome_id,
           'side',        s.side,
           'hole_index',  s.hole_index,
           'strokes',     s.strokes
         ) order by s.foursome_id, s.side, s.hole_index), '[]'::jsonb)
  into v_alt
  from game_alt_shot_scores s
  where s.game_id = g.id;

  -- 0267: when each group's last score reached the server (score_audit: one row per hole entered; one ball a side: its own rows)
  if g.status <> 'ended' then
    select coalesce(jsonb_agg(jsonb_build_object('tee_group', x.tee_group, 'last_score_at', x.at) order by x.tee_group), '[]'::jsonb) into v_groups
    from (
      select gp.tee_group, greatest(
        (select max(a.changed_at) from score_audit a join game_players p on p.id = a.game_player_id
          where a.game_id = g.id and a.field = 'score' and a.new_value is not null and a.changed_at > coalesce(g.scores_reset_at, '-infinity') and p.game_id = g.id and p.tee_group is not distinct from gp.tee_group),
        (select max(s.updated_at) from game_alt_shot_scores s
           join jsonb_array_elements(coalesce(g.foursomes, '[]'::jsonb)) f on f ->> 'id' = s.foursome_id
           join game_players p on p.game_id = g.id and (f -> 'a' ? coalesce(p.user_id, p.id)::text or f -> 'b' ? coalesce(p.user_id, p.id)::text or f -> 'a' ? p.id::text or f -> 'b' ? p.id::text)
          where s.game_id = g.id and s.strokes is not null and p.tee_group is not distinct from gp.tee_group)) as at
      from game_players gp where gp.game_id = g.id group by gp.tee_group) x;
  end if;

  return jsonb_build_object(
    'as_of',  now(),
    'groups', coalesce(v_groups, '[]'::jsonb),
    'game', jsonb_build_object(
      'name',             g.name,
      'course',           g.course,
      'course_par',       g.course_par,
      'game_type',        g.game_type,
      'status',           g.status,
      'allowance_pct',    g.allowance_pct,
      'team_score_mode',  g.team_score_mode,
      'skins_mode',       g.skins_mode,   -- 0218: how a tied skins hole is settled (carryover | split)
      'trifecta_scoring', g.trifecta_scoring,
      'stroke_basis',     g.stroke_basis,
      'teams',            coalesce(g.teams, '[]'::jsonb),
      'holes_meta',       coalesce(g.holes_meta, '[]'::jsonb),
      'played_at',        g.played_at,
      'ended_at',         g.ended_at,
      -- 211.1: how a scramble's teams compete and are handicapped, so the live page can rank them
      'scramble_mode',     g.scramble_mode,
      'scramble_handicap', g.scramble_handicap,
      -- 0210: the game's own allowance percentages (null = the USGA defaults)
      'scramble_allowance', g.scramble_allowance,
      'scramble_team_size', g.scramble_team_size,  -- 0211: captains only (1)
      -- 0244: a Lowdown's scores that count, stroke / match play and the sit-out rotation
      'lowdown_count',      g.lowdown_count,
      'lowdown_mode',       g.lowdown_mode,
      'lowdown_rotation',   g.lowdown_rotation
    ),
    'players',         v_players,
    'pairings',        v_pairings,
    'foursomes',       v_foursomes,
    'alt_shot_scores', v_alt
  );
end;
$function$;

-- the public line-up
CREATE OR REPLACE FUNCTION public.get_live_lineup(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  g record;
  v_players jsonb;
  v_tees jsonb;
  v_date date;
begin
  if p_token is null or length(p_token) < 8 then return null; end if;
  select * into g from games where share_token = p_token or lineup_slug = p_token;
  if g.id is null then return null; end if;
  v_date := coalesce(g.played_at, (g.created_at at time zone 'America/New_York')::date);
  if g.status = 'ended' then
    return jsonb_build_object('ended', true, 'name', g.name, 'course', g.course, 'code', g.code, 'played_on', v_date);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',                     gp.id,
      'user_id',                gp.user_id,
      'display_name',           gp.display_name,
      'handicap_index',         gp.handicap_index,
      'course_handicap',        gp.course_handicap,
      'course_handicap_source', gp.course_handicap_source,
      'slope',                  gp.slope,
      'rating',                 gp.rating,
      'tee_name',               gp.tee_name,
      'team',                   gp.team,
      'tee_group',              gp.tee_group,
      'no_show',                coalesce(gp.no_show, false),
      'plays_along', coalesce(gp.plays_along, false)   -- 0261
    ) order by gp.display_name), '[]'::jsonb)
    into v_players
    from game_players gp where gp.game_id = g.id;

  select coalesce(fc.data -> 'tees', '[]'::jsonb) into v_tees
    from favorite_courses fc
   where coalesce(fc.deleted, false) = false
     and (fc.name = g.course or (fc.data ->> 'name') = g.course)
   order by (exists (select 1 from group_courses gc where gc.course_id = fc.id and gc.group_id = g.group_id)) desc,
            fc.created_at asc
   limit 1;

  return jsonb_build_object(
    'ended',         false,
    'id',            g.id,
    'code',          g.code,
    'name',          g.name,
    'course',        g.course,
    'played_on',     v_date,
    'played_at',     to_char(v_date, 'Dy Mon FMDD'),
    'game_type',     g.game_type,
    'status',        g.status,
    'allowance_pct', g.allowance_pct,
    'course_par',    g.course_par,
    'holes_meta',    coalesce(g.holes_meta, '[]'::jsonb),
    'teams',         g.teams,
    'pairings',      coalesce(g.pairings, '[]'::jsonb),
    'foursomes',     coalesce(g.foursomes, '[]'::jsonb),
    -- 0211: a scramble's teams, method and percentages, so the line-up can show team handicaps
    'scramble_mode',      g.scramble_mode,
    'scramble_handicap',  g.scramble_handicap,
    'scramble_allowance', g.scramble_allowance,
    'scramble_team_size', g.scramble_team_size,
    -- 0267: what the format does with the scores, and when each group tees off (group n plays the nth time)
    'team_score_mode',    g.team_score_mode,
    'skins_mode',         g.skins_mode,
    'stroke_basis',       g.stroke_basis,
    'lowdown_count',      g.lowdown_count,
    'lowdown_mode',       g.lowdown_mode,
    'lowdown_rotation',   g.lowdown_rotation,
    'tee_off_times', coalesce((select to_jsonb(array(select btrim(x) from unnest(t.tee_off_times) with ordinality u(x, i) where btrim(coalesce(x, '')) <> '' order by i))
                                 from tee_times t where t.game_id = g.id and t.status <> 'cancelled' order by t.created_at limit 1), '[]'::jsonb),
    'players',       v_players,
    'course_tees',   coalesce(v_tees, '[]'::jsonb),
    'as_of',         now()
  );
end $function$;

select public.record_migration('0267_waitlist_and_public_details');
