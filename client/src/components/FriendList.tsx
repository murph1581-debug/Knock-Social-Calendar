import { useState, useRef } from "react";
import { Search, UserPlus, Check, X, Trash2, Users, Plus, ChevronDown, ChevronRight, Sun, Share2, Copy, ArrowLeft, Handshake } from "lucide-react";
import { useFriends, useRecommendations } from "@/hooks/use-friends";
import { useGroups } from "@/hooks/use-groups";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { User, FriendGroupResponse } from "@shared/schema";

type FriendListProps = {
  onSelectFriend: (friend: User) => void;
  selectedFriendId?: string;
  onMyCalendarClick: () => void;
  isViewingOwnCalendar: boolean;
  onTodayEventsClick: () => void;
};

export function FriendList({ onSelectFriend, selectedFriendId, onMyCalendarClick, isViewingOwnCalendar, onTodayEventsClick }: FriendListProps) {
  const { friends, pendingRequests, searchUsers, sendRequest, respondToRequest } = useFriends();
  const { groups, createGroup, deleteGroup, addMember, removeMember } = useGroups();
  const { recommendations, sendRecommendations, isSending, respondToRecommendation } = useRecommendations();
  const { toast } = useToast();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [isGroupsOpen, setIsGroupsOpen] = useState(false);
  const [isFriendsOpen, setIsFriendsOpen] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());
  const [addingToGroupId, setAddingToGroupId] = useState<number | null>(null);
  const [removingMember, setRemovingMember] = useState<{ groupId: number; friendId: string; friendName: string } | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<{ id: number; name: string } | null>(null);

  // Introduce friends — single-step dialog state
  const [introduceDialogOpen, setIntroduceDialogOpen] = useState(false);
  const [selectedForIntro, setSelectedForIntro] = useState<Set<string>>(new Set());

  const toggleIntroSelect = (id: string) => {
    const next = new Set(selectedForIntro);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedForIntro(next);
  };

  const handleIntroduce = () => {
    sendRecommendations(
      { friendIds: Array.from(selectedForIntro) },
      {
        onSuccess: () => {
          setIntroduceDialogOpen(false);
          setSelectedForIntro(new Set());
        }
      }
    );
  };
  
  const touchStartY = useRef<number | null>(null);
  const wasScrolling = useRef(false);
  
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    wasScrolling.current = false;
  };
  
  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current !== null) {
      const deltaY = Math.abs(e.touches[0].clientY - touchStartY.current);
      if (deltaY > 10) wasScrolling.current = true;
    }
  };
  
  const handleTouchEnd = (callback: () => void) => (e: React.TouchEvent) => {
    e.preventDefault();
    if (!wasScrolling.current) callback();
    touchStartY.current = null;
    wasScrolling.current = false;
  };
  
  const toggleGroupExpanded = (groupId: number) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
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

  return (
    <div className="flex flex-col h-full bg-gray-50/80 dark:bg-gray-900/60 border-r">
      {/* Header — My Knockboard nav button */}
      <div className="px-3 py-2.5 border-b bg-background flex items-center justify-between">
        <button
          onClick={onMyCalendarClick}
          className="flex items-center gap-2 text-sm font-semibold text-foreground hover:text-muted-foreground transition-colors"
          data-testid="button-my-calendar"
        >
          <ArrowLeft className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
          My Knock Calendar
        </button>
        {isViewingOwnCalendar && (
          <span className="w-2 h-2 rounded-full bg-orange-400 flex-shrink-0" />
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-3">

          {/* On the Docket Today — top of list */}
          <Button 
            variant="outline"
            size="sm"
            className={`w-full gap-2 justify-start ${
              isViewingOwnCalendar 
                ? "text-orange-500 border-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950" 
                : "text-purple-500 border-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950"
            }`}
            onClick={onTodayEventsClick}
            data-testid="button-today-events"
          >
            <Sun className="w-4 h-4" />
            On the Docket Today
          </Button>

          {/* Pending Requests */}
          {pendingRequests.length > 0 && (
            <div className="space-y-3 pb-4">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Requests</h3>
                <span className="text-[10px] font-bold bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400 rounded-full px-1.5 py-0.5 min-w-[18px] text-center">{pendingRequests.length}</span>
              </div>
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
          <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-background shadow-sm overflow-hidden">
            <Collapsible open={isGroupsOpen} onOpenChange={setIsGroupsOpen}>
              <CollapsibleTrigger asChild>
                <button className="flex items-center gap-2 w-full text-left px-3 py-2 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                  {isGroupsOpen ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                  <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-3 h-3" /> Groups
                  </h3>
                  <span className="ml-auto text-[10px] font-bold bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-full px-1.5 py-0.5 min-w-[18px] text-center">{groups.length}</span>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="p-3 space-y-2">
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
                    <div key={group.id} className="bg-muted/30 rounded-lg border" data-testid={`group-${group.id}`}>
                      <div className="flex items-center justify-between w-full px-3 py-2">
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
                          onClick={() => setDeletingGroup({ id: group.id, name: group.name })}
                          data-testid={`button-delete-group-${group.id}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                      
                      {expandedGroups.has(group.id) && (
                        <div className="px-3 pb-3 space-y-2">
                          {group.members.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic py-2">No members yet. Click + to add friends.</p>
                          ) : (
                            <div className="space-y-1">
                              {group.members.map(member => (
                                <div 
                                  key={member.id} 
                                  className="flex items-center justify-between text-sm py-1.5 px-2 rounded bg-muted/30 text-foreground"
                                >
                                  <span>{member.username || member.firstName || member.email}</span>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                    onClick={() => setRemovingMember({ 
                                      groupId: group.id, 
                                      friendId: member.id, 
                                      friendName: member.username || member.firstName || member.email || 'this friend'
                                    })}
                                    data-testid={`button-remove-member-${group.id}-${member.id}`}
                                  >
                                    <X className="w-4 h-4" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full text-xs"
                            onClick={() => setAddingToGroupId(group.id)}
                            data-testid={`button-add-to-group-${group.id}`}
                          >
                            <Plus className="w-3 h-3 mr-1" />
                            Add Friends
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

          {/* Friends Section */}
          <div className="rounded-xl border border-purple-200 dark:border-purple-800 bg-background shadow-sm overflow-hidden">
            <Collapsible open={isFriendsOpen} onOpenChange={setIsFriendsOpen}>
              <CollapsibleTrigger asChild>
                <button className="flex items-center gap-2 w-full text-left px-3 py-2 bg-purple-50 dark:bg-purple-950/40 border-b border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-950/60 transition-colors" data-testid="button-toggle-friends">
                  {isFriendsOpen ? <ChevronDown className="w-4 h-4 text-purple-400" /> : <ChevronRight className="w-4 h-4 text-purple-400" />}
                  <h3 className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">
                    Friends
                  </h3>
                  <span className="ml-auto text-[10px] font-bold bg-purple-200 dark:bg-purple-800 text-purple-700 dark:text-purple-200 rounded-full px-1.5 py-0.5 min-w-[18px] text-center">{friends.length}</span>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="p-2 space-y-1">
                  {/* Action Buttons Row */}
                  <div className="flex gap-2 mb-2">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button className="flex-1 gap-1.5 justify-center font-semibold text-emerald-700 border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100 hover:border-emerald-300 dark:text-emerald-400 dark:border-emerald-800 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40" variant="outline" size="sm" data-testid="button-add-friend">
                          <UserPlus className="w-3.5 h-3.5" /> Add Friend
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
                              <Button size="sm" onClick={() => {
                                sendRequest(user.id);
                                setSearchResults(prev => prev.filter(u => u.id !== user.id));
                              }} data-testid={`button-add-${user.id}`}>
                                Add
                              </Button>
                            </div>
                          ))}
                        </div>
                        <div className="mt-6 pt-4 border-t">
                          <div className="flex items-center gap-2 mb-2">
                            <Share2 className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm font-medium">Friend not on Knock yet?</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-3">Share this link to invite them to join!</p>
                          <div className="flex gap-2">
                            <Input readOnly value={window.location.origin} className="text-xs bg-muted" data-testid="input-invite-link" />
                            <Button 
                              variant="outline" size="icon"
                              onClick={() => {
                                navigator.clipboard.writeText(window.location.origin);
                                toast({ title: "Link copied!", description: "Share it with your friend to invite them to Knock." });
                              }}
                              data-testid="button-copy-invite-link"
                            >
                              <Copy className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>

                    {/* Introduce Friends Button */}
                    {friends.length >= 2 && (
                      <Button
                        className="flex-1 gap-1.5 justify-center font-semibold text-purple-700 border-purple-200 bg-purple-50/60 hover:bg-purple-100 hover:border-purple-300 dark:text-purple-400 dark:border-purple-800 dark:bg-purple-950/30 dark:hover:bg-purple-900/40"
                        variant="outline"
                        size="sm"
                        onClick={() => { setSelectedForIntro(new Set()); setIntroduceDialogOpen(true); }}
                        data-testid="button-introduce-friends"
                      >
                        <Handshake className="w-3.5 h-3.5" /> Introduce
                      </Button>
                    )}
                  </div>

                  {/* Incoming Friend Suggestions */}
                  {recommendations.length > 0 && (
                    <div className="mb-2 space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-600 dark:text-purple-400 px-1">Suggested for you</p>
                      {recommendations.map(rec => (
                        <div key={rec.id} className="flex items-center gap-2 p-2 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/20" data-testid={`recommendation-${rec.id}`}>
                          <Avatar className="w-8 h-8 flex-shrink-0">
                            <AvatarImage src={rec.recommendedUser?.profileImageUrl || undefined} />
                            <AvatarFallback>{(rec.recommendedUser?.username || rec.recommendedUser?.firstName || "?")[0].toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium truncate">{rec.recommendedUser?.username || rec.recommendedUser?.firstName || "Unknown"}</p>
                            <p className="text-[10px] text-muted-foreground truncate">Suggested by {rec.recommender?.username || rec.recommender?.firstName || "a friend"}</p>
                          </div>
                          <div className="flex gap-3 flex-shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-9 w-9 text-green-600 hover:text-green-700 hover:bg-green-100 rounded-full"
                              onClick={() => respondToRecommendation({ id: rec.id, action: 'accept', recommendedUserId: rec.recommendedUserId })}
                              data-testid={`button-accept-recommendation-${rec.id}`}
                            >
                              <Check className="w-5 h-5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-9 w-9 text-muted-foreground hover:text-destructive hover:bg-red-50 rounded-full"
                              onClick={() => respondToRecommendation({ id: rec.id, action: 'decline', recommendedUserId: rec.recommendedUserId })}
                              data-testid={`button-decline-recommendation-${rec.id}`}
                            >
                              <X className="w-5 h-5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {[...friends].sort((a, b) => {
                    const aIsDemo = a.friend.id.startsWith("demo-") ? 0 : 1;
                    const bIsDemo = b.friend.id.startsWith("demo-") ? 0 : 1;
                    return aIsDemo - bIsDemo;
                  }).map(friendship => (
                    <button 
                      type="button"
                      key={friendship.id}
                      onClick={() => onSelectFriend(friendship.friend)}
                      onTouchStart={handleTouchStart}
                      onTouchMove={handleTouchMove}
                      onTouchEnd={handleTouchEnd(() => onSelectFriend(friendship.friend))}
                      className={`
                        group flex items-center justify-between px-2 py-1.5 rounded-lg cursor-pointer transition-all w-full text-left touch-manipulation
                        ${selectedFriendId === friendship.friend.id 
                          ? "bg-purple-50 border border-purple-200 dark:bg-purple-950/30 dark:border-purple-700 shadow-sm" 
                          : "border border-transparent hover:bg-white dark:hover:bg-gray-800/60 hover:shadow-sm"}
                      `}
                      data-testid={`friend-${friendship.friend.id}`}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <Avatar className="w-9 h-9 border-2 border-white shadow-sm">
                          <AvatarImage src={friendship.friend.profileImageUrl || undefined} />
                          <AvatarFallback>{(friendship.friend.username || friendship.friend.firstName || "U")[0].toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="truncate">
                          <div className="text-sm font-medium leading-tight">
                            {friendship.friend.username || `${friendship.friend.firstName || ''} ${friendship.friend.lastName || ''}`.trim() || friendship.friend.email?.split('@')[0]}
                          </div>
                        </div>
                      </div>
                      
                      {friendship.isMuted && (
                        <span className="text-xs text-muted-foreground opacity-50" title="Muted">🔇</span>
                      )}
                    </button>
                  ))}

                  {friends.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground text-sm">
                      No friends yet. <br/>Search above to get started!
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

        </div>
      </ScrollArea>

      {/* Add Friends to Group Dialog */}
      <Dialog open={addingToGroupId !== null} onOpenChange={(open) => !open && setAddingToGroupId(null)}>
        <DialogContent className="sm:max-w-[350px]">
          <DialogHeader>
            <DialogTitle>Add Friends to Group</DialogTitle>
            <DialogDescription>Select friends to add to this group</DialogDescription>
          </DialogHeader>
          <div className="border border-border rounded-lg p-2 bg-muted/30 max-h-64 overflow-y-auto space-y-1">
            {(() => {
              const group = groups.find(g => g.id === addingToGroupId);
              if (friends.length === 0) {
                return <p className="text-sm text-muted-foreground italic py-2 text-center">No friends to add yet</p>;
              }
              return friends.map(f => {
                const isMember = group?.members.some(m => m.id === f.friend.id) ?? false;
                return (
                  <label 
                    key={f.friend.id} 
                    className="flex items-center gap-2 text-sm py-1.5 px-2 rounded cursor-pointer hover:bg-muted/50 text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={isMember}
                      onChange={(e) => {
                        if (!addingToGroupId) return;
                        if (e.target.checked) {
                          addMember({ groupId: addingToGroupId, friendId: f.friend.id });
                        } else {
                          removeMember({ groupId: addingToGroupId, friendId: f.friend.id });
                        }
                      }}
                      className="w-4 h-4 rounded border-border accent-primary"
                      data-testid={`checkbox-add-${f.friend.id}`}
                    />
                    <span>{f.friend.username || f.friend.firstName || f.friend.email}</span>
                  </label>
                );
              });
            })()}
          </div>
          <DialogFooter>
            <Button onClick={() => setAddingToGroupId(null)} data-testid="button-done-adding">Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirmation Dialog */}
      <Dialog open={removingMember !== null} onOpenChange={(open) => !open && setRemovingMember(null)}>
        <DialogContent className="sm:max-w-[350px]">
          <DialogHeader>
            <DialogTitle>Remove from Group?</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove {removingMember?.friendName} from this group?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRemovingMember(null)} data-testid="button-cancel-remove">Cancel</Button>
            <Button 
              variant="destructive" 
              onClick={() => {
                if (removingMember) {
                  removeMember({ groupId: removingMember.groupId, friendId: removingMember.friendId });
                  setRemovingMember(null);
                }
              }}
              data-testid="button-confirm-remove"
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Group Confirmation Dialog */}
      <Dialog open={deletingGroup !== null} onOpenChange={(open) => !open && setDeletingGroup(null)}>
        <DialogContent className="sm:max-w-[350px]">
          <DialogHeader>
            <DialogTitle>Delete Group?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{deletingGroup?.name}"? This can't be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeletingGroup(null)} data-testid="button-cancel-delete-group">Cancel</Button>
            <Button 
              variant="destructive" 
              onClick={() => {
                if (deletingGroup) {
                  deleteGroup(deletingGroup.id);
                  setDeletingGroup(null);
                }
              }}
              data-testid="button-confirm-delete-group"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Introduce Friends — Single-Step Dialog */}
      <Dialog open={introduceDialogOpen} onOpenChange={(open) => { if (!open) { setIntroduceDialogOpen(false); setSelectedForIntro(new Set()); } }}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Handshake className="w-4 h-4 text-purple-500" />
              Introduce Friends
            </DialogTitle>
            <DialogDescription>
              Select the friends you want to introduce to each other. Everyone you pick will be suggested to the others.
            </DialogDescription>
          </DialogHeader>
          <div className="border border-border rounded-lg p-2 bg-muted/30 max-h-64 overflow-y-auto space-y-1">
            {friends.map(f => (
              <label
                key={f.friend.id}
                className="flex items-center gap-2 text-sm py-1.5 px-2 rounded cursor-pointer hover:bg-muted/50"
              >
                <input
                  type="checkbox"
                  checked={selectedForIntro.has(f.friend.id)}
                  onChange={() => toggleIntroSelect(f.friend.id)}
                  className="w-4 h-4 rounded border-border accent-purple-600"
                  data-testid={`checkbox-introduce-${f.friend.id}`}
                />
                <Avatar className="w-6 h-6">
                  <AvatarImage src={f.friend.profileImageUrl || undefined} />
                  <AvatarFallback>{(f.friend.username || f.friend.firstName || "U")[0].toUpperCase()}</AvatarFallback>
                </Avatar>
                <span>{f.friend.username || f.friend.firstName || f.friend.email}</span>
              </label>
            ))}
          </div>
          {selectedForIntro.size === 1 && (
            <p className="text-xs text-muted-foreground text-center">Select at least 2 friends to introduce.</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIntroduceDialogOpen(false)}>Cancel</Button>
            <Button
              disabled={selectedForIntro.size < 2 || isSending}
              onClick={handleIntroduce}
              className="bg-purple-600 hover:bg-purple-700 text-white"
              data-testid="button-introduce-send"
            >
              {isSending ? "Sending..." : `Introduce${selectedForIntro.size >= 2 ? ` (${selectedForIntro.size})` : ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
