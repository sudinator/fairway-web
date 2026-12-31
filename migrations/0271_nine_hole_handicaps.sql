-- 0271_nine_hole_handicaps (212.213; owner, Dec 30: "How does GHIN do it? shouldnt we do this the same way?", "we definitely need a work around"
-- for a scorecard with no nine-hole ratings, "we should not be rounding twice as we do today").
--   1. A tee in the course library may carry its front and back nine's own rating and slope: data.tees[].nines = {front:{rating,slope}, back:{...}}.
--      The provider's daily check fills them in where a tee has none and its 18-hole rating and slope agree (fill_course_nines).
--   2. game_players.nine is the rating, slope and par of the nine a nine-hole game is played over; rounds.nines are the tee's two nines.
--      Both are written by the server only, when the tee, course or holes are set, so a later edit of the library never changes a game under way.
--   3. A nine-hole course handicap is half the index (one decimal) x slope / 113 + rating - par, from those figures (USGA Rule 6.1b), or an
--      ESTIMATE from the 18-hole ones, rounded once. A round posted from a nine-hole game now stores exactly what the game played with
--      (it halved an already rounded figure: index 10.4 played 7 and was saved with 8).
-- The app's twin is lib/golf nineHandicapExact + lib/game-shape chBasis; ci/assert-nine-hole-handicaps.sql and lib/nine-holes.test.ts hold the same table.
-- Rounds and games already saved are not changed.
-- TESTS: ci/assert-nine-hole-handicaps.sql
-- AUTHORIZATION: no grant widened. The helpers are internal; the recreated functions keep the grants they had.
-- Idempotent; safe to re-run.
alter table public.game_players add column if not exists nine jsonb;
alter table public.rounds add column if not exists nines jsonb;
comment on column public.game_players.nine is '0271: {rating, slope, par} of the nine a nine-hole game is played over; server-written; null = estimated from the 18-hole rating';
comment on column public.rounds.nines is '0271: {front:{rating,slope}, back:{rating,slope}} of the tee played; server-written; null = estimated';

-- A nine's rating and slope, or null when they can't be those of nine holes (lib/nine-holes nineRating).
create or replace function public.nine_rating(p jsonb) returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p->'rating') = 'number' and jsonb_typeof(p->'slope') = 'number'
               and (p->>'rating')::numeric between 20 and 45 and (p->>'slope')::numeric between 55 and 155
         then jsonb_build_object('rating', p->'rating', 'slope', p->'slope') end $$;

-- A tee's two nines as they may be used: null when there are none or they don't fit its 18-hole figures (a typo). The ratings add up to the 18-hole
-- rating, the slopes average its slope, and a nine is near half of one and near the other (lib/nine-holes ninesProblem).
create or replace function public.checked_nines(p_nines jsonb, p_rating numeric, p_slope numeric) returns jsonb language sql immutable set search_path = public as $$
  select case when f is null and b is null then null
              when abs(coalesce((f->>'rating')::numeric, p_rating / 2) - p_rating / 2) > 4 or abs(coalesce((b->>'rating')::numeric, p_rating / 2) - p_rating / 2) > 4 then null
              when abs(coalesce((f->>'slope')::numeric, p_slope) - p_slope) > 20 or abs(coalesce((b->>'slope')::numeric, p_slope) - p_slope) > 20 then null
              when f is not null and b is not null and (abs((f->>'rating')::numeric + (b->>'rating')::numeric - p_rating) > 0.2 or abs(((f->>'slope')::numeric + (b->>'slope')::numeric) / 2 - p_slope) > 1.5) then null
              else jsonb_strip_nulls(jsonb_build_object('front', f, 'back', b)) end
    from (select public.nine_rating(p_nines->'front') as f, public.nine_rating(p_nines->'back') as b) x $$;

-- Half an index to one decimal (.5 up) x slope / 113 + rating - par, unrounded. p_nine: the nine's own {rating, slope, par}; null = estimate.
create or replace function public.nine_handicap_exact(p_index numeric, p_slope numeric, p_rating numeric, p_par numeric, p_nine jsonb)
returns numeric language sql immutable set search_path = public as $$
  select round(floor(p_index * 5 + 0.5) / 10 * case when p_nine is not null then (p_nine->>'slope')::numeric else p_slope end / 113
         + case when p_nine is not null then (p_nine->>'rating')::numeric - (p_nine->>'par')::numeric
                else (case when p_rating <= 45 then p_rating else p_rating / 2 end) - (case when p_par <= 50 then p_par else p_par / 2 end) end, 9) $$;
-- The whole number a saved round carries: .5 up; with no index or tee figures, half the stored handicap.
create or replace function public.nine_course_handicap(p_index numeric, p_slope numeric, p_rating numeric, p_par numeric, p_nine jsonb, p_stored integer)
returns integer language sql immutable set search_path = public as $$
  select floor(coalesce(public.nine_handicap_exact(p_index, p_slope, p_rating, p_par, p_nine), p_stored / 2.0) + 0.5)::integer $$;

