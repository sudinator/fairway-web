-- ci/backup_cron_health.sql — 212.156
-- Read-only, run against PRODUCTION by .github/workflows/backup-production.yml: every scheduled
-- (pg_cron) job run in the last 24 hours that did not succeed, newest first, then one line per job
-- that ran and succeeded. The database runs 13 timed jobs (Season Wrapped on Dec 31, the club
-- reports, reminders, purges); Postgres records each run in cron.job_run_details and nothing else
-- reads it, so until this a failed job's only symptom was its absence.
-- Output: status | job | started (ET) | message. Read with psql -At -F '|'.
with runs as (
  select j.jobname, d.status, d.start_time, left(regexp_replace(coalesce(d.return_message, ''), '[|\n]+', ' ', 'g'), 160) as message
  from cron.job_run_details d
  join cron.job j on j.jobid = d.jobid
  where d.start_time > now() - interval '24 hours'
)
, lines as (
  select status, jobname, start_time, message from runs where status <> 'succeeded'
  union all
  select 'succeeded', jobname, max(start_time), count(*) || ' run(s)' from runs where status = 'succeeded' group by jobname
)
select status, jobname, to_char(start_time at time zone 'America/New_York', 'Mon DD HH24:MI'), message
from lines
order by (status <> 'succeeded') desc, start_time desc;
