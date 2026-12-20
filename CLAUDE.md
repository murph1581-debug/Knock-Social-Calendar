# Knock Social Calendar — server notes

Originally a Replit app; Replit injected `DATABASE_URL` and auth env vars. On this server:

- **Database**: dedicated Postgres 16 cluster, systemd user unit `knock-social-calendar-pg.service`,
  `127.0.0.1:5442`, data dir `~/srv/knock-social-calendar-pg/data`, db/role `knock`.
  Restart: `systemctl --user restart knock-social-calendar-pg`.
- **Env**: `.env` in the repo root (gitignored) holds `DATABASE_URL` and `SESSION_SECRET`.
  Loaded by `server/env.ts` (first import in `server/index.ts`) and by `drizzle.config.ts`.
- **Schema**: `npm run db:push` (drizzle-kit).
- **Auth**: `server/otpAuth.ts` (email code via Resend, Google, Apple) issues JWTs (`JWT_SECRET`, must match
  Replit's so existing logins stay valid). Google/Apple callbacks are hardcoded to `https://knockcalendar.com`.
- **Email**: `server/resendClient.ts` uses `RESEND_API_KEY` / `RESEND_FROM_EMAIL` secrets, else Replit's connector.
- **Push/reminders**: OFF unless `PUSH_NOTIFICATIONS_ENABLED=true` (or on Replit). This DB holds real users'
  push subscriptions; only enable on the production server after cutover, never on dev.
- **Dev server**: started by Claude Command with `npm run dev -- --port $PORT`.
- **Uploads**: `server/localObjectStorage.ts` stores files on disk at `OBJECT_STORAGE_DIR`
  (default `~/srv/knock-social-calendar-data/objects`), same `/objects/uploads/<id>` URLs as Replit.
  Upload URLs are HMAC-signed with `SESSION_SECRET`; content type lives in `<file>.meta.json`.
- **Replit migration** (one-time): `script/replit-export-objects.mjs` runs in the Replit Shell;
  `script/import-replit.sh --db-url ... --objects knock-objects.tar.gz` imports here (backs up first,
  then replaces the local DB). Backups: `~/srv/knock-social-calendar-data/backups`.
  Replit prod DB URL is the project secret `REPLIT_DATABASE_URL`. First import 2026-12-19 (61 users).
  Replit is still live (code is developed there too), so re-run the DB import at cutover.
