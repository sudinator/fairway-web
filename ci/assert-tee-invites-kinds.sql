-- assert-tee-invites-kinds.sql — 0260 (212.179): an invite-only tee time is seen, RSVP'd, noticed and reminded by the
-- invited alone (plus the poster and club admins); inviting more sends the notice to the new people only; opening it
-- to the club; switching to invite-only drops the uninvited RSVPs; tee time types per club (admin-only, validated).
begin;
insert into auth.users(id, email) values
 ('26000000-0000-0000-0000-0000000000a0', 'poster@k.test'), ('26000000-0000-0000-0000-0000000000a1', 'kadmin@k.test'),
 ('26000000-0000-0000-0000-0000000000a2', 'guest1@k.test'), ('26000000-0000-0000-0000-0000000000a3', 'guest2@k.test'),
 ('26000000-0000-0000-0000-0000000000a4', 'left@k.test'), ('26000000-0000-0000-0000-0000000000a5', 'outsider@k.test');
insert into public.profiles(id, display_name, account_status, is_admin) select id, split_part(email, '@', 1), 'active', false from auth.users where email like '%@k.test';
insert into public.groups(id, name, created_by) values ('26000000-0000-0000-0000-00000000c1b0', 'Invite Club', '26000000-0000-0000-0000-0000000000a1'),
                                                        ('26000000-0000-0000-0000-00000000c1b1', 'Elsewhere', '26000000-0000-0000-0000-0000000000a5');
insert into public.group_members(group_id, user_id, email, role, status)
select '26000000-0000-0000-0000-00000000c1b0', id, email, case when email like 'kadmin@%' then 'admin' else 'member' end, 'active'
  from auth.users where email in ('poster@k.test', 'kadmin@k.test', 'guest1@k.test', 'guest2@k.test', 'left@k.test');
insert into public.group_members(group_id, user_id, email, role, status) values ('26000000-0000-0000-0000-00000000c1b1', '26000000-0000-0000-0000-0000000000a5', 'outsider@k.test', 'admin', 'active');

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
-- notifications are readable only by their owner: count them from outside RLS, then go back to the user
create or replace function pg_temp.notices(p_link text, p_type text) returns int language plpgsql security definer as $$
declare n int; begin select count(*) into n from public.notifications where link = p_link and type = p_type; return n; end $$;
create or replace function pg_temp.notice_users(p_link text) returns uuid[] language plpgsql security definer as $$
declare u uuid[]; begin select coalesce(array_agg(user_id), '{}') into u from public.notifications where link = p_link; return u; end $$;
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;

do $$
declare poster uuid := '26000000-0000-0000-0000-0000000000a0'; adm uuid := '26000000-0000-0000-0000-0000000000a1'; g1 uuid := '26000000-0000-0000-0000-0000000000a2';
        g2 uuid := '26000000-0000-0000-0000-0000000000a3'; lft uuid := '26000000-0000-0000-0000-0000000000a4'; outsider uuid := '26000000-0000-0000-0000-0000000000a5';
        club uuid := '26000000-0000-0000-0000-00000000c1b0'; tt uuid; n int;
