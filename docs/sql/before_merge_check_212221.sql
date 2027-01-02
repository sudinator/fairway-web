-- before_merge_check_212221.sql: READ ONLY. It looks, it changes nothing.
-- Every finished game and every member's finished rounds, with what results and the BNN index are worked out from; and the migrations recorded from 0266 on.
-- Supabase, production, SQL editor: Run, then Export, Download CSV.
with game_rows as (
  select 'game' as kind, g.code as ref, jsonb_build_object(
    'game', jsonb_strip_nulls(jsonb_build_object('id', g.id, 'code', g.code, 'name', g.name, 'course', g.course, 'game_type', g.game_type, 'status', g.status, 'played_at', g.played_at,
      'team_score_mode', g.team_score_mode, 'allowance_pct', g.allowance_pct, 'stroke_basis', g.stroke_basis, 'skins_mode', g.skins_mode, 'holes_meta', g.holes_meta,
      'foursomes', g.foursomes, 'pairings', g.pairings, 'teams', g.teams, 'course_par', g.course_par, 'lowdown_count', g.lowdown_count, 'lowdown_mode', g.lowdown_mode,
      'lowdown_rotation', g.lowdown_rotation, 'scramble_team_size', g.scramble_team_size, 'scramble_mode', g.scramble_mode, 'scramble_handicap', g.scramble_handicap, 'scramble_allowance', g.scramble_allowance)),
    'players', (select jsonb_agg(jsonb_build_object('id', p.id, 'user_id', p.user_id, 'display_name', p.display_name, 'handicap_index', p.handicap_index, 'slope', p.slope, 'rating', p.rating,
        'course_handicap', p.course_handicap, 'course_handicap_source', p.course_handicap_source, 'nine', p.nine, 'scores', p.scores, 'team', p.team, 'tee_group', p.tee_group,
        'start_hole', p.start_hole, 'no_show', p.no_show, 'plays_along', p.plays_along) order by p.tee_group, p.display_name) from public.game_players p where p.game_id = g.id),
    'sides', (select jsonb_agg(jsonb_build_object('foursome_id', a.foursome_id, 'side', a.side, 'hole_index', a.hole_index, 'strokes', a.strokes))
        from public.game_alt_shot_scores a where a.game_id = g.id)) as data
  from public.games g where g.status = 'ended'
), round_rows as (
  select 'round' as kind, r.id::text as ref, jsonb_build_object(
    'member', coalesce(pr.display_name, 'Player'),
    'round', jsonb_strip_nulls(to_jsonb(r) - array['ai_analysis', 'finished_by', 'course_handicap_set_by', 'course_handicap_set_at', 'last_score_change_at']),
    'holes', (select jsonb_agg(jsonb_strip_nulls(to_jsonb(h) - 'round_id') order by h.hole_number, h.id) from public.holes h where h.round_id = r.id)) as data
  from public.rounds r left join public.profiles pr on pr.id = r.user_id
  where r.deleted_at is null and coalesce(r.status, 'final') <> 'in_progress'
)
select kind, ref, data from (select * from game_rows union all select * from round_rows
  union all select 'migration', m.id::text, '{}'::jsonb from public.schema_migrations m where m.id::text >= '0266') x order by kind, ref limit 20000;