-- What to rate nine holes at when their own rating isn't known: their par, and half of what the 18-hole rating is above or below its par (lib/golf estimatedNineRating).
create or replace function public.nine_rating_estimate(p_rating numeric, p_par numeric, p_nine_par numeric) returns numeric language sql immutable set search_path = public as $$
  select case when p_rating <= 45 or p_rating is null then p_rating when p_par is null then p_rating / 2 else round(p_nine_par + (p_rating - case when p_par <= 50 then 2 * p_par else p_par end) / 2, 3) end $$;

-- The two nines of a tee, from the club's own copy of the course first, then the library. The 18-hole rating and slope must agree, so a tee
-- that has been re-rated, or another tee of the same name, never lends its nines.
create or replace function public.tee_nines(p_course text, p_group uuid, p_tee text, p_rating numeric, p_slope numeric)
returns jsonb language sql stable security definer set search_path = public as $$
  select n from (
    select public.checked_nines(t->'nines', p_rating, p_slope) as n, c.pri, c.made
      from (select o.data, 0 as pri, o.created_at as made from public.group_course_overrides o
             where o.group_id = p_group and (o.name = p_course or o.data->>'name' = p_course)
            union all
            select f.data, case when exists (select 1 from public.group_courses gc where gc.course_id = f.id and gc.group_id = p_group) then 1 else 2 end, f.created_at
              from public.favorite_courses f where coalesce(f.deleted, false) = false and (f.name = p_course or f.data->>'name' = p_course)) c,
           lateral jsonb_array_elements(case when jsonb_typeof(c.data->'tees') = 'array' then c.data->'tees' else '[]'::jsonb end) t
     where p_tee is not null and t->>'name' = p_tee
       and case when jsonb_typeof(t->'rating') = 'number' then (t->>'rating')::numeric = p_rating else false end
       and case when jsonb_typeof(t->'slope') = 'number' then (t->>'slope')::numeric = p_slope else false end) x
   where n is not null order by pri, made limit 1 $$;

-- The nine a game is played over: nine different holes, all 1-9 or all 10-18 (lib/nine-holes nineFor).
create or replace function public.game_nine(p_nines jsonb, p_holes jsonb) returns jsonb language sql immutable set search_path = public as $$
  select case when w.k is not null and p_nines->w.k is not null and jsonb_typeof(p_nines->w.k) = 'object'
         then (p_nines->w.k) || jsonb_build_object('par', w.par) end
    from (select case when count(distinct (h->>'n')::int) = 9 and count(*) = 9 then case when max((h->>'n')::int) <= 9 then 'front' when min((h->>'n')::int) >= 10 then 'back' end end as k,
                 sum((h->>'par')::int) as par
            from jsonb_array_elements(case when jsonb_typeof(p_holes) = 'array' then p_holes else '[]'::jsonb end) h) w $$;

create or replace function public.set_player_nine() returns trigger language plpgsql security definer set search_path = public as $$
declare g record;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('bnn.set_nine', true), '') <> 'on'
     and (new.tee_name, new.rating, new.slope, new.game_id) is not distinct from (old.tee_name, old.rating, old.slope, old.game_id) then
    new.nine := old.nine; return new;   -- same tee: what the game was set up with stands, whatever the client sent
  end if;
  select course, group_id, holes_meta into g from games where id = new.game_id;
  new.nine := case when jsonb_typeof(g.holes_meta) = 'array' and jsonb_array_length(g.holes_meta) = 9
                   then public.game_nine(public.tee_nines(g.course, g.group_id, new.tee_name, new.rating, new.slope), g.holes_meta) end;
  return new;
end $$;
drop trigger if exists set_player_nine on public.game_players;
create trigger set_player_nine before insert or update of tee_name, rating, slope, game_id, nine on public.game_players
  for each row execute function public.set_player_nine();

-- 18 holes changed to nine, one nine to the other, or another course: the players' nine follows.
create or replace function public.game_nine_follows() returns trigger language plpgsql security definer set search_path = public as $$
declare v_previous text := coalesce(current_setting('bnn.set_nine', true), '');
begin
  if not (coalesce(jsonb_array_length(old.holes_meta), 0) = 9 or coalesce(jsonb_array_length(new.holes_meta), 0) = 9) then return null; end if;
  perform set_config('bnn.set_nine', 'on', true);
  update public.game_players set nine = null where game_id = new.id;
  perform set_config('bnn.set_nine', v_previous, true);
  return null;
end $$;
drop trigger if exists game_nine_follows on public.games;
create trigger game_nine_follows after update of holes_meta, course on public.games
  for each row when (old.holes_meta is distinct from new.holes_meta or old.course is distinct from new.course) execute function public.game_nine_follows();

