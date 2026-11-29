#!/usr/bin/env bash
# Full backup of the Ritmo database (read-only: pg_dump never changes it).
#
#   scripts/backup/dump-database.sh backups/<date>
#
# Needs SUPABASE_DB_URL in .env.backup.local (git-ignored), the Session
# pooler URI from Supabase → Connect → Direct → Session pooler, with the
# database password filled in. The URL is never printed.
#
# Writes into the folder:
#   database.dump          everything (all schemas: public, auth users,
#                          storage metadata, …), pg_dump custom format
#   schema.sql             plain-SQL schema of public, auth and storage,
#                          for reading
#   restore-list.txt       pg_restore --list of database.dump
#   live-row-counts.tsv    exact row counts per table, read from the live
#                          database right after the dump
#   dump-row-counts.tsv    row counts per table counted inside the dump
set -euo pipefail
OUT="${1:?usage: dump-database.sh <backup folder>}"
PG=/opt/homebrew/opt/postgresql@17/bin
set -a; source .env.backup.local; set +a
: "${SUPABASE_DB_URL:?SUPABASE_DB_URL missing in .env.backup.local}"
mkdir -p "$OUT"

echo "dumping the whole database…"
"$PG/pg_dump" "$SUPABASE_DB_URL" --format=custom --compress=6 --file="$OUT/database.dump"
echo "schema (public, auth, storage) as plain SQL…"
"$PG/pg_dump" "$SUPABASE_DB_URL" --schema-only --schema=public --schema=auth --schema=storage --file="$OUT/schema.sql"
"$PG/pg_restore" --list "$OUT/database.dump" > "$OUT/restore-list.txt"

echo "live row counts…"
"$PG/psql" "$SUPABASE_DB_URL" -X -A -t -F $'\t' -v ON_ERROR_STOP=1 <<'SQL' > "$OUT/live-row-counts.tsv"
select format('%I.%I', n.nspname, c.relname),
       (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and n.nspname in ('public', 'auth', 'storage')
order by 1;
SQL

echo "row counts inside the dump…"
"$PG/pg_restore" --data-only --file=- "$OUT/database.dump" | awk '
  /^COPY / { t = $2; n = 0; inside = 1; next }
  inside && $0 == "\\." { print t "\t" n; inside = 0; next }
  inside { n++ }
' | sort > "$OUT/dump-row-counts.all.tsv"
grep -E '^(public|auth|storage)\.' "$OUT/dump-row-counts.all.tsv" > "$OUT/dump-row-counts.tsv" || true
echo "done"
