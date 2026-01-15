import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type FriendshipResponse, type User } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";

export function useFriends() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // List friends (accepted & pending)
  const { data: friends = [], isLoading } = useQuery({
    queryKey: [api.friends.list.path],
    queryFn: async () => {
      const res = await fetch(api.friends.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch friends");
      return api.friends.list.responses[200].parse(await res.json());
    },
  });

  // Search users
  const searchUsers = async (query: string): Promise<User[]> => {
    if (!query) return [];
    const url = buildUrl(api.friends.search.path) + `?query=${encodeURIComponent(query)}`;
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error("Search failed");
    return api.friends.search.responses[200].parse(await res.json());
  };

  // Send friend request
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
      return api.friends.request.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      toast({ title: "Request Sent", description: "Friend request sent successfully!" });
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  // Respond to request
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
      return api.friends.respond.responses[200].parse(await res.json());
    },
    onSuccess: (_, variables) => {
      toast({ 
        title: variables.status === "accepted" ? "Friend Added" : "Request Ignored",
        description: variables.status === "accepted" ? "You are now connected!" : "Request removed."
      });
      queryClient.invalidateQueries({ queryKey: [api.friends.list.path] });
    },
  });

  // Remove friend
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
    isLoading,
    searchUsers,
    sendRequest: requestMutation.mutate,
    respondToRequest: respondMutation.mutate,
    removeFriend: deleteMutation.mutate,
    isProcessing: requestMutation.isPending || respondMutation.isPending || deleteMutation.isPending,
  };
}
