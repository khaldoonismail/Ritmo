// Downloads every Supabase Storage file, keeping its bucket and folder
// path, into <out>/storage/<bucket>/<path>, and writes
// <out>/storage-manifest.json (bucket settings, every file with its size,
// type and dates). Read-only: lists and downloads, never changes anything.
//
//   node --env-file=.env.local scripts/backup/download-storage.mjs backups/<date>
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const out = process.argv[2];
if (!out) throw new Error("usage: download-storage.mjs <backup folder>");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function listAll(bucket, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await listAll(bucket, path))); // a folder
      else files.push({ path, size: item.metadata?.size ?? null, type: item.metadata?.mimetype ?? null, created_at: item.created_at, updated_at: item.updated_at });
    }
    if (data.length < 1000) break;
  }
  return files;
}

const { data: buckets, error } = await db.storage.listBuckets();
if (error) throw new Error(error.message);
const manifest = { taken_at: new Date().toISOString(), buckets: [] };
let total = 0;
let bytes = 0;
for (const b of buckets) {
  const files = await listAll(b.id);
  for (const f of files) {
    const { data: blob, error: e } = await db.storage.from(b.id).download(f.path);
    if (e) throw new Error(`${b.id}/${f.path}: ${e.message}`);
    const buf = Buffer.from(await blob.arrayBuffer());
    const dest = join(out, "storage", b.id, f.path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, buf);
    f.downloaded_bytes = buf.length;
    bytes += buf.length;
  }
  total += files.length;
  manifest.buckets.push({ id: b.id, public: b.public, file_size_limit: b.file_size_limit, allowed_mime_types: b.allowed_mime_types, files });
  console.log(`${b.id}: ${files.length} file(s)`);
}
writeFileSync(join(out, "storage-manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`total: ${buckets.length} bucket(s), ${total} file(s), ${bytes} bytes`);
