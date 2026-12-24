#!/usr/bin/env bash
# 212.161 — rehearsal of ci/mirror_staging.sh against two local Postgres databases.
#
#   PROD_URL  a database built by ci/test_fresh_db_local.sh (full chain + fixtures) — plays production
#   STG_URL   a database one migration behind, with junk of its own — plays staging
#
# Proves, with the exact commands the workflows run: the auth export round-trips; staging's own junk is gone;
# every table/row count matches production; the webhook trigger in the dump is dropped; the pending migration
# is applied and recorded; staging-only auth users are removed and shared ones keep their id; invariants pass.
set -euo pipefail
: "${PROD_URL:?}"; : "${STG_URL:?}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
P() { psql "$PROD_URL" -X -At -v ON_ERROR_STOP=1 -c "$1"; }
S() { psql "$STG_URL"  -X -At -v ON_ERROR_STOP=1 -c "$1"; }
fail() { echo "FAIL: $*"; exit 1; }

# --- production side: a Database-Webhook-style trigger (what the Supabase dashboard creates)
P "create schema if not exists supabase_functions;
   create or replace function supabase_functions.http_request() returns trigger language plpgsql as \$\$ begin return new; end \$\$;
   drop trigger if exists notifications_webhook on public.notifications;
   create trigger notifications_webhook after insert on public.notifications for each row execute function supabase_functions.http_request('https://production.example/api/push', 'POST');
   drop trigger if exists \"push-on-notification\" on public.notifications;
   create trigger \"push-on-notification\" after insert on public.notifications for each row execute function supabase_functions.http_request('https://production.example/api/push', 'POST');
   drop trigger if exists \"round-email-tick\" on public.email_ticks;
   create trigger \"round-email-tick\" after insert on public.email_ticks for each row execute function supabase_functions.http_request('https://production.example/api/round-emails', 'POST');" > /dev/null
shared_user="$(P "select id from auth.users order by created_at limit 1")"
[ -n "$shared_user" ] || fail "production fixture has no auth users"

# --- staging side: junk of its own, a staging-only user, the shared user with a stale email, no 0251
S "create schema if not exists supabase_functions;
   create or replace function supabase_functions.http_request() returns trigger language plpgsql as \$\$ begin return new; end \$\$;
   create table public.staging_junk(id int);
   create or replace function public.staging_junk_fn() returns int language sql as 'select 1';
   create type public.staging_junk_enum as enum ('x');
   insert into auth.users(id, email) values ('00000000-0000-4000-8000-00000000beef', 'staging-only@example.test');
   insert into auth.users(id, email) values ('$shared_user', 'stale@example.test')
     on conflict (id) do update set email = excluded.email;" > /dev/null

defq="select string_agg(defaclnamespace::regnamespace::text || ' ' || defaclobjtype::text || ' ' || defaclacl::text, '; ' order by defaclobjtype) from pg_default_acl where defaclrole = current_user::regrole"
defaults_before="$(S "$defq")"

# --- the backup-production steps, verbatim in spirit
pg_dump "$PROD_URL" --format=custom --no-owner --schema=public --file "$W/prod.dump"
pg_restore --list "$W/prod.dump" | grep 'TRIGGER public notifications notifications_webhook' > /dev/null || fail "dump should carry the webhook trigger"
pg_restore --list "$W/prod.dump" | grep 'TRIGGER public notifications push-on-notification' > /dev/null || fail "dump should carry the hyphenated webhook trigger (unquoted in the list)"
pg_restore -f - "$W/prod.dump" | grep 'CREATE TRIGGER "push-on-notification"' > /dev/null || fail "statement should quote the hyphenated name"
cols() { psql "$PROD_URL" -X -At -v ON_ERROR_STOP=1 -c "select string_agg(quote_ident(column_name), ',' order by ordinal_position) from information_schema.columns where table_schema = 'auth' and table_name = '$1' and is_generated = 'NEVER'"; }
mkdir -p "$W/auth"
for t in users identities; do
  c="$(cols "$t")"; [ -n "$c" ] || continue
  psql "$PROD_URL" -X -At -v ON_ERROR_STOP=1 -c "\\copy (select $c from auth.$t) to '$W/auth/auth-$t.csv' with (format csv, header)"
