-- assert-ops-health.sql — 0252–0255 (212.167): the system-health line and the failed-job alert.
--   * get_system_health(): a system admin gets the backup/mirror/scheduled-job/size figures; a member gets '{}'.
--     It reads ONLY ops_runs and now() (0253: no live cron read; 0254: no pg_database_size — each of those
--     versions segfaulted the fresh-Supabase CI server inside this test).
--   * ops.record(): writes the row (with the scheduled-job figures and the size the backup job measured); a failed
--     run, or a run carrying failed scheduled jobs, notifies every ACTIVE system admin (type ops_alert) and nobody
--     else; a good run notifies nobody. It lives in the server-only `ops` schema (0255): app roles have no usage
--     on the schema and no execute on the function — checked from the catalog, never by attempting the call
--     (attempting it as a member segfaulted the fresh-Supabase CI server, Dec 24 2026). Members cannot read ops_runs.
--   * the growth figure uses the newest backup row at least 30 days old.
-- Written as SEPARATE statements, each labelled, so that a server crash names the step in the log.
begin;
insert into auth.users(id, email) values
 ('25200000-0000-0000-0000-0000000000a1', 'sysadmin@oh.test'), ('25200000-0000-0000-0000-0000000000a2', 'member@oh.test'),
 ('25200000-0000-0000-0000-0000000000a3', 'oldadmin@oh.test');
insert into public.profiles(id, display_name, account_status, is_admin) values
 ('25200000-0000-0000-0000-0000000000a1', 'sysadmin', 'active', true),
 ('25200000-0000-0000-0000-0000000000a2', 'member',   'active', false),
 ('25200000-0000-0000-0000-0000000000a3', 'oldadmin', 'suspended', true);

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.as_maintenance() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); end $$;
create or replace function pg_temp.allowed(q text) returns boolean language plpgsql as $$
begin execute q; raise exception 'BNN_ALLOWED'; exception when others then return sqlerrm = 'BNN_ALLOWED'; end $$;
-- findings accumulate here across the steps
create temp table ops_health_bad (note text);
grant insert on ops_health_bad to authenticated;   -- findings are noted from the member's seat too
create or replace function pg_temp.bad(note text) returns void language sql as $$ insert into ops_health_bad values (note) $$;

-- STEP 1: the workflows' writes (as postgres): a good backup 40 days ago (the growth baseline), a good one last night, a good mirror
select ops.record('backup', now() - interval '40 days', true, 'dump 1.2M; 0 FAIL', 30000000, 0, '[]'::jsonb);
select ops.record('backup', now() - interval '8 hours',  true, 'dump 1.5M; 0 FAIL', 36000000, 0, '[]'::jsonb);
select ops.record('mirror', now() - interval '7 hours',  true, '61 profiles, 157 rounds');
select pg_temp.bad(format('STEP 1: good runs produced %s alert(s)', count(*))) from notifications where type = 'ops_alert' having count(*) <> 0;

-- STEP 2: a member sees nothing
select pg_temp.as_user('25200000-0000-0000-0000-0000000000a2');
select pg_temp.bad('STEP 2: a member can read the health line') where public.get_system_health() is distinct from '{}'::jsonb;
select pg_temp.as_maintenance();

-- STEP 3: an admin sees the figures
select pg_temp.as_user('25200000-0000-0000-0000-0000000000a1');
create temp table ops_health_h as select public.get_system_health() as h;
select pg_temp.as_maintenance();
select pg_temp.bad('STEP 3: admin: last backup not ok=true') from ops_health_h where (h->'backup'->>'ok') is distinct from 'true';
select pg_temp.bad('STEP 3: admin: backup db_bytes wrong') from ops_health_h where (h->'backup'->>'db_bytes')::bigint is distinct from 36000000;
select pg_temp.bad('STEP 3: growth baseline should be the 40-day-old row') from ops_health_h where (h->>'db_bytes_30d_ago')::bigint is distinct from 30000000;
select pg_temp.bad('STEP 3: admin: last mirror not ok=true') from ops_health_h where (h->'mirror'->>'ok') is distinct from 'true';
select pg_temp.bad('STEP 3: db_bytes should be last night''s measured size') from ops_health_h where (h->>'db_bytes')::bigint is distinct from 36000000;
select pg_temp.bad('STEP 3: cron_failed_24h should be last night''s 0') from ops_health_h where (h->>'cron_failed_24h')::int is distinct from 0;
select pg_temp.bad('STEP 3: cron_failures should be last night''s []') from ops_health_h where h->'cron_failures' is distinct from '[]'::jsonb;
select pg_temp.bad('STEP 3: cron_as_of should be last night''s backup') from ops_health_h where (h->>'cron_as_of')::timestamptz < now() - interval '9 hours';
select pg_temp.bad('STEP 3: cron_note should be absent when figures exist') from ops_health_h where h->>'cron_note' is not null;

-- STEP 4: a failed backup: one alert per ACTIVE system admin, none for the member or the suspended admin
select ops.record('backup', now() - interval '1 hour', false, 'pg_restore reported 3 error(s)', null);
select pg_temp.bad(format('STEP 4: a failed backup should alert exactly the one active admin, got %s', count(*))) from notifications where type = 'ops_alert' having count(*) <> 1;
select pg_temp.bad('STEP 4: the alert text/link/recipient is wrong') where not exists (
  select 1 from notifications where type = 'ops_alert' and user_id = '25200000-0000-0000-0000-0000000000a1'
   and message like 'The nightly backup FAILED — pg_restore reported 3 error(s)%' and link = '/?tab=admin');
