import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { useCalendar } from "@/hooks/use-calendar";
import { useFriends } from "@/hooks/use-friends";
import { useNotifications } from "@/hooks/use-notifications";
import { CalendarGrid } from "@/components/CalendarGrid";
import { FriendList } from "@/components/FriendList";
import { EventDialog } from "@/components/EventDialog";
import { HangoutRequestDialog } from "@/components/HangoutRequestDialog";
import { UnifiedNotifications } from "@/components/UnifiedNotifications";
import { TodayEventsDialog } from "@/components/TodayEventsDialog";
import { ProfileSetupDialog } from "@/components/ProfileSetupDialog";
import { DeleteEventDialog } from "@/components/DeleteEventDialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, LogOut, Calendar as CalendarIcon, Loader2, Menu, Plus, X, ChevronDown, Hand, ArrowLeft, Sun, Moon, Settings, Volume2, VolumeX, Bell, BellOff } from "lucide-react";
import { parseISO } from "date-fns";
import { addWeeks, subWeeks, format } from "date-fns";
import type { CalendarEntryResponse, User } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { ProfileImageUpload } from "@/components/ProfileImageUpload";
import { NotificationPermissionPrompt } from "@/components/NotificationPermissionPrompt";
import { setMonth, setYear, getMonth, getYear } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2 as Loader2Icon } from "lucide-react";

