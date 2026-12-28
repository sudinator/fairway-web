-- 212.198 (owner, Dec 27: "yes it should [apply to past games], show me the affected games"): ended match-play games with a card short of
-- its last hole. READ ONLY. One cell of JSON — copy it whole and paste it back; the app's own scoring code then says which
-- results change. Run it on production (staging is the same after the nightly copy).
with cand as (
  select g.*, coalesce(jsonb_array_length(g.holes_meta), 18) as n
    from public.games g
   where g.status = 'ended' and g.game_type in ('match', 'fourball', 'trifecta', 'alt_shot', 'scramble', 'colosseum', 'lowdown')
), short as (
  select c.* from cand c
   where case when c.game_type in ('alt_shot', 'scramble')
     then (select count(*) from public.game_alt_shot_scores s where s.game_id = c.id) < 2 * c.n * coalesce(jsonb_array_length(c.foursomes), 0)
     else exists (select 1 from public.game_players p where p.game_id = c.id and not coalesce(p.no_show, false)
                   and (select count(*) from jsonb_array_elements(coalesce(to_jsonb(p.scores), '[]'::jsonb)) x where jsonb_typeof(x) = 'number' and x::text::numeric > 0) < c.n) end
)
select jsonb_agg(jsonb_build_object(
  'game', to_jsonb(s) - 'n',
  'club', (select name from public.groups where id = s.group_id),
  'points', (select points_per_match from public.competition_sessions where game_id = s.id limit 1),
  'players', (select jsonb_agg(to_jsonb(p) - 'putts' - 'fairways' - 'penalties' - 'sand' order by p.created_at) from public.game_players p where p.game_id = s.id),
  'sides', (select jsonb_agg(jsonb_build_object('foursome_id', a.foursome_id, 'side', a.side, 'hole_index', a.hole_index, 'strokes', a.strokes)) from public.game_alt_shot_scores a where a.game_id = s.id)
) order by s.played_at) as copy_this
from short s;