select pg_temp.as_user('25200000-0000-0000-0000-0000000000a1');
delete from ops_health_h; insert into ops_health_h select public.get_system_health();
select pg_temp.as_maintenance();
select pg_temp.bad('STEP 4: after a failure the last backup should read ok=false') from ops_health_h where (h->'backup'->>'ok') is distinct from 'false';
select pg_temp.bad('STEP 4: backup_last_ok should still be last night''s good run') from ops_health_h where (h->>'backup_last_ok')::timestamptz < now() - interval '9 hours';

-- STEP 5: a GOOD backup that carries failed scheduled jobs alerts too, naming the jobs; the figures reach the health line
select ops.record('backup', now() - interval '30 minutes', true, 'dump 1.5M; 0 FAIL', 36100000, 2,
  '[{"job": "tee-reminders", "at": "2026-12-24T08:00:00Z", "message": "boom"}, {"job": "round-email-tick", "at": "2026-12-24T07:50:00Z", "message": "bang"}]'::jsonb);
select pg_temp.bad('STEP 5: failed scheduled jobs not announced with their names') where not exists (
  select 1 from notifications where type = 'ops_alert' and user_id = '25200000-0000-0000-0000-0000000000a1'
   and message like '2 scheduled job run(s) failed in the last 24 h — tee-reminders, round-email-tick%');
select pg_temp.as_user('25200000-0000-0000-0000-0000000000a1');
delete from ops_health_h; insert into ops_health_h select public.get_system_health();
select pg_temp.as_maintenance();
select pg_temp.bad('STEP 5: the health line should carry the 2 failed jobs') from ops_health_h
 where (h->>'cron_failed_24h')::int is distinct from 2 or jsonb_array_length(h->'cron_failures') <> 2;

-- STEP 6: a failed mirror alerts too, with its own words; recorded again the next night (same ran_at) it is neither duplicated nor re-announced
select ops.record('mirror', '2026-12-24 08:41+00', false, 'restore rolled back');
select ops.record('mirror', '2026-12-24 08:41+00', false, 'restore rolled back');
select pg_temp.bad('STEP 6: mirror failure not announced') where not exists (select 1 from notifications where type = 'ops_alert' and message like 'The staging mirror FAILED%');
select pg_temp.bad(format('STEP 6: the same mirror run announced %s times', count(*))) from notifications where type = 'ops_alert' and message like 'The staging mirror FAILED%' having count(*) <> 1;
select pg_temp.bad(format('STEP 6: the same mirror run recorded %s times', count(*))) from ops_runs where job = 'mirror' and ran_at = '2026-12-24 08:41+00' having count(*) <> 1;

-- STEP 7: app roles can neither reach the write function nor read ops_runs — judged from the catalog
select pg_temp.bad('STEP 7: authenticated has usage on the ops schema') where has_schema_privilege('authenticated', 'ops', 'usage');
select pg_temp.bad('STEP 7: anon has usage on the ops schema') where has_schema_privilege('anon', 'ops', 'usage');
select pg_temp.bad('STEP 7: authenticated may execute ops.record') where has_function_privilege('authenticated', 'ops.record(text, timestamptz, boolean, text, bigint, int, jsonb)', 'execute');
select pg_temp.bad('STEP 7: anon may execute ops.record') where has_function_privilege('anon', 'ops.record(text, timestamptz, boolean, text, bigint, int, jsonb)', 'execute');
select pg_temp.bad('STEP 7: a public.ops_record still exists (the API would see it)') where exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'ops_record');
select pg_temp.bad('STEP 7: authenticated may select ops_runs') where has_table_privilege('authenticated', 'public.ops_runs', 'select');
select pg_temp.bad('STEP 7: anon may select ops_runs') where has_table_privilege('anon', 'public.ops_runs', 'select');
select pg_temp.bad('STEP 7: ops_runs has a policy (the function is the only reader)') where exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ops_runs');
select pg_temp.bad('STEP 7: ops_runs RLS is off') where not (select relrowsecurity from pg_class where oid = 'public.ops_runs'::regclass);
-- and, as a member, reading the table is refused by the catalog grant alone (a plain SELECT; the server has never minded that)
select pg_temp.as_user('25200000-0000-0000-0000-0000000000a2');
select pg_temp.bad('STEP 7: a member may read ops_runs') where pg_temp.allowed($q$ select * from public.ops_runs $q$);
select pg_temp.as_maintenance();

-- verdict
do $$
declare bad text;
begin
  select string_agg(note, '; ') into bad from ops_health_bad;
  if bad is not null then raise exception 'OPS_HEALTH_FAIL: %', bad; end if;
  raise notice 'OPS_HEALTH_PASS admins see backup/mirror/scheduled-job/size figures from ops_runs alone, members see nothing; a failed run or a failed scheduled job alerts active admins only; ops_record and ops_runs are postgres-only';
end $$;
rollback;
