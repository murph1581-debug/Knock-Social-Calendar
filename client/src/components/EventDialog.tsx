import { useEffect, useState, useRef, useCallback } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, authFetch } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { eventFormSchema, type EventFormValues } from "@/lib/event-form-schema";
import { format, addHours, addMonths, startOfHour, parseISO } from "date-fns";
import { UserPlus, Users, Repeat, Check, Mail, Clock, MapPin, List, MessageSquare, Send, Bell, Pencil, Trash2, X } from "lucide-react";
import { ItineraryContent, type DraftItineraryItem } from "./ItineraryDialog";
import { EventAudience } from "./EventAudience";
import { ChevronDown, ChevronUp, ChevronRight } from "lucide-react";
import { useItinerary } from "@/hooks/use-itinerary";
import { useEventMessages } from "@/hooks/use-event-messages";
import { useAuth } from "@/hooks/use-auth";
import { DateTimePicker } from "./DateTimePicker";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useGroups } from "@/hooks/use-groups";
import { useFriends } from "@/hooks/use-friends";
import { useToast } from "@/hooks/use-toast";
import type { CalendarEntryResponse, FriendGroupResponse } from "@shared/schema";

type EventDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  selectedDate?: Date;
  existingEvent?: CalendarEntryResponse;
  onSubmit: (data: EventFormValues, draftItinerary?: DraftItineraryItem[]) => void;
  onDelete?: () => void;
  isOwner: boolean;
  onJoin?: () => void;
  onLeave?: () => void;
  onChangeStatus?: (status: "going" | "maybe") => void;
  onInvite?: (friendId: string) => void;
  isProcessing?: boolean;
};

