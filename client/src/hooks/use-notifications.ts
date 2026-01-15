import { useQuery } from "@tanstack/react-query";
import type { HangoutRequestResponse, CalendarEntryResponse } from "@shared/schema";

export type NotificationsData = {
  hangoutRequests: HangoutRequestResponse[];
  specificEvents: CalendarEntryResponse[];
};

export function useNotifications() {
  const { data, isLoading, refetch } = useQuery<NotificationsData>({
    queryKey: ["/api/notifications"],
  });

  return {
    hangoutRequests: data?.hangoutRequests || [],
    specificEvents: data?.specificEvents || [],
    isLoading,
    refetch,
  };
}

export function useTodayEvents() {
  const { data: todayEvents = [], isLoading, refetch } = useQuery<CalendarEntryResponse[]>({
    queryKey: ["/api/notifications/today"],
  });

  return {
    todayEvents,
    isLoading,
    refetch,
  };
}
