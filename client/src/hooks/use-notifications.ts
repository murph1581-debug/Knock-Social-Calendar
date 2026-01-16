import { useQuery, useMutation } from "@tanstack/react-query";
import type { HangoutRequestResponse, CalendarEntryResponse, EventChangeNotificationResponse, AvailabilityKnockResponse, EventJoinNotificationResponse } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { api, buildUrl } from "@shared/routes";

export type NotificationsData = {
  hangoutRequests: HangoutRequestResponse[];
  acceptedHangouts: HangoutRequestResponse[];
  specificEvents: CalendarEntryResponse[];
  eventChanges: EventChangeNotificationResponse[];
  availabilityKnocks: AvailabilityKnockResponse[];
  eventJoins: EventJoinNotificationResponse[];
};

export function useNotifications() {
  const { data, isLoading, refetch } = useQuery<NotificationsData>({
    queryKey: ["/api/notifications"],
  });

  const markEventChangeReadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markEventChangeRead.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const markAvailabilityKnockReadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markAvailabilityKnockRead.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const markHangoutNotifiedMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markHangoutNotified.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const createAvailabilityKnockMutation = useMutation({
    mutationFn: async (receiverId: string) => {
      const res = await apiRequest("POST", api.availabilityKnocks.create.path, { receiverId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const markEventJoinReadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markEventJoinRead.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  return {
    hangoutRequests: data?.hangoutRequests || [],
    acceptedHangouts: data?.acceptedHangouts || [],
    specificEvents: data?.specificEvents || [],
    eventChanges: data?.eventChanges || [],
    availabilityKnocks: data?.availabilityKnocks || [],
    eventJoins: data?.eventJoins || [],
    isLoading,
    refetch,
    markEventChangeRead: markEventChangeReadMutation.mutate,
    markAvailabilityKnockRead: markAvailabilityKnockReadMutation.mutate,
    markHangoutNotified: markHangoutNotifiedMutation.mutate,
    markEventJoinRead: markEventJoinReadMutation.mutate,
    createAvailabilityKnock: createAvailabilityKnockMutation.mutate,
    isCreatingKnock: createAvailabilityKnockMutation.isPending,
  };
}

export function useTodayEvents() {
  // Get user's timezone offset in minutes
  const tzOffset = new Date().getTimezoneOffset();
  
  const { data: todayEvents = [], isLoading, refetch } = useQuery<CalendarEntryResponse[]>({
    queryKey: ["/api/notifications/today", tzOffset],
    queryFn: async () => {
      const res = await fetch(`/api/notifications/today?tzOffset=${tzOffset}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch today's events");
      return res.json();
    },
  });

  return {
    todayEvents,
    isLoading,
    refetch,
  };
}