export function EventDialog({ 
  isOpen, 
  onClose, 
  selectedDate, 
  existingEvent, 
  onSubmit, 
  onDelete, 
  isOwner,
  onJoin,
  onLeave,
  onChangeStatus,
  onInvite,
  isProcessing 
}: EventDialogProps) {
  const { groups } = useGroups();
  const { friends } = useFriends();
  const [showGuestsSection, setShowGuestsSection] = useState(false);
  const [guestsTab, setGuestsTab] = useState<"friends" | "groups">("friends");
  // Whether everyone in your friends list can see this event (visibility=all_friends).
  // When false, only friends explicitly in selectedFriendIds (Can see) or
  // invitedFriendIds (Invited) are granted visibility.
  const [allFriendsCanSee, setAllFriendsCanSee] = useState(true);
  // Friends to personally invite (notify). Subset of guests; also unioned into
  // visibleToFriendIds on submit so server can grant visibility.
  const [invitedFriendIds, setInvitedFriendIds] = useState<Set<string>>(new Set());
  const [showAttendeesList, setShowAttendeesList] = useState(false);
  const [endTimeManuallySet, setEndTimeManuallySet] = useState(false);
  const [showItinerary, setShowItinerary] = useState(false);
  // Itinerary items staged locally while creating a brand-new event (no id yet).
  // Saved by the parent once the event is created.
  const [draftItinerary, setDraftItinerary] = useState<DraftItineraryItem[]>([]);
  const [hasUserMadeChanges, setHasUserMadeChanges] = useState(false);
  const [showGroupPickerDialog, setShowGroupPickerDialog] = useState(false);
  const { items: itineraryItems } = useItinerary(existingEvent?.id || null);
  const { toast } = useToast();
  const { user: currentUser } = useAuth();
  // Comments are only readable by the host and attendees — don't fetch otherwise
  const canSeeComments = !!existingEvent && existingEvent.type === 'event' &&
    (existingEvent.userId === currentUser?.id || !!existingEvent.isAttendee);
  const { messages, createMessage, deleteMessage, remindRsvp } = useEventMessages(canSeeComments ? existingEvent!.id : null);
  const [newCommentText, setNewCommentText] = useState("");
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [shareFriendIds, setShareFriendIds] = useState<Set<string>>(new Set());
  const [shareAllFriends, setShareAllFriends] = useState(false);
  const [shareInviteIds, setShareInviteIds] = useState<Set<string>>(new Set());
  const initialValuesRef = useRef<string>("");

  // Keep the comment toggle in sync with the loaded event
  useEffect(() => {
    setCommentsEnabled((existingEvent as any)?.allowAttendeeComments !== false);
  }, [existingEvent?.id, (existingEvent as any)?.allowAttendeeComments]);

  // Host-only: flip attendee commenting on/off, saved immediately
  const toggleCommentsMutation = useMutation({
    mutationFn: async (allow: boolean) => {
      const res = await apiRequest('PUT', `/api/calendar/${existingEvent?.id}`, { allowAttendeeComments: allow });
      return res.json();
    },
    onSuccess: async () => {
      const { queryClient } = await import("@/lib/queryClient");
      queryClient.invalidateQueries({ queryKey: ['/api/calendar'] });
    },
    onError: () => {
      setCommentsEnabled((existingEvent as any)?.allowAttendeeComments !== false);
      toast({ title: "Couldn't update comment settings", variant: "destructive" });
    },
  });

  const submitComment = async () => {
    const content = newCommentText.trim();
    if (!content) return;
    try {
      await createMessage.mutateAsync({ content, notifyAttendees: true });
      setNewCommentText("");
    } catch {
      toast({ title: "Couldn't post comment", variant: "destructive" });
    }
  };

  // Check if this is a past event (end time has passed)
  const isPastEvent = existingEvent 
    ? parseISO(existingEvent.endTime as unknown as string) < new Date() 
    : false;

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      type: "event",
      openToJoin: true, // Default to true since default visibility is all_friends
      allowGuestsToShare: null,
      allowAttendeeComments: true,
      notifyOnJoin: true,
      title: "",
      description: "",
      location: "",
      visibility: "all_friends",
      visibleToGroupId: null,
      visibleToFriendIds: [],
      requiresRsvp: false,
      recurrenceType: "none",
      recurrenceDays: [],
      recurrenceEndDate: null,
    },
  });

  // Local state for values that need to trigger re-renders
  // selectedFriendIds = "Can see" list (visibleToFriendIds when specific_friends)
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [currentType, setCurrentType] = useState("event");
  const [currentRecurrenceType, setCurrentRecurrenceType] = useState("none");

  // Visibility is now derived from the unified Guests state:
  //   - allFriendsCanSee=true  → "all_friends"
  //   - any can-see or invited → "specific_friends" (with union as visibleToFriendIds)
  //   - otherwise              → "only_me"
  const derivedVisibility: "all_friends" | "specific_friends" | "only_me" =
    allFriendsCanSee
      ? "all_friends"
      : (selectedFriendIds.length + invitedFriendIds.size > 0 ? "specific_friends" : "only_me");

  // Aliases for compatibility
  const watchedVisibility = derivedVisibility;
  const watchedType = currentType;
  const watchedStartTime = form.getValues("startTime") || "";
  const watchedEndTime = form.getValues("endTime") || "";
  const watchedRecurrenceType = currentRecurrenceType;

  useEffect(() => {
    if (isOpen) {
      let initialValues: EventFormValues;
      if (existingEvent) {
        // Convert ISO date strings to datetime-local format (yyyy-MM-ddTHH:mm)
        const startDate = new Date(existingEvent.startTime as unknown as string);
        const endDate = new Date(existingEvent.endTime as unknown as string);
        const formattedStart = format(startDate, "yyyy-MM-dd'T'HH:mm");
        const formattedEnd = format(endDate, "yyyy-MM-dd'T'HH:mm");
        
        initialValues = {
          title: existingEvent.title,
          description: existingEvent.description || "",
          location: existingEvent.location || "",
          type: existingEvent.type as any,
          openToJoin: existingEvent.openToJoin || false,
          allowGuestsToShare: (existingEvent as any).allowGuestsToShare || false,
          allowAttendeeComments: (existingEvent as any).allowAttendeeComments !== false,
          notifyOnJoin: (existingEvent as any).notifyOnJoin !== false,
          startTime: formattedStart,
          endTime: formattedEnd,
          visibility: existingEvent.visibility as any || "all_friends",
          visibleToGroupId: existingEvent.visibleToGroupId || null,
          visibleToFriendIds: (existingEvent as any).visibleToFriendIds || [],
          requiresRsvp: (existingEvent as any).requiresRsvp || false,
          recurrenceType: (existingEvent as any).recurrenceType || "none",
          recurrenceDays: (existingEvent as any).recurrenceDays || [],
          recurrenceEndDate: (existingEvent as any).recurrenceEndDate 
            ? format(new Date((existingEvent as any).recurrenceEndDate), "yyyy-MM-dd")
            : null,
        };
        form.reset(initialValues);
      } else {
        // Smart default: round to next hour from current time
        const now = new Date();
        let start: Date;
        if (selectedDate) {
          // If a date is provided, round it to the next hour
          const selectedHour = startOfHour(selectedDate);
          // If the selected time is not exactly on the hour, round up to next hour
          if (selectedDate.getTime() > selectedHour.getTime()) {
            start = addHours(selectedHour, 1);
          } else {
            start = selectedHour;
          }
        } else {
          // No date provided, use next hour from now
          start = addHours(startOfHour(now), 1);
        }
        const end = addHours(start, 1);
        initialValues = {
          title: "",
          description: "",
          location: "",
          type: "event",
          openToJoin: true, // Default to true for events visible to all friends
          allowGuestsToShare: null,
          allowAttendeeComments: true,
          notifyOnJoin: true,
          startTime: format(start, "yyyy-MM-dd'T'HH:mm"),
          endTime: format(end, "yyyy-MM-dd'T'HH:mm"),
          visibility: "all_friends",
          visibleToGroupId: null,
          visibleToFriendIds: [],
          requiresRsvp: false,
          recurrenceType: "none",
          recurrenceDays: [],
          recurrenceEndDate: format(addMonths(start, 3), "yyyy-MM-dd"),
        };
        form.reset(initialValues);
      }
      setHasUserMadeChanges(false);
      setShowGuestsSection(false);
      setEndTimeManuallySet(false);
      setShowItinerary(false);
      setDraftItinerary([]);
      // Sync local state with initial form values
      setCurrentType(initialValues.type);
      setCurrentRecurrenceType(initialValues.recurrenceType || "none");
      // Seed Invited set from existing attendees with status='invited'
      const invitedFromAttendees: string[] = (existingEvent as any)?.attendees
        ?.filter((a: any) => a.status === 'invited')
        .map((a: any) => a.userId) || [];
      setInvitedFriendIds(new Set(invitedFromAttendees));

      // Derive unified Guests state from the legacy visibility model.
      // - all_friends     → master toggle ON, empty can-see list
      // - specific_friends → master OFF, can-see = visibleToFriendIds
      // - specific_group   → master OFF, expand group members into can-see
      // - only_me          → master OFF, empty
      const vis = initialValues.visibility;
      let allCanSee = false;
      let canSeeIds: string[] = [];
      if (vis === "all_friends") {
        allCanSee = true;
      } else if (vis === "specific_friends") {
        canSeeIds = initialValues.visibleToFriendIds || [];
      } else if (vis === "specific_group") {
        const gid = initialValues.visibleToGroupId;
        const grp = gid != null ? groups.find(g => g.id === gid) : undefined;
        canSeeIds = grp ? grp.members.map(m => m.id) : [];
      }
      // Union invited attendees into can-see so they appear in the guest list.
      const mergedCanSee = Array.from(new Set([...canSeeIds, ...invitedFromAttendees]));
      setAllFriendsCanSee(allCanSee);
      setSelectedFriendIds(mergedCanSee);

      // Store initial values for change detection — must match the shape
      // used in the dirty-check effect (includes guest + invited state).
      initialValuesRef.current = JSON.stringify({
        ...initialValues,
        allFriendsCanSee: allCanSee,
        visibleToFriendIds: mergedCanSee,
        invitedFriendIds: [...invitedFromAttendees].sort(),
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedDate, existingEvent]);

  // Rehydrate guest list for legacy specific_group events once `groups`
  // arrives. The main init effect above runs synchronously when the dialog
  // opens, but the groups query may resolve later — without this, a legacy
  // group event opens with an empty guest list and would silently drop its
  // group members on save.
  useEffect(() => {
    if (!isOpen || !existingEvent) return;
    if (existingEvent.visibility !== "specific_group") return;
    if (!existingEvent.visibleToGroupId) return;
    if (groups.length === 0) return;
    const grp = groups.find(g => g.id === existingEvent.visibleToGroupId);
    if (!grp) return;
    const groupMemberIds = grp.members.map(m => m.id);
    setSelectedFriendIds(prev => {
      // Only hydrate if we currently have nothing from this group. Don't
      // clobber whatever the user has been editing.
      const hasAnyGroupMember = groupMemberIds.some(id => prev.includes(id));
      if (hasAnyGroupMember || prev.length > 0) return prev;
      const invitedIds = Array.from(invitedFriendIds);
      const merged = Array.from(new Set([...groupMemberIds, ...invitedIds]));
      // Refresh the dirty-check baseline so this hydration doesn't mark the
      // form as edited.
      if (initialValuesRef.current) {
        try {
          const base = JSON.parse(initialValuesRef.current);
          initialValuesRef.current = JSON.stringify({
            ...base,
            visibleToFriendIds: merged,
          });
        } catch { /* ignore */ }
      }
      return merged;
    });
  }, [isOpen, existingEvent, groups, invitedFriendIds]);


  // Read-only if: viewing someone else's event OR it's a past event
  const isReadOnly = (!isOwner && !!existingEvent) || isPastEvent;

  // Watch all form values to detect changes
  const formValues = form.watch();
  useEffect(() => {
    if (!isOpen || !existingEvent) return;
    // Compare current form values with initial values to detect changes
    const currentValuesStr = JSON.stringify({
      ...formValues,
      allFriendsCanSee,
      visibleToFriendIds: selectedFriendIds,
      invitedFriendIds: Array.from(invitedFriendIds).sort(),
    });
    if (initialValuesRef.current && currentValuesStr !== initialValuesRef.current) {
      setHasUserMadeChanges(true);
    }
  }, [formValues, selectedFriendIds, invitedFriendIds, allFriendsCanSee, isOpen, existingEvent]);

  const handleSubmit = (values: EventFormValues) => {
    if (values.startTime && values.endTime && new Date(values.endTime) <= new Date(values.startTime)) {
      toast({ title: "End time must be after the start time", variant: "destructive" });
      return;
    }
    // Derive visibility from the unified Guests state. Single source of truth.
    const visibility = derivedVisibility;
    // For specific_friends, the visible list is the union of can-see + invited.
    const visibleToFriendIds = visibility === "specific_friends"
      ? Array.from(new Set([...selectedFriendIds, ...Array.from(invitedFriendIds)]))
      : null;
    // Invited friends carry over for any non-private event.
    const inviteFriendIds = visibility === "only_me" ? [] : Array.from(invitedFriendIds);
    const submissionData = {
      ...values,
      title: values.type === "available"
        ? "Available"
        : values.type === "unavailable"
          ? (values.title || "Unavailable")
          : values.title,
      allowGuestsToShare: values.type === "event" ? values.allowGuestsToShare ?? false : false,
      allowAttendeeComments: values.type === "event" ? values.allowAttendeeComments : true,
      startTime: new Date(values.startTime).toISOString(),
      endTime: new Date(values.endTime).toISOString(),
      visibility,
      visibleToGroupId: null, // group selection is no longer exposed in the unified UI
      visibleToFriendIds,
      requiresRsvp: visibility === "specific_friends" && invitedFriendIds.size > 0 ? values.requiresRsvp : false,
      openToJoin: visibility === "only_me" ? false : allFriendsCanSee,
      inviteFriendIds,
      recurrenceType: values.recurrenceType || "none",
      recurrenceDays: values.recurrenceType === "custom" ? values.recurrenceDays : null,
      recurrenceEndDate: values.recurrenceType !== "none" && values.recurrenceEndDate 
        ? new Date(values.recurrenceEndDate).toISOString() 
        : null,
    };
    onSubmit(submissionData, (existingEvent || values.type !== "event") ? undefined : draftItinerary);
  };

  const toggleRecurrenceDay = (day: string) => {
    if (isReadOnly) return;
    const current = form.getValues("recurrenceDays") || [];
    if (current.includes(day)) {
      form.setValue("recurrenceDays", current.filter(d => d !== day));
    } else {
      form.setValue("recurrenceDays", [...current, day]);
    }
  };


  // Guest share — extends visibility of the event to the guest's own friends.
  // Saves the complete new list (replace) and sends any new invites.
  const shareMutation = useMutation({
    mutationFn: async ({ friendIds, inviteIds }: { friendIds: string[]; inviteIds: string[] }) => {
      const res = await apiRequest("POST", `/api/calendar/${existingEvent?.id}/share`, { friendIds, replace: true });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Couldn't share event");
      for (const friendId of inviteIds) {
        const inviteRes = await apiRequest("POST", `/api/calendar/${existingEvent?.id}/invite`, { friendId });
        if (!inviteRes.ok) throw new Error((await inviteRes.json().catch(() => ({}))).message || "Couldn't send an invite");
      }
    },
    onSuccess: async () => {
      toast({ title: "Sharing updated!" });
      setShowShareDialog(false);
      const { queryClient } = await import("@/lib/queryClient");
      queryClient.invalidateQueries({ queryKey: ['/api/calendar'] });
    },
    onError: async (err: any) => {
      toast({ title: "Couldn't update sharing", description: err?.message, variant: "destructive" });
      // The share may have been saved before an invite failed — refetch so the
      // UI reflects what actually went through.
      const { queryClient } = await import("@/lib/queryClient");
      queryClient.invalidateQueries({ queryKey: ['/api/calendar'] });
    },
  });

  // Current share state, loaded when the guest opens the event
  const { data: myShare } = useQuery<{ shared: boolean; friendIds: string[] }>({
    queryKey: ['/api/calendar', existingEvent?.id, 'share-mine'],
    queryFn: async () => {
      const res = await authFetch(`/api/calendar/${existingEvent!.id}/share/mine`);
      if (!res.ok) throw new Error("Failed to load share state");
      return res.json();
    },
    enabled: !!existingEvent && existingEvent.type === 'event' && !isOwner &&
      (existingEvent as any).allowGuestsToShare === true,
  });

  const openShareDialog = () => {
    const myFriendIds = friends.map(f => f?.friend?.id).filter(Boolean) as string[];
    const current = (myShare?.friendIds || []).filter(id => myFriendIds.includes(id));
    setShareFriendIds(new Set(current));
    setShareAllFriends(myFriendIds.length > 0 && current.length === myFriendIds.length);
    setShareInviteIds(new Set());
    setShowShareDialog(true);
  };

  const attendeeUserIds = existingEvent?.attendees?.map(a => a.userId) || [];
  const uninvitedFriends = friends.filter(f => !attendeeUserIds.includes(f.friend.id));
  // Everyone who was sent an invite: the checkbox-invited set plus any attendee
  // who already responded (going/maybe/declined) — they were necessarily invited.
  const invitedCount = new Set([...Array.from(invitedFriendIds), ...attendeeUserIds]).size;
  // Friends eligible for the "personally invite" picker: anyone except those
  // who have already responded (going/maybe/declined). Already-invited friends
  // stay in the list so the host can un-invite them.

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        className="sm:max-w-[550px] top-[calc(env(safe-area-inset-top,0px)+1rem)] translate-y-0 sm:top-[50%] sm:translate-y-[-50%] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-2rem)] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          {existingEvent && !isOwner && (
            <div className="text-sm font-bold text-muted-foreground mb-1">
              {`${existingEvent.host?.username || existingEvent.host?.firstName || 'Friend'}'s Event`}
            </div>
          )}
          <DialogTitle className={!existingEvent ? "sr-only" : undefined}>
            {!isOwner && existingEvent 
              ? existingEvent.title 
              : existingEvent 
                ? "Edit Your Event" 
                : "New Calendar Entry"}
          </DialogTitle>
          <DialogDescription className={isOwner && existingEvent ? "sr-only" : undefined}>
             {!isOwner && existingEvent 
               ? `Hosted by ${existingEvent.host?.username || existingEvent.host?.firstName || 'Friend'}`
               : "Set your availability or plan an event."}
          </DialogDescription>
          {/* Show if viewer is also invited/attending this event */}
          {!isOwner && existingEvent && existingEvent.isAttendee && (
            <div className="mt-2 p-2 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
                {existingEvent.viewerAttendanceStatus === 'going' || existingEvent.viewerAttendanceStatus === 'maybe'
                  ? "You are also attending this event"
                  : "You are also invited to this event"}
              </p>
            </div>
          )}
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            {/* Event / Set Availability segmented tabs — clean Google-Calendar style */}
            {isOwner && !existingEvent && (
              <div className="flex gap-1 p-1 rounded-lg bg-muted">
                <button
                  type="button"
                  onClick={() => {
                    form.setValue("type", "event");
                    form.setValue("title", "");
                    form.setValue("openToJoin", true);
                    setCurrentType("event");
                  }}
                  className={cn(
                    "flex-1 py-2 rounded-md text-sm font-medium transition-all",
                    watchedType === "event"
                      ? "bg-background shadow-sm text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  data-testid="tab-type-event"
                  aria-pressed={watchedType === "event"}
                >
                  Event
                </button>
                <button
                  type="button"
                  onClick={() => {
                    form.setValue("type", "available");
                    form.setValue("title", "Available");
                    form.setValue("openToJoin", true);
                    setCurrentType("available");
                  }}
                  className={cn(
                    "flex-1 py-2 rounded-md text-sm font-medium transition-all",
                    watchedType === "available"
                      ? "bg-background shadow-sm text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  data-testid="tab-type-available"
                  aria-pressed={watchedType === "available"}
                >
                  Set Availability
                </button>
                <button
                  type="button"
                  onClick={() => {
                    form.setValue("type", "unavailable");
                    form.setValue("title", "Unavailable");
                    form.setValue("openToJoin", false);
                    setCurrentType("unavailable");
                  }}
                  className={cn(
                    "flex-1 py-2 rounded-md text-sm font-medium transition-all",
                    watchedType === "unavailable"
                      ? "bg-background shadow-sm text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  data-testid="tab-type-unavailable"
                  aria-pressed={watchedType === "unavailable"}
                >
                  Block Out
                </button>
              </div>
            )}

            {/* Block Out explainer */}
            {watchedType === "unavailable" && isOwner && (
              <p className="text-xs text-muted-foreground -mt-2 px-1" data-testid="text-blockout-explainer">
                Friends will only see this time as "Unavailable" — the title and details stay private to you.
              </p>
            )}

            {/* Show title field only for non-available types */}
            {watchedType !== "available" && (
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        placeholder="Name of event"
                        {...field}
                        disabled={isReadOnly}
                        autoFocus={false}
                        data-testid="input-event-title"
                        className={cn(
                          "h-12",
                          isOwner
                            ? "bg-white dark:bg-background border-green-400 dark:border-green-800 focus-visible:ring-green-400 placeholder:text-green-700/40 dark:placeholder:text-green-300/40"
                            : "bg-white dark:bg-background border-purple-400 dark:border-purple-800 focus-visible:ring-purple-400 placeholder:text-purple-700/40 dark:placeholder:text-purple-300/40"
                        )}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Time section - editable for owner, read-only display for non-owner */}
            {isReadOnly && existingEvent ? (
              <div className="space-y-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border">
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  <span className="font-medium">
                    {(() => {
                      try {
                        const start = new Date(existingEvent.startTime as unknown as string);
                        const end = new Date(existingEvent.endTime as unknown as string);
                        return `${format(start, "EEEE, MMMM d, yyyy")}`;
                      } catch {
                        return "Date unavailable";
                      }
                    })()}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="ml-6">
                    {(() => {
                      try {
                        const start = new Date(existingEvent.startTime as unknown as string);
                        const end = new Date(existingEvent.endTime as unknown as string);
                        return `${format(start, "h:mm a")} - ${format(end, "h:mm a")}`;
                      } catch {
                        return "Time unavailable";
                      }
                    })()}
                  </span>
                </div>
                {existingEvent.location && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="w-4 h-4" />
                    <span>{existingEvent.location}</span>
                  </div>
                )}
                {existingEvent.description && (
                  <p className="text-sm text-muted-foreground mt-2">{existingEvent.description}</p>
                )}


                {/* ===== SHARE WITH MY FRIENDS — guest extends visibility ===== */}
                {existingEvent.type === 'event' && !isOwner && (existingEvent as any).allowGuestsToShare &&
                  (existingEvent.viewerAttendanceStatus === 'going' || existingEvent.viewerAttendanceStatus === 'maybe') && (
                  <div className="mt-3 rounded-lg border border-purple-200 dark:border-purple-900 bg-purple-50 dark:bg-purple-950/30 p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Send className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                      <p className="text-xs text-purple-900 dark:text-purple-200 leading-snug">
                        {(myShare?.friendIds?.length ?? 0) === 0
                          ? "Your friends can't see this event yet. Choose who can see it or invite them."
                          : myShare!.friendIds.length === friends.length && friends.length > 0
                            ? "All your friends can see this event. Edit who can see it or send invites."
                            : `${myShare!.friendIds.length} of your friends can see this event. Edit who can see it or send invites.`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={openShareDialog}
                      data-testid="button-share-event"
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1" />
                      Edit
                    </Button>
                    <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
                      <DialogContent
                        className="z-[70] sm:max-w-[440px] max-h-[85vh] overflow-hidden flex flex-col"
                        onOpenAutoFocus={(e) => e.preventDefault()}
                      >
                        <DialogHeader>
                          <DialogTitle className="flex items-center gap-2">
                            <Users className="w-5 h-5 text-muted-foreground" />
                            Share with my friends
                          </DialogTitle>
                          <DialogDescription>
                            The host allows guests to share. Friends who can see this event can find it and join; invited friends are also asked to RSVP.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="flex items-center justify-between gap-2 p-2 rounded-md border">
                          <div className="text-sm font-medium leading-tight min-w-0">Visible to all my friends</div>
                          <Switch
                            checked={shareAllFriends}
                            onCheckedChange={(checked) => {
                              setShareAllFriends(checked);
                              if (checked) setShareFriendIds(new Set(friends.map(f => f?.friend?.id).filter(Boolean) as string[]));
                            }}
                            data-testid="switch-share-all-friends"
                          />
                        </div>
                        {friends.length > 0 && (
                          <div className="flex items-center gap-2 px-2 text-[11px] font-medium text-muted-foreground">
                            <div className="flex-1" />
                            <div className="w-16 text-center">Can see</div>
                            <div className="w-16 text-center">Invite</div>
                          </div>
                        )}
                        <div className="flex-1 max-h-[40vh] overflow-y-auto space-y-1" style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}>
                          {friends.length === 0 ? (
                            <p className="text-sm text-muted-foreground italic py-4 text-center">No friends to share with yet</p>
                          ) : (
                            friends.map(f => {
                              if (!f?.friend?.id) return null;
                              const friendId = f.friend.id;
                              const name = f.friend.firstName
                                || (f.friend.username ? `@${f.friend.username}` : null)
                                || f.friend.email
                                || "Friend";
                              const isEventHost = existingEvent?.userId === friendId;
                              const attendee = existingEvent?.attendees?.find((a: any) => a.userId === friendId);
                              const hasResponded = attendee && attendee.status !== 'invited';
                              const alreadyInvited = attendee?.status === 'invited';
                              const isInvitedNow = shareInviteIds.has(friendId);
                              const canSee = shareAllFriends || shareFriendIds.has(friendId) || isInvitedNow;
                              return (
                                <div
                                  key={friendId}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50"
                                  data-testid={`share-friend-${friendId}`}
                                >
                                  <Avatar className="w-7 h-7 shrink-0">
                                    <AvatarImage src={f.friend.profileImageUrl || undefined} />
                                    <AvatarFallback className="text-[10px]">{name[0]?.toUpperCase() || "?"}</AvatarFallback>
                                  </Avatar>
                                  <span className="flex-1 min-w-0 text-sm font-medium truncate">{name}</span>
                                  {isEventHost ? (
                                    <Badge variant="outline" className="text-[10px] h-5 w-[136px] justify-center">
                                      Host
                                    </Badge>
                                  ) : hasResponded || alreadyInvited ? (
                                    <Badge variant="outline" className="text-[10px] h-5 capitalize w-[136px] justify-center">
                                      {attendee!.status === 'going' ? 'Going' : attendee!.status === 'maybe' ? 'Maybe' : attendee!.status === 'declined' ? 'Declined' : 'Invited'}
                                    </Badge>
                                  ) : (
                                    <>
                                      <div className="w-16 flex justify-center">
                                        <Checkbox
                                          checked={canSee}
                                          disabled={shareAllFriends || isInvitedNow}
                                          onCheckedChange={(c) => {
                                            setShareFriendIds(prev => {
                                              const next = new Set(prev);
                                              if (c) next.add(friendId); else next.delete(friendId);
                                              return next;
                                            });
                                          }}
                                          data-testid={`checkbox-share-${friendId}`}
                                          aria-label={`${name} can see this event`}
                                        />
                                      </div>
                                      <div className="w-16 flex justify-center">
                                        <Checkbox
                                          checked={isInvitedNow}
                                          onCheckedChange={(c) => {
                                            setShareInviteIds(prev => {
                                              const next = new Set(prev);
                                              if (c) next.add(friendId); else next.delete(friendId);
                                              return next;
                                            });
                                          }}
                                          data-testid={`checkbox-share-invite-${friendId}`}
                                          aria-label={`Invite ${name}`}
                                        />
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                        <DialogFooter className="gap-2 sm:gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowShareDialog(false)}
                            data-testid="button-share-cancel"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              const allIds = friends.map(fr => fr?.friend?.id).filter(Boolean) as string[];
                              const canSeeIds = shareAllFriends ? allIds : Array.from(shareFriendIds);
                              const friendIds = Array.from(new Set([...canSeeIds, ...Array.from(shareInviteIds)]));
                              shareMutation.mutate({ friendIds, inviteIds: Array.from(shareInviteIds) });
                            }}
                            disabled={shareMutation.isPending}
                            data-testid="button-share-confirm"
                          >
                            {shareMutation.isPending ? "Saving..." : "Save"}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                )}
              </div>
            ) : (
              <DateTimePicker
                startValue={watchedStartTime}
                endValue={watchedEndTime}
                onStartChange={(value) => {
                  form.setValue("startTime", value);
                  if (!endTimeManuallySet && value) {
                    const newStartTime = new Date(value);
                    const newEndTime = addHours(newStartTime, 1);
                    form.setValue("endTime", format(newEndTime, "yyyy-MM-dd'T'HH:mm"));
                  }
                }}
                onEndChange={(value) => {
                  form.setValue("endTime", value);
                  setEndTimeManuallySet(true);
                }}
                disabled={isReadOnly}
                showValuesImmediately={!!existingEvent || !!selectedDate}
              />
            )}

            {isOwner && (
              <>
                {/* Repeat (left) + Guests can share (right) on one compact row */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 items-start gap-3">
                    <FormField
                      control={form.control}
                      name="recurrenceType"
                      render={({ field }) => (
                        <FormItem>
                          <Select onValueChange={(value) => { field.onChange(value); setCurrentRecurrenceType(value); }} value={field.value || "none"} disabled={isReadOnly}>
                            <FormControl>
                              <SelectTrigger aria-label="Repeat event" data-testid="select-recurrence" className="w-full bg-background text-foreground border rounded-lg h-24 flex-col justify-center gap-2 px-1.5 py-2 text-xs min-[400px]:text-sm [&>svg]:h-11 [&>svg]:py-3">
                                <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                                  <Repeat className="hidden min-[400px]:block w-4 h-4 text-muted-foreground shrink-0" />
                                  <SelectValue placeholder="Does not repeat" />
                                </div>
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="bg-white dark:bg-gray-900 border shadow-lg">
                              <SelectItem value="none">Does not repeat</SelectItem>
                              <SelectItem value="daily">Every day</SelectItem>
                              <SelectItem value="weekly">Every week</SelectItem>
                              <SelectItem value="biweekly">Every 2 weeks</SelectItem>
                              <SelectItem value="monthly">Every month</SelectItem>
                              <SelectItem value="custom">Custom days</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )}
                    />
                    {watchedType === "event" && (
                      <FormField
                        control={form.control}
                        name="allowGuestsToShare"
                        render={({ field }) => (
                          <FormItem className="space-y-0">
                            <div className="flex h-24 flex-col items-center justify-center gap-2 rounded-lg border px-1.5 py-2">
                              <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                                <Send className="hidden min-[400px]:block w-4 h-4 text-purple-600 shrink-0" />
                                <FormLabel className="text-xs min-[400px]:text-sm font-normal">Guests can share</FormLabel>
                              </div>
                              <FormControl>
                                <div role="radiogroup" aria-label="Guests can share" aria-required="true" className="flex items-center justify-center gap-3">
                                  {[true, false].map(value => (
                                    <label key={String(value)} className={cn("flex min-h-11 cursor-pointer items-center gap-1.5 text-sm", isReadOnly && "cursor-not-allowed opacity-50")}>
                                      <input
                                        type="radio"
                                        name={field.name}
                                        value={String(value)}
                                        checked={field.value === value}
                                        onChange={() => field.onChange(value)}
                                        onBlur={field.onBlur}
                                        ref={value ? field.ref : undefined}
                                        disabled={isReadOnly}
                                        className="peer sr-only"
                                        data-testid={`radio-guests-share-${value ? "yes" : "no"}`}
                                      />
                                      <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center rounded-sm border border-input bg-background peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2">
                                        {field.value === value && <Check className="h-3 w-3 text-primary-foreground" />}
                                      </span>
                                      {value ? "Yes" : "No"}
                                    </label>
                                  ))}
                                </div>
                              </FormControl>
                            </div>
                            <FormMessage className="pt-2" />
                          </FormItem>
                        )}
                      />
                    )}
                  </div>
                  {!existingEvent && watchedType === "event" && (
                    <FormField
                      control={form.control}
                      name="allowAttendeeComments"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between gap-2 rounded-lg border px-3 py-1.5 space-y-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <MessageSquare className="w-4 h-4 text-muted-foreground shrink-0" />
                            <FormLabel className="text-sm font-normal leading-tight cursor-pointer">Guests can comment</FormLabel>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              disabled={isReadOnly}
                              data-testid="switch-allow-comments-create"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  )}
                  {watchedRecurrenceType === "custom" && (
                    <div className="flex flex-wrap gap-1">
                      {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(day => {
                        const isSelected = (form.getValues("recurrenceDays") || []).includes(day);
                        return (
                          <Button
                            key={day}
                            type="button"
                            variant={isSelected ? "default" : "outline"}
                            size="sm"
                            className="text-xs capitalize"
                            onClick={() => toggleRecurrenceDay(day)}
                            disabled={isReadOnly}
                            data-testid={`recurrence-day-${day}`}
                          >
                            {day.slice(0, 3)}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                  {watchedRecurrenceType && watchedRecurrenceType !== "none" && (
                    <FormField
                      control={form.control}
                      name="recurrenceEndDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Until</FormLabel>
                          <FormControl>
                            <Input 
                              type="date" 
                              {...field}
                              value={field.value || ""}
                              disabled={isReadOnly}
                              data-testid="input-recurrence-end"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                {/* ===== GUESTS — unified Who-can-see + Personally-invite ===== */}
                {watchedType !== "unavailable" && (
                <div className="rounded-lg border border-purple-200 dark:border-purple-900 bg-purple-50 dark:bg-purple-950/30 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowGuestsSection(v => !v)}
                    className="w-full flex items-center justify-between p-3 hover-elevate"
                    data-testid="button-toggle-guests"
                    style={{ touchAction: "manipulation" }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Users className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                      <span className="text-sm font-semibold text-purple-900 dark:text-purple-200">Guests</span>
                      <span className="text-xs text-purple-700/80 dark:text-purple-400/80 truncate">
                        {allFriendsCanSee
                          ? `All friends can see${invitedCount > 0 ? ` · ${invitedCount} invited` : ""}`
                          : (selectedFriendIds.length + invitedCount === 0
                              ? "Only me"
                              : `${selectedFriendIds.length} can see · ${invitedCount} invited`)}
                      </span>
                    </div>
                    {showGuestsSection
                      ? <ChevronUp className="w-4 h-4 shrink-0" />
                      : <ChevronDown className="w-4 h-4 shrink-0" />}
                  </button>

                  {showGuestsSection && (
                    <div className="border-t bg-background p-3 space-y-3">
                      {/* Master toggle (left) + join notifications (right) */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex items-center justify-between gap-2 p-2 rounded-md border">
                          <div className="text-sm font-medium leading-tight min-w-0">Visible to all friends</div>
                          <Switch
                            checked={allFriendsCanSee}
                            disabled={isReadOnly}
                            onCheckedChange={(checked) => {
                              setAllFriendsCanSee(checked);
                              if (checked) {
                                // Switching to All Friends clears the per-friend
                                // "Can see" list (invites preserved).
                                setSelectedFriendIds([]);
                                if (watchedType !== "available") form.setValue("openToJoin", true);
                              }
                              setHasUserMadeChanges(true);
                            }}
                            data-testid="switch-all-friends-can-see"
                          />
                        </div>
                        <FormField
                          control={form.control}
                          name="notifyOnJoin"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between gap-2 p-2 rounded-md border space-y-0">
                              <FormLabel className="text-sm font-medium leading-tight min-w-0 cursor-pointer font-normal">Notify me when friends join</FormLabel>
                              <FormControl>
                                <Switch
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                  disabled={isReadOnly}
                                  data-testid="switch-notify-on-join"
                                />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>

                      {/* Friends / Groups segmented tabs */}
                      <div className="flex gap-1 p-1 rounded-lg bg-purple-100/60 dark:bg-purple-900/30">
                        <button
                          type="button"
                          onClick={() => setGuestsTab("friends")}
                          className={cn(
                            "flex-1 py-1.5 rounded-md text-xs font-medium transition-all",
                            guestsTab === "friends"
                              ? "bg-background shadow-sm text-purple-900 dark:text-purple-200"
                              : "text-purple-700/70 dark:text-purple-300/70"
                          )}
                          data-testid="tab-guests-friends"
                          aria-pressed={guestsTab === "friends"}
                        >
                          Friends
                        </button>
                        <button
                          type="button"
                          onClick={() => setGuestsTab("groups")}
                          className={cn(
                            "flex-1 py-1.5 rounded-md text-xs font-medium transition-all",
                            guestsTab === "groups"
                              ? "bg-background shadow-sm text-purple-900 dark:text-purple-200"
                              : "text-purple-700/70 dark:text-purple-300/70"
                          )}
                          data-testid="tab-guests-groups"
                          aria-pressed={guestsTab === "groups"}
                        >
                          Groups
                        </button>
                      </div>

                      {/* Friend list with two checkboxes per row */}
                      {guestsTab === "friends" && (friends.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic text-center py-3">No friends yet</p>
                      ) : (
                        <>
                          {(() => {
                            const allFriendIds = friends.map(f => f?.friend?.id).filter(Boolean) as string[];
                            const canSeeCount = allFriendIds.filter(id => selectedFriendIds.includes(id) || invitedFriendIds.has(id)).length;
                            const inviteCount = allFriendIds.filter(id => invitedFriendIds.has(id)).length;
                            const allCanSee = allFriendsCanSee || (allFriendIds.length > 0 && canSeeCount === allFriendIds.length);
                            const allInvited = allFriendIds.length > 0 && inviteCount === allFriendIds.length;
                            const canSeeHeader: boolean | "indeterminate" = allCanSee ? true : canSeeCount > 0 ? "indeterminate" : false;
                            const inviteHeader: boolean | "indeterminate" = allInvited ? true : inviteCount > 0 ? "indeterminate" : false;
                            return (
                              <div className="flex items-center px-2 text-[10px] uppercase font-semibold text-muted-foreground tracking-wide">
                                <div className="flex-1">Friend</div>
                                <div className="w-16 flex flex-col items-center gap-1">
                                  <span>Can see</span>
                                  <Checkbox
                                    checked={canSeeHeader}
                                    disabled={isReadOnly || allFriendsCanSee || allFriendIds.length === 0}
                                    onCheckedChange={(checked) => {
                                      const turnOn = checked === true || checked === "indeterminate";
                                      setSelectedFriendIds(prev => {
                                        if (turnOn) return Array.from(new Set([...prev, ...allFriendIds]));
                                        return prev.filter(id => !allFriendIds.includes(id) || invitedFriendIds.has(id));
                                      });
                                      setHasUserMadeChanges(true);
                                    }}
                                    data-testid="checkbox-cansee-all-friends"
                                    aria-label="Toggle Can see for all friends"
                                  />
                                </div>
                                <div className="w-16 flex flex-col items-center gap-1">
                                  <span>Invite</span>
                                  <Checkbox
                                    checked={inviteHeader}
                                    disabled={isReadOnly || allFriendIds.length === 0}
                                    onCheckedChange={(checked) => {
                                      const turnOn = checked === true || checked === "indeterminate";
                                      setInvitedFriendIds(prev => {
                                        const next = new Set(prev);
                                        if (turnOn) allFriendIds.forEach(id => next.add(id));
                                        else allFriendIds.forEach(id => next.delete(id));
                                        return next;
                                      });
                                      setHasUserMadeChanges(true);
                                    }}
                                    data-testid="checkbox-invite-all-friends"
                                    aria-label="Toggle Invite for all friends"
                                  />
                                </div>
                              </div>
                            );
                          })()}
                          <div className="max-h-64 overflow-y-auto space-y-1 -mx-1 px-1" style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}>
                            {friends.map(f => {
                              if (!f?.friend?.id) return null;
                              const friendId = f.friend.id;
                              const name = f.friend.firstName
                                || (f.friend.username ? `@${f.friend.username}` : null)
                                || f.friend.email
                                || "Friend";
                              const initial = name[0]?.toUpperCase() || "?";
                              const isInvited = invitedFriendIds.has(friendId);
                              const isInCanSeeList = selectedFriendIds.includes(friendId);
                              const canSee = allFriendsCanSee || isInCanSeeList || isInvited;
                              const attendee = existingEvent?.attendees?.find((a: any) => a.userId === friendId);
                              const hasResponded = attendee && attendee.status !== 'invited';
                              return (
                                <div
                                  key={friendId}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50"
                                  data-testid={`row-guest-${friendId}`}
                                >
                                  <Avatar className="w-7 h-7 shrink-0">
                                    <AvatarImage src={f.friend.profileImageUrl || undefined} />
                                    <AvatarFallback className="text-[10px]">{initial}</AvatarFallback>
                                  </Avatar>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{name}</p>
                                  </div>
                                  {hasResponded ? (
                                    <Badge variant="outline" className="text-[10px] h-5 capitalize w-[136px] justify-center">
                                      {attendee.status === 'going' ? 'Going' : attendee.status === 'maybe' ? 'Maybe' : attendee.status === 'declined' ? 'Declined' : attendee.status}
                                    </Badge>
                                  ) : (
                                    <>
                                      <div className="w-16 flex justify-center">
                                        <Checkbox
                                          checked={canSee}
                                          disabled={isReadOnly || allFriendsCanSee || isInvited}
                                          onCheckedChange={(checked) => {
                                            if (checked) {
                                              setSelectedFriendIds(prev => prev.includes(friendId) ? prev : [...prev, friendId]);
                                            } else {
                                              setSelectedFriendIds(prev => prev.filter(id => id !== friendId));
                                            }
                                            setHasUserMadeChanges(true);
                                          }}
                                          data-testid={`checkbox-cansee-${friendId}`}
                                          aria-label={`${name} can see this event`}
                                        />
                                      </div>
                                      <div className="w-16 flex justify-center">
                                        <Checkbox
                                          checked={isInvited}
                                          disabled={isReadOnly}
                                          onCheckedChange={(checked) => {
                                            setInvitedFriendIds(prev => {
                                              const next = new Set(prev);
                                              if (checked) next.add(friendId);
                                              else next.delete(friendId);
                                              return next;
                                            });
                                            setHasUserMadeChanges(true);
                                          }}
                                          data-testid={`checkbox-invite-${friendId}`}
                                          aria-label={`Personally invite ${name}`}
                                        />
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-[10px] text-muted-foreground italic px-1">
                            <strong>Can see</strong> lets them find the event on your calendar and in their docket, and join it. <strong>Invite</strong> also sends them a notification. Invited friends automatically get visibility.
                          </p>
                        </>
                      ))}

                      {/* Group list — bulk add/remove members per group */}
                      {guestsTab === "groups" && (groups.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic text-center py-3">No groups yet. Create one from the Friends page.</p>
                      ) : (
                        <>
                          <div className="flex items-center px-2 text-[10px] uppercase font-semibold text-muted-foreground tracking-wide">
                            <div className="flex-1">Group</div>
                            <div className="w-16 text-center">Can see</div>
                            <div className="w-16 text-center">Invite</div>
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-1 -mx-1 px-1" style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}>
                            {groups.map(g => {
                              const memberIds = g.members.map(m => m.id);
                              if (memberIds.length === 0) {
                                return (
                                  <div key={g.id} className="flex items-center gap-2 px-2 py-1.5 rounded-md opacity-60" data-testid={`row-group-${g.id}`}>
                                    <div className="w-7 h-7 shrink-0 rounded-full bg-purple-100 dark:bg-purple-900 flex items-center justify-center">
                                      <Users className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-medium truncate">{g.name}</p>
                                      <p className="text-[10px] text-muted-foreground">Empty group</p>
                                    </div>
                                    <div className="w-16 flex justify-center"><Checkbox checked={false} disabled /></div>
                                    <div className="w-16 flex justify-center"><Checkbox checked={false} disabled /></div>
                                  </div>
                                );
                              }
                              const canSeeCount = memberIds.filter(id => selectedFriendIds.includes(id) || invitedFriendIds.has(id)).length;
                              const inviteCount = memberIds.filter(id => invitedFriendIds.has(id)).length;
                              const allCanSee = allFriendsCanSee || canSeeCount === memberIds.length;
                              const someCanSee = !allCanSee && canSeeCount > 0;
                              const allInvited = inviteCount === memberIds.length;
                              const someInvited = !allInvited && inviteCount > 0;
                              const canSeeChecked: boolean | "indeterminate" = allCanSee ? true : someCanSee ? "indeterminate" : false;
                              const inviteChecked: boolean | "indeterminate" = allInvited ? true : someInvited ? "indeterminate" : false;
                              return (
                                <div
                                  key={g.id}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50"
                                  data-testid={`row-group-${g.id}`}
                                >
                                  <div className="w-7 h-7 shrink-0 rounded-full bg-purple-100 dark:bg-purple-900 flex items-center justify-center">
                                    <Users className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{g.name}</p>
                                    <p className="text-[10px] text-muted-foreground">
                                      {memberIds.length} member{memberIds.length === 1 ? "" : "s"}
                                    </p>
                                  </div>
                                  <div className="w-16 flex justify-center">
                                    <Checkbox
                                      checked={canSeeChecked}
                                      disabled={isReadOnly || allFriendsCanSee}
                                      onCheckedChange={(checked) => {
                                        const turnOn = checked === true || checked === "indeterminate";
                                        setSelectedFriendIds(prev => {
                                          if (turnOn) {
                                            const next = new Set(prev);
                                            memberIds.forEach(id => next.add(id));
                                            return Array.from(next);
                                          }
                                          // Don't strip members that are still invited; their invite already grants visibility.
                                          return prev.filter(id => !memberIds.includes(id) || invitedFriendIds.has(id));
                                        });
                                        setHasUserMadeChanges(true);
                                      }}
                                      data-testid={`checkbox-group-cansee-${g.id}`}
                                      aria-label={`${g.name} can see this event`}
                                    />
                                  </div>
                                  <div className="w-16 flex justify-center">
                                    <Checkbox
                                      checked={inviteChecked}
                                      disabled={isReadOnly}
                                      onCheckedChange={(checked) => {
                                        const turnOn = checked === true || checked === "indeterminate";
                                        setInvitedFriendIds(prev => {
                                          const next = new Set(prev);
                                          if (turnOn) memberIds.forEach(id => next.add(id));
                                          else memberIds.forEach(id => next.delete(id));
                                          return next;
                                        });
                                        setHasUserMadeChanges(true);
                                      }}
                                      data-testid={`checkbox-group-invite-${g.id}`}
                                      aria-label={`Personally invite ${g.name}`}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-[10px] text-muted-foreground italic px-1">
                            Toggling a group adds or removes <strong>all its members</strong> at once. You can fine-tune individual people on the Friends tab.
                          </p>
                        </>
                      ))}

                      {/* RSVP toggle — only when at least one friend is actually invited (can-see alone doesn't count) */}
                      {invitedFriendIds.size > 0 && (
                        <FormField
                          control={form.control}
                          name="requiresRsvp"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border border-purple-200 bg-purple-50 p-3">
                              <div className="space-y-0.5 min-w-0 pr-2">
                                <div className="flex items-center gap-2">
                                  <Mail className="w-4 h-4 text-purple-600" />
                                  <FormLabel className="text-sm font-medium">Request RSVP</FormLabel>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  Sends formal invitations to <strong>invited guests only</strong> and tracks their responses. Friends with view-only access won't be asked to RSVP.
                                </p>
                              </div>
                              <FormControl>
                                <Switch
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                  disabled={isReadOnly}
                                  data-testid="switch-requires-rsvp"
                                />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      )}
                    </div>
                  )}
                </div>
                )}

              </>
            )}

            {/* Hide location and description for available and blocked-out time slots */}
            {watchedType !== "available" && watchedType !== "unavailable" && (
              <>
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Input placeholder="Location" {...field} disabled={isReadOnly} data-testid="input-location" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* ===== COMMENTS — replaces the old description box; details live in the itinerary ===== */}
                {existingEvent && existingEvent.type === 'event' && canSeeComments && (() => {
                  const canComment = isOwner || (commentsEnabled && (existingEvent.isAttendee || false));
                  const displayName = (u?: { username?: string | null; firstName?: string | null; lastName?: string | null; email?: string | null } | null) => {
                    if (!u) return "Someone";
                    if (u.username) return u.username;
                    const full = [u.firstName, u.lastName].filter(Boolean).join(" ");
                    return full || u.email?.split("@")[0] || "Someone";
                  };
                  return (
                    <div className="space-y-2 rounded-lg border p-3 bg-muted/20" data-testid="section-comments">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-muted-foreground" />
                          Comments
                          {messages.length > 0 && (
                            <Badge variant="secondary" className="text-xs">{messages.length}</Badge>
                          )}
                        </span>
                        {isOwner && !isPastEvent && (
                          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                            Guests can comment
                            <Switch
                              checked={commentsEnabled}
                              onCheckedChange={(checked) => {
                                setCommentsEnabled(checked);
                                toggleCommentsMutation.mutate(checked);
                              }}
                              data-testid="switch-allow-comments"
                            />
                          </label>
                        )}
                      </div>

                      {messages.length > 0 && (
                        <div className="max-h-40 overflow-y-auto space-y-2 pr-1" data-testid="list-comments">
                          {messages.map((msg) => (
                            <div key={msg.id} className="p-2 bg-background rounded-md border" data-testid={`comment-${msg.id}`}>
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm whitespace-pre-wrap flex-1 min-w-0">
                                  <span className="font-semibold">{displayName((msg as any).sender)}</span>{" "}
                                  {msg.content}
                                </p>
                                {(isOwner || (msg as any).hostId === currentUser?.id) && !isPastEvent && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 w-6 p-0 shrink-0 text-muted-foreground hover:text-destructive"
                                    onClick={async () => {
                                      try {
                                        await deleteMessage.mutateAsync(msg.id);
                                      } catch {
                                        toast({ title: "Couldn't delete comment", variant: "destructive" });
                                      }
                                    }}
                                    data-testid={`button-delete-comment-${msg.id}`}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {format(new Date(msg.createdAt as unknown as string), "MMM d, h:mm a")}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {canComment && !isPastEvent ? (
                        <div className="flex items-center gap-2">
                          <Input
                            placeholder="Write a comment"
                            value={newCommentText}
                            onChange={(e) => setNewCommentText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                submitComment();
                              }
                            }}
                            className="h-9 text-sm border-0 border-b rounded-none px-1 focus-visible:ring-0 focus-visible:border-primary bg-transparent"
                            data-testid="input-new-comment"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 shrink-0"
                            disabled={!newCommentText.trim() || createMessage.isPending}
                            onClick={submitComment}
                            data-testid="button-send-comment"
                          >
                            <Send className="w-4 h-4" />
                          </Button>
                        </div>
                      ) : !isPastEvent && !commentsEnabled ? (
                        <p className="text-xs text-muted-foreground italic">The host has turned off comments for this event.</p>
                      ) : null}

                      {isOwner && !isPastEvent && existingEvent.requiresRsvp && existingEvent.attendees?.some(a => a.status === 'invited') && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-xs gap-1"
                          onClick={async () => {
                            try {
                              const result = await remindRsvp.mutateAsync();
                              toast({ title: `Reminder sent to ${result.sent} guest${result.sent !== 1 ? 's' : ''}` });
                            } catch {
                              toast({ title: "Failed to send reminders", variant: "destructive" });
                            }
                          }}
                          disabled={remindRsvp.isPending}
                          data-testid="button-remind-rsvp"
                        >
                          <Bell className="w-3 h-3" />
                          Remind to RSVP
                        </Button>
                      )}
                    </div>
                  );
                })()}

                {/* Itinerary — combined with the description so they read as one
                    section. Available on the create window (staged as a draft)
                    and on already-created events. */}
                {watchedType === "event" && (() => {
                  const canEditItinerary = existingEvent
                    ? (isOwner || (existingEvent.isAttendee && (existingEvent.viewerAttendanceStatus === 'going' || existingEvent.viewerAttendanceStatus === 'maybe')) || false)
                    : isOwner;
                  const itineraryCount = existingEvent ? itineraryItems.length : draftItinerary.length;
                  return (
                    <>
                      {/* Trigger row — opens the itinerary in its own pop-out so it
                          doesn't blend in with the Save/Cancel buttons below. */}
                      <button
                        type="button"
                        className="w-full flex items-center justify-between p-3 rounded-lg border border-orange-200 dark:border-orange-900 bg-orange-50 dark:bg-orange-950/30 active:bg-orange-100 dark:active:bg-orange-900/40 transition-colors"
                        style={{ touchAction: "manipulation" }}
                        onClick={() => setShowItinerary(true)}
                        data-testid="button-view-itinerary"
                      >
                        <div className="flex items-center gap-2">
                          <List className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                          <span className="text-sm font-semibold text-orange-900 dark:text-orange-200">
                            {itineraryCount > 0
                              ? `Itinerary (${itineraryCount} ${itineraryCount === 1 ? 'item' : 'items'})`
                              : "Event Itinerary"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-sm font-medium text-orange-700 dark:text-orange-300">
                          <span>
                            {itineraryCount > 0
                              ? "View"
                              : canEditItinerary
                                ? "Add"
                                : "View"}
                          </span>
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </button>

                      <Dialog open={showItinerary} onOpenChange={setShowItinerary}>
                        <DialogContent
                          className="z-[70] sm:max-w-[500px] top-[calc(env(safe-area-inset-top,0px)+1rem)] translate-y-0 sm:top-[50%] sm:translate-y-[-50%] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-2rem)] sm:max-h-[85vh] overflow-y-auto overflow-x-hidden"
                          onOpenAutoFocus={(e) => e.preventDefault()}
                        >
                          <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                              <List className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                              Event Itinerary
                            </DialogTitle>
                            <DialogDescription>
                              {canEditItinerary
                                ? "Add photos, notes, and details to plan out this event."
                                : "Photos, notes, and details for this event."}
                            </DialogDescription>
                          </DialogHeader>
                          <ItineraryContent
                            entryId={existingEvent ? existingEvent.id : null}
                            canEdit={canEditItinerary}
                            draftItems={existingEvent ? undefined : draftItinerary}
                            onDraftChange={existingEvent ? undefined : setDraftItinerary}
                          />
                        </DialogContent>
                      </Dialog>
                    </>
                  );
                })()}
              </>
            )}

            {!isOwner && existingEvent && <EventAudience key={existingEvent.id} event={existingEvent} />}

            {/* RSVP Responses Section - for events that require RSVP */}
            {existingEvent && (existingEvent as any).requiresRsvp && existingEvent.attendees && existingEvent.attendees.length > 0 && (
              <div className="space-y-3 p-3 bg-purple-50 rounded-lg border border-purple-200">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-purple-600" />
                  <span className="text-sm font-medium">RSVP Responses</span>
                </div>
                
                {/* Going */}
                {existingEvent.attendees.filter(a => a.status === "going").length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-green-700 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Yes ({existingEvent.attendees.filter(a => a.status === "going").length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {existingEvent.attendees.filter(a => a.status === "going").map(att => (
                        <div key={att.id} className="flex items-center gap-1 bg-green-100 rounded-full px-2 py-0.5">
                          <Avatar className="w-4 h-4">
                            <AvatarImage src={att.user?.profileImageUrl || undefined} />
                            <AvatarFallback className="text-[8px]">{(att.user?.firstName || "U")[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs">{att.user?.firstName || att.user?.username}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Maybe */}
                {existingEvent.attendees.filter(a => a.status === "maybe").length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-amber-700 flex items-center gap-1">
                      <span className="w-3 h-3 flex items-center justify-center">?</span> Maybe ({existingEvent.attendees.filter(a => a.status === "maybe").length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {existingEvent.attendees.filter(a => a.status === "maybe").map(att => (
                        <div key={att.id} className="flex items-center gap-1 bg-amber-100 rounded-full px-2 py-0.5">
                          <Avatar className="w-4 h-4">
                            <AvatarImage src={att.user?.profileImageUrl || undefined} />
                            <AvatarFallback className="text-[8px]">{(att.user?.firstName || "U")[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs">{att.user?.firstName || att.user?.username}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Declined */}
                {existingEvent.attendees.filter(a => a.status === "declined").length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-red-700 flex items-center gap-1">
                      <span className="w-3 h-3 flex items-center justify-center">✕</span> No ({existingEvent.attendees.filter(a => a.status === "declined").length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {existingEvent.attendees.filter(a => a.status === "declined").map(att => (
                        <div key={att.id} className="flex items-center gap-1 bg-red-100 rounded-full px-2 py-0.5">
                          <Avatar className="w-4 h-4">
                            <AvatarImage src={att.user?.profileImageUrl || undefined} />
                            <AvatarFallback className="text-[8px]">{(att.user?.firstName || "U")[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs">{att.user?.firstName || att.user?.username}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pending/Invited */}
                {existingEvent.attendees.filter(a => a.status === "invited").length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-gray-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Awaiting Response ({existingEvent.attendees.filter(a => a.status === "invited").length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {existingEvent.attendees.filter(a => a.status === "invited").map(att => (
                        <div key={att.id} className="flex items-center gap-1 bg-gray-100 rounded-full px-2 py-0.5">
                          <Avatar className="w-4 h-4">
                            <AvatarImage src={att.user?.profileImageUrl || undefined} />
                            <AvatarFallback className="text-[8px]">{(att.user?.firstName || "U")[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs text-gray-500">{att.user?.firstName || att.user?.username}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Regular Attendees Section - for events without RSVP */}
            {existingEvent && !(existingEvent as any).requiresRsvp && existingEvent.attendees && existingEvent.attendees.length > 0 && (
              <div className="space-y-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <button
                  type="button"
                  onClick={() => setShowAttendeesList(v => !v)}
                  style={{ touchAction: "manipulation" }}
                  className="w-full flex items-center justify-between gap-2 -m-1 p-1 rounded hover:bg-blue-100/60 active:bg-blue-100"
                  data-testid="button-toggle-attendees"
                  aria-expanded={showAttendeesList}
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-medium text-blue-800">
                      Joining "{existingEvent.title}" with you ({existingEvent.attendees.length})
                    </span>
                  </span>
                  {showAttendeesList
                    ? <ChevronUp className="w-4 h-4 text-blue-600" />
                    : <ChevronDown className="w-4 h-4 text-blue-600" />}
                </button>
                {showAttendeesList && (
                <div className="space-y-2">
                  {(existingEvent as any).host && (
                    <div className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 shadow-sm" data-testid="attendee-row-host">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={(existingEvent as any).host.profileImageUrl || undefined} />
                        <AvatarFallback className="text-xs">{((existingEvent as any).host.firstName || (existingEvent as any).host.username || "H")[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {(existingEvent as any).host.username || (existingEvent as any).host.firstName || (existingEvent as any).host.email}
                        </div>
                        {(existingEvent as any).host.firstName && (existingEvent as any).host.username && (
                          <div className="text-xs text-muted-foreground truncate">
                            @{(existingEvent as any).host.username}
                          </div>
                        )}
                      </div>
                      <Badge variant="outline" className="text-[10px] h-5 bg-blue-100 text-blue-700 border-blue-300">
                        Host
                      </Badge>
                    </div>
                  )}
                  {existingEvent.attendees.filter(att => att.userId !== existingEvent.userId).map(att => (
                    <div key={att.id} className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 shadow-sm">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={att.user?.profileImageUrl || undefined} />
                        <AvatarFallback className="text-xs">{(att.user?.firstName || att.user?.username || "U")[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {att.user?.username || att.user?.firstName || att.user?.email}
                        </div>
                        {att.user?.firstName && att.user?.username && (
                          <div className="text-xs text-muted-foreground truncate">
                            @{att.user.username}
                          </div>
                        )}
                      </div>
                      <Badge 
                        variant="outline" 
                        className={`text-[10px] h-5 ${
                          att.status === 'going' ? 'bg-green-100 text-green-700 border-green-300' :
                          att.status === 'maybe' ? 'bg-amber-100 text-amber-700 border-amber-300' :
                          'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {att.status === 'going' ? 'Going' : att.status === 'maybe' ? 'Maybe' : att.status}
                      </Badge>
                    </div>
                  ))}
                </div>
                )}
              </div>
            )}

            <DialogFooter className={cn("gap-2 sm:gap-0", isOwner && existingEvent && "grid grid-cols-2 sm:gap-2 sm:space-x-0", !isOwner && "flex-row flex-wrap justify-end sm:gap-2 sm:space-x-0 [&>button]:flex-1 [&>button]:px-3 sm:[&>button]:flex-none")}>
              {isOwner && (
                <>
                  {existingEvent && (
                    <Button 
                      type="button" 
                      variant="destructive" 
                      onClick={onDelete}
                      disabled={isProcessing}
                      className="order-3 w-full"
                      data-testid="button-delete-event"
                    >
                      Delete Event
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={onClose} className={existingEvent ? "order-2 w-full" : undefined} data-testid="button-cancel">
                    {isPastEvent ? "Close" : "Cancel"}
                  </Button>
                  {!isPastEvent && (
                    <Button 
                      type="submit" 
                      disabled={isProcessing || (existingEvent && !hasUserMadeChanges)} 
                      className={existingEvent ? "order-1 col-span-2 w-full" : undefined}
                      data-testid="button-save-event"
                    >
                      {existingEvent ? "Save Changes" : "Create Entry"}
                    </Button>
                  )}
                </>
              )}

              {!isOwner && existingEvent && (
                <>
                  {isPastEvent ? (
                    <Button type="button" variant="outline" onClick={onClose} data-testid="button-close">Close</Button>
                  ) : (
                    <>
                      {existingEvent.isAttendee && existingEvent.viewerAttendanceStatus === 'going' ? (
                        <div className="contents">
                          <Button type="button" variant="outline" className="border-yellow-400 text-yellow-700 hover:bg-yellow-50" onClick={() => onChangeStatus?.('maybe')} disabled={isProcessing} data-testid="button-change-maybe">
                            Change to Maybe
                          </Button>
                          <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing} data-testid="button-leave-event">
                            Leave Event
                          </Button>
                        </div>
                      ) : existingEvent.isAttendee && existingEvent.viewerAttendanceStatus === 'maybe' ? (
                        <div className="contents">
                          <Button type="button" className="bg-blue-600 hover:bg-blue-700" onClick={() => onChangeStatus?.('going')} disabled={isProcessing} data-testid="button-change-going">
                            Change to Going
                          </Button>
                          <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing} data-testid="button-leave-event">
                            Leave Event
                          </Button>
                        </div>
                      ) : existingEvent.isAttendee && existingEvent.viewerAttendanceStatus === 'invited' ? (
                        <div className="contents">
                          <Button type="button" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => onChangeStatus?.('going')} disabled={isProcessing} data-testid="button-rsvp-yes">
                            Yes
                          </Button>
                          <Button type="button" variant="outline" className="border-yellow-400 text-yellow-700 hover:bg-yellow-50" onClick={() => onChangeStatus?.('maybe')} disabled={isProcessing} data-testid="button-rsvp-maybe">
                            Maybe
                          </Button>
                          <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing} data-testid="button-rsvp-no">
                            No
                          </Button>
                        </div>
                      ) : existingEvent.type === 'event' && !existingEvent.isMasked ? (
                        // Unified model: any event you can see, you can join
                        <div className="contents">
                          <Button type="button" className="bg-emerald-600 hover:bg-emerald-700" onClick={onJoin} disabled={isProcessing} data-testid="button-join-event">
                            Join Event
                          </Button>
                          <Button type="button" variant="outline" className="border-yellow-400 text-yellow-700 hover:bg-yellow-50" onClick={() => onChangeStatus?.('maybe')} disabled={isProcessing} data-testid="button-join-maybe">
                            Maybe
                          </Button>
                        </div>
                      ) : null}
                      <Button type="button" variant="outline" onClick={onClose} data-testid="button-close">Close</Button>
                    </>
                  )}
                </>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>

      {/* Friend Picker Dialog — removed; unified Guests dropdown supersedes it */}
      {false && (
      <Dialog open={false} onOpenChange={() => undefined}>
        <DialogContent className="sm:max-w-[400px] max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              Select Friends
            </DialogTitle>
            <DialogDescription>
              Choose which friends can see this event
            </DialogDescription>
          </DialogHeader>
          <div 
            className="flex-1 max-h-[50vh] overflow-y-auto pr-4" 
            style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
          >
            <div className="space-y-1">
              {friends.length === 0 ? (
                <p className="text-sm text-muted-foreground italic py-4 text-center">No friends yet</p>
              ) : (
                friends.map(f => {
                  if (!f?.friend?.id) return null;
                  const friendId = f.friend.id;
                  const isChecked = selectedFriendIds.indexOf(friendId) >= 0;
                  const name = f.friend.username || f.friend.firstName || f.friend.email || "Friend";
                  return (
                    <label 
                      key={friendId}
                      className="flex items-center gap-3 p-3 rounded-lg min-h-[52px] hover-elevate cursor-pointer border touch-manipulation"
                      data-testid={`friend-picker-${friendId}`}
                    >
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          setSelectedFriendIds(prev => 
                            isChecked 
                              ? prev.filter(id => id !== friendId)
                              : [...prev, friendId]
                          );
                          if (isChecked) {
                            // Unchecking a guest also removes any Invited role
                            setInvitedFriendIds(prev => {
                              if (!prev.has(friendId)) return prev;
                              const next = new Set(prev);
                              next.delete(friendId);
                              return next;
                            });
                          }
                          setHasUserMadeChanges(true);
                        }}
                        className="h-5 w-5"
                      />
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={f.friend.profileImageUrl || undefined} />
                        <AvatarFallback className="text-xs">{name[0]?.toUpperCase() || "?"}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{name}</p>
                        {f.friend.email && f.friend.email !== name && (
                          <p className="text-xs text-muted-foreground truncate">{f.friend.email}</p>
                        )}
                      </div>
                      {isChecked && <Check className="w-5 h-5 text-primary shrink-0" />}
                    </label>
                  );
                })
              )}
            </div>
          </div>
          <div className="flex items-center justify-between pt-4 border-t mt-4">
            <p className="text-sm text-muted-foreground">
              {selectedFriendIds.length} selected
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const cleared = new Set(selectedFriendIds);
                  setSelectedFriendIds([]);
                  // Also clear Invited role for any guest being removed
                  setInvitedFriendIds(prev => {
                    const next = new Set(prev);
                    cleared.forEach(id => next.delete(id));
                    return next;
                  });
                  setHasUserMadeChanges(true);
                }}
                disabled={selectedFriendIds.length === 0}
                data-testid="button-clear-friends"
              >
                Clear All
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => undefined}
                data-testid="button-done-friends"
              >
                Done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      )}
    </Dialog>
  );
}
