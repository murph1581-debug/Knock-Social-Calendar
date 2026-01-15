import { format } from "date-fns";
import { Calendar, Clock, MapPin, Users, Star, Hand } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTodayEvents } from "@/hooks/use-notifications";
import { useAuth } from "@/hooks/use-auth";

type TodayEventsDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onEventClick?: (eventId: number, eventDate: Date, userId: string) => void;
};

export function TodayEventsDialog({ isOpen, onClose, onEventClick }: TodayEventsDialogProps) {
  const { todayEvents, isLoading } = useTodayEvents();
  const { user } = useAuth();

  // Separate events from available slots
  const events = todayEvents.filter(e => e.type === 'event');
  const friendAvailability = todayEvents.filter(e => e.type === 'available' && e.userId !== user?.id);
  const ownAvailability = todayEvents.filter(e => e.type === 'available' && e.userId === user?.id);

  const sortedEvents = [...events].sort((a, b) => {
    const aStart = new Date(a.startTime as unknown as string);
    const bStart = new Date(b.startTime as unknown as string);
    return aStart.getTime() - bStart.getTime();
  });

  const sortedFriendAvailability = [...friendAvailability].sort((a, b) => {
    const aStart = new Date(a.startTime as unknown as string);
    const bStart = new Date(b.startTime as unknown as string);
    return aStart.getTime() - bStart.getTime();
  });

  const getEventCategory = (event: typeof todayEvents[0]) => {
    if (event.userId === user?.id) {
      return { label: "Your Event", color: "bg-primary text-white" };
    }
    if (event.isAttendee) {
      return { label: "Going", color: "bg-green-500 text-white" };
    }
    if (event.visibility === 'all_friends' && event.openToJoin) {
      return { label: "Open to Join", color: "bg-blue-500 text-white" };
    }
    return { label: "Invited", color: "bg-purple-500 text-white" };
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Star className="w-5 h-5 text-yellow-500" />
            Possible Things Going On Today
          </DialogTitle>
          <DialogDescription>
            Events you're invited to, open events from friends, and your confirmed plans for today.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh]">
          {isLoading ? (
            <div className="p-6 text-center text-muted-foreground">
              <Calendar className="w-8 h-8 mx-auto mb-2 animate-pulse" />
              <p className="text-sm">Loading today's events...</p>
            </div>
          ) : sortedEvents.length === 0 && sortedFriendAvailability.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground">
              <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Nothing planned for today</p>
              <p className="text-xs mt-1">Check your calendar or create an event!</p>
            </div>
          ) : (
            <div className="space-y-4 p-1">
              {/* Events Section */}
              {sortedEvents.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    Events
                  </h3>
                  {sortedEvents.map((event) => {
                    const eventStart = new Date(event.startTime as unknown as string);
                    const eventEnd = new Date(event.endTime as unknown as string);
                    const category = getEventCategory(event);
                    const isOwnEvent = event.userId === user?.id;
                    
                    return (
                      <div 
                        key={event.id} 
                        className="p-4 border rounded-lg hover-elevate transition-all cursor-pointer"
                        onClick={() => {
                          if (onEventClick) {
                            onEventClick(event.id, eventStart, event.userId);
                            onClose();
                          }
                        }}
                        data-testid={`today-event-${event.id}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <Avatar className="h-10 w-10 shrink-0">
                              <AvatarImage src={event.host?.profileImageUrl || undefined} />
                              <AvatarFallback>
                                {(event.host?.firstName || event.host?.username || event.host?.email || "?")[0].toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold truncate">
                                  {event.title}
                                </p>
                                <Badge className={`text-xs ${category.color}`}>
                                  {category.label}
                                </Badge>
                              </div>
                              
                              {!isOwnEvent && (
                                <p className="text-sm text-muted-foreground">
                                  Hosted by {event.host?.username || event.host?.firstName || "Someone"}
                                </p>
                              )}
                              
                              <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                                <Clock className="w-3 h-3" />
                                {format(eventStart, "h:mm a")} - {format(eventEnd, "h:mm a")}
                              </div>
                              
                              {event.location && (
                                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                                  <MapPin className="w-3 h-3" />
                                  {event.location}
                                </div>
                              )}
                              
                              {event.attendees && event.attendees.length > 0 && (
                                <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                                  <Users className="w-3 h-3" />
                                  {event.attendees.filter(a => a.status === 'going').length} going
                                  {event.attendees.filter(a => a.status === 'maybe').length > 0 && 
                                    `, ${event.attendees.filter(a => a.status === 'maybe').length} maybe`
                                  }
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Friend Availability Section */}
              {sortedFriendAvailability.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <Hand className="w-4 h-4 text-green-600" />
                    Friends Available Today
                  </h3>
                  {sortedFriendAvailability.map((slot) => {
                    const slotStart = new Date(slot.startTime as unknown as string);
                    const slotEnd = new Date(slot.endTime as unknown as string);
                    
                    return (
                      <div 
                        key={slot.id} 
                        className="p-3 border border-green-200 bg-green-50 dark:bg-green-950 dark:border-green-800 rounded-lg hover-elevate transition-all cursor-pointer"
                        onClick={() => {
                          if (onEventClick) {
                            onEventClick(slot.id, slotStart, slot.userId);
                            onClose();
                          }
                        }}
                        data-testid={`today-availability-${slot.id}`}
                      >
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage src={slot.host?.profileImageUrl || undefined} />
                            <AvatarFallback className="text-xs">
                              {(slot.host?.username || slot.host?.firstName || slot.host?.email || "?")[0].toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">
                              {slot.host?.username || slot.host?.firstName || "Friend"} is available
                            </p>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="w-3 h-3" />
                              {format(slotStart, "h:mm a")} - {format(slotEnd, "h:mm a")}
                            </div>
                          </div>
                          <Badge variant="outline" className="bg-green-100 text-green-700 border-green-300 text-xs">
                            Available
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
