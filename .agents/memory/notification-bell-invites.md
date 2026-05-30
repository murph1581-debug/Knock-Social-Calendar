---
name: Notification bell invite surfacing
description: Why personal event invites must not be gated on requiresRsvp or event visibility
---

# Invites must surface in the bell independent of RSVP and visibility

A personal invite (an `event_attendees` row with `status = 'invited'`) always fires a push
notification. The in-app bell must match: any event where the viewer's attendee status is
`invited` should appear, regardless of whether the host enabled "Request RSVP" or what the
event's visibility is.

**Why:** Two independent gates silently dropped invites from the bell while the push still
fired, leaving an invitee with a push but an empty "all up to date" bell:
1. Frontend bell built its invite list with a `requiresRsvp` filter, so invites to non-RSVP
   events were hidden.
2. Backend `getSpecificEventNotifications` only returned `specific_friends`/`specific_group`
   events and excluded `all_friends` events entirely — so an invite to an "all friends can
   see" event produced no bell entry.

**How to apply:** Source the bell's invite list from attendee `status === 'invited'`, not from
`requiresRsvp`. On the server, union in invited-attendee events regardless of visibility (dedupe
against the specifically-shared set). The RSVP response endpoint only requires attendee
membership (not `requiresRsvp`), so showing Yes/Maybe/No on a non-RSVP invite is functionally
valid.
