-- 0275_friction_rounds_open.sql
-- 212.221 (found by clicking every admin page, Jan 1, 2027). Admin → Friction review → Review on a duplicate or doubled-draft flag always answered
-- "Couldn't load these rounds (error code 42702)", since 0092. Inside get_friction_rounds, "order by sc desc, created_at asc" could mean the round's
-- created_at or the function's own output column of the same name, and Postgres refuses to guess. Every column now says whose it is. Nothing else changes.
-- AUTHORIZATION: unchanged: system admins only, checked first. The grants from 0092 stay as they are (create or replace keeps them).
-- TESTS: ci/assert-friction-rounds.sql
-- Safe to run again.

create or replace function public.get_friction_rounds(p_id uuid)
returns table(round_id uuid, course text, created_at timestamptz, scored integer, gross integer, status text, recommended boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    with ids as (select unnest(f.round_ids) as rid from public.friction_items f where f.id = p_id),
    r as (
      select ro.id as r_id, ro.course as r_course, ro.created_at as r_at, coalesce(ro.status, 'final') as r_status, ro.gross_score as r_gross,
             (select count(*) from public.holes h where h.round_id = ro.id and h.strokes is not null)::int as r_scored
        from public.rounds ro join ids on ids.rid = ro.id
    )
    select r.r_id, r.r_course, r.r_at, r.r_scored, r.r_gross, r.r_status,
           (r.r_id = (select b.r_id from r b order by b.r_scored desc, b.r_at asc limit 1))
      from r order by r.r_at;
end $$;

select public.record_migration('0275_friction_rounds_open');
