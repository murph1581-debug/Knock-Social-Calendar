import * as React from "react";
import { Users } from "lucide-react";
import type { CalendarEntryResponse } from "@shared/schema";

type AudienceEvent = Pick<CalendarEntryResponse,
  "type" | "visibility" | "userId" | "visibleToFriendIds" |
  "audienceCount" | "host" | "isMasked" | "allowGuestsToShare"
>;

export function getEventAudienceLabel(event: AudienceEvent): string | null {
  if (event.type !== "event" || event.isMasked) return null;
  const hostName = event.host?.username || event.host?.firstName || "the host";
  const friends = `${hostName}’s friends`;

  switch (event.visibility) {
    case "all_friends":
      // Describe the host's chosen setting, not exclusions such as muted friends.
      return `Visible to all of ${friends}`;
    case "specific_friends": {
      const count = event.audienceCount ?? new Set(
        (event.visibleToFriendIds ?? []).filter(id => id !== event.userId),
      ).size;
      return `Visible to ${count} of ${friends}`;
    }
    case "specific_group":
      return event.audienceCount === undefined
        ? `Visible to a selected group of ${friends}`
        : `Visible to ${event.audienceCount} of ${friends}`;
    case "only_me":
      return `Host’s visibility setting: Only me`;
    default:
      return null;
  }
}

export function EventAudience({ event }: { event: AudienceEvent }) {
  const label = getEventAudienceLabel(event);
  if (!label) return null;

  return (
    <div className="space-y-1 text-sm text-muted-foreground" data-testid="event-audience">
      <p className="flex items-start justify-center gap-2 sm:justify-start">
        <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span data-testid="event-audience-label">{label}</span>
      </p>
      {event.allowGuestsToShare && event.visibility !== "only_me" && (
        <p className="text-xs" data-testid="event-audience-sharing">
          Guests can share with their friends.
        </p>
      )}
    </div>
  );
}