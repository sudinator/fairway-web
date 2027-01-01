-- scoring_check_212212.sql — READ-ONLY. Every ended game, with what its result is worked out from, one row a game. Supabase SQL editor, on production → Run →
-- Export → Download CSV. scripts/compare-scoring.cjs then scores each game with the old code and the new and lists the ones that differ.
select g.code, jsonb_build_object(
  'game', jsonb_strip_nulls(jsonb_build_object('id', g.id, 'code', g.code, 'name', g.name, 'course', g.course, 'game_type', g.game_type, 'status', g.status, 'played_at', g.played_at,
    'team_score_mode', g.team_score_mode, 'allowance_pct', g.allowance_pct, 'stroke_basis', g.stroke_basis, 'skins_mode', g.skins_mode, 'holes_meta', g.holes_meta,
    'foursomes', g.foursomes, 'pairings', g.pairings, 'teams', g.teams, 'course_par', g.course_par, 'lowdown_count', g.lowdown_count, 'lowdown_mode', g.lowdown_mode,
    'lowdown_rotation', g.lowdown_rotation, 'scramble_team_size', g.scramble_team_size, 'scramble_mode', g.scramble_mode, 'scramble_handicap', g.scramble_handicap, 'scramble_allowance', g.scramble_allowance)),
  'players', (select jsonb_agg(jsonb_build_object('id', p.id, 'user_id', p.user_id, 'display_name', p.display_name, 'handicap_index', p.handicap_index, 'slope', p.slope, 'rating', p.rating,
      'course_handicap', p.course_handicap, 'course_handicap_source', p.course_handicap_source, 'scores', p.scores, 'team', p.team, 'tee_group', p.tee_group, 'start_hole', p.start_hole,
      'no_show', p.no_show, 'plays_along', p.plays_along) order by p.tee_group, p.display_name) from public.game_players p where p.game_id = g.id),
  'sides', (select jsonb_agg(jsonb_build_object('foursome_id', a.foursome_id, 'side', a.side, 'hole_index', a.hole_index, 'strokes', a.strokes)) from public.game_alt_shot_scores a where a.game_id = g.id)) as data
from public.games g where g.status = 'ended' order by g.played_at, g.code;
