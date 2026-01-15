import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type CreateCalendarEntryRequest, type UpdateCalendarEntryRequest } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";

type UseCalendarOptions = {
  userId?: string;
  start?: string;
  end?: string;
  enabled?: boolean;
};

export function useCalendar({ userId, start, end, enabled = true }: UseCalendarOptions = {}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const queryKey = [api.calendar.list.path, userId, start, end].filter(Boolean);

  const { data: entries = [], isLoading } = useQuery({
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

      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch calendar");
      return api.calendar.list.responses[200].parse(await res.json());
    },
    enabled,
  });

  const createMutation = useMutation({
    mutationFn: async (data: CreateCalendarEntryRequest & { startTime: string; endTime: string }) => {
      const res = await fetch(api.calendar.create.path, {
        method: api.calendar.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to create entry");
      return api.calendar.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Calendar updated!" });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: { id: number } & UpdateCalendarEntryRequest & { startTime?: string; endTime?: string }) => {
      const url = buildUrl(api.calendar.update.path, { id });
      const res = await fetch(url, {
        method: api.calendar.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to update entry");
      return api.calendar.update.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Entry updated!" });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.calendar.delete.path, { id });
      const res = await fetch(url, {
        method: api.calendar.delete.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete entry");
    },
    onSuccess: () => {
      toast({ title: "Deleted", description: "Entry removed from calendar." });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const joinMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "going" | "maybe" }) => {
      const url = buildUrl(api.calendar.join.path, { id });
      const res = await fetch(url, {
        method: api.calendar.join.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to join event");
      return api.calendar.join.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      toast({ title: "Joined!", description: "You're on the list." });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.calendar.leave.path, { id });
      const res = await fetch(url, {
        method: api.calendar.leave.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to leave event");
    },
    onSuccess: () => {
      toast({ title: "Left event", description: "You are no longer attending." });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  return {
    entries,
    isLoading,
    createEntry: createMutation.mutate,
    updateEntry: updateMutation.mutate,
    deleteEntry: deleteMutation.mutate,
    joinEvent: joinMutation.mutate,
    leaveEvent: leaveMutation.mutate,
    isMutating: createMutation.isPending || updateMutation.isPending || deleteMutation.isPending || joinMutation.isPending || leaveMutation.isPending,
  };
}
