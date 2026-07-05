---
name: Backend requires restart after edits
description: The Express backend runs under tsx without watch mode — restart the workflow after server/shared edits before API verification.
---

`npm run dev` runs `tsx server/index.ts` with no server-side reload (Vite only hot-reloads the client). After editing `server/` or `shared/`, restart the workflow before API testing — otherwise results reflect stale code and look confusingly inconsistent.
