#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python3 "$ROOT/ci/check_recurrence_guards.py"
TMP="$(mktemp -d)"
cleanup() {
  local result=$?
  # Preserve database evidence BEFORE cleanup removes the temporary container.
  # Keep normal successful runs quiet; diagnostics must not mask the test status.
  if [ "$result" -ne 0 ]; then
    echo "::group::Fresh database failure diagnostics"
    local db_project_id=""
    if [ -f "$TMP/supabase/config.toml" ]; then
      db_project_id=$(sed -n 's/^project_id = "\(.*\)"/\1/p' "$TMP/supabase/config.toml")
    fi
    if [ -n "$db_project_id" ] && command -v docker >/dev/null 2>&1; then
      local db_container="supabase_db_$db_project_id"
      docker inspect --format 'Database {{.Name}}: status={{.State.Status}} oom_killed={{.State.OOMKilled}} exit_code={{.State.ExitCode}} error={{.State.Error}}' "$db_container" || true
      docker logs --tail 100 "$db_container" 2>&1 || true
    fi
    echo "::endgroup::"
  fi
  if [ -d "$TMP/supabase" ]; then
    (cd "$TMP" && supabase stop --no-backup >/dev/null 2>&1) || true
  fi
  rm -rf "$TMP"
  return "$result"
}
trap cleanup EXIT

cd "$TMP"
supabase init >/dev/null
# 212.16: GitHub's container registry (ghcr.io) rate-limits image downloads ("toomanyrequests"), and the Supabase CLI
# retries only twice (4s, 8s) before giving up — so the rebuild failed before a single migration ran. Retry the START
# patiently (15s, 30s, 60s, then 120s, up to 8 attempts — the CLI needs several images); downloaded layers stay cached,
# so each attempt continues where the last stopped. 212.18: the workflow also keeps the images between runs.
# Only a registry rate limit is retried: any other failure (a migration error, say) fails at once, as it should.
attempt=1
until supabase db start 2>&1 | tee /tmp/supabase-db-start.log; [ "${PIPESTATUS[0]}" -eq 0 ]; do
  if ! grep -qiE "toomanyrequests|rate limit|429" /tmp/supabase-db-start.log || [ "$attempt" -ge 8 ]; then
    echo "supabase db start failed (attempt $attempt)" >&2
    exit 1
  fi
  wait_s=$(( 15 * (1 << (attempt - 1)) )); [ "$wait_s" -gt 120 ] && wait_s=120
  echo "Container registry rate limit — waiting ${wait_s}s, then retrying (attempt $((attempt + 1)) of 8)"
  supabase stop --no-backup >/dev/null 2>&1 || true
  sleep "$wait_s"
  attempt=$((attempt + 1))
done
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"

psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/fresh_db_bootstrap.sql" >/dev/null

mapfile -t MIGRATIONS < <(
  python3 "$ROOT/ci/list_ordered_migrations.py" "$ROOT"
)
if [ "${#MIGRATIONS[@]}" -eq 0 ]; then
  echo "Fresh database reconstruction: FAIL - no migrations found" >&2
  exit 1
fi
for migration in "${MIGRATIONS[@]}"; do
  echo "Applying $(basename "$migration")"
  psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$migration" >/dev/null
done

psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-historical-baseline-columns.sql"

# Production-safe structural read-only gate: table RLS state, 60 policy identities/metadata, grants.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-core-rls-live.sql"

# Disposable-only behavioral proof: execute real authorization outcomes under authenticated RLS.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-core-rls-behavior.sql"

# Profile insert/update privilege boundary, owner RPC and exactly-once audit.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-profile-privileges.sql"

# Atomic personal-round save/discard, authenticated RLS and rollback proof.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-personal-round-persistence.sql"

# Primary-device gate across personal/game scores, stats and SECURITY DEFINER Alternate Shot.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-primary-scoring-device.sql"

# 0165: every notification writer executed on real rows; exact message text asserted.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-notifications.sql"

# 0167: course review queue (reopen on new diff, cross-club scoping, server-side apply).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-reviews.sql"

# 0169: Admin course-status view.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-admin-course-status.sql"

# 0170: push device health (failing vs dormant, prune).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-push-device-health.sql"

# 0173: public live line-up read.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-live-lineup.sql"

# Audit guard: no app-callable RPC with two signatures (PGRST203).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-no-rpc-overloads.sql"

# 0178: readable live links for the scorecard and competition pages.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-readable-live-links.sql"

# 0179: ending a game closes running clocks without tripping the reset fence.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-finish-game-clocks.sql"

# 0180: Season Wrapped club aggregates and the Dec 31 notification.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-season-wrapped.sql"

# 0182: every public table has RLS; and ci/public_tables.json lists EXACTLY the tables the migrations
# create (the live parity check uses that list to catch tables made by hand on production).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-security-posture.sql"

# 0183: course freshness — no browser-supplied data; approve an exact revision of an unchanged course.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-freshness-integrity.sql"

# 0184: teams, groups and foursomes apply together or not at all.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-game-structure-atomic.sql"

