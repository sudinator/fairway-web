-- export_season_wrapped_dryrun.sql — READ-ONLY. Everything Season Wrapped reads for chosen members, for a dry run of the
-- year-end summary through the app's real code (scripts/season-wrapped-dryrun.cjs). Run in the Supabase SQL editor →
-- Download → CSV.
-- Nothing identifying leaves the database: every account id — on player rows and inside pairings, foursomes, teams and
-- flights — becomes a stand-in code ('u_' + 12 hex characters of its md5), the same code wherever it appears, so
-- "played with most", head-to-head and club ranks still line up. No photos, no live-link tokens, no game codes.
-- MEMBERS: put each member's email (or display name, exactly as in the app) in `who` below.
with who as (
  select u.id from auth.users u where lower(u.email) in ('member-one@example.com')
  union
  select p.id from public.profiles p where lower(trim(p.display_name)) in ('member two')
),
yr as (select 2026 as y),
my_rounds as (
  select r.* from public.rounds r where r.user_id in (select id from who) and r.deleted_at is null
),
my_games as (   -- every ENDED game a chosen member played in (Season Wrapped reads its rounds' games and the team rounds)
  select distinct g.* from public.games g join public.game_players gp on gp.game_id = g.id
   where gp.user_id in (select id from who) and g.status = 'ended'
),
-- a game's JSON with every player's account id replaced by its code (one replace per player, applied in turn)
game_json as (
  select g.id, (
    with recursive ids as (
      select row_number() over (order by u) n, u from (select distinct gp.user_id u from public.game_players gp where gp.game_id = g.id and gp.user_id is not null
                                                       union select g.created_by where g.created_by is not null) x),
    r(n, t) as (
      select 0, ((to_jsonb(g) - 'share_token' - 'lineup_slug' - 'code' - 'structure_stash' - 'marker_user_id' - 'organizer_scoring_holders')::text)
      union all
      select r.n + 1, replace(r.t, ids.u::text, 'u_' || left(md5(ids.u::text), 12)) from r join ids on ids.n = r.n + 1)
    select t::jsonb from r order by n desc limit 1) as j
  from my_games g
),
my_clubs as (
  select distinct gm.group_id from public.group_members gm where gm.user_id in (select id from who) and gm.status = 'active'
)
select 'members' as section, jsonb_agg(jsonb_build_object('uid', 'u_' || left(md5(p.id::text), 12), 'name', p.display_name,
         'ghin_index', p.handicap_index,   -- the GHIN index the member entered (Season Wrapped shows it beside BNN's)
         'clubs', (select coalesce(jsonb_agg(g.name order by g.name), '[]'::jsonb) from public.group_members gm join public.groups g on g.id = gm.group_id
                    where gm.user_id = p.id and gm.status = 'active'))) as data
  from public.profiles p where p.id in (select id from who)
union all
select 'rounds', coalesce(jsonb_agg(
         (to_jsonb(r) - 'user_id' - 'finished_by' - 'course_handicap_set_by')
         || jsonb_build_object('user_id', 'u_' || left(md5(r.user_id::text), 12), 'group_name', (select g.name from public.groups g where g.id = r.group_id))
         order by r.played_at), '[]'::jsonb)
  from my_rounds r
union all
select 'holes', coalesce(jsonb_agg(to_jsonb(h) order by h.round_id, h.hole_number), '[]'::jsonb)
  from public.holes h where h.round_id in (select id from my_rounds)
union all
select 'games', coalesce(jsonb_agg(gj.j order by gj.j ->> 'played_at'), '[]'::jsonb) from game_json gj
union all
select 'game_players', coalesce(jsonb_agg(
         (to_jsonb(p) - 'user_id' - 'avatar_url' - 'scored_by' - 'course_handicap_set_by' - 'guest_of')
         || jsonb_build_object('user_id', case when p.user_id is null then null else 'u_' || left(md5(p.user_id::text), 12) end)
         order by p.game_id, p.tee_group, p.display_name), '[]'::jsonb)
  from public.game_players p where p.game_id in (select id from my_games)
union all
select 'alt_shot', coalesce(jsonb_agg(to_jsonb(a) - 'updated_by' order by a.game_id), '[]'::jsonb)
  from public.game_alt_shot_scores a where a.game_id in (select id from my_games)
union all
select 'names', coalesce(jsonb_agg(jsonb_build_object('uid', 'u_' || left(md5(p.id::text), 12), 'name', p.display_name)), '[]'::jsonb)
  from public.profiles p
 where p.id in (select gp.user_id from public.game_players gp where gp.game_id in (select id from my_games) and gp.user_id is not null)
    or p.id in (select id from who)
union all
select 'test_clubs', coalesce(jsonb_agg(g.id), '[]'::jsonb) from public.groups g where g.is_test
union all
select 'club_stats', coalesce(jsonb_agg(jsonb_build_object(   -- as public.season_club_stats(year) returns it (0181 + 0213 + 0249): rounds PLAYED IN the club
         'name', g.name,
         'members', (select count(*) from public.group_members gm where gm.group_id = g.id and gm.status = 'active'),
         'total_rounds', (select count(*) from public.rounds r
                           where r.group_id = g.id and extract(year from r.played_at) = (select y from yr)
                             and coalesce(r.status, 'final') = 'final' and r.deleted_at is null)
                       + (select count(*) from public.team_rounds_in_year((select y from yr)) t where t.group_id = g.id),
         'rounds_by_member', (select coalesce(jsonb_agg(jsonb_build_object('user_id', 'u_' || left(md5(c.user_id::text), 12), 'rounds', c.n) order by c.n desc), '[]'::jsonb)
                                from (select x.user_id, count(*) n from (
                                        select r.user_id from public.rounds r
                                         where r.group_id = g.id and extract(year from r.played_at) = (select y from yr)
                                           and coalesce(r.status, 'final') = 'final' and r.deleted_at is null
                                        union all
                                        select t.user_id from public.team_rounds_in_year((select y from yr)) t where t.group_id = g.id
                                      ) x group by x.user_id) c)
       ) order by g.name), '[]'::jsonb)
  from public.groups g where g.id in (select group_id from my_clubs);
