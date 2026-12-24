-- 0254_ops_health_no_syscall.sql — 212.165: get_system_health() makes no system call at all.
-- TESTS: ci/assert-ops-health.sql
-- AUTHORIZATION: get_system_health recreated with the same grant (authenticated; is_admin() inside). Contract: unchanged.
--
-- The fresh-Supabase CI rebuild still segfaulted with 0253's function (Dec 24, 18:06 — signal 11 in the same test
-- block). The one call in it that nothing else in the chain makes is pg_database_size(current_database()). It is
-- gone: the database size shown is the one the backup job measured and recorded with its row (ops_runs.db_bytes),
-- which is at most a day old and is what the growth figure is built from anyway. The function now reads only
-- ops_runs and now().
begin;

create or replace function public.get_system_health()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then '{}'::jsonb else jsonb_build_object(
    'backup',           (select jsonb_build_object('ran_at', ran_at, 'ok', ok, 'detail', detail, 'db_bytes', db_bytes)
                           from ops_runs where job = 'backup' order by ran_at desc limit 1),
    'backup_last_ok',   (select ran_at from ops_runs where job = 'backup' and ok order by ran_at desc limit 1),
    'mirror',           (select jsonb_build_object('ran_at', ran_at, 'ok', ok, 'detail', detail)
                           from ops_runs where job = 'mirror' order by ran_at desc limit 1),
    'mirror_last_ok',   (select ran_at from ops_runs where job = 'mirror' and ok order by ran_at desc limit 1),
    'cron_failed_24h',  (select cron_failed from ops_runs where job = 'backup' and cron_failed is not null order by ran_at desc limit 1),
    'cron_failures',    (select coalesce(cron_failures, '[]'::jsonb) from ops_runs where job = 'backup' and cron_failed is not null order by ran_at desc limit 1),
    'cron_as_of',       (select ran_at from ops_runs where job = 'backup' and cron_failed is not null order by ran_at desc limit 1),
    'cron_note',        case when not exists (select 1 from ops_runs where job = 'backup' and cron_failed is not null) then 'no scheduled-job figures recorded yet' end,
    -- the size the backup job measured last (ops_runs.db_bytes), not a live measurement
    'db_bytes',         (select db_bytes from ops_runs where job = 'backup' and db_bytes is not null order by ran_at desc limit 1),
    'db_bytes_as_of',   (select ran_at from ops_runs where job = 'backup' and db_bytes is not null order by ran_at desc limit 1),
    'db_bytes_30d_ago', (select db_bytes from ops_runs
                           where job = 'backup' and db_bytes is not null and ran_at <= now() - interval '30 days'
                           order by ran_at desc limit 1),
    'generated_at',     now()
  ) end;
$$;
revoke all on function public.get_system_health() from public, anon;
grant execute on function public.get_system_health() to authenticated;

select record_migration('0254_ops_health_no_syscall');
commit;
