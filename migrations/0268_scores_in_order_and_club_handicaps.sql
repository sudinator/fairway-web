-- 0268_scores_in_order_and_club_handicaps.sql
-- 212.209 (owner, Dec 30).
--   1. "A Scramble score correction can be undone by an earlier save." Every save of a score now carries a number that only goes
--      up (the phone sends it in x-bnn-save-seq). score_save_is_late() remembers the newest number per card, team hole or round;
--      an older save that arrives late changes nothing. Compared only within one scoring device: when another phone takes over,
--      its saves count from the first one. No number (an app that hasn't updated yet) = accepted, as before.
--   2. Club admins may change a member's club handicap (owner: "not the organizer, but the club admin yes"): a function that
--      changes that one number and nothing else, tells the member, and writes the activity log. The profiles policy stays as it is.
--   3. game_players.handicap_set_for_game: this handicap was typed for this game on purpose, so "Refresh handicaps from the
--      club" lists it apart, unticked, instead of calling it out of date.
-- AUTHORIZATION: score_save_marks has no grants and row security on. score_save_is_late writes only the caller's own marks.
--   set_member_handicap: an active admin of that club, or a system admin; the member must be active in that club. The score
--   functions keep their signatures, checks and grants.
-- TESTS: ci/assert-scores-in-order.sql; lib/scores-in-order.test.tsx; lib/club-handicap.test.tsx.

create table if not exists public.score_save_marks (
  user_id uuid not null references auth.users(id) on delete cascade,
  target text not null,
  device_token text not null,
  seq bigint not null,
  at timestamptz not null default now(),
  primary key (user_id, target)
);
comment on table public.score_save_marks is '0268: the newest save number received per scorecard, team hole or round; kept two days';
alter table public.score_save_marks enable row level security;
revoke all on public.score_save_marks from public, anon, authenticated;
insert into public.account_reference_columns(table_name, column_name, rule, key_columns, activity, note)
values ('score_save_marks', 'user_id', 'delete_duplicate', null, false, 'save numbers, kept two days') on conflict do nothing;

create or replace function public.score_save_is_late(p_target text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); h jsonb; v_seq text; v_token text;
begin
  h := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_seq := h ->> 'x-bnn-save-seq'; v_token := h ->> 'x-bnn-scoring-device';
  if v_uid is null or p_target is null or length(p_target) > 200 or v_token is null or length(v_token) > 64 or v_seq is null or v_seq !~ '^[0-9]{1,16}$' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 162));   -- the scoring-device lock first, as every save does: two saves can't wait for each other
  delete from public.score_save_marks where user_id = v_uid and at < now() - interval '2 days';
  insert into public.score_save_marks as m (user_id, target, device_token, seq) values (v_uid, p_target, v_token, v_seq::bigint)
  on conflict (user_id, target) do update set device_token = excluded.device_token, seq = excluded.seq, at = now()
    where m.device_token <> excluded.device_token or m.seq < excluded.seq;
  return not found;
