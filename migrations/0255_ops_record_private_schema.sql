-- 0255_ops_record_private_schema.sql — 212.167: the workflows' write function lives where the API cannot see it.
-- TESTS: ci/assert-ops-health.sql
-- AUTHORIZATION: public.ops_record dropped; ops.record created in a new server-only schema `ops` (usage revoked
-- from public/anon/authenticated, like `archive` in 0217). ops_runs stays in public (reached only through
-- get_system_health). Contract: one privileged function fewer in public.
--
-- CI (fresh Supabase, Dec 24 2026, third run): steps 1–6 of ci/assert-ops-health.sql pass — the feature works on the
-- real image. STEP 7, a member attempting to call the revoked public.ops_record() inside an error-trapping helper,
-- segfaults the server. A function that is merely refused to members should not be addressable by them at all:
-- the API exposes `public` only, so the function moves to `ops`. The backup workflow calls ops.record() as postgres.
begin;

create schema if not exists ops;
revoke all on schema ops from public, anon, authenticated;

drop function if exists public.ops_record(text, timestamptz, boolean, text, bigint, int, jsonb);
drop function if exists public.ops_record(text, timestamptz, boolean, text, bigint);

create or replace function ops.record(p_job text, p_ran_at timestamptz, p_ok boolean, p_detail text,
                                      p_db_bytes bigint default null, p_cron_failed int default null, p_cron_failures jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare msg text;
begin
  -- the backup job records the latest finished mirror every night: the same run is never recorded (or announced) twice
  if exists (select 1 from ops_runs where job = p_job and ran_at = p_ran_at) then return; end if;
  insert into ops_runs (job, ran_at, ok, detail, db_bytes, cron_failed, cron_failures)
  values (p_job, p_ran_at, p_ok, left(p_detail, 2000), p_db_bytes, p_cron_failed, p_cron_failures);
  if not p_ok then
    msg := case p_job when 'backup' then 'The nightly backup FAILED' else 'The staging mirror FAILED' end
           || coalesce(' — ' || left(p_detail, 160), '');
  elsif coalesce(p_cron_failed, 0) > 0 then
    msg := p_cron_failed || ' scheduled job run(s) failed in the last 24 h'
           || coalesce(' — ' || left((select string_agg(coalesce(f->>'job', '?'), ', ') from jsonb_array_elements(coalesce(p_cron_failures, '[]'::jsonb)) f), 120), '');
  end if;
  if msg is not null then
    insert into notifications (user_id, group_id, type, message, link)
    select a.id, null, 'ops_alert', msg || '. Open Admin → Operations → System health.', '/?tab=admin'
      from profiles a
     where coalesce(a.is_admin, false) and a.account_status = 'active';
  end if;
end $$;
revoke all on function ops.record(text, timestamptz, boolean, text, bigint, int, jsonb) from public, anon, authenticated;

select record_migration('0255_ops_record_private_schema');
commit;
