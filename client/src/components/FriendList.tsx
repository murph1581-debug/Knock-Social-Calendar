import { useState, useRef } from "react";
import { Search, UserPlus, Check, X, Trash2, Users, Plus, ChevronDown, ChevronRight, Sun, Share2, Copy, ArrowLeft, Heart } from "lucide-react";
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
  const { friends, pendingRequests, searchUsers, sendRequest, respondToRequest, removeFriend } = useFriends();
  const { groups, createGroup, deleteGroup, addMember, removeMember } = useGroups();
  const { recommendations, sendRecommendations, isSending, respondToRecommendation } = useRecommendations();
  const { toast } = useToast();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [isGroupsOpen, setIsGroupsOpen] = useState(true);
  const [isFriendsOpen, setIsFriendsOpen] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());
  const [addingToGroupId, setAddingToGroupId] = useState<number | null>(null);
  const [removingMember, setRemovingMember] = useState<{ groupId: number; friendId: string; friendName: string } | null>(null);

  // Recommend friends — two-step dialog state
  const [recommendDialogOpen, setRecommendDialogOpen] = useState(false);
  const [recommendStep, setRecommendStep] = useState<1 | 2>(1);
  const [selectedToRecommend, setSelectedToRecommend] = useState<Set<string>>(new Set());
  const [selectedShareWith, setSelectedShareWith] = useState<Set<string>>(new Set());

  const toggleRecommendSelect = (id: string, set: Set<string>, setter: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id); else next.add(id);
    setter(next);
  };

  const handleSendRecommendations = () => {
    sendRecommendations(
      { friendIdsToRecommend: Array.from(selectedToRecommend), shareWithIds: Array.from(selectedShareWith) },
      {
        onSuccess: () => {
          setRecommendDialogOpen(false);
          setRecommendStep(1);
          setSelectedToRecommend(new Set());
          setSelectedShareWith(new Set());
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
    <div className="flex flex-col h-full bg-muted/50 border-r">
      {/* Header — My Knockboard nav button */}
      <div className="p-3 border-b bg-background">
        <button
          onClick={onMyCalendarClick}
          className={`flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
            isViewingOwnCalendar
              ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
              : "text-muted-foreground hover:bg-muted"
          }`}
          data-testid="button-my-calendar"
        >
          <ArrowLeft className="w-4 h-4 flex-shrink-0" />
          My Knock Calendar
        </button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-2">

          {/* On the Docket Today — top of list */}
          <Button 
            variant="outline"
            className={`w-full gap-2 justify-start mb-4 ${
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

          {/* Pending Requests */}
          {pendingRequests.length > 0 && (
            <div className="space-y-3 pb-4">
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
          <div className="rounded-xl border bg-background shadow-sm overflow-hidden">
            <Collapsible open={isGroupsOpen} onOpenChange={setIsGroupsOpen}>
              <CollapsibleTrigger asChild>
                <button className="flex items-center gap-2 w-full text-left px-4 py-3 bg-muted/40 border-b hover:bg-muted/60 transition-colors">
                  {isGroupsOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-3 h-3" /> Groups ({groups.length})
                  </h3>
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
                      <div className="flex items-center justify-between w-full p-3">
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

          {/* Friends Section — visually separated from Groups */}
          <div className="rounded-xl border bg-background shadow-sm overflow-hidden">
            <Collapsible open={isFriendsOpen} onOpenChange={setIsFriendsOpen}>
              <CollapsibleTrigger asChild>
                <button className="flex items-center gap-2 w-full text-left px-4 py-3 bg-muted/40 border-b hover:bg-muted/60 transition-colors" data-testid="button-toggle-friends">
                  {isFriendsOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Friends ({friends.length})
                  </h3>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="p-2 space-y-1">
                  {/* Action Buttons Row */}
                  <div className="flex gap-2 mb-2">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button className="flex-1 gap-1.5 justify-center" variant="outline" size="sm" data-testid="button-add-friend">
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
                              <Button size="sm" onClick={() => sendRequest(user.id)} data-testid={`button-add-${user.id}`}>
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

                    {/* Suggest Friends Button */}
                    {friends.length >= 2 && (
                      <Button
                        className="flex-1 gap-1.5 justify-center"
                        variant="outline"
                        size="sm"
                        onClick={() => { setRecommendStep(1); setSelectedToRecommend(new Set()); setSelectedShareWith(new Set()); setRecommendDialogOpen(true); }}
                        data-testid="button-suggest-friends"
                      >
                        <Heart className="w-3.5 h-3.5" /> Suggest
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
                          <div className="flex gap-1 flex-shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-green-600 hover:text-green-700 hover:bg-green-100"
                              onClick={() => respondToRecommendation({ id: rec.id, action: 'accept', recommendedUserId: rec.recommendedUserId })}
                              data-testid={`button-accept-recommendation-${rec.id}`}
                            >
                              <Check className="w-3 h-3" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-muted-foreground hover:text-destructive hover:bg-red-50"
                              onClick={() => respondToRecommendation({ id: rec.id, action: 'decline', recommendedUserId: rec.recommendedUserId })}
                              data-testid={`button-decline-recommendation-${rec.id}`}
                            >
                              <X className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {friends.map(friendship => (
                    <button 
                      type="button"
                      key={friendship.id}
                      onClick={() => onSelectFriend(friendship.friend)}
                      onTouchStart={handleTouchStart}
                      onTouchMove={handleTouchMove}
                      onTouchEnd={handleTouchEnd(() => onSelectFriend(friendship.friend))}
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
              const availableFriends = friends.filter(f => !group?.members.some(m => m.id === f.friend.id));
              if (availableFriends.length === 0) {
                return <p className="text-sm text-muted-foreground italic py-2 text-center">All friends are already in this group</p>;
              }
              return availableFriends.map(f => (
                <label 
                  key={f.friend.id} 
                  className="flex items-center gap-2 text-sm py-1.5 px-2 rounded cursor-pointer hover:bg-muted/50 text-foreground"
                >
                  <input
                    type="checkbox"
                    onChange={(e) => {
                      if (e.target.checked && addingToGroupId) {
                        addMember({ groupId: addingToGroupId, friendId: f.friend.id });
                      }
                    }}
                    className="w-4 h-4 rounded border-border accent-primary"
                    data-testid={`checkbox-add-${f.friend.id}`}
                  />
                  <span>{f.friend.username || f.friend.firstName || f.friend.email}</span>
                </label>
              ));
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

      {/* Recommend Friends — Two-Step Dialog */}
      <Dialog open={recommendDialogOpen} onOpenChange={(open) => { if (!open) { setRecommendDialogOpen(false); setRecommendStep(1); } }}>
        <DialogContent className="sm:max-w-[380px]">
          {recommendStep === 1 ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-purple-500" />
                  Suggest Friends
                </DialogTitle>
                <DialogDescription>
                  Which friends do you want to recommend to others?
                </DialogDescription>
              </DialogHeader>
              <div className="border border-border rounded-lg p-2 bg-muted/30 max-h-60 overflow-y-auto space-y-1">
                {friends.map(f => (
                  <label
                    key={f.friend.id}
                    className="flex items-center gap-2 text-sm py-1.5 px-2 rounded cursor-pointer hover:bg-muted/50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedToRecommend.has(f.friend.id)}
                      onChange={() => toggleRecommendSelect(f.friend.id, selectedToRecommend, setSelectedToRecommend)}
                      className="w-4 h-4 rounded border-border accent-purple-600"
                      data-testid={`checkbox-recommend-${f.friend.id}`}
                    />
                    <Avatar className="w-6 h-6">
                      <AvatarImage src={f.friend.profileImageUrl || undefined} />
                      <AvatarFallback>{(f.friend.username || f.friend.firstName || "U")[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span>{f.friend.username || f.friend.firstName || f.friend.email}</span>
                  </label>
                ))}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setRecommendDialogOpen(false)}>Cancel</Button>
                <Button
                  disabled={selectedToRecommend.size === 0}
                  onClick={() => setRecommendStep(2)}
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                  data-testid="button-recommend-next"
                >
                  Next →
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-purple-500" />
                  Share With
                </DialogTitle>
                <DialogDescription>
                  Who should see these suggestions?
                </DialogDescription>
              </DialogHeader>
              <div className="border border-border rounded-lg p-2 bg-muted/30 max-h-60 overflow-y-auto space-y-1">
                {friends
                  .filter(f => !selectedToRecommend.has(f.friend.id))
                  .map(f => (
                    <label
                      key={f.friend.id}
                      className="flex items-center gap-2 text-sm py-1.5 px-2 rounded cursor-pointer hover:bg-muted/50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedShareWith.has(f.friend.id)}
                        onChange={() => toggleRecommendSelect(f.friend.id, selectedShareWith, setSelectedShareWith)}
                        className="w-4 h-4 rounded border-border accent-purple-600"
                        data-testid={`checkbox-sharewith-${f.friend.id}`}
                      />
                      <Avatar className="w-6 h-6">
                        <AvatarImage src={f.friend.profileImageUrl || undefined} />
                        <AvatarFallback>{(f.friend.username || f.friend.firstName || "U")[0].toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <span>{f.friend.username || f.friend.firstName || f.friend.email}</span>
                    </label>
                  ))}
                {friends.filter(f => !selectedToRecommend.has(f.friend.id)).length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-2 italic">No other friends to share with.</p>
                )}
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setRecommendStep(1)}>← Back</Button>
                <Button
                  disabled={selectedShareWith.size === 0 || isSending}
                  onClick={handleSendRecommendations}
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                  data-testid="button-recommend-send"
                >
                  {isSending ? "Sending..." : "Send Suggestions"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
