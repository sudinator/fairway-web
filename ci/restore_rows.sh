#!/usr/bin/env bash
# 212.163 — surgical restore: put ONE game (or one member's round) back the way it was in a dated backup,
# leaving everything else in the target database untouched.
#
# Used by .github/workflows/restore-rows.yml (into staging or, with the confirmation phrase, production).
# Rehearsed by ci/test_restore_rows_local.sh.
#
# How: the dated dump has already been loaded into a scratch Postgres (SCRATCH_URL). The rows of the scope are
# copied out of it table by table, then written into the target in ONE transaction: the scope's existing child
# rows are deleted and the backup's rows inserted (the parent row is upserted), with the tables' user triggers
# switched off for the transaction — these rows passed every guard when they were first written, and the guards
# would otherwise refuse them (setup locks, ended-game locks, posted-round locks) or act on them (a "you were
# added to a game" notification for every player). Nothing else is touched: no notifications, logs, money,
# tee times or events.
#
# Scope "game": games (the row) + game_players, rounds, holes (of those rounds), game_contests,
#               game_contest_entries (of those contests), game_alt_shot_scores, score_audit — by game id or code.
# Scope "round": rounds (the row) + holes — by round id. For a member's solo round; a round played in a game
#                also has game-side scores in game_players, so use the game scope for those.
#
# Inputs (environment):
#   SCRATCH_URL   the scratch database holding the dated backup (public schema, data)
#   TARGET_URL    staging or production session-pooler URL
#   TARGET        staging (default) or production — production needs RESTORE_CONFIRM "RESTORE PRODUCTION <BACKUP_DATE>"
#   SCOPE         game | round
#   ID            the game's id or 6-character code, or the round's id
#   APPLY         1 writes; anything else is a dry run that only reports what would change
#   BACKUP_DATE   for the confirmation phrase and the summary
#   SUMMARY_FILE  markdown summary (default /dev/null)
#   PRODUCTION_REF, MIRROR_ALLOW_LOCAL as in mirror_staging.sh
set -euo pipefail
: "${SCRATCH_URL:?}"; : "${TARGET_URL:?}"; : "${SCOPE:?}"; : "${ID:?}"
TARGET="${TARGET:-staging}"; APPLY="${APPLY:-0}"; BACKUP_DATE="${BACKUP_DATE:-unknown}"; SUMMARY_FILE="${SUMMARY_FILE:-/dev/null}"
PRODUCTION_REF="${PRODUCTION_REF:-epmbsmykyrnoiccwnoxq}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT      # replaced by on_exit once the summary starts
say()  { echo "$*"; }
note() { echo "$*" >> "$SUMMARY_FILE"; }
Sq()   { psql "$SCRATCH_URL" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
Tq()   { psql "$TARGET_URL"  -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }

# ---------------------------------------------------------------- guards
case "$SCOPE" in game|round) ;; *) echo "::error::SCOPE must be game or round"; exit 1 ;; esac
echo "$ID" | grep -Eq '^[A-Za-z0-9-]{1,36}$' || { echo "::error::ID must be a uuid or a game code (letters, digits, dashes)"; exit 1; }
case "$TARGET" in
  staging)
    case "$TARGET_URL" in *"$PRODUCTION_REF"*) echo "::error::TARGET=staging but the URL carries the production ref — refusing"; exit 1 ;; esac ;;
  production)
    [ "${RESTORE_CONFIRM:-}" = "RESTORE PRODUCTION $BACKUP_DATE" ] || { echo "::error::production needs RESTORE_CONFIRM 'RESTORE PRODUCTION $BACKUP_DATE' — refusing"; exit 1; }
    case "$TARGET_URL" in *"$PRODUCTION_REF"*) ;; *) [ "${MIRROR_ALLOW_LOCAL:-0}" = "1" ] || { echo "::error::TARGET=production but the URL does not carry the production ref — refusing"; exit 1; } ;; esac ;;
  *) echo "::error::TARGET must be staging or production"; exit 1 ;;
