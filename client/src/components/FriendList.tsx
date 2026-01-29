import { useState } from "react";
import { Search, UserPlus, Check, X, Trash2, Users, Plus, ChevronDown, ChevronRight, Calendar, Sun } from "lucide-react";
import { useFriends } from "@/hooks/use-friends";
import { useGroups } from "@/hooks/use-groups";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { User, FriendGroupResponse } from "@shared/schema";

type FriendListProps = {
  onSelectFriend: (friend: User) => void;
  selectedFriendId?: string;
  onMyCalendarClick: () => void;
  isViewingOwnCalendar: boolean;
  onTodayEventsClick: () => void;
};

export function FriendList({ onSelectFriend, selectedFriendId, onMyCalendarClick, isViewingOwnCalendar, onTodayEventsClick }: FriendListProps) {
  const { friends, pendingRequests, searchUsers, sendRequest, respondToRequest, removeFriend } = useFriends();
  const { groups, createGroup, deleteGroup, addMember, removeMember } = useGroups();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [isGroupsOpen, setIsGroupsOpen] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());
  const [selectedGroupForMember, setSelectedGroupForMember] = useState<number | null>(null);
  const [selectedFriendForGroup, setSelectedFriendForGroup] = useState<string>("");

  const toggleGroupExpanded = (groupId: number) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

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

  const handleCreateGroup = () => {
    if (newGroupName.trim()) {
      createGroup(newGroupName.trim());
      setNewGroupName("");
    }
  };

  const handleAddMemberToGroup = () => {
    if (selectedGroupForMember && selectedFriendForGroup) {
      addMember({ groupId: selectedGroupForMember, friendId: selectedFriendForGroup });
      setSelectedFriendForGroup("");
    }
  };

  return (
    <div className="flex flex-col h-full bg-muted/50 border-r">
      <div className="p-4 border-b bg-background">
        <h2 className="text-lg font-bold font-display">Menu</h2>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* My Knockboard Button */}
          <Button 
            variant={isViewingOwnCalendar ? "default" : "outline"}
            className="w-full gap-2 justify-start"
            onClick={onMyCalendarClick}
            data-testid="button-my-calendar"
          >
            <Calendar className="w-4 h-4" />
            My Knockboard
          </Button>

          {/* Today's Events Button */}
          <Button 
            variant="outline"
            className={`w-full gap-2 justify-start ${
              isViewingOwnCalendar 
                ? "text-orange-500 border-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950" 
                : "text-purple-500 border-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950"
            }`}
            onClick={onTodayEventsClick}
            data-testid="button-today-events"
          >
            <Sun className="w-5 h-5" />
            On the Docket Today
          </Button>

          {/* Add Friend Button */}
          <Dialog>
            <DialogTrigger asChild>
              <Button className="w-full gap-2 justify-start" variant="outline" data-testid="button-add-friend">
                <UserPlus className="w-4 h-4" /> Add Friend
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Find People</DialogTitle>
                <DialogDescription>Search for friends by username or email to add them.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSearch} className="flex gap-2 mt-4">
                <Input 
                  placeholder="Search by username or email..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  data-testid="input-search-users"
                />
                <Button type="submit" disabled={isSearching} data-testid="button-search">
                  {isSearching ? "..." : <Search className="w-4 h-4" />}
                </Button>
              </form>
              <div className="mt-4 space-y-2">
                {searchResults.length === 0 && searchQuery && !isSearching && (
                  <p className="text-center text-sm text-muted-foreground">No users found.</p>
                )}
                {searchResults.map(user => (
                  <div key={user.id} className="flex items-center justify-between p-2 border rounded-lg" data-testid={`user-result-${user.id}`}>
                    <div className="flex items-center gap-2">
                      <Avatar>
                        <AvatarImage src={user.profileImageUrl || undefined} />
                        <AvatarFallback>{(user.username || user.firstName || user.email || "U")[0].toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="text-sm font-medium">{user.username || `${user.firstName} ${user.lastName}`.trim() || user.email}</div>
                        <div className="text-xs text-muted-foreground">{user.email}</div>
                      </div>
                    </div>
                    <Button size="sm" onClick={() => sendRequest(user.id)} data-testid={`button-add-${user.id}`}>
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            </DialogContent>
          </Dialog>

          {/* Pending Requests */}
          {pendingRequests.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Requests</h3>
              {pendingRequests.map(req => (
                <div key={req.id} className="bg-card p-3 rounded-lg border shadow-sm" data-testid={`pending-request-${req.id}`}>
                  <div className="flex items-center gap-3 mb-3">
                    <Avatar className="w-8 h-8">
                      <AvatarImage src={req.friend.profileImageUrl || undefined} />
                      <AvatarFallback>{(req.friend.username || req.friend.firstName || "U")[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="truncate">
                      <div className="text-sm font-medium">{req.friend.username || `${req.friend.firstName} ${req.friend.lastName}`.trim() || req.friend.email}</div>
                      <div className="text-xs text-muted-foreground">{req.friend.email}</div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      className="flex-1 bg-emerald-600" 
                      onClick={() => respondToRequest({ id: req.id, status: "accepted" })}
                      data-testid={`button-accept-${req.id}`}
                    >
                      <Check className="w-4 h-4 mr-1" /> Accept
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="flex-1 text-destructive"
                      onClick={() => respondToRequest({ id: req.id, status: "rejected" })}
                      data-testid={`button-reject-${req.id}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Groups Section */}
          <Collapsible open={isGroupsOpen} onOpenChange={setIsGroupsOpen}>
            <CollapsibleTrigger asChild>
              <button className="flex items-center gap-2 w-full text-left mb-3">
                {isGroupsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-3 h-3" /> Groups ({groups.length})
                </h3>
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-2">
              {/* Create Group */}
              <div className="flex gap-2 mb-3">
                <Input 
                  placeholder="New group name..." 
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="text-sm"
                  data-testid="input-new-group"
                />
                <Button size="sm" onClick={handleCreateGroup} data-testid="button-create-group">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              {groups.map((group) => (
                <div key={group.id} className="bg-card rounded-lg border" data-testid={`group-${group.id}`}>
                  <div
                    className="flex items-center justify-between w-full p-3"
                  >
                    <button
                      type="button"
                      className="flex items-center gap-2 flex-1 text-left"
                      onClick={() => toggleGroupExpanded(group.id)}
                      data-testid={`button-toggle-group-${group.id}`}
                    >
                      {expandedGroups.has(group.id) ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      )}
                      <span className="font-medium text-sm">{group.name}</span>
                      <span className="text-xs text-muted-foreground">({group.members.length})</span>
                    </button>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => deleteGroup(group.id)}
                      data-testid={`button-delete-group-${group.id}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                  
                  {expandedGroups.has(group.id) && (
                    <div className="px-3 pb-3 space-y-2">
                      {/* Group Members */}
                      <div className="space-y-1">
                        {group.members.map((member) => (
                          <div key={member.id} className="flex items-center justify-between text-xs py-1 px-2 bg-gray-50 rounded">
                            <span>{member.username || member.firstName || member.email}</span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-5 w-5"
                              onClick={() => removeMember({ groupId: group.id, friendId: member.id })}
                            >
                              <X className="w-3 h-3" />
                            </Button>
                          </div>
                        ))}
                        {group.members.length === 0 && (
                          <p className="text-xs text-muted-foreground italic">No members yet</p>
                        )}
                      </div>

                      {/* Add Member to Group */}
                      {friends.length > 0 && (
                        <div className="flex gap-1">
                          <Select 
                            value={selectedGroupForMember === group.id ? selectedFriendForGroup : ""} 
                            onValueChange={(val) => {
                              setSelectedGroupForMember(group.id);
                              setSelectedFriendForGroup(val);
                            }}
                          >
                            <SelectTrigger className="text-xs flex-1" data-testid={`select-add-member-${group.id}`}>
                              <SelectValue placeholder="Add friend..." />
                            </SelectTrigger>
                            <SelectContent className="bg-card border shadow-lg max-h-48 overflow-y-auto">
                              {friends
                                .filter(f => !group.members.some(m => m.id === f.friend.id))
                                .map(f => (
                                  <SelectItem key={f.friend.id} value={f.friend.id}>
                                    {f.friend.username || f.friend.firstName || f.friend.email}
                                  </SelectItem>
                                ))
                              }
                            </SelectContent>
                          </Select>
                          <Button 
                            size="sm"
                            onClick={() => {
                              if (selectedGroupForMember === group.id && selectedFriendForGroup) {
                                addMember({ groupId: group.id, friendId: selectedFriendForGroup });
                                setSelectedFriendForGroup("");
                              }
                            }}
                            disabled={selectedGroupForMember !== group.id || !selectedFriendForGroup}
                            data-testid={`button-add-member-${group.id}`}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </CollapsibleContent>
          </Collapsible>

          {/* Active Friends */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Friends ({friends.length})
            </h3>
            {friends.map(friendship => (
              <button 
                type="button"
                key={friendship.id}
                onClick={() => onSelectFriend(friendship.friend)}
                onTouchEnd={(e) => {
                  // Prevent double-tap zoom and ensure immediate response on mobile
                  e.preventDefault();
                  onSelectFriend(friendship.friend);
                }}
                className={`
                  group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all w-full text-left touch-manipulation
                  ${selectedFriendId === friendship.friend.id 
                    ? "bg-primary/10 border-primary/20 border shadow-sm" 
                    : "border border-transparent hover:bg-gray-100 dark:hover:bg-gray-800"}
                `}
                data-testid={`friend-${friendship.friend.id}`}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <Avatar className="w-9 h-9 border-2 border-white shadow-sm">
                    <AvatarImage src={friendship.friend.profileImageUrl || undefined} />
                    <AvatarFallback>{(friendship.friend.username || friendship.friend.firstName || "U")[0].toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="truncate">
                    <div className="text-sm font-medium leading-none">
                      {friendship.friend.username || `${friendship.friend.firstName || ''} ${friendship.friend.lastName || ''}`.trim() || friendship.friend.email?.split('@')[0]}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-1">
                      Tap to view calendar
                    </div>
                  </div>
                </div>
                
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm("Remove friend?")) removeFriend(friendship.id);
                  }}
                  data-testid={`button-remove-friend-${friendship.id}`}
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </button>
            ))}

            {friends.length === 0 && (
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
