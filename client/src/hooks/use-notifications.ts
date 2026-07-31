import { useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { HangoutRequestResponse, CalendarEntryResponse, EventChangeNotificationResponse, AvailabilityKnockResponse, EventJoinNotificationResponse, EventShareNotificationResponse, EventCommentNotificationResponse, FriendRecommendationResponse, AcceptedFriendNotificationResponse, FriendshipResponse } from "@shared/schema";
import { queryClient, apiRequest, authFetch } from "@/lib/queryClient";
import { api, buildUrl } from "@shared/routes";

export type NotificationsData = {
  hangoutRequests: HangoutRequestResponse[];
  acceptedHangouts: HangoutRequestResponse[];
  specificEvents: CalendarEntryResponse[];
  eventChanges: EventChangeNotificationResponse[];
  availabilityKnocks: AvailabilityKnockResponse[];
  eventJoins: EventJoinNotificationResponse[];
  eventSharesReceived: EventShareNotificationResponse[];
  eventComments: EventCommentNotificationResponse[];
  pendingRecommendations: FriendRecommendationResponse[];
  friendRequests: AcceptedFriendNotificationResponse[];
  acceptedFriends: AcceptedFriendNotificationResponse[];
};

export function useNotifications() {
  const { data, isLoading, refetch } = useQuery<NotificationsData>({
    queryKey: ["/api/notifications"],
    refetchInterval: 15000, // Refresh every 15 seconds for real-time notifications
    refetchIntervalInBackground: true,
  });

  // Keep the app-icon badge in sync while the app is open. Background updates
  // are handled by the service worker via the push payload's badgeCount.
  const totalCount = data
    ? data.hangoutRequests.length +
      data.acceptedHangouts.length +
      data.specificEvents.length +
      data.eventChanges.length +
      data.availabilityKnocks.length +
      data.eventJoins.length +
      (data.eventSharesReceived?.length || 0) +
      (data.eventComments?.length || 0) +
      data.pendingRecommendations.length +
      data.friendRequests.length +
      data.acceptedFriends.length
    : 0;

  const syncBadge = useCallback(() => {
    if (!("serviceWorker" in navigator)) return;
    const badgeEnabled = localStorage.getItem("knockBadgeEnabled") !== "false";
    const count = badgeEnabled ? totalCount : 0;
    navigator.serviceWorker.ready
      .then((registration) => {
        registration.active?.postMessage({ type: "SET_BADGE_COUNT", count });
      })
      .catch(() => {});
  }, [totalCount]);

  useEffect(() => {
    if (data) syncBadge();
  }, [syncBadge, data]);

  // Re-sync immediately when the user toggles the badge preference, even if
  // the notification count hasn't changed.
  useEffect(() => {
    window.addEventListener("knock-badge-pref-changed", syncBadge);
    return () => window.removeEventListener("knock-badge-pref-changed", syncBadge);
  }, [syncBadge]);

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

  const markEventShareReadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markEventShareRead.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const deleteEventShareMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "DELETE",
        buildUrl(api.notifications.deleteEventShare.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const markEventCommentReadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markEventCommentRead.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const deleteEventCommentMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "DELETE",
        buildUrl(api.notifications.deleteEventComment.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const markFriendAcceptedReadMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "POST",
        buildUrl(api.notifications.markFriendAcceptedRead.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const respondFriendRequestMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "accepted" | "rejected" }) => {
      return apiRequest(
        "PATCH",
        buildUrl(api.friends.respond.path, { id }),
        { status }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", api.notifications.markAllRead.path);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const deleteEventJoinMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "DELETE",
        buildUrl(api.notifications.deleteEventJoin.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const deleteEventChangeMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "DELETE",
        buildUrl(api.notifications.deleteEventChange.path, { id })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const deleteAvailabilityKnockMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest(
        "DELETE",
        buildUrl(api.notifications.deleteAvailabilityKnock.path, { id })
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
    eventSharesReceived: data?.eventSharesReceived || [],
    eventComments: data?.eventComments || [],
    pendingRecommendations: data?.pendingRecommendations || [],
    friendRequests: data?.friendRequests || [],
    acceptedFriends: data?.acceptedFriends || [],
    isLoading,
    refetch,
    markFriendAcceptedRead: markFriendAcceptedReadMutation.mutate,
    respondFriendRequest: respondFriendRequestMutation.mutate,
    isRespondingFriendRequest: respondFriendRequestMutation.isPending,
    markEventChangeRead: markEventChangeReadMutation.mutate,
    markAvailabilityKnockRead: markAvailabilityKnockReadMutation.mutate,
    markHangoutNotified: markHangoutNotifiedMutation.mutate,
    markEventJoinRead: markEventJoinReadMutation.mutate,
    markEventShareRead: markEventShareReadMutation.mutate,
    markEventCommentRead: markEventCommentReadMutation.mutate,
    deleteEventComment: deleteEventCommentMutation.mutate,
    markAllRead: markAllReadMutation.mutate,
    deleteEventJoin: deleteEventJoinMutation.mutate,
    deleteEventShare: deleteEventShareMutation.mutate,
    deleteEventChange: deleteEventChangeMutation.mutate,
    deleteAvailabilityKnock: deleteAvailabilityKnockMutation.mutate,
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
      const res = await authFetch(`/api/notifications/today?tzOffset=${tzOffset}`);
      if (!res.ok) throw new Error("Failed to fetch today's events");
      return res.json();
    },
    refetchInterval: 60000, // Refresh every minute for today's events
    refetchIntervalInBackground: true,
  });

  return {
    todayEvents,
    isLoading,
    refetch,
  };
}

export function useUpcomingFriendsEvents({ start, end, enabled = true }: { start?: string; end?: string; enabled?: boolean }) {
  const { data: friendsEvents = [], isLoading, refetch } = useQuery<CalendarEntryResponse[]>({
    queryKey: ["/api/friends/upcoming-events", start, end],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (start) params.append("start", start);
      if (end) params.append("end", end);
      const url = `/api/friends/upcoming-events${params.toString() ? `?${params.toString()}` : ''}`;
      const res = await authFetch(url);
      if (!res.ok) throw new Error("Failed to fetch friends' upcoming events");
      return res.json();
    },
    enabled,
    refetchInterval: 60000,
  });

  return { friendsEvents, isLoading, refetch };
}

export type LocalEvent = {
  id: string;
  name: string;
  url: string;
  imageUrl?: string;
  startDate: string;
  startTime?: string;
  venue?: string;
  city?: string;
  state?: string;
  category?: string;
  priceRange?: {
    min: number;
    max: number;
    currency: string;
  } | null;
};

export type LocalEventsResponse = {
  events: LocalEvent[];
  total: number;
};

export function useLocalEvents(options: {
  lat?: number;
  lng?: number;
  city?: string;
  startDate?: string;
  endDate?: string;
  enabled?: boolean;
}) {
  const { lat, lng, city, startDate, endDate, enabled = true } = options;
  
  const queryParams = new URLSearchParams();
  if (lat) queryParams.append('lat', lat.toString());
  if (lng) queryParams.append('lng', lng.toString());
  if (city) queryParams.append('city', city);
  if (startDate) queryParams.append('startDate', startDate);
  if (endDate) queryParams.append('endDate', endDate);
  
  const { data, isLoading, error, refetch } = useQuery<LocalEventsResponse>({
    queryKey: ["/api/local-events", lat, lng, city, startDate, endDate],
    queryFn: async () => {
      const res = await authFetch(`/api/local-events?${queryParams.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch local events");
      return res.json();
    },
    enabled: enabled && !!(lat && lng) || !!city,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  return {
    localEvents: data?.events || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}
