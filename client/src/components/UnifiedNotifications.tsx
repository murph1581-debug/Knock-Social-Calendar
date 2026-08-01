import { useEffect, useState, useRef } from "react";
import { format, parseISO } from "date-fns";
import { Bell, Check, X, Calendar, Clock, Users, MapPin, HelpCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useNotifications } from "@/hooks/use-notifications";
import { useHangouts, type HangoutRequestWithRequester } from "@/hooks/use-hangouts";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { motion, useMotionValue, useTransform, PanInfo } from "framer-motion";

interface SwipeableNotificationProps {
  children: React.ReactNode;
  onDismiss: () => void;
  onDelete?: () => void;
  testId: string;
}

function SwipeableNotification({ children, onDismiss, onDelete, testId }: SwipeableNotificationProps) {
  const x = useMotionValue(0);
  const opacity = useTransform(x, [0, 100], [1, 0]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);
  
  const hasDismissAction = onDismiss.toString() !== '() => {}';

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const handleDragEnd = (_: any, info: PanInfo) => {
    if (info.offset.x > 100) {
      if (onDelete) {
        onDelete();
      } else {
        onDismiss();
      }
    }
  };

  return (
    <div ref={containerRef} className="relative overflow-hidden" data-testid={testId}>
      <motion.div
        drag={isMobile ? "x" : false}
        dragConstraints={{ left: 0, right: 150 }}
        dragElastic={0.1}
        onDragEnd={handleDragEnd}
        style={{ x, opacity }}
        className="relative"
      >
        <div className="flex items-start">
          <div className="flex-1">
            {children}
          </div>
          {!isMobile && (
            <div className="flex flex-col gap-1 shrink-0 mt-3 mr-2">
              {onDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={onDelete}
                  data-testid={`button-delete-${testId}`}
                  title="Delete notification"
                >
                  <Trash2 className="h-5 w-5" />
                </Button>
              )}
              {!onDelete && hasDismissAction && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onDismiss}
                  data-testid={`button-dismiss-${testId}`}
                  title="Dismiss"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
        </div>
      </motion.div>
      {isMobile && (
        <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-red-500/20 to-transparent pointer-events-none opacity-0 transition-opacity" />
      )}
    </div>
  );
}

type NotificationType = 
  | { type: 'hangout_request'; data: HangoutRequestWithRequester }
  | { type: 'accepted_hangout'; data: HangoutRequestWithRequester }
  | { type: 'rsvp_invite'; data: any }
  | { type: 'event_change'; data: any }
  | { type: 'availability_knock'; data: any }
  | { type: 'event_join'; data: any }
  | { type: 'event_share'; data: any }
  | { type: 'event_comment'; data: any }
  | { type: 'friend_request'; data: any }
  | { type: 'friend_accepted'; data: any };

interface UnifiedNotificationsProps {
  /** Navigate the calendar to an event referenced by a notification */
  onOpenEvent?: (eventId: number, eventDate: Date, eventUserId: string, entryType: string) => void;
}

export function UnifiedNotifications({ onOpenEvent }: UnifiedNotificationsProps = {}) {
  const { hangoutRequests, acceptedHangouts, specificEvents, eventChanges, availabilityKnocks, eventJoins, eventSharesReceived, eventComments, pendingRecommendations, friendRequests, acceptedFriends, refetch: refetchNotifications, markEventChangeRead, markAvailabilityKnockRead, markHangoutNotified, markEventJoinRead, markEventShareRead, markEventCommentRead, markAllRead, markFriendAcceptedRead, respondFriendRequest, isRespondingFriendRequest, deleteEventJoin, deleteEventShare, deleteEventComment, deleteEventChange, deleteAvailabilityKnock } = useNotifications();
  const { respondToRequest, isResponding } = useHangouts();
  const { toast } = useToast();
  const { user } = useAuth();
  const [previousCount, setPreviousCount] = useState(0);
  const [acceptDialogOpen, setAcceptDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<HangoutRequestWithRequester | null>(null);
  const [openToOthers, setOpenToOthers] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

  // Tapping an event notification jumps to that event on the calendar
  const openEventFromNotification = (event: any) => {
    if (!onOpenEvent || !event?.id || !event?.startTime || !event?.userId) return;
    setPopoverOpen(false);
    onOpenEvent(event.id, new Date(event.startTime as unknown as string), event.userId, event.type || 'event');
  };

  const rsvpMutation = useMutation({
    mutationFn: async ({ eventId, status }: { eventId: number; status: "going" | "maybe" | "declined" }) => {
      const res = await apiRequest("POST", `/api/calendar/${eventId}/rsvp`, { status });
      return res.json();
    },
    onSuccess: (_, variables) => {
      const statusLabels = { going: "Yes", maybe: "Maybe", declined: "No" };
      toast({
        title: "RSVP sent!",
        description: `You responded "${statusLabels[variables.status]}" to the invitation`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/calendar"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to send RSVP response",
        variant: "destructive",
      });
    },
  });

  // Show any event the user was personally invited to (attendee status
  // 'invited'), whether or not the host turned on "Request RSVP". Being
  // invited always fires a push, so it must also surface in the bell.
  const rsvpEvents = specificEvents.filter(event => {
    const userAttendee = event.attendees?.find(a => a.userId === user?.id);
    return userAttendee?.status === "invited";
  });

  const allNotifications: NotificationType[] = [
    ...hangoutRequests.map(r => ({ type: 'hangout_request' as const, data: r })),
    ...acceptedHangouts.map(r => ({ type: 'accepted_hangout' as const, data: r })),
    ...rsvpEvents.map(e => ({ type: 'rsvp_invite' as const, data: e })),
    ...eventChanges.map(c => ({ type: 'event_change' as const, data: c })),
    ...availabilityKnocks.map(k => ({ type: 'availability_knock' as const, data: k })),
    ...eventJoins.map(j => ({ type: 'event_join' as const, data: j })),
    ...eventSharesReceived.map(s => ({ type: 'event_share' as const, data: s })),
    ...eventComments.map(c => ({ type: 'event_comment' as const, data: c })),
    ...friendRequests.map(f => ({ type: 'friend_request' as const, data: f })),
    ...acceptedFriends.map(f => ({ type: 'friend_accepted' as const, data: f })),
  ];

  const totalNotifications = allNotifications.length;
  
  // Count only unread notifications for the badge
  const unreadCount = 
    hangoutRequests.length + // Pending requests are always "unread"
    acceptedHangouts.filter(h => !h.requesterNotified).length +
    rsvpEvents.length + // RSVP invites are always "unread" until responded
    eventChanges.filter(c => !c.isRead).length +
    availabilityKnocks.filter(k => !k.isRead).length +
    eventJoins.filter(j => !j.isRead).length +
    eventSharesReceived.filter(s => !s.isRead).length +
    eventComments.filter(c => !c.isRead).length +
    friendRequests.length + // Incoming friend requests are always "unread"
    acceptedFriends.length + // Accepted-friend notifications not yet acknowledged
    (pendingRecommendations.length > 0 ? 1 : 0); // 1 if any recommendations pending
  
  // Helper to check if a notification is read
  const isNotificationRead = (notification: NotificationType): boolean => {
    switch (notification.type) {
      case 'hangout_request':
        return false; // Pending requests are always unread
      case 'accepted_hangout':
        return notification.data.requesterNotified === true;
      case 'rsvp_invite':
        return false; // RSVP invites are always unread until responded
      case 'event_change':
        return notification.data.isRead === true;
      case 'availability_knock':
        return notification.data.isRead === true;
      case 'event_join':
        return notification.data.isRead === true;
      case 'event_share':
        return notification.data.isRead === true;
      case 'event_comment':
        return notification.data.isRead === true;
      case 'friend_request':
        return false; // Incoming requests are always unread until responded
      case 'friend_accepted':
        return false; // Disappears once acknowledged
      default:
        return false;
    }
  };

  useEffect(() => {
    if (totalNotifications > previousCount && previousCount > 0) {
      try {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const playKnock = (delay: number) => {
          const oscillator = audioContext.createOscillator();
          const gainNode = audioContext.createGain();
          oscillator.connect(gainNode);
          gainNode.connect(audioContext.destination);
          oscillator.frequency.value = 400;
          oscillator.type = 'sine';
          gainNode.gain.setValueAtTime(0.3, audioContext.currentTime + delay);
          gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + delay + 0.1);
          oscillator.start(audioContext.currentTime + delay);
          oscillator.stop(audioContext.currentTime + delay + 0.1);
        };
        playKnock(0);
        playKnock(0.15);
      } catch (e) {
        // Ignore audio errors
      }

      toast({
        title: "Knock knock!",
        description: "You have new notifications!",
      });
    }
    setPreviousCount(totalNotifications);
  }, [totalNotifications, previousCount, toast]);

  const openAcceptDialog = (request: HangoutRequestWithRequester) => {
    setSelectedRequest(request);
    setOpenToOthers(false);
    setAcceptDialogOpen(true);
  };

  const handleConfirmAccept = () => {
    if (!selectedRequest) return;
    
    respondToRequest({ 
      id: selectedRequest.id, 
      status: "accepted",
      openToOthers 
    }, {
      onSuccess: () => {
        toast({
          title: "Hangout confirmed!",
          description: openToOthers 
            ? "The event has been added and is open for other friends to join" 
            : "The event has been added to both calendars",
        });
        setAcceptDialogOpen(false);
        setSelectedRequest(null);
      },
      onError: (error: Error) => {
        toast({
          title: "Error",
          description: error.message || "Failed to accept hangout request",
          variant: "destructive",
        });
      },
    });
  };

  const handleDecline = (id: number) => {
    respondToRequest({ id, status: "declined" });
  };

  const handleDismissAcceptedHangout = (id: number) => {
    markHangoutNotified(id);
  };

  const renderNotification = (notification: NotificationType, index: number) => {
    switch (notification.type) {
      case 'hangout_request': {
        const request = notification.data;
        const proposedStart = parseISO(request.proposedStartTime as unknown as string);
        return (
          <SwipeableNotification
            key={`hangout-${request.id}`}
            testId={`hangout-request-${request.id}`}
            onDismiss={() => handleDecline(request.id)}
          >
            <div className="p-3 border-b">
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={request.requester.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(request.requester.firstName || request.requester.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">
                    {request.requester.firstName || "Someone"} wants to hang out
                  </p>
                  <p className="text-sm font-semibold text-primary truncate">
                    {request.title}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                    <Clock className="w-3 h-3" />
                    {format(proposedStart, "EEE, MMM d")} at {format(proposedStart, "h:mm a")}
                  </div>
                </div>
              </div>
              
              <div className="flex gap-2 mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => handleDecline(request.id)}
                  disabled={isResponding}
                  data-testid={`button-decline-${request.id}`}
                >
                  <X className="w-4 h-4 mr-1" />
                  Decline
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => openAcceptDialog(request)}
                  disabled={isResponding}
                  data-testid={`button-accept-${request.id}`}
                >
                  <Check className="w-4 h-4 mr-1" />
                  Accept
                </Button>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'accepted_hangout': {
        const request = notification.data;
        const proposedStart = parseISO(request.proposedStartTime as unknown as string);
        return (
          <SwipeableNotification
            key={`accepted-${request.id}`}
            testId={`hangout-accepted-${request.id}`}
            onDismiss={() => {}}
            onDelete={() => handleDismissAcceptedHangout(request.id)}
          >
            <div className="p-3 border-b bg-green-50 dark:bg-green-900/20">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-full bg-green-100 dark:bg-green-800 flex items-center justify-center">
                  <Check className="w-5 h-5 text-green-600 dark:text-green-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-green-700 dark:text-green-400">
                    Hangout accepted!
                  </p>
                  <p className="text-sm font-semibold text-primary truncate">
                    {request.title}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                    <Clock className="w-3 h-3" />
                    {format(proposedStart, "EEE, MMM d")} at {format(proposedStart, "h:mm a")}
                  </div>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'rsvp_invite': {
        const event = notification.data;
        const eventStart = parseISO(event.startTime as unknown as string);
        const eventEnd = event.endTime ? parseISO(event.endTime as unknown as string) : eventStart;
        const isPastEvent = eventEnd < new Date();
        return (
          <SwipeableNotification
            key={`rsvp-${event.id}`}
            testId={`event-invite-${event.id}`}
            onDismiss={() => rsvpMutation.mutate({ eventId: event.id, status: "declined" })}
          >
            <div className="p-3 border-b">
              <div
                className="flex items-start gap-3 cursor-pointer"
                onClick={() => openEventFromNotification(event)}
                data-testid={`link-event-invite-${event.id}`}
              >
                <Avatar className="h-10 w-10">
                  <AvatarImage src={event.host?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(event.host?.firstName || event.host?.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-muted-foreground">
                    {event.host?.firstName || "Someone"} invited you
                  </p>
                  <p className="font-semibold truncate">
                    {event.title}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                    <Clock className="w-3 h-3" />
                    {format(eventStart, "EEE, MMM d")} at {format(eventStart, "h:mm a")}
                  </div>
                  {event.location && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="w-3 h-3" />
                      {event.location}
                    </div>
                  )}
                </div>
              </div>
              
              {isPastEvent ? (
                <div
                  className="mt-3 text-xs text-muted-foreground bg-muted rounded-md px-3 py-2"
                  data-testid={`rsvp-past-${event.id}`}
                >
                  This event has already passed. Swipe to dismiss.
                </div>
              ) : (
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-red-600 border-red-200"
                    onClick={() => rsvpMutation.mutate({ eventId: event.id, status: "declined" })}
                    disabled={rsvpMutation.isPending}
                    data-testid={`rsvp-no-${event.id}`}
                  >
                    <X className="w-4 h-4 mr-1" />
                    No
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-amber-600 border-amber-200"
                    onClick={() => rsvpMutation.mutate({ eventId: event.id, status: "maybe" })}
                    disabled={rsvpMutation.isPending}
                    data-testid={`rsvp-maybe-${event.id}`}
                  >
                    <HelpCircle className="w-4 h-4 mr-1" />
                    Maybe
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => rsvpMutation.mutate({ eventId: event.id, status: "going" })}
                    disabled={rsvpMutation.isPending}
                    data-testid={`rsvp-yes-${event.id}`}
                  >
                    <Check className="w-4 h-4 mr-1" />
                    Yes
                  </Button>
                </div>
              )}
            </div>
          </SwipeableNotification>
        );
      }

      case 'event_join': {
        const join = notification.data;
        const eventStart = new Date(join.event?.startTime as unknown as string);
        return (
          <SwipeableNotification
            key={`join-${join.id}`}
            testId={`event-join-${join.id}`}
            onDismiss={() => markEventJoinRead(join.id)}
            onDelete={() => deleteEventJoin(join.id)}
          >
            <div
              className="p-3 border-b bg-blue-50 dark:bg-blue-900/20 cursor-pointer"
              onClick={() => openEventFromNotification(join.event)}
              data-testid={`link-event-join-${join.id}`}
            >
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={join.joiner?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(join.joiner?.username || join.joiner?.firstName || join.joiner?.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-blue-700 dark:text-blue-400">
                    {join.joiner?.username || join.joiner?.firstName || "Someone"} joined your event!
                  </p>
                  <p className="text-sm font-semibold text-primary truncate">
                    {join.event?.title}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                    <Clock className="w-3 h-3" />
                    {format(eventStart, "EEE, MMM d")} at {format(eventStart, "h:mm a")}
                  </div>
                  <Badge variant="secondary" className="mt-1 text-xs">
                    {join.joinerStatus === "going" ? "Going" : "Maybe"}
                  </Badge>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'event_share': {
        const share = notification.data;
        const shareEventStart = new Date(share.event?.startTime as unknown as string);
        return (
          <SwipeableNotification
            key={`share-${share.id}`}
            testId={`event-share-${share.id}`}
            onDismiss={() => markEventShareRead(share.id)}
            onDelete={() => deleteEventShare(share.id)}
          >
            <div
              className="p-3 border-b bg-purple-50 dark:bg-purple-900/20 cursor-pointer"
              onClick={() => openEventFromNotification(share.event)}
              data-testid={`link-event-share-${share.id}`}
            >
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={share.sharer?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(share.sharer?.username || share.sharer?.firstName || share.sharer?.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-purple-700 dark:text-purple-400">
                    {share.sharer?.username || share.sharer?.firstName || "Someone"} shared an event with you!
                  </p>
                  <p className="text-sm font-semibold text-primary truncate" data-testid={`text-shared-event-title-${share.id}`}>
                    {share.event?.title}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                    <Clock className="w-3 h-3" />
                    {format(shareEventStart, "EEE, MMM d")} at {format(shareEventStart, "h:mm a")}
                  </div>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'event_comment': {
        const comment = notification.data;
        const commentEventStart = new Date(comment.event?.startTime as unknown as string);
        const commenterName = comment.commenter?.username || comment.commenter?.firstName || "Someone";
        return (
          <SwipeableNotification
            key={`comment-${comment.id}`}
            testId={`event-comment-${comment.id}`}
            onDismiss={() => markEventCommentRead(comment.id)}
            onDelete={() => deleteEventComment(comment.id)}
          >
            <div
              className="p-3 border-b bg-amber-50 dark:bg-amber-900/20 cursor-pointer"
              onClick={() => openEventFromNotification(comment.event)}
              data-testid={`link-event-comment-${comment.id}`}
            >
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={comment.commenter?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(comment.commenter?.username || comment.commenter?.firstName || comment.commenter?.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-amber-700 dark:text-amber-400">
                    {commenterName} commented on {comment.event?.title}
                  </p>
                  {comment.message?.content && (
                    <p className="text-sm text-muted-foreground truncate" data-testid={`text-comment-preview-${comment.id}`}>
                      "{comment.message.content}"
                    </p>
                  )}
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                    <Clock className="w-3 h-3" />
                    {format(commentEventStart, "EEE, MMM d")} at {format(commentEventStart, "h:mm a")}
                  </div>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'availability_knock': {
        const knock = notification.data;
        return (
          <SwipeableNotification
            key={`knock-${knock.id}`}
            testId={`availability-knock-${knock.id}`}
            onDismiss={() => markAvailabilityKnockRead(knock.id)}
            onDelete={() => deleteAvailabilityKnock(knock.id)}
          >
            <div className="p-3 border-b">
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={knock.requester?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(knock.requester?.username || knock.requester?.firstName || knock.requester?.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">
                    {knock.requester?.username || knock.requester?.firstName || "Someone"} is requesting that you make some available time
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    They want to hang out with you!
                  </p>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'event_change': {
        const change = notification.data;
        const oldStart = new Date(change.oldStartTime as unknown as string);
        const newStart = new Date(change.newStartTime as unknown as string);
        const oldEnd = new Date(change.oldEndTime as unknown as string);
        const newEnd = new Date(change.newEndTime as unknown as string);
        return (
          <SwipeableNotification
            key={`change-${change.id}`}
            testId={`event-change-${change.id}`}
            onDismiss={() => markEventChangeRead(change.id)}
            onDelete={() => deleteEventChange(change.id)}
          >
            <div
              className="p-3 border-b cursor-pointer"
              onClick={() => openEventFromNotification(change.event)}
              data-testid={`link-event-change-${change.id}`}
            >
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={change.host?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {(change.host?.username || change.host?.firstName || change.host?.email || "?")[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">
                    {change.event?.title} - Time Changed
                  </p>
                  <p className="text-xs text-muted-foreground">
                    by {change.host?.username || change.host?.firstName || "Host"}
                  </p>
                  <div className="mt-2 space-y-1 text-xs">
                    <div className="flex items-center gap-1 text-red-500 line-through">
                      <Clock className="w-3 h-3" />
                      {format(oldStart, "EEE, MMM d")} at {format(oldStart, "h:mm a")} - {format(oldEnd, "h:mm a")}
                    </div>
                    <div className="flex items-center gap-1 text-green-600 font-medium">
                      <Clock className="w-3 h-3" />
                      {format(newStart, "EEE, MMM d")} at {format(newStart, "h:mm a")} - {format(newEnd, "h:mm a")}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'friend_request': {
        const fr = notification.data;
        const name = fr.friend?.username || fr.friend?.firstName || fr.friend?.email || "Someone";
        return (
          <SwipeableNotification
            key={`friend-request-${fr.id}`}
            testId={`friend-request-${fr.id}`}
            onDismiss={() => {}}
          >
            <div className="p-3 border-b">
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={fr.friend?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {name[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">
                    {name} wants to be your friend
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Accept to see each other's availability
                  </p>
                </div>
              </div>
              <div className="flex gap-2 mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-red-600 border-red-200"
                  disabled={isRespondingFriendRequest}
                  onClick={() => respondFriendRequest({ id: fr.id, status: "rejected" })}
                  data-testid={`button-decline-friend-${fr.id}`}
                >
                  <X className="w-4 h-4 mr-1" />
                  Decline
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={isRespondingFriendRequest}
                  onClick={() => respondFriendRequest({ id: fr.id, status: "accepted" })}
                  data-testid={`button-accept-friend-${fr.id}`}
                >
                  <Check className="w-4 h-4 mr-1" />
                  Accept
                </Button>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      case 'friend_accepted': {
        const fa = notification.data;
        const name = fa.friend?.username || fa.friend?.firstName || fa.friend?.email || "Someone";
        return (
          <SwipeableNotification
            key={`friend-accepted-${fa.id}`}
            testId={`friend-accepted-${fa.id}`}
            onDismiss={() => markFriendAcceptedRead(fa.id)}
            onDelete={() => markFriendAcceptedRead(fa.id)}
          >
            <div className="p-3 border-b bg-green-50 dark:bg-green-900/20">
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={fa.friend?.profileImageUrl || undefined} />
                  <AvatarFallback>
                    {name[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-green-700 dark:text-green-400">
                    You and {name} can now see each other's availability
                  </p>
                </div>
              </div>
            </div>
          </SwipeableNotification>
        );
      }

      default:
        return null;
    }
  };

  const handlePopoverOpenChange = (open: boolean) => {
    setPopoverOpen(open);
    if (!open && totalNotifications > 0) {
      markAllRead();
    }
  };

  return (
    <>
      <Popover modal open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
        <PopoverTrigger asChild>
          <Button 
            variant="ghost" 
            size="icon" 
            className="relative"
            data-testid="button-notifications"
          >
            <Bell className="w-5 h-5 stroke-[2.5]" />
            {unreadCount > 0 && (
              <Badge 
                className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-xs"
                variant="destructive"
              >
                {unreadCount}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-96 p-0 bg-white dark:bg-gray-900 border shadow-lg" align="end">
          <div className="p-3 border-b flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">Notifications</h3>
              <p className="text-xs text-muted-foreground mt-1">
                {totalNotifications === 0 
                  ? "No notifications" 
                  : unreadCount > 0 
                    ? `${unreadCount} new, ${totalNotifications} total`
                    : `${totalNotifications} notification${totalNotifications === 1 ? '' : 's'}`}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-xs"
                  onClick={() => markAllRead()}
                  data-testid="button-mark-all-read"
                >
                  Mark all read
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => handlePopoverOpenChange(false)}
                aria-label="Close notifications"
                data-testid="button-close-notifications"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
          
          <div className="overflow-y-auto overscroll-contain" style={{ maxHeight: "min(70vh, 520px)" }}>
            {totalNotifications === 0 && pendingRecommendations.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">You're all caught up!</p>
              </div>
            ) : (
              <div>
                {/* Pending friend recommendations — aggregate banner */}
                {pendingRecommendations.length > 0 && (
                  <div className="p-3 border-b bg-purple-50 dark:bg-purple-950/30" data-testid="friend-recommendations-banner">
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-900 flex items-center justify-center">
                        <Users className="w-5 h-5 text-purple-600 dark:text-purple-300" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm text-purple-800 dark:text-purple-200">
                          {pendingRecommendations.length === 1
                            ? "1 friend suggestion waiting"
                            : `${pendingRecommendations.length} friend suggestions waiting`}
                        </p>
                        <p className="text-xs text-purple-600 dark:text-purple-400 mt-0.5">
                          Open the Friends panel to review and accept
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                {allNotifications.map((notification, index) => (
                  <div 
                    key={`wrapper-${index}`} 
                    className={isNotificationRead(notification) ? "saturate-[0.85]" : ""}
                  >
                    {renderNotification(notification, index)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Dialog open={acceptDialogOpen} onOpenChange={setAcceptDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Accept Hangout Request</DialogTitle>
            <DialogDescription>
              {selectedRequest && (
                <>
                  {selectedRequest.requester.firstName || "Someone"} wants to {selectedRequest.title} with you on{" "}
                  {format(parseISO(selectedRequest.proposedStartTime as unknown as string), "EEEE, MMMM d")} at{" "}
                  {format(parseISO(selectedRequest.proposedStartTime as unknown as string), "h:mm a")}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-muted-foreground" />
                <div>
                  <Label htmlFor="open-to-others" className="font-medium">Open to other friends</Label>
                  <p className="text-sm text-muted-foreground">
                    Allow other friends to see and join this hangout
                  </p>
                </div>
              </div>
              <Switch
                id="open-to-others"
                checked={openToOthers}
                onCheckedChange={setOpenToOthers}
                data-testid="switch-open-to-others"
              />
            </div>
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setAcceptDialogOpen(false)}
              data-testid="button-cancel-accept"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleConfirmAccept}
              disabled={isResponding}
              data-testid="button-confirm-accept"
            >
              {isResponding ? "Confirming..." : "Confirm Hangout"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
