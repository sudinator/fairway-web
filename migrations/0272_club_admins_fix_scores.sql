-- 0272_club_admins_fix_scores.sql
-- 212.216 (owner, Dec 31: "yes we should allow club admins to take over scoring - it is after all their club"; "even after the game has ended").
--   1. A LIVE game: an active admin of the game's own club can take over a group's scoring and hand it back, as the organizer and system admins do (0248).
--   2. An ENDED game: club admins and system admins can correct its scores and post the rounds again; until now only the organizer (0225).
--      Scores, stats and the round clock only: teams, handicaps, tees and settings stay as they were.
--   3. A club admin who isn't playing can read the game's cards and its score history, or there would be nothing to fix.
-- AUTHORIZATION: is_group_admin (active, role admin, not banned) of the GAME'S club, checked on every request: another club's admin gets nothing, and
--   somebody who stops being an admin loses it at once, also while holding a group. Everything is still written to score_audit under his name.
--   Team scores (scramble, alternate shot) are written to it too, which they never were.
--   A game saved but not announced yet (drafts_private) stays private to its organizer.
-- OLD APP: signatures and results are the same; an old phone just doesn't show club admins the buttons.
-- TESTS: ci/assert-club-admins-fix-scores.sql

create or replace function public.is_game_club_admin(p_game uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from games g where g.id = p_game and g.group_id is not null and g.players_notified_at is not null and public.is_group_admin(g.group_id, auth.uid()))
$$;
comment on function public.is_game_club_admin(uuid) is '0272: the caller is an active admin of the club this game belongs to (a game not announced yet is its organizer''s alone)';
-- an ended game: only while the admin has "Correct scores" on (the app says so with each save, lib/save-numbers). Without it, scores a phone kept while it was
-- offline would change a finished result by themselves, which 0219 stopped for everybody but the organizer.
create or replace function public.is_club_admin_correcting(p_game uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-bnn-correcting', '') = '1' and public.is_game_club_admin(p_game)
$$;
comment on function public.is_club_admin_correcting(uuid) is '0272: a club admin who has switched on Correct scores';
revoke all on function public.is_club_admin_correcting(uuid) from public, anon;
grant execute on function public.is_club_admin_correcting(uuid) to authenticated, service_role;
revoke all on function public.is_game_club_admin(uuid) from public, anon;
grant execute on function public.is_game_club_admin(uuid) to authenticated, service_role;

-- who may send a score at all
CREATE OR REPLACE FUNCTION public.begin_game_score_write(p_game uuid, p_version integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_version integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform public.assert_primary_scoring_device();
  if not exists(select 1 from public.games where id=p_game and
    (created_by=auth.uid() or public.is_admin() or public.is_game_club_admin(p_game) or exists(select 1 from public.game_players where game_id=p_game and user_id=auth.uid()))) then
    raise exception 'Game membership required' using errcode='42501';
  end if;
  -- Serialize BEFORE any player/side row locks. Resets use the same order.
  perform pg_advisory_xact_lock(hashtextextended(p_game::text,163));
  select scoring_version into v_version from public.games where id=p_game;
  if p_version is null or p_version is distinct from v_version then
    raise exception 'Game scores were reset. Reload before scoring; old scores were not saved.' using errcode='BN163';
  end if;
  perform set_config('bnn.game_score_context',jsonb_build_object('game',p_game,'version',p_version)::text,true);
end $function$;

-- take over, hand back
CREATE OR REPLACE FUNCTION public.organizer_take_group_scoring(p_game uuid, p_group smallint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record; v_org text; r record;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select id, created_by, status, code, name, group_id, organizer_scoring_groups, organizer_scoring_holders into g from games where id = p_game for update;
  if g.id is null then raise exception 'no such game' using errcode = 'P0002'; end if;
  -- 0248: the organizer, or a system admin; 0272: or an admin of its club
  if g.created_by is distinct from auth.uid() and not public.is_admin() and not public.is_game_club_admin(p_game) then raise exception 'only the organizer or an admin can take over a group''s scoring' using errcode = '42501'; end if;
  if g.status = 'ended' then raise exception 'This game has ended — correct its scores directly instead.' using errcode = '55000'; end if;
  if not exists (select 1 from game_players where game_id = p_game and tee_group = p_group) then raise exception 'no such group' using errcode = 'P0002'; end if;
  -- already held: by the caller → nothing to do; by someone else (organizer ↔ admin) → the caller takes it over from them
  if p_group = any(g.organizer_scoring_groups) and coalesce((g.organizer_scoring_holders ->> p_group::text)::uuid, g.created_by) = auth.uid() then return; end if;
  v_org := public.person_label(auth.uid());
  -- the group's scorer steps down — and is told (no permission needed)
  for r in select user_id from game_players where game_id = p_game and tee_group = p_group and user_id is not null and user_id <> auth.uid()
               and (is_marker or (p_group = any(g.organizer_scoring_groups) and user_id = coalesce((g.organizer_scoring_holders ->> p_group::text)::uuid, g.created_by))) loop
    insert into notifications (user_id, message, group_id, type, link, detail)
    values (r.user_id, v_org || ' took over scoring for Group ' || p_group || ' in "' || coalesce(g.name, 'the game') || '".', g.group_id, 'scoring_taken_over',
            case when g.code is not null then '/?game=' || g.code else '/?tab=games' end, 'You can still enter your own stats. ' || v_org || ' will hand the card back when they''re done.');
  end loop;
  -- the previous holder (organizer ↔ admin) is told too when they don't play in the group (review, 212.150)
  if p_group = any(g.organizer_scoring_groups) then
    for r in select coalesce((g.organizer_scoring_holders ->> p_group::text)::uuid, g.created_by) as user_id loop
      if r.user_id is not null and r.user_id <> auth.uid()
         and not exists (select 1 from game_players where game_id = p_game and tee_group = p_group and user_id = r.user_id) then
        insert into notifications (user_id, message, group_id, type, link, detail)
        values (r.user_id, v_org || ' took over scoring for Group ' || p_group || ' in "' || coalesce(g.name, 'the game') || '" from you.', g.group_id, 'scoring_taken_over',
                case when g.code is not null then '/?game=' || g.code else '/?tab=games' end, v_org || ' is keeping that group''s card now.');
      end if;
    end loop;
  end if;
  update game_players set is_marker = false where game_id = p_game and tee_group = p_group and is_marker;
  perform set_config('bnn.scoring_holder', p_game::text, true);
  update games set organizer_scoring_groups = case when p_group = any(organizer_scoring_groups) then organizer_scoring_groups else array_append(organizer_scoring_groups, p_group) end,
                   organizer_scoring_holders = organizer_scoring_holders || jsonb_build_object(p_group::text, auth.uid())
   where id = p_game;
  perform set_config('bnn.scoring_holder', '', true);
end $function$;

CREATE OR REPLACE FUNCTION public.organizer_release_group_scoring(p_game uuid, p_group smallint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record; r record;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select id, created_by, code, name, group_id, organizer_scoring_groups, organizer_scoring_holders into g from games where id = p_game for update;
  if g.id is null then raise exception 'no such game' using errcode = 'P0002'; end if;
  -- 0248: the organizer, whoever holds the group, or a system admin; 0272: or an admin of its club
  if g.created_by is distinct from auth.uid() and (g.organizer_scoring_holders ->> p_group::text) is distinct from auth.uid()::text and not public.is_admin() and not public.is_game_club_admin(p_game) then
    raise exception 'only the organizer, the person keeping score or an admin can hand a group''s scoring back' using errcode = '42501'; end if;
  if not (p_group = any(g.organizer_scoring_groups)) then return; end if;
  perform set_config('bnn.scoring_holder', p_game::text, true);
  update games set organizer_scoring_groups = array_remove(organizer_scoring_groups, p_group),
                   organizer_scoring_holders = organizer_scoring_holders - p_group::text
   where id = p_game;
  perform set_config('bnn.scoring_holder', '', true);
  -- the group's players are told its card is open — anyone in the group may now keep score
  for r in select user_id from game_players where game_id = p_game and tee_group = p_group and user_id is not null and user_id <> auth.uid() loop
    insert into notifications (user_id, message, group_id, type, link, detail)
    values (r.user_id, public.person_label(auth.uid()) || ' handed back scoring for Group ' || p_group || ' in "' || coalesce(g.name, 'the game') || '".', g.group_id, 'scoring_handed_back',
            case when g.code is not null then '/?game=' || g.code else '/?tab=games' end, 'Anyone in the group can tap "I''ll keep score" to keep the card.');
  end loop;
end $function$;

-- the holder writes the group's cards only while he still may: the organizer, a system admin or an admin of the club
drop policy if exists scoring_holder_can_update on public.game_players;
create policy scoring_holder_can_update on public.game_players for update to authenticated
  using (exists (select 1 from games g where g.id = game_players.game_id and game_players.tee_group is not null and g.status is distinct from 'ended'
    and game_players.tee_group = any (g.organizer_scoring_groups) and coalesce((g.organizer_scoring_holders ->> game_players.tee_group::text)::uuid, g.created_by) = auth.uid()
    and (g.created_by = auth.uid() or public.is_admin() or public.is_game_club_admin(g.id))))
  with check (exists (select 1 from games g where g.id = game_players.game_id and game_players.tee_group is not null and g.status is distinct from 'ended'
    and game_players.tee_group = any (g.organizer_scoring_groups) and coalesce((g.organizer_scoring_holders ->> game_players.tee_group::text)::uuid, g.created_by) = auth.uid()
    and (g.created_by = auth.uid() or public.is_admin() or public.is_game_club_admin(g.id))));
-- an ended game: corrections
drop policy if exists admins_correct_ended_scores on public.game_players;
create policy admins_correct_ended_scores on public.game_players for update to authenticated
  using (exists (select 1 from games g where g.id = game_players.game_id and g.status = 'ended') and (public.is_admin() or public.is_game_club_admin(game_id)))
  with check (exists (select 1 from games g where g.id = game_players.game_id and g.status = 'ended') and (public.is_admin() or public.is_game_club_admin(game_id)));
-- reading
drop policy if exists club_admins_read_players on public.game_players;
create policy club_admins_read_players on public.game_players for select to authenticated using (public.is_game_club_admin(game_id));
drop policy if exists club_admins_read_team_scores on public.game_alt_shot_scores;
create policy club_admins_read_team_scores on public.game_alt_shot_scores for select to authenticated using (public.is_game_club_admin(game_id));

-- what these two policies let through is scores and nothing else (a policy can't compare the old row with the new one). Only for requests made straight
-- to the table: the app's own functions have their own rules.
create or replace function public.guard_admin_scores_only()
returns trigger language plpgsql set search_path = public as $$
declare g record; c_ok constant text[] := array['scores','putts','fairways','penalties','sand','clock_start','clock_end','group_locked','scored_by'];
begin
  if current_user <> 'authenticated' or auth.uid() is null then return new; end if;
  if (to_jsonb(new) - c_ok) is not distinct from (to_jsonb(old) - c_ok) then return new; end if;
  select created_by, marker_user_id, status into g from games where id = old.game_id;
  if g.status is distinct from 'ended' and public.is_admin() then return new; end if;   -- a system admin keeping a live group's score marks players out, as before
  if g.created_by = auth.uid() or g.marker_user_id = auth.uid() or old.user_id = auth.uid() or public.is_tee_group_marker(old.game_id, old.tee_group)
     or (old.is_guest and public.plays_with_guest(old.game_id, old.tee_group)) then return new; end if;   -- they have their own policy
  raise exception 'You can correct the scores of this game, not its players or settings.' using errcode = '42501';
end $$;
revoke all on function public.guard_admin_scores_only() from public, anon, authenticated;
drop trigger if exists a0_admin_scores_only on public.game_players;
create trigger a0_admin_scores_only before update on public.game_players for each row execute function public.guard_admin_scores_only();

-- an ended game's own cards
CREATE OR REPLACE FUNCTION public.guard_player_setup_locks()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record;
begin
  if public.setup_lock_exempt() then return new; end if;
  select status, game_type, teams, foursomes, alt_shot_scoring_started_at into g from games where id = new.game_id;
  if tg_op = 'INSERT' then
    if g.status = 'ended' then raise exception 'This game has ended. Reopen it before adding players.' using errcode = '55000'; end if;
    if public.game_scoring_started(new.game_id) and public.game_view(g.game_type, g.teams, g.foursomes) not in ('stableford', 'stroke', 'skins_individual') then
      raise exception 'Players can''t be added after scoring starts in a match or team contest — that would change the competitive structure.' using errcode = '55000';
    end if;
    return new;
  end if;
  if g.status = 'ended' then
    -- Late scores: participants cannot edit OR clear an ended card. Organizer resets remain authorized.
    if (old.scores, old.putts, old.fairways, old.penalties, old.sand) is distinct from (new.scores, new.putts, new.fairways, new.penalties, new.sand)
       and not exists (select 1 from games og where og.id = new.game_id and og.created_by = auth.uid()) and not public.is_club_admin_correcting(new.game_id) then   -- 0272: or an admin of its club, correcting
      raise exception 'This game has ended, so its scores can''t change. Ask the organizer to reopen it.' using errcode = 'BN164';
    end if;
    -- 1: setup on an ended game
    if (old.team, old.tee_group, old.handicap_index, old.rating, old.slope, old.tee_name, old.course_handicap, old.course_handicap_source, old.no_show, old.plays_along, old.flight)
       is distinct from (new.team, new.tee_group, new.handicap_index, new.rating, new.slope, new.tee_name, new.course_handicap, new.course_handicap_source, new.no_show, new.plays_along, new.flight) then
      raise exception 'This game has ended. Reopen it before editing this setting.' using errcode = '55000';
    end if;
    return new;
  end if;
  -- 11: a scored player's team (a direct change; apply_game_structure already refuses it)
  if old.team is distinct from new.team
     and (public.jsonb_has_value(old.scores) or (g.game_type in ('alt_shot', 'scramble') and g.alt_shot_scoring_started_at is not null)) then
    raise exception '% already has scores. Team membership is frozen once that player''s scoring begins.', coalesce(new.display_name, 'This player') using errcode = '55000';
  end if;
  return new;
end $function$;

-- an ended game's team scores
CREATE OR REPLACE FUNCTION public.guard_side_scores_ended()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.setup_lock_exempt() then return new; end if;
  if exists (select 1 from games g where g.id = new.game_id and g.status = 'ended' and g.created_by is distinct from auth.uid()) and not public.is_club_admin_correcting(new.game_id) then   -- 0225: not the organizer; 0272: nor an admin of its club, correcting
    raise exception 'This game has ended, so its scores can''t change. Ask the organizer to reopen it.' using errcode = 'BN164';
  end if;
  return new;
end $function$;

-- team scores: a club admin who holds the group, or corrects an ended game
CREATE OR REPLACE FUNCTION public.save_alt_shot_side_score(p_game uuid, p_foursome_id text, p_side text, p_hole_index integer, p_strokes integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_game public.games%rowtype;
  v_foursome jsonb;
  v_side_members jsonb;
  v_authorized boolean := false;
  v_tee_group smallint;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_game is null then
    raise exception 'Game is required';
  end if;

  if nullif(btrim(p_foursome_id), '') is null then
    raise exception 'Foursome is required';
  end if;

  if p_side not in ('a', 'b') then
    raise exception 'Alternate Shot side must be a or b';
  end if;

  if p_hole_index is null or p_hole_index < 0 or p_hole_index > 17 then
    raise exception 'Hole index must be between 0 and 17';
  end if;

  if p_strokes is not null and (p_strokes < 1 or p_strokes > 30) then
    raise exception 'Strokes must be between 1 and 30';
  end if;

  select g.*
    into v_game
    from public.games g
   where g.id = p_game
   for update;

  if not found then
    raise exception 'Game not found';
  end if;

  if v_game.game_type <> 'alt_shot' then
    raise exception 'Side-owned scoring is only valid for Alternate Shot';
  end if;

  select f
    into v_foursome
    from jsonb_array_elements(coalesce(v_game.foursomes, '[]'::jsonb)) as f
   where f ->> 'id' = p_foursome_id
   limit 1;

  if v_foursome is null then
    raise exception 'Alternate Shot group not found';
  end if;

  v_side_members := coalesce(v_foursome -> p_side, '[]'::jsonb);

  if jsonb_typeof(v_side_members) <> 'array'
     or jsonb_array_length(v_side_members) <> 2 then
    raise exception 'Alternate Shot side must contain exactly two players';
  end if;

  select gp.tee_group
    into v_tee_group
    from public.game_players gp
   where gp.game_id = p_game
     and (v_side_members ? coalesce(gp.user_id::text, gp.id::text))
     and gp.tee_group is not null
   order by gp.tee_group
   limit 1;

  if public.is_admin() then
    v_authorized := true;
  elsif v_game.created_by = auth.uid() then
    v_authorized := true;
  elsif public.is_game_club_admin(p_game) and (v_game.status = 'ended' or (v_tee_group = any (v_game.organizer_scoring_groups) and (v_game.organizer_scoring_holders ->> v_tee_group::text) = auth.uid()::text)) then
    v_authorized := true;   -- 0272: a club admin correcting an ended game, or keeping this group's score
  elsif v_game.marker_user_id = auth.uid() then
    v_authorized := true;
  elsif v_tee_group is not null
        and public.is_tee_group_marker(p_game, v_tee_group) then
    v_authorized := true;
  else
    v_authorized := exists (
      select 1
        from public.game_players gp
       where gp.game_id = p_game
         and gp.user_id = auth.uid()
         and (v_side_members ? coalesce(gp.user_id::text, gp.id::text))
    );
  end if;

  if not v_authorized then
    raise exception 'You are not allowed to score this Alternate Shot side';
  end if;

  -- NULL is persisted as an explicit clear tombstone rather than deleting the
  -- row, so historical duplicated player scores cannot reappear underneath it.
  insert into public.game_alt_shot_scores (
    game_id,
    foursome_id,
    side,
    hole_index,
    strokes,
    updated_at,
    updated_by
  )
  values (
    p_game,
    p_foursome_id,
    p_side,
    p_hole_index,
    p_strokes,
    now(),
    auth.uid()
  )
  on conflict (game_id, foursome_id, side, hole_index)
  do update
     set strokes    = excluded.strokes,
         updated_at = excluded.updated_at,
         updated_by = excluded.updated_by;

  -- A pure clear on a never-scored new game should not by itself mark scoring as
  -- started. Once a real canonical score has existed, the marker remains set.
  if p_strokes is not null then
    update public.games
       set alt_shot_scoring_started_at =
             coalesce(alt_shot_scoring_started_at, now())
     where id = p_game;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_scramble_side_score(p_game uuid, p_foursome_id text, p_side text, p_hole_index integer, p_strokes integer, p_drive_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_game public.games%rowtype; v_foursome jsonb; v_side_members jsonb; v_authorized boolean := false; v_tee_group smallint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_game is null then raise exception 'Game is required'; end if;
  if nullif(btrim(p_foursome_id), '') is null then raise exception 'Group is required'; end if;
  if p_side not in ('a', 'b') then raise exception 'Scramble team side must be a or b'; end if;
  if p_hole_index is null or p_hole_index < 0 or p_hole_index > 17 then raise exception 'Hole index must be between 0 and 17'; end if;
  if p_strokes is not null and (p_strokes < 1 or p_strokes > 30) then raise exception 'Strokes must be between 1 and 30'; end if;

  select g.* into v_game from public.games g where g.id = p_game for update;
  if not found then raise exception 'Game not found'; end if;
  if v_game.game_type is distinct from 'scramble' then raise exception 'Team scoring here is only valid for a Scramble'; end if;

  select f into v_foursome from jsonb_array_elements(coalesce(v_game.foursomes, '[]'::jsonb)) as f where f ->> 'id' = p_foursome_id limit 1;
  if v_foursome is null then raise exception 'Scramble group not found'; end if;
  v_side_members := coalesce(v_foursome -> p_side, '[]'::jsonb);
  -- 0209: a one-player team (its teammates play outside the app) only when the game is set up that way
  if jsonb_typeof(v_side_members) <> 'array' or jsonb_array_length(v_side_members) not between (case when v_game.scramble_team_size = 1 then 1 else 2 end) and 4 then
    raise exception 'A scramble team has 2 to 4 players';
  end if;
  if p_drive_key is not null and not (v_side_members ? p_drive_key) then
    raise exception 'That drive belongs to someone who isn''t on this team';
  end if;

  -- The same permission rules as alternate shot (save_alt_shot_side_score).
  select gp.tee_group into v_tee_group from public.game_players gp
   where gp.game_id = p_game and (v_side_members ? coalesce(gp.user_id::text, gp.id::text)) and gp.tee_group is not null
   order by gp.tee_group limit 1;
  if public.is_admin() then v_authorized := true;
  elsif v_game.created_by = auth.uid() then v_authorized := true;
  elsif public.is_game_club_admin(p_game) and (v_game.status = 'ended' or (v_tee_group = any (v_game.organizer_scoring_groups) and (v_game.organizer_scoring_holders ->> v_tee_group::text) = auth.uid()::text)) then
    v_authorized := true;   -- 0272: a club admin correcting an ended game, or keeping this group's score
  elsif v_game.marker_user_id = auth.uid() then v_authorized := true;
  elsif v_tee_group is not null and public.is_tee_group_marker(p_game, v_tee_group) then v_authorized := true;
  else
    v_authorized := exists (select 1 from public.game_players gp where gp.game_id = p_game and gp.user_id = auth.uid()
                             and (v_side_members ? coalesce(gp.user_id::text, gp.id::text)));
  end if;
  if not v_authorized then raise exception 'You are not allowed to score this scramble team'; end if;

  insert into public.game_alt_shot_scores (game_id, foursome_id, side, hole_index, strokes, drive_key, updated_at, updated_by)
  values (p_game, p_foursome_id, p_side, p_hole_index, p_strokes, p_drive_key, now(), auth.uid())
  on conflict (game_id, foursome_id, side, hole_index)
  do update set strokes = excluded.strokes, drive_key = excluded.drive_key, updated_at = excluded.updated_at, updated_by = excluded.updated_by;

  if p_strokes is not null then
    update public.games set alt_shot_scoring_started_at = coalesce(alt_shot_scoring_started_at, now()) where id = p_game;
  end if;
end $function$;

-- post the corrected rounds again; the organizer is told when somebody else did
CREATE OR REPLACE FUNCTION public.repost_game_rounds(p_game uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select id, created_by, status, name, code, group_id into g from games where id = p_game for update;
  if g.id is null then raise exception 'no such game' using errcode = 'P0002'; end if;
  if g.created_by is distinct from auth.uid() and not public.is_admin() and not public.is_game_club_admin(p_game) then raise exception 'only the organizer or an admin can re-post the rounds' using errcode = '42501'; end if;
  if g.status is distinct from 'ended' then raise exception 'the game is still being played — rounds are posted when it ends' using errcode = '55000'; end if;
  perform public.post_game_rounds_internal(p_game, false);
  update games set rounds_reposted_at = now() where id = p_game;
  if g.created_by is not null and g.created_by <> auth.uid() then
    insert into notifications (user_id, message, group_id, type, link, detail)
    values (g.created_by, public.person_label(auth.uid()) || ' corrected the scores of "' || coalesce(g.name, 'your game') || '" and posted its rounds again.', g.group_id, 'scores_corrected',
            case when g.code is not null then '/?game=' || g.code else '/?tab=games' end, 'Every change is in the game''s score history.');
  end if;
end $function$;

-- the score history
CREATE OR REPLACE FUNCTION public.admin_score_audit(p_game uuid)
 RETURNS TABLE(id bigint, hole_index integer, field text, old_value integer, new_value integer, player_name text, changed_by_name text, changed_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.id, a.hole_index, a.field, a.old_value, a.new_value, a.player_name,
         coalesce(pr.display_name, 'Unknown') as changed_by_name, a.changed_at
  from score_audit a
  left join profiles pr on pr.id = a.changed_by
  where a.game_id = p_game
    and (
      public.is_admin()
      or public.is_game_club_admin(p_game)   -- 0272
      or exists (select 1 from games g where g.id = p_game and g.created_by = auth.uid())
    )
  order by a.changed_at desc
  limit 1000;
$function$;

-- team scores in the score history: which team, which hole, from what to what, who
create or replace function public.audit_side_scores()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_old int := case when tg_op = 'UPDATE' then old.strokes end; v_name text; f jsonb; g record;
begin
  if new.strokes is not distinct from v_old then return null; end if;
  select foursomes, teams, game_type into g from games where id = new.game_id;
  select x into f from jsonb_array_elements(case when jsonb_typeof(g.foursomes) = 'array' then g.foursomes else '[]'::jsonb end) x where x ->> 'id' = new.foursome_id limit 1;
  -- the players' names say it in every game: a team's own name can change, and a Ryder Cup side is the same in every match
  select string_agg(split_part(coalesce(p.display_name, '?'), ' ', 1), ' & ' order by m.o) into v_name
    from jsonb_array_elements_text(case when jsonb_typeof(f -> new.side) = 'array' then f -> new.side else '[]'::jsonb end) with ordinality m(k, o)
    left join game_players p on p.game_id = new.game_id and (p.user_id::text = m.k or p.id::text = m.k);
  insert into score_audit (game_id, player_name, hole_index, field, old_value, new_value, changed_by) values (new.game_id, coalesce(v_name, 'Team'), new.hole_index, 'score', v_old, new.strokes, auth.uid());
  return null;
end $$;
revoke all on function public.audit_side_scores() from public, anon, authenticated;
drop trigger if exists trg_audit_side_scores on public.game_alt_shot_scores;
create trigger trg_audit_side_scores after insert or update on public.game_alt_shot_scores for each row execute function public.audit_side_scores();

select public.record_migration('0272_club_admins_fix_scores');
