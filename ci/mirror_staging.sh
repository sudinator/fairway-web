#!/usr/bin/env bash
# 212.161 — make the STAGING database a copy of production, from last night's backup.
#
# Runs in .github/workflows/mirror-staging.yml after every successful backup-production, and by hand
# with "Run workflow". Rehearsed locally by ci/test_mirror_staging_local.sh against the sandbox Postgres.
#
# What it does, in order (every step is printed and counted into $SUMMARY_FILE):
#   1. refuses to touch anything that looks like production (the production project ref in the URL)
#   2. drops every object of its own in staging's public schema (not extensions, not other schemas)
#   3. merges production's auth.users / auth.identities into staging's auth tables (upsert by id,
#      delete the ones production no longer has) so every member's Google login maps to the SAME user id
#      on both projects (a member whose staging id differed signs in again once; the Google identity maps)
#   4. pg_restore of the production dump (schema, data, policies, grants) WITHOUT its Database Webhook
#      triggers (filtered out of the restore list: production's /api/push URL and secret must never be live
#      on staging, not even for a second) and without DEFAULT ACLs (staging has its own, identical ones);
#      a trap drops any such trigger and puts the default privileges back if the script dies part-way
#   5. post-restore: proves no webhook trigger and no http-calling function exists, re-adds the realtime
#      publication tables, empties push_subscriptions (production's endpoints are useless to staging and
#      staging has no VAPID key), stamps the schema comment with the backup date
#   6. applies the migrations the staging BRANCH has that production does not (the nightly rehearsal of
#      the next production deploy) and checks each recorded itself in schema_migrations
#   7. runs ci/backup_invariants.sql against the result; any FAIL row fails the run
#
# Inputs (environment):
#   STAGING_DB_URL     session-pooler URL of the STAGING project (secret BNN_STAGING_DB_URL)
#   DUMP               path of the decrypted production dump (custom format)
#   AUTH_TAR           path of the decrypted auth export (tar of auth-users.csv [+ auth-identities.csv]); required
#   MIGRATIONS_DIR     the staging branch's migrations/ folder
#   BACKUP_DATE        the backup's date, for the summary and the schema comment
#   PRODUCTION_REF     the production project ref; a URL containing it is refused (default: BNN production)
#   SUMMARY_FILE       where to append the markdown summary (default: /dev/null)
#   MIRROR_ALLOW_LOCAL 1 permits a non-Supabase URL (local rehearsal only)
#   TARGET             staging (default) or production. 212.163: the same script restores a backup INTO
#                      PRODUCTION when TARGET=production and RESTORE_CONFIRM is exactly
#                      "RESTORE PRODUCTION <BACKUP_DATE>"; then the URL must carry the production ref, the
#                      webhook triggers in the dump are production's own and are restored, push_subscriptions
#                      are restored, and auth users are upserted but never deleted (members who joined after
#                      the backup keep their sign-in). Used by .github/workflows/restore-production.yml only.
set -euo pipefail

: "${STAGING_DB_URL:?STAGING_DB_URL is required}"
: "${DUMP:?DUMP is required}"
: "${MIGRATIONS_DIR:?MIGRATIONS_DIR is required}"
BACKUP_DATE="${BACKUP_DATE:-unknown}"
PRODUCTION_REF="${PRODUCTION_REF:-epmbsmykyrnoiccwnoxq}"
TARGET="${TARGET:-staging}"
case "$TARGET" in staging|production) ;; *) echo "::error::TARGET must be staging or production"; exit 1 ;; esac
SUMMARY_FILE="${SUMMARY_FILE:-/dev/null}"
AUTH_TAR="${AUTH_TAR:-}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"

say()  { echo "$*"; }
note() { echo "$*" >> "$SUMMARY_FILE"; }
sql()  { psql "$STAGING_DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
one()  { psql "$STAGING_DB_URL" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }

# ---------------------------------------------------------------- 1. never production (unless this IS the production restore)
if [ "$TARGET" = "staging" ]; then
  case "$STAGING_DB_URL" in
    *"$PRODUCTION_REF"*)
      echo "::error::STAGING_DB_URL contains the PRODUCTION project ref — refusing to run"; exit 1 ;;
  esac
