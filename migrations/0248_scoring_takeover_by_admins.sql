-- 0248_scoring_takeover_by_admins.sql
-- 212.150 (owner, Dec 13 — production game 155630: group 2's marker keyed every putt as a penalty, and the organizer had
-- no in-app way to fix a LIVE game's card short of taking over): "the organizer should be able to modify anyone's
-- scores before the game has ended" — one person scores at a time, so the organizer (and system admins: owner, "yes
-- system admins too") take over the group's scoring, fix it, and hand it back.
--   1. games.organizer_scoring_holders jsonb — who holds each taken-over group ({"2": user id}); a group taken over before
--      0248 has no entry and is the organizer's, as before. Written only by the two functions below (guard_scoring_holders
--      keeps it unchanged on any other write, so an organizer can't name a holder directly).
--   2. organizer_take_group_scoring: the organizer OR a system admin; takes over from whoever holds it (the group's marker,
--      or the organizer/admin holding it), who is told; records the holder.
--   3. organizer_release_group_scoring: the organizer, the holder or a system admin; the group's players are told by name.
--   4. guard_score_owner: a held group's scores belong to its holder. claim_group_marker: nobody claims a held group but its
--      holder.
--   5. RLS: "scoring_holder_can_update" — the holder may update the group's rows (an admin who isn't the organizer had no
--      update rule). Every other rule, guard and the primary-device check still apply.
-- AUTHORIZATION: +1 policy on game_players (update, holder only). The take/release functions keep their grants; their
-- bodies decide (organizer/admin/holder). guard_scoring_holders is INVOKER, revoked.
-- TESTS: ci/assert-scoring-takeover.sql; the fresh-database chain.
begin;

-- 1
alter table public.games add column if not exists organizer_scoring_holders jsonb not null default '{}'::jsonb;

create or replace function public.guard_scoring_holders() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if current_setting('bnn.scoring_holder', true) is not distinct from new.id::text then return new; end if;
  if tg_op = 'INSERT' then new.organizer_scoring_holders := '{}'::jsonb;
  else new.organizer_scoring_holders := old.organizer_scoring_holders; end if;
  return new;
end $$;
revoke all on function public.guard_scoring_holders() from public, anon, authenticated;
drop trigger if exists guard_scoring_holders on public.games;
create trigger guard_scoring_holders before insert or update on public.games
  for each row execute function public.guard_scoring_holders();

-- 2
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
  -- 0248: the organizer, or a system admin
  if g.created_by is distinct from auth.uid() and not public.is_admin() then raise exception 'only the organizer or an admin can take over a group''s scoring' using errcode = '42501'; end if;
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

-- 3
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
  -- 0248: the organizer, whoever holds the group, or a system admin
  if g.created_by is distinct from auth.uid() and (g.organizer_scoring_holders ->> p_group::text) is distinct from auth.uid()::text and not public.is_admin() then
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

-- 4
CREATE OR REPLACE FUNCTION public.guard_score_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record; v_owner uuid; v_who text; v_ok boolean;
begin
  if (old.scores, old.clock_start, old.clock_end) is not distinct from (new.scores, new.clock_start, new.clock_end) then return new; end if;
  if public.setup_lock_exempt() then return new; end if;
  select created_by, status, game_type, marker_user_id, organizer_scoring_groups, organizer_scoring_holders into g from games where id = new.game_id;
  if g.created_by is null or g.status = 'ended' or g.game_type in ('alt_shot', 'scramble') then return new; end if;
  if new.tee_group is not null and new.tee_group = any(g.organizer_scoring_groups) then
    -- 0248: whoever took it over — the organizer or a system admin
    v_owner := coalesce((g.organizer_scoring_holders ->> new.tee_group::text)::uuid, g.created_by);
    v_who := case when v_owner = g.created_by then 'The organizer' else public.person_label(v_owner) end || ' is keeping score for this group';
  else
    if new.tee_group is not null then
      select gp.user_id into v_owner from game_players gp
       where gp.game_id = new.game_id and gp.tee_group = new.tee_group and gp.is_marker and gp.user_id is not null limit 1;
    end if;
    if v_owner is not null then v_who := public.person_label(v_owner) || ' is keeping score for this group';
    elsif g.marker_user_id is not null then v_owner := g.marker_user_id; v_who := public.person_label(v_owner) || ' is keeping score for the game';
    end if;
  end if;
  if v_owner is not null then
    if auth.uid() = v_owner then return new; end if;
    raise exception '% — only they can change its scores. You can still enter your own stats%',
      v_who, case when auth.uid() = g.created_by then '; to change scores, take over the group''s scoring first.' else '.' end
      using errcode = '42501';
  end if;
  -- no scorer: your own card (a guest's: the players in the guest's group), or the organizer
  if auth.uid() = g.created_by then return new; end if;
  if new.user_id is not null then v_ok := new.user_id = auth.uid();
  else v_ok := public.plays_with_guest(new.game_id, new.tee_group);
  end if;
  if not v_ok then raise exception 'You can only enter your own scores here.' using errcode = '42501'; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.claim_group_marker(p_game uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare mine uuid; grp smallint;
begin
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

-- 5
drop policy if exists scoring_holder_can_update on public.game_players;
create policy scoring_holder_can_update on public.game_players for update to authenticated
  using (exists (select 1 from public.games g where g.id = game_players.game_id and game_players.tee_group is not null and g.status is distinct from 'ended'
                 and game_players.tee_group = any(g.organizer_scoring_groups)
                 and coalesce((g.organizer_scoring_holders ->> game_players.tee_group::text)::uuid, g.created_by) = auth.uid()))
  with check (exists (select 1 from public.games g where g.id = game_players.game_id and game_players.tee_group is not null and g.status is distinct from 'ended'
                 and game_players.tee_group = any(g.organizer_scoring_groups)
                 and coalesce((g.organizer_scoring_holders ->> game_players.tee_group::text)::uuid, g.created_by) = auth.uid()));

select public.record_migration('0248_scoring_takeover_by_admins');
commit;
