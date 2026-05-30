---
name: Push notification payload shape
description: sendPushNotification requires a top-level `type`; some call sites nest it under data by mistake.
---

# sendPushNotification payload shape

`sendPushNotification(userId, payload)` (server/pushNotifications.ts) requires a **top-level** `type: PushNotificationType` field. The service worker (`client/public/sw.js`) reads `data.type` to decide which sound to play, so the `type` must be at the payload root, not nested under `data`.

**Why:** There is a latent bug pattern in this codebase where some call sites pass `{ title, body, data: { type: '...' }, tag }` — putting `type` only inside `data`. This fails the TS payload check and means the wrong/no notification sound. The recommendation-accept friend-request push is one such offender.

**How to apply:** When adding or copying a `sendPushNotification` call, always set `type` at the top level. If you add a new notification kind, also extend the `PushNotificationType` union.
