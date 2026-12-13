-- export_ended_games.sql — READ-ONLY. One row per ended game with its players (no account ids or photos), alternate-shot
-- side scores and the first time each hole was scored (score_audit). Supabase SQL editor → Download → CSV, then
-- `node scripts/replay-play-order.cjs <repo folder> <file.csv>` replays it through the app's results code (212.149).
select g.code,
  jsonb_build_object(
    'game', jsonb_build_object('id', g.id, 'code', g.code, 'name', g.name, 'game_type', g.game_type, 'status', g.status,
      'team_score_mode', g.team_score_mode, 'allowance_pct', g.allowance_pct, 'stroke_basis', g.stroke_basis,
      'skins_mode', g.skins_mode, 'leg_config', g.leg_config, 'holes_meta', g.holes_meta, 'foursomes', g.foursomes,
      'pairings', g.pairings, 'teams', g.teams, 'course_par', g.course_par, 'played_at', g.played_at, 'ended_at', g.ended_at,
      'lowdown_count', g.lowdown_count, 'lowdown_mode', g.lowdown_mode, 'lowdown_team_size', g.lowdown_team_size,
      'scramble_team_size', g.scramble_team_size, 'scramble_mode', g.scramble_mode, 'scramble_handicap', g.scramble_handicap),
    'players', (select jsonb_agg(to_jsonb(p) - 'user_id' - 'avatar_url' - 'scored_by' - 'course_handicap_set_by'
                  order by p.tee_group, p.display_name) from public.game_players p where p.game_id = g.id),
    'alt_shot', (select jsonb_agg(to_jsonb(a)) from public.game_alt_shot_scores a where a.game_id = g.id),
    'first_entry', (select jsonb_agg(jsonb_build_array(x.game_player_id, x.hole_index + 1, x.t) order by x.t)
                  from (select game_player_id, hole_index, min(changed_at) t from public.score_audit
                        where game_id = g.id and field = 'score' and new_value is not null group by 1, 2) x)
  ) as data
from public.games g
where g.status = 'ended'
order by g.played_at, g.code;