create or replace function public.set_round_nines() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.course, new.tee_name, new.rating, new.slope) is not distinct from (old.course, old.tee_name, old.rating, old.slope) then
    new.nines := old.nines; return new;
  end if;
  new.nines := public.tee_nines(new.course, new.group_id, new.tee_name, new.rating, new.slope);
  return new;
end $$;
drop trigger if exists set_round_nines on public.rounds;
create trigger set_round_nines before insert or update of course, tee_name, rating, slope, nines on public.rounds
  for each row execute function public.set_round_nines();

-- Their own entry in the course history: "provider_update" means the whole course is as the provider had it, which decides what counts as corrected by hand.
alter table public.course_versions drop constraint if exists course_versions_source_check;
alter table public.course_versions add constraint course_versions_source_check check (source in ('initial', 'created', 'manual_edit', 'member_correction', 'provider_update', 'restore', 'nine_ratings'));

-- The provider's nine-hole ratings, into the tees that have none and whose 18-hole rating and slope are the provider's. Nothing else changes,
-- and a figure somebody typed is kept.
create or replace function public.fill_course_nines(p_course uuid, p_api jsonb) returns integer language plpgsql security definer set search_path = public as $$
declare v_data jsonb; v_tees jsonb; v_n integer;
begin
  select data into v_data from favorite_courses where id = p_course and coalesce(deleted, false) = false for update;
  if v_data is null or jsonb_typeof(v_data->'tees') is distinct from 'array' or jsonb_typeof(p_api->'tees') is distinct from 'array' then return 0; end if;
  select jsonb_agg(case when f.nines is null then s.t else s.t || jsonb_build_object('nines', f.nines) end order by s.i), count(f.nines) into v_tees, v_n
    from jsonb_array_elements(v_data->'tees') with ordinality s(t, i)
    left join lateral (
      select case when jsonb_typeof(a->'rating') = 'number' and jsonb_typeof(a->'slope') = 'number' then public.checked_nines(a->'nines', (a->>'rating')::numeric, (a->>'slope')::numeric) end as nines
        from jsonb_array_elements(p_api->'tees') a
       where coalesce(jsonb_typeof(s.t->'nines'), 'null') = 'null' and lower(btrim(a->>'name')) = lower(btrim(s.t->>'name'))
         and a->'rating' = s.t->'rating' and a->'slope' = s.t->'slope' limit 1) f on true;
  if v_n > 0 then
    perform set_config('bnn.course_change', jsonb_build_object('source', 'nine_ratings', 'reason', 'Nine-hole ratings from GolfCourseAPI')::text, true);
    update favorite_courses set data = jsonb_set(v_data, '{tees}', v_tees) where id = p_course;
    perform set_config('bnn.course_change', '', true);
  end if;
  return v_n;
end $$;

