import * as React from "react";
import { Users } from "lucide-react";
import type { CalendarEntryResponse } from "@shared/schema";
import { MutualEventAudience } from "./MutualEventAudience";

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

export function EventAudience({ event }: { event: AudienceEvent & { id: number } }) {
  const [expanded, setExpanded] = React.useState(false);
  const listId = React.useId();
  const label = getEventAudienceLabel(event);
  if (!label) return null;

  return (
    <div className="space-y-1 text-sm text-muted-foreground" data-testid="event-audience">
      <p className="flex items-start justify-center gap-2 sm:justify-start">
        <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span data-testid="event-audience-label">{label}</span>
      </p>
      <button
        type="button"
        className="min-h-11 rounded px-1 text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded(value => !value)}
        data-testid="button-see-mutual-friends"
      >
        {expanded ? "Hide mutual friends" : "See mutual friends"}
      </button>
      <div id={listId} hidden={!expanded}>
        {expanded && <MutualEventAudience entryId={event.id} />}
      </div>
      {event.allowGuestsToShare && event.visibility !== "only_me" && (
        <p className="text-xs" data-testid="event-audience-sharing">
          Guests can share with their friends.
        </p>
      )}
    </div>
  );
}