else
  [ "${RESTORE_CONFIRM:-}" = "RESTORE PRODUCTION $BACKUP_DATE" ] \
    || { echo "::error::production restore needs RESTORE_CONFIRM to be exactly 'RESTORE PRODUCTION $BACKUP_DATE' — refusing"; exit 1; }
  case "$STAGING_DB_URL" in
    *"$PRODUCTION_REF"*) ;;
    *) [ "${MIRROR_ALLOW_LOCAL:-0}" = "1" ] || { echo "::error::TARGET=production but the URL does not carry the production project ref — refusing"; exit 1; } ;;
  esac
  echo "::warning::PRODUCTION RESTORE from the backup of $BACKUP_DATE — everything scored since then is being replaced"
fi
case "$STAGING_DB_URL" in
  *pooler.supabase.com:5432/*) ;;
  *) if [ "${MIRROR_ALLOW_LOCAL:-0}" != "1" ]; then
       echo "::error::STAGING_DB_URL is not a Supabase session-pooler URL — refusing to run"; exit 1
     fi ;;
esac
[ -f "$DUMP" ] || { echo "::error::dump not found: $DUMP"; exit 1; }
[ -d "$MIGRATIONS_DIR" ] || { echo "::error::migrations dir not found: $MIGRATIONS_DIR"; exit 1; }
[ -n "$AUTH_TAR" ] && [ -f "$AUTH_TAR" ] || { echo "::error::auth export not found: '$AUTH_TAR' — without production's users every foreign key to auth.users fails; run backup-production first"; exit 1; }
# Inputs are checked in full BEFORE staging is touched: a bad artifact must never leave staging empty.
pg_restore --list "$DUMP" > "$WORK/toc.full" || { echo "::error::the dump cannot be read by this pg_restore ($(pg_restore --version))"; exit 1; }
grep -c ' TABLE DATA ' "$WORK/toc.full" | sed 's/^/dump holds tables with data: /'
mkdir -p "$WORK/auth" && tar -xf "$AUTH_TAR" -C "$WORK/auth" || { echo "::error::the auth export is not a readable tar"; exit 1; }
[ -f "$WORK/auth/auth-users.csv" ] || { echo "::error::the auth export holds no auth-users.csv"; exit 1; }
# libpq's error text can carry pieces of a mis-encoded password; it is withheld, as backup-production does.
one "select 1" > /dev/null 2>&1 || { echo "::error::cannot connect to staging with STAGING_DB_URL (libpq's message withheld)"; exit 1; }
say "connected to $TARGET as $(one 'select current_user'), server $(one "select current_setting('server_version')")"

# Production's Database Webhooks are plain triggers on public tables calling supabase_functions.http_request(url,
# secret…). They are in the dump. They are kept OUT of the restore list (never created on staging), and the trap
# below drops any that exist if the script dies after the restore — staging's own cron jobs insert into the
# tables they watch, so a live one would call production's /api/push with production's secret.
HOOK_SQL="select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid join pg_namespace pn on pn.oid = p.pronamespace where n.nspname = 'public' and not t.tgisinternal and pn.nspname = 'supabase_functions'"
drop_hooks() {
  one "do \$\$ declare r record; begin
    for r in select t.tgname, c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
             join pg_proc p on p.oid = t.tgfoid join pg_namespace pn on pn.oid = p.pronamespace
             where n.nspname = 'public' and not t.tgisinternal and pn.nspname = 'supabase_functions'
    loop execute format('drop trigger %I on public.%I', r.tgname, r.relname); end loop; end \$\$;" > /dev/null
}
DEFAULTS_REVOKED=0
on_exit() {
  rc=$?
  if [ "$rc" -ne 0 ]; then
    left="$(one "$HOOK_SQL" 2>/dev/null || echo '?')"
    if [ "$TARGET" = "staging" ]; then
      if [ "$left" != "0" ]; then drop_hooks 2>/dev/null || true; left="$(one "$HOOK_SQL" 2>/dev/null || echo '?')"; fi
      note "- **Run failed** (exit $rc). Webhook triggers on staging now: $left (must be 0 — if not, drop them by hand before anything else)."
    else
      note "- **Run failed** (exit $rc). Webhook triggers on production now: $left (the dump had ${hooks_kept_in_dump:-?}; if they differ, re-create the Database Webhooks in the Supabase dashboard)."
    fi
    if [ "$DEFAULTS_REVOKED" = "1" ]; then
      if sql -f "$WORK/defaults-grant.sql" 2>/dev/null; then
        note "- Default privileges put back by the exit handler."
      else
        echo "default privileges NOT put back — run these by hand on staging:"; cat "$WORK/defaults-grant.sql"
        note "- **Default privileges NOT put back** — run the ALTER DEFAULT PRIVILEGES statements in the run log by hand."
      fi
    fi
  fi
  rm -rf "$WORK"
}
trap on_exit EXIT

before_profiles="$(one "select coalesce((select count(*) from public.profiles), 0)" 2>/dev/null || echo 0)"
before_rounds="$(one "select coalesce((select count(*) from public.rounds where deleted_at is null), 0)" 2>/dev/null || echo 0)"
before_ledger="$(one "select coalesce((select max(id) from public.schema_migrations where id ~ '^[0-9]{4}_'), '(none)')" 2>/dev/null || echo '(none)')"
say "$TARGET before: profiles=$before_profiles rounds=$before_rounds ledger=$before_ledger"

# ---------------------------------------------------------------- 2. empty public (own objects only)
sql <<'SQL'
set client_min_messages = warning;   -- the cascade notices are hundreds of lines of noise
set lock_timeout = '15s';            -- behind a long app transaction: fail fast, never queue every reader for the job's timeout
do $$
declare r record; n int;
begin
  -- relations (tables, partitioned tables, views, matviews, sequences, foreign tables); extension members are kept
  for r in
    select format('drop %s if exists public.%I cascade',
                  case c.relkind when 'v' then 'view' when 'm' then 'materialized view'
                                 when 'S' then 'sequence' when 'f' then 'foreign table' else 'table' end, c.relname) as q
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p','v','m','S','f')
      and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
    -- views first, tables next, sequences last: an identity column's sequence can only go with its table
    order by case c.relkind when 'v' then 1 when 'm' then 1 when 'S' then 3 else 2 end
  loop execute r.q; end loop;
  -- routines (functions, procedures, aggregates)
  for r in
    select format('drop routine if exists public.%I(%s) cascade', p.proname, pg_get_function_identity_arguments(p.oid)) as q
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop execute r.q; end loop;
  -- types left standing (enums, domains, ranges, standalone composites)
  for r in
    select format('drop type if exists public.%I cascade', t.typname) as q
    from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype in ('e','d','r','c')
      and (t.typrelid = 0 or exists (select 1 from pg_class c where c.oid = t.typrelid and c.relkind = 'c'))
      and not exists (select 1 from pg_depend d where d.classid = 'pg_type'::regclass and d.objid = t.oid and d.deptype = 'e')
  loop execute r.q; end loop;
  select count(*) into n from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
   where ns.nspname = 'public' and c.relkind in ('r','p','v','m','S','f')
     and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e');
  if n <> 0 then raise exception 'public still holds % relation(s) after the sweep', n; end if;
end $$;
SQL
say "public schema emptied (extensions kept: $(one "select coalesce(string_agg(extname, ', '), 'none') from pg_extension where extnamespace = 'public'::regnamespace"))"

# ---------------------------------------------------------------- 3. auth merge
merge_table() {  # merge_table <table> <csv>   — upsert by id, delete rows production no longer has
  local t="$1" csv="$2" hdr cols set missing
  [ "$(one "select to_regclass('auth.$t') is not null")" = "t" ] || { say "auth.$t: not on staging — skipped"; return 0; }
  hdr="$(head -1 "$csv")"
  # Supabase rolls its auth schema forward per project: a column production has and staging does not yet is
  # dropped from the merge (and said so); a column staging has and production lacks keeps its default.
  cols="$(one "select string_agg(c, ',' order by o) from unnest(string_to_array('$hdr', ',')) with ordinality as x(c, o) where exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = '$t' and column_name = x.c)")"
  missing="$(one "select string_agg(c, ', ' order by o) from unnest(string_to_array('$hdr', ',')) with ordinality as x(c, o) where not exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = '$t' and column_name = x.c)")"
  [ -z "$missing" ] || echo "::warning::auth.$t: production column(s) not on staging, left out of the merge: $missing"
  set="$(echo "$cols" | awk -F, '{for (i = 1; i <= NF; i++) printf "%s%s = excluded.%s", (i > 1 ? ", " : ""), $i, $i}')"
  sql --single-transaction <<SQL
create temp table t_$t (like auth.$t);
\\copy t_$t ($cols) from '$csv' with (format csv, header)
$( [ "$TARGET" = "staging" ] && echo "delete from auth.$t where id not in (select id from t_$t);" || echo "-- production: users who joined after the backup are kept" )
insert into auth.$t ($cols) select $cols from t_$t on conflict (id) do update set $set;
SQL
  say "auth.$t merged: $(one "select count(*) from auth.$t") row(s)"
}
merge_table users "$WORK/auth/auth-users.csv"
[ -f "$WORK/auth/auth-identities.csv" ] && merge_table identities "$WORK/auth/auth-identities.csv"
auth_users="$(one "select count(*) from auth.users")"
if [ "$TARGET" = "staging" ]; then
  auth_note="auth: users merged, $auth_users on staging now (upsert by id; staging-only users removed; a member whose staging id differed signs in again once)"
else
  auth_note="auth: users upserted from the backup, $auth_users on production now (nobody deleted: members who joined after the backup keep their sign-in)"
fi
say "$auth_note"

# ---------------------------------------------------------------- 4. restore
# Supabase gives every new public object grants to anon/authenticated/service_role through DEFAULT PRIVILEGES.
# The dump's ACL statements only revoke PUBLIC and grant what production has, so a function production revoked
# from authenticated (0123) would come back with it on staging. So: note postgres's default privileges, take
# them away for the restore (objects then get exactly the dump's grants), and put them back afterwards.
defacl_q() {  # defacl_q grant|revoke  → one statement per (object type, grantee)
  one "select format('alter default privileges for role %I%s $1 %s on %s %s %s;',
                     pg_get_userbyid(d.defaclrole),
                     case when d.defaclnamespace <> 0 then ' in schema ' || quote_ident(d.defaclnamespace::regnamespace::text) else '' end,
                     case '$1' when 'grant' then string_agg(a.privilege_type, ', ') else 'all' end,
                     case d.defaclobjtype when 'r' then 'tables' when 'S' then 'sequences' when 'f' then 'functions' when 'T' then 'types' when 'n' then 'schemas' end,
                     case '$1' when 'grant' then 'to' else 'from' end,
                     case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end)
        from pg_default_acl d, aclexplode(d.defaclacl) a
        where d.defaclrole = current_user::regrole and d.defaclnamespace in (0, 'public'::regnamespace)
        group by d.defaclrole, d.defaclnamespace, d.defaclobjtype, a.grantee
        order by 1"
}
defacl_q grant  > "$WORK/defaults-grant.sql"
defacl_q revoke > "$WORK/defaults-revoke.sql"
defacl_before="$(one "select string_agg(defaclnamespace::regnamespace::text || ' ' || defaclobjtype::text || ' ' || defaclacl::text, '; ' order by defaclnamespace, defaclobjtype) from pg_default_acl where defaclrole = current_user::regrole")"
say "default privileges noted: $(wc -l < "$WORK/defaults-grant.sql") statement(s); taken away for the restore"
DEFAULTS_REVOKED=1
sql -f "$WORK/defaults-revoke.sql"
[ "${MIRROR_FAIL_AFTER_REVOKE:-0}" != "1" ] || { echo "rehearsal: dying after the revoke on purpose"; exit 97; }   # exercised by ci/test_mirror_staging_local.sh
# Everything in the dump except: the public schema itself (it exists; its owner, comment and usage grants are
# the project's, not ours — usage is re-granted below) and DEFAULT ACL entries (staging is a Supabase project
# with the same default privileges already, and some of production's are FOR roles postgres cannot act as).
# …and never the webhook triggers: each one's "CREATE TRIGGER <name> … ON public.<table> … supabase_functions.http_request("
# statement names it, and its list entry reads "TRIGGER public <table> <name>".
# The statement quotes a name that needs it ("push-on-notification"); the list entry never does — the quotes go.
pg_restore -f - "$DUMP" | grep -E '^CREATE TRIGGER .* EXECUTE (FUNCTION|PROCEDURE) supabase_functions\.http_request\(' \
  | sed -E 's/^CREATE TRIGGER ([^ ]+) .* ON public\.([^ ]+) .*$/ TRIGGER public \2 \1 /; s/"//g' > "$WORK/hooks.txt" || true
hooks_in_dump="$(wc -l < "$WORK/hooks.txt" | tr -d ' ')"
if [ "$TARGET" = "production" ]; then
  # production's own webhook triggers go back exactly as they were (URL and secret are production's)
  say "webhook triggers in the dump, restored as production's own: $hooks_in_dump"
  hooks_kept_in_dump="$hooks_in_dump"; hooks_in_dump=0; : > "$WORK/hooks.txt"
fi
grep -v -e ' DEFAULT ACL ' -e ' SCHEMA - public ' -e ' COMMENT - SCHEMA public ' -e ' ACL - SCHEMA public ' "$WORK/toc.full" > "$WORK/toc.base"
if [ "$hooks_in_dump" != "0" ]; then grep -v -F -f "$WORK/hooks.txt" "$WORK/toc.base" > "$WORK/toc.list"; else cp "$WORK/toc.base" "$WORK/toc.list"; fi
# every webhook trigger found in the statements must have left the list — checked BEFORE the restore, not by it
removed="$(( $(wc -l < "$WORK/toc.base") - $(wc -l < "$WORK/toc.list") ))"
[ "$removed" = "$hooks_in_dump" ] || { echo "::error::$hooks_in_dump webhook trigger(s) in the dump but $removed left the restore list — names did not match:"; cat "$WORK/hooks.txt"; grep ' TRIGGER public ' "$WORK/toc.full" | grep -F -f <(sed -E 's/^ TRIGGER public [^ ]+ ([^ ]+) $/\1/' "$WORK/hooks.txt") || true; exit 1; }
if [ "$TARGET" = "staging" ]; then
  ! grep -q 'supabase_functions' <(pg_restore -f - --use-list "$WORK/toc.list" "$DUMP") || { echo "::error::the restore list still references supabase_functions"; exit 1; }
fi
say "webhook triggers in the dump, kept out of the restore: $hooks_in_dump$( [ "$hooks_in_dump" != "0" ] && printf ' (%s)' "$(sed -E 's/^ TRIGGER public ([^ ]+) ([^ ]+) $/\2 on \1/' "$WORK/hooks.txt" | paste -sd, -)")"
set +e
pg_restore --no-owner --single-transaction --use-list "$WORK/toc.list" -d "$STAGING_DB_URL" "$DUMP" > "$WORK/restore.log" 2>&1
rc=$?
set -e
errs="$(grep -c 'pg_restore: error' "$WORK/restore.log" || true)"
if [ "$rc" -ne 0 ] || [ "$errs" != "0" ]; then
  if [ "$TARGET" = "staging" ]; then
    echo "::error::pg_restore into staging failed (exit $rc, $errs error line(s)) — the transaction was rolled back, staging is EMPTY until the next run"
  else
    echo "::error::pg_restore into PRODUCTION failed (exit $rc, $errs error line(s)) — the transaction was rolled back and production's public schema is EMPTY: run restore-production again, with the pre-restore stamp from this run's summary, with the developer on the line"
  fi
  # only the error lines: "Command was:" can carry a webhook secret or a member's row
  grep '^pg_restore: error' "$WORK/restore.log" | head -40
  note "- **Restore FAILED** (exit $rc, $errs error line(s)); $( [ "$TARGET" = staging ] && echo "staging's public schema is empty until the next run" || echo "PRODUCTION's public schema is EMPTY — run restore-production again with the pre-restore stamp, now" )"
  exit 1
fi
restored_tables="$(one "select count(*) from pg_tables where schemaname = 'public'")"
say "restore ok: $restored_tables table(s)"
# the hard gate, first thing after the restore (staging must have none; production must have exactly the dump's)
remaining_hooks="$(one "$HOOK_SQL")"
if [ "$TARGET" = "staging" ]; then
  [ "$remaining_hooks" = "0" ] || { echo "::error::$remaining_hooks webhook trigger(s) present on staging after the restore"; exit 1; }
else
  [ "$remaining_hooks" = "${hooks_kept_in_dump:-0}" ] || { echo "::error::expected ${hooks_kept_in_dump:-0} webhook trigger(s) on production after the restore, found $remaining_hooks"; exit 1; }
fi
sql -f "$WORK/defaults-grant.sql"
[ "$(one "select string_agg(defaclnamespace::regnamespace::text || ' ' || defaclobjtype::text || ' ' || defaclacl::text, '; ' order by defaclnamespace, defaclobjtype) from pg_default_acl where defaclrole = current_user::regrole")" = "$defacl_before" ] \
  || { echo "::error::default privileges did not come back as noted"; exit 1; }
DEFAULTS_REVOKED=0
say "default privileges put back"

# ---------------------------------------------------------------- 5. post-restore
# Nothing restored may call out either: no public function whose body mentions an HTTP call (none exists today).
callers="$(one "select coalesce(string_agg(proname, ', '), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.prosrc ilike '%net.http%' or p.prosrc ilike '%http_request%' or p.prosrc ilike '%http_post%')")"
if [ -n "$callers" ]; then
  if [ "$TARGET" = "staging" ]; then echo "::error::public function(s) that make HTTP calls were restored: $callers"; exit 1
  else echo "::warning::production functions that make HTTP calls (restored as they were): $callers"; fi
fi

sql <<SQL
-- realtime: the tables migrations 0120/0147/… add to supabase_realtime (membership was lost with the tables)
do \$\$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['tee_times', 'tee_time_rsvps', 'game_alt_shot_scores'] loop
      if to_regclass('public.' || t) is not null
         and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end \$\$;
-- (schema usage grants are the project's own and were never dropped — the schema itself stays)
$( [ "$TARGET" = "staging" ] && echo "-- production's push endpoints are registered against production's VAPID key; staging has none
truncate table public.push_subscriptions;" || echo "-- production: push_subscriptions restored with the rest" )
do \$\$ begin
  execute format('comment on schema public is %L', '$( [ "$TARGET" = "staging" ] && echo "staging mirror of the production backup of $BACKUP_DATE (mirror_staging.sh)" || echo "production restored from the backup of $BACKUP_DATE (mirror_staging.sh, TARGET=production)" )');
exception when others then raise warning 'schema comment not set: %', sqlerrm;   -- only the schema owner may; best effort
end \$\$;
SQL
say "post-restore done ($( [ "$TARGET" = "staging" ] && echo "no webhook trigger, no http-calling function; realtime tables re-added, push_subscriptions emptied" || echo "webhook triggers and push_subscriptions restored; realtime tables re-added" ); schema comment set)"

# ---------------------------------------------------------------- 6. staging branch's pending migrations
ledger_max="$(one "select coalesce(max(substring(id from '^[0-9]{4}'))::int, 0) from public.schema_migrations where id ~ '^[0-9]{4}_'")"
# production: never ahead of what production was running before the restore (main may carry a migration whose
# code is not deployed yet); the ceiling is the pre-restore ledger
ceiling=99999; skipped=()
if [ "$TARGET" = "production" ]; then
  ceiling="$(echo "$before_ledger" | grep -oE '^[0-9]{4}' || echo 0)"; ceiling=$((10#$ceiling))
fi
applied=()
for f in "$MIGRATIONS_DIR"/[0-9][0-9][0-9][0-9]_*.sql; do
  [ -e "$f" ] || continue
  id="$(basename "$f" .sql)"; num=$((10#${id%%_*}))
  [ "$num" -gt "$ledger_max" ] || continue
  [ "$num" -le "$ceiling" ] || { skipped+=("$id"); continue; }
  say "applying pending migration $id"
  # exactly as the SQL editor runs it: the file's own begin/commit governs (every migration since 0200 has them)
  if ! sql -f "$f" > "$WORK/mig-$id.log" 2>&1; then
    echo "::error::migration $id FAILED on mirrored production data — this is what the next production deploy would hit"
    tail -20 "$WORK/mig-$id.log"
    note "- **Pending migration $id FAILED** on production data (see the log) — fix before deploying it"
    exit 1
  fi
  if [ "$(one "select exists (select 1 from public.schema_migrations where id = '$id')")" != "t" ]; then
    echo "::error::migration $id ran but did not record itself (record_migration('$id') missing)"
    note "- **Migration $id did not record itself** in schema_migrations"
    exit 1
  fi
  applied+=("$id")
done

# ---------------------------------------------------------------- 7. invariants
psql "$STAGING_DB_URL" -X -At -F '|' -v ON_ERROR_STOP=1 -f "$HERE/backup_invariants.sql" > "$WORK/invariants.txt"
fail_hits="$(awk -F'|' '$1 == "FAIL" && $3 + 0 > 0' "$WORK/invariants.txt" | wc -l | tr -d ' ')"
warn_hits="$(awk -F'|' '$1 == "WARN" && $3 + 0 > 0' "$WORK/invariants.txt" | wc -l | tr -d ' ')"
after_profiles="$(one "select count(*) from public.profiles")"
after_rounds="$(one "select count(*) from public.rounds where deleted_at is null")"
after_ledger="$(one "select max(id) from public.schema_migrations where id ~ '^[0-9]{4}_'")"

{
  tgt="$( [ "$TARGET" = "staging" ] && echo Staging || echo PRODUCTION )"
  echo "- Source: production backup of **$BACKUP_DATE** → target: **$tgt**"
  echo "- $tgt before: $before_profiles profiles, $before_rounds rounds, ledger $before_ledger"
  echo "- $tgt after: **$after_profiles profiles, $after_rounds rounds**, $restored_tables tables, ledger **$after_ledger**"
  echo "- $auth_note"
  if [ "$TARGET" = "staging" ]; then
    echo "- Webhook triggers in the dump, kept out of staging: $hooks_in_dump (none on staging now); push_subscriptions emptied"
  else
    echo "- Webhook triggers restored: ${hooks_kept_in_dump:-0} (production's own); push_subscriptions restored"
  fi
  if [ "${#applied[@]}" -gt 0 ]; then
    echo "- Migrations above the backup's ledger applied: **${applied[*]}**$( [ "$TARGET" = "staging" ] && echo " — the next production deploy's migrations ran clean here" )"
  else
    echo "- Pending migrations: none (the branch's migrations and the backup's ledger agree at $after_ledger)"
  fi
  if [ "${#skipped[@]}" -gt 0 ]; then
    echo "- Not applied (above the ledger production was running before the restore, i.e. not deployed yet): ${skipped[*]}"
  fi
  echo "- Invariants: $fail_hits FAIL, $warn_hits WARN"
  if [ "$fail_hits" != "0" ] || [ "$warn_hits" != "0" ]; then
    echo; echo "| level | check | count | detail |"; echo "|---|---|---|---|"
    awk -F'|' '($1 == "FAIL" || $1 == "WARN") && $3 + 0 > 0 { printf "| %s | %s | %s | %s |\n", $1, $2, $3, $4 }' "$WORK/invariants.txt"
  fi
} >> "$SUMMARY_FILE"
cat "$WORK/invariants.txt" | grep -v '^INFO|' | awk -F'|' '$3 + 0 > 0' || true
say "staging after: profiles=$after_profiles rounds=$after_rounds ledger=$after_ledger; invariants FAIL=$fail_hits WARN=$warn_hits"
[ "$fail_hits" = "0" ] || { echo "::error::invariants FAIL on the mirrored data"; exit 1; }
say "mirror complete"
