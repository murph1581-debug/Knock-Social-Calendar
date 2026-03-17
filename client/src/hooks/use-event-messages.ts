import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { EventMessage } from "@shared/schema";

export function useEventMessages(entryId: number | null) {
  const { data: messages = [], isLoading } = useQuery<EventMessage[]>({
    queryKey: ['/api/calendar', entryId, 'messages'],
    queryFn: async () => {
      const { authFetch } = await import("@/lib/queryClient");
      const res = await authFetch(`/api/calendar/${entryId}/messages`);
      if (!res.ok) throw new Error('Failed to load messages');
      return res.json();
    },
    enabled: !!entryId,
  });

  const createMessage = useMutation({
    mutationFn: async ({ content, notifyAttendees }: { content: string; notifyAttendees: boolean }) => {
      const res = await apiRequest('POST', `/api/calendar/${entryId}/messages`, { content, notifyAttendees });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/calendar', entryId, 'messages'] });
    },
  });

  const updateMessage = useMutation({
    mutationFn: async ({ id, content, notifyAttendees }: { id: number; content: string; notifyAttendees: boolean }) => {
      const res = await apiRequest('PUT', `/api/calendar/${entryId}/messages/${id}`, { content, notifyAttendees });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/calendar', entryId, 'messages'] });
    },
  });

  const deleteMessage = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest('DELETE', `/api/calendar/${entryId}/messages/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/calendar', entryId, 'messages'] });
    },
  });

  const remindRsvp = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', `/api/calendar/${entryId}/remind-rsvp`, {});
      return res.json() as Promise<{ sent: number }>;
    },
  });

  return { messages, isLoading, createMessage, updateMessage, deleteMessage, remindRsvp };
}
