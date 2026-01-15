import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import type { FriendGroupResponse } from "@shared/schema";

export function useGroups() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: groups = [], isLoading } = useQuery<FriendGroupResponse[]>({
    queryKey: [api.groups.list.path],
    queryFn: async () => {
      const res = await fetch(api.groups.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch groups");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(api.groups.create.path, {
        method: api.groups.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to create group");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Group Created", description: "Your new group is ready!" });
      queryClient.invalidateQueries({ queryKey: [api.groups.list.path] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.groups.delete.path, { id });
      const res = await fetch(url, {
        method: api.groups.delete.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete group");
    },
    onSuccess: () => {
      toast({ title: "Group Deleted" });
      queryClient.invalidateQueries({ queryKey: [api.groups.list.path] });
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: async ({ groupId, friendId }: { groupId: number; friendId: string }) => {
      const url = buildUrl(api.groups.addMember.path, { id: groupId });
      const res = await fetch(url, {
        method: api.groups.addMember.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendId }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to add member");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Member Added" });
      queryClient.invalidateQueries({ queryKey: [api.groups.list.path] });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async ({ groupId, friendId }: { groupId: number; friendId: string }) => {
      const url = buildUrl(api.groups.removeMember.path, { id: groupId, friendId });
      const res = await fetch(url, {
        method: api.groups.removeMember.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to remove member");
    },
    onSuccess: () => {
      toast({ title: "Member Removed" });
      queryClient.invalidateQueries({ queryKey: [api.groups.list.path] });
    },
  });

  return {
    groups,
    isLoading,
    createGroup: createMutation.mutate,
    deleteGroup: deleteMutation.mutate,
    addMember: addMemberMutation.mutate,
    removeMember: removeMemberMutation.mutate,
    isProcessing: createMutation.isPending || deleteMutation.isPending || addMemberMutation.isPending || removeMemberMutation.isPending,
  };
}