done
tar -C "$W/auth" -cf "$W/prod.auth.tar" .

# --- the staging branch: production's migrations plus one it does not have yet
mkdir -p "$W/migrations" && cp "$HERE"/../migrations/[0-9]*.sql "$W/migrations/"
cat > "$W/migrations/9998_rehearsal_pending.sql" <<'EOF2'
-- TESTS: ci/test_mirror_staging_local.sh
create table if not exists public.rehearsal_pending (id int primary key);
alter table public.rehearsal_pending enable row level security;
select record_migration('9998_rehearsal_pending');
EOF2

# --- the mirror
: > "$W/summary.md"
STAGING_DB_URL="$STG_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
  BACKUP_DATE=rehearsal SUMMARY_FILE="$W/summary.md" MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh"
echo "----- summary"; cat "$W/summary.md"; echo "-----"
[ "$(S "select to_regclass('public.rehearsal_pending') is not null and exists (select 1 from public.schema_migrations where id = '9998_rehearsal_pending')")" = "t" ] || fail "pending migration not applied/recorded"
grep 'Migrations above the backup.s ledger applied: \*\*9998_rehearsal_pending\*\*' "$W/summary.md" > /dev/null || fail "summary lacks the applied migration"
grep 'Webhook triggers in the dump, kept out of staging: 3 ' "$W/summary.md" > /dev/null || fail "all three webhook triggers (two with hyphenated names) should have been kept out"

# --- negative: a pending migration that forgets record_migration fails the mirror
cat > "$W/migrations/9999_forgets_ledger.sql" <<'EOF2'
create table if not exists public.forgets_ledger (id int primary key);
EOF2
if STAGING_DB_URL="$STG_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
   BACKUP_DATE=rehearsal SUMMARY_FILE=/dev/null MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > "$W/neg.log" 2>&1; then
  fail "a migration that does not record itself should fail the mirror"
fi
grep 'did not record itself' "$W/neg.log" > /dev/null || { tail -5 "$W/neg.log"; fail "wrong failure for the unrecorded migration"; }
rm -f "$W/migrations/9999_forgets_ledger.sql"

# --- negative: the script dying between the default-privilege revoke and the restore puts the defaults back
if MIRROR_FAIL_AFTER_REVOKE=1 STAGING_DB_URL="$STG_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
   BACKUP_DATE=rehearsal SUMMARY_FILE="$W/trap.md" MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > "$W/trap.log" 2>&1; then
  fail "the forced death should exit non-zero"
fi
[ "$(S "$defq")" = "$defaults_before" ] || fail "exit handler did not put the default privileges back"
grep 'Default privileges put back by the exit handler' "$W/trap.md" > /dev/null || fail "trap summary line missing"
grep 'Webhook triggers on staging now: 0' "$W/trap.md" > /dev/null || fail "trap did not report the hook count"

# --- negative: a backup without the auth export is refused before staging is touched
S "create table public.untouched_marker(id int)" > /dev/null
if STAGING_DB_URL="$STG_URL" DUMP="$W/prod.dump" AUTH_TAR="" MIGRATIONS_DIR="$W/migrations" \
   BACKUP_DATE=rehearsal SUMMARY_FILE=/dev/null MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > "$W/noauth.log" 2>&1; then
  fail "a run without the auth export should be refused"
fi
[ "$(S "select to_regclass('public.untouched_marker') is not null")" = "t" ] || fail "refusal happened after staging was touched"
grep 'auth export not found' "$W/noauth.log" > /dev/null || fail "wrong refusal message"
# and once more, clean, so the checks below see the normal end state (production's ledger, nothing pending)
: > "$W/summary.md"
STAGING_DB_URL="$STG_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
  BACKUP_DATE=rehearsal SUMMARY_FILE="$W/summary.md" MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > /dev/null
