import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { HangoutRequestResponse } from "@shared/schema";

export type HangoutRequestWithRequester = HangoutRequestResponse;

export function useHangouts() {
  const { data: hangoutRequests = [], isLoading } = useQuery<HangoutRequestResponse[]>({
    queryKey: ["/api/hangouts"],
  });

  const createHangoutRequest = useMutation({
    mutationFn: async (data: {
      availableSlotId: number;
      title: string;
      proposedStartTime: string;
      proposedEndTime: string;
    }) => {
      const res = await apiRequest("POST", "/api/hangouts", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/hangouts"] });
    },
  });

  const respondToRequest = useMutation({
    mutationFn: async ({ id, status, openToOthers }: { 
      id: number; 
      status: "accepted" | "declined";
      openToOthers?: boolean;
    }) => {
      const res = await apiRequest("PATCH", `/api/hangouts/${id}/respond`, { status, openToOthers });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/hangouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/calendar"] });
    },
  });

  return {
    hangoutRequests,
    isLoading,
    createHangoutRequest: createHangoutRequest.mutate,
    respondToRequest: respondToRequest.mutate,
    isCreating: createHangoutRequest.isPending,
    isResponding: respondToRequest.isPending,
  };
}