end $$;
comment on function public.score_save_is_late(text) is '0268: true when a newer save of the same thing, from the same scoring device, is already in';
revoke all on function public.score_save_is_late(text) from public, anon;
grant execute on function public.score_save_is_late(text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_game_score_bundle(p_player uuid, p_version integer, p_patch jsonb, p_stats_only boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_game uuid; v_key text; v_result jsonb;
 v_previous text:=coalesce(current_setting('bnn.game_score_context',true),'');
begin
  if p_patch is null or jsonb_typeof(p_patch)<>'object' or p_stats_only is null then raise exception 'Invalid score patch'; end if;
  for v_key in select jsonb_object_keys(p_patch) loop
    if v_key not in ('scores','putts','fairways','penalties','sand','clock_start','clock_end') then raise exception 'Invalid score column'; end if;
    if v_key not in ('clock_start','clock_end') and jsonb_typeof(p_patch->v_key)<>'array' then raise exception 'Score columns require arrays'; end if;
  end loop;
  select game_id into v_game from public.game_players where id=p_player;
  if v_game is null then raise exception 'Player not found or inaccessible' using errcode='42501'; end if;
  perform public.begin_game_score_write(v_game,p_version);
  if public.score_save_is_late('player:' || p_player) then   -- 0268: a newer save of this card is already in: change nothing
    select jsonb_build_object('id',id,'scores',scores,'putts',putts,'fairways',fairways,'penalties',penalties,'sand',sand,'late',true) into v_result from public.game_players where id=p_player;
    perform set_config('bnn.game_score_context',v_previous,true);
    return v_result;
  end if;
  if p_stats_only then
    if p_patch ?| array['scores','clock_start','clock_end'] then raise exception 'Stats cannot change scores or clock'; end if;
    perform public.save_hole_stats(p_player,p_patch->'putts',p_patch->'fairways',p_patch->'penalties',p_patch->'sand');
  else
    update public.game_players set
      scores=case when p_patch?'scores' then p_patch->'scores' else scores end,
      putts=case when p_patch?'putts' then p_patch->'putts' else putts end,
      fairways=case when p_patch?'fairways' then p_patch->'fairways' else fairways end,
      penalties=case when p_patch?'penalties' then p_patch->'penalties' else penalties end,
      sand=case when p_patch?'sand' then p_patch->'sand' else sand end,
      clock_start=case when p_patch?'clock_start' then (p_patch->>'clock_start')::timestamptz else clock_start end,
      clock_end=case when p_patch?'clock_end' then (p_patch->>'clock_end')::timestamptz else clock_end end
    where id=p_player and game_id=v_game;
    if not found then raise exception 'Score update denied' using errcode='42501'; end if;
  end if;
  select jsonb_build_object('id',id,'scores',scores,'putts',putts,'fairways',fairways,'penalties',penalties,'sand',sand) into v_result from public.game_players where id=p_player;
  perform set_config('bnn.game_score_context',v_previous,true);
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.save_alt_shot_score_fenced(p_game uuid, p_version integer, p_foursome_id text, p_side text, p_hole_index integer, p_strokes integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_previous text:=coalesce(current_setting('bnn.game_score_context',true),'');
begin
  perform public.begin_game_score_write(p_game,p_version);
  if not public.score_save_is_late('team:' || p_game || ':' || p_foursome_id || ':' || p_side || ':' || p_hole_index) then   -- 0268
    perform public.save_alt_shot_side_score(p_game,p_foursome_id,p_side,p_hole_index,p_strokes);
  end if;
  perform set_config('bnn.game_score_context',v_previous,true);
end $function$;

CREATE OR REPLACE FUNCTION public.save_scramble_score_fenced(p_game uuid, p_version integer, p_foursome_id text, p_side text, p_hole_index integer, p_strokes integer, p_drive_key text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_previous text := coalesce(current_setting('bnn.game_score_context', true), '');
begin
  perform public.begin_game_score_write(p_game, p_version);
  if not public.score_save_is_late('team:' || p_game || ':' || p_foursome_id || ':' || p_side || ':' || p_hole_index) then   -- 0268
    perform public.save_scramble_side_score(p_game, p_foursome_id, p_side, p_hole_index, p_strokes, p_drive_key);
  end if;
  perform set_config('bnn.game_score_context', v_previous, true);
end $function$;

CREATE OR REPLACE FUNCTION public.save_personal_round(p_round_id uuid, p_round jsonb, p_final boolean, p_metadata_only boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_old public.rounds%rowtype;
  v_new public.rounds%rowtype;
  v_h public.holes%rowtype;
  v_json jsonb;
  v_exists boolean;
  v_was_final boolean := false;
  v_count integer;
begin
  if auth.uid() is null or p_round_id is null then
    raise exception 'Authenticated round identity required' using errcode='42501';
  end if;
  if p_round is null or jsonb_typeof(p_round) <> 'object' or p_final is null
     or p_metadata_only is null then
    raise exception 'Invalid round payload' using errcode='22023';
  end if;
  if exists(select 1 from public.profiles where id=auth.uid() and coalesce(banned,false)) then
    raise exception 'Account is blocked' using errcode='42501';
  end if;
  -- Stable client-generated UUID + transaction lock make retries use one row.
  perform pg_advisory_xact_lock(hashtextextended(p_round_id::text, 159));
  select * into v_old from public.rounds where id=p_round_id for update;
  v_exists := found;
  if v_exists then
    if v_old.deleted_at is not null then
      raise exception 'Round was deleted' using errcode='22023';
    end if;
    if v_old.user_id <> auth.uid() and not public.is_admin()
       and not (p_metadata_only and public.is_group_admin(v_old.group_id, auth.uid())) then
      raise exception 'Cannot edit this round' using errcode='42501';
    end if;
    v_was_final := coalesce(v_old.status,'final') <> 'in_progress';
    if not p_final and v_was_final then
      raise exception 'Background saving cannot change a completed round' using errcode='22023';
    end if;
  elsif p_metadata_only then
    raise exception 'Metadata edit requires an existing round' using errcode='22023';
  end if;
  if v_exists and public.score_save_is_late('round:' || p_round_id) then   -- 0268: a newer save of this round is already in
    return jsonb_build_object('id',p_round_id,'was_final',v_was_final,'late',true);
  elsif not v_exists then perform public.score_save_is_late('round:' || p_round_id); end if;
  select * into v_new from jsonb_populate_record(null::public.rounds,jsonb_build_object(
    'course',p_round->'course', 'tee_name',p_round->'tee_name',
    'rating',p_round->'rating', 'slope',p_round->'slope', 'course_par',p_round->'course_par',
    'handicap_index',p_round->'handicap_index', 'course_handicap',p_round->'course_handicap',
    'course_handicap_source',p_round->'course_handicap_source',
    'played_at',p_round->'played_at', 'group_id',p_round->'group_id'
  ));
  if v_new.played_at is null or coalesce(trim(v_new.course),'')='' then
    raise exception 'Course and play date required' using errcode='22023';
  end if;
  if p_metadata_only and (not p_final or not v_was_final or v_old.gross_score is null) then
    raise exception 'Metadata edit requires a completed total-only round' using errcode='22023';
  end if;
  if not p_metadata_only then
    if jsonb_typeof(p_round->'holes') is distinct from 'array'
       or jsonb_array_length(p_round->'holes') not between 1 and 18 then
      raise exception 'One to eighteen holes required' using errcode='22023';
    end if;
    if (select count(distinct (x->>'hole_number')::int) from jsonb_array_elements(p_round->'holes') x)
       <> jsonb_array_length(p_round->'holes') then
      raise exception 'Duplicate or missing hole number' using errcode='22023';
    end if;
  end if;
  if not v_exists then
    insert into public.rounds(id,user_id,course,tee_name,rating,slope,course_par,handicap_index,
      course_handicap,course_handicap_source,played_at,group_id,status)
    values(p_round_id,auth.uid(),v_new.course,v_new.tee_name,v_new.rating,v_new.slope,v_new.course_par,
      v_new.handicap_index,v_new.course_handicap,coalesce(v_new.course_handicap_source,'derived'),
      v_new.played_at,v_new.group_id,case when p_final then 'final' else 'in_progress' end);
  end if;
  if not p_metadata_only then
    for v_json in select value from jsonb_array_elements(p_round->'holes') loop
      select * into v_h from jsonb_populate_record(null::public.holes,jsonb_build_object(
        'hole_number',v_json->'hole_number', 'par',v_json->'par',
        'stroke_index',v_json->'stroke_index', 'yardage',v_json->'yardage',
        'strokes',v_json->'strokes', 'putts',v_json->'putts', 'fairway',v_json->'fairway',
        'penalties',v_json->'penalties', 'sand',v_json->'sand'
      ));
      if v_h.hole_number is null or v_h.hole_number not between 1 and 18
         or v_h.par is null or v_h.par not between 1 and 9
         or v_h.strokes < 0 or v_h.putts < 0 or v_h.penalties < 0 then
        raise exception 'Invalid hole values' using errcode='22023';
      end if;
      -- Preserve existing course-hole metadata; this endpoint saves score/stat edits.
      if exists(select 1 from public.holes where round_id=p_round_id and hole_number=v_h.hole_number) then
        update public.holes set strokes=v_h.strokes, putts=v_h.putts, fairway=v_h.fairway,
          penalties=coalesce(v_h.penalties,0),sand=coalesce(v_h.sand,false)
        where round_id=p_round_id and hole_number=v_h.hole_number;
      else
        insert into public.holes(round_id,hole_number,par,stroke_index,yardage,strokes,putts,fairway,penalties,sand)
        values(p_round_id,v_h.hole_number,v_h.par,v_h.stroke_index,v_h.yardage,
          v_h.strokes,v_h.putts,v_h.fairway,coalesce(v_h.penalties,0),coalesce(v_h.sand,false));
      end if;
      get diagnostics v_count=row_count;
      if v_count <> 1 then raise exception 'Hole write was not confirmed'; end if;
    end loop;
  end if;
  update public.rounds set rating=v_new.rating,slope=v_new.slope,course_par=v_new.course_par,
    course_handicap=v_new.course_handicap,course_handicap_source=coalesce(v_new.course_handicap_source,'derived'),
    played_at=v_new.played_at,gross_score=case when p_metadata_only then v_old.gross_score else null end,
    status=case when p_final then 'final' else 'in_progress' end
  where id=p_round_id;
  get diagnostics v_count=row_count;
  if v_count <> 1 then raise exception 'Round write was not confirmed'; end if;
  return jsonb_build_object('id',p_round_id,'was_final',v_was_final);
end;
$function$;

-- 2. the club handicap
-- how the app writes a handicap: one decimal, a plus handicap as +1.2
create or replace function public.handicap_text(n numeric) returns text language sql immutable set search_path = public as $$
  select case when n is null then 'none' when n < 0 then '+' || to_char(-n, 'FM990.0') else to_char(n, 'FM990.0') end $$;
create or replace function public.set_member_handicap(p_group uuid, p_member uuid, p_index numeric, p_was numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); m record; v_club text; v_who text; v_change text;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_group is null or not (public.is_group_admin(p_group, v_uid) or public.is_admin()) then raise exception 'Only a club admin can change a member''s handicap' using errcode = '42501'; end if;
  if p_index is not null and (p_index < -10 or p_index > 54) then raise exception 'A handicap index is between +10 and 54' using errcode = '22023'; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_member and status = 'active') then raise exception 'That player is not an active member of this club' using errcode = '42501'; end if;
  select p.handicap_index as was, coalesce(nullif(btrim(p.display_name), ''), 'a member') as name into m from public.profiles p where p.id = p_member for update;
  if not found then raise exception 'That player has no profile' using errcode = 'P0002'; end if;
  if m.was is not distinct from p_index then return jsonb_build_object('was', m.was, 'now', p_index, 'changed', false); end if;
  -- the screen was showing an older number: the admin should see the real one before replacing it
  if m.was is distinct from p_was then raise exception 'This handicap was just changed to %. Check it and try again.', public.handicap_text(m.was) using errcode = 'P0001'; end if;
  update public.profiles set handicap_index = p_index, updated_at = now() where id = p_member;
  select coalesce(nullif(btrim(display_name), ''), 'A club admin') into v_who from public.profiles where id = v_uid;
  select name into v_club from public.groups where id = p_group;
  v_change := case when p_index is null then format('removed your handicap (it was %s)', public.handicap_text(m.was))
                   when m.was is null then format('set your handicap to %s', public.handicap_text(p_index))
                   else format('changed your handicap from %s to %s', public.handicap_text(m.was), public.handicap_text(p_index)) end;
  if p_member <> v_uid then
    insert into public.notifications(user_id, message, group_id, type, link, detail)
    values (p_member, format('%s %s.', v_who, v_change), p_group, 'handicap_changed', '/?tab=profile',
            concat_ws(' ', case when public.is_group_admin(p_group, v_uid) then concat_ws(' ', v_club, 'club admin.') else 'System admin.' end, 'If it isn''t right, you can change it in your Profile.'));
  end if;
  insert into public.activity_log(actor_id, actor_name, action, summary, group_id, target_user_id)
  values (v_uid, v_who, 'handicap_changed', format('Changed %s''s handicap from %s to %s', m.name, public.handicap_text(m.was), public.handicap_text(p_index)), p_group, p_member);
  return jsonb_build_object('was', m.was, 'now', p_index, 'changed', true);
end $$;
comment on function public.set_member_handicap(uuid, uuid, numeric, numeric) is '0268: a club admin changes one member''s club handicap; the member is told';

revoke all on function public.set_member_handicap(uuid, uuid, numeric, numeric) from public, anon;
grant execute on function public.set_member_handicap(uuid, uuid, numeric, numeric) to authenticated, service_role;
revoke all on function public.handicap_text(numeric) from public, anon, authenticated;

-- 3. a handicap typed for one game
alter table public.game_players add column if not exists handicap_set_for_game boolean not null default false;
comment on column public.game_players.handicap_set_for_game is '0268: the index was typed for this game on purpose, and need not match the club''s';
-- another member takes the place (replace_game_player): what was typed for the first one isn't about him
create or replace function public.clear_handicap_set_for_game() returns trigger language plpgsql set search_path = public as $$
begin new.handicap_set_for_game := false; return new; end $$;
revoke all on function public.clear_handicap_set_for_game() from public, anon, authenticated;
drop trigger if exists clear_handicap_set_for_game on public.game_players;
create trigger clear_handicap_set_for_game before update of user_id on public.game_players
  for each row when (old.user_id is distinct from new.user_id) execute function public.clear_handicap_set_for_game();

select public.record_migration('0268_scores_in_order_and_club_handicaps');
