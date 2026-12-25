-- 0257 (212.176, owner Dec 25): "Scoring is active on your primary device — but it doesn't tell you WHICH device."
-- The claiming device now sends a short description of itself (what the app can tell: "iPhone · installed app",
-- "Windows · Chrome") and the server keeps it; a viewer is told the holder's description and when it was last seen.
-- Same rules as 0166 otherwise. The 3-argument signature is replaced by one with an optional 4th: every existing
-- caller (p_token, p_previous, p_takeover) still works.
-- AUTHORIZATION: no new policy or grant. claim_scoring_device keeps its grant (authenticated only, anon revoked) on the
-- new 4-argument signature; the 3-argument one is dropped. A viewer learns only the holder's self-description and
-- last-seen time of ITS OWN account; a viewer's label never overwrites the holder's. scoring_devices stays unreadable.
-- TESTS: ci/assert-primary-scoring-device.sql; the fresh-database chain; ci/test-scoring-device.cjs.
alter table public.scoring_devices add column if not exists label text;

drop function if exists public.claim_scoring_device(uuid, uuid, boolean);
create or replace function public.claim_scoring_device(
  p_token uuid, p_previous uuid default null, p_takeover boolean default false, p_label text default null
) returns jsonb language plpgsql security definer set search_path=public
as $function$
declare
  v_uid uuid := auth.uid(); v_token uuid; v_seen timestamptz; v_claimed timestamptz; v_label text;
  idle_window constant interval := interval '6 hours';
  v_newlabel text := nullif(left(btrim(coalesce(p_label, '')), 80), '');
begin
  if v_uid is null or p_token is null or p_takeover is null then
    raise exception 'Authenticated device identity required' using errcode='42501';
  end if;
  if exists(select 1 from public.profiles where id=v_uid and coalesce(banned,false)) then
    raise exception 'Account is blocked' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,162));
  select token, last_seen_at, claimed_at, label into v_token, v_seen, v_claimed, v_label from public.scoring_devices where user_id=v_uid;

  -- The holder checking in: refresh the heartbeat (and its description, if it has one now).
  if v_token is not null and v_token = p_token then
    update public.scoring_devices set last_seen_at = now(), label = coalesce(v_newlabel, label) where user_id = v_uid;
    return jsonb_build_object('active', true, 'resumed', false);
  end if;

  -- First claim, same-installation resume, explicit takeover: as 0162.
  if v_token is null or (p_previous is not null and v_token = p_previous) or p_takeover then
    insert into public.scoring_devices(user_id, token, claimed_at, last_seen_at, label) values (v_uid, p_token, now(), now(), v_newlabel)
      on conflict (user_id) do update set token = excluded.token, claimed_at = now(), last_seen_at = now(), label = excluded.label;   -- a new holder's own label, or none: never the old holder's
    return jsonb_build_object('active', true, 'resumed', coalesce(v_token is not null and v_token = p_previous, false));
  end if;

  -- The holder has been silent for the idle window: this device takes over without asking (0166).
  if coalesce(v_seen, '-infinity'::timestamptz) < now() - idle_window then
    update public.scoring_devices set token = p_token, claimed_at = now(), last_seen_at = now(), label = v_newlabel where user_id = v_uid;
    return jsonb_build_object('active', true, 'resumed', false, 'superseded', true);
  end if;

  -- A viewer: say which device holds scoring and when it was last seen.
  return jsonb_build_object('active', false, 'holder', jsonb_build_object('label', v_label, 'last_seen_at', v_seen, 'claimed_at', v_claimed));
end;
$function$;
revoke all on function public.claim_scoring_device(uuid,uuid,boolean,text) from public,anon;
grant execute on function public.claim_scoring_device(uuid,uuid,boolean,text) to authenticated;

select public.record_migration('0257_scoring_device_label');
