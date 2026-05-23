import { useEffect, useState, useRef, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, addHours, addMonths, startOfHour, parseISO } from "date-fns";
import { UserPlus, Users, Repeat, Check, Mail, Clock, MapPin, List, MessageSquare, Send, Bell, Pencil, Trash2, X } from "lucide-react";
import { ItineraryContent } from "./ItineraryDialog";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useItinerary } from "@/hooks/use-itinerary";
import { useEventMessages } from "@/hooks/use-event-messages";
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

const eventFormSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional(),
  location: z.string().optional(),
  type: z.enum(["available", "unavailable", "event"]),
  openToJoin: z.boolean().default(true),
  startTime: z.string(),
  endTime: z.string(),
  visibility: z.enum(["all_friends", "specific_group", "specific_friends", "only_me"]).default("all_friends"),
  visibleToGroupId: z.number().optional().nullable(),
  visibleToFriendIds: z.array(z.string()).optional().nullable(),
  requiresRsvp: z.boolean().default(false),
  recurrenceType: z.enum(["none", "daily", "weekly", "biweekly", "monthly", "custom"]).default("none"),
  recurrenceDays: z.array(z.string()).optional().nullable(),
  recurrenceEndDate: z.string().optional().nullable(),
}).refine((data) => {
  if (data.type === "available") {
    return true;
  }
  return data.title && data.title.length > 0;
}, {
  message: "Title is required",
  path: ["title"],
});

type EventFormValues = z.infer<typeof eventFormSchema>;

type EventDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  selectedDate?: Date;
  existingEvent?: CalendarEntryResponse;
  onSubmit: (data: EventFormValues) => void;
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
  const [showInviteSection, setShowInviteSection] = useState(false);
  // Friends to personally invite (notify). Subset of guests; also unioned into
  // visibleToFriendIds on submit so server can grant visibility.
  const [invitedFriendIds, setInvitedFriendIds] = useState<Set<string>>(new Set());
  const [showAttendeesList, setShowAttendeesList] = useState(false);
  const [endTimeManuallySet, setEndTimeManuallySet] = useState(false);
  const [showItinerary, setShowItinerary] = useState(false);
  const [hasUserMadeChanges, setHasUserMadeChanges] = useState(false);
  const [showFriendPickerDialog, setShowFriendPickerDialog] = useState(false);
  const [showGroupPickerDialog, setShowGroupPickerDialog] = useState(false);
  const { items: itineraryItems } = useItinerary(existingEvent?.id || null);
  const { messages, createMessage, updateMessage, deleteMessage, remindRsvp } = useEventMessages(existingEvent?.id || null);
  const { toast } = useToast();
  const [newMessageText, setNewMessageText] = useState("");
  const [showMessageInput, setShowMessageInput] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [editingMessageText, setEditingMessageText] = useState("");
  const [showSendUpdatedDialog, setShowSendUpdatedDialog] = useState(false);
  const [pendingEditId, setPendingEditId] = useState<number | null>(null);
  const [pendingEditContent, setPendingEditContent] = useState("");
  const initialValuesRef = useRef<string>("");

  // Check if this is a past event (end time has passed)
  const isPastEvent = existingEvent 
    ? parseISO(existingEvent.endTime as unknown as string) < new Date() 
    : false;

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      type: "event",
      openToJoin: true, // Default to true since default visibility is all_friends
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
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [currentVisibility, setCurrentVisibility] = useState("all_friends");
  const [currentType, setCurrentType] = useState("event");
  const [currentRecurrenceType, setCurrentRecurrenceType] = useState("none");
  
  
  // Aliases for compatibility
  const watchedVisibility = currentVisibility;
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
      setShowInviteSection(false);
      setEndTimeManuallySet(false);
      // Sync local state with initial form values
      setCurrentVisibility(initialValues.visibility);
      setCurrentType(initialValues.type);
      setCurrentRecurrenceType(initialValues.recurrenceType || "none");
      // Seed Invited set from existing attendees with status='invited'
      const invitedFromAttendees: string[] = (existingEvent as any)?.attendees
        ?.filter((a: any) => a.status === 'invited')
        .map((a: any) => a.userId) || [];
      setInvitedFriendIds(new Set(invitedFromAttendees));
      // For specific_friends mode, union invited attendees into the visible
      // list so they appear as guests in the unified list.
      const baseVisible = initialValues.visibleToFriendIds || [];
      const merged = initialValues.visibility === "specific_friends"
        ? Array.from(new Set([...baseVisible, ...invitedFromAttendees]))
        : baseVisible;
      setSelectedFriendIds(merged);
      // Store initial values for change detection — must match the shape
      // used in the dirty-check effect (includes guest + invited state).
      initialValuesRef.current = JSON.stringify({
        ...initialValues,
        visibleToFriendIds: merged,
        invitedFriendIds: [...invitedFromAttendees].sort(),
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedDate, existingEvent]);


  // Read-only if: viewing someone else's event OR it's a past event
  const isReadOnly = (!isOwner && !!existingEvent) || isPastEvent;

  // Watch all form values to detect changes
  const formValues = form.watch();
  useEffect(() => {
    if (!isOpen || !existingEvent) return;
    // Compare current form values with initial values to detect changes
    const currentValuesStr = JSON.stringify({
      ...formValues,
      visibleToFriendIds: selectedFriendIds,
      invitedFriendIds: Array.from(invitedFriendIds).sort(),
    });
    if (initialValuesRef.current && currentValuesStr !== initialValuesRef.current) {
      setHasUserMadeChanges(true);
    }
  }, [formValues, selectedFriendIds, invitedFriendIds, isOpen, existingEvent]);

  const handleSubmit = (values: EventFormValues) => {
    if (values.startTime && values.endTime && new Date(values.endTime) <= new Date(values.startTime)) {
      toast({ title: "End time must be after the start time", variant: "destructive" });
      return;
    }
    // Invited friends always carry over; for specific_friends mode they're
    // already in selectedFriendIds (so visibility is granted); for other modes
    // they're sent via inviteFriendIds for the server to invite directly.
    const inviteFriendIds = values.visibility === "only_me" ? [] : Array.from(invitedFriendIds);
    const submissionData = {
      ...values,
      title: values.type === "available" ? "Available" : values.title,
      startTime: new Date(values.startTime).toISOString(),
      endTime: new Date(values.endTime).toISOString(),
      visibleToGroupId: values.visibility === "specific_group" ? values.visibleToGroupId : null,
      visibleToFriendIds: values.visibility === "specific_friends" ? selectedFriendIds : null,
      requiresRsvp: (values.visibility === "specific_group" || values.visibility === "specific_friends") ? values.requiresRsvp : false,
      openToJoin: values.visibility === "only_me" ? false : values.openToJoin,
      inviteFriendIds,
      recurrenceType: values.recurrenceType || "none",
      recurrenceDays: values.recurrenceType === "custom" ? values.recurrenceDays : null,
      recurrenceEndDate: values.recurrenceType !== "none" && values.recurrenceEndDate 
        ? new Date(values.recurrenceEndDate).toISOString() 
        : null,
    };
    onSubmit(submissionData);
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

  const selectedGroup = groups.find(g => g.id === form.getValues("visibleToGroupId"));

  const attendeeUserIds = existingEvent?.attendees?.map(a => a.userId) || [];
  const uninvitedFriends = friends.filter(f => !attendeeUserIds.includes(f.friend.id));
  // Friends eligible for the "personally invite" picker: anyone except those
  // who have already responded (going/maybe/declined). Already-invited friends
  // stay in the list so the host can un-invite them.
  const respondedUserIds = (existingEvent?.attendees || [])
    .filter((a: any) => a.status !== 'invited')
    .map((a: any) => a.userId);
  const invitableFriends = friends.filter(f => f.friend?.id && !respondedUserIds.includes(f.friend.id));

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        className="sm:max-w-[550px] top-[calc(env(safe-area-inset-top,0px)+1rem)] translate-y-0 sm:top-[50%] sm:translate-y-[-50%] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-2rem)] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          {existingEvent && (
            <div className="text-sm font-bold text-muted-foreground mb-1">
              {isOwner ? "Your Event" : `${existingEvent.host?.username || existingEvent.host?.firstName || 'Friend'}'s Event`}
            </div>
          )}
          <DialogTitle>
            {!isOwner && existingEvent 
              ? existingEvent.title 
              : existingEvent 
                ? "Edit Event" 
                : "New Calendar Entry"}
          </DialogTitle>
          <DialogDescription>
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

        {/* Itinerary - inline expand/collapse, no modal */}
        {existingEvent && existingEvent.type === "event" && (
          <div className="bg-muted/50 rounded-lg border overflow-hidden">
            <button
              type="button"
              className="w-full flex items-center justify-between p-3 active:bg-muted/80 transition-colors"
              style={{ touchAction: "manipulation" }}
              onClick={() => setShowItinerary((v) => !v)}
              data-testid="button-view-itinerary"
            >
              <div className="flex items-center gap-2">
                <List className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {itineraryItems.length > 0
                    ? `Itinerary (${itineraryItems.length} ${itineraryItems.length === 1 ? 'item' : 'items'})`
                    : "Event Itinerary"}
                </span>
              </div>
              <div className="flex items-center gap-1 text-sm font-medium text-muted-foreground">
                <span>
                  {showItinerary
                    ? "Hide"
                    : itineraryItems.length > 0
                      ? "View"
                      : (isOwner || (existingEvent.isAttendee && (existingEvent.viewerAttendanceStatus === 'going' || existingEvent.viewerAttendanceStatus === 'maybe')))
                        ? "Add"
                        : "View"}
                </span>
                {showItinerary
                  ? <ChevronUp className="w-4 h-4" />
                  : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>
            {showItinerary && (
              <div className="px-3 pb-3 pt-1 bg-background border-t">
                <ItineraryContent
                  entryId={existingEvent.id}
                  canEdit={isOwner || (existingEvent.isAttendee && (existingEvent.viewerAttendanceStatus === 'going' || existingEvent.viewerAttendanceStatus === 'maybe')) || false}
                />
              </div>
            )}
          </div>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            {isOwner && !existingEvent && (
              <div className="flex items-center space-x-2 p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                <Checkbox
                  id="availableTimeSlot"
                  checked={watchedType === "available"}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      form.setValue("type", "available");
                      form.setValue("title", "Available");
                      form.setValue("openToJoin", true);
                      setCurrentType("available");
                    } else {
                      form.setValue("type", "event");
                      form.setValue("title", "");
                      form.setValue("openToJoin", true);
                      setCurrentType("event");
                    }
                  }}
                  data-testid="checkbox-available-time-slot"
                />
                <label
                  htmlFor="availableTimeSlot"
                  className="text-sm font-medium leading-none cursor-pointer"
                >
                  Set an availability window
                </label>
              </div>
            )}

            {isOwner && !existingEvent && watchedType !== "available" && (
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground font-medium uppercase">or</span>
                <div className="flex-1 h-px bg-border" />
              </div>
            )}

            {/* Show title field only for non-available types */}
            {watchedType !== "available" && (
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Event Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Coffee, Work, Gym..." {...field} disabled={isReadOnly} autoFocus={false} data-testid="input-event-title" />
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

                {/* ===== MESSAGES SECTION ===== */}
                {existingEvent.type === 'event' && (
                  <div className="mt-4 pt-3 border-t space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-muted-foreground" />
                        Messages from Host
                        {messages.length > 0 && (
                          <Badge variant="secondary" className="text-xs">{messages.length}</Badge>
                        )}
                      </h4>
                      {isOwner && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-xs gap-1"
                            onClick={() => setShowMessageInput(!showMessageInput)}
                            data-testid="button-send-attendees-message"
                          >
                            <Send className="w-3 h-3" />
                            Message Attendees
                          </Button>
                          {existingEvent.requiresRsvp && existingEvent.attendees?.some(a => a.status === 'invited') && (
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
                      )}
                    </div>

                    {/* New message input */}
                    {showMessageInput && isOwner && (
                      <div className="space-y-2">
                        <Textarea
                          placeholder="Type a message to your attendees..."
                          value={newMessageText}
                          onChange={(e) => setNewMessageText(e.target.value)}
                          className="text-sm resize-none"
                          rows={3}
                          data-testid="input-new-message"
                        />
                        <div className="flex gap-2 justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => { setShowMessageInput(false); setNewMessageText(""); }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!newMessageText.trim() || createMessage.isPending}
                            onClick={async () => {
                              if (!newMessageText.trim()) return;
                              try {
                                await createMessage.mutateAsync({ content: newMessageText.trim(), notifyAttendees: true });
                                setNewMessageText("");
                                setShowMessageInput(false);
                                toast({ title: "Message sent to attendees" });
                              } catch {
                                toast({ title: "Failed to send message", variant: "destructive" });
                              }
                            }}
                            data-testid="button-send-message"
                          >
                            {createMessage.isPending ? "Sending..." : "Send"}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Message list */}
                    {messages.length === 0 && !showMessageInput && (
                      <p className="text-xs text-muted-foreground italic">No messages yet.</p>
                    )}
                    {messages.map((msg) => (
                      <div key={msg.id} className="p-3 bg-muted/50 rounded-lg border space-y-1" data-testid={`message-${msg.id}`}>
                        {editingMessageId === msg.id ? (
                          <div className="space-y-2">
                            <Textarea
                              value={editingMessageText}
                              onChange={(e) => setEditingMessageText(e.target.value)}
                              className="text-sm resize-none"
                              rows={3}
                              data-testid={`input-edit-message-${msg.id}`}
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => { setEditingMessageId(null); setEditingMessageText(""); }}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={!editingMessageText.trim() || updateMessage.isPending}
                                onClick={() => {
                                  if (!editingMessageText.trim()) return;
                                  setPendingEditId(msg.id);
                                  setPendingEditContent(editingMessageText.trim());
                                  setShowSendUpdatedDialog(true);
                                }}
                                data-testid={`button-save-edit-${msg.id}`}
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-xs text-muted-foreground">
                                {format(new Date(msg.createdAt as unknown as string), "MMM d, h:mm a")}
                                {msg.updatedAt !== msg.createdAt && " (edited)"}
                              </span>
                              {isOwner && (
                                <div className="flex gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 w-6 p-0"
                                    onClick={() => { setEditingMessageId(msg.id); setEditingMessageText(msg.content); }}
                                    data-testid={`button-edit-message-${msg.id}`}
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                                    onClick={async () => {
                                      try {
                                        await deleteMessage.mutateAsync(msg.id);
                                      } catch {
                                        toast({ title: "Failed to delete message", variant: "destructive" });
                                      }
                                    }}
                                    data-testid={`button-delete-message-${msg.id}`}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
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
              />
            )}

            {isOwner && (
              <>
                {/* Open to Join toggle - only show for regular events, not available slots, and not private events */}
                {watchedType !== "available" && watchedVisibility !== "only_me" && (
                  <FormField
                    control={form.control}
                    name="openToJoin"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                        <div className="space-y-0.5">
                          <FormLabel className="text-sm">Open to Join?</FormLabel>
                          <p className="text-xs text-muted-foreground">Allow friends to join this event</p>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            disabled={isReadOnly}
                            data-testid="switch-open-to-join"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                )}

                {/* Visibility + Recurrence — side by side */}
                <div className="space-y-3 p-3 bg-muted/50 rounded-lg border">
                  <div className="grid grid-cols-2 gap-3">
                    {/* Who can see this */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Users className="w-3.5 h-3.5" />
                        Who can see this?
                      </div>
                      <FormField
                        control={form.control}
                        name="visibility"
                        render={({ field }) => (
                          <FormItem>
                            <Select 
                              onValueChange={(value) => {
                                field.onChange(value);
                                setCurrentVisibility(value);
                                if (value === "only_me") {
                                  form.setValue("openToJoin", false);
                                } else if (value === "all_friends" && watchedType !== "available") {
                                  form.setValue("openToJoin", true);
                                }
                              }} 
                              value={field.value} 
                              disabled={isReadOnly}
                            >
                              <FormControl>
                                <SelectTrigger data-testid="select-visibility" className="bg-background text-foreground border-2 text-xs h-9">
                                  <SelectValue placeholder="Select visibility" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent className="bg-white dark:bg-gray-900 border shadow-lg">
                                <SelectItem value="only_me">Only me (Private)</SelectItem>
                                <SelectItem value="all_friends">All Friends</SelectItem>
                                <SelectItem value="specific_group">Specific Group</SelectItem>
                                <SelectItem value="specific_friends">Specific Friends</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Repeat */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Repeat className="w-3.5 h-3.5" />
                        Repeat
                      </div>
                      <FormField
                        control={form.control}
                        name="recurrenceType"
                        render={({ field }) => (
                          <FormItem>
                            <Select onValueChange={(value) => { field.onChange(value); setCurrentRecurrenceType(value); }} value={field.value || "none"} disabled={isReadOnly}>
                              <FormControl>
                                <SelectTrigger data-testid="select-recurrence" className="bg-background text-foreground border-2 text-xs h-9">
                                  <SelectValue placeholder="Does not repeat" />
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
                    </div>
                  </div>

                  {/* Expanded visibility content */}
                  {watchedVisibility === "specific_group" && (
                    <FormField
                      control={form.control}
                      name="visibleToGroupId"
                      render={({ field }) => (
                        <FormItem>
                          <Select 
                            onValueChange={(val) => field.onChange(val ? Number(val) : null)} 
                            value={field.value?.toString() || ""}
                            disabled={isReadOnly}
                          >
                            <FormControl>
                              <SelectTrigger data-testid="select-group" className="border-2 border-border bg-muted/50 text-foreground font-medium [&>span]:text-foreground">
                                <SelectValue placeholder="Select a group..." />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="bg-white dark:bg-gray-900 border shadow-lg">
                              {groups.map(group => (
                                <SelectItem key={group.id} value={group.id.toString()}>
                                  {group.name} ({group.members.length} members)
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {selectedGroup && watchedVisibility === "specific_group" && (
                    <div className="flex flex-wrap gap-1">
                      {selectedGroup.members.map(m => (
                        <Badge key={m.id} variant="secondary" className="text-xs">
                          {m.firstName || m.email}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {watchedVisibility === "specific_friends" && (
                    <div className="space-y-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-between border-2 border-border bg-muted/50"
                        onClick={() => setShowFriendPickerDialog(true)}
                        disabled={isReadOnly}
                        data-testid="button-open-friend-picker"
                      >
                        <span className="flex items-center gap-2">
                          <Users className="w-4 h-4" />
                          {selectedFriendIds.length === 0
                            ? "Add guests..."
                            : `${selectedFriendIds.length} guest${selectedFriendIds.length === 1 ? '' : 's'}`
                          }
                        </span>
                        <UserPlus className="w-4 h-4 opacity-50" />
                      </Button>
                      {selectedFriendIds.length > 0 && (
                        <div className="space-y-1">
                          {selectedFriendIds.map(friendId => {
                            const f = friends.find(fr => fr.friend?.id === friendId);
                            const name = f?.friend?.firstName
                              || (f?.friend?.username ? `@${f.friend.username}` : null)
                              || f?.friend?.email
                              || "Friend";
                            const initial = (f?.friend?.firstName || f?.friend?.username || f?.friend?.email || "?")[0].toUpperCase();
                            const isInvited = invitedFriendIds.has(friendId);
                            const attendee = existingEvent?.attendees?.find((a: any) => a.userId === friendId);
                            const hasResponded = attendee && attendee.status !== 'invited';
                            return (
                              <div
                                key={friendId}
                                className="flex items-center gap-2 px-2 py-1.5 rounded-md border bg-background"
                                data-testid={`row-guest-${friendId}`}
                              >
                                <Avatar className="w-6 h-6 shrink-0">
                                  <AvatarImage src={f?.friend?.profileImageUrl || undefined} />
                                  <AvatarFallback className="text-[10px]">{initial}</AvatarFallback>
                                </Avatar>
                                <span className="text-sm font-medium flex-1 min-w-0 truncate">{name}</span>
                                {hasResponded ? (
                                  <Badge variant="outline" className="text-[10px] h-5 capitalize">
                                    {attendee.status}
                                  </Badge>
                                ) : (
                                  <div className="inline-flex rounded-md border overflow-hidden text-[11px]" role="group">
                                    <button
                                      type="button"
                                      disabled={isReadOnly}
                                      onClick={() => {
                                        setInvitedFriendIds(prev => {
                                          const next = new Set(prev);
                                          next.delete(friendId);
                                          return next;
                                        });
                                      }}
                                      className={cn(
                                        "px-2 py-0.5 transition-colors",
                                        !isInvited ? "bg-blue-100 text-blue-700 font-medium" : "bg-background text-muted-foreground hover:bg-muted"
                                      )}
                                      data-testid={`button-role-cansee-${friendId}`}
                                      aria-pressed={!isInvited}
                                    >
                                      Can see
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isReadOnly}
                                      onClick={() => {
                                        setInvitedFriendIds(prev => {
                                          const next = new Set(prev);
                                          next.add(friendId);
                                          return next;
                                        });
                                      }}
                                      className={cn(
                                        "px-2 py-0.5 border-l transition-colors",
                                        isInvited ? "bg-purple-600 text-white font-medium" : "bg-background text-muted-foreground hover:bg-muted"
                                      )}
                                      data-testid={`button-role-invited-${friendId}`}
                                      aria-pressed={isInvited}
                                    >
                                      Invited
                                    </button>
                                  </div>
                                )}
                                {!isReadOnly && !hasResponded && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedFriendIds(prev => prev.filter(id => id !== friendId));
                                      setInvitedFriendIds(prev => {
                                        const next = new Set(prev);
                                        next.delete(friendId);
                                        return next;
                                      });
                                      setHasUserMadeChanges(true);
                                    }}
                                    className="text-muted-foreground hover:text-destructive shrink-0"
                                    data-testid={`button-remove-friend-${friendId}`}
                                    aria-label="Remove guest"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          <p className="text-[10px] text-muted-foreground px-1 pt-1">
                            <span className="text-blue-700 font-medium">Can see</span> — shows on their calendar. <span className="text-purple-700 font-medium">Invited</span> — also sends a notification.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {(watchedVisibility === "specific_group" || watchedVisibility === "specific_friends") && (
                    <FormField
                      control={form.control}
                      name="requiresRsvp"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border border-purple-200 bg-purple-50 p-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-purple-600" />
                              <FormLabel className="text-sm font-medium">Request RSVP</FormLabel>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Send formal invitations and track responses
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

                  {/* Expanded recurrence content */}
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
              </>
            )}

            {/* Hide location and description for available time slots */}
            {watchedType !== "available" && (
              <>
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
                      <FormControl>
                        <Input placeholder="Where is this happening?" {...field} disabled={isReadOnly} data-testid="input-location" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Add details..." 
                          className="resize-none" 
                          {...field} 
                          disabled={isReadOnly}
                          data-testid="input-description"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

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
                      Joining event with you ({existingEvent.attendees.length})
                    </span>
                  </span>
                  {showAttendeesList
                    ? <ChevronUp className="w-4 h-4 text-blue-600" />
                    : <ChevronDown className="w-4 h-4 text-blue-600" />}
                </button>
                {showAttendeesList && (
                <div className="space-y-2">
                  {existingEvent.attendees.map(att => (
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

            {/* Personally Invite Specific Friends
                Shown for events when visibility isn't already gated on specific friends
                (in which case the unified guest list at the top handles invites). */}
            {isOwner
              && watchedType === "event"
              && watchedVisibility !== "specific_friends"
              && watchedVisibility !== "only_me" && (
              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2 w-full justify-between"
                  onClick={() => setShowInviteSection(!showInviteSection)}
                  data-testid="button-toggle-invite"
                  disabled={isReadOnly}
                >
                  <span className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4" />
                    Personally invite friends
                    {invitedFriendIds.size > 0 && (
                      <Badge className="bg-purple-600 text-white text-[10px] h-4 px-1.5">
                        {invitedFriendIds.size}
                      </Badge>
                    )}
                  </span>
                  {showInviteSection
                    ? <ChevronUp className="w-4 h-4" />
                    : <ChevronDown className="w-4 h-4" />}
                </Button>

                {showInviteSection && invitableFriends.length > 0 && (
                  <div className="space-y-2 p-3 bg-purple-50 rounded-lg border border-purple-100">
                    <p className="text-[11px] text-purple-900">
                      Selected friends will get a notification about this event.
                      {watchedVisibility === "all_friends" && " They can already see it."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {invitableFriends.map(f => {
                        const displayName =
                          f.friend.firstName ||
                          (f.friend.username ? `@${f.friend.username}` : null) ||
                          f.friend.email ||
                          "Friend";
                        const initial = (f.friend.firstName || f.friend.username || f.friend.email || "?")[0].toUpperCase();
                        const isSelected = invitedFriendIds.has(f.friend.id);
                        return (
                          <button
                            key={f.friend.id}
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => {
                              setInvitedFriendIds(prev => {
                                const next = new Set(prev);
                                if (next.has(f.friend.id)) next.delete(f.friend.id);
                                else next.add(f.friend.id);
                                return next;
                              });
                            }}
                            style={{ touchAction: "manipulation" }}
                            className={cn(
                              "inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium border transition-colors",
                              isSelected
                                ? "bg-purple-600 text-white border-purple-600 hover:bg-purple-700"
                                : "bg-background text-foreground border-input hover:bg-muted"
                            )}
                            data-testid={`button-invite-${f.friend.id}`}
                            aria-pressed={isSelected}
                          >
                            <Avatar className="w-4 h-4">
                              <AvatarImage src={f.friend.profileImageUrl || undefined} />
                              <AvatarFallback className="text-[8px]">{initial}</AvatarFallback>
                            </Avatar>
                            {displayName}
                            {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-muted-foreground italic">
                      Invites are sent when you {existingEvent ? "save changes" : "create the event"}.
                    </p>
                  </div>
                )}
                {showInviteSection && invitableFriends.length === 0 && (
                  <p className="text-xs text-muted-foreground">No friends available to invite.</p>
                )}
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              {isOwner && (
                <>
                  {existingEvent && (
                    <Button 
                      type="button" 
                      variant="destructive" 
                      onClick={onDelete}
                      disabled={isProcessing}
                      className="mr-auto"
                      data-testid="button-delete-event"
                    >
                      Delete Event
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={onClose} data-testid="button-cancel">
                    {isPastEvent ? "Close" : "Cancel"}
                  </Button>
                  {!isPastEvent && (
                    <Button 
                      type="submit" 
                      disabled={isProcessing || (existingEvent && !hasUserMadeChanges)} 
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
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button type="button" variant="outline" className="border-yellow-400 text-yellow-700 hover:bg-yellow-50" onClick={() => onChangeStatus?.('maybe')} disabled={isProcessing} data-testid="button-change-maybe">
                            Change to Maybe
                          </Button>
                          <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing} data-testid="button-leave-event">
                            Leave Event
                          </Button>
                        </div>
                      ) : existingEvent.isAttendee && existingEvent.viewerAttendanceStatus === 'maybe' ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button type="button" className="bg-blue-600 hover:bg-blue-700" onClick={() => onChangeStatus?.('going')} disabled={isProcessing} data-testid="button-change-going">
                            Change to Going
                          </Button>
                          <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing} data-testid="button-leave-event">
                            Leave Event
                          </Button>
                        </div>
                      ) : existingEvent.isAttendee && existingEvent.viewerAttendanceStatus === 'invited' ? (
                        <div className="flex items-center gap-2 flex-wrap">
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
                      ) : existingEvent.openToJoin ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button type="button" className="bg-emerald-600 hover:bg-emerald-700" onClick={onJoin} disabled={isProcessing} data-testid="button-join-event">
                            Join Event
                          </Button>
                          <Button type="button" variant="outline" className="border-yellow-400 text-yellow-700 hover:bg-yellow-50" onClick={() => onChangeStatus?.('maybe')} disabled={isProcessing} data-testid="button-join-maybe">
                            Maybe
                          </Button>
                        </div>
                      ) : (
                        <div className="text-sm text-muted-foreground italic flex items-center">
                          This event is private.
                        </div>
                      )}
                      <Button type="button" variant="outline" onClick={onClose} className="ml-2" data-testid="button-close">Close</Button>
                    </>
                  )}
                </>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>

      {/* Friend Picker Dialog */}
      <Dialog open={showFriendPickerDialog} onOpenChange={setShowFriendPickerDialog}>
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
                onClick={() => setShowFriendPickerDialog(false)}
                data-testid="button-done-friends"
              >
                Done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send Updated Message Dialog */}
      <Dialog open={showSendUpdatedDialog} onOpenChange={setShowSendUpdatedDialog}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Send updated message?</DialogTitle>
            <DialogDescription>
              Would you like to notify your guests about the updated message?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={async () => {
                if (pendingEditId && pendingEditContent) {
                  try {
                    await updateMessage.mutateAsync({ id: pendingEditId, content: pendingEditContent, notifyAttendees: false });
                    setEditingMessageId(null);
                    setEditingMessageText("");
                    setShowSendUpdatedDialog(false);
                  } catch {
                    toast({ title: "Failed to update message", variant: "destructive" });
                  }
                }
              }}
            >
              Just Save
            </Button>
            <Button
              onClick={async () => {
                if (pendingEditId && pendingEditContent) {
                  try {
                    await updateMessage.mutateAsync({ id: pendingEditId, content: pendingEditContent, notifyAttendees: true });
                    setEditingMessageId(null);
                    setEditingMessageText("");
                    setShowSendUpdatedDialog(false);
                    toast({ title: "Message updated and guests notified" });
                  } catch {
                    toast({ title: "Failed to update message", variant: "destructive" });
                  }
                }
              }}
            >
              Yes, Notify Guests
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