-- 0251's, with the nine's own rating and slope, and its course handicap rounded once
CREATE OR REPLACE FUNCTION public.post_game_rounds_internal(p_game uuid, p_system boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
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
        rating = case when n = 9 then coalesce((pl.nine->>'rating')::numeric, public.nine_rating_estimate(pl.rating, g.course_par, parsum)) else pl.rating end,
        slope = case when n = 9 then coalesce((pl.nine->>'slope')::numeric, pl.slope) else pl.slope end,                            -- slope is a RATIO: never halved
        course_par = case when n = 9 then parsum else g.course_par end,
        handicap_index = pl.handicap_index,
        course_handicap = case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then public.nine_course_handicap(pl.handicap_index, pl.slope, pl.rating, g.course_par, pl.nine, pl.course_handicap) else pl.course_handicap end,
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
        case when n = 9 then coalesce((pl.nine->>'rating')::numeric, public.nine_rating_estimate(pl.rating, g.course_par, parsum)) else pl.rating end,
        case when n = 9 then coalesce((pl.nine->>'slope')::numeric, pl.slope) else pl.slope end,                                    -- slope is a RATIO: never halved
        case when n = 9 then parsum else g.course_par end,
        pl.handicap_index,
        case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then public.nine_course_handicap(pl.handicap_index, pl.slope, pl.rating, g.course_par, pl.nine, pl.course_handicap) else pl.course_handicap end,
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

-- 0251's, with the nine's own rating and slope, and its course handicap rounded once
CREATE OR REPLACE FUNCTION public.post_group_rounds(p_game uuid, p_tee_group integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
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
        rating = case when n = 9 then coalesce((pl.nine->>'rating')::numeric, public.nine_rating_estimate(pl.rating, g.course_par, parsum)) else pl.rating end,
        slope = case when n = 9 then coalesce((pl.nine->>'slope')::numeric, pl.slope) else pl.slope end,                            -- slope is a RATIO: never halved
        course_par = case when n = 9 then parsum else g.course_par end,
        handicap_index = pl.handicap_index,
        course_handicap = case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then public.nine_course_handicap(pl.handicap_index, pl.slope, pl.rating, g.course_par, pl.nine, pl.course_handicap) else pl.course_handicap end,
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
        case when n = 9 then coalesce((pl.nine->>'rating')::numeric, public.nine_rating_estimate(pl.rating, g.course_par, parsum)) else pl.rating end,
        case when n = 9 then coalesce((pl.nine->>'slope')::numeric, pl.slope) else pl.slope end,                                    -- slope is a RATIO: never halved
        case when n = 9 then parsum else g.course_par end,
        pl.handicap_index,
        case when n = 9 and coalesce(pl.course_handicap_source, 'derived') <> 'manual' then public.nine_course_handicap(pl.handicap_index, pl.slope, pl.rating, g.course_par, pl.nine, pl.course_handicap) else pl.course_handicap end,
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

-- as it was, with a nine-hole handicap worked out as the app does
CREATE OR REPLACE FUNCTION public.get_live_scorecard(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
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
              when jsonb_array_length(coalesce(g.holes_meta, '[]'::jsonb)) = 9 and gp.handicap_index is not null and gp.slope is not null and gp.rating is not null and g.course_par is not null
              then 2 * public.nine_handicap_exact(gp.handicap_index, gp.slope, gp.rating, g.course_par, gp.nine)   -- 0271: the app halves this figure on nine holes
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
$$;

-- as it was, with a nine-hole handicap worked out as the app does
CREATE OR REPLACE FUNCTION public.get_live_competition(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  c        competitions%rowtype;
  v_sessions jsonb;
begin
  if p_token is null or length(p_token) < 16 then
    return null;
  end if;

  select * into c from competitions where share_token = p_token or share_slug = p_token;
  if c.id is null then
    return null;
  end if;
  -- Same retention as a game link: a finished Cup stops resolving after three days.
  if c.status = 'complete' and c.completed_at is not null and c.completed_at < now() - interval '3 days' then
    return null;
  end if;

  select coalesce(jsonb_agg(sess order by sess_order), '[]'::jsonb)
  into v_sessions
  from (
    select
      s.session_order as sess_order,
      jsonb_build_object(
        'id',                  s.id,
        'name',                s.name,
        'format',              s.format,
        'session_order',       s.session_order,
        'play_date',           s.play_date,
        'points_per_match',    s.points_per_match,
        'planned_match_count', s.planned_match_count,
        -- null when the session has no linked game yet: the page shows it as not started.
        'game', case when g.id is null then null else jsonb_build_object(
          'name',             g.name,
          'course',           g.course,
          'course_par',       g.course_par,
          'game_type',        g.game_type,
          'status',           g.status,
          'allowance_pct',    g.allowance_pct,
          'team_score_mode',  g.team_score_mode,
          'trifecta_scoring', g.trifecta_scoring,
          'stroke_basis',     g.stroke_basis,
          'teams',            coalesce(g.teams, '[]'::jsonb),
          'holes_meta',       coalesce(g.holes_meta, '[]'::jsonb),
          'played_at',        g.played_at,
          'ended_at',         g.ended_at,
          -- 0212: a scramble session's handicap method, percentages and mode
          'scramble_mode',      g.scramble_mode,
          'scramble_handicap',  g.scramble_handicap,
          'scramble_allowance', g.scramble_allowance,
          'scramble_team_size', g.scramble_team_size,
          -- 0244: a Lowdown session's scores that count and rotation (match play)
          'lowdown_count',      g.lowdown_count,
          'lowdown_mode',       g.lowdown_mode,
          'lowdown_rotation',   g.lowdown_rotation
        ) end,
        'players',   coalesce(pl.players, '[]'::jsonb),
        'pairings',  coalesce(pr.pairings, '[]'::jsonb),
        'foursomes', coalesce(fo.foursomes, '[]'::jsonb),
        'alt_shot_scores', coalesce(al.rows, '[]'::jsonb),
        -- 0259: before the game exists — the session's tee time, who is in, and the captains' plan
        'tee_time', case when tt.id is null then null else jsonb_build_object('seq', tt.seq, 'course', tt.course, 'play_date', tt.play_date, 'tee_off_times', coalesce(to_jsonb(tt.tee_off_times), '[]'::jsonb)) end,
        'field', coalesce(fd.ids, '[]'::jsonb),
        'waitlisted', coalesce(fd.waiting, 0),   -- 0267: how many are waiting for a spot
        'plan', case when pp.session_id is null then null else jsonb_build_object('matches', coalesce(pp.matches, '[]'::jsonb), 'play_along', coalesce(pp.play_along, '[]'::jsonb), 'absent', coalesce(pp.absent, '[]'::jsonb), 'a_confirmed_at', pp.a_confirmed_at, 'b_confirmed_at', pp.b_confirmed_at) end
      ) as sess
    from competition_sessions s
    left join games g on g.id = s.game_id
    left join lateral (
      select
        jsonb_agg(jsonb_build_object(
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
                  when jsonb_array_length(coalesce(g.holes_meta, '[]'::jsonb)) = 9 and gp.handicap_index is not null and gp.slope is not null and gp.rating is not null and g.course_par is not null
                  then 2 * public.nine_handicap_exact(gp.handicap_index, gp.slope, gp.rating, g.course_par, gp.nine)   -- 0271: the app halves this figure on nine holes
                  when gp.handicap_index is not null and gp.slope is not null
                       and gp.rating is not null and g.course_par is not null
                  then gp.handicap_index * (gp.slope / 113.0) + (gp.rating - g.course_par)
                  else coalesce(gp.course_handicap, 0)
                end,
          'team',      gp.team,
          'tee_group', gp.tee_group,
          'no_show',   coalesce(gp.no_show, false),
          'plays_along', coalesce(gp.plays_along, false),   -- 0261
          'scores',    coalesce(gp.scores, '[]'::jsonb),
          'start_hole', gp.start_hole   -- 212.149
        ) order by gp.created_at) as players,
        coalesce(jsonb_object_agg(gp.user_id::text, gp.id::text) filter (where gp.user_id is not null), '{}'::jsonb)
          || coalesce(jsonb_object_agg(gp.id::text, gp.id::text), '{}'::jsonb) as umap
      from game_players gp where gp.game_id = g.id
    ) pl on true
    left join lateral (
      select jsonb_agg(jsonb_build_object('a', pl.umap ->> (x ->> 'a'), 'b', pl.umap ->> (x ->> 'b'))) as pairings
      from jsonb_array_elements(coalesce(g.pairings, '[]'::jsonb)) x
    ) pr on true
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', f ->> 'id', 'name', f ->> 'name',
               'swap', coalesce((f ->> 'swap')::boolean, false),
               'a_hcp', case when jsonb_typeof(f -> 'a_hcp') = 'number' then f -> 'a_hcp' end,
               'b_hcp', case when jsonb_typeof(f -> 'b_hcp') = 'number' then f -> 'b_hcp' end,
               'a', (select coalesce(jsonb_agg(pl.umap ->> uid) filter (where pl.umap ->> uid is not null), '[]'::jsonb)
                     from jsonb_array_elements_text(coalesce(f -> 'a', '[]'::jsonb)) uid),
               'b', (select coalesce(jsonb_agg(pl.umap ->> uid) filter (where pl.umap ->> uid is not null), '[]'::jsonb)
                     from jsonb_array_elements_text(coalesce(f -> 'b', '[]'::jsonb)) uid)
             )) as foursomes
      from jsonb_array_elements(coalesce(g.foursomes, '[]'::jsonb)) f
    ) fo on true
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'foursome_id', a.foursome_id, 'side', a.side,
               'hole_index', a.hole_index, 'strokes', a.strokes
             ) order by a.foursome_id, a.side, a.hole_index) as rows
      from game_alt_shot_scores a where a.game_id = g.id
    ) al on true
    left join tee_times tt on tt.id = s.tee_time_id
    left join competition_session_pairings pp on pp.session_id = s.id
    left join lateral (
      select jsonb_agg(r.user_id order by r.user_id) filter (where not r.waitlisted) as ids, count(*) filter (where r.waitlisted) as waiting
        from public.tee_time_field(s.tee_time_id) r
       where exists (select 1 from competition_players cp where cp.competition_id = c.id and cp.user_id = r.user_id)
    ) fd on true
    where s.competition_id = c.id
  ) q;

  return jsonb_build_object(
    -- The Cup's OWN roster: one row per person with a fixed A/B team, from competition_players.
    -- Deriving the roster from session player rows counts each human once PER SESSION, because
    -- game_players.id is a different row each time — a 6-a-side Cup reported "24 players, 12 v 12"
    -- on the public page (188.4).
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id',        cp.user_id,
               'display_name',   cp.display_name,
               'avatar_url',     cp.avatar_url,
               'team_key',       cp.team_key,
               'handicap_index', cp.handicap_index,
               'is_captain',     coalesce(cp.is_captain, false)   -- 0259
             ) order by cp.team_key, cp.display_name)
      from competition_players cp where cp.competition_id = c.id
    ), '[]'::jsonb),
    'competition', jsonb_build_object(
      'name',            c.name,
      'location',        c.location,
      'start_date',      c.start_date,
      'status',          c.status,
      'team_a_name',     c.team_a_name,
      'team_b_name',     c.team_b_name,
      'tie_rule',        c.tie_rule,
      'schedule_status', c.schedule_status,
      'completed_at',    c.completed_at
    ),
    'sessions', v_sessions
  );
