---
name: Service worker badge counts
description: Why app-icon badge counts must be pushed to the SW, not fetched by it
---

# Service worker badge counts

The service worker cannot pull the notification count itself. Auth is a JWT held in
the page's `localStorage` (`mobile_jwt`) and sent via `Authorization: Bearer`. The SW
has no access to that token, so any `fetch('/api/notifications')` from the SW 401s —
this silently broke the app-icon badge for background pushes.

**Rule:** the unread/notification count must be *delivered to* the SW, never fetched by it.
- Background: server injects a per-recipient `badgeCount` into every push payload
  (`computeBadgeCount` must mirror the `GET /api/notifications` aggregation — keep the
  two in lockstep or the badge drifts from the in-app bell). SW reads `data.badgeCount`.
- Foreground / app open: the page posts `{ type: 'SET_BADGE_COUNT', count }` to the SW.

**Why:** `setAppBadge`/`clearAppBadge` only work from the SW registration; the SW is the
only place that can set the badge while the app is closed, but it can't authenticate.

**How to apply:** any new notification source that should bump the badge must (a) be
included in `computeBadgeCount`, and (b) be reflected in the client's total so the
`SET_BADGE_COUNT` post stays accurate. A preference toggle that gates the badge must
fire a re-sync event (the count alone may not change), or the badge stays stale.

iOS note (environment, not a bug): a PWA only appears in Settings > Notifications and
can use push + `setAppBadge` after Add-to-Home-Screen, launching standalone, and granting
permission via an in-app user gesture (iOS 16.4+).
