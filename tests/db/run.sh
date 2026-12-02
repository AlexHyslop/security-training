#!/usr/bin/env bash
# Database tests: migrations from scratch, seed (twice), isolation check, and proof
# that the isolation check catches each deliberately broken rule in tests/db/sabotage.
#
# Needs a local PostgreSQL 16+ and a superuser connection, e.g.
#   PGHOST=/tmp PGPORT=5432 PGUSER=postgres tests/db/run.sh
# Creates and drops its own databases and an "st_owner" role (no superuser, like Neon).
set -euo pipefail
cd "$(dirname "$0")/../.."

SU="${PGUSER:-postgres}"
psql_su() { psql -X -q -v ON_ERROR_STOP=1 -U "$SU" -d postgres "$@"; }
psql_db() { local db=$1; shift; psql -X -q -v ON_ERROR_STOP=1 -U st_owner -d "$db" "$@"; }

psql_su -c "drop database if exists st_test" -c "drop database if exists st_sabotage" >/dev/null
psql_su -c "drop role if exists app_runtime" -c "drop role if exists st_owner" >/dev/null
psql_su -c "create role st_owner login createrole nosuperuser" -c "create database st_test owner st_owner" >/dev/null

echo "== migrations"
for f in drizzle/0*.sql; do
  psql_db st_test -1 -f "$f" >/dev/null
  echo "   applied $(basename "$f")"
done

echo "== seed (run twice: must be idempotent)"
psql_db st_test -f scripts/seed-demo.sql >/dev/null
psql_db st_test -f scripts/seed-demo.sql >/dev/null

echo "== isolation check"
psql_db st_test -f scripts/isolation-check.sql 2>&1 | grep -o "Tenant isolation check passed.*" || { echo "FAILED"; exit 1; }

echo "== sabotage: every broken rule must be caught"
failed=0
for s in tests/db/sabotage/*.sql; do
  psql_su -c "drop database if exists st_sabotage" -c "create database st_sabotage template st_test owner st_owner" >/dev/null
  # Some breaks need superuser (e.g. granting BYPASSRLS); files mark that with "-- as: superuser".
  if grep -q "^-- as: superuser" "$s"; then
    psql -X -q -v ON_ERROR_STOP=1 -U "$SU" -d st_sabotage -f "$s" >/dev/null
  else
    psql_db st_sabotage -f "$s" >/dev/null
  fi
  if psql_db st_sabotage -f scripts/isolation-check.sql >/dev/null 2>&1; then
    echo "   NOT CAUGHT  $(basename "$s")"
    failed=1
  else
    echo "   caught      $(basename "$s")"
  fi
  if grep -q "^-- as: superuser" "$s"; then psql_su -c "alter role app_runtime nobypassrls" >/dev/null; fi
done
psql_su -c "drop database if exists st_sabotage" >/dev/null

echo "== learner and phishing rows cannot mix customers even as the owner"
if psql_db st_test -c "insert into enrolments (tenant_id, assignment_id, learner_id)
  select '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-0000000a2001', '00000000-0000-4000-9000-0000000f1001'" >/dev/null 2>&1; then
  echo "   NOT REFUSED"; failed=1
else
  echo "   refused"
fi

psql_su -c "drop database if exists st_test" >/dev/null
psql_su -c "drop role if exists app_runtime" -c "drop role if exists st_owner" >/dev/null
[ "$failed" = 0 ] && echo "ALL DATABASE TESTS PASSED" || { echo "DATABASE TESTS FAILED"; exit 1; }
