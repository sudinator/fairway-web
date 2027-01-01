#!/usr/bin/env bash
# Replay the ENTIRE committed migration chain on a plain PostgreSQL 16 (with pg_cron) and run the
# same assertion files ci/test_fresh_db_rebuild.sh runs, in the same order. No Docker, no Supabase
# CLI: about 90 seconds. This is what should run before any drop that adds a migration or an
# assertion file. The GitHub fresh-Supabase rebuild is still the final gate; this catches what it
# would catch, locally, first.
#
#   BNN_SCRATCH_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres bash ci/test_fresh_db_local.sh
#
# Requires: postgresql-16, postgresql-16-cron with shared_preload_libraries='pg_cron' and
# cron.database_name set to the scratch database name below (bnn_local_chain).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python3 "$ROOT/ci/check_recurrence_guards.py"
# Run from a scratch directory exactly as ci/test_fresh_db_rebuild.sh does (cd "$TMP"), so anything
# that silently depends on the working directory fails HERE, not in GitHub. 196.0's freshness sync
# did exactly that.
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT; cd "$TMP"
ADMIN_URL="${BNN_SCRATCH_DATABASE_URL:?set BNN_SCRATCH_DATABASE_URL to a superuser connection on a scratch server}"
DB="bnn_local_chain"
# pg_cron's launcher keeps a session on cron.database_name; end it so the drop can proceed (it reconnects).
psql "$ADMIN_URL" -X -q -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$DB' and pid <> pg_backend_pid();" >/dev/null
psql "$ADMIN_URL" -X -q -v ON_ERROR_STOP=1 -c "drop database if exists $DB with (force)" -c "create database $DB"
DB_URL="${ADMIN_URL%/*}/$DB"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/ci/local_supabase_shim.sql" >/dev/null
# 212.219: the way Supabase (and so GitHub's rebuild) is set up: migrations and tests run as "postgres", which owns the schema but is NOT a superuser.
# Used when the scratch server's superuser is called supabase_admin (initdb -U supabase_admin). A test that only a superuser can run fails here too.
if [ "$(psql "$ADMIN_URL" -X -Atc 'select current_user')" = "supabase_admin" ]; then
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/ci/local_supabase_owner.sql" >/dev/null
  DB_URL="${DB_URL/supabase_admin/postgres}"; echo "running as postgres, not a superuser (as on Supabase)"
fi
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/ci/fresh_db_bootstrap.sql" >/dev/null
n=0
for m in $(python3 "$ROOT/ci/list_ordered_migrations.py" "$ROOT"); do
  n=$((n+1))
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$m" >/dev/null 2>/tmp/bnn_local_chain.err || { echo "FAILED at migration #$n $(basename "$m")"; grep -v NOTICE /tmp/bnn_local_chain.err | head; exit 1; }
done
echo "applied $n migrations"
# Same files, same order as ci/test_fresh_db_rebuild.sh (the concurrency test needs the CLI stack and is skipped).
for f in assert-historical-baseline-columns assert-core-rls-live assert-core-rls-behavior assert-profile-privileges \
         assert-personal-round-persistence assert-primary-scoring-device assert-notifications assert-course-reviews assert-admin-course-status assert-push-device-health assert-live-lineup assert-no-rpc-overloads assert-readable-live-links assert-finish-game-clocks assert-season-wrapped assert-security-posture assert-course-freshness-integrity assert-game-structure-atomic assert-course-versions assert-course-status-view assert-game-recap-announce assert-account-signup assert-account-merge assert-no-app-call-to-revoked assert-season-wrapped-active assert-course-selective assert-round-email assert-guest-scoring assert-club-reports assert-merge-guards assert-active-accounts assert-email-announce assert-club-requests assert-support-visit assert-notification-links assert-admin-reads-clubs assert-scramble assert-anon-boundary assert-member-privileges assert-policy-review assert-club-isolation assert-team-rounds assert-security-contract-state assert-course-field assert-retired-functions assert-log-retention assert-live-skins assert-structure-behaviour assert-create-game-complete assert-create-game-announce assert-draft-private assert-group-changes-after-scores assert-setup-locks assert-game-permissions assert-organizer-group-scoring assert-score-owner assert-posted-rounds assert-profile-flags assert-test-clubs assert-name-change assert-club-round-standings assert-agreed-audit-fixes assert-game-reset-fencing \
         assert-game-round-manual-handicap assert-match-length-roundtrip assert-course-api-checks assert-daily-stale-games assert-analytics-quality assert-penalty-tracking assert-start-hole assert-scoring-takeover assert-side-start-hole assert-my-data-exports assert-deleted-game-truth assert-lowdown assert-test-club-rounds assert-test-club-island assert-ops-health assert-trip-signups assert-cup-pairings assert-tee-invites-kinds assert-plays-along assert-session-final assert-uneven-cup-workflow assert-singles-double-up assert-uneven-colosseum assert-tee-time-changes assert-cup-final assert-replace-player assert-matchups-decide assert-waitlist assert-club-admins-fix-scores assert-cup-tee-times-takeover-resets assert-friction-rounds assert-side-contest-field assert-bet-terms assert-club-merge assert-club-story-at-nine assert-scores-in-order assert-nine-hole-handicaps; do
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/ci/$f.sql" >/dev/null 2>/tmp/bnn_local_chain.err || { echo "FAILED $f.sql"; grep -i "ERROR\|DETAIL\|CONTEXT" /tmp/bnn_local_chain.err | head -5; exit 1; }
  echo "ok   $f.sql"
done
BNN_DISPOSABLE_DATABASE=1 bash "$ROOT/ci/test_daily_stale_concurrency.sh" "$DB_URL"
# 211.2: THE SECURITY CONTRACT — every table, rule, permission and privileged function, against the snapshot.
node "$ROOT/ci/check_db_columns.cjs" "$DB_URL"   # 212.220: every table and column the app reads, filters or sorts by is there
python3 "$ROOT/ci/check_security_contract.py" "$DB_URL" || { echo "FAILED security contract"; exit 1; }
for mode_and_exit in ok:0 midquota:2 drift:1 ledgerdown:2 freshness:0; do
  HARNESS_DB_URL="$DB_URL" HARNESS_MODE="${mode_and_exit%%:*}" HARNESS_EXPECT_EXIT="${mode_and_exit##*:}" COURSE_CHECK_BUDGET=5 \
    node "$ROOT/ci/external/contract-harness.mjs" >/dev/null || { echo "FAILED harness $mode_and_exit"; exit 1; }
  echo "ok   harness $mode_and_exit"
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c "update public.course_api_checks set last_success_at = last_success_at - interval '8 days', last_checked_at = last_checked_at - interval '8 days', last_status = case when last_status = 'claimed' then 'error' else last_status end;"
done
echo "PASS: full migration chain + rebuild assertions on local PostgreSQL"
