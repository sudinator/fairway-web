-- 0252_ops_health.sql — 212.164: the system's health, visible in the app, and an alert when a nightly job fails.
-- TESTS: ci/assert-ops-health.sql
-- AUTHORIZATION: +1 table (ops_runs: RLS on, no policy, no grant to anon/authenticated — service_role keeps Supabase's
-- server-only default; browser roles reach it only through the two functions);
-- +ops_record (definer, revoked from anon/authenticated: the workflows call it as postgres); +get_system_health
-- (definer, granted to authenticated, is_admin() inside like get_ops_metrics). Contract: +2 privileged functions.
--
-- Until now the nightly backup and the staging mirror reported only in GitHub (run summaries, a red-run email).
-- Owner (Dec 24 2026): a health line in Admin, and a push to admins when a nightly job goes red.
--
--   * ops_runs            — one row per workflow run the backup job records: the backup itself (with the database
--                           size at the time, for the growth figure) and the latest completed staging mirror.
--                           Written by the workflows as postgres through ops_record(); readable by nobody but
--                           get_system_health() (RLS on, no policies, no grants).
--   * ops_record(...)     — inserts the row; when ok is false, notifies every active system admin (type
--                           'ops_alert', pushed by /api/push). Postgres only: revoked from anon/authenticated.
--   * get_system_health() — admins only ('{}' for anyone else): last backup and last good backup, last mirror,
--                           failed scheduled jobs in the last 24 h straight from cron.job_run_details, database
--                           size now and 30 days ago. Rendered by Admin → Operations → System health.
begin;

create table if not exists public.ops_runs (
  id          bigint generated always as identity primary key,
  job         text not null check (job in ('backup', 'mirror')),
  ran_at      timestamptz not null,
  ok          boolean not null,
  detail      text,
  db_bytes    bigint,
  recorded_at timestamptz not null default now()
);
create index if not exists ops_runs_job_ran_at on public.ops_runs (job, ran_at desc);
alter table public.ops_runs enable row level security;
revoke all on public.ops_runs from public, anon, authenticated;
revoke all on sequence public.ops_runs_id_seq from public, anon, authenticated;
-- no policy at all: the table is read through get_system_health() and written through ops_record() only

create or replace function public.ops_record(p_job text, p_ran_at timestamptz, p_ok boolean, p_detail text, p_db_bytes bigint default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- the backup job records the latest finished mirror every night: the same run is never recorded (or announced) twice
  if exists (select 1 from ops_runs where job = p_job and ran_at = p_ran_at) then return; end if;
  insert into ops_runs (job, ran_at, ok, detail, db_bytes) values (p_job, p_ran_at, p_ok, left(p_detail, 2000), p_db_bytes);
  if not p_ok then
    insert into notifications (user_id, group_id, type, message, link)
    select a.id, null, 'ops_alert',
           case p_job when 'backup' then 'The nightly backup FAILED' else 'The staging mirror FAILED' end
             || coalesce(' — ' || left(p_detail, 160), '') || '. Open Admin → Operations → System health.',
           '/?tab=admin'
      from profiles a
     where coalesce(a.is_admin, false) and a.account_status = 'active';
  end if;
end $$;
revoke all on function public.ops_record(text, timestamptz, boolean, text, bigint) from public, anon, authenticated;

create or replace function public.get_system_health()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
  v_cron_failed int;
  v_cron_list jsonb;
  v_cron_note text;
begin
  if not public.is_admin() then return '{}'::jsonb; end if;
  -- pg_cron's run log, read directly (the backup job reads the same table nightly). A server without pg_cron,
  -- or a role that may not read it, gets a note instead of an error.
  begin
    select count(*) into v_cron_failed
      from cron.job_run_details d
     where d.start_time > now() - interval '24 hours' and d.status = 'failed';
    select coalesce(jsonb_agg(jsonb_build_object('job', j.jobname, 'at', d.start_time, 'message', left(d.return_message, 200)) order by d.start_time desc), '[]'::jsonb)
      into v_cron_list
      from cron.job_run_details d join cron.job j on j.jobid = d.jobid
     where d.start_time > now() - interval '24 hours' and d.status = 'failed';
    v_cron_note := null;
  exception when undefined_table or insufficient_privilege or invalid_schema_name then
    v_cron_failed := null; v_cron_list := '[]'::jsonb; v_cron_note := 'scheduled-job log not readable here';
  end;
  v := jsonb_build_object(
    'backup',          (select jsonb_build_object('ran_at', ran_at, 'ok', ok, 'detail', detail, 'db_bytes', db_bytes)
                          from ops_runs where job = 'backup' order by ran_at desc limit 1),
    'backup_last_ok',  (select ran_at from ops_runs where job = 'backup' and ok order by ran_at desc limit 1),
    'mirror',          (select jsonb_build_object('ran_at', ran_at, 'ok', ok, 'detail', detail)
                          from ops_runs where job = 'mirror' order by ran_at desc limit 1),
    'mirror_last_ok',  (select ran_at from ops_runs where job = 'mirror' and ok order by ran_at desc limit 1),
    'cron_failed_24h', v_cron_failed,
    'cron_failures',   v_cron_list,
    'cron_note',       v_cron_note,
    'db_bytes',        pg_database_size(current_database()),
    'db_bytes_30d_ago', (select db_bytes from ops_runs
                           where job = 'backup' and db_bytes is not null and ran_at <= now() - interval '30 days'
                           order by ran_at desc limit 1),
    'generated_at',    now()
  );
  return v;
end $$;
revoke all on function public.get_system_health() from public, anon;
grant execute on function public.get_system_health() to authenticated;

select record_migration('0252_ops_health');
commit;
