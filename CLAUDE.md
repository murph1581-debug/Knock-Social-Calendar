# Knock Social Calendar — server notes

Originally a Replit app; Replit injected `DATABASE_URL` and auth env vars. On this server:

- **Database**: dedicated Postgres 16 cluster, systemd user unit `knock-social-calendar-pg.service`,
  `127.0.0.1:5442`, data dir `~/srv/knock-social-calendar-pg/data`, db/role `knock`.
  Restart: `systemctl --user restart knock-social-calendar-pg`.
- **Env**: `.env` in the repo root (gitignored) holds `DATABASE_URL` and `SESSION_SECRET`.
  Loaded by `server/env.ts` (first import in `server/index.ts`) and by `drizzle.config.ts`.
- **Schema**: `npm run db:push` (drizzle-kit).
- **Auth**: Replit Auth needs `REPL_ID`; without it `/api/login` returns 503 and the server still runs.
- **Dev server**: started by Claude Command with `npm run dev -- --port $PORT`.
