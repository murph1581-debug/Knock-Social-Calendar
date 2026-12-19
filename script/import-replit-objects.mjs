// Restore files exported by replit-export-objects.mjs into local object storage.
// Usage: node script/import-replit-objects.mjs <extracted knock-objects dir>
// Objects under PRIVATE_OBJECT_DIR land at the same path their /objects/... URL uses.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const src = process.argv[2];
if (!src) throw new Error("usage: import-replit-objects.mjs <knock-objects dir>");
const manifest = JSON.parse(fs.readFileSync(path.join(src, "manifest.json"), "utf8"));
const root = path.resolve(
  process.env.OBJECT_STORAGE_DIR || path.join(os.homedir(), "srv", "knock-social-calendar-data", "objects"),
);

// PRIVATE_OBJECT_DIR looks like "/<bucket>/<prefix>"; /objects/<rel> maps to "<prefix>/<rel>".
const [privBucket, ...privRest] = manifest.privateObjectDir.replace(/^\//, "").split("/");
const privPrefix = privRest.filter(Boolean).join("/");

let copied = 0;
const skipped = [];
for (const o of manifest.objects) {
  let rel = null;
  if (o.bucket === privBucket && (privPrefix === "" || o.name.startsWith(privPrefix + "/"))) {
    rel = privPrefix ? o.name.slice(privPrefix.length + 1) : o.name;
  }
  if (!rel) {
    skipped.push(`${o.bucket}/${o.name}`);
    rel = path.join("_unmapped", o.bucket, o.name); // kept on disk, not served
  }
  const dest = path.resolve(root, rel);
  if (!dest.startsWith(root + path.sep)) throw new Error(`unsafe path: ${rel}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(src, "files", o.bucket, o.name), dest);
  fs.writeFileSync(`${dest}.meta.json`, JSON.stringify({ contentType: o.contentType || "application/octet-stream" }));
  copied++;
}
console.log(`Imported ${copied} files into ${root}`);
if (skipped.length) console.log(`${skipped.length} outside the private dir were kept under _unmapped/:\n  ${skipped.join("\n  ")}`);
