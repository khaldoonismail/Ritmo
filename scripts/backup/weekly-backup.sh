#!/usr/bin/env bash
# Weekly backup of the live Ritmo Supabase project (read-only on Supabase):
# Storage files, the full database dump + readable schema, and the
# verification (scripts/backup/verify-backup.py), into
# backups/<YYYY-MM-DD>-weekly/. On success it keeps the newest 8 successful
# weekly backups and deletes older weekly ones; other folders in backups/
# (e.g. the pre-move ones) are never touched.
#
#   scripts/backup/weekly-backup.sh
#
# Needs (git-ignored): .env.local (NEXT_PUBLIC_SUPABASE_URL,
# SUPABASE_SERVICE_ROLE_KEY) and .env.backup.local (SUPABASE_DB_URL), both for
# the same project. Exit code 0 = backup made and verified; anything else =
# failed (the last line says which step). Log: backups/weekly-backup.log.
set -euo pipefail
cd "$(dirname "$0")/../.."
KEEP=8
LOG=backups/weekly-backup.log
mkdir -p backups
NODE="$(command -v node || true)"
[[ -x "$NODE" ]] || NODE="$(ls -d "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | tail -1)"
step="start"
log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
fail() { log "BACKUP FAILED at step: $step"; exit 1; }
trap fail ERR

step="check config"
[[ -x "$NODE" ]] || { log "node not found"; false; }
ref_of() { sed -nE 's#.*(postgres\.|https://)([a-z0-9]{20})[.:@].*#\2#p' | head -1; }
api_ref="$(grep '^NEXT_PUBLIC_SUPABASE_URL=' .env.local | ref_of)"
db_ref="$(grep '^SUPABASE_DB_URL=' .env.backup.local | ref_of)"
[[ -n "$api_ref" && "$api_ref" == "$db_ref" ]] || { log "storage and database point at different projects ($api_ref vs $db_ref)"; false; }

OUT="backups/$(date +%F)-weekly"
n=2; while [[ -e "$OUT" ]]; do OUT="backups/$(date +%F)-weekly-$n"; n=$((n + 1)); done
mkdir -p "$OUT"
echo "$api_ref" > "$OUT/PROJECT"
log "backup of $api_ref into $OUT"

step="storage files"
"$NODE" --env-file=.env.local scripts/backup/download-storage.mjs "$OUT" >> "$LOG" 2>&1
step="database dump"
scripts/backup/dump-database.sh "$OUT" >> "$LOG" 2>&1
step="verification"
python3 -I scripts/backup/verify-backup.py "$OUT" | tee -a "$LOG"
date '+%Y-%m-%d %H:%M:%S' > "$OUT/OK"

step="keep newest $KEEP"
good=()
while IFS= read -r d; do [[ -f "$d/OK" ]] && good+=("$d"); done < <(ls -d backups/*-weekly* 2>/dev/null | sort -r)
for d in "${good[@]:$KEEP}"; do rm -rf -- "$d"; log "removed old backup $d"; done
# A failed attempt (no OK) older than the newest good backup is no longer useful.
for d in $(ls -d backups/*-weekly* 2>/dev/null); do
  [[ -f "$d/OK" || "$d" > "${good[0]}" ]] || { rm -rf -- "$d"; log "removed failed attempt $d"; }
done
log "BACKUP OK: $OUT ($(du -sh "$OUT" | cut -f1)), $(( ${#good[@]} < KEEP ? ${#good[@]} : KEEP )) weekly backup(s) kept"