export default function Dashboard() {
  const { user, logout, updateProfile, isUpdatingProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const { pendingRequests, friends, isLoading: isFriendsLoading } = useFriends();
  const { createAvailabilityKnock, isCreatingKnock } = useNotifications();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [displayDate, setDisplayDate] = useState(new Date()); // Separate state for month header display
  const [selectedFriend, setSelectedFriend] = useState<User | undefined>(undefined);
  const [calendarView, setCalendarView] = useState<'day' | '3day' | 'month'>('3day');
  const [previousCalendarView, setPreviousCalendarView] = useState<'day' | '3day'>('3day'); // Track view before switching to month
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Date | undefined>(undefined);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEntryResponse | undefined>(undefined);
  
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [isProfileSetupOpen, setIsProfileSetupOpen] = useState(false);
  const [profileFirstName, setProfileFirstName] = useState("");
  const [profileLastName, setProfileLastName] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  
  const [isHangoutDialogOpen, setIsHangoutDialogOpen] = useState(false);
  const [selectedAvailableSlot, setSelectedAvailableSlot] = useState<CalendarEntryResponse | null>(null);
  const [isTodayDialogOpen, setIsTodayDialogOpen] = useState(false);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [isMobileMonthPickerOpen, setIsMobileMonthPickerOpen] = useState(false);
  const [debouncedUsername, setDebouncedUsername] = useState("");
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [pendingEventId, setPendingEventId] = useState<number | null>(null);
  const [pendingEventUserId, setPendingEventUserId] = useState<string | null>(null);
  const [isFriendProfileOpen, setIsFriendProfileOpen] = useState(false);
  
  // Notification preferences (stored in localStorage)
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const stored = localStorage.getItem("knockSoundEnabled");
    return stored !== "false"; // Default to true
  });
  const [badgeEnabled, setBadgeEnabled] = useState(() => {
    const stored = localStorage.getItem("knockBadgeEnabled");
    return stored !== "false"; // Default to true
  });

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
      if (soundEnabled) {
        playKnockSound();
      }
      toast({
        title: "New Friend Request!",
        description: "Someone wants to connect with you.",
      });
    }
    prevPendingCount.current = pendingRequests.length;
  }, [pendingRequests.length, soundEnabled]);
  
  // Toggle sound notifications
  const toggleSound = () => {
    const newValue = !soundEnabled;
    setSoundEnabled(newValue);
    localStorage.setItem("knockSoundEnabled", String(newValue));
  };
  
  // Toggle badge notifications
  const toggleBadge = () => {
    const newValue = !badgeEnabled;
    setBadgeEnabled(newValue);
    localStorage.setItem("knockBadgeEnabled", String(newValue));
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUsername(profileUsername);
    }, 300);
    return () => clearTimeout(timer);
  }, [profileUsername]);

  const isUsernameChanged = user?.username !== profileUsername && profileUsername.length > 0;
  const isValidUsernameFormat = /^[a-zA-Z0-9-]+$/.test(profileUsername);
  const isValidUsernameLength = profileUsername.length >= 2 && profileUsername.length <= 20;
  
  const { data: usernameAvailability, isLoading: isCheckingUsername } = useQuery<{ available: boolean }>({
    queryKey: ['/api/profile/check-username', debouncedUsername],
    queryFn: async () => {
      const res = await fetch(`/api/profile/check-username?username=${encodeURIComponent(debouncedUsername)}`, {
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to check username');
      return res.json();
    },
    enabled: isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && debouncedUsername === profileUsername,
  });

  useEffect(() => {
    if (user) {
      setProfileFirstName(user.firstName || "");
      setProfileLastName(user.lastName || "");
      setProfileImageUrl(user.profileImageUrl || "");
      setProfileUsername(user.username || "");
      
      if (!user.username) {
        setIsProfileSetupOpen(true);
      }
    }
  }, [user]);

  // Effect to resolve friend when friends list loads and we have a pending event
  useEffect(() => {
    if (pendingEventUserId && pendingEventUserId !== user?.id && friends.length > 0) {
      const friend = friends.find(f => f.friend.id === pendingEventUserId);
      if (friend && (!selectedFriend || selectedFriend.id !== friend.friend.id)) {
        setSelectedFriend(friend.friend);
      }
    }
  }, [pendingEventUserId, friends, user?.id, selectedFriend]);

  // Effect to select pending event once entries are loaded
  useEffect(() => {
    if (pendingEventId && entries.length > 0) {
      const foundEvent = entries.find((e: CalendarEntryResponse) => e.id === pendingEventId);
      if (foundEvent) {
        // Check if this is an available slot from a friend's calendar (not past)
        // Use same ownership logic as isOwner: viewing friend's calendar means not owner
        const isViewingFriendCalendar = selectedFriend && selectedFriend.id !== user?.id;
        const endTime = parseISO(foundEvent.endTime as unknown as string);
        const isPast = endTime < new Date();
        const isFriendAvailableSlot = isViewingFriendCalendar && foundEvent.type === 'available' && !isPast;
        
        if (isFriendAvailableSlot) {
          // Open the HangoutRequestDialog for friend's available slots
          setSelectedAvailableSlot(foundEvent);
          setIsHangoutDialogOpen(true);
        } else {
          // Open the regular EventDialog for other events
          setSelectedEvent(foundEvent);
          setSelectedSlot(undefined);
          setIsDialogOpen(true);
        }
        setPendingEventId(null);
        setPendingEventUserId(null);
      }
    }
  }, [pendingEventId, entries, user?.id, selectedFriend]);

  // Fallback timeout to clear pending event ID if not found after data loads
  useEffect(() => {
    // Wait for data to load and correct calendar to be displayed
    if (pendingEventId && pendingEventUserId && !isLoading && !isFriendsLoading) {
      // Check if we're viewing the correct calendar
      const isCorrectCalendar = pendingEventUserId === user?.id 
        ? !selectedFriend 
        : selectedFriend?.id === pendingEventUserId;
      
      if (isCorrectCalendar) {
        const timeout = setTimeout(() => {
          if (pendingEventId) {
            toast({
              title: "Event not found",
              description: "The event may have been deleted or is no longer available.",
              variant: "destructive",
            });
            setPendingEventId(null);
            setPendingEventUserId(null);
          }
        }, 1500); // Shorter timeout since data is already loaded
        return () => clearTimeout(timeout);
      }
    }
  }, [pendingEventId, pendingEventUserId, isLoading, isFriendsLoading, user?.id, selectedFriend]);

  const handleTodayEventClick = (eventId: number, eventDate: Date, eventUserId: string) => {
    // Navigate to the event's date
    setCurrentDate(eventDate);
    // Store the pending event user ID for friend resolution
    setPendingEventUserId(eventUserId);
    
    // Determine if we need to view a friend's calendar or our own
    if (eventUserId === user?.id) {
      // It's our own event, view our calendar
      setSelectedFriend(undefined);
    } else {
      // It's a friend's event/availability, try to find the friend now
      const friend = friends.find(f => f.friend.id === eventUserId);
      if (friend) {
        setSelectedFriend(friend.friend);
      }
      // If friends list is not loaded yet, the effect above will handle it
    }
    
    // Set the pending event ID to be selected once entries load
    setPendingEventId(eventId);
  };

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
    // Check if this entry is in the past
    const endTime = parseISO(entry.endTime as unknown as string);
    const isPast = endTime < new Date();
    
    // If clicking on an available slot in a friend's calendar and not past, open hangout request dialog
    if (!isOwner && entry.type === 'available' && !isPast) {
      setSelectedAvailableSlot(entry);
      setIsHangoutDialogOpen(true);
      return;
    }
    
    setSelectedEvent(entry);
    setSelectedSlot(undefined);
    setIsDialogOpen(true);
  };

  const handleCreateOrUpdate = (data: any) => {
    const isEventOwner = selectedEvent?.userId === user?.id;
    if (selectedEvent && isEventOwner) {
      updateEntry({ id: selectedEvent.id, ...data }, {
        onSuccess: () => setIsDialogOpen(false)
      });
    } else if (!selectedEvent && isOwner) {
      createEntry(data, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  const handleDelete = () => {
    if (selectedEvent && selectedEvent.userId === user?.id) {
      setIsDeleteDialogOpen(true);
    }
  };

  const getNumericEventId = (event: any): number => {
    // Use parentEntryId for virtual occurrences
    if (event.parentEntryId && typeof event.parentEntryId === 'number') {
      return event.parentEntryId;
    }
    // If id is already a number, use it
    if (typeof event.id === 'number') {
      return event.id;
    }
    // If id is a string (virtual occurrence format: "123-2026-01-20"), parse the numeric part
    const idStr = String(event.id);
    const numericPart = idStr.split('-')[0];
    return parseInt(numericPart, 10);
  };

  const handleDeleteThis = () => {
    if (!selectedEvent) {
      console.error('handleDeleteThis called but selectedEvent is null');
      toast({ title: "Error", description: "No event selected", variant: "destructive" });
      return;
    }
    const eventId = getNumericEventId(selectedEvent);
    console.log('Deleting event with ID:', eventId, 'Original ID:', selectedEvent.id, 'Event:', selectedEvent);
    if (isNaN(eventId) || eventId <= 0) {
      toast({ title: "Error", description: "Invalid event ID", variant: "destructive" });
      return;
    }
    deleteEntry({ id: eventId, deleteFutureRecurrences: false }, {
      onSuccess: () => {
        console.log('Delete successful');
        setIsDeleteDialogOpen(false);
        setIsDialogOpen(false);
      },
      onError: (error: any) => {
        console.error('Delete failed:', error);
        toast({ title: "Delete Failed", description: error?.message || "Could not delete event", variant: "destructive" });
      }
    });
  };

  const handleDeleteAll = () => {
    if (!selectedEvent) {
      console.error('handleDeleteAll called but selectedEvent is null');
      toast({ title: "Error", description: "No event selected", variant: "destructive" });
      return;
    }
    const eventId = getNumericEventId(selectedEvent);
    console.log('Deleting event (all) with ID:', eventId, 'Original ID:', selectedEvent.id, 'Event:', selectedEvent);
    if (isNaN(eventId) || eventId <= 0) {
      toast({ title: "Error", description: "Invalid event ID", variant: "destructive" });
      return;
    }
    deleteEntry({ id: eventId, deleteFutureRecurrences: true }, {
      onSuccess: () => {
        console.log('Delete all successful');
        setIsDeleteDialogOpen(false);
        setIsDialogOpen(false);
      },
      onError: (error: any) => {
        console.error('Delete all failed:', error);
        toast({ title: "Delete Failed", description: error?.message || "Could not delete event", variant: "destructive" });
      }
    });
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
    const updates: { firstName?: string; lastName?: string; profileImageUrl?: string; username?: string } = {
      firstName: profileFirstName,
      lastName: profileLastName,
      profileImageUrl: profileImageUrl,
    };
    
    if (isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && usernameAvailability?.available) {
      updates.username = profileUsername;
    }
    
    updateProfile(updates);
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

  const displayName = user.username || user.firstName || user.email?.split('@')[0] || 'User';
  const friendDisplayName = selectedFriend 
    ? selectedFriend.username || `${selectedFriend.firstName || selectedFriend.email?.split('@')[0] || 'Friend'}${selectedFriend.lastName ? ` ${selectedFriend.lastName}` : ''}`
    : '';
  
  // Get the friendship date for the selected friend
  const selectedFriendship = selectedFriend 
    ? friends.find(f => f.friend.id === selectedFriend.id)
    : undefined;
  const friendsSinceDate = selectedFriendship?.createdAt 
    ? format(new Date(selectedFriendship.createdAt), "MMMM d, yyyy")
    : undefined;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar: Friends List - Desktop */}
      <div className="w-80 border-r bg-background hidden lg:block shadow-xl z-20">
        <FriendList 
          onSelectFriend={handleSelectFriend}
          selectedFriendId={selectedFriend?.id}
          onMyCalendarClick={handleMyCalendarClick}
          isViewingOwnCalendar={!selectedFriend}
          onTodayEventsClick={() => setIsTodayDialogOpen(true)}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-muted/30">
        {/* Header */}
        <header className="h-16 border-b bg-background flex items-center px-2 lg:px-6 shadow-sm z-10">
          {/* Left section - hamburger only */}
          <div className="flex items-center shrink-0">
            {/* Mobile Menu */}
            <Sheet open={isMobileSidebarOpen} onOpenChange={setIsMobileSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" className="lg:hidden h-12 px-2" data-testid="button-mobile-menu">
                  <Menu className={`stroke-[2.5] ${selectedFriend ? 'text-purple-500' : 'text-orange-500'}`} style={{ width: '36px', height: '24px' }} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-80 p-0">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <SheetDescription className="sr-only">Navigation menu and friend list</SheetDescription>
                <FriendList 
                  onSelectFriend={handleSelectFriend}
                  selectedFriendId={selectedFriend?.id}
                  onMyCalendarClick={handleMyCalendarClick}
                  isViewingOwnCalendar={!selectedFriend}
                  onTodayEventsClick={() => {
                    setIsTodayDialogOpen(true);
                    setIsMobileSidebarOpen(false);
                  }}
                />
              </SheetContent>
            </Sheet>
            
            {/* Desktop: Back button when viewing friend's calendar */}
            {selectedFriend && (
              <div className="hidden lg:flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setSelectedFriend(undefined)} className="h-8 px-4 text-xs font-medium bg-orange-50 border-orange-200 text-orange-600 hover:bg-orange-100 shrink-0" data-testid="button-back-to-me">
                  My Knock
                </Button>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="h-8 px-3 text-xs font-medium bg-purple-50 border-purple-200 text-purple-600 hover:bg-purple-100 shrink-0"
                      data-testid="button-request-availability"
                    >
                      <Hand className="w-4 h-4 mr-1" />
                      Knock
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72 p-4 bg-background border shadow-lg" align="start">
                    <div className="space-y-3">
                      <p className="text-sm font-medium">
                        Let {selectedFriend.username || selectedFriend.firstName || "your friend"} know that you would like them to create some available time.
                      </p>
                      <Button 
                        className="w-full bg-purple-600 hover:bg-purple-700"
                        onClick={() => {
                          createAvailabilityKnock(selectedFriend.id, {
                            onSuccess: () => {
                              toast({
                                title: "Request sent!",
                                description: `${selectedFriend.username || selectedFriend.firstName || "Your friend"} will be notified to add available time.`,
                              });
                            },
                            onError: (error: Error) => {
                              // Parse error message from server response
                              let errorMessage = "Failed to send request";
                              try {
                                const errorText = error.message.split(": ").slice(1).join(": ");
                                const parsed = JSON.parse(errorText);
                                if (parsed.message) {
                                  errorMessage = parsed.message;
                                }
                              } catch {
                                // Use default message if parsing fails
                              }
                              toast({
                                title: "Error",
                                description: errorMessage,
                                variant: "destructive",
                              });
                            },
                          });
                        }}
                        disabled={isCreatingKnock}
                        data-testid="button-send-availability-request"
                      >
                        {isCreatingKnock ? "Sending..." : "Send Request"}
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            )}
          </div>

          {/* Center section - Month picker (desktop only) */}
          <div className="hidden lg:flex flex-1 justify-center">
            <div className={cn(
              "flex items-center bg-muted rounded-lg p-1 border-2",
              selectedFriend ? "border-purple-400" : "border-orange-400"
            )}>
              <Button variant="ghost" size="icon" onClick={() => { const d = subWeeks(currentDate, 1); setCurrentDate(d); setDisplayDate(d); }} className="h-8 w-8 shadow-none" data-testid="button-prev-week">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Popover open={isMonthPickerOpen} onOpenChange={setIsMonthPickerOpen} modal>
                <PopoverTrigger asChild>
                  <button 
                    className="px-4 text-sm font-bold w-36 text-center flex items-center justify-center gap-1 hover-elevate rounded py-1 transition-colors"
                    data-testid="button-month-picker"
                  >
                    {format(displayDate, "MMM yyyy")}
                    <ChevronDown className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3 bg-card border shadow-lg" align="center">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => { const d = setYear(currentDate, getYear(currentDate) - 1); setCurrentDate(d); setDisplayDate(d); }}
                        className="h-7 w-7"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </Button>
                      <span className="font-semibold">{getYear(displayDate)}</span>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => { const d = setYear(currentDate, getYear(currentDate) + 1); setCurrentDate(d); setDisplayDate(d); }}
                        className="h-7 w-7"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((month, idx) => (
                        <Button
                          key={month}
                          variant={getMonth(displayDate) === idx ? "default" : "ghost"}
                          size="sm"
                          className="h-8"
                          onClick={() => {
                            const d = setMonth(currentDate, idx);
                            setCurrentDate(d);
                            setDisplayDate(d);
                            setIsMonthPickerOpen(false);
                          }}
                          data-testid={`button-month-${month.toLowerCase()}`}
                        >
                          {month}
                        </Button>
                      ))}
                    </div>
                    <div className="border-t pt-3">
                      <div className="text-xs text-muted-foreground mb-2 font-medium">View</div>
                      <div className="flex gap-1">
                        <Button
                          variant={calendarView === 'day' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { setCalendarView('day'); setIsMonthPickerOpen(false); }}
                          data-testid="button-view-day"
                        >
                          Day
                        </Button>
                        <Button
                          variant={calendarView === '3day' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { setCalendarView('3day'); setIsMonthPickerOpen(false); }}
                          data-testid="button-view-3day"
                        >
                          3 Day
                        </Button>
                        <Button
                          variant={calendarView === 'month' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { if (calendarView !== 'month') setPreviousCalendarView(calendarView as 'day' | '3day'); setCalendarView('month'); setIsMonthPickerOpen(false); }}
                          data-testid="button-view-month"
                        >
                          Month
                        </Button>
                      </div>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
              <Button variant="ghost" size="icon" onClick={() => { const d = addWeeks(currentDate, 1); setCurrentDate(d); setDisplayDate(d); }} className="h-8 w-8 shadow-none" data-testid="button-next-week">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Right section - Mobile: spread out evenly, Desktop: user section on right */}
          <div className="flex-1 lg:flex-none flex items-center justify-end gap-1 lg:gap-3 pr-1 lg:pr-0 min-w-0">
            {/* Mobile: My Knock button when viewing friend's calendar */}
            {selectedFriend && (
              <Button 
                variant="outline" 
                size="icon" 
                onClick={() => setSelectedFriend(undefined)} 
                className="lg:hidden h-8 w-8 bg-orange-50 border-orange-200 text-orange-600 hover:bg-orange-100 shrink-0" 
                data-testid="button-back-to-me-mobile"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
            )}

            {/* Mobile: Knock button when viewing friend's calendar */}
            {selectedFriend && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button 
                    variant="outline" 
                    size="icon" 
                    className="lg:hidden h-8 w-8 bg-purple-50 border-purple-200 text-purple-600 hover:bg-purple-100 shrink-0"
                    data-testid="button-request-availability-mobile"
                  >
                    <Hand className="w-4 h-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72 p-4 bg-background border shadow-lg" align="center">
                  <div className="space-y-3">
                    <p className="text-sm font-medium">
                      Let {selectedFriend.username || selectedFriend.firstName || "your friend"} know that you would like them to create some available time.
                    </p>
                    <Button 
                      className="w-full bg-purple-600 hover:bg-purple-700"
                      onClick={() => {
                        createAvailabilityKnock(selectedFriend.id, {
                          onSuccess: () => {
                            toast({
                              title: "Request sent!",
                              description: `${selectedFriend.username || selectedFriend.firstName || "Your friend"} will be notified to add available time.`,
                            });
                          },
                          onError: (error: Error) => {
                            let errorMessage = "Failed to send request";
                            try {
                              const errorText = error.message.split(": ").slice(1).join(": ");
                              const parsed = JSON.parse(errorText);
                              if (parsed.message) {
                                errorMessage = parsed.message;
                              }
                            } catch {
                              // Use default message if parsing fails
                            }
                            toast({
                              title: "Error",
                              description: errorMessage,
                              variant: "destructive",
                            });
                          },
                        });
                      }}
                      disabled={isCreatingKnock}
                      data-testid="button-send-availability-request-mobile"
                    >
                      {isCreatingKnock ? "Sending..." : "Send Request"}
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            )}

            {/* Mobile month picker */}
            <div className={cn(
              "lg:hidden flex items-center bg-muted rounded-lg p-1 border-2",
              selectedFriend ? "border-purple-400" : "border-orange-400"
            )}>
              <Popover open={isMobileMonthPickerOpen} onOpenChange={setIsMobileMonthPickerOpen} modal>
                <PopoverTrigger asChild>
                  <button 
                    className="px-2 text-xs font-bold w-24 text-center flex items-center justify-center gap-1 hover-elevate rounded py-1 transition-colors"
                    data-testid="button-month-picker-mobile"
                  >
                    {format(displayDate, "MMM yyyy")}
                    <ChevronDown className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3 bg-card border shadow-lg" align="center">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => { const d = setYear(currentDate, getYear(currentDate) - 1); setCurrentDate(d); setDisplayDate(d); }}
                        className="h-7 w-7"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </Button>
                      <span className="font-semibold">{getYear(displayDate)}</span>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => { const d = setYear(currentDate, getYear(currentDate) + 1); setCurrentDate(d); setDisplayDate(d); }}
                        className="h-7 w-7"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((month, idx) => (
                        <Button
                          key={month}
                          variant={getMonth(displayDate) === idx ? "default" : "ghost"}
                          size="sm"
                          className="h-8"
                          onClick={() => {
                            const d = setMonth(currentDate, idx);
                            setCurrentDate(d);
                            setDisplayDate(d);
                            setIsMobileMonthPickerOpen(false);
                          }}
                          data-testid={`button-month-mobile-${month.toLowerCase()}`}
                        >
                          {month}
                        </Button>
                      ))}
                    </div>
                    <div className="border-t pt-3">
                      <div className="text-xs text-muted-foreground mb-2 font-medium">View</div>
                      <div className="flex gap-1">
                        <Button
                          variant={calendarView === 'day' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { setCalendarView('day'); setIsMobileMonthPickerOpen(false); }}
                          data-testid="button-view-day-mobile"
                        >
                          Day
                        </Button>
                        <Button
                          variant={calendarView === '3day' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { setCalendarView('3day'); setIsMobileMonthPickerOpen(false); }}
                          data-testid="button-view-3day-mobile"
                        >
                          3 Day
                        </Button>
                        <Button
                          variant={calendarView === 'month' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { if (calendarView !== 'month') setPreviousCalendarView(calendarView as 'day' | '3day'); setCalendarView('month'); setIsMobileMonthPickerOpen(false); }}
                          data-testid="button-view-month-mobile"
                        >
                          Month
                        </Button>
                      </div>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Unified Notifications */}
            <div className="mx-2">
              <UnifiedNotifications />
            </div>

            {/* User Section */}
            <div className="flex items-center gap-3 lg:gap-3 lg:pl-6 lg:border-l">
              <Avatar 
                className="h-8 w-8 border border-gray-200 cursor-pointer hover:ring-2 hover:ring-primary/50 transition-all" 
                onClick={() => selectedFriend ? setIsFriendProfileOpen(true) : setIsProfileDialogOpen(true)}
                data-testid="button-edit-profile"
              >
                <AvatarImage src={selectedFriend ? selectedFriend.profileImageUrl || undefined : user.profileImageUrl || undefined} />
                <AvatarFallback>{(selectedFriend ? friendDisplayName : displayName)[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="hidden lg:inline text-sm font-medium">{selectedFriend ? friendDisplayName : displayName}</span>
              <DropdownMenu modal>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="text-muted-foreground h-8 w-8 ml-2" data-testid="button-user-menu">
                    <Settings className="w-5 h-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-white dark:bg-gray-900 border shadow-lg min-w-[200px]">
                  <div className="px-3 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                      <span className="text-sm">Dark Mode</span>
                    </div>
                    <Switch 
                      checked={theme === "dark"} 
                      onCheckedChange={toggleTheme}
                      data-testid="switch-theme"
                    />
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4" />
                      <span className="text-sm">Notification Sounds</span>
                    </div>
                    <Switch 
                      checked={soundEnabled} 
                      onCheckedChange={toggleSound}
                      data-testid="switch-sound"
                    />
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4" />
                      <span className="text-sm">Push Badges</span>
                    </div>
                    <Switch 
                      checked={badgeEnabled} 
                      onCheckedChange={toggleBadge}
                      data-testid="switch-badge"
                    />
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => logout()} className="text-destructive dark:text-red-400 cursor-pointer" data-testid="button-logout">
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Calendar View */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          {isLoading && (
            <div className="absolute inset-0 bg-background/50 backdrop-blur-sm z-50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          )}
          
          <div className="flex-1 overflow-hidden">
            <CalendarGrid 
              currentDate={currentDate}
              entries={entries}
              onSlotClick={handleSlotClick}
              onEventClick={handleEventClick}
              onDateChange={(date) => {
                setCurrentDate(date);
                setDisplayDate(date);
              }}
              onVisibleDateChange={setDisplayDate}
              onMonthDayClick={(day) => {
                setCurrentDate(day);
                setDisplayDate(day);
                setCalendarView(previousCalendarView);
              }}
              isOwner={isOwner}
              isFriendCalendar={!!selectedFriend}
              viewMode={calendarView}
            />
          </div>

          {/* Spacer for fixed bottom bar */}
          <div className="h-10 flex-shrink-0" />
        </div>

        {/* Fixed Bottom Bar - Calendar Owner Name */}
        {selectedFriend ? (
          <button 
            onClick={() => setIsFriendProfileOpen(true)}
            className={cn(
              "fixed bottom-0 left-0 right-0 lg:left-80 h-10 flex items-center justify-center px-4 text-sm font-medium shadow-inner border-t z-20 cursor-pointer hover:bg-purple-200 transition-colors",
              "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
            )}
            data-testid="bar-calendar-owner"
          >
            <div className="flex items-center gap-2">
              <Avatar className="h-6 w-6 border border-white/50">
                <AvatarImage src={selectedFriend.profileImageUrl || undefined} />
                <AvatarFallback className="text-xs">{friendDisplayName[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <span>{friendDisplayName}'s Knockboard</span>
            </div>
          </button>
        ) : (
          <div 
            className={cn(
              "fixed bottom-0 left-0 right-0 lg:left-80 h-10 flex items-center justify-center px-4 text-sm font-medium shadow-inner border-t z-20",
              "bg-orange-200 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300"
            )}
            data-testid="bar-calendar-owner"
          >
            <span>{displayName}'s Knockboard</span>
          </div>
        )}

        {/* Floating Add Button */}
        {isOwner && (
          <Button
            className="fixed bottom-14 right-6 h-14 w-14 rounded-full shadow-lg z-30"
            size="icon"
            onClick={handleAddEvent}
            data-testid="button-add-event-fab"
          >
            <Plus className="w-6 h-6" />
          </Button>
        )}
      </div>

      {/* Create/Edit Modal */}
      <EventDialog 
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        selectedDate={selectedSlot}
        existingEvent={selectedEvent}
        isOwner={selectedEvent ? selectedEvent.userId === user?.id : isOwner}
        onSubmit={handleCreateOrUpdate}
        onDelete={handleDelete}
        onJoin={handleJoin}
        onLeave={handleLeave}
        onInvite={handleInvite}
        isProcessing={isMutating}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteEventDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        isRecurring={selectedEvent?.recurrenceType !== undefined && selectedEvent?.recurrenceType !== "none"}
        onDeleteThis={handleDeleteThis}
        onDeleteAll={handleDeleteAll}
        isProcessing={isMutating}
      />

      {/* Profile Edit Dialog */}
      <Dialog open={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>Update your username, name, and profile picture.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex flex-col items-center gap-4">
              <Avatar className="h-20 w-20 border-2 border-gray-200">
                <AvatarImage src={profileImageUrl?.startsWith('/objects/') ? profileImageUrl : profileImageUrl || undefined} />
                <AvatarFallback className="text-2xl">{(profileUsername || profileFirstName || displayName)[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <ProfileImageUpload 
                currentImageUrl={profileImageUrl}
                onImageUploaded={(url) => setProfileImageUrl(url)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="relative">
                <Input
                  id="username"
                  value={profileUsername}
                  onChange={(e) => setProfileUsername(e.target.value.toLowerCase())}
                  placeholder="your-username"
                  className="pr-10"
                  maxLength={20}
                  data-testid="input-username"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {isCheckingUsername && isUsernameChanged && (
                    <Loader2Icon className="w-4 h-4 animate-spin text-muted-foreground" />
                  )}
                  {!isCheckingUsername && isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && usernameAvailability?.available && (
                    <Check className="w-4 h-4 text-green-500" data-testid="icon-username-available" />
                  )}
                  {!isCheckingUsername && isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && usernameAvailability?.available === false && (
                    <X className="w-4 h-4 text-red-500" data-testid="icon-username-unavailable" />
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                2-20 characters. Letters, numbers, and dashes only.
              </p>
              {isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && !isCheckingUsername && usernameAvailability && (
                <p className={`text-xs ${usernameAvailability.available ? 'text-green-600' : 'text-destructive'}`}>
                  {usernameAvailability.available ? 'Username is available!' : 'Username is not available'}
                </p>
              )}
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

      {/* Hangout Request Dialog */}
      <HangoutRequestDialog
        isOpen={isHangoutDialogOpen}
        onClose={() => {
          setIsHangoutDialogOpen(false);
          setSelectedAvailableSlot(null);
        }}
        availableSlot={selectedAvailableSlot}
      />

      {/* Today's Events Dialog */}
      <TodayEventsDialog
        isOpen={isTodayDialogOpen}
        onClose={() => setIsTodayDialogOpen(false)}
        onEventClick={handleTodayEventClick}
      />

      {/* Profile Setup Dialog - for new users */}
      <ProfileSetupDialog
        isOpen={isProfileSetupOpen}
        onClose={() => setIsProfileSetupOpen(false)}
      />

      {/* Friend Profile View Dialog - view only */}
      <Dialog open={isFriendProfileOpen} onOpenChange={setIsFriendProfileOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Friend Profile</DialogTitle>
            <DialogDescription>View your friend's profile information.</DialogDescription>
          </DialogHeader>
          {selectedFriend && (
            <div className="space-y-4 py-4">
              <div className="flex flex-col items-center gap-4">
                <Avatar className="h-24 w-24 border-2 border-purple-200">
                  <AvatarImage src={selectedFriend.profileImageUrl || undefined} />
                  <AvatarFallback className="text-3xl bg-purple-100 text-purple-700">
                    {friendDisplayName[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="text-center">
                  <h3 className="text-xl font-semibold">{selectedFriend.username || 'No username'}</h3>
                  {(selectedFriend.firstName || selectedFriend.lastName) && (
                    <p className="text-muted-foreground">
                      {selectedFriend.firstName} {selectedFriend.lastName}
                    </p>
                  )}
                </div>
              </div>
              {friendsSinceDate && (
                <div className="text-center py-3 bg-purple-50 rounded-lg border border-purple-100">
                  <p className="text-sm text-purple-700 font-medium">
                    Knock friends since {friendsSinceDate}
                  </p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsFriendProfileOpen(false)} data-testid="button-close-friend-profile">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NotificationPermissionPrompt />
    </div>
  );
}
