-- 0261_plays_along.sql
-- 212.186 (owner, Dec 27): a player who PLAYS ALONG — on the course, in a group, keeping a full card that posts to their own
-- rounds and handicap, but counting for nothing in the team game or the Cup. Needed when a side is one short (a 6 v 5
-- field for singles, alternate shot, Colosseum or a scramble): the odd player used to be dropped from the game entirely.
--   1. game_players.plays_along — the flag. Setup-lock and non-organizer guards treat it like no_show (organizer only,
--      frozen on an ended game). create_game_complete accepts it (the column list is read from the row keys).
--   2. The public pages send it: get_live_scorecard, get_live_lineup, get_live_competition (bodies otherwise unchanged).
--   3. competition_schedule_events gains action 'matches_adjusted' with the session and the old/new counts.
--   4. set_session_actual_matches(session, count, reason) — the organizer (can_manage_competition, or the linked game's
--      organizer) sets the session's planned matches to what was actually made, with a reason, logged. While the
--      schedule is LOCKED the count may only go DOWN (the lock exists to stop silent changes; a logged drop is the honest
--      contract when someone doesn't turn up); the trigger lets exactly that through via a transaction-local setting the
--      RPC alone sets. Unlocked, any count 1..100.
-- AUTHORIZATION: plays_along is organizer-only on a player row (same guards as no_show); set_session_actual_matches is
-- SECURITY DEFINER, granted to authenticated, checks can_manage_competition or the linked game's created_by; the events
-- table stays read-only to members (its policy is unchanged).
-- TESTS: ci/assert-plays-along.sql; the fresh-database chain.

alter table public.game_players add column if not exists plays_along boolean not null default false;
comment on column public.game_players.plays_along is '0261: plays the round on their own card; counts for nothing in the team game or Cup';

-- 1. guards: plays_along is organizer-only and frozen once the game has ended, as no_show is
CREATE OR REPLACE FUNCTION public.guard_player_setup_locks()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record;
begin
  if public.setup_lock_exempt() then return new; end if;
  select status, game_type, teams, foursomes, alt_shot_scoring_started_at into g from games where id = new.game_id;
  if tg_op = 'INSERT' then
    if g.status = 'ended' then raise exception 'This game has ended. Reopen it before adding players.' using errcode = '55000'; end if;
    if public.game_scoring_started(new.game_id) and public.game_view(g.game_type, g.teams, g.foursomes) not in ('stableford', 'stroke', 'skins_individual') then
      raise exception 'Players can''t be added after scoring starts in a match or team contest — that would change the competitive structure.' using errcode = '55000';
    end if;
    return new;
  end if;
  if g.status = 'ended' then
    -- Late scores: participants cannot edit OR clear an ended card. Organizer resets remain authorized.
    if (old.scores, old.putts, old.fairways, old.penalties, old.sand) is distinct from (new.scores, new.putts, new.fairways, new.penalties, new.sand)
       and not exists (select 1 from games og where og.id = new.game_id and og.created_by = auth.uid()) then
      raise exception 'This game has ended, so its scores can''t change. Ask the organizer to reopen it.' using errcode = 'BN164';
    end if;
    -- 1: setup on an ended game
    if (old.team, old.tee_group, old.handicap_index, old.rating, old.slope, old.tee_name, old.course_handicap, old.course_handicap_source, old.no_show, old.plays_along, old.flight)
       is distinct from (new.team, new.tee_group, new.handicap_index, new.rating, new.slope, new.tee_name, new.course_handicap, new.course_handicap_source, new.no_show, new.plays_along, new.flight) then
      raise exception 'This game has ended. Reopen it before editing this setting.' using errcode = '55000';
    end if;
    return new;
  end if;
  -- 11: a scored player's team (a direct change; apply_game_structure already refuses it)
  if old.team is distinct from new.team
     and (public.jsonb_has_value(old.scores) or (g.game_type in ('alt_shot', 'scramble') and g.alt_shot_scoring_started_at is not null)) then
    raise exception '% already has scores. Team membership is frozen once that player''s scoring begins.', coalesce(new.display_name, 'This player') using errcode = '55000';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.guard_player_row_by_non_organizer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.setup_lock_exempt() or exists (select 1 from games g where g.id = new.game_id and g.created_by = auth.uid()) then return new; end if;
  if tg_op = 'INSERT' then
    -- 1. joining: your own row, with nothing the organizer decides already set
    if new.user_id is distinct from auth.uid() or coalesce(new.is_guest, false) then
      raise exception 'Only the organizer can add players or guests to a game.' using errcode = '42501';
    end if;
    if new.team is not null or new.tee_group is not null or new.handicap_index is not null or new.course_handicap is not null
       or coalesce(new.course_handicap_source, 'derived') <> 'derived' or coalesce(new.no_show, false) or coalesce(new.plays_along, false) or new.flight is not null
       or new.guest_of is not null or coalesce(new.is_marker, false) or coalesce(new.group_locked, false) or coalesce(new.bets, true) is not true
       or public.jsonb_has_value(new.scores) or public.jsonb_has_value(new.putts) or public.jsonb_has_value(new.fairways)
       or public.jsonb_has_value(new.penalties) or public.jsonb_has_value(new.sand) then
      raise exception 'When you join a game, the organizer sets your team, group and handicap.' using errcode = '42501';
    end if;
    return new;
  end if;
  -- UPDATE: scores, stats, the scoring roles and your avatar are open to the players the table rules allow; the rest isn't
  if (old.handicap_index, old.course_handicap, old.course_handicap_source, old.course_handicap_set_by, old.course_handicap_set_at,
      old.rating, old.slope, old.tee_name, old.team, old.tee_group, old.no_show, old.plays_along, old.flight, old.is_guest, old.guest_of,
      old.user_id, old.game_id, old.display_name, old.bets)
     is not distinct from
     (new.handicap_index, new.course_handicap, new.course_handicap_source, new.course_handicap_set_by, new.course_handicap_set_at,
      new.rating, new.slope, new.tee_name, new.team, new.tee_group, new.no_show, new.plays_along, new.flight, new.is_guest, new.guest_of,
      new.user_id, new.game_id, new.display_name, new.bets) then
    return new;
  end if;
  -- 2. "Complete your setup": your OWN row, while your course handicap is missing — handicap and tee only
  if old.user_id = auth.uid() and old.course_handicap is null
     and (old.course_handicap_source, old.course_handicap_set_by, old.course_handicap_set_at, old.team, old.tee_group, old.no_show, old.plays_along, old.flight,
          old.is_guest, old.guest_of, old.user_id, old.game_id, old.display_name, old.bets)
         is not distinct from
         (new.course_handicap_source, new.course_handicap_set_by, new.course_handicap_set_at, new.team, new.tee_group, new.no_show, new.plays_along, new.flight,
          new.is_guest, new.guest_of, new.user_id, new.game_id, new.display_name, new.bets) then
    return new;
  end if;
  raise exception 'Only the organizer can change a player''s handicap, tee, team, group, name or status.' using errcode = '42501';
end $function$;

-- 2. public pages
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

  return jsonb_build_object(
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
    'players',       v_players,
    'course_tees',   coalesce(v_tees, '[]'::jsonb),
    'as_of',         now()
  );
end $function$;

-- 3. the schedule log
alter table public.competition_schedule_events drop constraint if exists competition_schedule_events_action_check;
alter table public.competition_schedule_events add constraint competition_schedule_events_action_check
  check (action in ('locked','reopened','matches_adjusted'));
alter table public.competition_schedule_events add column if not exists session_id uuid references public.competition_sessions(id) on delete set null;
alter table public.competition_schedule_events add column if not exists old_count integer;
alter table public.competition_schedule_events add column if not exists new_count integer;

-- 4. the one change that gets past a locked schedule: fewer matches than planned, with a reason, logged
CREATE OR REPLACE FUNCTION public.guard_locked_competition_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
     -- 0261: set_session_actual_matches may LOWER the count while locked (it logs the change); anything else stays refused
     or (old.planned_match_count is distinct from new.planned_match_count
         and not (current_setting('bnn.adjust_matches', true) = 'on' and new.planned_match_count < old.planned_match_count))
     or old.tee_time_id is distinct from new.tee_time_id then
    raise exception 'The Cup schedule is locked. Reopen it with a reason before changing session scoring';
  end if;
  -- Linking the already-planned row to its game remains allowed while locked.
  return new;
end;
$function$;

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
revoke all on function public.set_session_actual_matches(uuid, integer, text) from public, anon;
grant execute on function public.set_session_actual_matches(uuid, integer, text) to authenticated;

select public.record_migration('0261_plays_along');
