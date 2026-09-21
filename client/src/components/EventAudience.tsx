import * as React from "react";
import { Users } from "lucide-react";
import type { CalendarEntryResponse } from "@shared/schema";
import { MutualEventAudience } from "./MutualEventAudience";

type AudienceEvent = Pick<CalendarEntryResponse,
  "type" | "visibility" | "userId" | "visibleToFriendIds" |
  "audienceCount" | "host" | "isMasked" | "allowGuestsToShare"
>;

export function getEventAudienceLabel(event: AudienceEvent, compact = false): string | null {
  if (event.type !== "event" || event.isMasked) return null;
  const hostName = event.host?.username || event.host?.firstName || "the host";
  const friends = `${hostName}’s friends`;

  switch (event.visibility) {
    case "all_friends":
      // Describe the host's chosen setting, not exclusions such as muted friends.
      return compact ? "Visible to all friends" : `Visible to all of ${friends}`;
    case "specific_friends": {
      const count = event.audienceCount ?? new Set(
        (event.visibleToFriendIds ?? []).filter(id => id !== event.userId),
      ).size;
      return compact ? `Visible to ${count} friends` : `Visible to ${count} of ${friends}`;
    }
    case "specific_group":
      if (compact) return event.audienceCount === undefined
        ? "Visible to selected friends"
        : `Visible to ${event.audienceCount} friends`;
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
      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
        <p className="flex min-w-0 items-center gap-1.5">
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate" title={label} aria-label={label} data-testid="event-audience-label">
            {getEventAudienceLabel(event, true)}
          </span>
        </p>
      <button
        type="button"
        className="min-h-11 shrink-0 whitespace-nowrap rounded px-1 text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded(value => !value)}
        data-testid="button-see-mutual-friends"
      >
        {expanded ? "Hide mutual" : "See mutual"}
      </button>
      </div>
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