// Run INSIDE the Replit Shell (project folder) to export every uploaded file
// from Replit Object Storage:   node script/replit-export-objects.mjs
// Produces knock-objects.tar.gz (files + manifest.json with content types),
// which script/import-replit.sh restores on the new server.
import { Storage } from "@google-cloud/storage";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const S = "http://127.0.0.1:1106";
const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${S}/token`,
    type: "external_account",
    credential_source: { url: `${S}/credential`, format: { type: "json", subject_token_field_name: "access_token" } },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

const privateDir = process.env.PRIVATE_OBJECT_DIR || "";
const publicPaths = (process.env.PUBLIC_OBJECT_SEARCH_PATHS || "").split(",").map((s) => s.trim()).filter(Boolean);
const buckets = [...new Set([privateDir, ...publicPaths].filter(Boolean).map((d) => d.replace(/^\//, "").split("/")[0]))];
if (buckets.length === 0) throw new Error("PRIVATE_OBJECT_DIR is not set - run this in the Replit Shell of the Knock project");

const out = "knock-objects";
fs.rmSync(out, { recursive: true, force: true });
const manifest = { privateObjectDir: privateDir, publicObjectSearchPaths: publicPaths, objects: [] };
for (const b of buckets) {
  const [files] = await storage.bucket(b).getFiles();
  for (const f of files) {
    if (f.name.endsWith("/")) continue;
    const dest = path.join(out, "files", b, f.name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await f.download({ destination: dest });
    manifest.objects.push({ bucket: b, name: f.name, contentType: f.metadata.contentType || null, size: Number(f.metadata.size) });
    console.log("saved", `${b}/${f.name}`);
  }
}
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
execSync(`tar czf knock-objects.tar.gz ${out}`);
console.log(`\nDone: ${manifest.objects.length} files -> knock-objects.tar.gz (download it from the file tree)`);
