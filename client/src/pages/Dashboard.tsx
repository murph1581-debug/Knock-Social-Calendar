import { useState, useEffect, useRef, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { useCalendar } from "@/hooks/use-calendar";
import { useFriends } from "@/hooks/use-friends";
import { useNotifications, useUpcomingFriendsEvents } from "@/hooks/use-notifications";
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
import { ChevronLeft, ChevronRight, LogOut, Calendar as CalendarIcon, Loader2, Menu, Plus, X, ChevronDown, Hand, ArrowLeft, Sun, Moon, Settings, Volume2, VolumeX, Bell, BellOff, RefreshCw, Rows3, Columns2, UserMinus, ShieldAlert } from "lucide-react";
import { parseISO } from "date-fns";
import { addWeeks, subWeeks, addDays, subDays, format, isSameDay, isSameMonth, differenceInCalendarDays } from "date-fns";
import type { CalendarEntryResponse, User } from "@shared/schema";
import { SafetyReportDialog } from "@/components/SafetyReportDialog";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { ProfileImageUpload } from "@/components/ProfileImageUpload";
import { NotificationPermissionPrompt } from "@/components/NotificationPermissionPrompt";
import { FriendKnockboardSheet } from "@/components/FriendKnockboardSheet";
import { setMonth, setYear, getMonth, getYear } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/queryClient";
import { api, buildUrl } from "@shared/routes";
import { Check, Loader2 as Loader2Icon } from "lucide-react";

export default function Dashboard() {
  const { user, logout, updateProfile, isUpdatingProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const { pendingRequests, friends, isLoading: isFriendsLoading, removeFriend, muteFriend, unmuteFriend } = useFriends();
  const { createAvailabilityKnock, isCreatingKnock } = useNotifications();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [displayDate, setDisplayDate] = useState(new Date()); // Separate state for month header display
  const [selectedFriend, setSelectedFriend] = useState<User | undefined>(undefined);
  const [calendarView, setCalendarView] = useState<'day' | '3day' | 'month'>(() => {
    return localStorage.getItem("knockSingleDayView") === "true" ? 'day' : '3day';
  });
  const [previousCalendarView, setPreviousCalendarView] = useState<'day' | '3day'>(() => {
    return localStorage.getItem("knockSingleDayView") === "true" ? 'day' : '3day';
  }); // Track view before switching to month
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Date | undefined>(undefined);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEntryResponse | undefined>(undefined);
  
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [isSafetyReportOpen, setIsSafetyReportOpen] = useState(false);
  const [isProfileSetupOpen, setIsProfileSetupOpen] = useState(false);
  const [profileFirstName, setProfileFirstName] = useState("");
  const [profileLastName, setProfileLastName] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [profileRemindersEnabled, setProfileRemindersEnabled] = useState(true);
  const [profileReminderTime, setProfileReminderTime] = useState("19:30");
  
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isFriendKnockboardOpen, setIsFriendKnockboardOpen] = useState(false);
  const [isMyKnockboardOpen, setIsMyKnockboardOpen] = useState(false);
  
  const [isHangoutDialogOpen, setIsHangoutDialogOpen] = useState(false);
  const [selectedAvailableSlot, setSelectedAvailableSlot] = useState<CalendarEntryResponse | null>(null);
  const [isTodayDialogOpen, setIsTodayDialogOpen] = useState(false);
  const [jumpToTodayNonce, setJumpToTodayNonce] = useState(0);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [isMobileMonthPickerOpen, setIsMobileMonthPickerOpen] = useState(false);
  const [debouncedUsername, setDebouncedUsername] = useState("");
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [pendingEventId, setPendingEventId] = useState<number | null>(null);
  const [pendingEventUserId, setPendingEventUserId] = useState<string | null>(null);
  const [pendingEventType, setPendingEventType] = useState<string | null>(null);
  const [isFriendProfileOpen, setIsFriendProfileOpen] = useState(false);
  const [showDeleteConfirmProfile, setShowDeleteConfirmProfile] = useState(false);
  const [showMuteConfirmProfile, setShowMuteConfirmProfile] = useState(false);
  const [showKnockConfirmProfile, setShowKnockConfirmProfile] = useState(false);
  const [isConfirmUsernameChangeOpen, setIsConfirmUsernameChangeOpen] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  
  const [condensedView, setCondensedView] = useState(() => {
    return localStorage.getItem("knockCondensedView") === "true";
  });
  const toggleCondensedView = () => {
    setCondensedView(prev => {
      const next = !prev;
      localStorage.setItem("knockCondensedView", next.toString());
      return next;
    });
  };

  const [singleDayView, setSingleDayView] = useState(() => {
    return localStorage.getItem("knockSingleDayView") === "true";
  });
  // Select a view from the picker and keep the Single Day View setting in sync
  const selectCalendarView = (view: 'day' | '3day') => {
    setCalendarView(view);
    setPreviousCalendarView(view);
    const isSingle = view === 'day';
    setSingleDayView(isSingle);
    localStorage.setItem("knockSingleDayView", isSingle.toString());
  };
  const toggleSingleDayView = () => {
    setSingleDayView(prev => {
      const next = !prev;
      localStorage.setItem("knockSingleDayView", next.toString());
      const nextView = next ? 'day' : '3day';
      setPreviousCalendarView(nextView);
      setCalendarView(current => (current === 'month' ? current : nextView));
      return next;
    });
  };
  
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
    isFetching, 
    createEntry, 
    updateEntry, 
    deleteEntry, 
    joinEvent,
    respondRsvp,
    leaveEvent,
    inviteFriend,
    isMutating 
  } = useCalendar({ 
    userId: selectedFriend?.id,
    start: subWeeks(currentDate, 1).toISOString(),
    end: addWeeks(currentDate, 2).toISOString(),
  });

  const isOwner = !selectedFriend || selectedFriend.id === user?.id;

  // Close the knockboard sheet whenever the selected friend changes
  useEffect(() => {
    setIsFriendKnockboardOpen(false);
  }, [selectedFriend?.id]);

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
    window.dispatchEvent(new Event("knock-badge-pref-changed"));
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUsername(profileUsername);
    }, 300);
    return () => clearTimeout(timer);
  }, [profileUsername]);

  const RESERVED_USERNAMES = ['admin', 'support', 'knock', 'api', 'help', 'system', 'null', 'undefined'];
  const isUsernameChanged = user?.username !== profileUsername && profileUsername.length > 0;
  const isValidUsernameFormat = (
    /^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(profileUsername) &&
    !/[_-]{2}/.test(profileUsername) &&
    !RESERVED_USERNAMES.includes(profileUsername)
  );
  const isValidUsernameLength = profileUsername.length >= 3 && profileUsername.length <= 20;
  
  const { data: usernameAvailability, isLoading: isCheckingUsername } = useQuery<{ available: boolean }>({
    queryKey: ['/api/profile/check-username', debouncedUsername],
    queryFn: async () => {
      const { authFetch } = await import("@/lib/queryClient");
      const res = await authFetch(`/api/profile/check-username?username=${encodeURIComponent(debouncedUsername)}`);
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
      setProfileRemindersEnabled(user.remindersEnabled ?? true);
      {
        const mins = user.reminderMinutesOfDay ?? 1170;
        const hh = Math.floor(mins / 60).toString().padStart(2, "0");
        const mm = (mins % 60).toString().padStart(2, "0");
        setProfileReminderTime(`${hh}:${mm}`);
      }
      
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
        // Use pendingEventUserId to reliably detect if this is a friend's event
        // (selectedFriend may not be set yet due to state timing)
        const isFriendEvent = pendingEventUserId && pendingEventUserId !== user?.id;
        const endTime = parseISO(foundEvent.endTime as unknown as string);
        const isPast = endTime < new Date();
        // Use pendingEventType if set, otherwise fall back to foundEvent.type
        const entryType = pendingEventType || foundEvent.type;
        const isFriendAvailableSlot = isFriendEvent && entryType === 'available' && !isPast;
        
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
        setPendingEventType(null);
      }
    }
  }, [pendingEventId, pendingEventUserId, entries, user?.id, pendingEventType]);

  // Fallback timeout to clear pending event ID if not found after data loads
  useEffect(() => {
    // Wait for data to load and correct calendar to be displayed
    if (pendingEventId && pendingEventUserId && !isLoading && !isFetching && !isFriendsLoading) {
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
            setPendingEventType(null);
          }
        }, 1500); // Shorter timeout since data is already loaded
        return () => clearTimeout(timeout);
      }
    }
  }, [pendingEventId, pendingEventUserId, isLoading, isFetching, isFriendsLoading, user?.id, selectedFriend]);

  const handleTodayEventClick = (eventId: number, eventDate: Date, eventUserId: string, entryType: string) => {
    // Navigate to the event's date
    setCurrentDate(eventDate);
    // Store the pending event user ID and type for friend resolution
    setPendingEventUserId(eventUserId);
    setPendingEventType(entryType);
    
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

  const handleCreateOrUpdate = (data: any, draftItinerary?: { photoUrl?: string | null; description?: string | null }[]) => {
    const isEventOwner = selectedEvent?.userId === user?.id;
    if (selectedEvent && isEventOwner) {
      updateEntry({ id: selectedEvent.id, ...data }, {
        onSuccess: () => setIsDialogOpen(false)
      });
    } else if (!selectedEvent && isOwner) {
      createEntry(data, {
        onSuccess: async (created: any) => {
          // The event now exists, so any itinerary items staged during creation
          // can be saved against the new event id.
          const newId = Array.isArray(created) ? created[0]?.id : created?.id;
          if (draftItinerary && draftItinerary.length > 0 && newId) {
            try {
              const { apiRequest, queryClient } = await import("@/lib/queryClient");
              const { buildUrl, api } = await import("@shared/routes");
              const url = buildUrl(api.itinerary.create.path, { entryId: newId });
              for (const item of draftItinerary) {
                await apiRequest('POST', url, {
                  photoUrl: item.photoUrl || undefined,
                  description: item.description || undefined,
                });
              }
              queryClient.invalidateQueries({ queryKey: ['/api/calendar', newId, 'itinerary'] });
            } catch {
              toast({
                title: "Itinerary not fully saved",
                description: "Your event was created, but some itinerary items couldn't be saved. You can add them from the event.",
                variant: "destructive",
              });
            }
          }
          setIsDialogOpen(false);
        }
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

  // After joining a friend's shareable event, offer to make it visible to
  // the joiner's own friend circle right away.
  const [joinShareEvent, setJoinShareEvent] = useState<{ id: number; title: string } | null>(null);

  const handleJoin = () => {
    if (selectedEvent) {
      const evt = selectedEvent;
      joinEvent({ id: evt.id, status: "going" }, {
        onSuccess: () => {
          setIsDialogOpen(false);
          if (evt.userId !== user?.id && (evt as any).allowGuestsToShare) {
            setJoinShareEvent({ id: evt.id, title: evt.title });
          }
        }
      });
    }
  };

  const shareWithAllFriends = async () => {
    if (!joinShareEvent) return;
    const evt = joinShareEvent;
    setJoinShareEvent(null);
    try {
      const res = await authFetch(buildUrl(api.calendar.share.path, { id: evt.id }), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allFriends: true }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Sharing failed");
      toast({ title: "Shared!", description: `"${evt.title}" is now visible to all your friends.` });
    } catch (e: any) {
      toast({ title: "Couldn't share event", description: e?.message, variant: "destructive" });
    }
  };

  // Leaving an event: if the user shared it with their friends, ask whether
  // their friends should keep seeing it or lose it too.
  const [leaveChoiceOpen, setLeaveChoiceOpen] = useState(false);

  const handleLeave = async () => {
    if (!selectedEvent) return;
    try {
      const res = await authFetch(buildUrl(api.calendar.shareMine.path, { id: selectedEvent.id }));
      const { shared } = res.ok ? await res.json() : { shared: false };
      if (shared) {
        setLeaveChoiceOpen(true);
        return;
      }
    } catch {
      // If the check fails, fall through to a plain leave
    }
    leaveEvent({ id: selectedEvent.id }, {
      onSuccess: () => setIsDialogOpen(false)
    });
  };

  const confirmLeave = (unshare: boolean) => {
    if (!selectedEvent) return;
    setLeaveChoiceOpen(false);
    leaveEvent({ id: selectedEvent.id, unshare }, {
      onSuccess: () => setIsDialogOpen(false)
    });
  };

  const handleChangeStatus = (status: "going" | "maybe") => {
    if (selectedEvent) {
      const options = { onSuccess: () => setIsDialogOpen(false) };
      if (selectedEvent.isAttendee) {
        respondRsvp({ id: selectedEvent.id, status }, options);
      } else {
        joinEvent({ id: selectedEvent.id, status }, options);
      }
    }
  };

  const handleInvite = (friendId: string) => {
    if (selectedEvent) {
      inviteFriend({ id: selectedEvent.id, friendId });
    }
  };

  const handleSelectFriend = (friend: User) => {
    // Always select the friend (don't toggle off) - one touch goes directly to calendar
    setSelectedFriend(friend);
    setIsMobileSidebarOpen(false);
  };

  const handleMyCalendarClick = () => {
    setSelectedFriend(undefined);
    setIsMobileSidebarOpen(false);
  };

  // Whether today is within the currently visible range (based on the reported center date + view mode)
  const todayInView = useMemo(() => {
    const today = new Date();
    if (calendarView === 'month') return isSameMonth(displayDate, today);
    if (calendarView === 'day') return isSameDay(displayDate, today);
    // '3day' shows 3 days centered on displayDate
    return Math.abs(differenceInCalendarDays(today, displayDate)) <= 1;
  }, [displayDate, calendarView]);

  // Return to own calendar AND jump to the present day
  const handleTakeMeToToday = () => {
    setSelectedFriend(undefined);
    setIsMobileSidebarOpen(false);
    setJumpToTodayNonce((n) => n + 1);
  };

  // Track which friends' events the user has already seen (persisted locally)
  const friendEventsNow = new Date();
  const todayStartStr = format(friendEventsNow, "yyyy-MM-dd'T'00:00:00'Z'");
  const ninetyDaysStr = format(addDays(friendEventsNow, 90), "yyyy-MM-dd'T'23:59:59'Z'");
  const { friendsEvents: upcomingFriendsEvents } = useUpcomingFriendsEvents({
    start: todayStartStr,
    end: ninetyDaysStr,
    enabled: true,
  });

  const [seenFriendEventIds, setSeenFriendEventIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem("knock_seen_friend_events");
      if (saved) return new Set<string>(JSON.parse(saved));
    } catch {}
    return new Set<string>();
  });

  const hasUnseenFriendEvents = useMemo(
    () => upcomingFriendsEvents.some((e) => !seenFriendEventIds.has(String(e.id))),
    [upcomingFriendsEvents, seenFriendEventIds],
  );

  // When the docket opens, mark all current friends' events as seen and prune
  // any stale ids that have dropped out of the 90-day window (keeps storage bounded)
  useEffect(() => {
    if (!isTodayDialogOpen) return;
    const currentIds = upcomingFriendsEvents.map((e) => String(e.id));
    setSeenFriendEventIds((prev) => {
      const unchanged =
        prev.size === currentIds.length && currentIds.every((id) => prev.has(id));
      if (unchanged) return prev;
      try {
        localStorage.setItem("knock_seen_friend_events", JSON.stringify(currentIds));
      } catch {}
      return new Set(currentIds);
    });
  }, [isTodayDialogOpen, upcomingFriendsEvents]);

  const doSaveProfile = () => {
    const [reminderHours, reminderMins] = profileReminderTime.split(":").map(Number);
    const updates: { firstName?: string; lastName?: string; profileImageUrl?: string; username?: string; remindersEnabled?: boolean; reminderMinutesOfDay?: number } = {
      firstName: profileFirstName,
      lastName: profileLastName,
      profileImageUrl: profileImageUrl,
      remindersEnabled: profileRemindersEnabled,
      reminderMinutesOfDay: (Number.isFinite(reminderHours) && Number.isFinite(reminderMins))
        ? reminderHours * 60 + reminderMins
        : undefined,
    };

    if (isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && usernameAvailability?.available) {
      updates.username = profileUsername;
    }

    updateProfile(updates, {
      onSuccess: () => {
        setIsProfileDialogOpen(false);
        toast({
          title: "Profile updated",
          description: "Your changes have been saved.",
        });
      },
      onError: () => {
        toast({
          title: "Save failed",
          description: "Could not save your profile. Please try again.",
          variant: "destructive",
        });
      },
    });
  };

  const handleDeleteAccount = async () => {
    setIsDeletingAccount(true);
    try {
      const { authFetch } = await import("@/lib/queryClient");
      const res = await authFetch("/api/account", { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast({ title: "Account deleted", description: "Your account and all associated data have been permanently deleted." });
      logout();
    } catch {
      toast({ title: "Deletion failed", description: "Could not delete your account. Please try again.", variant: "destructive" });
    } finally {
      setIsDeletingAccount(false);
      setIsDeleteAccountOpen(false);
    }
  };

  const handleSaveProfile = () => {
    // If the username is changing, show a confirmation first
    if (isUsernameChanged && isValidUsernameFormat && isValidUsernameLength && usernameAvailability?.available) {
      setIsConfirmUsernameChangeOpen(true);
      return;
    }
    doSaveProfile();
  };

  const handleAddEvent = () => {
    // No slot: the dialog shows "Start"/"End" prompts instead of pre-filled times
    setSelectedSlot(undefined);
    setSelectedEvent(undefined);
    setIsDialogOpen(true);
  };

  // Lock the document so ONLY the inner calendar grid scrolls. On iOS Safari a
  // 100vh shell is taller than the visible area, which let the page body scroll
  // the fixed header (notifications/settings) out of view. Locking html/body
  // overflow + using 100dvh keeps the header pinned and lets the time grid
  // scroll all the way to the last slot in a single gesture.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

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
    <div className="flex h-screen bg-background overflow-hidden" style={{ height: '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {/* Sidebar: Friends List - Desktop */}
      <div className="w-80 border-r bg-background hidden lg:block shadow-xl z-20">
        <FriendList 
          onSelectFriend={handleSelectFriend}
          selectedFriendId={selectedFriend?.id}
          onMyCalendarClick={handleMyCalendarClick}
          isViewingOwnCalendar={!selectedFriend}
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
              <SheetContent
                side="left"
                className="w-80 p-0 rounded-tr-2xl rounded-br-2xl"
                style={{
                  top: 'calc(env(safe-area-inset-top, 0px) + 4rem)',
                  bottom: 'auto',
                  height: 'calc(100dvh - env(safe-area-inset-top, 0px) - 4rem)',
                }}
              >
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <SheetDescription className="sr-only">Navigation menu and friend list</SheetDescription>
                <FriendList 
                  onSelectFriend={handleSelectFriend}
                  selectedFriendId={selectedFriend?.id}
                  onMyCalendarClick={handleMyCalendarClick}
                  isViewingOwnCalendar={!selectedFriend}
                />
              </SheetContent>
            </Sheet>
            
            {/* Desktop: Take me to today (also returns to own calendar) */}
            {(selectedFriend || !todayInView) && (
              <div className="hidden lg:flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleTakeMeToToday} className="h-8 px-4 text-xs font-medium bg-orange-50 border-orange-200 text-orange-600 hover:bg-orange-100 shrink-0 gap-1" data-testid="button-back-to-me">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {selectedFriend ? "My Knock" : "Today"}
                </Button>
              </div>
            )}
          </div>

          {/* Center section - Month picker (desktop only) */}
          <div className="hidden lg:flex flex-1 justify-center">
            <div className="flex items-center bg-muted rounded-lg p-1">
              <Button variant="ghost" size="icon" onClick={() => { 
                  const increment = calendarView === 'day' ? 1 : calendarView === '3day' ? 3 : 7;
                  const d = subDays(currentDate, increment); 
                  setCurrentDate(d); 
                  setDisplayDate(d); 
                }} className="h-8 w-8" data-testid="button-prev-week">
                <ChevronLeft className="w-5 h-5" />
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
                <PopoverContent className="w-64 p-3 bg-white dark:bg-gray-900 border shadow-lg" align="center">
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
                          onClick={() => { selectCalendarView('day'); setIsMonthPickerOpen(false); }}
                          data-testid="button-view-day"
                        >
                          Day
                        </Button>
                        <Button
                          variant={calendarView === '3day' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { selectCalendarView('3day'); setIsMonthPickerOpen(false); }}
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
              <Button variant="ghost" size="icon" onClick={() => { 
                  const increment = calendarView === 'day' ? 1 : calendarView === '3day' ? 3 : 7;
                  const d = addDays(currentDate, increment); 
                  setCurrentDate(d); 
                  setDisplayDate(d); 
                }} className="h-8 w-8" data-testid="button-next-week">
                <ChevronRight className="w-5 h-5" />
              </Button>
            </div>
          </div>

          {/* Right section - Mobile: spread out evenly, Desktop: user section on right */}
          <div className="flex-1 lg:flex-none flex items-center justify-end gap-1 lg:gap-3 pr-1 lg:pr-0 min-w-0">
            {/* Mobile: Take me to today (also returns to own calendar) */}
            {(selectedFriend || !todayInView) && (
              <Button 
                variant="outline" 
                size="icon" 
                onClick={handleTakeMeToToday} 
                className="lg:hidden h-8 w-8 mr-2 bg-orange-50 border-orange-200 text-orange-600 hover:bg-orange-100 shrink-0" 
                data-testid="button-back-to-me-mobile"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
            )}

            {/* Mobile month picker */}
            <div className="lg:hidden flex items-center bg-muted rounded-lg p-1">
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
                <PopoverContent className="w-64 p-3 bg-white dark:bg-gray-900 border shadow-lg" align="center">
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
                          onClick={() => { selectCalendarView('day'); setIsMobileMonthPickerOpen(false); }}
                          data-testid="button-view-day-mobile"
                        >
                          Day
                        </Button>
                        <Button
                          variant={calendarView === '3day' ? "default" : "outline"}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => { selectCalendarView('3day'); setIsMobileMonthPickerOpen(false); }}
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
              <UnifiedNotifications onOpenEvent={handleTodayEventClick} />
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
                  <div className="px-3 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Rows3 className="w-4 h-4" />
                      <span className="text-sm">Compact Hours</span>
                    </div>
                    <Switch 
                      checked={condensedView} 
                      onCheckedChange={toggleCondensedView}
                      data-testid="switch-compact-view"
                    />
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Columns2 className="w-4 h-4" />
                      <span className="text-sm">Single Day View</span>
                    </div>
                    <Switch 
                      checked={singleDayView} 
                      onCheckedChange={toggleSingleDayView}
                      data-testid="switch-single-day-view"
                    />
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={() => window.location.reload()} 
                    className="cursor-pointer" 
                    data-testid="button-refresh-screen"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh Screen
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={() => setIsSafetyReportOpen(true)} 
                    className="cursor-pointer" 
                    data-testid="button-report-safety"
                  >
                    <ShieldAlert className="w-4 h-4 mr-2" />
                    Report a Safety Concern
                  </DropdownMenuItem>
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
              condensed={condensedView}
              hideNavArrows={isFriendKnockboardOpen || isMyKnockboardOpen}
              onTodayEventsClick={() => setIsTodayDialogOpen(true)}
              jumpToTodayNonce={jumpToTodayNonce}
              hasUnseenFriendEvents={hasUnseenFriendEvents}
            />
          </div>

          {/* Spacer for the fixed bottom bar. Uses the same --knockboard-offset
              variable as the bar itself so the two heights stay exactly in sync
              and the bar never covers the last hour of the calendar. */}
          <div className="flex-shrink-0" style={{ height: 'var(--knockboard-offset)' }} />
        </div>

        {/* Fixed Bottom Bar - Calendar Owner Name */}
        {selectedFriend ? (
          <button 
            onClick={() => setIsFriendKnockboardOpen(true)}
            className={cn(
              "fixed bottom-0 left-0 right-0 lg:left-80 flex items-center justify-center px-4 text-sm font-medium shadow-inner border-t z-20 cursor-pointer hover:bg-purple-200 transition-colors",
              "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
            )}
            style={{ height: 'var(--knockboard-offset)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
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
          <button 
            onClick={() => setIsMyKnockboardOpen(true)}
            className={cn(
              "fixed bottom-0 left-0 right-0 lg:left-80 flex items-center justify-center px-4 text-sm font-medium shadow-inner border-t z-20 cursor-pointer hover:bg-orange-300 dark:hover:bg-orange-900/50 transition-colors",
              "bg-orange-200 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300"
            )}
            style={{ height: 'var(--knockboard-offset)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            data-testid="bar-calendar-owner"
          >
            <span>My Knockboard</span>
          </button>
        )}

        {/* Floating Add Button */}
        {isOwner && (
          <Button
            className="fixed bottom-16 right-6 h-14 w-14 rounded-full shadow-lg z-30"
            size="icon"
            onClick={handleAddEvent}
            data-testid="button-add-event-fab"
          >
            <Plus className="w-6 h-6" />
          </Button>
        )}
      </div>

      {/* My Knockboard Sheet */}
      {user && (
        <FriendKnockboardSheet
          isOpen={isMyKnockboardOpen}
          onClose={() => setIsMyKnockboardOpen(false)}
          friend={user}
          friendDisplayName={user.username || user.firstName || "Me"}
          entries={entries}
          onEventClick={handleEventClick}
          isOwnView
        />
      )}

      {/* Friend Knockboard Sheet */}
      {selectedFriend && (
        <FriendKnockboardSheet
          isOpen={isFriendKnockboardOpen}
          onClose={() => setIsFriendKnockboardOpen(false)}
          friend={selectedFriend}
          friendDisplayName={friendDisplayName}
          entries={entries}
          onEventClick={handleEventClick}
        />
      )}

      {/* Create/Edit Modal */}
      <EventDialog 
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        selectedDate={selectedSlot}
        existingEvent={selectedEvent
          ? (entries?.find((e: CalendarEntryResponse) => e.id === selectedEvent.id) ?? selectedEvent)
          : undefined}
        isOwner={selectedEvent ? selectedEvent.userId === user?.id : isOwner}
        onSubmit={handleCreateOrUpdate}
        onDelete={handleDelete}
        onJoin={handleJoin}
        onLeave={handleLeave}
        onChangeStatus={handleChangeStatus}
        onInvite={handleInvite}
        isProcessing={isMutating}
      />

      {/* Safety Report Dialog */}
      <SafetyReportDialog
        open={isSafetyReportOpen}
        onOpenChange={setIsSafetyReportOpen}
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

      {/* Leave choice: user shared this event — keep it visible for their friends or remove it too? */}
      <Dialog open={leaveChoiceOpen} onOpenChange={setLeaveChoiceOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Leave this event?</DialogTitle>
            <DialogDescription>
              You shared this event with your friends. Should they still be able to see and join it after you leave?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-col gap-2">
            <Button
              className="w-full"
              onClick={() => confirmLeave(false)}
              data-testid="button-leave-keep-share"
            >
              Leave, but keep it visible for my friends
            </Button>
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => confirmLeave(true)}
              data-testid="button-leave-unshare"
            >
              Leave and remove it for my friends
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => setLeaveChoiceOpen(false)}
              data-testid="button-leave-cancel"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Post-join share prompt */}
      <Dialog open={!!joinShareEvent} onOpenChange={(open) => { if (!open) setJoinShareEvent(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>You're going to "{joinShareEvent?.title}"!</DialogTitle>
            <DialogDescription>
              The host left this event open for guests to share. Want it visible to all your friends so they can see it and join too? You can fine-tune who sees it, or invite specific friends, anytime by opening the event.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-col gap-2">
            <Button
              className="w-full"
              onClick={shareWithAllFriends}
              data-testid="button-join-share-all"
            >
              Make it visible to all my friends
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => setJoinShareEvent(null)}
              data-testid="button-join-share-skip"
            >
              Not now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                3–20 characters. Letters, numbers, hyphens, and underscores only.
              </p>
              {isUsernameChanged && profileUsername.length > 0 && (() => {
                const u = profileUsername;
                if (u.length < 3) return <p className="text-xs text-destructive">Must be at least 3 characters</p>;
                if (u.length > 20) return <p className="text-xs text-destructive">Must be at most 20 characters</p>;
                if (/[A-Z]/.test(u)) return <p className="text-xs text-destructive">Lowercase only</p>;
                if (!/^[a-z0-9_-]+$/.test(u)) return <p className="text-xs text-destructive">Only letters, numbers, hyphens, and underscores</p>;
                if (/^[_-]|[_-]$/.test(u)) return <p className="text-xs text-destructive">Cannot start or end with a hyphen or underscore</p>;
                if (/[_-]{2}/.test(u)) return <p className="text-xs text-destructive">No consecutive hyphens or underscores</p>;
                if (RESERVED_USERNAMES.includes(u)) return <p className="text-xs text-destructive">That username is reserved</p>;
                return null;
              })()}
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
            <div className="space-y-3 pt-2 border-t">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="reminders-enabled">Event reminders</Label>
                  <p className="text-xs text-muted-foreground">Get a push the day before your events</p>
                </div>
                <Switch
                  id="reminders-enabled"
                  checked={profileRemindersEnabled}
                  onCheckedChange={setProfileRemindersEnabled}
                  data-testid="switch-reminders-enabled"
                />
              </div>
              {profileRemindersEnabled && (
                <div className="flex items-center justify-between gap-4">
                  <Label htmlFor="reminder-time" className="text-sm text-muted-foreground">Reminder time</Label>
                  <Input
                    id="reminder-time"
                    type="time"
                    value={profileReminderTime}
                    onChange={(e) => setProfileReminderTime(e.target.value)}
                    className="w-32"
                    data-testid="input-reminder-time"
                  />
                </div>
              )}
            </div>
          </div>
          <div className="pt-2 border-t">
            <Button
              variant="ghost"
              className="w-full text-destructive hover:text-destructive hover:bg-destructive/10 text-sm"
              onClick={() => { setIsProfileDialogOpen(false); setIsDeleteAccountOpen(true); }}
              data-testid="button-open-delete-account"
            >
              Delete Account
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsProfileDialogOpen(false)} data-testid="button-cancel-profile">
              Cancel
            </Button>
            <Button
              onClick={handleSaveProfile}
              disabled={
                isUpdatingProfile ||
                (isUsernameChanged && (
                  debouncedUsername !== profileUsername ||
                  isCheckingUsername ||
                  usernameAvailability?.available !== true
                ))
              }
              data-testid="button-save-profile"
            >
              {isUpdatingProfile ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Username Change Confirmation Dialog */}
      <Dialog open={isConfirmUsernameChangeOpen} onOpenChange={setIsConfirmUsernameChangeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change Username?</DialogTitle>
            <DialogDescription>
              You're changing your username from <strong>@{user?.username}</strong> to <strong>@{profileUsername}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2 text-sm text-muted-foreground">
            <p>• All your friends, events, and invites stay exactly the same — only your display name changes.</p>
            <p>• Your old username <strong>@{user?.username}</strong> will become available for anyone else to claim.</p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsConfirmUsernameChangeOpen(false)} data-testid="button-cancel-username-change">
              Cancel
            </Button>
            <Button
              onClick={() => {
                setIsConfirmUsernameChangeOpen(false);
                doSaveProfile();
              }}
              data-testid="button-confirm-username-change"
            >
              Yes, change it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Account Confirmation Dialog */}
      <Dialog open={isDeleteAccountOpen} onOpenChange={setIsDeleteAccountOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Permanently delete your account?</DialogTitle>
            <DialogDescription>
              This action is <strong>permanent and cannot be undone.</strong> Your account and all associated data will be irreversibly removed from our servers.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2 text-sm text-muted-foreground">
            <p>• All your calendar entries, events, and availability slots will be deleted.</p>
            <p>• All your friendships and friend groups will be removed.</p>
            <p>• Your profile, username, and photos will be erased.</p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsDeleteAccountOpen(false)} data-testid="button-cancel-delete-account">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={isDeletingAccount}
              data-testid="button-confirm-delete-account"
            >
              {isDeletingAccount ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Deleting...</> : "Yes, Delete My Account"}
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

      {/* Friend Profile Sheet */}
      {selectedFriend && (
        <Sheet open={isFriendProfileOpen} onOpenChange={(open) => {
          setIsFriendProfileOpen(open);
          if (!open) {
            setShowDeleteConfirmProfile(false);
            setShowMuteConfirmProfile(false);
            setShowKnockConfirmProfile(false);
          }
        }}>
          <SheetContent side="bottom" className="rounded-t-2xl px-6 pb-8 pt-6 max-h-[90vh] overflow-y-auto">
            <SheetTitle className="sr-only">Friend Profile</SheetTitle>
            <SheetDescription className="sr-only">View your friend's profile and manage your friendship.</SheetDescription>

            {/* Inline knock confirmation */}
            {showKnockConfirmProfile ? (
              <div className="space-y-4 py-2">
                <div className="text-center space-y-2">
                  <h3 className="text-lg font-semibold">Knock for Availability?</h3>
                  <p className="text-sm text-muted-foreground">
                    Would you like to send {selectedFriend.username || selectedFriend.firstName || "your friend"} a request to add some available time to their calendar?
                  </p>
                </div>
                <Button
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white gap-2"
                  onClick={() => {
                    createAvailabilityKnock(selectedFriend.id, {
                      onSuccess: () => {
                        toast({
                          title: "Request sent!",
                          description: `${selectedFriend.username || selectedFriend.firstName || "Your friend"} will be notified to add available time.`,
                        });
                        setIsFriendProfileOpen(false);
                      },
                      onError: (error: Error) => {
                        let errorMessage = "Failed to send request";
                        try {
                          const errorText = error.message.split(": ").slice(1).join(": ");
                          const parsed = JSON.parse(errorText);
                          if (parsed.message) errorMessage = parsed.message;
                        } catch { /* use default */ }
                        toast({ title: "Error", description: errorMessage, variant: "destructive" });
                        setShowKnockConfirmProfile(false);
                      },
                    });
                  }}
                  disabled={isCreatingKnock}
                  data-testid="button-confirm-knock-friend-profile"
                >
                  <Hand className="w-4 h-4" />
                  {isCreatingKnock ? "Sending..." : "Yes, Send Request"}
                </Button>
                <Button variant="outline" className="w-full" onClick={() => setShowKnockConfirmProfile(false)} data-testid="button-cancel-knock-friend">
                  Cancel
                </Button>
              </div>
            ) : showDeleteConfirmProfile ? (
              <div className="space-y-4 py-2">
                <div className="text-center space-y-2">
                  <h3 className="text-lg font-semibold">Remove {friendDisplayName}?</h3>
                  <p className="text-sm text-muted-foreground">
                    Are you sure? You will no longer see each other's calendars and they will be removed from your friend groups.
                  </p>
                </div>
                <Button
                  className="w-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => {
                    removeFriend(selectedFriendship!.id);
                    setIsFriendProfileOpen(false);
                    setSelectedFriend(undefined);
                  }}
                  data-testid="button-confirm-delete-friend-profile"
                >
                  Yes, Remove Friend
                </Button>
                <Button variant="outline" className="w-full" onClick={() => setShowDeleteConfirmProfile(false)} data-testid="button-cancel-delete-friend">
                  Cancel
                </Button>
              </div>
            ) : showMuteConfirmProfile ? (
              /* Inline mute confirmation */
              <div className="space-y-4 py-2">
                <div className="text-center space-y-2">
                  <h3 className="text-lg font-semibold">Mute {friendDisplayName}?</h3>
                  <p className="text-sm text-muted-foreground">
                    They won't see events you create, except events where you're both attending or where you specifically invite them. You can unmute anytime.
                  </p>
                </div>
                <Button
                  className="w-full"
                  onClick={() => {
                    if (selectedFriendship) muteFriend(selectedFriendship.id);
                    toast({ title: `${friendDisplayName} muted` });
                    setShowMuteConfirmProfile(false);
                  }}
                  data-testid="button-confirm-mute-friend-profile"
                >
                  Mute Friend
                </Button>
                <Button variant="outline" className="w-full" onClick={() => setShowMuteConfirmProfile(false)} data-testid="button-cancel-mute-friend">
                  Cancel
                </Button>
              </div>
            ) : (
              /* Normal profile view */
              <div className="space-y-4">
                <div className="flex flex-col items-center gap-3">
                  <Avatar className="h-24 w-24 border-2 border-purple-200">
                    <AvatarImage src={selectedFriend.profileImageUrl || undefined} />
                    <AvatarFallback className="text-3xl bg-purple-100 text-purple-700">
                      {friendDisplayName[0].toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="text-center">
                    <h3 className="text-xl font-semibold">{selectedFriend.username || 'No username'}</h3>
                    {(selectedFriend.firstName || selectedFriend.lastName) && (
                      <p className="text-muted-foreground text-sm">
                        {selectedFriend.firstName} {selectedFriend.lastName}
                      </p>
                    )}
                  </div>
                </div>

                {friendsSinceDate && (
                  <div className="text-center py-3 bg-purple-50 dark:bg-purple-900/30 rounded-lg border border-purple-100 dark:border-purple-800">
                    <p className="text-sm text-purple-700 dark:text-purple-300 font-medium">
                      Knock friends since {friendsSinceDate}
                    </p>
                  </div>
                )}

                {/* Knock for Availability */}
                <Button
                  variant="outline"
                  className="w-full gap-2 bg-purple-50 dark:bg-purple-900/30 border-purple-200 dark:border-purple-700 text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50"
                  onClick={() => setShowKnockConfirmProfile(true)}
                  data-testid="button-knock-friend-profile"
                >
                  <Hand className="w-4 h-4" />
                  Knock for Availability
                </Button>

                {/* Mute / Unmute */}
                {selectedFriendship?.isMuted ? (
                  <Button
                    variant="outline"
                    className="w-full gap-2 text-muted-foreground"
                    onClick={() => {
                      if (selectedFriendship) unmuteFriend(selectedFriendship.id);
                      toast({ title: `${friendDisplayName} unmuted` });
                    }}
                    data-testid="button-unmute-friend-profile"
                  >
                    <Volume2 className="w-4 h-4" />
                    Unmute {friendDisplayName}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="w-full gap-2 text-muted-foreground"
                    onClick={() => setShowMuteConfirmProfile(true)}
                    data-testid="button-mute-friend-profile"
                  >
                    <VolumeX className="w-4 h-4" />
                    Mute {friendDisplayName}
                  </Button>
                )}

                {/* Remove Friend */}
                <Button
                  variant="outline"
                  className="w-full gap-2 text-destructive border-destructive/30 hover:bg-destructive/10"
                  onClick={() => setShowDeleteConfirmProfile(true)}
                  data-testid="button-remove-friend-profile"
                >
                  <UserMinus className="w-4 h-4" />
                  Remove Friend
                </Button>

                <Button variant="outline" className="w-full" onClick={() => setIsFriendProfileOpen(false)} data-testid="button-close-friend-profile">
                  Close
                </Button>
              </div>
            )}
          </SheetContent>
        </Sheet>
      )}

      <NotificationPermissionPrompt />
    </div>
  );
}
