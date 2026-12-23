-- ci/backup_invariants.sql — 212.156
-- Run by .github/workflows/backup-production.yml against last night's dump restored into a scratch
-- Postgres. Each row: level | check | count | detail. A FAIL with count > 0 turns the run red; a WARN
-- is listed in the summary only. The checks are what must be true of the club's data for the app to
-- make sense of it; they say nothing about whether a 5 should have been a 4.
--
-- FAIL = the database or every write path already forbids it, so a hit means the dump or the restore
--        is wrong, not the data: statuses outside the app's two values; hole numbers outside 1..18
--        (both save paths check); a duplicate hole in a round (unique index since 0043).
-- WARN = reachable by a legitimate path, or wider than the server's own rule, so it is information
--        with a repair query, never a red run (review of 212.156). Thresholds follow the server:
--        save_personal_round accepts par 1..9 and strokes >= 0 (0 = not played in lib/golf.ts);
--        game scores validate 1..30. Orphans are reachable: there is no FK holes->rounds or
--        game_players->games, and a game can be hard-deleted after its players were inserted.
--        Promote a WARN to FAIL only after nights at 0 on production AND a guard on the write path.
--
-- Repair queries (run by the developer, on production, after an on-demand backup):
--   holes without a round:            delete from public.holes h where not exists (select 1 from public.rounds r where r.id = h.round_id);
--   game_players without a game:      delete from public.game_players gp where not exists (select 1 from public.games g where g.id = gp.game_id);
--   rounds without a profile:         look first — usually a merged/removed account; re-point user_id or soft-delete the round.
--   gross_score <> sum of holes:       update public.rounds r set gross_score = s.sum from (select round_id, sum(strokes) sum from public.holes group by round_id) s where s.round_id = r.id and r.id = '<id>';
--
-- Output is read with psql -At -F '|', so no header and no trailing punctuation.

