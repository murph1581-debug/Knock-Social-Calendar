import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { Bell, Check, X, Calendar, Clock, Users, MapPin, HelpCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNotifications } from "@/hooks/use-notifications";
import { useHangouts, type HangoutRequestWithRequester } from "@/hooks/use-hangouts";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";

export function UnifiedNotifications() {
  const { hangoutRequests, acceptedHangouts, specificEvents, eventChanges, availabilityKnocks, eventJoins, refetch: refetchNotifications, markEventChangeRead, markAvailabilityKnockRead, markHangoutNotified, markEventJoinRead } = useNotifications();
  const { respondToRequest, isResponding } = useHangouts();
  const { toast } = useToast();
  const { user } = useAuth();
  const [previousCount, setPreviousCount] = useState(0);
  const [acceptDialogOpen, setAcceptDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<HangoutRequestWithRequester | null>(null);
  const [openToOthers, setOpenToOthers] = useState(false);

  // RSVP response mutation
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

  // Filter events that require RSVP where user hasn't responded yet
  const rsvpEvents = specificEvents.filter(event => {
    if (!(event as any).requiresRsvp) return false;
    const userAttendee = event.attendees?.find(a => a.userId === user?.id);
    return userAttendee?.status === "invited";
  });

  // Events that don't require RSVP or user has already responded
  const otherEvents = specificEvents.filter(event => {
    if (!(event as any).requiresRsvp) return true;
    const userAttendee = event.attendees?.find(a => a.userId === user?.id);
    return userAttendee?.status !== "invited";
  });

  const totalNotifications = hangoutRequests.length + acceptedHangouts.length + rsvpEvents.length + eventChanges.length + availabilityKnocks.length + eventJoins.length;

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
    // Silently decline - no notification to the requester and no toast for the decliner
    respondToRequest({ id, status: "declined" });
  };

  const handleDismissAcceptedHangout = (id: number) => {
    markHangoutNotified(id);
  };

  return (
    <>
      <Popover modal>
        <PopoverTrigger asChild>
          <Button 
            variant="ghost" 
            size="icon" 
            className="relative"
            data-testid="button-notifications"
          >
            <Bell className="w-5 h-5 stroke-[2.5]" />
            {totalNotifications > 0 && (
              <Badge 
                className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-xs"
                variant="destructive"
              >
                {totalNotifications}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-96 p-0 bg-white dark:bg-gray-900 border shadow-lg" align="end">
          <Tabs defaultValue="hangouts" className="w-full">
            <div className="p-3 border-b">
              <h3 className="font-semibold mb-2">Notifications</h3>
              <TabsList className="w-full">
                <TabsTrigger value="hangouts" className="flex-1" data-testid="tab-hangouts">
                  Hangouts {(hangoutRequests.length + acceptedHangouts.length) > 0 && `(${hangoutRequests.length + acceptedHangouts.length})`}
                </TabsTrigger>
                <TabsTrigger value="invites" className="flex-1" data-testid="tab-invites">
                  Invites {rsvpEvents.length > 0 && `(${rsvpEvents.length})`}
                </TabsTrigger>
                <TabsTrigger value="updates" className="flex-1" data-testid="tab-updates">
                  Updates {(eventChanges.length + availabilityKnocks.length + eventJoins.length) > 0 && `(${eventChanges.length + availabilityKnocks.length + eventJoins.length})`}
                </TabsTrigger>
              </TabsList>
            </div>
            
            <TabsContent value="hangouts" className="m-0">
              <ScrollArea className="max-h-80">
                {hangoutRequests.length === 0 && acceptedHangouts.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No hangout requests</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {/* Accepted hangouts - show notification that friend accepted */}
                    {acceptedHangouts.map((request) => {
                      const proposedStart = parseISO(request.proposedStartTime as unknown as string);
                      
                      return (
                        <div key={`accepted-${request.id}`} className="p-3 bg-green-50 dark:bg-green-900/20" data-testid={`hangout-accepted-${request.id}`}>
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
                          
                          <div className="flex gap-2 mt-3">
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex-1"
                              onClick={() => handleDismissAcceptedHangout(request.id)}
                              data-testid={`button-dismiss-${request.id}`}
                            >
                              <Check className="w-4 h-4 mr-1" />
                              Got it!
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    
                    {/* Incoming hangout requests */}
                    {hangoutRequests.map((request) => {
                      const proposedStart = parseISO(request.proposedStartTime as unknown as string);
                      
                      return (
                        <div key={request.id} className="p-3" data-testid={`hangout-request-${request.id}`}>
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
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            <TabsContent value="invites" className="m-0">
              <ScrollArea className="max-h-80">
                {rsvpEvents.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No event invites</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {rsvpEvents.map((event) => {
                      const eventStart = parseISO(event.startTime as unknown as string);
                      
                      return (
                        <div key={event.id} className="p-3" data-testid={`event-invite-${event.id}`}>
                          <div className="flex items-start gap-3">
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
                          
                          {/* RSVP Response Buttons */}
                          <div className="flex gap-2 mt-3">
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex-1 text-red-600 border-red-200 hover:bg-red-50"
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
                              className="flex-1 text-amber-600 border-amber-200 hover:bg-amber-50"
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
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            <TabsContent value="updates" className="m-0">
              <ScrollArea className="max-h-80">
                {eventChanges.length === 0 && availabilityKnocks.length === 0 && eventJoins.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <RefreshCw className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No updates</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {/* Event Join Notifications */}
                    {eventJoins.map((join) => {
                      const eventStart = new Date(join.event?.startTime as unknown as string);
                      return (
                        <div key={`join-${join.id}`} className="p-3 bg-blue-50 dark:bg-blue-900/20" data-testid={`event-join-${join.id}`}>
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
                          
                          <div className="flex justify-end mt-3">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => markEventJoinRead(join.id)}
                              data-testid={`dismiss-join-${join.id}`}
                            >
                              <Check className="w-4 h-4 mr-1" />
                              Got it
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    {availabilityKnocks.map((knock) => (
                      <div key={`knock-${knock.id}`} className="p-3" data-testid={`availability-knock-${knock.id}`}>
                        <div className="flex items-start gap-3">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={knock.requester?.profileImageUrl || undefined} />
                            <AvatarFallback>
                              {(knock.requester?.username || knock.requester?.firstName || knock.requester?.email || "?")[0].toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">
                              {knock.requester?.username || knock.requester?.firstName || "Someone"} is requesting that you make some available time on your calendar
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              They want to hang out with you!
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex justify-end mt-3">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => markAvailabilityKnockRead(knock.id)}
                            data-testid={`dismiss-knock-${knock.id}`}
                          >
                            <Check className="w-4 h-4 mr-1" />
                            Got it
                          </Button>
                        </div>
                      </div>
                    ))}
                    {eventChanges.map((change) => {
                      const oldStart = new Date(change.oldStartTime as unknown as string);
                      const newStart = new Date(change.newStartTime as unknown as string);
                      const oldEnd = new Date(change.oldEndTime as unknown as string);
                      const newEnd = new Date(change.newEndTime as unknown as string);
                      
                      return (
                        <div key={change.id} className="p-3" data-testid={`event-change-${change.id}`}>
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
                          
                          <div className="flex justify-end mt-3">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => markEventChangeRead(change.id)}
                              data-testid={`dismiss-change-${change.id}`}
                            >
                              <Check className="w-4 h-4 mr-1" />
                              Got it
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </PopoverContent>
      </Popover>

      {/* Accept Hangout Dialog */}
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
