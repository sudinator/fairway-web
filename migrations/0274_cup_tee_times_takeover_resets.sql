-- 0274_cup_tee_times_takeover_resets.sql
-- 212.217 (owner, Dec 31, 2026).
--   1. A Ryder Cup tee time is for the Cup's players only: no guests ("since the Ryder Cup doesnt allow guests"). A guest took a spot and could put a
--      player on the waitlist, but was never in the Cup's game. It holds for a tee time marked for a Cup and for one a Cup session uses.
--   2. A club tee time picked for a Cup session becomes that Cup's tee time, as when it is edited (0258). It stayed open to the whole club. Members who aren't in the
--      Cup, and all guests, come off, as 0258 did without a word; now each member taken off is told. The app asks first and names them.
--   3. Somebody in the group takes over the scoring: the one who kept it is told, as when the organizer does it (0248).
--   4. A reset is in the score history (scramble and alternate shot had nothing at all; the others only a row per hole).
-- AUTHORIZATION: every function keeps its own checks. Whoever may set up the Cup's sessions can make a club tee time the Cup's by picking it (asked for by the owner).
--   everyone_scores_own is claim + release, which any member of the group could already do, without telling the scorer that somebody "took over".
-- OLD APP: signatures are the same. An older app that adds a guest to a Cup tee time is told why it can't.
-- TESTS: ci/assert-cup-tee-times-takeover-resets.sql

create or replace function public.is_cup_tee_time(p_tee uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tee_times t where t.id = p_tee and t.competition_id is not null) or exists (select 1 from competition_sessions s where s.tee_time_id = p_tee)
$$;
revoke all on function public.is_cup_tee_time(uuid) from public, anon, authenticated;

-- no new guests. Guests already there can stay or come off, so an organizer's change to that sign-up still goes through
create or replace function public.guard_cup_tee_time_guests()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_had text[];
begin
  -- an answer saved again (insert … on conflict) runs this as an insert first: look at what the member has now
  select r.guest_names into v_had from tee_time_rsvps r where r.tee_time_id = new.tee_time_id and r.user_id = new.user_id;
  if cardinality(coalesce(new.guest_names, '{}')) > coalesce(cardinality(v_had), 0) and public.is_cup_tee_time(new.tee_time_id) then
    raise exception 'Ryder Cup tee time: players only, no guests.' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.guard_cup_tee_time_guests() from public, anon, authenticated;
drop trigger if exists cup_tee_time_guests on public.tee_time_rsvps;
create trigger cup_tee_time_guests before insert or update of guest_names, tee_time_id on public.tee_time_rsvps for each row execute function public.guard_cup_tee_time_guests();

