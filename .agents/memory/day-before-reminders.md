---
name: Day-before event reminders
description: How the 7:30 PM local reminder scheduler works and its invariants
---

Rule: day-before reminders fire at each user's chosen local time
(`users.reminder_minutes_of_day`, default 19:30) and can be disabled via
`users.reminders_enabled`; the scheduler compares UTC now against
`users.tz_offset_minutes` (JS getTimezoneOffset semantics: UTC = local +
offset). The window check must stay wrap-aware (modulo 1440) and date math
anchored to the window's start day, or late-night times like 23:55 silently
skip after-midnight ticks. Dedupe is DB-backed
(`event_reminders`, unique entry+user) so restarts/overlapping ticks can't
double-notify — never switch it to in-memory dedupe.

**Why:** users have no stored IANA timezone; the client refreshes the offset on
every push-subscription check, which also self-corrects for DST.

**How to apply:** the reminder window (15 min) must stay >= the check interval
(10 min) or ticks can miss it. New tables referencing calendar_entries (like
event_reminders) must be added to deleteCalendarEntry cleanup. Deploys never
run drizzle-kit push, so new columns the scheduler reads need an idempotent
startup schema guard (ADD COLUMN IF NOT EXISTS) before first query.
