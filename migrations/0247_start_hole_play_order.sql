-- 0247_start_hole_play_order.sql
-- 212.149 (owner, Dec 12 — production game 795575, a Colosseum at Essex Fells, teed off on hole 10 and played 10 → 18,
-- 1 → 9): matches were run and closed out in hole-number order, and the round clock stopped when HOLE 18 was scored
-- (two hours in). The owner: "be smart and recognize which 9 the group teed off on by looking at the pattern of holes
-- scored and the timestamps thereof" — and apply it to all games, past included.
--
--   1. game_players.start_hole — the hole the player's tee group started on (null = unknown → hole order, as before).
--      Written ONLY by the server: keep_start_hole silently keeps the stored value on any other write (a member's
--      update can't change it, and an app that sends the whole row back can't break scoring).
--   2. compute_start_hole(holes, times) — THE RULE, the same steps as lib/start-hole.ts computeStartHole
--      (ci/test-start-hole-parity.cjs runs one fixture matrix through both): each hole's time is the lower median of
--      the group's first-entry times; every scored hole is tried as the start; score = longest run of increasing times
--      in play order − holes passed over without a score; ties → the first hole of a nine (1 or 10), then the start
--      scored earliest, then the earlier hole on the card; a missed hole just before the winner, with an entry made before the winner, is the start.
--   3. recompute_start_holes(game, tee group) — reads score_audit (first entry per player and hole since the game's
--      last reset) and stores the result on every row of the group (a group-mate's row held by a concurrent save is
--      skipped — SKIP LOCKED — and picks it up on its own save). track_start_holes runs it for each group in an insert
--      on score_audit — the audit trigger inserts one row per changed hole, so a normal save is one recompute and a
--      full-card change one per hole. Rows created already holding scores (no UPDATE, so no audit) get it at the group's
--      next save; a player moved to another tee group recomputes both groups (track_start_hole_group_move).
--      Limits, accepted: times are when the server received a save (a round synced in one burst from offline gives no
--      order → hole order); players with no tee group count as one group; whoever keys the scores decides the order
--      the server sees (the same trust as the scores themselves); a reset keeps the old start hole until the first
--      new score.
--   4. Backfill: every tee group of every game with audited scores; every complete card's clock_end becomes the time
--      its last hole was first scored (it was stamped when hole 18 was scored).
--   5. get_live_scorecard / get_live_competition send start_hole (bodies otherwise unchanged).
-- Alternate shot and scramble side scores (game_alt_shot_scores) keep only a last-updated time per hole, so those
-- matches keep hole order — except legacy alternate-shot games (before 0140) whose side scores sit on the players' own
-- rows: those are audited and follow play order like any other match. Front/back nines and six-hole segments stay by hole number (owner).
-- AUTHORIZATION: no grants or policies added. compute_start_hole is internal (revoked); recompute_start_holes,
-- track_start_holes, track_start_hole_group_move are SECURITY DEFINER (they read the admin-only score_audit) and revoked from every role.
-- TESTS: ci/assert-start-hole.sql; ci/test-start-hole-parity.cjs; the fresh-database chain.
begin;

-- 1
alter table public.game_players add column if not exists start_hole int;

