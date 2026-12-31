-- 0273_club_story_at_nine.sql — 212.216 (owner, Dec 31 2026: "for next year, lets release the season summary and club summary at the same time - 9am").
-- The club's year story is queued December 31 at 14:00 UTC (9 a.m. Eastern, standard time), with Season Wrapped (0180). It was 17:00 (0256).
-- 2026's own story keeps its noon, so this can be run at any time, also on the day itself: the job wakes at both hours and works at one of them.
-- AUTHORIZATION: no change (queue_club_reports is service_role only; the job runs as its owner). Idempotent; safe to re-run.
-- TESTS: ci/assert-club-story-at-nine.sql
begin;
create or replace function public.club_story_due(p_at timestamptz)
returns boolean language sql immutable set search_path = public as $$
  select extract(month from p_at at time zone 'UTC') = 12 and extract(day from p_at at time zone 'UTC') = 31
     and extract(hour from p_at at time zone 'UTC') = case when extract(year from p_at at time zone 'UTC') = 2026 then 17 else 14 end
$$;
comment on function public.club_story_due(timestamptz) is '0273: the hour the club''s year story is queued: 14:00 UTC on December 31, and 17:00 in 2026';
revoke all on function public.club_story_due(timestamptz) from public, anon, authenticated;
grant execute on function public.club_story_due(timestamptz) to service_role;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'club-year-story';
    perform cron.schedule('club-year-story', '0 14,17 31 12 *',
      $job$select public.queue_club_reports(extract(year from now())::int || '-YEAR', extract(year from now())::int::text, make_date(extract(year from now())::int, 1, 1), make_date(extract(year from now())::int, 12, 31)) where public.club_story_due(now())$job$);
  end if;
end $$;
select public.record_migration('0273_club_story_at_nine');
commit;
