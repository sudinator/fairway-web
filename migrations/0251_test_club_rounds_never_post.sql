-- 0251_test_club_rounds_never_post.sql
-- TESTS: ci/assert-test-club-rounds.sql
-- 212.157 — a test club never produces a row in rounds. Owner, Dec 23 2026: "rounds from App Testing are
-- showing up in my list of rounds played and impacting the BNN calculated index. anything in App testing
-- has to be excluded from all summaries."
--
-- WHAT WENT WRONG. 0106 added `if public.is_test_group(g.group_id) then return` to post_game_rounds_internal.
-- 0109, 0110, 0139 and 0161 each recreated that function for other reasons from a copy WITHOUT the line, so
-- since 0109 every ended test-club game has posted rounds like a real one, and every Rounds-based summary
-- (the Rounds list, the BNN index, season standings, personal bests) has counted them. The comment in
-- ci/assert-test-clubs.sql ("Rounds-based stats never saw them: 0106") recorded the rule, not the state.
-- "One rule, two implementations", again: the rule lived only inside a function body that gets rewritten.
--
-- THE FIX, enforced twice so a rewrite cannot lose it again:
--   1. The two posting functions are recreated from 0161 with the guard restored (early return, no work).
--   2. A BEFORE INSERT OR UPDATE OF group_id, game_id trigger on rounds refuses any row ENTERING a test club —
--      by the round's group_id, or by its game's group — whatever path wrote it (posting functions, a personal
--      round saved while a test club is the active club, a future function). Leaving one (club deletion,
--      merge, soft delete) is always allowed. The table is the one rule.
-- ci/assert-test-club-rounds.sql ends a test-club game and a real-club game through the real path and
-- expects 0 and N rounds; it is negative-tested against the 0161 body.
--
-- DATA ALREADY WRONG: rows posted since 0109 are repaired by docs/sql/repair_test_club_rounds_212157.sql
-- (soft delete, deleted_at = now(), reversible) — a one-time script, run on staging then production,
-- not part of this migration (HANDOFF rule: repairs are scripts, migrations are structure).
--
-- AUTHORIZATION: unchanged from 0161 — post_game_rounds_internal stays inaccessible to browser roles;
-- post_group_rounds keeps its authenticated grant and its own membership guard. The trigger function is
-- not SECURITY DEFINER; is_test_group (0106) and the new game_group (both definer, both executable by members,
-- each answering one id) do the two lookups, so the rule holds for every caller, including one who cannot see the game.

