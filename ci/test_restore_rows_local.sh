#!/usr/bin/env bash
# 212.163 — rehearsal of ci/restore_rows.sh (surgical restore of one game / one round) on local Postgres.
#
#   PROD_URL     a database built by ci/test_fresh_db_local.sh (chain + fixtures) — plays the live database
#   SCRATCH_URL  an EMPTY database the test fills with a dump of PROD_URL taken first — plays the dated backup
#
# Damages a game in PROD (a deleted hole, a changed score, a removed player, a hole added since, a round added
# since) and proves the restore puts the scope back exactly (row-for-row equality with the backup), that the
# dry run changes nothing, that nothing outside the scope changed (every other table's row count and a checksum
# of another game), that the guards refuse production without the phrase, and that triggers are back on.
set -euo pipefail
: "${PROD_URL:?}"; : "${SCRATCH_URL:?}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
P() { psql "$PROD_URL"    -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
S() { psql "$SCRATCH_URL" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
fail() { echo "FAIL: $*"; exit 1; }
TABLES="games game_players rounds holes game_contests game_contest_entries game_alt_shot_scores score_audit"

# --- the "backup": a dump of PROD loaded into SCRATCH the way backup-production's scratch restore does it
pg_dump "$PROD_URL" --format=custom --no-owner --schema=public --file "$W/backup.dump"
sed -e 's/create extension if not exists pg_cron;//' "$HERE/local_supabase_shim.sql" > "$W/shim.sql"
psql "$SCRATCH_URL" -X -q -v ON_ERROR_STOP=1 -f "$W/shim.sql" > /dev/null 2>&1
pg_restore --dbname "$SCRATCH_URL" --no-owner --no-privileges --schema=public --section=pre-data --section=data "$W/backup.dump" 2> "$W/restore.err" || true
[ "$(grep -c '^pg_restore: error' "$W/restore.err" || true)" = "0" ] || { head -5 "$W/restore.err"; fail "scratch restore had errors"; }

# --- pick a finished game with holes, and a bystander game
game="$(P "select g.id from public.games g where exists (select 1 from public.rounds r join public.holes h on h.round_id = r.id where r.game_id = g.id) order by g.created_at limit 1")"
[ -n "$game" ] || fail "fixture has no game with holes"
code="$(P "select code from public.games where id = '$game'")"
other="$(P "select id from public.games where id <> '$game' order by created_at limit 1")"
snap() {  # snap <url> <game> → one checksum over every scoped table's rows for that game
  local u="$1" g="$2" t out=""
  for t in $TABLES; do
    case "$t" in
      games) f="id = '$g'" ;; holes) f="round_id in (select id from public.rounds where game_id = '$g')" ;;
      game_contest_entries) f="contest_id in (select id from public.game_contests where game_id = '$g')" ;;
      *) f="game_id = '$g'" ;;
    esac
    cols="$(S "select string_agg(quote_ident(column_name), ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = '$t'")"
    out="$out $t:$(psql "$u" -X -q -At -v ON_ERROR_STOP=1 -c "select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from (select $cols from public.$t t where $f) x")"
  done
  echo "$out"
}
counts() { local t out=""; for t in $(P "select tablename from pg_tables where schemaname = 'public' order by 1"); do out="$out $t:$(P "select count(*) from public.\"$t\"")"; done; echo "$out"; }
backup_snap="$(snap "$SCRATCH_URL" "$game")"
other_before="$(snap "$PROD_URL" "$other")"
[ "$(snap "$PROD_URL" "$game")" = "$backup_snap" ] || fail "before any damage, live and backup should agree"

# --- the schema has moved on since the backup: a NOT NULL column with a default, and a game name with a newline
P "alter table public.holes add column added_since_backup int not null default 0" > /dev/null
P "begin; alter table public.games disable trigger user; update public.games set name = E'Saturday\\nSkins' where id = '$game'; alter table public.games enable trigger user; commit;" > /dev/null
S "begin; update public.games set name = E'Saturday\\nSkins' where id = '$game'; commit;" > /dev/null
backup_snap="$(snap "$SCRATCH_URL" "$game")"

# --- damage the game in PROD (as postgres, triggers off, like a bug or a bad repair script would)
round="$(P "select r.id from public.rounds r join public.holes h on h.round_id = r.id where r.game_id = '$game' limit 1")"
round2="$(P "select r.id from public.rounds r join public.holes h on h.round_id = r.id where r.game_id = '$game' and r.id <> '$round' limit 1")"
player_uid="$(P "select user_id from public.game_players where game_id = '$game' and user_id is not null limit 1")"
P "begin;
   alter table public.holes disable trigger user; alter table public.game_players disable trigger user; alter table public.rounds disable trigger user;
   delete from public.rounds where id = '$round2';                                   -- a round deleted, its holes left orphaned
   update public.holes set strokes = 1 where round_id = '$round2' and hole_number = 1;  -- …and one of them changed since
   delete from public.holes where id = (select id from public.holes where round_id = '$round' order by hole_number limit 1);
   update public.holes set strokes = strokes + 3 where id = (select id from public.holes where round_id = '$round' order by hole_number desc limit 1);
   delete from public.game_players where game_id = '$game' and user_id = '$player_uid';
   insert into public.holes (round_id, hole_number, strokes, par) select '$round', 99, 9, 4;
   insert into public.rounds (game_id, user_id, status, played_at) select '$game', id, 'final', now()::date from auth.users where id not in (select user_id from public.rounds where game_id = '$game' and user_id is not null) limit 1;
   alter table public.holes enable trigger user; alter table public.game_players enable trigger user; alter table public.rounds enable trigger user;
   commit;" > /dev/null
