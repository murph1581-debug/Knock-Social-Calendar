import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { Bell, Check, X, Calendar, Clock, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useHangouts, type HangoutRequestWithRequester } from "@/hooks/use-hangouts";
import { useToast } from "@/hooks/use-toast";

export function HangoutNotifications() {
  const { hangoutRequests, respondToRequest, isResponding } = useHangouts();
  const { toast } = useToast();
  const [previousCount, setPreviousCount] = useState(0);
  const [acceptDialogOpen, setAcceptDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<HangoutRequestWithRequester | null>(null);
  const [openToOthers, setOpenToOthers] = useState(false);

  // Play knock sound when new requests come in
  useEffect(() => {
    if (hangoutRequests.length > previousCount && previousCount > 0) {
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
        description: "Someone wants to hang out with you!",
      });
    }
    setPreviousCount(hangoutRequests.length);
  }, [hangoutRequests.length, previousCount, toast]);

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

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button 
            variant="ghost" 
            size="icon" 
            className="relative"
            data-testid="button-hangout-notifications"
          >
            <Bell className="w-5 h-5" />
            {hangoutRequests.length > 0 && (
              <Badge 
                className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-xs"
                variant="destructive"
              >
                {hangoutRequests.length}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0 bg-card border shadow-lg" align="end">
          <div className="p-3 border-b">
            <h3 className="font-semibold">Hangout Requests</h3>
            <p className="text-sm text-muted-foreground">
              {hangoutRequests.length === 0 
                ? "No pending requests" 
                : `${hangoutRequests.length} pending request${hangoutRequests.length > 1 ? 's' : ''}`
              }
            </p>
          </div>
          
          <ScrollArea className="max-h-80">
            {hangoutRequests.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No hangout requests yet</p>
              </div>
            ) : (
              <div className="divide-y">
                {hangoutRequests.map((request) => {
                  const proposedStart = parseISO(request.proposedStartTime as unknown as string);
                  const proposedEnd = parseISO(request.proposedEndTime as unknown as string);
                  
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
