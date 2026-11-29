#!/usr/bin/env python3
# Verifies a backup folder made by dump-database.sh + download-storage.mjs
# (read-only): the dump reads end to end, row counts in the dump equal the
# live counts taken with it, storage records in the dump match the files on
# disk path by path, file sizes match Storage's records, and writes
# storage-sha256.tsv (a checksum per file, to compare copies against).
#   python3 -I scripts/backup/verify-backup.py backups/<date>
import hashlib, json, os, subprocess, sys
B = sys.argv[1]
PG = "/opt/homebrew/opt/postgresql@17/bin"
ok = True
def bad(m):
    global ok; ok = False; print("✗", m)

subprocess.run([f"{PG}/pg_restore", "--file=/dev/null", f"{B}/database.dump"], check=True)
print("✓ the dump reads end to end")
lst = open(f"{B}/restore-list.txt").read().splitlines()
print(f"  {sum(1 for l in lst if l and not l.startswith(';'))} entries, {sum('TABLE DATA' in l for l in lst)} tables with data")

def counts(f): return {a: int(b) for a, b in (l.split("\t") for l in open(f).read().splitlines() if l.strip())}
live, dump = counts(f"{B}/live-row-counts.tsv"), counts(f"{B}/dump-row-counts.tsv")
diff = [(t, live.get(t, 0), dump.get(t, 0)) for t in sorted(set(live) | set(dump)) if live.get(t, 0) != dump.get(t, 0)]
if diff: bad(f"row counts differ: {diff}")
else: print(f"✓ {len(set(live) | set(dump))} tables, {sum(live.values())} rows: dump = live")

out = subprocess.run([f"{PG}/pg_restore", "--data-only", "--schema=storage", "--table=objects", "--file=-", f"{B}/database.dump"], check=True, capture_output=True, text=True).stdout.splitlines()
hdr = next(l for l in out if l.startswith("COPY storage.objects"))
cols = hdr[hdr.index("(") + 1:hdr.index(")")].replace(" ", "").split(",")
start = out.index(hdr) + 1
rows = [l.split("\t") for l in out[start:out.index("\\.", start)]]
db = {f"{r[cols.index('bucket_id')]}/{r[cols.index('name')]}" for r in rows}
disk = {os.path.relpath(os.path.join(d, f), f"{B}/storage") for d, _, fs in os.walk(f"{B}/storage") for f in fs}
if db != disk: bad(f"storage records vs files: missing {sorted(db - disk)}, extra {sorted(disk - db)}")
else: print(f"✓ {len(db)} storage records in the dump = {len(disk)} files on disk, path by path")

m = json.load(open(f"{B}/storage-manifest.json"))
sizes = [(b["id"], f["path"]) for b in m["buckets"] for f in b["files"] if f["size"] is not None and f["size"] != f["downloaded_bytes"]]
if sizes: bad(f"size mismatches: {sizes}")
else: print(f"✓ every file's size matches Storage ({sum(f['downloaded_bytes'] for b in m['buckets'] for f in b['files'])} bytes)")
with open(f"{B}/storage-sha256.tsv", "w") as fh:
    for p in sorted(disk):
        fh.write(f"{p}\t{hashlib.sha256(open(os.path.join(B, 'storage', p), 'rb').read()).hexdigest()}\n")
print(f"✓ storage-sha256.tsv written ({len(disk)} files)")
sys.exit(0 if ok else 1)