[ "$(snap "$PROD_URL" "$game")" != "$backup_snap" ] || fail "damage did not change the live game"
counts_before="$(counts)"

# --- dry run: reports, changes nothing
: > "$W/dry.md"
SCRATCH_URL="$SCRATCH_URL" TARGET_URL="$PROD_URL" TARGET=staging SCOPE=game ID="$code" APPLY=0 BACKUP_DATE=rehearsal SUMMARY_FILE="$W/dry.md" MIRROR_ALLOW_LOCAL=1 \
  bash "$HERE/restore_rows.sh" > "$W/dry.log" 2>&1 || { tail -5 "$W/dry.log"; fail "dry run failed"; }
grep 'dry run, nothing written' "$W/dry.md" > /dev/null || fail "dry-run summary missing"
[ "$(counts)" = "$counts_before" ] || fail "the dry run changed something"

# --- production without the phrase: refused
if SCRATCH_URL="$SCRATCH_URL" TARGET_URL="$PROD_URL" TARGET=production SCOPE=game ID="$code" APPLY=1 BACKUP_DATE=rehearsal MIRROR_ALLOW_LOCAL=1 \
   bash "$HERE/restore_rows.sh" > "$W/noconf.log" 2>&1; then fail "production without the phrase should be refused"; fi
grep 'needs RESTORE_CONFIRM' "$W/noconf.log" > /dev/null || fail "wrong refusal"
[ "$(counts)" = "$counts_before" ] || fail "the refusal changed something"

# --- the restore (by code, as the owner would type it)
: > "$W/apply.md"
SCRATCH_URL="$SCRATCH_URL" TARGET_URL="$PROD_URL" TARGET=production RESTORE_CONFIRM="RESTORE PRODUCTION rehearsal" SCOPE=game ID="$code" APPLY=1 BACKUP_DATE=rehearsal SUMMARY_FILE="$W/apply.md" MIRROR_ALLOW_LOCAL=1 \
  bash "$HERE/restore_rows.sh" > "$W/apply.log" 2>&1 || { tail -10 "$W/apply.log"; fail "restore failed"; }
[ "$(snap "$PROD_URL" "$game")" = "$backup_snap" ] || fail "the game is not back to the backup, row for row"
[ "$(snap "$PROD_URL" "$other")" = "$other_before" ] || fail "another game changed"
# every table outside the scope has the same row count as before the restore; the scoped ones are back to the backup's
for pair in $counts_before; do
  t="${pair%%:*}"; n="${pair#*:}"
  case " $TABLES " in *" $t "*) continue ;; esac
  [ "$(P "select count(*) from public.\"$t\"")" = "$n" ] || fail "$t changed although it is outside the scope"
done
[ "$(P "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal and t.tgenabled = 'D'")" = "0" ] || fail "a trigger is still disabled"
grep '| holes |' "$W/apply.md" > /dev/null || fail "summary table missing"
grep 'Restored\.' "$W/apply.md" > /dev/null || fail "summary lacks the Restored line"
[ "$(P "select count(*) from public.holes where round_id = '$round2' and added_since_backup <> 0")" = "0" ] || fail "the added column should carry its default"

# --- a write that fails rolls back and says so (a constraint the backup's rows cannot satisfy; NOT VALID so it only bites new rows)
P "alter table public.holes add constraint boom check (strokes < 0) not valid" > /dev/null
: > "$W/fail.md"
if SCRATCH_URL="$SCRATCH_URL" TARGET_URL="$PROD_URL" TARGET=staging SCOPE=game ID="$code" APPLY=1 BACKUP_DATE=rehearsal SUMMARY_FILE="$W/fail.md" MIRROR_ALLOW_LOCAL=1 \
   bash "$HERE/restore_rows.sh" > "$W/fail.log" 2>&1; then fail "a NOT NULL column without a default should make the write fail"; fi
grep 'ROLLED BACK' "$W/fail.md" > /dev/null || fail "summary should say ROLLED BACK"
[ "$(snap "$PROD_URL" "$game")" = "$backup_snap" ] || fail "the failed write changed the game"
[ "$(P "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not t.tgisinternal and t.tgenabled = 'D'")" = "0" ] || fail "a trigger stayed disabled after the rollback"
P "alter table public.holes drop constraint boom" > /dev/null

# --- round scope on a different damage
P "begin; alter table public.holes disable trigger user; delete from public.holes where round_id = '$round'; alter table public.holes enable trigger user; commit;" > /dev/null
SCRATCH_URL="$SCRATCH_URL" TARGET_URL="$PROD_URL" TARGET=staging SCOPE=round ID="$round" APPLY=1 BACKUP_DATE=rehearsal MIRROR_ALLOW_LOCAL=1 \
  bash "$HERE/restore_rows.sh" > "$W/round.log" 2>&1 || { tail -10 "$W/round.log"; fail "round restore failed"; }
[ "$(snap "$PROD_URL" "$game")" = "$backup_snap" ] || fail "after the round restore the game is not back to the backup"

# --- a game that is not in the backup
if SCRATCH_URL="$SCRATCH_URL" TARGET_URL="$PROD_URL" TARGET=staging SCOPE=game ID=NOPE99 APPLY=1 BACKUP_DATE=rehearsal MIRROR_ALLOW_LOCAL=1 \
   bash "$HERE/restore_rows.sh" > "$W/nope.log" 2>&1; then fail "unknown game should fail"; fi
grep 'no game with id or code' "$W/nope.log" > /dev/null || fail "wrong message for an unknown game"
echo "restore rows rehearsal: PASS"