create or replace function public.post_game_rounds_internal(p_game uuid, p_system boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  g       record;
  pl      record;
  rid     uuid;
  hmeta   jsonb;
  n       int;
  i       int;
  sc      int;
  gross   int;
  entered int;
  rdate   date;
  parsum  int;
begin
  select * into g from games where id = p_game;
  if not found then return; end if;
  if public.is_test_group(g.group_id) then return; end if;  -- 0106 rule, lost in 0109: a test club never posts rounds (restored 0251)

  -- FORMATS THAT DO NOT POST TO HANDICAPS.
  -- Foursomes (alternate shot) is one ball per side, so the score belongs to the PAIR. After the
  -- score fan-out both partners' rows carry it, and posting would record it as each player's own
  -- individual round — a score neither of them shot alone. WHS does not accept a format that
  -- produces no individual score.
  -- Scramble is listed ahead of the format existing: the reason is identical, and an implementer
  -- should find the rule already here rather than rediscover it.
  if g.game_type in ('alt_shot', 'scramble') then return; end if;

  hmeta := coalesce(g.holes_meta, '[]'::jsonb);
  n := jsonb_array_length(hmeta);
  -- Par of the holes ACTUALLY in this game. For a nine this is a plain SUM, never half the course
  -- par: a back nine is commonly par 35 or 37, and half of 71 is 36 — wrong on both.
  select coalesce(sum((e->>'par')::int), 0) into parsum
  from jsonb_array_elements(hmeta) e;
  -- Games are scored live, so a round's recorded date is always the day it was scored (this first
  -- post). The game's play-date field is scheduling/display only. Re-posts preserve played_at, and an
  -- organizer can correct a whole game's date via set_game_played_date.
  rdate := (now() at time zone 'America/New_York')::date;

  for pl in
    select * from game_players where game_id = p_game and user_id is not null
  loop
    gross := 0; entered := 0;
    for i in 0 .. n - 1 loop
      sc := nullif(pl.scores->>i, '')::int;
      if sc is not null and sc > 0 then
        entered := entered + 1;
        gross := gross + sc;
      end if;
    end loop;
    if entered = 0 then continue; end if;

    select id into rid from rounds where game_id = p_game and user_id = pl.user_id limit 1;
    if rid is not null then
      update rounds set
        course = g.course, tee_name = pl.tee_name,
        rating = case when n = 9 then pl.rating / 2.0 else pl.rating end,
        slope = pl.slope,                            -- slope is a RATIO: never halved
        course_par = case when n = 9 then parsum else g.course_par end,
        handicap_index = pl.handicap_index,
        course_handicap = case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then round(pl.course_handicap / 2.0)::int else pl.course_handicap end,
        course_handicap_source = coalesce(pl.course_handicap_source, 'derived'),
        course_handicap_set_by = pl.course_handicap_set_by,
        course_handicap_set_at = pl.course_handicap_set_at,
        group_id = g.group_id,
        status = 'final', gross_score = gross
      where id = rid;
    else
      insert into rounds (
        user_id, course, tee_name, rating, slope, course_par, handicap_index,
        course_handicap, course_handicap_source, course_handicap_set_by, course_handicap_set_at,
        group_id, played_at, status, gross_score, game_id
      ) values (
        pl.user_id, g.course, pl.tee_name,
        case when n = 9 then pl.rating / 2.0 else pl.rating end,
        pl.slope,                                    -- slope is a RATIO: never halved
        case when n = 9 then parsum else g.course_par end,
        pl.handicap_index,
        case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then round(pl.course_handicap / 2.0)::int else pl.course_handicap end,
        coalesce(pl.course_handicap_source, 'derived'), pl.course_handicap_set_by, pl.course_handicap_set_at,
        g.group_id, rdate, 'final', gross, p_game
      )
      on conflict (game_id, user_id) do update set
        course = excluded.course, tee_name = excluded.tee_name, rating = excluded.rating,
        slope = excluded.slope, course_par = excluded.course_par,
        handicap_index = excluded.handicap_index, course_handicap = excluded.course_handicap,
        course_handicap_source = excluded.course_handicap_source,
        course_handicap_set_by = excluded.course_handicap_set_by,
        course_handicap_set_at = excluded.course_handicap_set_at,
        group_id = excluded.group_id,
        status = excluded.status, gross_score = excluded.gross_score
      returning id into rid;
    end if;

    delete from holes where round_id = rid;
    for i in 0 .. n - 1 loop
      sc := nullif(pl.scores->>i, '')::int;
      if sc is not null and sc > 0 then
        insert into holes (
          round_id, hole_number, par, stroke_index, strokes, putts, fairway, penalties, sand, yardage
        ) values (
          rid,
          (hmeta->i->>'n')::int,
          (hmeta->i->>'par')::int,
          nullif(hmeta->i->>'si','')::int,
          sc,
          nullif(pl.putts->>i, '')::int,
          nullif(pl.fairways->>i, ''),
          coalesce(nullif(pl.penalties->>i, '')::int, 0),
          coalesce((pl.sand->>i)::boolean, false),
          nullif(hmeta->i->>'yards','')::int
        );
      end if;
    end loop;
  end loop;

  if p_system then
    update rounds set finished_by = 'system:auto', finished_at = coalesce(finished_at, now())
    where game_id = p_game;
  end if;
end;
$$;