-- a club tee time becomes a Cup one
CREATE OR REPLACE FUNCTION public.guard_tee_time_competition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.competition_id is not null and not exists (select 1 from public.competitions c where c.id = new.competition_id and c.group_id = new.group_id) then
    raise exception 'A tee time for a Ryder Cup must belong to that Cup''s club';
  end if;
  if tg_op = 'UPDATE' and old.competition_id is distinct from new.competition_id then
    if new.competition_id is not null and exists (select 1 from public.competition_sessions s where s.tee_time_id = new.id and s.competition_id <> new.competition_id) then
      raise exception 'This tee time is a session of another Ryder Cup';
    end if;
    if new.competition_id is not null then
      -- 0274: whoever comes off is told (not somebody who had already said Out, nor the one making the change)
      insert into public.notifications (user_id, message, group_id, type, link)
      select r.user_id, 'Tee time #' || coalesce(new.seq::text, '') || coalesce(' at ' || nullif(new.course, ''), '') || ', ' || to_char(new.play_date, 'Dy Mon FMDD') || ', is now for the players in '
             || (select c.name from public.competitions c where c.id = new.competition_id) || ' only, so you''re no longer signed up.', new.group_id, 'tee_change', '/?tab=games'
        from public.tee_time_rsvps r
       where r.tee_time_id = new.id and r.user_id is not null and r.choice in ('in', 'maybe') and r.user_id is distinct from auth.uid()
         and not exists (select 1 from public.competition_players cp where cp.competition_id = new.competition_id and cp.user_id = r.user_id);
      delete from public.tee_time_rsvps r where r.tee_time_id = new.id
        and not exists (select 1 from public.competition_players cp where cp.competition_id = new.competition_id and cp.user_id = r.user_id);
      insert into public.notifications (user_id, message, group_id, type, link)
      select r.user_id, 'Tee time #' || coalesce(new.seq::text, '') || coalesce(' at ' || nullif(new.course, ''), '') || ', ' || to_char(new.play_date, 'Dy Mon FMDD') || ', is now a Ryder Cup tee time: players only, so '
             || array_to_string(r.guest_names, ' and ') || case when cardinality(r.guest_names) = 1 then ' is' else ' are' end || ' no longer signed up. You still are.', new.group_id, 'tee_change', '/?tt=' || new.id::text
        from public.tee_time_rsvps r where r.tee_time_id = new.id and r.choice in ('in', 'maybe') and cardinality(coalesce(r.guest_names, '{}')) > 0 and r.user_id is distinct from auth.uid();
      update public.tee_time_rsvps r set guest_names = '{}' where r.tee_time_id = new.id and cardinality(coalesce(r.guest_names, '{}')) > 0;
      if new.captain_user_id is not null and not exists (select 1 from public.competition_players cp where cp.competition_id = new.competition_id and cp.user_id = new.captain_user_id) then new.captain_user_id := null; end if;
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.guard_session_tee_time()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_group uuid; v_tt public.tee_times%rowtype;
begin
  if new.tee_time_id is null then return new; end if;
  select group_id into v_group from public.competitions where id = new.competition_id;
  select * into v_tt from public.tee_times where id = new.tee_time_id;
  if v_tt.id is null then raise exception 'Tee time not found'; end if;
  if v_tt.group_id is distinct from v_group then raise exception 'A Cup session''s tee time must belong to the same club'; end if;
  if v_tt.competition_id is not null and v_tt.competition_id <> new.competition_id then raise exception 'That tee time is for another Ryder Cup'; end if;
  -- 0274: it becomes the Cup's own; one picked before 0274 when its session is next saved, unless it has a game already.
  -- (an invite-only one opens to the whole roster: the sign-ups are the session's field)
  if v_tt.competition_id is null and (tg_op = 'INSERT' or old.tee_time_id is distinct from new.tee_time_id or new.game_id is null) then
    update public.tee_times set competition_id = new.competition_id, invite_only = false, updated_at = now() where id = v_tt.id;
  end if;
  return new;
end $function$;

-- somebody in the group takes over
CREATE OR REPLACE FUNCTION public.claim_group_marker(p_game uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare mine uuid; grp smallint; v_me text;
begin
  -- 0249: wait for any take-over / hand-back in progress on this game (they lock the game row FOR UPDATE), then read the
  -- held groups as they now stand — a claim racing a take-over is refused cleanly instead of leaving a stray marker.
  -- KEY SHARE, not UPDATE (review): it waits for a take-over but not for the plain UPDATE a score save's trigger makes to
  -- games.last_score_change_at, so a claim and a score save can't deadlock (row order game_players → games).
  perform 1 from games where id = p_game for key share;
  select id, tee_group into mine, grp from game_players
   where game_id = p_game and user_id = auth.uid();
  if mine is null then raise exception 'you are not in this game'; end if;
  if grp  is null then raise exception 'you are not in a tee group yet'; end if;
  -- 0226 (owner, Oct 27): while the organizer keeps this group's score, nobody in it can take the card back — the
  -- organizer hands it back first (organizer_release_group_scoring); then anyone in the group may claim it
  if exists (select 1 from games g where g.id = p_game and grp = any(g.organizer_scoring_groups)
              and coalesce((g.organizer_scoring_holders ->> grp::text)::uuid, g.created_by) is distinct from auth.uid()) then   -- 0248: the holder
    raise exception 'Someone else is keeping score for your group right now. They''ll hand it back when they''re done.' using errcode = '55000';
  end if;
  -- 0274: whoever kept it is told; there is no permission to ask for, his phone may be off or without a signal
  v_me := public.person_label(auth.uid());
  insert into notifications (user_id, message, group_id, type, link, detail)
  select p.user_id, v_me || ' took over scoring for Group ' || grp || ' in "' || coalesce(g.name, 'the game') || '".', g.group_id, 'scoring_taken_over',
         case when g.code is not null then '/?game=' || g.code else '/?tab=games' end, v_me || '''s card counts now. Scores your phone hadn''t sent aren''t added. You can still enter your own stats.'
    from game_players p join games g on g.id = p.game_id
   where p.game_id = p_game and p.tee_group = grp and p.is_marker and p.user_id is not null and p.user_id <> auth.uid() and coalesce(current_setting('bnn.scores_own', true), '') = '';
  update game_players set is_marker = false where game_id = p_game and tee_group = grp;  -- one marker per group
  update game_players set is_marker = true  where id = mine;
end $function$;

-- a game without groups: the same
create or replace function public.claim_marker(p_game_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g record; v_me text;
begin
  select id, name, code, group_id, marker_user_id into g from games
   where id = p_game_id and exists (select 1 from group_members gm where gm.group_id = games.group_id and gm.user_id = auth.uid());
  if g.id is null then return; end if;
  if g.marker_user_id is not null and g.marker_user_id <> auth.uid() and coalesce(current_setting('bnn.scores_own', true), '') = '' then
    v_me := public.person_label(auth.uid());
    insert into notifications (user_id, message, group_id, type, link, detail)
    values (g.marker_user_id, v_me || ' took over scoring in "' || coalesce(g.name, 'the game') || '".', g.group_id, 'scoring_taken_over',
            case when g.code is not null then '/?game=' || g.code else '/?tab=games' end, v_me || '''s card counts now. Scores your phone hadn''t sent aren''t added. You can still enter your own stats.');
  end if;
  update games set marker_user_id = auth.uid() where id = p_game_id;
end $$;

-- "Everyone scores their own": the card is handed back to each player. One request, so it can't stop half way
create or replace function public.everyone_scores_own(p_game uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode = '42501'; end if;
  perform set_config('bnn.scores_own', '1', true);
  if exists (select 1 from games where id = p_game and marker_user_id is not null) then
    perform public.claim_marker(p_game); perform public.release_marker(p_game);
  end if;
  if exists (select 1 from game_players me join game_players m on m.game_id = me.game_id and m.tee_group = me.tee_group and m.is_marker where me.game_id = p_game and me.user_id = auth.uid()) then
    perform public.claim_group_marker(p_game); perform public.release_group_marker(p_game);
  end if;
  perform set_config('bnn.scores_own', '', true);
end $$;
revoke all on function public.everyone_scores_own(uuid) from public, anon;
grant execute on function public.everyone_scores_own(uuid) to authenticated, service_role;

-- resets
CREATE OR REPLACE FUNCTION public.reset_game_scores(p_game uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_previous text:=coalesce(current_setting('bnn.game_score_context',true),'');
begin
  if not exists (
    select 1
      from public.games g
     where g.id = p_game
       and g.created_by = auth.uid()
  ) then
    raise exception 'Only the game organizer can reset scores';
  end if;


  -- Existing per-player scoring/stat state.
  perform public.assert_primary_scoring_device();
  perform pg_advisory_xact_lock(hashtextextended(p_game::text,163));
  perform set_config('bnn.game_score_context',
    (select jsonb_build_object('game',id,'version',scoring_version+1,'reset',true)::text from public.games where id=p_game),true);
  update public.games set scoring_version=scoring_version+1 where id=p_game;

  -- 0274: one line in the score history, when there was anything to reset
  if exists (select 1 from public.game_alt_shot_scores where game_id = p_game and strokes is not null)
     or exists (select 1 from public.game_players where game_id = p_game and jsonb_path_exists(coalesce(scores, '[]'::jsonb), '$[*] ? (@ > 0)')) then
    insert into public.score_audit (game_id, field, changed_by) values (p_game, 'reset', auth.uid());
  end if;

  update public.game_players
     set scores       = '[]'::jsonb,
         putts        = '[]'::jsonb,
         fairways     = '[]'::jsonb,
         penalties    = '[]'::jsonb,
         sand         = '[]'::jsonb,
         clock_start  = null,
         clock_end    = null,
         group_locked = false,
         no_show      = false
   where game_id = p_game;


  -- Canonical Alternate Shot scoring state.
  delete from public.game_alt_shot_scores
   where game_id = p_game;


  -- Reopen an ended game and stamp the reset. Clearing
  -- alt_shot_scoring_started_at allows a truly reset Alternate Shot game to
  -- return to its pre-scoring setup state.
  update public.games
     set status =
           case
             when status = 'ended' then 'active'
             else status
           end,
         scores_reset_at = now(),
         alt_shot_scoring_started_at = null
   where id = p_game;
  perform set_config('bnn.game_score_context',v_previous,true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_reset_game(p_game uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_previous text:=coalesce(current_setting('bnn.game_score_context',true),'');
begin
  if not public.is_admin() then
    return;
  end if;


  perform public.assert_primary_scoring_device();
  perform pg_advisory_xact_lock(hashtextextended(p_game::text,163));
  perform set_config('bnn.game_score_context',
    (select jsonb_build_object('game',id,'version',scoring_version+1,'reset',true)::text from public.games where id=p_game),true);
  update public.games set scoring_version=scoring_version+1 where id=p_game;

  -- 0274: one line in the score history, when there was anything to reset
  if exists (select 1 from public.game_alt_shot_scores where game_id = p_game and strokes is not null)
     or exists (select 1 from public.game_players where game_id = p_game and jsonb_path_exists(coalesce(scores, '[]'::jsonb), '$[*] ? (@ > 0)')) then
    insert into public.score_audit (game_id, field, changed_by) values (p_game, 'reset', auth.uid());
  end if;

  update public.game_players
     set scores       = '[]'::jsonb,
         putts        = '[]'::jsonb,
         fairways     = '[]'::jsonb,
         penalties    = '[]'::jsonb,
         sand         = '[]'::jsonb,
         clock_start  = null,
         clock_end    = null,
         group_locked = false,
         no_show      = false
   where game_id = p_game;


  delete from public.game_alt_shot_scores
   where game_id = p_game;


  update public.games
     set status =
           case
             when status = 'ended' then 'active'
             else status
           end,
         scores_reset_at = now(),
         alt_shot_scoring_started_at = null
   where id = p_game;
  perform set_config('bnn.game_score_context',v_previous,true);
end;
$function$;

select public.record_migration('0274_cup_tee_times_takeover_resets');
