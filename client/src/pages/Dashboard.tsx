import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useCalendar } from "@/hooks/use-calendar";
import { useFriends } from "@/hooks/use-friends";
import { CalendarGrid } from "@/components/CalendarGrid";
import { FriendList } from "@/components/FriendList";
import { EventDialog } from "@/components/EventDialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronLeft, ChevronRight, LogOut, Calendar as CalendarIcon, Loader2, Menu, Bell, Plus, Settings, X } from "lucide-react";
import { addWeeks, subWeeks, format } from "date-fns";
import type { CalendarEntryResponse, User } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

export default function Dashboard() {
  const { user, logout, updateProfile, isUpdatingProfile } = useAuth();
  const { toast } = useToast();
  const { pendingRequests } = useFriends();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedFriend, setSelectedFriend] = useState<User | undefined>(undefined);
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Date | undefined>(undefined);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEntryResponse | undefined>(undefined);
  
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [profileFirstName, setProfileFirstName] = useState("");
  const [profileLastName, setProfileLastName] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState("");
  
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const prevPendingCount = useRef<number>(0);
  
  const { 
    entries, 
    isLoading, 
    createEntry, 
    updateEntry, 
    deleteEntry, 
    joinEvent, 
    leaveEvent,
    inviteFriend,
    isMutating 
  } = useCalendar({ 
    userId: selectedFriend?.id,
    start: subWeeks(currentDate, 1).toISOString(),
    end: addWeeks(currentDate, 2).toISOString(),
  });

  const isOwner = !selectedFriend || selectedFriend.id === user?.id;

  useEffect(() => {
    if (pendingRequests.length > prevPendingCount.current && prevPendingCount.current > 0) {
      playKnockSound();
      toast({
        title: "New Friend Request!",
        description: "Someone wants to connect with you.",
      });
    }
    prevPendingCount.current = pendingRequests.length;
  }, [pendingRequests.length]);

  useEffect(() => {
    if (user) {
      setProfileFirstName(user.firstName || "");
      setProfileLastName(user.lastName || "");
      setProfileImageUrl(user.profileImageUrl || "");
    }
  }, [user]);

  const playKnockSound = () => {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    const playKnock = (time: number, frequency: number = 150, duration: number = 0.08) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = frequency;
      oscillator.type = 'sine';
      
      gainNode.gain.setValueAtTime(0.3, time);
      gainNode.gain.exponentialRampToValueAtTime(0.01, time + duration);
      
      oscillator.start(time);
      oscillator.stop(time + duration);
    };

    const now = audioContext.currentTime;
    playKnock(now, 180, 0.06);
    playKnock(now + 0.12, 160, 0.06);
    playKnock(now + 0.5, 180, 0.06);
    playKnock(now + 0.62, 160, 0.06);
  };

  const handleSlotClick = (date: Date) => {
    if (isOwner) {
      setSelectedSlot(date);
      setSelectedEvent(undefined);
      setIsDialogOpen(true);
    }
  };

  const handleEventClick = (entry: CalendarEntryResponse) => {
    setSelectedEvent(entry);
    setSelectedSlot(undefined);
    setIsDialogOpen(true);
  };

  const handleCreateOrUpdate = (data: any) => {
    if (selectedEvent && isOwner) {
      updateEntry({ id: selectedEvent.id, ...data }, {
        onSuccess: () => setIsDialogOpen(false)
      });
    } else if (isOwner) {
      createEntry(data, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  const handleDelete = () => {
    if (selectedEvent && isOwner) {
      if (confirm("Are you sure you want to delete this event?")) {
        deleteEntry(selectedEvent.id, {
          onSuccess: () => setIsDialogOpen(false)
        });
      }
    }
  };

  const handleJoin = () => {
    if (selectedEvent) {
      joinEvent({ id: selectedEvent.id, status: "going" }, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  const handleLeave = () => {
    if (selectedEvent) {
      leaveEvent(selectedEvent.id, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  const handleInvite = (friendId: string) => {
    if (selectedEvent) {
      inviteFriend({ id: selectedEvent.id, friendId });
    }
  };

  const handleSelectFriend = (friend: User) => {
    if (selectedFriend?.id === friend.id) {
      setSelectedFriend(undefined);
    } else {
      setSelectedFriend(friend);
    }
    setIsMobileSidebarOpen(false);
  };

  const handleMyCalendarClick = () => {
    setSelectedFriend(undefined);
    setIsMobileSidebarOpen(false);
  };

  const handleSaveProfile = () => {
    updateProfile({
      firstName: profileFirstName,
      lastName: profileLastName,
      profileImageUrl: profileImageUrl,
    });
    setIsProfileDialogOpen(false);
    toast({
      title: "Profile updated",
      description: "Your profile has been saved successfully.",
    });
  };

  const handleAddEvent = () => {
    setSelectedSlot(new Date());
    setSelectedEvent(undefined);
    setIsDialogOpen(true);
  };

  if (!user) return null;

  const displayName = user.firstName || user.email?.split('@')[0] || 'User';
  const friendDisplayName = selectedFriend 
    ? `${selectedFriend.firstName || selectedFriend.email?.split('@')[0] || 'Friend'}${selectedFriend.lastName ? ` ${selectedFriend.lastName}` : ''}`
    : '';

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar: Friends List - Desktop */}
      <div className="w-80 border-r bg-white hidden lg:block shadow-xl z-20">
        <FriendList 
          onSelectFriend={handleSelectFriend}
          selectedFriendId={selectedFriend?.id}
          onMyCalendarClick={handleMyCalendarClick}
          isViewingOwnCalendar={!selectedFriend}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-gray-50/30">
        {/* Header */}
        <header className="h-16 border-b bg-white flex items-center justify-between px-4 lg:px-6 shadow-sm z-10">
          <div className="flex items-center gap-4">
            {/* Mobile Menu */}
            <Sheet open={isMobileSidebarOpen} onOpenChange={setIsMobileSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden" data-testid="button-mobile-menu">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-80 p-0">
                <FriendList 
                  onSelectFriend={handleSelectFriend}
                  selectedFriendId={selectedFriend?.id}
                  onMyCalendarClick={handleMyCalendarClick}
                  isViewingOwnCalendar={!selectedFriend}
                />
              </SheetContent>
            </Sheet>
            
            <h1 className="text-base lg:text-xl font-bold font-display flex items-center gap-2 flex-wrap">
              {selectedFriend ? (
                <>
                  <span className="text-muted-foreground hidden sm:inline text-sm">Viewing</span>
                  <span className={selectedFriend ? "text-purple-600" : "text-primary"}>
                    {friendDisplayName}'s Calendar
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedFriend(undefined)} className="ml-2 h-6 text-xs border" data-testid="button-back-to-me">
                    Back
                  </Button>
                </>
              ) : (
                <>
                  <CalendarIcon className="w-5 h-5 text-primary lg:hidden" />
                  <span className="hidden sm:inline">My Calendar</span>
                  <span className="sm:hidden">Calendar</span>
                </>
              )}
            </h1>
          </div>

          <div className="flex items-center gap-2 lg:gap-6">
            {/* Date Navigation */}
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <Button variant="ghost" size="icon" onClick={() => setCurrentDate(subWeeks(currentDate, 1))} className="h-8 w-8 hover:bg-white shadow-none" data-testid="button-prev-week">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <div className="px-2 lg:px-4 text-xs lg:text-sm font-medium w-20 lg:w-32 text-center">
                {format(currentDate, "MMM yyyy")}
              </div>
              <Button variant="ghost" size="icon" onClick={() => setCurrentDate(addWeeks(currentDate, 1))} className="h-8 w-8 hover:bg-white shadow-none" data-testid="button-next-week">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            {/* Notifications Badge */}
            {pendingRequests.length > 0 && (
              <div className="relative lg:hidden">
                <Bell className="w-5 h-5 text-muted-foreground" />
                <span className="absolute -top-1 -right-1 bg-primary text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                  {pendingRequests.length}
                </span>
              </div>
            )}

            {/* User Section */}
            <div className="flex items-center gap-2 lg:gap-3 lg:pl-6 lg:border-l">
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-8 w-8"
                onClick={() => setIsProfileDialogOpen(true)}
                data-testid="button-edit-profile"
              >
                <Settings className="w-4 h-4 text-muted-foreground" />
              </Button>
              <Avatar className="h-8 w-8 border border-gray-200 cursor-pointer" onClick={() => setIsProfileDialogOpen(true)}>
                <AvatarImage src={user.profileImageUrl || undefined} />
                <AvatarFallback>{displayName[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="hidden lg:inline text-sm font-medium">{displayName}</span>
              <Button variant="ghost" size="icon" onClick={() => logout()} className="text-muted-foreground hover:text-destructive" data-testid="button-logout">
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </header>

        {/* Calendar View */}
        <div className="flex-1 overflow-hidden relative">
          {isLoading && (
            <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          )}
          
          <CalendarGrid 
            currentDate={currentDate}
            entries={entries}
            onSlotClick={handleSlotClick}
            onEventClick={handleEventClick}
            isOwner={isOwner}
            isFriendCalendar={!!selectedFriend}
          />

          {/* Floating Add Button */}
          {isOwner && (
            <Button
              className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg z-30"
              size="icon"
              onClick={handleAddEvent}
              data-testid="button-add-event-fab"
            >
              <Plus className="w-6 h-6" />
            </Button>
          )}
        </div>
      </div>

      {/* Create/Edit Modal */}
      <EventDialog 
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        selectedDate={selectedSlot}
        existingEvent={selectedEvent}
        isOwner={isOwner}
        onSubmit={handleCreateOrUpdate}
        onDelete={handleDelete}
        onJoin={handleJoin}
        onLeave={handleLeave}
        onInvite={handleInvite}
        isProcessing={isMutating}
      />

      {/* Profile Edit Dialog */}
      <Dialog open={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>Update your name and profile picture.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex flex-col items-center gap-4">
              <Avatar className="h-20 w-20 border-2 border-gray-200">
                <AvatarImage src={profileImageUrl || undefined} />
                <AvatarFallback className="text-2xl">{(profileFirstName || displayName)[0].toUpperCase()}</AvatarFallback>
              </Avatar>
            </div>
            <div className="space-y-2">
              <Label htmlFor="profileImageUrl">Profile Picture URL</Label>
              <Input
                id="profileImageUrl"
                value={profileImageUrl}
                onChange={(e) => setProfileImageUrl(e.target.value)}
                placeholder="https://example.com/your-photo.jpg"
                data-testid="input-profile-image-url"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input
                  id="firstName"
                  value={profileFirstName}
                  onChange={(e) => setProfileFirstName(e.target.value)}
                  placeholder="John"
                  data-testid="input-first-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input
                  id="lastName"
                  value={profileLastName}
                  onChange={(e) => setProfileLastName(e.target.value)}
                  placeholder="Doe"
                  data-testid="input-last-name"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsProfileDialogOpen(false)} data-testid="button-cancel-profile">
              Cancel
            </Button>
            <Button onClick={handleSaveProfile} disabled={isUpdatingProfile} data-testid="button-save-profile">
              {isUpdatingProfile ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