-- Counts first, so a night's summary shows the shape of the data at a glance.
select 'INFO', 'rows: profiles', count(*), '' from public.profiles
union all select 'INFO', 'rows: groups', count(*), '' from public.groups
union all select 'INFO', 'rows: games', count(*), '' from public.games
union all select 'INFO', 'rows: games ended', count(*), '' from public.games where status = 'ended'
union all select 'INFO', 'rows: game_players', count(*), '' from public.game_players
union all select 'INFO', 'rows: rounds (not deleted)', count(*), '' from public.rounds where deleted_at is null
union all select 'INFO', 'rows: holes', count(*), '' from public.holes
union all select 'INFO', 'rows: push_subscriptions', count(*), '' from public.push_subscriptions
union all select 'INFO', 'newest round (ET)', 0,
  coalesce(to_char(max(coalesce(finished_at, created_at)) at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI'), 'none') from public.rounds

-- Impossible by construction (FAIL).
union all select 'WARN', 'holes whose round does not exist', count(*),
  coalesce(string_agg(h.round_id::text, ', ' order by h.round_id) filter (where rn <= 5), '')
  from (select h.round_id, row_number() over (order by h.round_id) rn from public.holes h
        left join public.rounds r on r.id = h.round_id where r.id is null group by h.round_id) h
union all select 'WARN', 'game_players whose game does not exist', count(*),
  coalesce(string_agg(gp.game_id::text, ', ' order by gp.game_id) filter (where rn <= 5), '')
  from (select gp.game_id, row_number() over (order by gp.game_id) rn from public.game_players gp
        left join public.games g on g.id = gp.game_id where g.id is null group by gp.game_id) gp
union all select 'WARN', 'rounds whose player profile does not exist', count(*),
  coalesce(string_agg(r.id::text, ', ' order by r.id) filter (where rn <= 5), '')
  from (select r.id, row_number() over (order by r.id) rn from public.rounds r
        left join public.profiles p on p.id = r.user_id where p.id is null and r.deleted_at is null) r
union all select 'FAIL', 'hole numbers outside 1..18', count(*),
  coalesce(string_agg(round_id::text || ' #' || hole_number, ', ' order by round_id) filter (where rn <= 5), '')
  from (select round_id, hole_number, row_number() over (order by round_id) rn from public.holes
        where hole_number < 1 or hole_number > 18) x
union all select 'FAIL', 'duplicate hole in a round (same round_id + hole_number)', count(*),
  coalesce(string_agg(round_id::text || ' #' || hole_number, ', ' order by round_id) filter (where rn <= 5), '')
  from (select round_id, hole_number, row_number() over (order by round_id) rn from public.holes
        group by round_id, hole_number having count(*) > 1) x
union all select 'WARN', 'strokes outside 0..30 (server accepts 0..30; 0 and null = not played)', count(*),
  coalesce(string_agg(round_id::text || ' #' || hole_number || '=' || strokes, ', ' order by round_id) filter (where rn <= 5), '')
  from (select round_id, hole_number, strokes, row_number() over (order by round_id) rn from public.holes
        where strokes is not null and (strokes < 0 or strokes > 30)) x
union all select 'WARN', 'par outside 1..9 (the server rule for a saved round)', count(*),
  coalesce(string_agg(round_id::text || ' #' || hole_number || ' par ' || par, ', ' order by round_id) filter (where rn <= 5), '')
  from (select round_id, hole_number, par, row_number() over (order by round_id) rn from public.holes
        where par < 1 or par > 9) x
union all select 'FAIL', 'games with an unknown status', count(*),
  coalesce(string_agg(code || '=' || status, ', ' order by code) filter (where rn <= 5), '')
  from (select code, status, row_number() over (order by code) rn from public.games
        where status not in ('active', 'ended')) x
union all select 'FAIL', 'rounds with an unknown status', count(*),
  coalesce(string_agg(id::text || '=' || status, ', ' order by id) filter (where rn <= 5), '')
  from (select id, status, row_number() over (order by id) rn from public.rounds
        where status not in ('final', 'in_progress')) x

-- Reachable, so information (WARN).
union all select 'WARN', 'final rounds whose gross_score differs from the sum of their holes', count(*),
  coalesce(string_agg(id::text || ' (' || gross_score || ' vs ' || hole_sum || ')', ', ' order by id) filter (where rn <= 5), '')
  from (select r.id, r.gross_score, s.hole_sum, row_number() over (order by r.id) rn
        from public.rounds r
        join (select round_id, sum(strokes) hole_sum, count(strokes) scored from public.holes group by round_id) s on s.round_id = r.id
        where r.deleted_at is null and r.status = 'final' and r.gross_score is not null and s.scored = 18 and s.hole_sum <> r.gross_score) x
union all select 'WARN', 'ended games where a non-no-show player has no scores at all', count(*),
  coalesce(string_agg(code || ': ' || display_name, ', ' order by code) filter (where rn <= 5), '')
  from (select g.code, gp.display_name, row_number() over (order by g.code) rn
        from public.games g join public.game_players gp on gp.game_id = g.id
        where g.status = 'ended' and not gp.no_show
          and not exists (select 1 from jsonb_array_elements(gp.scores) e where e is not null and e::text not in ('null', '0'))) x
union all select 'WARN', 'in_progress rounds older than 7 days (the stale-round job should have finished or left them)', count(*),
  coalesce(string_agg(id::text, ', ' order by id) filter (where rn <= 5), '')
  from (select id, row_number() over (order by id) rn from public.rounds
        where status = 'in_progress' and deleted_at is null and created_at < now() - interval '7 days') x
union all select 'WARN', 'profiles with no group membership', count(*),
  coalesce(string_agg(coalesce(display_name, id::text), ', ' order by display_name) filter (where rn <= 5), '')
  from (select p.id, p.display_name, row_number() over (order by p.display_name) rn from public.profiles p
        where not exists (select 1 from public.group_members m where m.user_id = p.id)) x
order by 1, 2;
