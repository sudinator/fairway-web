-- 0265_cup_final_and_replace_player.sql
-- 212.199 (owner, Dec 27: "There isn't a clear way to know when a Ryder Cup has ended … in the list of Ryder Cups we don't
-- have a notification like the cup is now final"; and "Replace a player … only as long as the round hasn't started").
--   1. competitions.status = 'complete' existed since 0142 and nothing ever set it, so a finished Cup read as live and its
--      public link never expired. refresh_cup_status keeps it: complete when the schedule is LOCKED and every session's game
--      has ended (completed_at = the last game's end); active again when a game is reopened or the schedule is. Triggers on
--      games.status, competition_sessions and competitions.schedule_status call it.
--   2. announce_cup_final(cup, signature, final, updated): service role only — the claim and the members' notifications in one
--      transaction, once per result (as announce_game_recap, 0198). Cups already finished are marked complete here WITHOUT a
--      notification (final_signature 'past'; a later change to one records quietly the first time).
--   3. replace_game_player(game, player row, member): the game's organizer, before any score. The row keeps its team, group,
--      tee and place in every matchup; it takes the new player's name, own handicap and course handicap. In a Ryder Cup the new
--      player must be on the same team's roster. The tee time's sign-ups follow. The two of them and the players in their
--      match are told — not while the game is still a draft.
-- AUTHORIZATION: replace_game_player is SECURITY DEFINER (it writes two people's sign-ups and notifications) and checks
--   games.created_by = auth.uid(); the others are internal or service role only.
-- TESTS: ci/assert-cup-final.sql, ci/assert-replace-player.sql; the fresh-database chain.

alter table public.competitions add column if not exists final_signature text;
alter table public.competitions add column if not exists final_announced_at timestamptz;
comment on column public.competitions.final_signature is '0265: the result last told to the players ("past" = it had ended before 0265)';

create or replace function public.refresh_cup_status(p_cup uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_done boolean; v_at timestamptz;
begin
  if p_cup is null then return; end if;
  select c.schedule_status = 'locked' and count(s.id) > 0 and count(s.id) = count(g.id) filter (where g.status = 'ended'), max(g.ended_at)
    into v_done, v_at
    from public.competitions c
    left join public.competition_sessions s on s.competition_id = c.id
    left join public.games g on g.id = s.game_id
   where c.id = p_cup group by c.schedule_status;
  if v_done then
    update public.competitions set status = 'complete', completed_at = coalesce(v_at, now()), updated_at = now()
     where id = p_cup and (status <> 'complete' or completed_at is distinct from coalesce(v_at, completed_at));
  else
    update public.competitions set status = 'active', completed_at = null, updated_at = now() where id = p_cup and status = 'complete';
  end if;
end $$;
revoke all on function public.refresh_cup_status(uuid) from public, anon, authenticated;

create or replace function public.cup_status_follows() returns trigger
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if tg_table_name = 'games' then
    for v in select distinct s.competition_id from public.competition_sessions s where s.game_id = new.id loop perform public.refresh_cup_status(v); end loop;
  elsif tg_table_name = 'competitions' then
    perform public.refresh_cup_status(new.id);
  elsif tg_op = 'DELETE' then
    perform public.refresh_cup_status(old.competition_id);
  else
    perform public.refresh_cup_status(new.competition_id);
  end if;
  return null;
end $$;
revoke all on function public.cup_status_follows() from public, anon, authenticated;
drop trigger if exists cup_status_follows_game on public.games;
create trigger cup_status_follows_game after update of status on public.games
  for each row when (old.status is distinct from new.status) execute function public.cup_status_follows();
drop trigger if exists cup_status_follows_session on public.competition_sessions;
create trigger cup_status_follows_session after insert or delete or update of game_id, competition_id on public.competition_sessions
  for each row execute function public.cup_status_follows();
drop trigger if exists cup_status_follows_schedule on public.competitions;
create trigger cup_status_follows_schedule after update of schedule_status on public.competitions
  for each row when (old.schedule_status is distinct from new.schedule_status) execute function public.cup_status_follows();

create or replace function public.announce_cup_final(p_cup uuid, p_signature text, p_final jsonb, p_updated jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare c record; v_claim text; v_rows jsonb;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  select id, status, final_signature into c from public.competitions where id = p_cup for update;
  if not found then raise exception 'no such Cup' using errcode = 'P0002'; end if;
  if c.status is distinct from 'complete' then return 'not_final'; end if;
  if c.final_signature is not distinct from p_signature then return 'same'; end if;
  v_claim := case when c.final_signature is null then 'final' when c.final_signature = 'past' then 'recorded' else 'updated' end;
  update public.competitions set final_signature = p_signature, final_announced_at = case when v_claim = 'recorded' then final_announced_at else now() end where id = p_cup;
  v_rows := case v_claim when 'final' then p_final when 'updated' then p_updated end;
  if v_rows is not null and jsonb_typeof(v_rows) = 'array' then
    insert into public.notifications(user_id, group_id, type, message, link, detail)
    select x.user_id, x.group_id, x.type, x.message, x.link, x.detail
      from jsonb_to_recordset(v_rows) as x(user_id uuid, group_id uuid, type text, message text, link text, detail text);
  end if;
  return v_claim;
end $$;
revoke all on function public.announce_cup_final(uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.announce_cup_final(uuid, text, jsonb, jsonb) to service_role;

-- Cups that finished before this: complete from now on, told to nobody
do $$
declare v uuid;
begin
  for v in select id from public.competitions loop perform public.refresh_cup_status(v); end loop;
  update public.competitions set final_signature = 'past' where status = 'complete' and final_signature is null;
end $$;

-- 3 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.replace_game_player(p_game uuid, p_player uuid, p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); g record; o public.game_players%rowtype; m record; v_cup uuid; v_old text; v_new text := p_member::text;
  v_ch integer; v_tt record; v_order integer; v_time text; v_place text; r record; v_note jsonb;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select id, name, code, group_id, created_by, status, course_par, pairings, foursomes, flights, flight_mode, players_notified_at into g from public.games where id = p_game for update;
  if g.id is null then raise exception 'Game not found' using errcode = 'P0002'; end if;
  if g.created_by is distinct from v_uid then raise exception 'Only the organizer can replace a player' using errcode = '42501'; end if;
  if g.status = 'ended' then raise exception 'This game has ended. Reopen it before changing its players.' using errcode = '55000'; end if;
  if public.game_scoring_started(p_game) then raise exception 'The round has started, so a player can''t be replaced. Use No-show or Plays along instead.' using errcode = '55000'; end if;
  select * into o from public.game_players where id = p_player and game_id = p_game for update;
  if o.id is null then raise exception 'That player is no longer in this game' using errcode = 'P0002'; end if;
  if exists (select 1 from public.game_players where game_id = p_game and user_id = p_member) then raise exception 'That member is already in this game' using errcode = '23505'; end if;
  select p.id, coalesce(nullif(btrim(p.display_name), ''), 'Player') as display_name, p.handicap_index, gm.avatar_url into m
    from public.profiles p join public.group_members gm on gm.user_id = p.id and gm.group_id = g.group_id and gm.status = 'active' where p.id = p_member;
  if m.id is null then raise exception 'The new player must be an active member of this club' using errcode = '42501'; end if;
  select competition_id into v_cup from public.competition_sessions where game_id = p_game limit 1;
  if v_cup is null and o.user_id = v_uid then raise exception 'You organize this game, so you can''t be replaced in it' using errcode = '42501'; end if;
  if v_cup is not null and not exists (select 1 from public.competition_players cp where cp.competition_id = v_cup and cp.user_id = p_member and cp.team_key = o.team) then
    raise exception 'In a Ryder Cup the new player must be on the same team' using errcode = '42501'; end if;

  v_old := coalesce(o.user_id::text, o.id::text);
  v_ch := case when m.handicap_index is not null and o.slope is not null and o.rating is not null and g.course_par is not null
               then floor(m.handicap_index * o.slope / 113.0 + (o.rating - g.course_par) + 0.5)::integer end;   -- lib/golf courseHandicap (Math.round)
  update public.game_players set user_id = m.id, display_name = m.display_name, avatar_url = m.avatar_url, is_guest = false, guest_of = null,
         handicap_index = m.handicap_index, course_handicap = v_ch, course_handicap_source = 'derived', course_handicap_set_by = null, course_handicap_set_at = null,
         no_show = false, scored_by = null, is_marker = false,
         flight = case when o.flight is null then null else (select b ->> 'key' from jsonb_array_elements(case when jsonb_typeof(to_jsonb(g.flights)) = 'array' then to_jsonb(g.flights) else '[]' end) with ordinality x(b, n)
                    where m.handicap_index is not null and (jsonb_typeof(b -> 'hi') is distinct from 'number' or m.handicap_index <= (b ->> 'hi')::numeric) order by n limit 1) end
   where id = p_player;
  -- every matchup, side and first-tee choice that named the old player names the new one (ids are whole JSON strings)
  update public.games set
      pairings = case when pairings is null then null else replace(pairings::text, '"' || v_old || '"', '"' || v_new || '"')::jsonb end,
      foursomes = case when foursomes is null then null else replace(foursomes::text, '"' || v_old || '"', '"' || v_new || '"')::jsonb end
   where id = p_game;

  -- the tee time: the new player is in, in the old one's place in the order; the old one is out
  select t.id, t.invite_only, t.tee_off_times into v_tt from public.tee_times t where t.game_id = p_game and t.status <> 'cancelled' limit 1;
  if v_tt.id is not null then
    if v_tt.invite_only then insert into public.tee_time_invites(tee_time_id, user_id, invited_by) values (v_tt.id, m.id, v_uid) on conflict do nothing; end if;
    select signup_order into v_order from public.tee_time_rsvps where tee_time_id = v_tt.id and user_id = o.user_id;
    if o.user_id is not null then update public.tee_time_rsvps set choice = 'out', guest_names = '{}', responded_at = now() where tee_time_id = v_tt.id and user_id = o.user_id; end if;
    insert into public.tee_time_rsvps(tee_time_id, user_id, choice, signup_order, responded_at)
    values (v_tt.id, m.id, 'in', coalesce(v_order, (select coalesce(max(signup_order), 0) + 1 from public.tee_time_rsvps where tee_time_id = v_tt.id)), now())
    on conflict (tee_time_id, user_id) do update set choice = 'in', signup_order = excluded.signup_order, responded_at = now();
    v_time := nullif(btrim(v_tt.tee_off_times[o.tee_group]), '');
  end if;

  if g.players_notified_at is null then return; end if;   -- a draft: nobody has been told anything yet
  v_place := case when g.code is not null then '/?game=' || g.code else '/?tab=games' end;
  if m.id <> v_uid then
    v_note := public.game_added_note(p_game, p_player);
    insert into public.notifications(user_id, message, group_id, type, link, detail)
    values (m.id, format('You''re in "%s", taking %s''s place.', coalesce(g.name, 'a game'), o.display_name), g.group_id, 'game_added', v_place,
            concat_ws(' · ', nullif(public.game_setup_line(p_game, p_player), ''), v_time, v_note ->> 'detail'));
  end if;
  if o.user_id is not null and o.user_id <> v_uid then
    insert into public.notifications(user_id, message, group_id, type, link)
    values (o.user_id, format('%s has taken your place in "%s".', m.display_name, coalesce(g.name, 'a game')), g.group_id, 'game_added', v_place);
  end if;
  -- whoever is in a match with them, on either side
  for r in
    select distinct gp.user_id from public.game_players gp
     where gp.game_id = p_game and gp.user_id is not null and gp.user_id not in (m.id, v_uid) and (
       exists (select 1 from public.games x, jsonb_array_elements(coalesce(x.pairings, '[]'::jsonb)) pr where x.id = p_game and ((pr ->> 'a' = v_new and pr ->> 'b' = gp.user_id::text) or (pr ->> 'b' = v_new and pr ->> 'a' = gp.user_id::text)))
       or exists (select 1 from public.games x, jsonb_array_elements(case when jsonb_typeof(x.foursomes) = 'array' then x.foursomes else '[]'::jsonb end) f
                   where x.id = p_game and (coalesce(f -> 'a', '[]') || coalesce(f -> 'b', '[]')) ? v_new and (coalesce(f -> 'a', '[]') || coalesce(f -> 'b', '[]')) ? gp.user_id::text))
  loop
    insert into public.notifications(user_id, message, group_id, type, link)
    values (r.user_id, format('%s replaces %s in your match in "%s".', m.display_name, o.display_name, coalesce(g.name, 'a game')), g.group_id, 'game_added', v_place);
  end loop;
end $$;
revoke all on function public.replace_game_player(uuid, uuid, uuid) from public, anon;
grant execute on function public.replace_game_player(uuid, uuid, uuid) to authenticated;

select public.record_migration('0265_cup_final_and_replace_player');