# 0186: course history and restore.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-versions.sql"

# 0187: the course status view.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-status-view.sql"

# 0188: completion announcements.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-game-recap-announce.sql"

# 0189: sign-up approval and the duplicate check.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-account-signup.sql"

# 0190: merge-then-remove, suspend/restore, empty-only remove; the registry covers every account column.
# 208.2: the database build and extensions, for diagnosing a crash seen at this test on Supabase's image.
psql "$DB_URL" -X -A -t -c "select version()" || true
# 209.1: the exact Supabase database image (17.6.1.111 has the supautils crash; >= 17.6.1.121 is fixed).
if command -v docker >/dev/null 2>&1; then docker ps --format '{{.Image}}' | grep -i 'supabase/postgres\|cli/postgres' | sed 's/^/Supabase database image: /' || true; fi
psql "$DB_URL" -X -A -t -c "select string_agg(extname || ' ' || extversion, ', ' order by extname) from pg_extension" || true
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-account-merge.sql"

# 208.4: server-only functions are unreachable by app roles — checked by privilege, never by calling.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-no-app-call-to-revoked.sql"

# 0191: Season Wrapped to active members only; the dry run.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-season-wrapped-active.sql"

# 0192: apply selected course changes.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-selective.sql"

# 0193: round-summary email — who and when.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-round-email.sql"

# 0194: guests are scored by the people playing with them.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-guest-scoring.sql"

# 0195: publishing club reports.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-reports.sql"

# 0196: merge and suspend guards.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-merge-guards.sql"

# 0197: approved accounts only; the provider baseline.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-active-accounts.sql"

# 0198: round emails never disappear; announcements can be retried.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-email-announce.sql"

# 0199: club requests.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-requests.sql"

# 0200: a support visit is not a join.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-support-visit.sql"

# 0201: every notification link opens a screen the app knows.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-notification-links.sql"

# 0202: system admins read every club and membership.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-admin-reads-clubs.sql"

# 0203: scramble team scores.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-scramble.sql"

# 0205: signed-out visitors — no tables, only the live-link functions.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-anon-boundary.sql"

# 0206: members' privileges match their row rules; approved-accounts rule everywhere members write.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-member-privileges.sql"

# 0207: the access-rule review's fixes.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-policy-review.sql"

# 211.5: CROSS-CLUB ISOLATION — a Club B member reads / changes / deletes / adds nothing in Club A (24 tables).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-isolation.sql"

# 0213: team rounds count as played (Season Wrapped, the team-round email).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-team-rounds.sql"

# 0214: the security contract's state, server only.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-security-contract-state.sql"

# 0215: club course averages — averages only, anonymous, own club only.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-field.sql"

# 0216: hand-made functions retired.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-retired-functions.sql"

# 0217: log retention — archived, then removed.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-log-retention.sql"

# 0218: the live feed carries the skins setting.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-live-skins.sql"

# 212.39: what Manage Game stores for every format (one-step creation, phase 1).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-structure-behaviour.sql"

# 0219: the one-step server step stores exactly the two-step record; its notifications, finish-later, all-or-nothing, permissions.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-create-game-complete.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-create-game-announce.sql"

# 0220: a saved draft is private at the server until it is sent.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-draft-private.sql"

# 0221: once scoring has started, the server refuses the group changes the app refuses.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-group-changes-after-scores.sql"

# 0222: the server refuses every setup change the app refuses (rules 1–11), and late scores on an ended game.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-setup-locks.sql"

# 0223: who can do what to a game matches the app (organizer; system admins for setup); every game function classified.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-game-permissions.sql"

# 0226: the organizer takes over any group's scoring and hands it back.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-organizer-group-scoring.sql"

# 0227: who may change a player's score matches the app (the row's owner only).
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-score-owner.sql"

# 0228: a round posted from a game can't be changed or deleted directly by its player.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-posted-rounds.sql"

# 0229: is_test and deactivation on a profile are a system admin's.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-profile-flags.sql"

# 0231: a test club's report is never emailed.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-test-clubs.sql"

# 0232: a name change reaches every game row.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-name-change.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-round-standings.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-agreed-audit-fixes.sql"
psql "$DB_URL" -X -tA -c "select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') order by 1" > /tmp/bnn_chain_tables.txt
python3 - "$ROOT/ci/public_tables.json" /tmp/bnn_chain_tables.txt <<'PY'
import json, sys
listed = set(json.load(open(sys.argv[1]))["tables"]); chain = {l.strip() for l in open(sys.argv[2]) if l.strip()}
if listed != chain:
    print("ci/public_tables.json out of sync with the migrations:")
    print("  created by migrations, not listed:", sorted(chain - listed)); print("  listed, not created:", sorted(listed - chain)); sys.exit(1)
print(f"public table list: in sync ({len(chain)} tables)")
PY

# Reset fencing: real SQL outcomes plus separate-connection concurrency barriers.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-game-reset-fencing.sql"
BNN_RESET_TEST_DATABASE_URL="$DB_URL" python3 "$ROOT/ci/test-game-reset-concurrency.py"

