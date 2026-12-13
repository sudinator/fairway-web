-- inspect_game_play_order.sql — READ-ONLY. Shows the order each tee group actually played its holes, from the
-- score audit (the first time a score was entered on each hole), next to the stored clocks. Run in the Supabase
-- SQL editor. Change the game code on the line marked CODE in BOTH queries.

-- Query 1: play order per tee group (one row per group)
with g as (select id from public.games where code = '795575'),                                 -- CODE
firsts as (
  select gp.tee_group, a.hole_index + 1 as hole, min(a.changed_at) as first_entered
  from public.score_audit a join public.game_players gp on gp.id = a.game_player_id
  where a.game_id = (select id from g) and a.field = 'score' and a.new_value is not null
  group by 1, 2
)
select tee_group,
       string_agg(hole::text, ' → ' order by first_entered) as holes_in_entry_order,
       (array_agg(hole order by first_entered))[1] as first_hole_scored,
       (array_agg(hole order by first_entered desc))[1] as last_hole_scored,
       to_char(min(first_entered) at time zone 'America/New_York', 'HH24:MI') as first_entry,
       to_char(max(first_entered) at time zone 'America/New_York', 'HH24:MI') as last_entry,
       round(extract(epoch from max(first_entered) - min(first_entered)) / 60) as minutes_first_to_last,
       (select to_char(min(clock_start) at time zone 'America/New_York', 'HH24:MI') || ' – ' ||
               to_char(max(clock_end) at time zone 'America/New_York', 'HH24:MI')
          from public.game_players p where p.game_id = (select id from g) and p.tee_group is not distinct from f.tee_group) as stored_clock
from firsts f
group by tee_group
order by tee_group;

-- Query 2: one JSON cell with what is needed to recompute the matches in true play order — copy the whole cell.
with g as (select * from public.games where code = '795575')                                   -- CODE
select jsonb_build_object(
  'game', (select jsonb_build_object('id', id, 'code', code, 'name', name, 'game_type', game_type, 'status', status,
             'team_score_mode', team_score_mode, 'allowance_pct', allowance_pct, 'stroke_basis', stroke_basis,
             'skins_mode', skins_mode, 'leg_config', leg_config, 'holes_meta', holes_meta, 'foursomes', foursomes,
             'pairings', pairings, 'teams', teams, 'played_at', played_at, 'ended_at', ended_at) from g),
  'players', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'team', p.team, 'tee_group', p.tee_group,
             'course_handicap', p.course_handicap, 'handicap_index', p.handicap_index, 'no_show', p.no_show,
             'scores', p.scores, 'clock_start', p.clock_start, 'clock_end', p.clock_end) order by p.tee_group, p.display_name)
             from public.game_players p where p.game_id = (select id from g)),
  'first_entry_per_hole', (select jsonb_agg(jsonb_build_object('player', a.game_player_id, 'hole', a.hole_index + 1, 'at', a.t) order by a.t)
             from (select game_player_id, hole_index, min(changed_at) t from public.score_audit
                   where game_id = (select id from g) and field = 'score' and new_value is not null group by 1, 2) a)
) as game_795575;
