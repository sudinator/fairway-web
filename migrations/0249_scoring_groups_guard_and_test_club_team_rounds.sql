-- 0249_scoring_groups_guard_and_test_club_team_rounds.sql
-- 212.151 — follow-ups from the 212.150 review and the Season Wrapped dry run on production data (owner, Dec 13).
--   1. games.organizer_scoring_groups (which tee groups are taken over) is written only by organizer_take_group_scoring /
--      organizer_release_group_scoring. guard_scoring_holders now keeps BOTH columns unchanged on any other write — before,
--      an organizer could add or drop a held group with a direct API write, skipping the marker hand-over and the notices
--      (the app never did). A new game starts with none held.
--   2. claim_group_marker takes a KEY SHARE lock on the game row first (it waits for the take-over's FOR UPDATE), so "I'll keep score" racing a take-over waits and
--      is then refused (the group is held) — it could leave a stray marker inside a held group.
--   3. team_rounds_in_year (Season Wrapped and the club card's scramble / alternate-shot rounds) skips test clubs —
--      owner, Oct 29: "all stats in that club must be excluded like they don't exist". The app's own team-round reader
--      skips them too (lib/team-rounds).
-- AUTHORIZATION: unchanged — the same three functions with the same grants (CREATE OR REPLACE keeps them).
-- TESTS: ci/assert-scoring-takeover.sql (direct write to the held groups kept; claim after a take-over refused);
--        ci/assert-test-clubs.sql (a test club's scramble is not a team round).
begin;

-- 1
CREATE OR REPLACE FUNCTION public.guard_scoring_holders() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public'
AS $function$
begin
  if current_setting('bnn.scoring_holder', true) is not distinct from new.id::text then return new; end if;
  if tg_op = 'INSERT' then
    new.organizer_scoring_holders := '{}'::jsonb;
    new.organizer_scoring_groups := '{}';   -- 0249: a new game has no group taken over
  else
    new.organizer_scoring_holders := old.organizer_scoring_holders;
    new.organizer_scoring_groups := old.organizer_scoring_groups;   -- 0249
  end if;
  return new;
end $function$;
revoke all on function public.guard_scoring_holders() from public, anon, authenticated;

-- 2
CREATE OR REPLACE FUNCTION public.claim_group_marker(p_game uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare mine uuid; grp smallint;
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
  update game_players set is_marker = false where game_id = p_game and tee_group = grp;  -- one marker per group
  update game_players set is_marker = true  where id = mine;
end $function$;

-- 3
CREATE OR REPLACE FUNCTION public.team_rounds_in_year(p_year integer)
 RETURNS TABLE(user_id uuid, game_id uuid, group_id uuid, played_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select distinct gp.user_id, g.id, g.group_id, g.played_at::date
    from games g
    join game_players gp on gp.game_id = g.id and gp.user_id is not null and not coalesce(gp.no_show, false)
    cross join lateral jsonb_array_elements(coalesce(g.foursomes, '[]'::jsonb)) f
    cross join lateral (values ('a'), ('b')) s(side)
   where g.game_type in ('scramble', 'alt_shot') and g.status = 'ended'
     and not exists (select 1 from groups tg where tg.id = g.group_id and tg.is_test)   -- 0249: test clubs don't exist for stats
     and extract(year from g.played_at) = p_year
     and jsonb_typeof(f -> s.side) = 'array' and (f -> s.side) ? gp.user_id::text
     and greatest(
           (select count(*) from game_alt_shot_scores x
             where x.game_id = g.id and x.foursome_id = f ->> 'id' and x.side = s.side and x.strokes is not null and x.strokes > 0),
           -- older alternate-shot games: the side's scores on the player's own card
           case when not exists (select 1 from game_alt_shot_scores x where x.game_id = g.id and x.foursome_id = f ->> 'id' and x.side = s.side)
                then (select count(*) from jsonb_array_elements(case when jsonb_typeof(to_jsonb(gp.scores)) = 'array' then to_jsonb(gp.scores) else '[]'::jsonb end) e
                       where jsonb_typeof(e) = 'number' and (e::text)::numeric > 0)
                else 0 end
         ) >= 9
$function$;

select public.record_migration('0249_scoring_groups_guard_and_test_club_team_rounds');
commit;