create or replace function public.keep_start_hole() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if current_setting('bnn.start_hole', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then new.start_hole := null; else new.start_hole := old.start_hole; end if;
  return new;
end $$;
revoke all on function public.keep_start_hole() from public, anon, authenticated;
drop trigger if exists keep_start_hole on public.game_players;
create trigger keep_start_hole before insert or update on public.game_players
  for each row execute function public.keep_start_hole();

-- 2
create or replace function public.compute_start_hole(p_holes int[], p_times double precision[]) returns int
language plpgsql immutable set search_path = public as $$
declare
  n int := coalesce(array_length(p_holes, 1), 0);
  s int; i int; j int; k int; cnt int; fit int; gaps int; score int; prev int;
  pos int[]; ts double precision[]; lis int[];
  best_idx int; best_score int; best_t double precision;
begin
  for s in 1 .. n loop
    continue when p_times[s] is null;
    pos := '{}'; ts := '{}';
    for k in 0 .. n - 1 loop                      -- scored holes in play order from s
      i := ((s - 1 + k) % n) + 1;
      if p_times[i] is not null then pos := pos || k; ts := ts || p_times[i]; end if;
    end loop;
    cnt := array_length(ts, 1);
    lis := array_fill(1, array[cnt]);
    for j in 1 .. cnt loop
      for k in 1 .. j - 1 loop
        if ts[k] < ts[j] and lis[k] + 1 > lis[j] then lis[j] := lis[k] + 1; end if;
      end loop;
    end loop;
    select max(x) into fit from unnest(lis) x;
    gaps := pos[cnt] + 1 - cnt;
    score := fit - gaps;
    -- a tie: the first hole of a nine (1 or 10), then the start scored earliest, then the earlier hole on the card
    if best_idx is null or score > best_score
       or (score = best_score and (s = 1 or (n = 18 and s = 10)) and not (best_idx = 1 or (n = 18 and best_idx = 10)))
       or (score = best_score and ((s = 1 or (n = 18 and s = 10)) = (best_idx = 1 or (n = 18 and best_idx = 10))) and p_times[s] < best_t) then
      best_idx := s; best_score := score; best_t := p_times[s];
    end if;
  end loop;
  if best_idx is null then return null; end if;
  prev := ((best_idx - 2 + n) % n) + 1;
  if p_times[prev] is null
     and exists (select 1 from generate_series(1, n) g where g <> best_idx and p_times[g] is not null and p_times[g] < best_t) then
    return p_holes[prev];
  end if;
  return p_holes[best_idx];
end $$;
revoke all on function public.compute_start_hole(int[], double precision[]) from public, anon, authenticated;

-- 3
create or replace function public.recompute_start_holes(p_game uuid, p_group int) returns void
language plpgsql security definer set search_path = public as $$
declare v_holes int[]; v_reset timestamptz; v_times double precision[]; v_start int;
begin
  select array_agg((x.h ->> 'n')::int order by x.o), max(g.scores_reset_at)
    into v_holes, v_reset
    from public.games g cross join lateral jsonb_array_elements(coalesce(g.holes_meta, '[]'::jsonb)) with ordinality as x(h, o)
   where g.id = p_game;
  if v_holes is null then return; end if;
  with firsts as (
    select a.game_player_id, a.hole_index, min(a.changed_at) as t
      from public.score_audit a join public.game_players p on p.id = a.game_player_id
     where a.game_id = p_game and p.game_id = p_game and p.tee_group is not distinct from p_group
       and a.field = 'score' and a.new_value is not null and a.changed_at > coalesce(v_reset, '-infinity'::timestamptz)
     group by 1, 2
  ), med as (
    select hole_index, percentile_disc(0.5) within group (order by extract(epoch from t)) as m from firsts group by 1
  )
  select array_agg(med.m order by i) into v_times
    from generate_series(0, array_length(v_holes, 1) - 1) i left join med on med.hole_index = i;
  v_start := public.compute_start_hole(v_holes, v_times);
  perform set_config('bnn.start_hole', 'on', true);
  -- SKIP LOCKED: a group-mate's row held by their own concurrent save is left for that save's recompute — two members
  -- saving at once must never wait on (or deadlock with) each other over this display value (cold review, 212.149)
  update public.game_players set start_hole = v_start
   where id in (select id from public.game_players
                 where game_id = p_game and tee_group is not distinct from p_group and start_hole is distinct from v_start
                 for update skip locked);
  perform set_config('bnn.start_hole', '', true);
end $$;
revoke all on function public.recompute_start_holes(uuid, int) from public, anon, authenticated;

create or replace function public.track_start_holes() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct n.game_id, p.tee_group
             from new_rows n join public.game_players p on p.id = n.game_player_id
            where n.field = 'score' loop
    perform public.recompute_start_holes(r.game_id, r.tee_group);
  end loop;
  return null;
end $$;
revoke all on function public.track_start_holes() from public, anon, authenticated;
drop trigger if exists track_start_holes on public.score_audit;
create trigger track_start_holes after insert on public.score_audit
  referencing new table as new_rows for each statement execute function public.track_start_holes();

-- a player moved to another tee group: both groups' start holes are worked out again
create or replace function public.track_start_hole_group_move() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.recompute_start_holes(new.game_id, old.tee_group);
  perform public.recompute_start_holes(new.game_id, new.tee_group);
  return null;
end $$;
revoke all on function public.track_start_hole_group_move() from public, anon, authenticated;
drop trigger if exists track_start_hole_group_move on public.game_players;
create trigger track_start_hole_group_move after update of tee_group on public.game_players
  for each row when (old.tee_group is distinct from new.tee_group) execute function public.track_start_hole_group_move();

-- 4a: start holes for every audited group
do $$
declare r record;
begin
  for r in select distinct p.game_id, p.tee_group from public.game_players p
            where exists (select 1 from public.score_audit a where a.game_player_id = p.id and a.field = 'score' and a.new_value is not null) loop
    perform public.recompute_start_holes(r.game_id, r.tee_group);
  end loop;
end $$;

-- 4b: a complete card finished when its last hole was first scored (since the game's last reset)
with cards as (
  select p.id, jsonb_array_length(g.holes_meta) as n, g.scores_reset_at as reset_at
    from public.game_players p join public.games g on g.id = p.game_id
   where jsonb_array_length(coalesce(g.holes_meta, '[]'::jsonb)) > 0
     and (select count(*) from generate_series(0, jsonb_array_length(g.holes_meta) - 1) i
           where public._jint(p.scores -> i) > 0) = jsonb_array_length(g.holes_meta)
), firsts as (
  select c.id, a.hole_index, min(a.changed_at) as t
    from cards c join public.score_audit a on a.game_player_id = c.id
   where a.field = 'score' and a.new_value is not null and a.changed_at > coalesce(c.reset_at, '-infinity'::timestamptz)
     and a.hole_index < c.n
   group by 1, 2
), done as (
  select f.id, max(f.t) as finished from firsts f join cards c on c.id = f.id group by f.id, c.n having count(*) = c.n
)
update public.game_players p set clock_end = d.finished
  from done d
 where p.id = d.id and p.clock_start is not null and d.finished > p.clock_start
   and (p.clock_end is null or abs(extract(epoch from p.clock_end - d.finished)) > 60);

-- 5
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

select public.record_migration('0247_start_hole_play_order');
commit;