create or replace function public.post_group_rounds(p_game uuid, p_tee_group int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g       record;
  pl      record;
  rid     uuid;
  hmeta   jsonb;
  n       int;
  i       int;
  sc      int;
  gross   int;
  entered int;
  rdate   date;
  parsum  int;
begin
  select * into g from games where id = p_game;
  if not found then return; end if;
  if public.is_test_group(g.group_id) then return; end if;  -- 0106 rule, lost in 0109: a test club never posts rounds (restored 0251)
  -- Caller must be a player in this game (any member can finish their group).
  if not exists (
    select 1 from game_players where game_id = p_game and user_id = auth.uid()
  ) then
    return;
  end if;

  -- FORMATS THAT DO NOT POST TO HANDICAPS.
  -- Foursomes (alternate shot) is one ball per side, so the score belongs to the PAIR. After the
  -- score fan-out both partners' rows carry it, and posting would record it as each player's own
  -- individual round — a score neither of them shot alone. WHS does not accept a format that
  -- produces no individual score.
  -- Scramble is listed ahead of the format existing: the reason is identical, and an implementer
  -- should find the rule already here rather than rediscover it.
  if g.game_type in ('alt_shot', 'scramble') then return; end if;

  hmeta := coalesce(g.holes_meta, '[]'::jsonb);
  n := jsonb_array_length(hmeta);
  -- Par of the holes ACTUALLY in this game. For a nine this is a plain SUM, never half the course
  -- par: a back nine is commonly par 35 or 37, and half of 71 is 36 — wrong on both.
  select coalesce(sum((e->>'par')::int), 0) into parsum
  from jsonb_array_elements(hmeta) e;
  -- Deliberately-entered date first, else the date it's actually scored.
  -- Games are scored live, so a round's recorded date is always the day it was scored (this first
  -- post). The game's play-date field is scheduling/display only. Re-posts preserve played_at, and an
  -- organizer can correct a whole game's date via set_game_played_date.
  rdate := (now() at time zone 'America/New_York')::date;

  for pl in
    select * from game_players
    where game_id = p_game and user_id is not null and tee_group = p_tee_group
  loop
    -- Tally entered holes + gross from the player's jsonb scores.
    gross := 0; entered := 0;
    for i in 0 .. n - 1 loop
      sc := nullif(pl.scores->>i, '')::int;
      if sc is not null and sc > 0 then
        entered := entered + 1;
        gross := gross + sc;
      end if;
    end loop;
    if entered = 0 then continue; end if;  -- didn't play

    -- Upsert the round row (one per game+user). ON CONFLICT keeps a racing client
    -- insert from aborting the whole post; it updates that row in place instead.
    select id into rid from rounds where game_id = p_game and user_id = pl.user_id limit 1;
    if rid is not null then
      update rounds set
        course = g.course, tee_name = pl.tee_name,
        rating = case when n = 9 then pl.rating / 2.0 else pl.rating end,
        slope = pl.slope,                            -- slope is a RATIO: never halved
        course_par = case when n = 9 then parsum else g.course_par end,
        handicap_index = pl.handicap_index,
        course_handicap = case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then round(pl.course_handicap / 2.0)::int else pl.course_handicap end,
        course_handicap_source = coalesce(pl.course_handicap_source, 'derived'),
        course_handicap_set_by = pl.course_handicap_set_by,
        course_handicap_set_at = pl.course_handicap_set_at,
        group_id = g.group_id,
        status = 'final', gross_score = gross
      where id = rid;
    else
      insert into rounds (
        user_id, course, tee_name, rating, slope, course_par, handicap_index,
        course_handicap, course_handicap_source, course_handicap_set_by, course_handicap_set_at,
        group_id, played_at, status, gross_score, game_id
      ) values (
        pl.user_id, g.course, pl.tee_name,
        case when n = 9 then pl.rating / 2.0 else pl.rating end,
        pl.slope,                                    -- slope is a RATIO: never halved
        case when n = 9 then parsum else g.course_par end,
        pl.handicap_index,
        case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then round(pl.course_handicap / 2.0)::int else pl.course_handicap end,
        coalesce(pl.course_handicap_source, 'derived'), pl.course_handicap_set_by, pl.course_handicap_set_at,
        g.group_id, rdate, 'final', gross, p_game
      )
      on conflict (game_id, user_id) do update set
        course = excluded.course, tee_name = excluded.tee_name, rating = excluded.rating,
        slope = excluded.slope, course_par = excluded.course_par,
        handicap_index = excluded.handicap_index, course_handicap = excluded.course_handicap,
        course_handicap_source = excluded.course_handicap_source,
        course_handicap_set_by = excluded.course_handicap_set_by,
        course_handicap_set_at = excluded.course_handicap_set_at,
        group_id = excluded.group_id,
        status = excluded.status, gross_score = excluded.gross_score
      returning id into rid;
    end if;

    -- Rewrite per-hole detail for played holes only.
    delete from holes where round_id = rid;
    for i in 0 .. n - 1 loop
      sc := nullif(pl.scores->>i, '')::int;
      if sc is not null and sc > 0 then
        insert into holes (
          round_id, hole_number, par, stroke_index, strokes, putts, fairway, penalties, sand, yardage
        ) values (
          rid,
          (hmeta->i->>'n')::int,
          (hmeta->i->>'par')::int,
          nullif(hmeta->i->>'si','')::int,
          sc,
          nullif(pl.putts->>i, '')::int,
          nullif(pl.fairways->>i, ''),
          coalesce(nullif(pl.penalties->>i, '')::int, 0),
          coalesce((pl.sand->>i)::boolean, false),
          nullif(hmeta->i->>'yards','')::int
        );
      end if;
    end loop;
  end loop;
