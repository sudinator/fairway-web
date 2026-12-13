-- 0246: the hole-stats rule. Sand and penalties are unknown (null) on a hole with no stats, and default to none
-- (0 / false) on a hole where any stat — putts, fairway, a penalty, a bunker — was recorded. The 212.108 per-round
-- confirmation is gone. Disposable fixtures roll back.
begin;
insert into auth.users(id) values('24600000-0000-0000-0000-000000000001');
insert into profiles(id,display_name,account_status) values('24600000-0000-0000-0000-000000000001','Stats owner','active');
insert into rounds(id,user_id,course,status,played_at) values
 ('24600000-0000-0000-0000-000000000010','24600000-0000-0000-0000-000000000001','Rule card','final',current_date);
-- Written as the server's own paths write them (game posting and the personal save coalesce to 0/false).
-- BEGIN HOLE MATRIX (ci/test-hole-stats-parity.cjs runs these rows through lib/golf too)
insert into holes(round_id,hole_number,par,stroke_index,strokes,putts,fairway,penalties,sand) values
 ('24600000-0000-0000-0000-000000000010',1,4,1,5,null,null,0,false),     -- score only: unknown
 ('24600000-0000-0000-0000-000000000010',2,4,2,5,2,null,0,false),        -- putts: recorded, none
 ('24600000-0000-0000-0000-000000000010',3,4,3,5,null,'hit',null,null),  -- fairway: recorded, none
 ('24600000-0000-0000-0000-000000000010',4,4,4,6,null,null,1,false),     -- a penalty alone is a record
 ('24600000-0000-0000-0000-000000000010',5,4,5,5,null,null,0,true),      -- a bunker alone is a record
 ('24600000-0000-0000-0000-000000000010',6,3,6,3,null,null,null,null);   -- nothing: unknown
-- END HOLE MATRIX
do $$declare bad text; begin
 select string_agg(h.hole_number::text, ',') into bad from holes h
-- BEGIN EXPECTED
   join (values (1,null::int,null::boolean),(2,0,false),(3,0,false),(4,1,false),(5,0,true),(6,null,null)) v(n,p,s) on v.n=h.hole_number
-- END EXPECTED
  where h.round_id='24600000-0000-0000-0000-000000000010' and (h.penalties,h.sand) is distinct from (v.p,v.s);
 if bad is not null then raise exception 'FAIL: hole-stats rule on insert, holes %', bad; end if;
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='holes' and column_name in ('penalties','sand') and (column_default is not null or is_nullable<>'YES')) then
  raise exception 'FAIL: holes.penalties/sand still carry a default or NOT NULL'; end if;
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='rounds' and column_name='penalties_tracked') then
  raise exception 'FAIL: rounds.penalties_tracked still exists'; end if;
 if exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname in ('set_round_penalties_tracked','invalidate_penalty_confirmation','guard_penalty_confirmation')) then
  raise exception 'FAIL: a retired penalty-confirmation function still exists'; end if;
 if has_function_privilege('authenticated','public.normalize_hole_stats()','execute') or has_function_privilege('anon','public.normalize_hole_stats()','execute') then
  raise exception 'FAIL: normalize_hole_stats is executable by members or visitors'; end if;
end $$;
-- The member's own edits go through the same rule.
select set_config('request.jwt.claim.sub','24600000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.claim_scoring_device('24600000-0000-0000-0000-000000000099',null,false);
select set_config('request.headers','{"x-bnn-scoring-device":"24600000-0000-0000-0000-000000000099"}',true);
update holes set putts=2 where round_id='24600000-0000-0000-0000-000000000010' and hole_number=1;
update holes set putts=null where round_id='24600000-0000-0000-0000-000000000010' and hole_number=2;
update holes set penalties=0 where round_id='24600000-0000-0000-0000-000000000010' and hole_number=4;
do $$begin
 if (select (penalties,sand) from holes where round_id='24600000-0000-0000-0000-000000000010' and hole_number=1) is distinct from (0,false) then
  raise exception 'FAIL: adding putts did not make sand/penalties none'; end if;
 if (select (penalties,sand) from holes where round_id='24600000-0000-0000-0000-000000000010' and hole_number=2) is distinct from (null::int,null::boolean) then
  raise exception 'FAIL: clearing the only stat left a default zero behind'; end if;
 if (select (penalties,sand) from holes where round_id='24600000-0000-0000-0000-000000000010' and hole_number=4) is distinct from (null::int,null::boolean) then
  raise exception 'FAIL: a bare zero penalty with no other stat was kept as a record'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','',true);
-- The backfill statement 0246 ran over history: legacy default zeros become unknown, recorded holes keep their zero.
alter table holes disable trigger normalize_hole_stats;
update holes set penalties=0, sand=false where round_id='24600000-0000-0000-0000-000000000010' and hole_number in (2,6);
update holes set penalties=null, sand=null where round_id='24600000-0000-0000-0000-000000000010' and hole_number=3;
alter table holes enable trigger normalize_hole_stats;
update public.holes set penalties = penalties
 where round_id='24600000-0000-0000-0000-000000000010' and case when putts is not null or fairway is not null or coalesce(penalties, 0) > 0 or coalesce(sand, false)
            then penalties is null or sand is null
            else penalties is not null or sand is not null end;
do $$begin
 if exists(select 1 from holes where round_id='24600000-0000-0000-0000-000000000010' and hole_number in (2,6) and (penalties is not null or sand is not null)) then
  raise exception 'FAIL: backfill kept a legacy default zero as a record'; end if;
 if (select (penalties,sand) from holes where round_id='24600000-0000-0000-0000-000000000010' and hole_number=3) is distinct from (0,false) then
  raise exception 'FAIL: backfill left a recorded hole unknown'; end if;
 raise notice 'HOLE_STATS_RULE_PASS insert rule (score-only, putts, fairway, penalty, bunker, nothing), member edits, backfill, defaults dropped, confirmation retired, trigger not callable';
end $$;
rollback;