# 192.19: game posting preserves manual handicaps on both insert/repost paths.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-game-round-manual-handicap.sql"

# Execute the full configured-game length round trip, score lock and reset/re-entry behavior.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-match-length-roundtrip.sql"

# The daily course-check claim (0156): budget, remainder, idling, ageing, oldest-first, the cap,
# retention of last-known values, and the permission boundary.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-course-api-checks.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-daily-stale-games.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-analytics-quality.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-penalty-tracking.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-start-hole.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-scoring-takeover.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-side-start-hole.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-my-data-exports.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-deleted-game-truth.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-lowdown.sql"
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-test-club-rounds.sql"   # 0251: a test club never posts rounds
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-nine-hole-handicaps.sql"   # 0271: nine-hole handicaps, on the row and posted
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-test-club-island.sql"   # 212.158: the test club is an island
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-ops-health.sql"   # 0252: health line + failed-job alert
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-trip-signups.sql"   # 0258: trip-only tee times, session from a tee time, captains
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-cup-pairings.sql"   # 0259: captains plan a session's matchups
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-tee-invites-kinds.sql"   # 0260: invite-only tee times, invite more / open up, types per club
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-plays-along.sql"   # 0261: plays along; logged session match-count changes
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-session-final.sql"   # 0262: closed tee time, final session, who is in a round
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-uneven-cup-workflow.sql"   # 212.190: the uneven Cup, end to end
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-singles-double-up.sql"   # 0263: singles double-up
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-uneven-colosseum.sql"   # 212.195: a 5 v 4 Colosseum
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-tee-time-changes.sql"   # 0264: a changed tee time is told, with each group's time
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-cup-final.sql"   # 0265: a Ryder Cup ends, and is told once
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-replace-player.sql"   # 0265: replace a player before the round
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-matchups-decide.sql"   # 0266: the matchups decide a Cup session's matches
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-waitlist.sql"   # 0267: the waitlist isn't playing; group times and last scores in the public feeds
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-story-at-nine.sql"   # 0273: the club's year story at 9 a.m. Eastern, with Season Wrapped
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-admins-fix-scores.sql"   # 0272: club admins take over live scoring and correct an ended game, scores only
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-cup-tee-times-takeover-resets.sql"   # 0274: no guests on a Cup tee time, a club one becomes the Cup's, takeovers are told, resets are logged
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-friction-rounds.sql"   # 0275: a duplicate or doubled-draft flag opens, and can be cleared
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-side-contest-field.sql"   # 0276: a side contest result is for somebody in the game
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-bet-terms.sql"   # 0277: the bet and split a game was posted at are kept
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-club-merge.sql"   # 0278: merging clubs loses nothing
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/ci/assert-scores-in-order.sql"   # 0268: a late save changes nothing; a club admin changes a handicap
BNN_DISPOSABLE_DATABASE=1 bash "$ROOT/ci/test_daily_stale_concurrency.sh" "$DB_URL"

# 211.2: THE SECURITY CONTRACT — every table, rule, permission and privileged function, against the snapshot
# (ci/security_contract.json). A difference fails the build; recording it is a deliberate --update.
node "$ROOT/ci/check_db_columns.cjs" "$DB_URL"   # 212.220: every table and column the app reads, filters or sorts by is there
python3 "$ROOT/ci/check_security_contract.py" "$DB_URL"

# 0164: the WHOLE monitor script against a PostgREST-shaped ledger stub backed by this database and
# a stub provider. Every exit path must leave a recorded outcome: a clean week, a mid-run daily
# quota (checked courses recorded, unreached ones released), drift, and a dead ledger.
for mode_and_exit in ok:0 midquota:2 drift:1 ledgerdown:2 freshness:0; do
  HARNESS_DB_URL="$DB_URL" HARNESS_MODE="${mode_and_exit%%:*}" HARNESS_EXPECT_EXIT="${mode_and_exit##*:}" COURSE_CHECK_BUDGET=5 \
    node "$ROOT/ci/external/contract-harness.mjs"
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c "update public.course_api_checks set last_success_at = last_success_at - interval '8 days', last_checked_at = last_checked_at - interval '8 days', last_status = case when last_status = 'claimed' then 'error' else last_status end;"
done
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c "delete from public.course_api_checks;"

# Fresh rebuild must contain the six helper functions used by the core RLS policy graph.
psql "$DB_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare
  missing integer;
begin
  select count(*) into missing
  from (values
    ('public.is_admin()'::text),
    ('public.is_game_member(uuid)'::text),
    ('public.is_group_admin(uuid,uuid)'::text),
    ('public.is_group_member(uuid,uuid)'::text),
    ('public.is_tee_group_marker(uuid,smallint)'::text),
    ('public.shares_active_club(uuid)'::text)
  ) as expected(sig)
  where to_regprocedure(expected.sig) is null;
  if missing <> 0 then
    raise exception 'Fresh rebuild is missing % core RLS helper function(s)', missing;
  end if;
end $$;
SQL

echo "Fresh database reconstruction: PASS (${#MIGRATIONS[@]} migrations applied; structural + behavior RLS gates passed)"
