-- docs/sql/repair_test_club_rounds_212157.sql — one-time data repair for 212.157 (migration 0251).
-- Rounds posted from test-club (App Testing) games since migration 0109 — the posting function lost its
-- test-club guard there — and any personal round logged while a test club was the active club.
-- They are SOFT-deleted (deleted_at = now()): every reader and summary already ignores deleted_at rows,
-- and the rows stay recoverable. Run in the Supabase SQL editor: STAGING first, then PRODUCTION, after an
-- on-demand backup (Actions → backup-production → Run workflow).
--
-- 1. LOOK FIRST (read-only): how many, whose, which games.
select r.id, r.user_id, p.display_name, r.played_at::date, r.course, r.gross_score, g.code as game_code, gr.name as club
  from public.rounds r
  left join public.games g on g.id = r.game_id
  left join public.groups gr on gr.id = coalesce(r.group_id, g.group_id)
  left join public.profiles p on p.id = r.user_id
 where r.deleted_at is null
   and (public.is_test_group(r.group_id) or public.is_test_group(g.group_id))
 order by r.played_at desc;

-- 2. REPAIR: soft-delete them. Returns the rows it touched.
update public.rounds r
   set deleted_at = now()
 where r.deleted_at is null
   and (public.is_test_group(r.group_id) or public.is_test_group((select group_id from public.games where id = r.game_id)))
returning r.id, r.user_id, r.played_at::date, r.game_id;

-- 3. CONFIRM: must return 0.
select count(*) as test_club_rounds_still_live
  from public.rounds r
 where r.deleted_at is null
   and (public.is_test_group(r.group_id) or public.is_test_group((select group_id from public.games where id = r.game_id)));
