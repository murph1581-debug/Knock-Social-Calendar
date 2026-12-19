// Local-disk replacement for Replit Object Storage.
//
// Keeps the same URL contract the client and the database already use:
//   POST /api/uploads/request-url  -> { uploadURL, objectPath: "/objects/uploads/<uuid>" }
//   PUT  <uploadURL>               -> file body (signed, expires in 15 min)
//   GET  /objects/<path>           -> serves the file
//
// Files live under OBJECT_STORAGE_DIR (default ~/srv/knock-social-calendar-data/objects),
// at the same relative path as their /objects/ URL. Content type is kept in a
// sidecar "<file>.meta.json" so imported Replit files keep their original type.
import type { Express, Request, RequestHandler } from "express";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { pipeline } from "stream/promises";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const UPLOAD_TTL_MS = 15 * 60 * 1000;

export function getObjectStorageDir(): string {
  return path.resolve(
    process.env.OBJECT_STORAGE_DIR ||
      path.join(os.homedir(), "srv", "knock-social-calendar-data", "objects"),
  );
}

function signingSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET must be set to sign upload URLs");
  return secret;
}

function sign(id: string, expires: number): string {
  return createHmac("sha256", signingSecret()).update(`${id}.${expires}`).digest("hex");
}

function validSignature(id: string, expires: number, sig: string): boolean {
  const expected = Buffer.from(sign(id, expires));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Map "/objects/<rel>" to an absolute path inside the storage dir, or null if it escapes.
export function resolveObjectPath(urlPath: string): string | null {
  if (!urlPath.startsWith("/objects/")) return null;
  const rel = decodeURIComponent(urlPath.slice("/objects/".length));
  if (!rel || rel.endsWith(".meta.json")) return null;
  const root = getObjectStorageDir();
  const full = path.resolve(root, rel);
  if (!full.startsWith(root + path.sep)) return null;
  return full;
}

const requireLogin: RequestHandler = (req, res, next) => {
  if (req.isAuthenticated?.()) return next();
  res.status(401).json({ error: "Unauthorized" });
};

function contentTypeOf(req: Request): string {
  const ct = req.headers["content-type"];
  return typeof ct === "string" && ct.length > 0 ? ct.split(";")[0].trim() : "application/octet-stream";
}

export function registerLocalObjectStorageRoutes(app: Express): void {
  fs.mkdirSync(path.join(getObjectStorageDir(), "uploads"), { recursive: true });

  app.post("/api/uploads/request-url", requireLogin, (req, res) => {
    const { name, size, contentType } = req.body ?? {};
    if (!name) return res.status(400).json({ error: "Missing required field: name" });
    if (typeof size === "number" && size > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ error: "File is too large (max 25 MB)" });
    }
    const id = randomUUID();
    const expires = Date.now() + UPLOAD_TTL_MS;
    res.json({
      uploadURL: `/api/uploads/put/${id}?expires=${expires}&sig=${sign(id, expires)}`,
      objectPath: `/objects/uploads/${id}`,
      metadata: { name, size, contentType },
    });
  });

  app.put("/api/uploads/put/:id", async (req, res) => {
    const { id } = req.params;
    const expires = Number(req.query.expires);
    const sig = String(req.query.sig ?? "");
    if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isFinite(expires) || Date.now() > expires || !validSignature(id, expires, sig)) {
      return res.status(403).json({ error: "Upload URL is invalid or expired" });
    }
    const declared = Number(req.headers["content-length"] ?? 0);
    if (declared > MAX_UPLOAD_BYTES) return res.status(413).json({ error: "File is too large (max 25 MB)" });

    const target = path.join(getObjectStorageDir(), "uploads", id);
    const tmp = `${target}.part`;
    try {
      // express.json()/urlencoded() may already have consumed JSON/form bodies.
      const raw = (req as any).rawBody;
      if (Buffer.isBuffer(raw)) {
        await fs.promises.writeFile(tmp, raw);
      } else {
        let received = 0;
        req.on("data", (chunk: Buffer) => {
          received += chunk.length;
          if (received > MAX_UPLOAD_BYTES) req.destroy(new Error("too large"));
        });
        await pipeline(req, fs.createWriteStream(tmp));
      }
      await fs.promises.writeFile(`${target}.meta.json`, JSON.stringify({ contentType: contentTypeOf(req) }));
      await fs.promises.rename(tmp, target);
      res.status(200).end();
    } catch (err) {
      await fs.promises.rm(tmp, { force: true });
      console.error("Upload failed:", err);
      if (!res.headersSent) res.status(500).json({ error: "Upload failed" });
    }
  });

  app.get("/objects/:objectPath(*)", async (req, res) => {
    const file = resolveObjectPath(req.path);
    if (!file) return res.status(404).json({ error: "Object not found" });
    try {
      const stat = await fs.promises.stat(file);
      if (!stat.isFile()) throw new Error("not a file");
      let contentType = "application/octet-stream";
      try {
        contentType = JSON.parse(await fs.promises.readFile(`${file}.meta.json`, "utf8")).contentType || contentType;
      } catch {
        // no metadata: fall back to octet-stream
      }
      // Only render media inline; anything else (html, svg, ...) downloads, so an
      // uploaded file can't run script on this origin.
      const inline = /^(image\/(png|jpe?g|gif|webp|avif|heic|heif)|video\/|audio\/|application\/pdf$)/i.test(contentType);
      if (!inline) res.set("Content-Disposition", "attachment");
      res.set({
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      });
      fs.createReadStream(file).pipe(res);
    } catch {
      res.status(404).json({ error: "Object not found" });
    }
  });
}
