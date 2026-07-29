---
name: Calendar keepPreviousData false-negative race
description: Why deep-linking to an event can show a false "Event not found" toast
---

# keepPreviousData makes isLoading lie during query-key transitions

The calendar query uses react-query `placeholderData: keepPreviousData`. When the query key
changes (navigating to a different user's calendar or a different date range), `isLoading` stays
`false` and `entries` holds STALE previous-calendar data until the new fetch settles.

**Why:** A deep-link / notification click that opens an event by id relied on a fallback effect
that, seeing `!isLoading`, started a short timer and fired an "Event not found" toast against the
stale `entries` before the fresh data arrived. Clicking again "worked" only because the data was
cached by then.

**Update (Jul 2026):** The placeholder is now scoped per user — previous data is only reused when
the query key's userId matches (date-range changes keep data; switching your/friend calendars does
not, so the old user's events no longer flash). Keep this scoping if the placeholder logic changes.

**How to apply:** Any effect that concludes "data finished loading, so the item is genuinely
absent" must also gate on `isFetching` (expose it from the hook), not just `isLoading`, whenever
`keepPreviousData` is in play. Otherwise stale placeholder data triggers false negatives during
key transitions.
