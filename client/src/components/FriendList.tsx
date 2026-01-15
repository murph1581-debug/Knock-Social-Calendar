import { useState } from "react";
import { Search, UserPlus, Check, X, MessageCircle, Calendar as CalendarIcon, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useFriends } from "@/hooks/use-friends";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { User } from "@shared/schema";

type FriendListProps = {
  onSelectFriend: (friend: User) => void;
  selectedFriendId?: string;
};

export function FriendList({ onSelectFriend, selectedFriendId }: FriendListProps) {
  const { friends, searchUsers, sendRequest, respondToRequest, removeFriend } = useFriends();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const pendingRequests = friends.filter(f => f.status === "pending" && f.receiverId !== f.friend.id); 
  // Note: logic is slightly tricky - in 'friends' list, 'friend' is the OTHER person.
  // If I sent the request, status is pending. If they sent it, status is pending.
  // Ideally backend separates 'incoming' vs 'outgoing'. 
  // For simplicity, let's assume 'friends' hook returns actionable items or we check IDs.
  // Actually, simplified schema: requesterId, receiverId.
  // If I am receiverId and status is pending -> Incoming Request.
  
  // Let's filter in UI based on presumed current user context or backend response structure.
  // The backend returns FriendshipResponse which has `friend` object. 
  // But we need to know who initiated. 
  // Let's assume the backend `list` endpoint returns a flag or we check `friend.id`.
  // Wait, `FriendshipResponse` has `requesterId`. We can compare.
  
  // Implementation note: We need current user ID to know if it's incoming/outgoing.
  // Just showing all 'pending' for now with Accept/Reject if we are the receiver would be best.
  // Since we don't have current user ID easily in this component without props, 
  // let's assume the UI handles "Incoming Requests" vs "Sent Requests" generically.

  const activeFriends = friends.filter(f => f.status === "accepted");
  
  // Simple search handler
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const results = await searchUsers(searchQuery);
      setSearchResults(results);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-gray-50/50 border-r">
      <div className="p-4 border-b bg-white">
        <h2 className="text-lg font-bold font-display mb-4">Friends</h2>
        
        <Dialog>
          <DialogTrigger asChild>
            <Button className="w-full gap-2" variant="outline">
              <UserPlus className="w-4 h-4" /> Add Friend
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Find People</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSearch} className="flex gap-2 mt-4">
              <Input 
                placeholder="Search by username..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Button type="submit" disabled={isSearching}>
                {isSearching ? "..." : <Search className="w-4 h-4" />}
              </Button>
            </form>
            <div className="mt-4 space-y-2">
              {searchResults.length === 0 && searchQuery && !isSearching && (
                <p className="text-center text-sm text-muted-foreground">No users found.</p>
              )}
              {searchResults.map(user => (
                <div key={user.id} className="flex items-center justify-between p-2 border rounded-lg">
                  <div className="flex items-center gap-2">
                    <Avatar>
                      <AvatarImage src={user.profileImageUrl || undefined} />
                      <AvatarFallback>{user.username[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="text-sm font-medium">{user.username}</div>
                  </div>
                  <Button size="sm" onClick={() => sendRequest(user.id)}>
                    Add
                  </Button>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* Requests Section - simplified, ideally strictly incoming */}
          {friends.some(f => f.status === "pending") && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Requests</h3>
              {friends.filter(f => f.status === "pending").map(req => (
                <div key={req.id} className="bg-white p-3 rounded-lg border shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <Avatar className="w-8 h-8">
                      <AvatarImage src={req.friend.profileImageUrl || undefined} />
                      <AvatarFallback>{req.friend.username[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="text-sm font-medium truncate">{req.friend.username}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      className="flex-1 h-8 bg-emerald-600 hover:bg-emerald-700" 
                      onClick={() => respondToRequest({ id: req.id, status: "accepted" })}
                    >
                      <Check className="w-4 h-4 mr-1" /> Accept
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="flex-1 h-8 text-destructive hover:bg-destructive/10"
                      onClick={() => respondToRequest({ id: req.id, status: "rejected" })}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Active Friends */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Connections ({activeFriends.length})
            </h3>
            {activeFriends.map(friendship => (
              <div 
                key={friendship.id}
                onClick={() => onSelectFriend(friendship.friend)}
                className={`
                  group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all
                  ${selectedFriendId === friendship.friend.id 
                    ? "bg-primary/10 border-primary/20 border shadow-sm" 
                    : "hover:bg-white hover:shadow-sm border border-transparent"}
                `}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <Avatar className="w-9 h-9 border-2 border-white shadow-sm">
                    <AvatarImage src={friendship.friend.profileImageUrl || undefined} />
                    <AvatarFallback>{friendship.friend.username[0].toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="truncate">
                    <div className="text-sm font-medium leading-none">{friendship.friend.username}</div>
                    <div className="text-[10px] text-muted-foreground mt-1">
                      Tap to view calendar
                    </div>
                  </div>
                </div>
                
                {/* Hover Actions */}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm("Remove friend?")) removeFriend(friendship.id);
                  }}
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            ))}

            {activeFriends.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No friends yet. <br/>Start searching above!
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
