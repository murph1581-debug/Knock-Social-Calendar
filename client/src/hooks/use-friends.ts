import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { authFetch } from "@/lib/queryClient";
import type { FriendshipResponse, User, FriendRecommendationResponse } from "@shared/schema";

type FriendsResponse = {
  friends: FriendshipResponse[];
  pending: FriendshipResponse[];
};

export function useFriends() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<FriendsResponse>({
    queryKey: [api.friends.list.path],
    queryFn: async () => {
      const res = await authFetch(api.friends.list.path);
      if (!res.ok) throw new Error("Failed to fetch friends");
      return res.json();
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: true,
  });

  const friends = data?.friends || [];
  const pendingRequests = data?.pending || [];

  const searchUsers = async (query: string): Promise<User[]> => {
    if (!query) return [];
    const url = buildUrl(api.friends.search.path) + `?query=${encodeURIComponent(query)}`;
    const res = await authFetch(url);
    if (!res.ok) throw new Error("Search failed");
    return res.json();
  };

  const requestMutation = useMutation({
    mutationFn: async (receiverId: string) => {
      const res = await authFetch(api.friends.request.path, {
        method: api.friends.request.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId }),
      });
      if (!res.ok) {
        if (res.status === 400) throw new Error("Request already sent or invalid");
        throw new Error("Failed to send request");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Request Sent", description: "Friend request sent successfully!" });
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const respondMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: "accepted" | "rejected" }) => {
      const url = buildUrl(api.friends.respond.path, { id });
      const res = await authFetch(url, {
        method: api.friends.respond.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to respond to request");
      return res.json();
    },
    onSuccess: (_, variables) => {
      toast({ 
        title: variables.status === "accepted" ? "Friend Added" : "Request Ignored",
        description: variables.status === "accepted" ? "You are now connected!" : "Request removed."
      });
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.friends.delete.path, { id });
      const res = await authFetch(url, {
        method: api.friends.delete.method,
      });
      if (!res.ok) throw new Error("Failed to remove friend");
    },
    onSuccess: () => {
      toast({ title: "Friend Removed", description: "Friendship deleted." });
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
  });

  const muteMutation = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.friends.mute.path, { id });
      const res = await authFetch(url, { method: api.friends.mute.method });
      if (!res.ok) throw new Error("Failed to mute friend");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
  });

  const unmuteMutation = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.friends.unmute.path, { id });
      const res = await authFetch(url, { method: api.friends.unmute.method });
      if (!res.ok) throw new Error("Failed to unmute friend");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
  });

  return {
    friends,
    pendingRequests,
    isLoading,
    searchUsers,
    sendRequest: requestMutation.mutate,
    respondToRequest: respondMutation.mutate,
    removeFriend: deleteMutation.mutate,
    muteFriend: muteMutation.mutate,
    unmuteFriend: unmuteMutation.mutate,
    isProcessing: requestMutation.isPending || respondMutation.isPending || deleteMutation.isPending || muteMutation.isPending || unmuteMutation.isPending,
  };
}

export function useRecommendations() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: recommendations = [], isLoading } = useQuery<FriendRecommendationResponse[]>({
    queryKey: ['/api/friends/recommendations'],
    queryFn: async () => {
      const res = await authFetch('/api/friends/recommendations');
      if (!res.ok) throw new Error('Failed to fetch recommendations');
      return res.json();
    },
    refetchInterval: 30000,
  });

  const sendRecommendationMutation = useMutation({
    mutationFn: async ({ friendIds }: { friendIds: string[] }) => {
      const res = await authFetch('/api/friends/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendIds }),
      });
      if (!res.ok) throw new Error('Failed to introduce friends');
      return res.json();
    },
    onSuccess: () => {
      toast({ title: 'Introductions sent!', description: 'Your friends will be notified.' });
      queryClient.invalidateQueries({ queryKey: ['/api/friends/recommendations'] });
      queryClient.invalidateQueries({ queryKey: ['/api/notifications'] });
    },
    onError: () => {
      toast({ title: 'Error', description: 'Failed to introduce friends', variant: 'destructive' });
    },
  });

  const respondMutation = useMutation({
    mutationFn: async ({ id, action, recommendedUserId }: { id: number; action: 'accept' | 'decline'; recommendedUserId: string }) => {
      const res = await authFetch(`/api/friends/recommendations/${id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, recommendedUserId }),
      });
      if (!res.ok) throw new Error('Failed to respond');
      return res.json();
    },
    onSuccess: (_, variables) => {
      if (variables.action === 'accept') {
        toast({ title: 'Friend request sent!', description: "They'll see your request in their friends panel." });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/friends/recommendations'] });
      queryClient.invalidateQueries({ queryKey: ['/api/friends'] });
      queryClient.invalidateQueries({ queryKey: ['/api/notifications'] });
    },
    onError: () => {
      toast({ title: 'Error', description: 'Failed to respond to recommendation', variant: 'destructive' });
    },
  });

  return {
    recommendations,
    isLoading,
    sendRecommendations: sendRecommendationMutation.mutate,
    isSending: sendRecommendationMutation.isPending,
    respondToRecommendation: respondMutation.mutate,
    isResponding: respondMutation.isPending,
  };
}
