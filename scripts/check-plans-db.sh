#!/bin/bash
# Database checks for plans, trial, limits and sessions (scripts/plans/db-checks.sql).
#
# Builds a throwaway Postgres in a temp folder from the latest schema backup
# (backups/*/schema.sql, made by scripts/backup), applies migrations 0033–0036
# on top, runs the checks and deletes it all. Never touches the live database.
# Needs a local Postgres 17 (brew install postgresql@17).
set -euo pipefail
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCHEMA="$(ls -t "$ROOT"/backups/*/schema.sql 2>/dev/null | head -1 || true)"
[ -n "$SCHEMA" ] || { echo "No schema backup in backups/ (run scripts/backup first)"; exit 1; }

DIR="$(mktemp -d)"
PORT=$((55000 + RANDOM % 1000))
cleanup() { pg_ctl -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

initdb -D "$DIR/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
P() { psql -h "$DIR" -p "$PORT" -U postgres -q "$@"; }

P -c "create database ritmo"
for r in anon authenticated service_role supabase_auth_admin dashboard_user supabase_storage_admin supabase_admin authenticator supabase_realtime_admin; do
  P -c "create role $r" >/dev/null
done
# The backup's storage-schema extras need Supabase's own Postgres build; the
# public and auth schemas load fine.
P -d ritmo -f "$SCHEMA" >/dev/null 2>&1 || true
P -d ritmo -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/0033_auto_enable_rls.sql" >/dev/null 2>&1

# A teacher who exists before the change (gets Full until 31 January 2027).
P -d ritmo -v ON_ERROR_STOP=1 <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'legacy@example.test', '{"name":"Legacy"}');
insert into public.classes (teacher_id, name, join_code) select id, 'Legacy class', 'legacy01' from public.teachers where email = 'legacy@example.test';
insert into public.assignments (class_id, lesson_id) select id, '1' from public.classes where name = 'Legacy class';
SQL

echo "Schema: ${SCHEMA#$ROOT/}"
for m in 0034_plans_and_trial 0035_sign_in_and_devices 0036_teacher_private_columns; do
  P -d ritmo -v ON_ERROR_STOP=1 -1 -f "$ROOT/supabase/migrations/$m.sql" >/dev/null
  echo "applied $m"
done
P -d ritmo -f "$ROOT/scripts/plans/db-checks.sql" 2>&1 | sed -e "s/^psql:[^:]*:[0-9]*: //" -e "s/^NOTICE:  //" | grep -v "^ *$"
exit ${PIPESTATUS[0]}
