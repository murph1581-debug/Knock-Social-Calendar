import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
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
      return res.json();
    },
    enabled,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(api.calendar.create.path, {
        method: api.calendar.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to create entry");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Calendar updated!" });
      queryClient.invalidateQueries({ queryKey: [api.calendar.list.path] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: { id: number } & Record<string, any>) => {
      const url = buildUrl(api.calendar.update.path, { id });
      const res = await fetch(url, {
        method: api.calendar.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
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
      return res.json();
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

  const inviteMutation = useMutation({
    mutationFn: async ({ id, friendId }: { id: number; friendId: string }) => {
      const url = buildUrl(api.calendar.invite.path, { id });
      const res = await fetch(url, {
        method: api.calendar.invite.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendId }),
        credentials: "include",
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
    createEntry: createMutation.mutate,
    updateEntry: updateMutation.mutate,
    deleteEntry: deleteMutation.mutate,
    joinEvent: joinMutation.mutate,
    leaveEvent: leaveMutation.mutate,
    inviteFriend: inviteMutation.mutate,
    isMutating: createMutation.isPending || updateMutation.isPending || deleteMutation.isPending || joinMutation.isPending || leaveMutation.isPending || inviteMutation.isPending,
  };
}