end;
$$;

revoke all on function public.post_game_rounds_internal(uuid, boolean) from public, anon, authenticated;
revoke all on function public.post_group_rounds(uuid, integer) from public, anon;
grant execute on function public.post_group_rounds(uuid, integer) to authenticated;

-- (2) The table rule. A row may never ENTER a test club: an insert tied to one (by group, or by its game's
--     group), or an update that moves a row into one. A row may always LEAVE: detaching (group_id/game_id set
--     to null by delete_group_safely / admin_delete_group / admin_delete_stale_game), re-pointing to a real club
--     (admin_merge_group), and anything on a soft-deleted row. Review of 212.157: the first cut refused the
--     detach, so a test club holding any round — exactly what the repair leaves — could never be deleted.
--     The game's club is read through a SECURITY DEFINER helper so the rule holds for a caller who cannot see
--     the game under RLS (an outsider pointing a round at a test-club game).
create or replace function public.game_group(p_game uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select group_id from games where id = p_game;
$$;
revoke all on function public.game_group(uuid) from public, anon;
grant execute on function public.game_group(uuid) to authenticated;   -- the trigger runs as the caller (like is_test_group, 0106)

create or replace function public.rounds_refuse_test_club()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.deleted_at is not null then return new; end if;                                   -- a soft-deleted row is inert
    if new.group_id is not distinct from old.group_id and new.game_id is not distinct from old.game_id then return new; end if;
    -- moving: only the destination matters
    if new.group_id is not null and public.is_test_group(new.group_id) then
      raise exception 'Rounds are never recorded for a test club (App Testing).' using errcode = 'check_violation', hint = 'test club';
    end if;
    if new.game_id is not null and new.game_id is distinct from old.game_id and public.is_test_group(public.game_group(new.game_id)) then
      raise exception 'Rounds are never recorded for a test club (App Testing).' using errcode = 'check_violation', hint = 'test club';
    end if;
    return new;
  end if;
  -- INSERT
  if public.is_test_group(new.group_id) or (new.game_id is not null and public.is_test_group(public.game_group(new.game_id))) then
    raise exception 'Rounds are never recorded for a test club (App Testing) — switch to your club to log a round.'
      using errcode = 'check_violation', hint = 'test club';
  end if;
  return new;
end $$;
revoke all on function public.rounds_refuse_test_club() from public, anon, authenticated;

drop trigger if exists rounds_refuse_test_club on public.rounds;
create trigger rounds_refuse_test_club
  before insert or update of group_id, game_id on public.rounds
  for each row execute function public.rounds_refuse_test_club();

select public.record_migration('0251_test_club_rounds_never_post');