end;
$$;

-- 0267's, with the nine
CREATE OR REPLACE FUNCTION public.get_live_lineup(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  g record;
  v_players jsonb;
  v_tees jsonb;
  v_date date;
begin
  if p_token is null or length(p_token) < 8 then return null; end if;
  select * into g from games where share_token = p_token or lineup_slug = p_token;
  if g.id is null then return null; end if;
  v_date := coalesce(g.played_at, (g.created_at at time zone 'America/New_York')::date);
  if g.status = 'ended' then
    return jsonb_build_object('ended', true, 'name', g.name, 'course', g.course, 'code', g.code, 'played_on', v_date);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',                     gp.id,
      'user_id',                gp.user_id,
      'display_name',           gp.display_name,
      'handicap_index',         gp.handicap_index,
      'course_handicap',        gp.course_handicap,
      'course_handicap_source', gp.course_handicap_source,
      'slope',                  gp.slope,
      'rating',                 gp.rating,
      'nine',                   gp.nine,   -- 0271
      'tee_name',               gp.tee_name,
      'team',                   gp.team,
      'tee_group',              gp.tee_group,
      'no_show',                coalesce(gp.no_show, false),
      'plays_along', coalesce(gp.plays_along, false)   -- 0261
    ) order by gp.display_name), '[]'::jsonb)
    into v_players
    from game_players gp where gp.game_id = g.id;

  select coalesce(fc.data -> 'tees', '[]'::jsonb) into v_tees
    from favorite_courses fc
   where coalesce(fc.deleted, false) = false
     and (fc.name = g.course or (fc.data ->> 'name') = g.course)
   order by (exists (select 1 from group_courses gc where gc.course_id = fc.id and gc.group_id = g.group_id)) desc,
            fc.created_at asc
   limit 1;

  return jsonb_build_object(
    'ended',         false,
    'id',            g.id,
    'code',          g.code,
    'name',          g.name,
    'course',        g.course,
    'played_on',     v_date,
    'played_at',     to_char(v_date, 'Dy Mon FMDD'),
    'game_type',     g.game_type,
    'status',        g.status,
    'allowance_pct', g.allowance_pct,
    'course_par',    g.course_par,
    'holes_meta',    coalesce(g.holes_meta, '[]'::jsonb),
    'teams',         g.teams,
    'pairings',      coalesce(g.pairings, '[]'::jsonb),
    'foursomes',     coalesce(g.foursomes, '[]'::jsonb),
    -- 0211: a scramble's teams, method and percentages, so the line-up can show team handicaps
    'scramble_mode',      g.scramble_mode,
    'scramble_handicap',  g.scramble_handicap,
    'scramble_allowance', g.scramble_allowance,
    'scramble_team_size', g.scramble_team_size,
    -- 0267: what the format does with the scores, and when each group tees off (group n plays the nth time)
    'team_score_mode',    g.team_score_mode,
    'skins_mode',         g.skins_mode,
    'stroke_basis',       g.stroke_basis,
    'lowdown_count',      g.lowdown_count,
    'lowdown_mode',       g.lowdown_mode,
    'lowdown_rotation',   g.lowdown_rotation,
    'tee_off_times', coalesce((select to_jsonb(array(select btrim(x) from unnest(t.tee_off_times) with ordinality u(x, i) where btrim(coalesce(x, '')) <> '' order by i))
                                 from tee_times t where t.game_id = g.id and t.status <> 'cancelled' order by t.created_at limit 1), '[]'::jsonb),
    'players',       v_players,
    'course_tees',   coalesce(v_tees, '[]'::jsonb),
    'as_of',         now()
  );
