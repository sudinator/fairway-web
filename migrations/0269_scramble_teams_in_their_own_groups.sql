-- 0269_scramble_teams_in_their_own_groups.sql
-- 212.210 (owner, Dec 30: "creating tee groups is separate from creating teams - sometimes it lines up perfectly and sometimes it
-- doesnt"): the two teams of a scramble match may go out in different tee groups, each keeping its own score.
-- The matches (games.foursomes) and the scoring permission (by the team's own group, 0209) already allow it. What didn't is the
-- hole a group teed off on (0250): it was worked out once per match, from both teams' scores together, so a team that started on 1
-- against a team that started on 10 gave both the wrong hole. Now each team has its own when the two are in different groups;
-- a match whose teams share a group is worked out exactly as before.
-- AUTHORIZATION: no grants or policies added. side_tee_group is INVOKER, recompute_side_start_holes SECURITY DEFINER as in 0250; both
--   revoked from every role (server-internal only).
-- get_live_scorecard keeps its grants (the public link, by its token).
-- No data is changed: no game before 212.210 has a match split over two groups.
-- TESTS: ci/assert-side-start-hole.sql; lib/scramble-tee-groups.test.tsx; ci/test_cup_e2e.sh.

-- the tee group of a team (its members' keys), or null when none is set
create or replace function public.side_tee_group(p_game uuid, p_keys jsonb) returns smallint
language sql stable security invoker set search_path = public as $$
  select min(p.tee_group) from public.game_players p
   where p.game_id = p_game and case when jsonb_typeof(p_keys) = 'array' then p_keys else '[]'::jsonb end ? coalesce(p.user_id::text, p.id::text) $$;
revoke all on function public.side_tee_group(uuid, jsonb) from public, anon, authenticated;

create or replace function public.recompute_side_start_holes(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_holes int[]; v_reset timestamptz; v_groups jsonb; v_type text; n int; v_ended timestamptz; v_status text; v_clear int;
  f jsonb; v_times double precision[]; v_timed int;
  ids text[] := '{}'; sides text[] := '{}'; v_side text; starts int[] := '{}'; timed int[] := '{}';
  v_major int; i int; v_start int; v_keys text[]; v_untimed boolean[]; v_k int; steps int;
begin
  select array_agg((x.h ->> 'n')::int order by x.o), max(g.scores_reset_at), max(g.foursomes::text)::jsonb, max(g.game_type),
         max(g.ended_at), max(g.status)
    into v_holes, v_reset, v_groups, v_type, v_ended, v_status
    from public.games g cross join lateral jsonb_array_elements(coalesce(g.holes_meta, '[]'::jsonb)) with ordinality as x(h, o)
   where g.id = p_game;
  if v_holes is null or v_type not in ('alt_shot', 'scramble') or jsonb_typeof(v_groups) <> 'array' then return; end if;
  n := array_length(v_holes, 1);
  -- 0269: one unit per match (v_side null: both teams), or one per TEAM when its two teams are out in different tee groups
  for f, v_side in
    select x.f, u.side from jsonb_array_elements(v_groups) as x(f)
     cross join lateral (select public.side_tee_group(p_game, x.f -> 'a') as ga, public.side_tee_group(p_game, x.f -> 'b') as gb) t
     cross join lateral unnest(case when t.ga <> t.gb then array['a', 'b'] else array[null]::text[] end) as u(side)
  loop
    continue when f ->> 'id' is null;
    with t as (
      select s.hole_index, percentile_disc(0.5) within group (order by extract(epoch from coalesce(s.first_scored_at, s.updated_at))) as m
        from public.game_alt_shot_scores s
       where s.game_id = p_game and s.foursome_id = f ->> 'id' and (v_side is null or s.side = v_side) and coalesce(s.strokes, 0) > 0
         and coalesce(s.first_scored_at, s.updated_at) > coalesce(v_reset, '-infinity'::timestamptz)
         -- a row from before 0250 edited after the game ended is a correction, not its first entry: no time for that hole
         and not (s.first_scored_at is null and v_ended is not null and s.updated_at > v_ended)
       group by 1)
    select array_agg(t.m order by i0), count(t.m) into v_times, v_timed
      from generate_series(0, n - 1) i0 left join t on t.hole_index = i0;
    -- holes scored but with no usable time (a pre-0250 row corrected after the end)
    select array_agg(v_times[i0 + 1] is null and exists (select 1 from public.game_alt_shot_scores s2 where s2.game_id = p_game and s2.foursome_id = f ->> 'id' and (v_side is null or s2.side = v_side)
                                                          and s2.hole_index = i0 and coalesce(s2.strokes, 0) > 0) order by i0)
      into v_untimed
      from generate_series(0, n - 1) i0;
    v_start := case when v_timed > 0 then public.compute_start_hole(v_holes, v_times) end;
    -- such a hole just before the start was played before it: it is the start (a corrected hole 1 mustn't make it 2)
    if v_start is not null then
      v_k := array_position(v_holes, v_start); steps := 0;
      while steps < n - 1 and v_untimed[((v_k - 2 + n) % n) + 1] loop v_k := ((v_k - 2 + n) % n) + 1; steps := steps + 1; end loop;
      v_start := v_holes[v_k];
    end if;
    ids := ids || (f ->> 'id'); sides := array_append(sides, v_side); timed := timed || v_timed; starts := starts || v_start;
  end loop;
  -- the start most CLEAR groups share (3+ timed holes); a tie goes to the earlier hole. Only once at least half the groups
  -- are clear, or the game has ended (review): early in a shotgun the first group to reach 3 holes mustn't set the rest
  select count(*) into v_clear from unnest(timed) c where c >= 3;
  -- 0269: MORE than half (two teams in two groups are two units: one team's start is not the other's)
  if v_status = 'ended' or v_clear * 2 > coalesce(array_length(ids, 1), 0) then
    select s into v_major from unnest(starts, timed) as x(s, c) where c >= 3 and s is not null
     group by s order by count(*) desc, s limit 1;
  end if;
  perform set_config('bnn.start_hole', 'on', true);
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    v_start := case when timed[i] >= 3 then starts[i] else v_major end;
    continue when v_start is null;   -- nothing to go on: keep what the group had
    select array_agg(k) into v_keys from (
      select jsonb_array_elements_text(case when jsonb_typeof(f2 -> 'a') = 'array' then f2 -> 'a' else '[]'::jsonb end) k
        from jsonb_array_elements(v_groups) f2 where f2 ->> 'id' = ids[i] and sides[i] is distinct from 'b'
      union all
      select jsonb_array_elements_text(case when jsonb_typeof(f2 -> 'b') = 'array' then f2 -> 'b' else '[]'::jsonb end)
        from jsonb_array_elements(v_groups) f2 where f2 ->> 'id' = ids[i] and sides[i] is distinct from 'a') z;
    continue when v_keys is null;
    -- a plain update (review): unlike 0247 there's no later save of the same group to repair a skipped row, and the lock
    -- order allows waiting — team-score saves hold the game row, and no game_players writer waits on it holding a player row
    update public.game_players p set start_hole = v_start
     where p.game_id = p_game and (p.user_id::text = any(v_keys) or p.id::text = any(v_keys))
       and p.start_hole is distinct from v_start;
  end loop;
  perform set_config('bnn.start_hole', '', true);
end $$;
revoke all on function public.recompute_side_start_holes(uuid) from public, anon, authenticated;

-- The public scorecard's "no new scores for 30 minutes": a team's score counts for its OWN group's last score. It counted for both teams'
-- groups, so a group whose phone had stopped looked alive while its opponents were scoring. Otherwise the function is 0267's.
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
           join game_players p on p.game_id = g.id and (f -> s.side ? coalesce(p.user_id, p.id)::text or f -> s.side ? p.id::text)   -- 0269: the group of the team that scored, not its opponents'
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

select public.record_migration('0269_scramble_teams_in_their_own_groups');
