#!/usr/bin/env bash
# 212.196 — every Ryder Cup format end to end: the real screens → PostgREST → a real database (lib/cup-e2e.tsx).
# Run ci/test_fresh_db_local.sh first (it leaves the whole migration chain in bnn_local_chain); this works on a copy.
#   BNN_SCRATCH_DATABASE_URL=postgresql://postgres@127.0.0.1:5433/postgres POSTGREST_BIN=/path/postgrest bash ci/test_cup_e2e.sh
# E2E_ONLY="trifecta 4v3" runs one case; E2E_SHOW=1 prints each Results screen. Scratch servers only: it DROPS bnn_e2e.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; cd "$ROOT"
ADMIN="${BNN_SCRATCH_DATABASE_URL:?set BNN_SCRATCH_DATABASE_URL to a superuser connection on a scratch server}"; BIN="${POSTGREST_BIN:?set POSTGREST_BIN to a postgrest binary}"
case "$ADMIN" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "refusing: only a local scratch server"; exit 1;; esac
BASE="${ADMIN%/*}"; HOSTPORT="${BASE##*@}"; SECRET="e2e-only-secret-that-is-at-least-32-characters"; PORT="${E2E_PORT:-3998}"
psql "$ADMIN" -X -q -c "select pg_terminate_backend(pid) from pg_stat_activity where datname in ('bnn_e2e','bnn_local_chain') and pid <> pg_backend_pid()" >/dev/null
psql "$ADMIN" -X -q -v ON_ERROR_STOP=1 -c "drop database if exists bnn_e2e with (force)" -c "create database bnn_e2e template bnn_local_chain" -c "alter role authenticator login noinherit" -c "grant anon, authenticated, service_role to authenticator"
psql "$BASE/bnn_e2e" -X -q -v ON_ERROR_STOP=1 -f ci/cup_e2e_seed.sql
CONF="$(mktemp)"; printf 'db-uri = "postgres://authenticator@%s/bnn_e2e"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "%s"\nserver-host = "127.0.0.1"\nserver-port = %s\nlog-level = "error"\n' "$HOSTPORT" "$SECRET" "$PORT" > "$CONF"
"$BIN" "$CONF" >/tmp/bnn_e2e_postgrest.log 2>&1 & PID=$!; trap 'kill $PID 2>/dev/null || true; rm -f "$CONF"' EXIT
for _ in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.5; done
rm -rf .testout-screens; npx tsc -p tsconfig.screens.json; node ci/patch_test_aliases.mjs .testout-screens >/dev/null
E2E_REST_URL="http://127.0.0.1:$PORT" E2E_JWT_SECRET="$SECRET" node .testout-screens/lib/cup-e2e.js
