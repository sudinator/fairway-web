-- assert-ops-health.sql — 0252 + 0253 (212.164): the system-health line and the failed-job alert.
--   * get_system_health(): a system admin gets the backup/mirror/scheduled-job/size figures; a member gets '{}'.
--     It reads ONLY ops_runs (0253: no live cron read — that segfaulted the fresh-Supabase rebuild).
--   * ops_record(): writes the row (with the scheduled-job figures the backup job read); a failed run, or a run
--     carrying failed scheduled jobs, notifies every ACTIVE system admin (type ops_alert) and nobody else; a good run
--     notifies nobody. Only postgres may call it; members cannot read ops_runs at all.
--   * the growth figure uses the newest backup row at least 30 days old.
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

do $$
declare sys uuid := '25200000-0000-0000-0000-0000000000a1'; mem uuid := '25200000-0000-0000-0000-0000000000a2';
        h jsonb; n int; bad text := '';
begin
  -- the workflows' writes (as postgres): a good backup 40 days ago (the growth baseline), a good one last night, a good mirror
  perform public.ops_record('backup', now() - interval '40 days', true, 'dump 1.2M; 0 FAIL', 30000000, 0, '[]'::jsonb);
  perform public.ops_record('backup', now() - interval '8 hours',  true, 'dump 1.5M; 0 FAIL', 36000000, 0, '[]'::jsonb);
  perform public.ops_record('mirror', now() - interval '7 hours',  true, '61 profiles, 157 rounds');
  select count(*) into n from notifications where type = 'ops_alert';
  if n <> 0 then bad := bad || format(' good runs produced %s alert(s);', n); end if;

  -- a member sees nothing; an admin sees the figures
  perform pg_temp.as_user(mem);
  h := public.get_system_health();
  if h is distinct from '{}'::jsonb then bad := bad || ' a member can read the health line;'; end if;
  perform pg_temp.as_maintenance();
  perform pg_temp.as_user(sys);
  h := public.get_system_health();
  if (h->'backup'->>'ok') is distinct from 'true' then bad := bad || ' admin: last backup not ok=true;'; end if;
  if (h->'backup'->>'db_bytes')::bigint <> 36000000 then bad := bad || ' admin: backup db_bytes wrong;'; end if;
  if (h->>'db_bytes_30d_ago')::bigint <> 30000000 then bad := bad || format(' growth baseline should be the 40-day-old row, got %s;', h->>'db_bytes_30d_ago'); end if;
  if (h->'mirror'->>'ok') is distinct from 'true' then bad := bad || ' admin: last mirror not ok=true;'; end if;
  if (h->>'db_bytes')::bigint <= 0 then bad := bad || ' db_bytes missing;'; end if;
  if (h->>'cron_failed_24h')::int is distinct from 0 then bad := bad || ' cron_failed_24h should be last night''s 0;'; end if;
  if h->'cron_failures' is distinct from '[]'::jsonb then bad := bad || ' cron_failures should be last night''s [];'; end if;
  if (h->>'cron_as_of')::timestamptz < now() - interval '9 hours' then bad := bad || ' cron_as_of should be last night''s backup;'; end if;
  if h->>'cron_note' is not null then bad := bad || ' cron_note should be absent when figures exist;'; end if;
  perform pg_temp.as_maintenance();

  -- a failed backup: one alert per ACTIVE system admin, none for the member or the suspended admin
  perform public.ops_record('backup', now() - interval '1 hour', false, 'pg_restore reported 3 error(s)', null);
  select count(*) into n from notifications where type = 'ops_alert';
  if n <> 1 then bad := bad || format(' a failed backup should alert exactly the one active admin, got %s;', n); end if;
  if not exists (select 1 from notifications where type = 'ops_alert' and user_id = sys and message like 'The nightly backup FAILED — pg_restore reported 3 error(s)%' and link = '/?tab=admin') then
    bad := bad || ' the alert text/link/recipient is wrong;'; end if;
  perform pg_temp.as_user(sys);
  h := public.get_system_health();
  if (h->'backup'->>'ok') is distinct from 'false' then bad := bad || ' after a failure the last backup should read ok=false;'; end if;
  if (h->>'backup_last_ok')::timestamptz < now() - interval '9 hours' then bad := bad || ' backup_last_ok should still be last night''s good run;'; end if;
  perform pg_temp.as_maintenance();

  -- a GOOD backup that carries failed scheduled jobs alerts too, naming the jobs; the figures reach the health line
  perform public.ops_record('backup', now() - interval '30 minutes', true, 'dump 1.5M; 0 FAIL', 36100000, 2,
    '[{"job": "tee-reminders", "at": "2026-12-24T08:00:00Z", "message": "boom"}, {"job": "round-email-tick", "at": "2026-12-24T07:50:00Z", "message": "bang"}]'::jsonb);
  if not exists (select 1 from notifications where type = 'ops_alert' and user_id = sys and message like '2 scheduled job run(s) failed in the last 24 h — tee-reminders, round-email-tick%') then
    bad := bad || ' failed scheduled jobs not announced with their names;'; end if;
  perform pg_temp.as_user(sys);
  h := public.get_system_health();
  if (h->>'cron_failed_24h')::int is distinct from 2 or jsonb_array_length(h->'cron_failures') <> 2 then bad := bad || ' the health line should carry the 2 failed jobs;'; end if;
  perform pg_temp.as_maintenance();

  -- a failed mirror alerts too, with its own words; recorded again the next night (same ran_at) it is neither duplicated nor re-announced
  perform public.ops_record('mirror', '2026-12-24 08:41+00', false, 'restore rolled back');
  perform public.ops_record('mirror', '2026-12-24 08:41+00', false, 'restore rolled back');
  if not exists (select 1 from notifications where type = 'ops_alert' and message like 'The staging mirror FAILED%') then bad := bad || ' mirror failure not announced;'; end if;
  select count(*) into n from notifications where type = 'ops_alert' and message like 'The staging mirror FAILED%';
  if n <> 1 then bad := bad || format(' the same mirror run announced %s times;', n); end if;
  select count(*) into n from ops_runs where job = 'mirror' and ran_at = '2026-12-24 08:41+00';
  if n <> 1 then bad := bad || format(' the same mirror run recorded %s times;', n); end if;

  -- members: no write, no read
  perform pg_temp.as_user(mem);
  if pg_temp.allowed($q$ select public.ops_record('backup', now(), true, 'x') $q$) then bad := bad || ' a member may call ops_record;'; end if;
  if pg_temp.allowed($q$ select public.ops_record('backup', now(), true, 'x', 1, 0, '[]'::jsonb) $q$) then bad := bad || ' a member may call ops_record (7 args);'; end if;
  if pg_temp.allowed($q$ select * from public.ops_runs $q$) then bad := bad || ' a member may read ops_runs;'; end if;
  perform pg_temp.as_maintenance();
  perform pg_temp.as_user(sys);
  if pg_temp.allowed($q$ select public.ops_record('backup', now(), true, 'x') $q$) then bad := bad || ' an admin may call ops_record directly;'; end if;
  if pg_temp.allowed($q$ select * from public.ops_runs $q$) then bad := bad || ' an admin may read ops_runs directly (the function is the only reader);'; end if;
  perform pg_temp.as_maintenance();

  if bad is distinct from '' then raise exception 'OPS_HEALTH_FAIL:%', bad; end if;
  raise notice 'OPS_HEALTH_PASS admins see backup/mirror/scheduled-job/size figures from ops_runs alone, members see nothing; a failed run or a failed scheduled job alerts active admins only; ops_record and ops_runs are postgres-only';
end $$;
rollback;