grep 'Migrations above the backup.s ledger applied: \*\*9998_rehearsal_pending\*\*' "$W/summary.md" > /dev/null || fail "third run should apply the pending migration again (staging was rebuilt from production)"

# --- checks
[ "$(S "select to_regclass('public.staging_junk') is null and to_regprocedure('public.staging_junk_fn()') is null and to_regtype('public.staging_junk_enum') is null")" = "t" ] || fail "staging junk survived"
for t in $(P "select tablename from pg_tables where schemaname = 'public' order by 1"); do
  a="$(P "select count(*) from public.\"$t\"")"; b="$(S "select count(*) from public.\"$t\"")"
  if [ "$t" = "push_subscriptions" ]; then [ "$b" = "0" ] || fail "push_subscriptions not emptied"; continue; fi
  if [ "$t" = "schema_migrations" ]; then [ "$b" = "$((a + 1))" ] || fail "ledger should be production's plus the pending one"; continue; fi
  if [ "$t" = "rehearsal_pending" ]; then continue; fi
  [ "$a" = "$b" ] || fail "row count differs for $t: production $a, staging $b"
done
[ "$(($(P "select count(*) from pg_tables where schemaname = 'public'") + 1))" = "$(S "select count(*) from pg_tables where schemaname = 'public'")" ] || fail "table count differs (expected production's plus rehearsal_pending)"
fnq="select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')"
[ "$(P "$fnq")" = "$(S "$fnq")" ] || fail "function count differs (extension members excluded)"
[ "$(P "select count(*) from pg_policies where schemaname = 'public'")" = "$(S "select count(*) from pg_policies where schemaname = 'public'")" ] || fail "policy count differs"
[ "$(S "select count(*) from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'supabase_functions'")" = "0" ] || fail "webhook trigger survived"
[ "$(S "select exists (select 1 from public.schema_migrations where id = '0251_test_club_rounds_never_post')")" = "t" ] || fail "production's ledger did not come across"
[ "$(S "select count(*) from auth.users where id = '00000000-0000-4000-8000-00000000beef'")" = "0" ] || fail "staging-only auth user survived"
[ "$(S "select email from auth.users where id = '$shared_user'")" = "$(P "select email from auth.users where id = '$shared_user'")" ] || fail "shared user not refreshed"
[ "$(S "select count(*) from auth.users")" = "$(P "select count(*) from auth.users")" ] || fail "auth.users count differs"
[ "$(S "select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tee_times'")" = "1" ] || fail "tee_times not back in the realtime publication"
# every grant on every public table, sequence and routine is production's (extension members excluded)
aclq="select c.relname || ' ' || coalesce(array_to_string(c.relacl, ','), '-') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p','v','m','S') and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
      union all select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') ' || coalesce(array_to_string(p.proacl, ','), '-') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e') order by 1"
P "$aclq" > "$W/acl-prod.txt"; S "$aclq" | grep -v '^rehearsal_pending ' > "$W/acl-stg.txt"
diff "$W/acl-prod.txt" "$W/acl-stg.txt" > "$W/acl.diff" || { head -20 "$W/acl.diff"; fail "grants differ between production and the mirror"; }
echo "grants identical on $(wc -l < "$W/acl-prod.txt") objects"
# and a migration applied by the mirror still gets Supabase's default grants (defaults were put back first)
[ "$(S "select has_table_privilege('service_role', 'public.rehearsal_pending', 'select')")" = "t" ] || fail "the pending migration's table lacks the default grants — defaults not restored before migrations ran"
[ "$(S "$defq")" = "$defaults_before" ] || fail "staging's default privileges changed: before [$defaults_before] after [$(S "$defq")]"
# grants came across (not the defaults): a function 0123 revoked from authenticated must still be revoked
[ "$(S "select has_function_privilege('authenticated', 'public.record_migration(text)', 'execute')")" = "f" ] || fail "record_migration is executable by authenticated on staging — grants were not restored"
[ "$(S "select obj_description('public'::regnamespace, 'pg_namespace') like 'staging mirror of the production backup of rehearsal%'")" = "t" ] || fail "schema comment not set"
# ---------------------------------------------------------------- TARGET=production (212.163): the same script restoring INTO production
# PROD2_URL plays a production database that has drifted since the backup: a member who joined after it, a changed row.
if [ -n "${PROD2_URL:-}" ]; then
  P2() { psql "$PROD2_URL" -X -At -v ON_ERROR_STOP=1 -c "$1"; }
  P2 "create schema if not exists supabase_functions;
      create or replace function supabase_functions.http_request() returns trigger language plpgsql as \$\$ begin return new; end \$\$;
      insert into auth.users(id, email) values ('00000000-0000-4000-8000-0000000000aa', 'joined-after-backup@example.test');
      create table public.drifted_since_backup(id int);" > /dev/null
  # without the confirmation phrase: refused, untouched
  if TARGET=production STAGING_DB_URL="$PROD2_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
     BACKUP_DATE=rehearsal SUMMARY_FILE=/dev/null MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > "$W/noconfirm.log" 2>&1; then
    fail "production restore without the confirmation phrase should be refused"
  fi
  grep 'needs RESTORE_CONFIRM' "$W/noconfirm.log" > /dev/null || fail "wrong refusal for the missing confirmation"
  [ "$(P2 "select to_regclass('public.drifted_since_backup') is not null")" = "t" ] || fail "refusal touched the target"
  # with a wrong date in the phrase: refused
  if TARGET=production RESTORE_CONFIRM="RESTORE PRODUCTION 2020-01-01" STAGING_DB_URL="$PROD2_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
     BACKUP_DATE=rehearsal SUMMARY_FILE=/dev/null MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > /dev/null 2>&1; then
    fail "a confirmation phrase with the wrong date should be refused"
  fi
  # the real thing
  : > "$W/prod-summary.md"
  TARGET=production RESTORE_CONFIRM="RESTORE PRODUCTION rehearsal" STAGING_DB_URL="$PROD2_URL" DUMP="$W/prod.dump" AUTH_TAR="$W/prod.auth.tar" MIGRATIONS_DIR="$W/migrations" \
    BACKUP_DATE=rehearsal SUMMARY_FILE="$W/prod-summary.md" MIRROR_ALLOW_LOCAL=1 bash "$HERE/mirror_staging.sh" > "$W/prod.log" 2>&1 || { tail -20 "$W/prod.log"; fail "production-mode restore failed"; }
  [ "$(P2 "select count(*) from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'supabase_functions'")" = "3" ] || fail "production restore must keep the dump's webhook triggers"
  [ "$(P2 "select count(*) from public.push_subscriptions")" = "$(P "select count(*) from public.push_subscriptions")" ] || fail "production restore must restore push_subscriptions"
  [ "$(P2 "select count(*) from auth.users where id = '00000000-0000-4000-8000-0000000000aa'")" = "1" ] || fail "a member who joined after the backup must keep their sign-in"
  [ "$(P2 "select count(*) from public.rounds")" = "$(P "select count(*) from public.rounds")" ] || fail "production restore row count differs"
  [ "$(P2 "select to_regclass('public.drifted_since_backup') is null")" = "t" ] || fail "production restore should replace the public schema"
  grep 'target: \*\*PRODUCTION\*\*' "$W/prod-summary.md" > /dev/null || fail "production summary heading missing"
  grep 'Webhook triggers restored: 3' "$W/prod-summary.md" > /dev/null || fail "production summary should report restored hooks"
  # main carries 9998, which this production was not running before the restore: not applied, and said so
  grep 'Not applied (above the ledger production was running before the restore' "$W/prod-summary.md" > /dev/null || fail "production restore should skip migrations above the pre-restore ledger"
  [ "$(P2 "select exists (select 1 from public.schema_migrations where id = '9998_rehearsal_pending')")" = "f" ] || fail "9998 must not be applied on production"
  echo "production-mode restore: PASS"
fi
echo "mirror rehearsal: PASS"
