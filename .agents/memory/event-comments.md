---
name: Event comments
description: How event comments reuse the old eventMessages table and their privacy rules
---
- Comments reuse the `event_messages` table; `hostId` is really the **sender/author id** (any attendee), kept to avoid a migration. Don't assume it's the event host.
- **Privacy rule:** comment threads are readable/writable only by the event host and attendees — never by mere viewers of a shared event. The GET route must keep this check (a review caught it leaking to any authenticated user once).
- Host toggle `calendarEntries.allowAttendeeComments` (default true) gates attendee posting only; host can always comment. Toggle saves immediately via PUT, not with the event form.
- The old "description" textarea was removed from the event form on purpose — descriptions live in the itinerary; legacy descriptions still display read-only.