esac
case "$TARGET_URL" in *pooler.supabase.com:5432/*) ;; *) [ "${MIRROR_ALLOW_LOCAL:-0}" = "1" ] || { echo "::error::TARGET_URL is not a session-pooler URL — refusing"; exit 1; } ;; esac
Sq "select 1" > /dev/null 2>&1 || { echo "::error::cannot connect to the scratch database"; exit 1; }
Tq "select 1" > /dev/null 2>&1 || { echo "::error::cannot connect to the target (libpq's message withheld)"; exit 1; }

# ---------------------------------------------------------------- resolve the scope in the BACKUP
if [ "$SCOPE" = "game" ]; then
  root_id="$(Sq "select id from public.games where id::text = '$ID' or upper(code) = upper('$ID') limit 1")"
  [ -n "$root_id" ] || { echo "::error::no game with id or code '$ID' in the backup of $BACKUP_DATE"; exit 1; }
  label="$(Sq "select coalesce(name, '(unnamed)') || ' · ' || coalesce(code, '') || ' · ' || coalesce(played_at::text, '') || ' · ' || status from public.games where id = '$root_id'")"
  # table|parent-column|filter (rows of the scope in the backup); the order is the insert order (parents first)
  plan="games|id|id = '$root_id'
game_players|game_id|game_id = '$root_id'
rounds|game_id|game_id = '$root_id'
holes|round_id|round_id in (select id from public.rounds where game_id = '$root_id')
game_contests|game_id|game_id = '$root_id'
game_contest_entries|contest_id|contest_id in (select id from public.game_contests where game_id = '$root_id')
game_alt_shot_scores|game_id|game_id = '$root_id'
score_audit|game_id|game_id = '$root_id'"
else
  root_id="$(Sq "select id from public.rounds where id::text = '$ID' limit 1")"
  [ -n "$root_id" ] || { echo "::error::no round with id '$ID' in the backup of $BACKUP_DATE"; exit 1; }
  label="$(Sq "select 'round of ' || coalesce((select display_name from public.profiles p where p.id = r.user_id), r.user_id::text) || ' · ' || coalesce(r.played_at::text, '') || ' · ' || r.status from public.rounds r where r.id = '$root_id'")"
  plan="rounds|id|id = '$root_id'
holes|round_id|round_id = '$root_id'"
fi
say "scope: $SCOPE $root_id — $label (backup of $BACKUP_DATE)"

# ---------------------------------------------------------------- copy the scope out of the backup
tables=(); declare -A filter_of; declare -A tfilter_of; declare -A inbackup
while IFS='|' read -r t col f; do
  [ -n "$t" ] || continue
  [ "$(Sq "select to_regclass('public.$t') is not null")" = "t" ] || { say "$t: not in the backup — skipped"; continue; }
  [ "$(Tq "select to_regclass('public.$t') is not null")" = "t" ] || { say "$t: not on the target — skipped"; continue; }
  cols="$(Sq "select string_agg(quote_ident(column_name), ',' order by ordinal_position) from information_schema.columns s where table_schema = 'public' and table_name = '$t' and is_generated = 'NEVER' and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = '$t' and column_name = s.column_name)")"
  # only columns the TARGET also has (the schema may have moved on since the backup); the rest take their defaults
  cols="$(Tq "select string_agg(c, ',' order by o) from unnest(string_to_array('$cols', ',')) with ordinality as x(c, o) where exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = '$t' and column_name = trim(both '\"' from x.c) and is_generated = 'NEVER')")"
  psql "$SCRATCH_URL" -X -q -At -v ON_ERROR_STOP=1 -c "\\copy (select $cols from public.$t where $f) to '$W/$t.csv' with (format csv, header)"
  n="$(Sq "select count(*) from public.$t where $f")"      # counted in SQL: a value with a newline would fool wc -l
  say "$t: $n row(s) in the backup"
  tables+=("$t"); filter_of[$t]="$f"; inbackup[$t]="$n"
  # on the TARGET the scope also covers rows whose parent is only in the backup (a hole whose round was deleted
  # and is coming back): judged against the backup's parents too, so the delete and the proof see the same rows
  case "$t" in
    holes) tfilter_of[$t]="($f or round_id in (select id from t_rounds))" ;;
    game_contest_entries) tfilter_of[$t]="($f or contest_id in (select id from t_game_contests))" ;;
    *) tfilter_of[$t]="$f" ;;
  esac
done <<< "$plan"

# ---------------------------------------------------------------- what the target has now
WROTE=0
on_exit() {
  rc=$?
  if [ "$APPLY" = 1 ] && [ "$rc" -ne 0 ]; then
    if [ "$WROTE" = 1 ]; then note "- **Written, but the proof after the write failed** (exit $rc) — read the log before doing anything else."
    else note "- **ROLLED BACK — nothing written** (exit $rc): the transaction did not complete; the target is as it was."; fi
  fi
  rm -rf "$W"
}
trap on_exit EXIT
{
  echo "- Scope: **$SCOPE** \`$root_id\` — $label"
  echo "- Source: backup of **$BACKUP_DATE** → target: **$( [ "$TARGET" = staging ] && echo Staging || echo PRODUCTION )** — $( [ "$APPLY" = 1 ] && echo "applying…" || echo "dry run, nothing written" )"
  echo; echo "| table | in the backup | on the target now | after the restore |"; echo "|---|---|---|---|"
} >> "$SUMMARY_FILE"
for t in "${tables[@]}"; do
  before="$(Tq "select count(*) from public.$t where ${filter_of[$t]}")"
  inb="${inbackup[$t]}"
  echo "| $t | $inb | $before | $( [ "$APPLY" = 1 ] && echo "$inb (if the write completes)" || echo "($inb)" ) |" >> "$SUMMARY_FILE"
done

[ "$APPLY" = 1 ] || { say "dry run — nothing written"; exit 0; }

# ---------------------------------------------------------------- write, in one transaction, triggers off
pk_of() {
  local pk
  pk="$(Tq "select string_agg(quote_ident(a.attname), ',' order by array_position(c.conkey, a.attnum)) from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey) where c.contype = 'p' and c.conrelid = 'public.$1'::regclass")"
  [ -n "$pk" ] || { echo "::error::$1 has no primary key — cannot upsert" >&2; exit 1; }
  echo "$pk"
}
{
  echo "begin;"
  echo "set local lock_timeout = '10s';"     # disabling triggers takes an exclusive lock: fail fast behind a long app transaction, never queue everyone
  # 1. the backup's rows into temp tables — no constraints copied, so a NOT NULL column added since the backup
  #    does not refuse the rows (it takes its default on insert)
  for t in "${tables[@]}"; do
    hdr="$(head -1 "$W/$t.csv")"
    echo "create temp table t_$t as select $hdr from public.$t with no data;"
    echo "\\copy t_$t ($hdr) from '$W/$t.csv' with (format csv, header)"
  done
  for t in "${tables[@]}"; do echo "alter table public.$t disable trigger user;"; done
  # 2. rows the scope has now but the backup did not: gone, children first
  for (( i=${#tables[@]}-1; i>=0; i-- )); do
    t="${tables[$i]}"; pk="$(pk_of "$t")"
    echo "delete from public.$t where ${tfilter_of[$t]} and ($pk) not in (select $pk from t_$t);"
  done
  # 3. the backup's rows, parents first: upsert by primary key
  for t in "${tables[@]}"; do
    hdr="$(head -1 "$W/$t.csv")"; pk="$(pk_of "$t")"
    set="$(echo "$hdr" | tr ',' '\n' | grep -v -x -F "$(echo "$pk" | tr ',' '\n')" | awk '{printf "%s%s = excluded.%s", (NR > 1 ? ", " : ""), $1, $1}')"
    # an identity column (score_audit.id, GENERATED ALWAYS) keeps the backup's value: it is the row's identity
    if [ -n "$set" ]; then
      echo "insert into public.$t ($hdr) overriding system value select $hdr from t_$t on conflict ($pk) do update set $set;"
    else
      echo "insert into public.$t ($hdr) overriding system value select $hdr from t_$t on conflict ($pk) do nothing;"
    fi
  done
  # 4. any identity/serial sequence never falls behind the ids just written
  for t in "${tables[@]}"; do
    for col in $(Tq "select a.attname from pg_attribute a where a.attrelid = 'public.$t'::regclass and a.attnum > 0 and not a.attisdropped and pg_get_serial_sequence('public.$t', a.attname) is not null"); do
      echo "select setval(pg_get_serial_sequence('public.$t', '$col'), greatest(coalesce((select max($col) from public.$t), 1), (select last_value from pg_sequences s, lateral (select pg_get_serial_sequence('public.$t', '$col') as q) z where (s.schemaname || '.' || s.sequencename) = z.q), 1));"
    done
  done
  for t in "${tables[@]}"; do echo "alter table public.$t enable trigger user;"; done
  echo "commit;"
} > "$W/apply.sql"
# the transaction's output stays in a file: a COPY error would print a member's row
if ! psql "$TARGET_URL" -X -q -v ON_ERROR_STOP=1 -f "$W/apply.sql" > "$W/apply.log" 2>&1; then
  echo "::error::the restore transaction failed and was rolled back:"; grep -E '^psql:.*ERROR|^ERROR' "$W/apply.log" | head -5; exit 1
fi
WROTE=1

# ---------------------------------------------------------------- prove it
for t in "${tables[@]}"; do
  inb="${inbackup[$t]}"
  now="$(Tq "select count(*) from public.$t where ${filter_of[$t]}")"
  [ "$now" = "$inb" ] || { echo "::error::$t: $now row(s) on the target after the restore, backup had $inb"; exit 1; }
  [ "$(Tq "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.oid = 'public.$t'::regclass and not t.tgisinternal and t.tgenabled = 'D'")" = "0" ] || { echo "::error::$t still has disabled triggers"; exit 1; }
done
say "restored: every table's scope count equals the backup's; triggers re-enabled"
note "- **Restored.** Every table's count for the scope equals the backup's; the tables' triggers are enabled again."
