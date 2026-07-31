---
name: Event guest-share semantics
description: When guest shares stay valid, and the leave/unshare choice flow
---

# Event guest-share semantics

Rule: a guest's share of an event stays valid after the sharer leaves the event.
It's only revoked when (a) the sharer explicitly unshares (leave flow offers
"leave & keep visible" vs "leave & remove for my friends"), (b) the host turns
off `allowGuestsToShare`, or (c) the event is deleted. Private (`only_me`)
events are NEVER visible through shares, regardless of the flag.

**Why:** originally a sharer leaving silently revoked visibility for their whole
circle; the user wanted downstream friends to keep the event if it's still
happening. The `only_me` exclusion closes a leak where a host making an event
private could still expose it via stale shares in Today/Upcoming lists.

Rule (July 2026): an event NEVER appears on someone's personal calendar grid
unless they're actually attending (going/maybe). Visibility/shares only make it
discoverable in the docket (`/api/friends/upcoming-events`) and when browsing
the sharer's/host's calendar — `getCalendarEntries` must not inject share-only
or visibility-only entries into the own-calendar (`userId === viewerId`) result.

**How to apply:** any new query path that surfaces shared events must go through
`getValidShareEntryIdsForViewer` (which enforces all of the above) rather than
reading `eventShares` directly. Attendees who already RSVP'd keep seeing events
they attend independent of share validity.
