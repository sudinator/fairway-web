-- 0266_matchups_decide_matches.sql
-- 212.200 (owner, Dec 28: "the workflow created 9 matches, but expected 6 and it wouldn't let me start the game even though
-- everything was right"; "I also want the ability to remove match ups"). A session's match count is no longer typed: it comes
-- from the field when the session is added, then from the matchups, then from the game.
--   1. competition_session_pairings.row_count: how many matchups the captains keep (null = as many as the field makes).
--      remove_session_match takes one away (the rows after it move up); set_session_match_rows puts one back (Undo).
--   2. The count follows the pairings while the session has no game: row_count, or more if more are filled (x3 for a trifecta);
--      once both captains confirm, what they filled.
--   3. set_session_actual_matches may RAISE the count while the Cup schedule is locked, until the session's game has a score
--      (was: down only). Every change is still logged with who, when, why, old and new.
--   4. A session whose game is deleted gets back the count it had before that game.
-- AUTHORIZATION: remove_session_match — the Cup organizer or a club admin; a side's captain only for a matchup the other side
--   has not filled. set_session_match_rows — a captain or the organizer. Both refuse once the session has a game. SECURITY
--   DEFINER, granted to authenticated. The trigger functions have no grants. No table, policy or grant changes otherwise.
-- TESTS: ci/assert-matchups-decide.sql; ci/assert-plays-along.sql; ci/assert-uneven-colosseum.sql; lib/cup-e2e.tsx.

alter table public.competition_session_pairings add column if not exists row_count integer;
alter table public.competition_session_pairings drop constraint if exists competition_session_pairings_row_count_chk;
alter table public.competition_session_pairings add constraint competition_session_pairings_row_count_chk check (row_count is null or row_count between 1 and 50);
alter table public.competition_sessions add column if not exists matches_before_game integer;
comment on column public.competition_sessions.matches_before_game is '0266: the match count before its game changed it; put back if the game is deleted';

-- 1. the locked schedule: only bnn.adjust_matches (set inside the functions below) gets a count past it, now in both directions
CREATE OR REPLACE FUNCTION public.guard_locked_competition_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_comp uuid := case when tg_op = 'DELETE' then old.competition_id else new.competition_id end;
  v_locked boolean;
begin
  select schedule_status = 'locked' into v_locked from public.competitions where id = v_comp;
  if not coalesce(v_locked, false) then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'INSERT' or tg_op = 'DELETE' then
    raise exception 'The Cup schedule is locked. Reopen it with a reason before changing sessions';
  end if;
  if old.competition_id is distinct from new.competition_id
     or old.name is distinct from new.name
     or old.format is distinct from new.format
     or old.session_order is distinct from new.session_order
     or old.play_date is distinct from new.play_date
     or old.points_per_match is distinct from new.points_per_match
     -- 0266: the count follows the matchups and the game (logged by the functions that change it); a plain edit stays refused
     or (old.planned_match_count is distinct from new.planned_match_count
         and coalesce(current_setting('bnn.adjust_matches', true), '') <> 'on')
     or (old.matches_before_game is distinct from new.matches_before_game and coalesce(current_setting('bnn.adjust_matches', true), '') <> 'on')
     or old.tee_time_id is distinct from new.tee_time_id then
    raise exception 'The Cup schedule is locked. Reopen it with a reason before changing session scoring';
  end if;
  -- Linking the already-planned row to its game remains allowed while locked.
  return new;
end;
$function$;

-- 2. the one writer of a changed count
create or replace function public.apply_session_matches(p_session uuid, p_count integer, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select cs.id, cs.competition_id, cs.game_id, cs.planned_match_count, c.schedule_revision into s
    from competition_sessions cs join competitions c on c.id = cs.competition_id where cs.id = p_session;
  if s.id is null or p_count is null or p_count < 1 or p_count > 100 or p_count = s.planned_match_count then return; end if;
  perform set_config('bnn.adjust_matches', 'on', true);
  update competition_sessions set planned_match_count = p_count,
         matches_before_game = case when s.game_id is not null then coalesce(matches_before_game, s.planned_match_count) end
   where id = p_session;
  perform set_config('bnn.adjust_matches', 'off', true);
  insert into competition_schedule_events(competition_id, revision, action, reason, actor_id, session_id, old_count, new_count)
  values (s.competition_id, coalesce(s.schedule_revision, 0), 'matches_adjusted', p_reason, auth.uid(), p_session, s.planned_match_count, p_count);
end $$;
revoke all on function public.apply_session_matches(uuid, integer, text) from public, anon, authenticated;

create or replace function public.set_session_actual_matches(p_session uuid, p_count integer, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s record; v_reason text := nullif(btrim(p_reason), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select cs.*, c.schedule_status into s
    from competition_sessions cs join competitions c on c.id = cs.competition_id where cs.id = p_session;
  if s.id is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if not (public.can_manage_competition(s.competition_id, auth.uid())
          or (s.game_id is not null and exists (select 1 from games g where g.id = s.game_id and g.created_by = auth.uid()))) then
    raise exception 'Only the Cup organizer, a club admin or the game''s organizer can change a session''s matches' using errcode = '42501';
  end if;
  -- 0262: a final session (its game complete) keeps its count
  if s.game_id is not null and public.session_game_complete(s.game_id) then
    raise exception 'This session''s game is complete, so the session is final' using errcode = '55000';
  end if;
  if p_count is null or p_count < 1 or p_count > 100 then raise exception 'Planned matches must be 1 to 100' using errcode = '22023'; end if;
  if v_reason is null then raise exception 'Say why the session''s matches changed' using errcode = '22023'; end if;
  -- 0266: with the schedule locked, more matches only until this session's first score; fewer at any time before it is final
  if s.schedule_status = 'locked' and p_count > s.planned_match_count and s.game_id is not null and public.game_scoring_started(s.game_id) then
    raise exception 'This session has scores and the Cup schedule is locked, so matches can''t be added' using errcode = '55000';
  end if;
  perform public.apply_session_matches(p_session, p_count, v_reason);
end $$;
revoke all on function public.set_session_actual_matches(uuid, integer, text) from public, anon;
grant execute on function public.set_session_actual_matches(uuid, integer, text) to authenticated;

-- 3. the count follows the matchups while there is no game
create or replace function public.session_matches_follow_pairings() returns trigger
language plpgsql security definer set search_path = public as $$
declare s record; v_full integer; v_rows integer; v_each integer;
begin
  select id, format, game_id, planned_match_count into s from public.competition_sessions where id = new.session_id;
  if s.id is null or s.game_id is not null or s.format = 'colosseum' then return null; end if;
  v_each := case when s.format = 'trifecta' then 3 else 1 end;
  select count(*) into v_full from jsonb_array_elements(coalesce(new.matches, '[]'::jsonb)) m
   where jsonb_array_length(coalesce(m -> 'a', '[]'::jsonb)) > 0 and jsonb_array_length(coalesce(m -> 'b', '[]'::jsonb)) > 0;
  -- half-filled captains' picks never lower the count: only a removed matchup does
  v_rows := case when new.row_count is not null then greatest(new.row_count, v_full)
                 when new.a_confirmed_at is not null and new.b_confirmed_at is not null and v_full > 0 then v_full   -- both captains have confirmed: this is the session
                 when v_full * v_each > s.planned_match_count then v_full end;
  if v_rows is not null then perform public.apply_session_matches(s.id, v_rows * v_each, 'Matchups changed'); end if;
  return null;
end $$;
revoke all on function public.session_matches_follow_pairings() from public, anon, authenticated;
drop trigger if exists session_matches_follow_pairings on public.competition_session_pairings;
create trigger session_matches_follow_pairings after insert or update of matches, row_count, a_confirmed_at, b_confirmed_at on public.competition_session_pairings
  for each row execute function public.session_matches_follow_pairings();

create or replace function public.remove_session_match(p_session uuid, p_n integer, p_rows integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s public.competition_sessions%rowtype; v_cur jsonb; v_row jsonb; v_next jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into s from public.competition_sessions where id = p_session;
  if s.id is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if s.game_id is not null then raise exception 'This session''s game is set up — change the groups in Manage Game' using errcode = '42501'; end if;
  select coalesce(matches, '[]'::jsonb) into v_cur from public.competition_session_pairings where session_id = p_session for update;
  v_cur := coalesce(v_cur, '[]'::jsonb);
  select m into v_row from jsonb_array_elements(v_cur) m where (m ->> 'n')::int = p_n limit 1;
  if not (public.can_manage_competition(s.competition_id, v_uid)
          or (public.is_cup_captain(s.competition_id, 'A', v_uid) and jsonb_array_length(coalesce(v_row -> 'b', '[]'::jsonb)) = 0)
          or (public.is_cup_captain(s.competition_id, 'B', v_uid) and jsonb_array_length(coalesce(v_row -> 'a', '[]'::jsonb)) = 0)) then
    raise exception 'Only the Cup organizer can remove a matchup both captains have filled' using errcode = '42501';
  end if;
  if s.format = 'colosseum' then raise exception 'A Colosseum has no matchups to remove' using errcode = '22023'; end if;
  if p_n is null or p_rows is null or p_n < 1 or p_n > p_rows or p_rows > 50 then raise exception 'Match number out of range' using errcode = '22023'; end if;
  if p_rows < 2 then raise exception 'A session needs at least one matchup. Delete the session instead' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(case when (m ->> 'n')::int > p_n then jsonb_set(m, '{n}', to_jsonb((m ->> 'n')::int - 1)) else m end order by (m ->> 'n')::int), '[]'::jsonb)
    into v_next from jsonb_array_elements(v_cur) m where (m ->> 'n')::int <> p_n;
  insert into public.competition_session_pairings(session_id, matches, row_count, updated_by, updated_at) values (p_session, v_next, p_rows - 1, v_uid, now())
    on conflict (session_id) do update set matches = excluded.matches, row_count = excluded.row_count, updated_by = excluded.updated_by, updated_at = now(),
      a_confirmed_at = null, b_confirmed_at = null;
end $$;
revoke all on function public.remove_session_match(uuid, integer, integer) from public, anon;
grant execute on function public.remove_session_match(uuid, integer, integer) to authenticated;

create or replace function public.set_session_match_rows(p_session uuid, p_rows integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s public.competition_sessions%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into s from public.competition_sessions where id = p_session;
  if s.id is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if s.game_id is not null then raise exception 'This session''s game is set up — change the groups in Manage Game' using errcode = '42501'; end if;
  if not (public.can_manage_competition(s.competition_id, v_uid) or public.is_cup_captain(s.competition_id, 'A', v_uid) or public.is_cup_captain(s.competition_id, 'B', v_uid)) then
    raise exception 'Only a captain or the Cup organizer can change the matchups' using errcode = '42501';
  end if;
  if s.format = 'colosseum' then raise exception 'A Colosseum has no matchups' using errcode = '22023'; end if;
  if p_rows is null or p_rows < 1 or p_rows > 50 then raise exception 'Matchups must be 1 to 50' using errcode = '22023'; end if;
  insert into public.competition_session_pairings(session_id, row_count, updated_by, updated_at) values (p_session, p_rows, v_uid, now())
    on conflict (session_id) do update set row_count = excluded.row_count, updated_by = excluded.updated_by, updated_at = now(), a_confirmed_at = null, b_confirmed_at = null;
end $$;
revoke all on function public.set_session_match_rows(uuid, integer) from public, anon;
grant execute on function public.set_session_match_rows(uuid, integer) to authenticated;

-- 4. a session whose game goes away gets its own count back (named to run before the schedule and final-session guards)
create or replace function public.session_count_after_game_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.matches_before_game is not null then
    perform set_config('bnn.adjust_matches', 'on', true);   -- this row only; the trigger below turns it off again
    new.planned_match_count := new.matches_before_game; new.matches_before_game := null;
  end if;
  return new;
end $$;
revoke all on function public.session_count_after_game_deleted() from public, anon, authenticated;
drop trigger if exists a0_session_count_after_game_deleted on public.competition_sessions;
create trigger a0_session_count_after_game_deleted before update of game_id on public.competition_sessions
  for each row when (old.game_id is not null and new.game_id is null) execute function public.session_count_after_game_deleted();
create or replace function public.session_count_adjusted_off() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform set_config('bnn.adjust_matches', 'off', true); return null; end $$;
revoke all on function public.session_count_adjusted_off() from public, anon, authenticated;
drop trigger if exists z9_session_count_adjusted_off on public.competition_sessions;
create trigger z9_session_count_adjusted_off after update of game_id on public.competition_sessions
  for each row when (old.game_id is not null and new.game_id is null) execute function public.session_count_adjusted_off();

select public.record_migration('0266_matchups_decide_matches');
