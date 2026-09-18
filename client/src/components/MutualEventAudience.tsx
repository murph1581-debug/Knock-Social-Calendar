import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { authFetch } from "@/lib/queryClient";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function MutualEventAudience({ entryId }: { entryId: number }) {
  const query = useQuery({
    queryKey: [api.calendar.list.path, entryId, "mutual-audience"],
    queryFn: async ({ signal }) => {
      const response = await authFetch(
        buildUrl(api.calendar.mutualAudience.path, { id: entryId }),
        { signal, cache: "no-store" },
      );
      if (!response.ok) throw new Error("Couldn't load mutual friends.");
      return api.calendar.mutualAudience.responses[200].parse(await response.json());
    },
    // Recheck access whenever the list is opened; don't display an old audience.
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: false,
  });

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 text-left" data-testid="mutual-audience-list">
      <p className="font-medium text-foreground">Mutual friends who can see this event</p>
      <p className="mt-1 text-xs">Only mutual friends are shown. This is not the attendee list.</p>
      {query.isPending || query.isFetching ? (
        <p className="mt-3" role="status">Loading mutual friends…</p>
      ) : query.isError ? (
        <div className="mt-3" role="alert">
          <p>Couldn’t load mutual friends. Please try again.</p>
          <button type="button" className="mt-1 min-h-11 text-primary underline underline-offset-4" onClick={() => query.refetch()}>
            Try again
          </button>
        </div>
      ) : query.data.users.length === 0 ? (
        <p className="mt-3" role="status">No mutual friends to show.</p>
      ) : (
        <ul className="mt-3 max-h-52 space-y-3 overflow-y-auto">
          {query.data.users.map(friend => {
            const fullName = [friend.firstName, friend.lastName].filter(Boolean).join(" ");
            const displayName = friend.username || fullName || "Friend";
            return (
              <li key={friend.id} className="flex items-center gap-2">
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarImage src={friend.profileImageUrl || undefined} alt="" />
                  <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 break-words text-foreground">{displayName}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}