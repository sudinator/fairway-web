-- 0263_singles_double_up.sql
-- 212.191 (owner, Dec 27: "the odd singles player playing a second match — we should enable in the Ryder Cup as an option
-- if the captains agree"). set_session_pairings: in a SINGLES session with uneven sides, one player of the smaller side may
-- be placed in two matches (two at most; nobody else twice); both captains confirm as before. Every other format keeps
-- "a player is in two matches" refused. The app (lib/cup-pairings checkPlan, Create Game's matchups rule) applies the same
-- rule; the game's pairings already allow a player in two matches (club singles), and the Cup engine scores both.
-- AUTHORIZATION: unchanged (CREATE OR REPLACE keeps the grants).
-- TESTS: ci/assert-singles-double-up.sql; the fresh-database chain.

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
     and (v_tt is null or exists (select 1 from public.tee_time_rsvps r where r.tee_time_id = v_tt and r.user_id = cp.user_id and r.choice = 'in'))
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

select public.record_migration('0263_singles_double_up');