begin
  -- 1. Posting an invite-only tee time notifies nobody; inviting g1 and g2 notifies them (not the poster), once.
  perform pg_temp.as_user(poster);
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times, invite_only, signup_deadline)
    values (club, poster, 'Essex County', current_date + 10, '{8:10}', true, now() + interval '12 hours') returning id into tt;
  if pg_temp.notices('/?tt=' || tt::text, 'tee_new') <> 0 then raise exception 'FAIL: an invite-only tee time notified the club on posting'; end if;
  n := public.invite_tee_time_members(tt, array[g1, g2, poster]);
  if n <> 3 then raise exception 'FAIL: expected 3 newly invited, got %', n; end if;
  if pg_temp.notices('/?tt=' || tt::text, 'tee_new') <> 2 then raise exception 'FAIL: the invited two should get the notice, nobody else'; end if;
  n := public.invite_tee_time_members(tt, array[g1]);
  if n <> 0 or pg_temp.notices('/?tt=' || tt::text, 'tee_new') <> 2 then raise exception 'FAIL: inviting again should not re-notify'; end if;
  -- 2. Who sees it: the invited, the poster, the admin; not `lft` (a member who wasn't invited), not an outsider.
  perform pg_temp.as_user(g1); if (select count(*) from public.tee_times where id = tt) <> 1 then raise exception 'FAIL: an invited member should see it'; end if;
  if (select count(*) from public.tee_time_invites where tee_time_id = tt) <> 3 then raise exception 'FAIL: an invited member should see the invite list'; end if;
  perform pg_temp.as_user(adm); if (select count(*) from public.tee_times where id = tt) <> 1 then raise exception 'FAIL: a club admin should see it'; end if;
  perform pg_temp.as_user(lft); if (select count(*) from public.tee_times where id = tt) <> 0 then raise exception 'FAIL: an uninvited member should not see it'; end if;
  if (select count(*) from public.tee_time_invites where tee_time_id = tt) <> 0 then raise exception 'FAIL: an uninvited member should not see the invite list'; end if;
  perform pg_temp.as_user(outsider); if (select count(*) from public.tee_times where id = tt) <> 0 then raise exception 'FAIL: an outsider should not see it'; end if;
  -- 3. RSVP: the invited can; an uninvited member can't, nor be RSVP'd by the poster; the admin may RSVP themselves (they can see it).
  perform pg_temp.as_user(g1); perform public.upsert_tee_time_rsvp(tt, g1, 'in');
  perform pg_temp.as_user(lft);
  if pg_temp.allowed(format('select public.upsert_tee_time_rsvp(%L, %L, %L)', tt, lft, 'in')) then raise exception 'FAIL: an uninvited member RSVP''d'; end if;
  if pg_temp.allowed(format('insert into public.tee_time_rsvps(tee_time_id, user_id, choice) values (%L, %L, %L)', tt, lft, 'in')) then raise exception 'FAIL: an uninvited member inserted an RSVP'; end if;
  perform pg_temp.as_user(poster);
  if pg_temp.allowed(format('select public.upsert_tee_time_rsvp(%L, %L, %L)', tt, lft, 'in')) then raise exception 'FAIL: the poster RSVP''d an uninvited member'; end if;
  -- 4. Only the poster or an admin invites; invitees must be active members of the club.
  perform pg_temp.as_user(g1);
  if pg_temp.allowed(format('select public.invite_tee_time_members(%L, %L)', tt, array[lft])) then raise exception 'FAIL: an invitee invited someone'; end if;
  perform pg_temp.as_user(adm);
  if pg_temp.allowed(format('select public.invite_tee_time_members(%L, %L)', tt, array[outsider])) then raise exception 'FAIL: an outsider was invited'; end if;
  -- 5. Deadline reminder goes to those who can act and haven't answered (the poster, g2), not to `lft`.
  perform pg_temp.as_maintenance();
  perform public.send_tee_reminders();
  -- the poster (no answer yet) and g2; never lft
  if pg_temp.notices('/?tt=' || tt::text || '&r=deadline', 'tee_reminder') <> 2 or lft = any(pg_temp.notice_users('/?tt=' || tt::text || '&r=deadline')) or g1 = any(pg_temp.notice_users('/?tt=' || tt::text || '&r=deadline')) then raise exception 'FAIL: deadline reminder audience should be the poster and the invited person without an answer: %', pg_temp.notice_users('/?tt=' || tt::text || '&r=deadline'); end if;
  -- 6. Open to the club: `lft` now sees it, gets the notice once; the invited two are not re-notified; g1's RSVP stays.
  perform pg_temp.as_user(poster); perform public.open_tee_time_to_club(tt);
  perform pg_temp.as_user(lft); if (select count(*) from public.tee_times where id = tt) <> 1 then raise exception 'FAIL: after opening up, every member sees it'; end if;
  -- g1, g2 from the invite; now adm and lft
  if pg_temp.notices('/?tt=' || tt::text, 'tee_new') <> 4 or not (lft = any(pg_temp.notice_users('/?tt=' || tt::text))) then raise exception 'FAIL: opening up should notify the rest of the club once: %', pg_temp.notice_users('/?tt=' || tt::text); end if;
  if (select count(*) from public.tee_time_rsvps where tee_time_id = tt and user_id = g1 and choice = 'in') <> 1 then raise exception 'FAIL: opening up lost an RSVP'; end if;
  perform public.upsert_tee_time_rsvp(tt, lft, 'in');
  -- 7. Back to invite-only (the poster edits it): lft's RSVP is dropped (not invited), g1's stays.
  perform pg_temp.as_user(poster); update public.tee_times set invite_only = true where id = tt;
  if exists (select 1 from public.tee_time_rsvps where tee_time_id = tt and user_id = lft) then raise exception 'FAIL: switching to invite-only should drop the uninvited RSVP'; end if;
  if not exists (select 1 from public.tee_time_rsvps where tee_time_id = tt and user_id = g1) then raise exception 'FAIL: switching to invite-only dropped an invited RSVP'; end if;
  -- 7b. A CLUB tee time with RSVPs from g1 and lft becomes invite-only inviting g1 (one RPC call): g1's RSVP survives,
  --     lft's is dropped, g1 isn't re-notified (already told as a club tee time), the tee time is invite-only.
  perform pg_temp.as_user(poster);
  insert into public.tee_times(group_id, created_by, course, play_date, tee_off_times) values (club, poster, 'Galloping Hill', current_date + 12, '{9:00}') returning id into tt;
  perform pg_temp.as_user(g1); perform public.upsert_tee_time_rsvp(tt, g1, 'in');
  perform pg_temp.as_user(lft); perform public.upsert_tee_time_rsvp(tt, lft, 'in');
  perform pg_temp.as_user(poster);
  if pg_temp.allowed(format('select public.invite_tee_time_members(%L, %L)', tt, array[g1])) then raise exception 'FAIL: inviting on a club tee time without the flag should be refused'; end if;
  n := public.invite_tee_time_members(tt, array[g1], true);
  if n <> 1 then raise exception 'FAIL: one newly invited, got %', n; end if;
  if not (select invite_only from public.tee_times where id = tt) then raise exception 'FAIL: the tee time should now be invite-only'; end if;
  if not exists (select 1 from public.tee_time_rsvps where tee_time_id = tt and user_id = g1) then raise exception 'FAIL: the invited member''s RSVP was dropped on the switch'; end if;
  if exists (select 1 from public.tee_time_rsvps where tee_time_id = tt and user_id = lft) then raise exception 'FAIL: the uninvited member''s RSVP should be dropped on the switch'; end if;
  if g1 = any(pg_temp.notice_users('/?tt=' || tt::text)) and pg_temp.notices('/?tt=' || tt::text, 'tee_new') <> (select count(*) from public.group_members gm where gm.group_id = club and gm.user_id <> poster) then raise exception 'FAIL: notices after the switch: %', pg_temp.notice_users('/?tt=' || tt::text); end if;
  if pg_temp.allowed(format('select public.open_tee_time_to_club(%L)', '26000000-0000-0000-0000-0000000000ff'::uuid)) then raise exception 'FAIL: opening a missing tee time should fail'; end if;
  -- 8. Tee time types: admin only; validation; a key in use can't be removed.
  perform pg_temp.as_user(g1);
  if pg_temp.allowed(format('select public.set_group_tee_kinds(%L, %L)', club, '[{"k":"club","label":"Club game","color":"green","is_default":true}]'::jsonb)) then raise exception 'FAIL: a member set the club''s types'; end if;
  perform pg_temp.as_user(adm);
  if pg_temp.allowed(format('select public.set_group_tee_kinds(%L, %L)', club, '[{"k":"club","label":"Club game","color":"green","is_default":false}]'::jsonb)) then raise exception 'FAIL: no default accepted'; end if;
  if pg_temp.allowed(format('select public.set_group_tee_kinds(%L, %L)', club, '[{"k":"club","label":"Club game","color":"pink","is_default":true}]'::jsonb)) then raise exception 'FAIL: unknown colour accepted'; end if;
  if pg_temp.allowed(format('select public.set_group_tee_kinds(%L, %L)', club, '[{"k":"a","label":"A","color":"green","is_default":true},{"k":"a","label":"B","color":"blue","is_default":false}]'::jsonb)) then raise exception 'FAIL: duplicate key accepted'; end if;
  -- tt uses the 'scheduled' key (default); a list without it is refused
  if pg_temp.allowed(format('select public.set_group_tee_kinds(%L, %L)', club, '[{"k":"trip","label":"Trip round","color":"gold","is_default":true}]'::jsonb)) then raise exception 'FAIL: removing a type in use accepted'; end if;
  perform public.set_group_tee_kinds(club, '[{"k":"scheduled","label":"Club game","color":"green","is_default":true},{"k":"trip","label":"Trip round","color":"gold","is_default":false}]'::jsonb);
  if (select jsonb_array_length(tee_kinds) from public.groups where id = club) <> 2 then raise exception 'FAIL: types not saved'; end if;
  perform public.set_group_tee_kinds(club, null);
  if (select tee_kinds from public.groups where id = club) is not null then raise exception 'FAIL: null should restore the built-in types'; end if;
  raise notice 'PASS: tee invites and kinds — invite-only audience, invite more, open up, RSVP drop, types per club';
end $$;
rollback;
