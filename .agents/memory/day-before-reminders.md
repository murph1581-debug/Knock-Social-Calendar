---
name: Day-before event reminders
description: How the 7:30 PM local reminder scheduler works and its invariants
---

Rule: day-before reminders fire ~7:30 PM in each user's local time via a server
interval that compares UTC now against `users.tz_offset_minutes` (JS
getTimezoneOffset semantics: UTC = local + offset). Dedupe is DB-backed
(`event_reminders`, unique entry+user) so restarts/overlapping ticks can't
double-notify — never switch it to in-memory dedupe.

**Why:** users have no stored IANA timezone; the client refreshes the offset on
every push-subscription check, which also self-corrects for DST.

**How to apply:** the reminder window (15 min) must stay >= the check interval
(10 min) or ticks can miss it. New tables referencing calendar_entries (like
event_reminders) must be added to deleteCalendarEntry cleanup.
