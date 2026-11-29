// Recreates the Storage buckets from a backup folder in another project and
// uploads every file to the same path, then downloads each one back and
// checks its SHA-256 against <backup>/storage-sha256.tsv.
//   node --env-file=.env.frankfurt.local scripts/backup/upload-storage.mjs backups/<date>
// Uses NEW_SUPABASE_URL / NEW_SUPABASE_SERVICE_ROLE_KEY (the target project).
// Never touches the source project. Refuses to overwrite an existing file.
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("usage: upload-storage.mjs <backup folder>");
const url = process.env.NEW_SUPABASE_URL;
if (!url || url.includes("qxdnpfqcnibqawruoqcr")) throw new Error("NEW_SUPABASE_URL must be the target (Frankfurt) project");
const db = createClient(url, process.env.NEW_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const manifest = JSON.parse(readFileSync(join(dir, "storage-manifest.json"), "utf8"));
const sums = Object.fromEntries(readFileSync(join(dir, "storage-sha256.tsv"), "utf8").trim().split("\n").map((l) => l.split("\t")));
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

const existing = new Set(((await db.storage.listBuckets()).data ?? []).map((b) => b.id));
let files = 0, bad = 0;
for (const b of manifest.buckets) {
  if (!existing.has(b.id)) {
    const { error } = await db.storage.createBucket(b.id, { public: b.public, fileSizeLimit: b.file_size_limit ?? undefined, allowedMimeTypes: b.allowed_mime_types ?? undefined });
    if (error) throw new Error(`bucket ${b.id}: ${error.message}`);
  }
  for (const f of b.files) {
    const buf = readFileSync(join(dir, "storage", b.id, f.path));
    const { error } = await db.storage.from(b.id).upload(f.path, buf, { contentType: f.type ?? undefined, upsert: false });
    if (error) throw new Error(`${b.id}/${f.path}: ${error.message}`);
    const { data, error: e2 } = await db.storage.from(b.id).download(f.path);
    if (e2) throw new Error(`${b.id}/${f.path} download: ${e2.message}`);
    const back = Buffer.from(await data.arrayBuffer());
    if (sha(back) !== sums[`${b.id}/${f.path}`]) { bad++; console.error(`✗ checksum differs: ${b.id}/${f.path}`); }
    files++;
  }
  console.log(`${b.id} (${b.public ? "public" : "private"}): ${b.files.length} file(s)`);
}
console.log(`${files} files uploaded; ${files - bad} match their SHA-256, ${bad} differ`);
if (bad) process.exit(1);
