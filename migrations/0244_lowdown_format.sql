-- 0244_lowdown_format.sql
-- 212.141 (owner, Nov 27 spec / Dec 1 build, 2026): the Lowdown — field-wide own-ball teams. Teams of 2–4 across the
-- whole field; every player keeps their OWN card (one marker per group, as today); on each hole a team counts its best
-- N net scores ("Best 2 of 3"). Stroke play (one team leaderboard) or match play (two teams: one match; three or more:
-- everyone plays everyone). Uneven teams: an app-applied sit-out rotation (on by default). A Ryder Cup session plays
-- side A's team v side B's in every group. Teams are stored in games.foursomes exactly as a scramble's (lib/scramble-
-- teams); nets come off the players' own cards (lib/lowdown). Rounds post as own-ball, as Stableford's do.
--   * games: lowdown_count (1–4), lowdown_mode ('stroke' | 'match'), lowdown_rotation (default on), lowdown_team_size
--     (2–4, the team size the builder aims for). Null for every other format.
--   * competition_sessions: format accepts 'lowdown'; lowdown_count (1–4). A Lowdown session's team size is
--     scramble_team_size (2–4), the column a scramble session already uses for exactly that.
--   * guard_game_setup_locks: the Lowdown settings join the setup tuple, and are refused once scoring has started.
--     (Its teams are foursomes — already frozen by rule 8. game_type is not in either own-card family, so it can't be
--     switched to or from once scoring has started.)
--   * guard_competition_game_structure: a Cup Lowdown is match play and no team is larger than the session's size; its
--     trigger (0212's columns) also fires on lowdown_mode.
--   * get_live_scorecard / get_live_competition: carry the three Lowdown settings so the public pages rank as the app.
--   * game_setup_line: a Lowdown outside the Cup reads "Team 3 with Raj and Dev · Group 2", as a one-leaderboard scramble.
-- AUTHORIZATION: no grants or policies change. The four functions keep their definer bodies (copied from 0243, 0212,
--   0233 and 0219) with the additions marked "0244"; their grants are unchanged by create or replace.
-- Additive. No history rewrite.
-- TESTS: ci/assert-lowdown.sql (columns and checks, the setup lock before / after scoring, the Cup guard, the live
--   feeds, the setup line); the fresh-database chain.
begin;

alter table public.games add column if not exists lowdown_count smallint;
alter table public.games add column if not exists lowdown_mode text;
alter table public.games add column if not exists lowdown_rotation boolean;
alter table public.games add column if not exists lowdown_team_size smallint;
alter table public.games drop constraint if exists games_lowdown_count_check;
alter table public.games add constraint games_lowdown_count_check check (lowdown_count is null or lowdown_count between 1 and 4);
alter table public.games drop constraint if exists games_lowdown_mode_check;
alter table public.games add constraint games_lowdown_mode_check check (lowdown_mode is null or lowdown_mode in ('stroke', 'match'));
alter table public.games drop constraint if exists games_lowdown_team_size_check;
alter table public.games add constraint games_lowdown_team_size_check check (lowdown_team_size is null or lowdown_team_size between 2 and 4);

alter table public.competition_sessions drop constraint if exists competition_sessions_format_check;
alter table public.competition_sessions add constraint competition_sessions_format_check
  check (format = any (array['fourball'::text, 'alt_shot'::text, 'match'::text, 'trifecta'::text, 'scramble'::text, 'colosseum'::text, 'lowdown'::text]));
alter table public.competition_sessions add column if not exists lowdown_count smallint;
alter table public.competition_sessions drop constraint if exists competition_sessions_lowdown_count_check;
alter table public.competition_sessions add constraint competition_sessions_lowdown_count_check check (lowdown_count is null or lowdown_count between 1 and 4);

create or replace function public.guard_game_setup_locks()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_setup_changed boolean;
begin
  if public.setup_lock_exempt() then return new; end if;
  v_setup_changed := (old.course, old.course_par, old.holes_meta, old.game_type, old.allowance_pct, old.team_score_mode, old.skins_mode, old.stroke_basis,
                      old.scramble_mode, old.scramble_handicap, old.scramble_allowance, old.scramble_team_size, old.scramble_min_drives,
                      old.leg_config, old.flight_mode, old.flights, old.trifecta_scoring,
                      old.lowdown_count, old.lowdown_mode, old.lowdown_rotation)
                  is distinct from
                     (new.course, new.course_par, new.holes_meta, new.game_type, new.allowance_pct, new.team_score_mode, new.skins_mode, new.stroke_basis,
                      new.scramble_mode, new.scramble_handicap, new.scramble_allowance, new.scramble_team_size, new.scramble_min_drives,
                      new.leg_config, new.flight_mode, new.flights, new.trifecta_scoring,
                      new.lowdown_count, new.lowdown_mode, new.lowdown_rotation)
                  or public.team_keys(old.teams) is distinct from public.team_keys(new.teams)
                  or public.pairings_norm(old.pairings) is distinct from public.pairings_norm(new.pairings)
                  or public.foursomes_norm(old.foursomes) is distinct from public.foursomes_norm(new.foursomes);
  -- 1: an ended game (still ended after this change)
  if old.status = 'ended' and new.status = 'ended' then
    if v_setup_changed then raise exception 'This game has ended. Reopen it before editing this setting.' using errcode = '55000'; end if;
    return new;
  end if;
  if not v_setup_changed or not public.game_scoring_started(new.id) then return new; end if;
  -- 2, 3
  if (old.course, old.course_par, old.holes_meta) is distinct from (new.course, new.course_par, new.holes_meta) then
    raise exception 'The course and the number of holes are locked once scoring begins.' using errcode = '55000';
  end if;
  -- 4: within the family only
  if old.game_type is distinct from new.game_type then
    -- 0243: the Colosseum is an own-card format like Stableford — the same cards, reread
    if not ((public.game_view(old.game_type, old.teams, old.foursomes) in ('stableford', 'stroke', 'skins_individual', 'colosseum')
             and public.game_view(new.game_type, new.teams, new.foursomes) in ('stableford', 'stroke', 'skins_individual', 'colosseum'))
         or (public.game_view(old.game_type, old.teams, old.foursomes) in ('fourball', 'trifecta')
             and public.game_view(new.game_type, new.teams, new.foursomes) in ('fourball', 'trifecta')
             and jsonb_typeof(old.foursomes) = 'array' and jsonb_array_length(old.foursomes) > 0)) then
      raise exception 'The format can''t switch between team and individual once scoring has started. Clear the scores first, or create a new game.' using errcode = '55000';
    end if;
  end if;
  -- 0244: a Lowdown's scores that count, stroke / match play and sit-out rotation decide what every score already
  -- entered counts for — locked once scoring starts, as its teams are (rule 8)
  if (old.lowdown_count, old.lowdown_mode, old.lowdown_rotation) is distinct from (new.lowdown_count, new.lowdown_mode, new.lowdown_rotation) then
    raise exception 'The Lowdown''s scores that count, match or stroke play and sit-out rotation are locked once scoring starts.' using errcode = '55000';
  end if;
  -- 5, 6
  if public.team_keys(old.teams) is distinct from public.team_keys(new.teams) then
    raise exception 'The team structure is locked once scoring starts — skins style and individual/team matches can''t change mid-round.' using errcode = '55000';
  end if;
  -- 7
  if public.pairings_norm(old.pairings) is distinct from public.pairings_norm(new.pairings) then
    raise exception 'Matchups are frozen once scoring starts. Existing scores must stay attached to the opponents they were played against.' using errcode = '55000';
  end if;
  -- 8
  if public.foursomes_norm(old.foursomes) is distinct from public.foursomes_norm(new.foursomes) then
    raise exception 'Foursomes are frozen once scoring starts. Existing scores must stay attached to the teams and foursomes that played them.' using errcode = '55000';
  end if;
  return new;
end $$;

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
      'scores',    coalesce(gp.scores,    '[]'::jsonb),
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
        'alt_shot_scores', coalesce(al.rows, '[]'::jsonb)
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
          'scores',    coalesce(gp.scores, '[]'::jsonb)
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
               'handicap_index', cp.handicap_index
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

create or replace function public.game_setup_line(p_game uuid, p_player uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare g record; me record; k text; f jsonb; side text; mates text[]; opps text[]; tname text; line text := ''; grp text := ''; pr jsonb; opp text;
begin
  select game_type, teams, pairings, foursomes, scramble_mode into g from games where id = p_game;
  select id, user_id, team, tee_group into me from game_players where id = p_player and game_id = p_game;
  if me.id is null then return ''; end if;
  k := coalesce(me.user_id::text, me.id::text);
  if me.tee_group is not null then grp := 'Group ' || me.tee_group; end if;
  select t->>'name' into tname from jsonb_array_elements(coalesce(g.teams, '[]')) t where t->>'key' = me.team limit 1;
  -- a team / foursome game: who is on my side, and who is on the other
  select x into f from jsonb_array_elements(case when jsonb_typeof(g.foursomes) = 'array' then g.foursomes else '[]' end) x
   where (x->'a') ? k or (x->'b') ? k limit 1;
  if f is not null then
    side := case when (f->'a') ? k then 'a' else 'b' end;
    select array_agg(gp.display_name order by ord) into mates
      from jsonb_array_elements_text(f->side) with ordinality s(key, ord)
      join game_players gp on gp.game_id = p_game and coalesce(gp.user_id::text, gp.id::text) = s.key where s.key <> k;
    select array_agg(gp.display_name order by ord) into opps
      from jsonb_array_elements_text(f->(case side when 'a' then 'b' else 'a' end)) with ordinality s(key, ord)
      join game_players gp on gp.game_id = p_game and coalesce(gp.user_id::text, gp.id::text) = s.key;
    -- 0244: a Lowdown outside the Ryder Cup reads like a one-leaderboard scramble: "Team 3 with Raj and Dev"
    if (g.game_type = 'scramble' and coalesce(g.scramble_mode, 'field') <> 'match')
       or (g.game_type = 'lowdown' and jsonb_array_length(coalesce(f->'b', '[]'::jsonb)) = 0) then
      line := coalesce(f->>'name', 'Your team') || case when mates is not null then ' with ' || public.join_names(mates) else '' end;
    else
      line := concat_ws(', ', tname, case when mates is not null then 'with ' || public.join_names(mates) end,
                        case when opps is not null then 'v ' || array_to_string(opps, ' & ') end);
    end if;
    return concat_ws(' · ', nullif(line, ''), nullif(grp, ''));
  end if;
  -- a matchup game: my opponent
  select x into pr from jsonb_array_elements(coalesce(g.pairings, '[]')) x where x->>'a' = k or x->>'b' = k limit 1;
  if pr is not null then
    select gp.display_name into opp from game_players gp
     where gp.game_id = p_game and coalesce(gp.user_id::text, gp.id::text) = case when pr->>'a' = k then pr->>'b' else pr->>'a' end;
    return concat_ws(' · ', nullif(concat_ws(', ', tname, case when opp is not null then 'v ' || opp end), ''), nullif(grp, ''));
  end if;
  -- everyone for themselves: who is in my group (first names)
  if me.tee_group is null then return coalesce(tname, ''); end if;
  select array_agg(split_part(gp.display_name, ' ', 1) order by gp.created_at, gp.id) into mates
    from game_players gp where gp.game_id = p_game and gp.tee_group = me.tee_group and gp.id <> me.id and not coalesce(gp.no_show, false);
  return grp || case when mates is not null then ' with ' || public.join_names(mates) else '' end;
end $$;

-- the Cup guard also fires when a Lowdown's mode changes (a Cup Lowdown is always match play)
drop trigger if exists competition_game_structure_contract on public.games;
create trigger competition_game_structure_contract before update of group_id, game_type, teams, foursomes, trifecta_scoring, team_score_mode, scramble_mode, lowdown_mode
  on public.games for each row execute function public.guard_competition_game_structure();

select public.record_migration('0244_lowdown_format');
commit;
