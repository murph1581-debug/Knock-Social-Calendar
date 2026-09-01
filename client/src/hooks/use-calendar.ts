import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { authFetch } from "@/lib/queryClient";
import { useMemo } from "react";
import { addDays, addWeeks, addMonths, isBefore, isAfter, parseISO, format, getDay, differenceInDays, setHours, setMinutes, getHours, getMinutes } from "date-fns";

type UseCalendarOptions = {
  userId?: string;
  start?: string;
  end?: string;
  enabled?: boolean;
};

export function useCalendar({ userId, start, end, enabled = true }: UseCalendarOptions = {}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Stable key shape (nulls kept) so we can compare whose calendar a cached query belongs to
  const queryKey = [api.calendar.list.path, userId ?? null, start ?? null, end ?? null];

  const { data: rawEntries = [], isLoading, isFetching } = useQuery({
    queryKey,
    queryFn: async () => {
      let url = api.calendar.list.path;
      const params = new URLSearchParams();
      if (userId) params.append("userId", userId);
      if (start) params.append("start", start);
      if (end) params.append("end", end);
      
      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const res = await authFetch(url);
      if (!res.ok) throw new Error("Failed to fetch calendar");
      return res.json();
    },
    enabled,
    // Keep previous data only when still viewing the SAME user's calendar
    // (e.g. date-range changes). When switching between your calendar and a
    // friend's, show nothing until the new data arrives — otherwise the old
    // calendar's events flash on screen for a moment.
    placeholderData: (prevData: any, prevQuery: any) => {
      const prevUserId = prevQuery?.queryKey?.[1] ?? null;
      return prevUserId === (userId ?? null) ? prevData : undefined;
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: true,
  });

  const entries = useMemo(() => {
    if (!start || !end) return rawEntries;
    
    const viewStart = parseISO(start);
    const viewEnd = parseISO(end);
    const expandedEntries: any[] = [];
    
    const dayNameToNum: Record<string, number> = {
      sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6
    };
    
    rawEntries.forEach((entry: any) => {
      expandedEntries.push(entry);
      
      const recurrenceType = entry.recurrenceType;
      if (!recurrenceType || recurrenceType === 'none') return;
      
      const entryStart = parseISO(entry.startTime);
      const entryEnd = parseISO(entry.endTime);
      const duration = differenceInDays(entryEnd, entryStart) || 0;
      const entryHour = getHours(entryStart);
      const entryMinute = getMinutes(entryStart);
      const endHour = getHours(entryEnd);
      const endMinute = getMinutes(entryEnd);
      
      const recurrenceEndDate = entry.recurrenceEndDate 
        ? parseISO(entry.recurrenceEndDate)
        : addMonths(viewEnd, 3);
      
      let currentDate = addDays(entryStart, 1);
      
      const generateOccurrence = (date: Date) => {
        const occurrenceStart = setMinutes(setHours(date, entryHour), entryMinute);
        const occurrenceEnd = setMinutes(setHours(addDays(date, duration), endHour), endMinute);
        
        return {
          ...entry,
          id: `${entry.id}-${format(date, 'yyyy-MM-dd')}`,
          startTime: occurrenceStart.toISOString(),
          endTime: occurrenceEnd.toISOString(),
          parentEntryId: entry.id,
          isVirtualOccurrence: true,
        };
      };
      
      switch (recurrenceType) {
        case 'daily':
          while (isBefore(currentDate, viewEnd) && isBefore(currentDate, recurrenceEndDate)) {
            if (isAfter(currentDate, viewStart) || isBefore(currentDate, viewEnd)) {
              expandedEntries.push(generateOccurrence(currentDate));
            }
            currentDate = addDays(currentDate, 1);
          }
          break;
          
        case 'weekly':
          while (isBefore(currentDate, viewEnd) && isBefore(currentDate, recurrenceEndDate)) {
            if (getDay(currentDate) === getDay(entryStart)) {
              if (isAfter(currentDate, viewStart) || isBefore(currentDate, viewEnd)) {
                expandedEntries.push(generateOccurrence(currentDate));
              }
            }
            currentDate = addDays(currentDate, 1);
          }
          break;
          
        case 'biweekly':
          currentDate = addWeeks(entryStart, 2);
          while (isBefore(currentDate, viewEnd) && isBefore(currentDate, recurrenceEndDate)) {
            if (isAfter(currentDate, viewStart) || isBefore(currentDate, viewEnd)) {
              expandedEntries.push(generateOccurrence(currentDate));
            }
            currentDate = addWeeks(currentDate, 2);
          }
          break;
          
        case 'monthly':
          currentDate = addMonths(entryStart, 1);
          while (isBefore(currentDate, viewEnd) && isBefore(currentDate, recurrenceEndDate)) {
            if (isAfter(currentDate, viewStart) || isBefore(currentDate, viewEnd)) {
              expandedEntries.push(generateOccurrence(currentDate));
            }
            currentDate = addMonths(currentDate, 1);
          }
          break;
          
        case 'custom':
          const selectedDays = (entry.recurrenceDays || []).map((d: string) => dayNameToNum[d.toLowerCase()]);
          while (isBefore(currentDate, viewEnd) && isBefore(currentDate, recurrenceEndDate)) {
            if (selectedDays.includes(getDay(currentDate))) {
              if (isAfter(currentDate, viewStart) || isBefore(currentDate, viewEnd)) {
                expandedEntries.push(generateOccurrence(currentDate));
              }
            }
            currentDate = addDays(currentDate, 1);
          }
          break;
      }
    });
    
    return expandedEntries;
  }, [rawEntries, start, end]);

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch(api.calendar.create.path, {
        method: api.calendar.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create entry");
      return res.json();
    },
    onSuccess: (created: any) => {
      toast({ title: "Success", description: "Calendar updated!" });
      // Show the new entry instantly: drop it into every cached view of our own
      // calendar (userId key is null), then refetch in the background.
      if (created?.id) {
        for (const [key, old] of queryClient.getQueriesData({ queryKey: [api.calendar.list.path] })) {
          // key = [path, userId, start, end]; null userId means "my calendar"
          if ((key as any[])[1] !== null || !Array.isArray(old)) continue;
          if ((old as any[]).some((e: any) => e.id === created.id)) continue;
          queryClient.setQueryData(key, [...(old as any[]), created]);
        }
      }
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: { id: number } & Record<string, any>) => {
      const url = buildUrl(api.calendar.update.path, { id });
      const res = await authFetch(url, {
        method: api.calendar.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update entry");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Entry updated!" });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ id, deleteFutureRecurrences }: { id: number; deleteFutureRecurrences?: boolean }) => {
      if (isNaN(id) || id <= 0) {
        throw new Error("Invalid event ID");
      }
      const url = buildUrl(api.calendar.delete.path, { id });
      const res = await authFetch(url, {
        method: api.calendar.delete.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteFutureRecurrences }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: "Failed to delete entry" }));
        throw new Error(errorData.message || "Failed to delete entry");
      }
    },
    // Optimistic: wipe the entry from every cached calendar view immediately,
    // restore the snapshots if the server rejects the delete.
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: [api.calendar.list.path] });
      // Only touch our own calendar caches (key[1] === null); a friend's view
      // could hold an unrelated entry with the same id.
      const snapshots = queryClient
        .getQueriesData({ queryKey: [api.calendar.list.path] })
        .filter(([key]) => (key as any[])[1] === null);
      for (const [key, old] of snapshots) {
        if (!Array.isArray(old)) continue;
        queryClient.setQueryData(key, (old as any[]).filter((e: any) => e.id !== id));
      }
      return { snapshots };
    },
    onSuccess: () => {
      toast({ title: "Deleted", description: "Entry removed from calendar." });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
    onError: (error: Error, _vars, context: any) => {
      // Put the entries back — the delete didn't go through — then refetch so a
      // stale snapshot can't overwrite anything newer that arrived meanwhile.
      for (const [key, old] of context?.snapshots ?? []) {
        queryClient.setQueryData(key, old);
      }
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const joinMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "going" | "maybe" }) => {
      const url = buildUrl(api.calendar.join.path, { id });
      const res = await authFetch(url, {
        method: api.calendar.join.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to join event");
      return res.json();
    },
    onSuccess: (_, { status }) => {
      const description = status === "maybe"
        ? "You selected maybe for this event."
        : "You're going and have been added to the event.";
      toast({ title: status === "maybe" ? "Maybe selected" : "Joined!", description });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
    onError: (error: Error) => {
      toast({ title: "Couldn't update event", description: error.message, variant: "destructive" });
    },
  });

  const respondRsvpMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "going" | "maybe" | "declined" }) => {
      const url = buildUrl(api.calendar.respondRsvp.path, { id });
      const res = await authFetch(url, {
        method: api.calendar.respondRsvp.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update RSVP");
      return res.json();
    },
    onSuccess: (_, { status }) => {
      const msg = status === "going" ? "You're going!" : status === "maybe" ? "Marked as maybe." : "Declined.";
      toast({ title: "Updated", description: msg });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
    onError: (error: Error) => {
      toast({ title: "Couldn't update RSVP", description: error.message, variant: "destructive" });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: async ({ id, unshare }: { id: number; unshare?: boolean }) => {
      const url = buildUrl(api.calendar.leave.path, { id });
      const res = await authFetch(url, {
        method: api.calendar.leave.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unshare: unshare === true }),
      });
      if (!res.ok) throw new Error("Failed to leave event");
    },
    onSuccess: () => {
      toast({ title: "Left event", description: "You are no longer attending." });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async ({ id, friendId }: { id: number; friendId: string }) => {
      const url = buildUrl(api.calendar.invite.path, { id });
      const res = await authFetch(url, {
        method: api.calendar.invite.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendId }),
      });
      if (!res.ok) throw new Error("Failed to invite friend");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Invited!", description: "Friend has been invited to the event." });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  return {
    entries,
    isLoading,
    isFetching,
    createEntry: createMutation.mutate,
    updateEntry: updateMutation.mutate,
    deleteEntry: deleteMutation.mutate,
    joinEvent: joinMutation.mutate,
    respondRsvp: respondRsvpMutation.mutate,
    leaveEvent: leaveMutation.mutate,
    inviteFriend: inviteMutation.mutate,
    isMutating: createMutation.isPending || updateMutation.isPending || deleteMutation.isPending || joinMutation.isPending || respondRsvpMutation.isPending || leaveMutation.isPending || inviteMutation.isPending,
  };
}
