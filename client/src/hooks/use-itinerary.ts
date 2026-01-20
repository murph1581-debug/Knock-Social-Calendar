import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { buildUrl, api } from "@shared/routes";
import type { EventItineraryItemResponse } from "@shared/schema";

export function useItinerary(entryId: number | null) {
  const { data: items = [], isLoading, error } = useQuery<EventItineraryItemResponse[]>({
    queryKey: ['/api/calendar', entryId, 'itinerary'],
    queryFn: async () => {
      if (!entryId) return [];
      const url = buildUrl(api.itinerary.list.path, { entryId });
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        if (res.status === 403 || res.status === 404) return [];
        throw new Error('Failed to fetch itinerary');
      }
      return res.json();
    },
    enabled: !!entryId,
  });

  const createItem = useMutation({
    mutationFn: async (data: { photoUrl?: string; description?: string }) => {
      if (!entryId) throw new Error('No entry ID');
      const url = buildUrl(api.itinerary.create.path, { entryId });
      const res = await apiRequest('POST', url, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/calendar', entryId, 'itinerary'] });
    },
  });

  const updateItem = useMutation({
    mutationFn: async ({ id, ...data }: { id: number; photoUrl?: string | null; description?: string | null; sortOrder?: number }) => {
      if (!entryId) throw new Error('No entry ID');
      const url = buildUrl(api.itinerary.update.path, { entryId, id });
      const res = await apiRequest('PUT', url, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/calendar', entryId, 'itinerary'] });
    },
  });

  const deleteItem = useMutation({
    mutationFn: async (id: number) => {
      if (!entryId) throw new Error('No entry ID');
      const url = buildUrl(api.itinerary.delete.path, { entryId, id });
      await apiRequest('DELETE', url);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/calendar', entryId, 'itinerary'] });
    },
  });

  return {
    items,
    isLoading,
    error,
    createItem,
    updateItem,
    deleteItem,
  };
}