end $$;

-- as it was, and a tee without nine-hole ratings gets the provider's
CREATE OR REPLACE FUNCTION public.record_course_freshness_internal(p_course_id uuid, p_api_data jsonb, p_diff jsonb, p_has_changes boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_group uuid;
  v_name text;
  was_changed boolean;
  v_old_diff jsonb;
  v_tees integer;
  v_yards integer;
  v_first text;
  v_detail text;
begin
  -- No caller check here: the public entry points authorise (member, or service_role).
  -- group_id is a LEGACY column (null once a club is deleted or merged); the clubs that actually own
  -- a course are those linked through group_courses. course_freshness.group_id keeps the first link
  -- for the old readers of that column.
  if not exists (select 1 from favorite_courses where id = p_course_id and coalesce(deleted, false) = false) then
    raise exception 'course not found' using errcode = 'P0002';
  end if;
  select name into v_name from favorite_courses where id = p_course_id;
  select g into v_group from public.course_owner_groups(p_course_id) g limit 1;

  select has_changes, diff into was_changed, v_old_diff from course_freshness where course_id = p_course_id;

  insert into course_freshness (course_id, group_id, checked_at, api_data, diff, has_changes, status, updated_at)
    values (p_course_id, v_group, now(), p_api_data, p_diff, p_has_changes,
            case when p_has_changes then 'pending' else 'none' end, now())
  on conflict (course_id) do update set
    checked_at  = now(),
    group_id    = v_group,
    api_data    = excluded.api_data,
    diff        = excluded.diff,
    has_changes = excluded.has_changes,
    -- A decision applies to the diff it was made on. The same diff keeps the decision; a different
    -- one is a new question and goes back to pending.
    status      = case when excluded.has_changes
                       then (case when course_freshness.status in ('dismissed', 'applied')
                                   and course_freshness.diff is not distinct from excluded.diff
                                  then course_freshness.status else 'pending' end)
                       else 'none' end,
    updated_at  = now();

  if p_api_data is not null then perform public.fill_course_nines(p_course_id, p_api_data); end if;   -- 0271

  -- Tell the club's admins on first detection, and again whenever the diff itself changes.
  if p_has_changes and (coalesce(was_changed, false) = false or v_old_diff is distinct from p_diff) then
    select count(*),
           coalesce(sum(jsonb_array_length(coalesce(t->'yardageChanges', '[]'::jsonb))), 0)
      into v_tees, v_yards
      from jsonb_array_elements(coalesce(p_diff->'tees', '[]'::jsonb)) t;
    select string_agg(x, ', ') into v_first from (
      select (t->>'name') ||
             case when (t->>'ratingChanged')::boolean then ' rating ' || (t->>'ratingFrom') || '→' || (t->>'ratingTo') else '' end ||
             case when (t->>'slopeChanged')::boolean then
                  case when (t->>'ratingChanged')::boolean then ',' else '' end || ' slope ' || (t->>'slopeFrom') || '→' || (t->>'slopeTo') else '' end as x
        from jsonb_array_elements(coalesce(p_diff->'tees', '[]'::jsonb)) t
       where (t->>'ratingChanged')::boolean or (t->>'slopeChanged')::boolean
       limit 2) s;
    select string_agg(x, E'\n') into v_detail from (
      select (t->>'name') || ': ' || concat_ws('; ',
               case when (t->>'ratingChanged')::boolean then 'rating ' || (t->>'ratingFrom') || ' → ' || (t->>'ratingTo') end,
               case when (t->>'slopeChanged')::boolean then 'slope ' || (t->>'slopeFrom') || ' → ' || (t->>'slopeTo') end,
               nullif((select string_agg('hole ' || (y->>'hole') || ' ' || coalesce(y->>'from', '—') || '→' || coalesce(y->>'to', '—'), ', ' order by (y->>'hole')::int)
                         from jsonb_array_elements(coalesce(t->'yardageChanges', '[]'::jsonb)) y), '')) as x
        from jsonb_array_elements(coalesce(p_diff->'tees', '[]'::jsonb)) t) d;

    insert into notifications (user_id, message, group_id, type, link, detail)
    select gm.user_id,
           coalesce(v_name, 'A course') || ': GolfCourseAPI now lists different data' ||
           case when v_first is not null then ' — ' || v_first else '' end ||
           case when v_yards > 0 then '; ' || v_yards || ' yardage change' || case when v_yards = 1 then '' else 's' end ||
                                       ' across ' || v_tees || ' tee' || case when v_tees = 1 then '' else 's' end else '' end ||
           '. Review in Courses.',
           v_group, 'course_change', '/?tab=courses', left(v_detail, 2000)
    from (
      -- Admins of every linked club, once each; app admins when no club is linked (a global course).
      select distinct gm.user_id
        from group_members gm
       where gm.group_id in (select g from public.course_owner_groups(p_course_id) g)
         and gm.role = 'admin' and gm.status = 'active' and gm.user_id is not null
      union
      select p2.id from profiles p2
       where coalesce(p2.is_admin, false) and not exists (select 1 from public.course_owner_groups(p_course_id))
    ) gm
    join profiles p on p.id = gm.user_id
    where not coalesce(p.banned, false);
  end if;
end $$;

-- 0185's, and the check stays usable when it added nine-hole ratings
CREATE OR REPLACE FUNCTION public.record_course_freshness_checked(p_course_id uuid, p_actor uuid, p_api_data jsonb, p_diff jsonb, p_has_changes boolean, p_check_state text, p_base_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare r record; v_data jsonb;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_check_state not in ('ok', 'incomplete') then
    raise exception 'unknown check state' using errcode = '22023';
  end if;
  select data into v_data from favorite_courses where id = p_course_id and coalesce(deleted, false) = false for update;
  if not found then raise exception 'course not found' using errcode = 'P0002'; end if;
  if not (exists (select 1 from profiles where id = p_actor and is_admin)
          or exists (select 1 from public.course_owner_groups(p_course_id) g
                       join group_members gm on gm.group_id = g and gm.user_id = p_actor and gm.status = 'active')) then
    raise exception 'not an active member of this course''s club' using errcode = '42501';
  end if;
  -- The course must still be what the comparison was made against.
  if v_data is distinct from p_base_data then
    raise exception 'the course changed while it was being checked — run the check again' using errcode = '40001';
  end if;
  if p_check_state = 'incomplete' then
    perform public.record_course_freshness_internal(p_course_id, null, p_diff, false);
  else
    perform public.record_course_freshness_internal(p_course_id, p_api_data, p_diff, p_has_changes);
  end if;
  select data into v_data from favorite_courses where id = p_course_id;   -- 0271: nine-hole ratings may just have been added; the check stands for the course as it is now
  update course_freshness
     set check_state = p_check_state, revision = revision + 1, base_hash = md5(coalesce(v_data::text, ''))
   where course_id = p_course_id;
  select revision, status, has_changes, check_state, checked_at into r from course_freshness where course_id = p_course_id;
  return jsonb_build_object('saved', r.revision is not null, 'revision', r.revision, 'status', r.status,
                            'has_changes', r.has_changes, 'check_state', r.check_state, 'checked_at', r.checked_at);
end $$;

-- 0270's, with the handicap of the holes being played
CREATE OR REPLACE FUNCTION public.game_added_note(p_game uuid, p_player uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare g record; p record; v_self boolean;
begin
  select id, name, course, game_type, code, created_by, group_id, created_at, course_par, holes_meta into g from games where id = p_game;
  select user_id, tee_name, case when jsonb_array_length(coalesce(g.holes_meta, '[]'::jsonb)) = 9 and coalesce(course_handicap_source, 'derived') <> 'manual' then public.nine_course_handicap(handicap_index, slope, rating, g.course_par, nine, course_handicap) else course_handicap end as course_handicap into p from game_players where id = p_player and game_id = p_game;
  if g.id is null or p.user_id is null then return null; end if;
  v_self := g.created_by is not null and p.user_id = g.created_by;
  return jsonb_build_object(
    'message', case when v_self
               then 'You set up "' || coalesce(g.name, 'a game') || '". Tap to open the game.'
               else public.person_label(g.created_by) || ' added you to "' || coalesce(g.name, 'a game') || '". Tap to open the game.' end,
    'group_id', g.group_id,
    'link', case when g.code is not null then '/?game=' || g.code else '/?tab=games' end,
    'detail', coalesce(g.course, '') ||
          case when g.course is not null then ' · ' else '' end ||
          'set up ' || to_char(g.created_at at time zone 'America/New_York', 'Dy Mon FMDD') ||
          ' · ' || case g.game_type when 'stableford' then 'Stableford' when 'stroke' then 'Stroke Play' when 'match' then 'Match Play' when 'fourball' then 'Four-Ball'
            when 'alt_shot' then 'Alternate Shot' when 'trifecta' then 'Trifecta' when 'scramble' then 'Scramble' when 'colosseum' then 'Colosseum'
            when 'lowdown' then 'Lowdown' when 'skins' then 'Skins' else 'Game' end ||
          case when g.code is not null then ' · code ' || g.code else '' end ||
          case when p.tee_name is not null then ' · you play the ' || p.tee_name || ' tees' else '' end ||
          case when p.course_handicap is not null then ' (CH ' || p.course_handicap || ')' else '' end);
end $$;

revoke all on function public.nine_rating(jsonb) from public, anon, authenticated;
revoke all on function public.nine_rating_estimate(numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function public.record_course_freshness_checked(uuid, uuid, jsonb, jsonb, boolean, text, jsonb) from public, anon, authenticated;
revoke all on function public.game_added_note(uuid, uuid) from public, anon, authenticated;
revoke all on function public.checked_nines(jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public.nine_handicap_exact(numeric, numeric, numeric, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.nine_course_handicap(numeric, numeric, numeric, numeric, jsonb, integer) from public, anon, authenticated;
revoke all on function public.tee_nines(text, uuid, text, numeric, numeric) from public, anon, authenticated;
revoke all on function public.game_nine(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.set_player_nine() from public, anon, authenticated;
revoke all on function public.game_nine_follows() from public, anon, authenticated;
revoke all on function public.set_round_nines() from public, anon, authenticated;
revoke all on function public.fill_course_nines(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.post_game_rounds_internal(uuid, boolean) from public, anon, authenticated;
revoke all on function public.post_group_rounds(uuid, integer) from public, anon;
grant execute on function public.post_group_rounds(uuid, integer) to authenticated;
revoke all on function public.record_course_freshness_internal(uuid, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.get_live_scorecard(text) from public;
grant execute on function public.get_live_scorecard(text) to anon, authenticated;
revoke all on function public.get_live_competition(text) from public;
grant execute on function public.get_live_competition(text) to anon, authenticated;
revoke all on function public.get_live_lineup(text) from public;
grant execute on function public.get_live_lineup(text) to anon, authenticated;

select public.record_migration('0271_nine_hole_handicaps');
