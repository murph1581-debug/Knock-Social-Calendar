import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import type { FriendshipResponse, User } from "@shared/schema";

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
      const res = await fetch(api.friends.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch friends");
      return res.json();
    },
    refetchInterval: 30000, // Refresh every 30 seconds for real-time updates
    refetchIntervalInBackground: true,
  });

  const friends = data?.friends || [];
  const pendingRequests = data?.pending || [];

  const searchUsers = async (query: string): Promise<User[]> => {
    if (!query) return [];
    const url = buildUrl(api.friends.search.path) + `?query=${encodeURIComponent(query)}`;
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error("Search failed");
    return res.json();
  };

  const requestMutation = useMutation({
    mutationFn: async (receiverId: string) => {
      const res = await fetch(api.friends.request.path, {
        method: api.friends.request.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId }),
        credentials: "include",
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
      const res = await fetch(url, {
        method: api.friends.respond.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
        credentials: "include",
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
      const res = await fetch(url, {
        method: api.friends.delete.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to remove friend");
    },
    onSuccess: () => {
      toast({ title: "Friend Removed", description: "Friendship deleted." });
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
    isProcessing: requestMutation.isPending || respondMutation.isPending || deleteMutation.isPending,
  };
}
