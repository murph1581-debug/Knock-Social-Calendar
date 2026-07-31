---
name: Calendar entry delete FK cleanup
description: Deleting calendar entries must remove all dependent rows first or the process crashes.
---

Rule: every path that deletes a calendar entry must go through `deleteCalendarEntry`, which removes all dependent rows (join/change/share/comment notifications, messages, itinerary items, attendees, shares) before the entry itself.

**Why:** New notification tables reference `calendar_entries` with FK constraints; a bare delete throws, and unhandled promise rejections in async Express routes kill the whole server process (observed July 2026).

**How to apply:** When adding any table with an `entry_id` FK, add its cleanup to `deleteCalendarEntry`; never hand-roll entry deletion elsewhere (the "delete future recurrences" path once did and crashed).
