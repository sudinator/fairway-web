-- assert-club-story-at-nine.sql — 0273: the club's year story at 9 a.m. Eastern with Season Wrapped, from 2027; 2026's stays at noon. Once a year, never twice.
do $$
declare t record;
begin
  for t in select * from (values ('2026-12-31 14:00+00', false), ('2026-12-31 17:00+00', true), ('2027-12-31 14:00+00', true), ('2027-12-31 14:00:03+00', true), ('2027-12-31 17:00+00', false), ('2028-12-31 14:00+00', true), ('2027-12-30 14:00+00', false)) v(at, want) loop
    if public.club_story_due(t.at::timestamptz) is distinct from t.want then raise exception 'FAIL: due at % is not %', t.at, t.want; end if;
  end loop;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if (select count(*) from cron.job where jobname = 'club-year-story' and schedule = '0 14,17 31 12 *' and command like '%club_story_due(now())%') <> 1 then raise exception 'FAIL: the job'; end if;
  end if;
  raise notice 'CLUB_STORY_AT_NINE_PASS';
end $$;
