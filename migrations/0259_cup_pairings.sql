-- 0259_cup_pairings.sql
-- 212.178 (owner, Dec 26 — Release B of the January-trip work): "the captains will decide the players and match ups for
-- each round". Before a session's game exists, the two captains plan the matchups on the session — each fills their OWN
-- side's slots from their players who are in (the session's field, 0258), confirms it; the organizer (or an admin) can
-- edit either side. "Set up this session's game" then seeds the game with those pairings. Uneven sides, owner's rules:
-- four-ball → one player takes on two (the app scores 1 v 2); alternate shot → the extra player plays along, not scored
-- (play_along: listed, not seeded into the game); singles → the odd player sits out (the create flow needs equal sides).
--   competition_session_pairings: one row per session — matches [{n, a:[user ids], b:[user ids]}], play_along, and when
--   each side confirmed. Any change to a side clears that side's confirmation. Frozen once the session has a game.
-- AUTHORIZATION: the table is read by the Cup's club (as competition_sessions); no direct writes — three SECURITY DEFINER
-- RPCs check the caller: set_session_pairings (the side's captain, or can_manage_competition), confirm_session_pairings
-- (same), set_session_play_along (either captain or a manager). Ids are validated against the roster's team and, when
-- the session has a tee time, its "in" sign-ups. get_live_competition (body from 0247) gains tee_time, field and plan per session
-- and is_captain per player — the public live page shows the plan before the game exists.
-- TESTS: ci/assert-cup-pairings.sql; the fresh-database chain; lib/cup-pairings.test.tsx.

create table if not exists public.competition_session_pairings (
  session_id uuid primary key references public.competition_sessions(id) on delete cascade,
  matches jsonb not null default '[]'::jsonb,
  play_along jsonb not null default '[]',   -- [user ids]; jsonb so an account merge rewrites it (account_reference_columns game_json)
  a_confirmed_at timestamptz,
  b_confirmed_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.competition_session_pairings enable row level security;
drop policy if exists competition_session_pairings_select on public.competition_session_pairings;
create policy competition_session_pairings_select on public.competition_session_pairings for select to authenticated
using (exists (select 1 from public.competition_sessions s join public.competitions c on c.id = s.competition_id
               where s.id = competition_session_pairings.session_id and (public.is_group_member(c.group_id, auth.uid()) or public.is_admin())));
grant select on public.competition_session_pairings to authenticated;

-- Is this user the captain of this side of this Cup?
create or replace function public.is_cup_captain(p_competition uuid, p_side text, p_user uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from public.competition_players cp where cp.competition_id = p_competition and cp.team_key = p_side and cp.user_id = p_user and cp.is_captain);
$$;
revoke all on function public.is_cup_captain(uuid, text, uuid) from public, anon;
grant execute on function public.is_cup_captain(uuid, text, uuid) to authenticated;

-- A side's slots: p_slots = [{"n": 1, "ids": ["uuid", ...]}, ...]. The other side's slots are kept.
create or replace function public.set_session_pairings(p_session uuid, p_side text, p_slots jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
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
end $$;
revoke all on function public.set_session_pairings(uuid, text, jsonb) from public, anon;
grant execute on function public.set_session_pairings(uuid, text, jsonb) to authenticated;

create or replace function public.confirm_session_pairings(p_session uuid, p_side text, p_confirmed boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_comp uuid; v_game uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_side not in ('A','B') then raise exception 'Side must be A or B' using errcode = '22023'; end if;
  select competition_id, game_id into v_comp, v_game from public.competition_sessions where id = p_session;
  if v_comp is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if v_game is not null then raise exception 'This session''s game is set up' using errcode = '42501'; end if;
  if not (public.is_cup_captain(v_comp, p_side, v_uid) or public.can_manage_competition(v_comp, v_uid)) then
    raise exception 'Only this side''s captain or the Cup organizer can confirm its pairings' using errcode = '42501';
  end if;
  insert into public.competition_session_pairings(session_id, updated_by) values (p_session, v_uid) on conflict (session_id) do nothing;
  update public.competition_session_pairings set
    a_confirmed_at = case when p_side = 'A' then (case when p_confirmed then now() else null end) else a_confirmed_at end,
    b_confirmed_at = case when p_side = 'B' then (case when p_confirmed then now() else null end) else b_confirmed_at end,
    updated_by = v_uid, updated_at = now()
  where session_id = p_session;
end $$;
revoke all on function public.confirm_session_pairings(uuid, text, boolean) from public, anon;
grant execute on function public.confirm_session_pairings(uuid, text, boolean) to authenticated;

-- Alternate shot's extra player(s): in the field, play along, not scored, not seeded into the game.
create or replace function public.set_session_play_along(p_session uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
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
end $$;
revoke all on function public.set_session_play_along(uuid, uuid[]) from public, anon;
grant execute on function public.set_session_play_along(uuid, uuid[]) to authenticated;

create or replace function public.get_live_competition(p_token text)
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
        'plan', case when pp.session_id is null then null else jsonb_build_object('matches', coalesce(pp.matches, '[]'::jsonb), 'play_along', coalesce(pp.play_along, '[]'::jsonb), 'a_confirmed_at', pp.a_confirmed_at, 'b_confirmed_at', pp.b_confirmed_at) end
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

revoke all on function public.get_live_competition(text) from public;
grant execute on function public.get_live_competition(text) to anon, authenticated;

-- account merges (0190/0196): the plan's ids move with the account; the author column moves
insert into public.account_reference_columns(table_name, column_name, rule, key_columns, activity, note) values
  ('competition_session_pairings', 'updated_by', 'move', null, false, 'who last set the pairings'),
  ('competition_session_pairings', 'matches', 'game_json', null, false, 'user ids inside the json'),
  ('competition_session_pairings', 'play_along', 'game_json', null, false, 'user ids inside the json')
on conflict (table_name, column_name) do nothing;

select public.record_migration('0259_cup_pairings');
