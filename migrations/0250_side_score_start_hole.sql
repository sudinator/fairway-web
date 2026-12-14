-- 0250_side_score_start_hole.sql
-- 212.152 (owner, Dec 13: "scrambles are typically shot gun style specially for large groups. If not a shotgun, and every
-- group starts at the same hole then the scoring by group will give it away for the game"): alternate shot and scramble
-- matches, like every own-ball match since 212.149, follow the hole each group teed off on.
--   1. game_alt_shot_scores.first_scored_at — when the server first received a score for that team on that hole, set by
--      the server only (a client value is ignored, a later correction keeps it). Rows saved before 0250 have none: their
--      updated_at stands in, which IS the first entry for every hole that was never corrected.
--   2. recompute_side_start_holes(game): for each group (foursome), each hole's time is the lower median of its teams'
--      first-entry times; the start hole is compute_start_hole's (0247 — the same rule as own-ball groups). A group with
--      fewer than 3 timed holes is unclear, and takes the start most clear groups in the game share (owner: a non-shotgun
--      round starts every group on the same hole) — once at least half the groups are clear, or the game has ended; else
--      it keeps whatever it had. A pre-0250 row edited after the game ended is a correction: that hole has no time.
--      0247's per-tee-group rule (score audit) now leaves these games alone — one rule per game. The start is written to
--      the group's players (game_players.start_hole, server-only since 0247), which every match engine already reads.
--   3. Kept in step by two statement triggers on game_alt_shot_scores (insert, update); a reset is honoured
--      (games.scores_reset_at).
--   4. Backfill: every alternate-shot / scramble game with team scores.
-- Limits, accepted (as 0247): a burst of scores synced from offline gives no order (→ the tie rule: a nine's first hole);
-- whoever keys the scores decides the order the server sees.
-- AUTHORIZATION: no grants or policies added. The stamping trigger is INVOKER and revoked; recompute_side_start_holes and
-- track_side_start_holes are SECURITY DEFINER and revoked from every role (server-internal only).
-- TESTS: ci/assert-side-start-hole.sql; the fresh-database chain.
begin;

-- 1
alter table public.game_alt_shot_scores add column if not exists first_scored_at timestamptz;

create or replace function public.stamp_side_score_first() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.first_scored_at := case when coalesce(new.strokes, 0) > 0 then clock_timestamp() end;
  else
    -- kept from the first entry; a row from before 0250 that already had a score: its last-updated time is the best known
    new.first_scored_at := coalesce(old.first_scored_at, case when coalesce(old.strokes, 0) > 0 then old.updated_at end);
    if new.first_scored_at is null and coalesce(new.strokes, 0) > 0 then new.first_scored_at := clock_timestamp(); end if;
  end if;
  return new;
end $$;
revoke all on function public.stamp_side_score_first() from public, anon, authenticated;
drop trigger if exists stamp_side_score_first on public.game_alt_shot_scores;
create trigger stamp_side_score_first before insert or update on public.game_alt_shot_scores
  for each row execute function public.stamp_side_score_first();

-- 2
create or replace function public.recompute_side_start_holes(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_holes int[]; v_reset timestamptz; v_groups jsonb; v_type text; n int; v_ended timestamptz; v_status text; v_clear int;
  f jsonb; v_times double precision[]; v_timed int;
  ids text[] := '{}'; starts int[] := '{}'; timed int[] := '{}';
  v_major int; i int; v_start int; v_keys text[]; v_untimed boolean[]; v_k int; steps int;
begin
  select array_agg((x.h ->> 'n')::int order by x.o), max(g.scores_reset_at), max(g.foursomes::text)::jsonb, max(g.game_type),
         max(g.ended_at), max(g.status)
    into v_holes, v_reset, v_groups, v_type, v_ended, v_status
    from public.games g cross join lateral jsonb_array_elements(coalesce(g.holes_meta, '[]'::jsonb)) with ordinality as x(h, o)
   where g.id = p_game;
  if v_holes is null or v_type not in ('alt_shot', 'scramble') or jsonb_typeof(v_groups) <> 'array' then return; end if;
  n := array_length(v_holes, 1);
  for f in select * from jsonb_array_elements(v_groups) loop
    continue when f ->> 'id' is null;
    with t as (
      select s.hole_index, percentile_disc(0.5) within group (order by extract(epoch from coalesce(s.first_scored_at, s.updated_at))) as m
        from public.game_alt_shot_scores s
       where s.game_id = p_game and s.foursome_id = f ->> 'id' and coalesce(s.strokes, 0) > 0
         and coalesce(s.first_scored_at, s.updated_at) > coalesce(v_reset, '-infinity'::timestamptz)
         -- a row from before 0250 edited after the game ended is a correction, not its first entry: no time for that hole
         and not (s.first_scored_at is null and v_ended is not null and s.updated_at > v_ended)
       group by 1)
    select array_agg(t.m order by i0), count(t.m) into v_times, v_timed
      from generate_series(0, n - 1) i0 left join t on t.hole_index = i0;
    -- holes scored but with no usable time (a pre-0250 row corrected after the end)
    select array_agg(v_times[i0 + 1] is null and exists (select 1 from public.game_alt_shot_scores s2 where s2.game_id = p_game and s2.foursome_id = f ->> 'id'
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
    ids := ids || (f ->> 'id'); timed := timed || v_timed; starts := starts || v_start;
  end loop;
  -- the start most CLEAR groups share (3+ timed holes); a tie goes to the earlier hole. Only once at least half the groups
  -- are clear, or the game has ended (review): early in a shotgun the first group to reach 3 holes mustn't set the rest
  select count(*) into v_clear from unnest(timed) c where c >= 3;
  if v_status = 'ended' or v_clear * 2 >= coalesce(array_length(ids, 1), 0) then
    select s into v_major from unnest(starts, timed) as x(s, c) where c >= 3 and s is not null
     group by s order by count(*) desc, s limit 1;
  end if;
  perform set_config('bnn.start_hole', 'on', true);
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    v_start := case when timed[i] >= 3 then starts[i] else v_major end;
    continue when v_start is null;   -- nothing to go on: keep what the group had
    select array_agg(k) into v_keys from (
      select jsonb_array_elements_text(case when jsonb_typeof(f2 -> 'a') = 'array' then f2 -> 'a' else '[]'::jsonb end) k
        from jsonb_array_elements(v_groups) f2 where f2 ->> 'id' = ids[i]
      union all
      select jsonb_array_elements_text(case when jsonb_typeof(f2 -> 'b') = 'array' then f2 -> 'b' else '[]'::jsonb end)
        from jsonb_array_elements(v_groups) f2 where f2 ->> 'id' = ids[i]) z;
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

-- 2b: 0247's per-tee-group rule (score audit) leaves such games alone
CREATE OR REPLACE FUNCTION public.recompute_start_holes(p_game uuid, p_group integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_holes int[]; v_reset timestamptz; v_times double precision[]; v_start int;
begin
  -- 0250: an alternate-shot / scramble game with team scores gets its start holes from them (recompute_side_start_holes) —
  -- one rule per game, so a player's own score write can't flip the group's start back and forth (review, 212.152)
  if exists (select 1 from public.games g where g.id = p_game and g.game_type in ('alt_shot', 'scramble'))
     and exists (select 1 from public.game_alt_shot_scores s where s.game_id = p_game) then return; end if;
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
end $function$;
revoke all on function public.recompute_start_holes(uuid, int) from public, anon, authenticated;

-- 3
create or replace function public.track_side_start_holes() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct game_id from new_rows loop
    perform public.recompute_side_start_holes(r.game_id);
  end loop;
  return null;
end $$;
revoke all on function public.track_side_start_holes() from public, anon, authenticated;
drop trigger if exists track_side_start_holes_ins on public.game_alt_shot_scores;
create trigger track_side_start_holes_ins after insert on public.game_alt_shot_scores
  referencing new table as new_rows for each statement execute function public.track_side_start_holes();
drop trigger if exists track_side_start_holes_upd on public.game_alt_shot_scores;
create trigger track_side_start_holes_upd after update on public.game_alt_shot_scores
  referencing new table as new_rows for each statement execute function public.track_side_start_holes();

-- 4: every alternate-shot / scramble game with team scores (no row of game_alt_shot_scores is touched)
do $$
declare r record;
begin
  for r in select distinct s.game_id from public.game_alt_shot_scores s join public.games g on g.id = s.game_id
            where g.game_type in ('alt_shot', 'scramble') loop
    perform public.recompute_side_start_holes(r.game_id);
  end loop;
end $$;

select public.record_migration('0250_side_score_start_hole');
commit;
