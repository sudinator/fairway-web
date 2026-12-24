-- 0253_ops_health_no_cron.sql — 212.164: the health function reads nothing but ops_runs.
-- TESTS: ci/assert-ops-health.sql
-- AUTHORIZATION: ops_record's old 5-argument signature dropped (no overload), the 7-argument one revoked from
-- anon/authenticated as before; get_system_health recreated as a plain SQL definer function with the same grant.
-- Contract: same two privileged functions, one signature changed.
--
-- 0252's get_system_health() read cron.job_run_details live. On the fresh-Supabase CI rebuild (real pg_cron) the
-- first admin call segfaulted the server (signal 11, Dec 24 2026, ci/assert-ops-health.sql). Rather than ship a
-- function that might take production's database down when an admin opens Operations, the scheduled-job figures
-- now travel with the backup row: the backup job already reads cron.job_run_details every night as a plain query
-- (ci/backup_cron_health.sql, proven on production) and passes the count and the list to ops_record(). The app
-- reads only ops_runs and pg_database_size(). A scheduled-job failure now also announces itself like a failed
-- backup does.
begin;

alter table public.ops_runs add column if not exists cron_failed int;
alter table public.ops_runs add column if not exists cron_failures jsonb;

drop function if exists public.ops_record(text, timestamptz, boolean, text, bigint);

create or replace function public.ops_record(p_job text, p_ran_at timestamptz, p_ok boolean, p_detail text,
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
revoke all on function public.ops_record(text, timestamptz, boolean, text, bigint, int, jsonb) from public, anon, authenticated;

create or replace function public.get_system_health()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then '{}'::jsonb else jsonb_build_object(
    'backup',           (select jsonb_build_object('ran_at', ran_at, 'ok', ok, 'detail', detail, 'db_bytes', db_bytes)
                           from ops_runs where job = 'backup' order by ran_at desc limit 1),
    'backup_last_ok',   (select ran_at from ops_runs where job = 'backup' and ok order by ran_at desc limit 1),
    'mirror',           (select jsonb_build_object('ran_at', ran_at, 'ok', ok, 'detail', detail)
                           from ops_runs where job = 'mirror' order by ran_at desc limit 1),
    'mirror_last_ok',   (select ran_at from ops_runs where job = 'mirror' and ok order by ran_at desc limit 1),
    -- the scheduled-job figures as of the last backup that carried them
    'cron_failed_24h',  (select cron_failed from ops_runs where job = 'backup' and cron_failed is not null order by ran_at desc limit 1),
    'cron_failures',    (select coalesce(cron_failures, '[]'::jsonb) from ops_runs where job = 'backup' and cron_failed is not null order by ran_at desc limit 1),
    'cron_as_of',       (select ran_at from ops_runs where job = 'backup' and cron_failed is not null order by ran_at desc limit 1),
    'cron_note',        case when not exists (select 1 from ops_runs where job = 'backup' and cron_failed is not null) then 'no scheduled-job figures recorded yet' end,
    'db_bytes',         pg_database_size(current_database()),
    'db_bytes_30d_ago', (select db_bytes from ops_runs
                           where job = 'backup' and db_bytes is not null and ran_at <= now() - interval '30 days'
                           order by ran_at desc limit 1),
    'generated_at',     now()
  ) end;
$$;
revoke all on function public.get_system_health() from public, anon;
grant execute on function public.get_system_health() to authenticated;

select record_migration('0253_ops_health_no_cron');
commit;
