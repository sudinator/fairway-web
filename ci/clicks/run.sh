#!/usr/bin/env bash
# 212.212 (owner, Dec 30: "this is the right method to test"): the built app, clicked through in real Chrome, one browser per member, over a scratch
# database. See README.md here. Scratch servers only: it DROPS bnn_flow. Ports 3996 (app), 3997 (sign-in stand-in), 3998 (PostgREST).
#   bash ci/clicks/run.sh                    build, then every flow
#   bash ci/clicks/run.sh cup-scramble …     build, then these flows (SKIP_BUILD=1 keeps the last build)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"; export CLICKS_DIR="${CLICKS_DIR:-/tmp/bnn-clicks}"; W="$CLICKS_DIR"; mkdir -p "$W/shots" "$W/app"
ADMIN="${BNN_SCRATCH_DATABASE_URL:?a superuser connection on a scratch server that has bnn_local_chain (ci/test_fresh_db_local.sh)}"; BIN="${POSTGREST_BIN:?a postgrest binary}"
case "$ADMIN" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "refusing: only a local scratch server"; exit 1;; esac
BASE="${ADMIN%/*}"; HOSTPORT="${BASE##*@}"; stop() { [ -f "$W/$1.pid" ] && { kill "$(cat "$W/$1.pid")" 2>/dev/null || true; }; rm -f "$W/$1.pid"; return 0; }
db() {   # a fresh database for each flow
  stop rest; psql "$ADMIN" -Xqc "select pg_terminate_backend(pid) from pg_stat_activity where datname in ('bnn_flow','bnn_local_chain') and pid <> pg_backend_pid()" >/dev/null
  psql "$ADMIN" -Xq -v ON_ERROR_STOP=1 -c "drop database if exists bnn_flow with (force)" -c "create database bnn_flow template bnn_local_chain" -c "alter role authenticator login noinherit" -c "grant anon, authenticated, service_role to authenticator" 2>/dev/null
  psql "$BASE/bnn_flow" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/ci/cup_e2e_seed.sql" -f "$HERE/foreign_keys.sql"
  printf 'db-uri = "postgres://authenticator@%s/bnn_flow"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "e2e-only-secret-that-is-at-least-32-characters"\nserver-host = "127.0.0.1"\nserver-port = 3998\nlog-level = "error"\n' "$HOSTPORT" > "$W/rest.conf"
  setsid nohup "$BIN" "$W/rest.conf" > "$W/rest.log" 2>&1 & echo $! > "$W/rest.pid"; sleep 2
}
[ "${1:-}" = db ] && { db; exit 0; }
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3997 NEXT_PUBLIC_SUPABASE_ANON_KEY="$(node "$HERE/gate.cjs" anon)" SUPABASE_SERVICE_ROLE_KEY="$(node "$HERE/gate.cjs" service_role)" PUSH_WEBHOOK_SECRET=x NEXT_TELEMETRY_DISABLED=1
if [ -z "${SKIP_BUILD:-}" ]; then
  tar -C "$ROOT" --exclude=./node_modules --exclude=./.next --exclude='./.testout*' --exclude=./.git -cf - . | tar -C "$W/app" -xf -; [ -e "$W/app/node_modules" ] || cp -r "$ROOT/node_modules" "$W/app/node_modules"
  (cd "$W/app" && npm run build > "$W/build.log" 2>&1) || { tail -20 "$W/build.log"; exit 1; }
fi
stop next; (cd "$W/app"; setsid nohup node node_modules/next/dist/bin/next start -p 3996 > "$W/next.log" 2>&1 & echo $! > "$W/next.pid"); sleep 5; trap 'stop next; stop rest' EXIT
[ "${1:-}" != crawl ] || { shift; node "$HERE/crawl.cjs" "$@"; exit; }   # crawl <member> <minutes>: press everything, report what breaks
[ $# -gt 0 ] || set -- $(ls "$HERE"/flow-*.cjs | sed 's/.*flow-\(.*\)\.cjs/\1/')
bad=0; for f in "$@"; do node "$HERE/flow-$f.cjs" > "$W/$f.log" 2>&1 || bad=1; echo "$f: $(grep '^PATHS' "$W/$f.log" || echo 'did not finish')"; grep '✗' "$W/$f.log" || true; done; exit $bad
