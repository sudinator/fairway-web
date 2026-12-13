-- 0246_hole_stats_recorded_rule.sql
-- 212.148 (owner, Dec 12): "the default state is null for both sand and penalties — and if a hole gets stats recorded,
-- then the state for sand and penalties gets changed to 0 (ie no sand or penalties) since it was not actively selected.
-- apply this same logic all the way to the beginning." Replaces 212.108's per-round "I recorded penalties on every
-- hole" confirmation (0236/0240), which asked the member to vouch for what the card can already show.
--
-- THE RULE (one definition, here and in lib/golf.ts holeStatsRecorded):
--   a hole has stats recorded when it has putts, a fairway result, a penalty (>0) or a greenside bunker;
--   recorded     -> penalties = coalesce(penalties, 0), sand = coalesce(sand, false)   (untouched = none)
--   not recorded -> penalties = null, sand = null                                     (unknown, not zero)
-- A bare 0 penalties / false sand with nothing else on the hole is the old default, not evidence, so it is unknown.
--
--   1. holes.penalties and holes.sand lose their 0/false defaults; sand becomes nullable.
--   2. normalize_hole_stats (BEFORE INSERT OR UPDATE on holes, INVOKER, no grants) applies the rule to every write —
--      the personal-round save, game posting (whose bodies still coalesce to 0/false), admin edits — so no write
--      path needs changing and none can store a default zero as a real one.
--   3. Backfill: every existing hole, back to the first round, is rewritten by the same rule. Only penalties/sand
--      change; strokes are untouched, so stale-round tracking (track_stale_score_change) does not fire.
--   4. The confirmation is retired: rounds.penalties_tracked, set_round_penalties_tracked, the
--      invalidate_penalty_confirmation trigger and guard_penalty_confirmation are dropped.
-- Penalty stats (lib/round-penalties.ts): a per-hole rate across every hole with stats, shown per 18 holes, plus a
-- par-3 rule in the stats code only; the penalty-free badge needs a complete card whose every hole counts.
-- game_players.penalties/sand (live arrays) are unchanged; they pass through this rule when posted to holes.
-- AUTHORIZATION: no grants or policies added. One authenticated EXECUTE (set_round_penalties_tracked) removed.
-- TESTS: ci/assert-penalty-tracking.sql (rewritten for the rule); the fresh-database chain.
begin;

-- 4 first: the old invalidation trigger would otherwise fire on every backfilled row.
drop trigger if exists invalidate_penalty_confirmation on public.holes;
drop trigger if exists trg_guard_penalty_confirmation on public.rounds;
drop function if exists public.set_round_penalties_tracked(uuid, boolean, jsonb);
drop function if exists public.invalidate_penalty_confirmation();
drop function if exists public.guard_penalty_confirmation();
alter table public.rounds drop column if exists penalties_tracked;

-- 1
alter table public.holes alter column penalties drop default;
alter table public.holes alter column sand drop default;
alter table public.holes alter column sand drop not null;

-- 2
create or replace function public.normalize_hole_stats() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if new.putts is not null or new.fairway is not null or coalesce(new.penalties, 0) > 0 or coalesce(new.sand, false) then
    new.penalties := coalesce(new.penalties, 0);
    new.sand := coalesce(new.sand, false);
  else
    new.penalties := null;
    new.sand := null;
  end if;
  return new;
end $$;
revoke all on function public.normalize_hole_stats() from public, anon, authenticated;
drop trigger if exists normalize_hole_stats on public.holes;
create trigger normalize_hole_stats before insert or update on public.holes
  for each row execute function public.normalize_hole_stats();

-- 3 (only rows the rule changes; the trigger computes the values)
update public.holes set penalties = penalties
 where case when putts is not null or fairway is not null or coalesce(penalties, 0) > 0 or coalesce(sand, false)
            then penalties is null or sand is null
            else penalties is not null or sand is not null end;

select public.record_migration('0246_hole_stats_recorded_rule');
commit;
