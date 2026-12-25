-- 0256_club_year_story.sql — 212.168: the club's year as a story ("Club 2026"), published December 31 at noon Eastern.
-- TESTS: ci/assert-club-reports.sql
-- AUTHORIZATION: queue_club_reports, save_club_report and due_club_report_emails recreated with the same grants
-- (service_role only); one more pg_cron job. Contract: unchanged.
--
-- Owner (Dec 24 2026): "we should have a year end club summary — something like what the club did in 2026 …
-- viewable on the app like a story … we should plan on sending Dec 31st as well." It is a third club-report
-- period, `<year>-YEAR` (January 1 – December 31), built by the same server pipeline (queue → the round-email tick
-- builds the snapshot with lib/club-report, which adds the year extras → save_club_report). What differs:
--   * the notification says it is the club's story and links /?clubstory=<year>&club=<id>, which the app opens as
--     the story (components/club-story);
--   * it is NEVER emailed — it lives in the app (due_club_report_emails skips it);
--   * the job runs December 31 at 17:00 UTC (noon Eastern, standard time), three hours after Season Wrapped's 9 a.m.
--     push, so members get two moments rather than one buried under the other;
--   * a TEST club (App Testing) never gets a report queued at all — 212.158's island rule, applied to every period
--     (0231 already kept its emails from going out).
-- Idempotent; safe to re-run.
begin;

create or replace function public.queue_club_reports(p_key text, p_label text, p_from date, p_to date)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  if not public.round_email_server_session() then raise exception 'club reports are queued by the server' using errcode = '42501'; end if;
  insert into club_reports(group_id, period_key, period_label, period_from, period_to)
  select g.id, p_key, p_label, p_from, p_to from groups g
   where g.status = 'active'
     and not coalesce(g.is_test, false)   -- 212.168: a test club is an island — no report, no story, no notification
     and exists (select 1 from games x where x.group_id = g.id and x.status = 'ended' and x.played_at::date between p_from and p_to)
  on conflict (group_id, period_key) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.queue_club_reports(text, text, date, date) from public, anon, authenticated;
grant execute on function public.queue_club_reports(text, text, date, date) to service_role;

create or replace function public.save_club_report(p_report uuid, p_snapshot jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_year text;
begin
  if not public.round_email_server_session() then raise exception 'club reports are saved by the server' using errcode = '42501'; end if;
  select * into r from club_reports where id = p_report for update;
  if not found then raise exception 'report not found' using errcode = 'P0002'; end if;
  update club_reports set snapshot = p_snapshot, published_at = coalesce(published_at, now()) where id = p_report;
  if r.notified_at is null then
    v_year := substring(r.period_key from '^(\d{4})-YEAR$');
    insert into notifications(user_id, group_id, type, message, link)
    select gm.user_id, r.group_id, 'club_report',
           case when v_year is not null
                then coalesce((select g.name from groups g where g.id = r.group_id), 'Your club') || '''s ' || v_year || ' story is ready — tap to see what the club did this year.'
                else 'Your club''s report for ' || r.period_label || ' is ready — tap to see it.' end,
           case when v_year is not null then '/?clubstory=' || v_year || '&club=' || r.group_id::text
                else '/?tab=groups&club=' || r.group_id::text end
      from group_members gm join profiles p on p.id = gm.user_id
     where gm.group_id = r.group_id and gm.status = 'active' and gm.user_id is not null and p.account_status = 'active';
    update club_reports set notified_at = now() where id = p_report;
  end if;
end $$;
revoke all on function public.save_club_report(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_club_report(uuid, jsonb) to service_role;

-- The year edition is never emailed: it is the in-app story. (0231's rule stays: a test club's report is never sent.)
create or replace function public.due_club_report_emails(p_limit integer default 20)
returns table (report_id uuid, user_id uuid, email text, display_name text, group_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_mode text;
begin
  if not public.round_email_server_session() then raise exception 'club report emails are sent by the server' using errcode = '42501'; end if;
  select coalesce(value->>'recipients', 'owner') into v_mode from app_settings where key = 'club_reports';
  return query
  select r.id, p.id, p.email, p.display_name, r.group_id
    from club_reports r
    join groups g on g.id = r.group_id and not g.is_test   -- 0231: a test club's report is never sent
    join profiles p on p.account_status = 'active' and p.club_report_emails and p.email is not null
   where r.snapshot is not null and r.published_at > now() - interval '14 days'
     and r.period_key !~ '^\d{4}-YEAR$'
     and (
       (coalesce(v_mode, 'owner') = 'everyone' and exists (select 1 from group_members gm where gm.group_id = r.group_id and gm.user_id = p.id and gm.status = 'active'))
       or (coalesce(v_mode, 'owner') <> 'everyone' and coalesce(p.is_owner, false))
     )
     and not exists (select 1 from club_report_email_log l where l.report_id = r.id and l.user_id = p.id and (l.status = 'sent' or l.at > now() - interval '1 hour'))
   order by r.published_at
   limit greatest(1, least(coalesce(p_limit, 20), 100));
end $$;
revoke all on function public.due_club_report_emails(integer) from public, anon, authenticated;
grant execute on function public.due_club_report_emails(integer) to service_role;

-- December 31, 17:00 UTC = noon Eastern (standard time): queue the year edition for every club with games this year.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'club-year-story';
    perform cron.schedule('club-year-story', '0 17 31 12 *',
      $job$select public.queue_club_reports(extract(year from now())::int || '-YEAR', extract(year from now())::int::text, make_date(extract(year from now())::int, 1, 1), make_date(extract(year from now())::int, 12, 31))$job$);
  end if;
end $$;

select public.record_migration('0256_club_year_story');
commit;
