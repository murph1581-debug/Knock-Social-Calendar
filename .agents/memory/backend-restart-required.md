---
name: Backend requires restart after edits
description: The Express backend runs under tsx without watch mode — server code changes are not live until the workflow restarts.
---

`npm run dev` runs `tsx server/index.ts` with no watch/reload for server files (Vite only hot-reloads the client).

**Why:** An API test once appeared to show new authorization logic failing; the server was simply still running the old code, producing confusing partially-correct results.

**How to apply:** After editing anything under `server/` or `shared/`, restart the "Start application" workflow before running curl/API verification. If test results look inconsistent with the code you just wrote, suspect a stale server process first.
