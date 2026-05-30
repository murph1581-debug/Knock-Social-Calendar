import { useState, useEffect } from "react";
import { format, addDays, addMonths, parseISO } from "date-fns";
import { Calendar, Clock, MapPin, Users, Star, Hand, Ticket, ChevronRight, Loader2, MapPinned, Rocket } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { useTodayEvents, useLocalEvents, useUpcomingFriendsEvents, type LocalEvent } from "@/hooks/use-notifications";
import { useAuth } from "@/hooks/use-auth";
import { useCalendar } from "@/hooks/use-calendar";
import type { CalendarEntryResponse } from "@shared/schema";

type TodayEventsDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onEventClick?: (eventId: number, eventDate: Date, userId: string, entryType: string) => void;
};

export function TodayEventsDialog({ isOpen, onClose, onEventClick }: TodayEventsDialogProps) {
  const { todayEvents, isLoading } = useTodayEvents();
  const { user } = useAuth();
  
  const [location, setLocation] = useState<{ lat: number; lng: number; city?: string } | null>(() => {
    try {
      const saved = localStorage.getItem('knock_location');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });
  const [locationDenied, setLocationDenied] = useState(false);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd'T'00:00:00'Z'");
  const tomorrowStr = format(addDays(today, 1), "yyyy-MM-dd'T'00:00:00'Z'");
  const monthFromNowStr = format(addDays(today, 30), "yyyy-MM-dd'T'23:59:59'Z'");
  const ninetyDaysStr = format(addDays(today, 90), "yyyy-MM-dd'T'23:59:59'Z'");
  
  // Fetch calendar entries for today through 90 days ahead
  const { entries } = useCalendar({
    start: todayStr,
    end: ninetyDaysStr,
    enabled: isOpen,
  });

  // Fetch friends' upcoming events (90 days)
  const { friendsEvents } = useUpcomingFriendsEvents({
    start: todayStr,
    end: ninetyDaysStr,
    enabled: isOpen,
  });

  const { localEvents: todayLocalEvents, isLoading: isLoadingTodayLocal } = useLocalEvents({
    lat: location?.lat,
    lng: location?.lng,
    startDate: todayStr,
    endDate: tomorrowStr,
    enabled: !!location,
  });

  const { localEvents: upcomingLocalEvents, isLoading: isLoadingUpcomingLocal } = useLocalEvents({
    lat: location?.lat,
    lng: location?.lng,
    startDate: tomorrowStr,
    endDate: monthFromNowStr,
    enabled: !!location,
  });

  const requestLocation = () => {
    if (!("geolocation" in navigator)) {
      setLocationDenied(true);
      setIsLoadingLocation(false);
      return;
    }
    setIsLoadingLocation(true);
    setLocationDenied(false);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const loc = { lat: latitude, lng: longitude };
        setLocation(loc);
        try { localStorage.setItem('knock_location', JSON.stringify(loc)); } catch {}
        setIsLoadingLocation(false);
      },
      () => {
        setLocationDenied(true);
        setIsLoadingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (isOpen && !location && !locationDenied) {
      if ("permissions" in navigator) {
        navigator.permissions.query({ name: "geolocation" }).then((result) => {
          if (result.state === "granted") {
            requestLocation();
          } else if (result.state === "denied") {
            setLocationDenied(true);
          } else {
            requestLocation();
          }
        }).catch(() => requestLocation());
      } else {
        requestLocation();
      }
    }
  }, [isOpen, location, locationDenied]);

  // Helper: check if date is today
  const isToday = (date: Date) => {
    const todayDate = new Date();
    return date.toDateString() === todayDate.toDateString();
  };

  const now = new Date();

  // Friends' availability today - split into past and current/upcoming
  const allFriendAvailability = todayEvents.filter(e => e.type === 'available' && e.userId !== user?.id);
  const friendAvailability = allFriendAvailability.filter(e => {
    const eventEnd = new Date(e.endTime as unknown as string);
    return eventEnd >= now;
  });
  const pastFriendAvailability = allFriendAvailability.filter(e => {
    const eventEnd = new Date(e.endTime as unknown as string);
    return eventEnd < now;
  });

  // Your events TODAY - split into past and current/upcoming
  const allYourTodayEvents: CalendarEntryResponse[] = entries
    .filter((e: CalendarEntryResponse) => {
      if (e.type !== 'event') return false;
      if (e.userId !== user?.id) return false;
      const eventStart = new Date(e.startTime as unknown as string);
      return isToday(eventStart);
    })
    .sort((a: CalendarEntryResponse, b: CalendarEntryResponse) => new Date(a.startTime as unknown as string).getTime() - new Date(b.startTime as unknown as string).getTime());

  const yourTodayEvents = allYourTodayEvents.filter(e => {
    const eventEnd = new Date(e.endTime as unknown as string);
    return eventEnd >= now;
  }).slice(0, 10);

  const yourPastTodayEvents = allYourTodayEvents.filter(e => {
    const eventEnd = new Date(e.endTime as unknown as string);
    return eventEnd < now;
  }).slice(0, 10);

  // Your events THIS MONTH (tomorrow through 30 days)
  const tomorrow = addDays(today, 1);
  tomorrow.setHours(0, 0, 0, 0);
  const monthFromNow = addDays(today, 30);
  monthFromNow.setHours(23, 59, 59, 999);
  const ninetyDays = addDays(today, 90);
  ninetyDays.setHours(23, 59, 59, 999);

  const yourThisMonthEvents: CalendarEntryResponse[] = entries
    .filter((e: CalendarEntryResponse) => {
      if (e.type !== 'event') return false;
      if (e.userId !== user?.id) return false;
      const eventStart = new Date(e.startTime as unknown as string);
      return eventStart >= tomorrow && eventStart <= monthFromNow;
    })
    .sort((a: CalendarEntryResponse, b: CalendarEntryResponse) => new Date(a.startTime as unknown as string).getTime() - new Date(b.startTime as unknown as string).getTime())
    .slice(0, 10);

  // Your events ON THE HORIZON (31-90 days)
  const yourFutureEvents: CalendarEntryResponse[] = entries
    .filter((e: CalendarEntryResponse) => {
      if (e.type !== 'event') return false;
      if (e.userId !== user?.id) return false;
      const eventStart = new Date(e.startTime as unknown as string);
      return eventStart > monthFromNow && eventStart <= ninetyDays;
    })
    .sort((a: CalendarEntryResponse, b: CalendarEntryResponse) => new Date(a.startTime as unknown as string).getTime() - new Date(b.startTime as unknown as string).getTime())
    .slice(0, 10);

  // Friends' events TODAY - from dedicated API, split into past and current
  const allFriendsTodayEvents: CalendarEntryResponse[] = friendsEvents
    .filter((e: CalendarEntryResponse) => {
      if (e.type !== 'event') return false;
      const eventStart = new Date(e.startTime as unknown as string);
      return isToday(eventStart);
    })
    .sort((a: CalendarEntryResponse, b: CalendarEntryResponse) => new Date(a.startTime as unknown as string).getTime() - new Date(b.startTime as unknown as string).getTime());

  const friendsTodayEvents = allFriendsTodayEvents.filter(e => {
    const eventEnd = new Date(e.endTime as unknown as string);
    return eventEnd >= now;
  }).slice(0, 10);

  const pastFriendsTodayEvents = allFriendsTodayEvents.filter(e => {
    const eventEnd = new Date(e.endTime as unknown as string);
    return eventEnd < now;
  }).slice(0, 10);

  // Friends' events THIS MONTH
  const friendsThisMonthEvents: CalendarEntryResponse[] = friendsEvents
    .filter((e: CalendarEntryResponse) => {
      if (e.type !== 'event') return false;
      const eventDate = new Date(e.startTime as unknown as string);
      return eventDate >= tomorrow && eventDate <= monthFromNow;
    })
    .sort((a: CalendarEntryResponse, b: CalendarEntryResponse) => new Date(a.startTime as unknown as string).getTime() - new Date(b.startTime as unknown as string).getTime())
    .slice(0, 10);

  // Friends' events ON THE HORIZON (31-90 days)
  const friendsFutureEvents: CalendarEntryResponse[] = friendsEvents
    .filter((e: CalendarEntryResponse) => {
      if (e.type !== 'event') return false;
      const eventDate = new Date(e.startTime as unknown as string);
      return eventDate > monthFromNow && eventDate <= ninetyDays;
    })
    .sort((a: CalendarEntryResponse, b: CalendarEntryResponse) => new Date(a.startTime as unknown as string).getTime() - new Date(b.startTime as unknown as string).getTime())
    .slice(0, 10);

  const sortedFriendAvailability = [...friendAvailability].sort((a, b) => {
    const aStart = new Date(a.startTime as unknown as string);
    const bStart = new Date(b.startTime as unknown as string);
    return aStart.getTime() - bStart.getTime();
  });

  const sortedPastFriendAvailability = [...pastFriendAvailability].sort((a, b) => {
    const aStart = new Date(a.startTime as unknown as string);
    const bStart = new Date(b.startTime as unknown as string);
    return aStart.getTime() - bStart.getTime();
  });

  // Check if there are any past items to show
  const hasPastItems = yourPastTodayEvents.length > 0 || pastFriendsTodayEvents.length > 0 || sortedPastFriendAvailability.length > 0;
  const hasCurrentItems = yourTodayEvents.length > 0 || friendsTodayEvents.length > 0 || sortedFriendAvailability.length > 0 || (todayLocalEvents && todayLocalEvents.length > 0);

  const getEventCategory = (event: typeof todayEvents[0]) => {
    if (event.userId === user?.id) {
      return { label: "Your Event", color: "bg-primary text-white" };
    }
    if (event.viewerAttendanceStatus === 'going') {
      return { label: "Going", color: "bg-green-500 text-white" };
    }
    if (event.viewerAttendanceStatus === 'maybe') {
      return { label: "Maybe", color: "bg-yellow-500 text-white" };
    }
    if (event.viewerAttendanceStatus === 'invited') {
      return { label: "Invited", color: "bg-purple-500 text-white" };
    }
    if (event.openToJoin) {
      return { label: "Open to Join", color: "bg-blue-500 text-white" };
    }
    return { label: "Friend's Event", color: "bg-gray-400 text-white" };
  };

  const LocalEventCard = ({ event }: { event: LocalEvent }) => (
    <a
      href={event.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block p-3 border rounded-lg hover-elevate transition-all bg-gradient-to-r from-pink-50 to-purple-50 dark:from-pink-950/20 dark:to-purple-950/20 border-pink-200 dark:border-pink-800"
    >
      <div className="flex gap-3">
        {event.imageUrl && (
          <img 
            src={event.imageUrl} 
            alt={event.name}
            className="w-16 h-16 rounded-lg object-cover shrink-0"
          />
        )}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{event.name}</p>
          {event.venue && (
            <p className="text-xs text-muted-foreground truncate">{event.venue}</p>
          )}
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {event.startTime && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {event.startTime.slice(0, 5)}
              </span>
            )}
            {event.category && (
              <Badge variant="outline" className="text-xs py-0 h-5">
                {event.category}
              </Badge>
            )}
          </div>
          {event.priceRange && (
            <p className="text-xs text-green-600 mt-1">
              ${event.priceRange.min} - ${event.priceRange.max}
            </p>
          )}
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
      </div>
    </a>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            On the Docket Today
          </DialogTitle>
        </DialogHeader>

        <div 
          className="flex-1 min-h-0 -mx-6 px-6 overflow-y-auto" 
          style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
        >
          {isLoading ? (
            <div className="p-6 text-center text-muted-foreground">
              <Calendar className="w-8 h-8 mx-auto mb-2 animate-pulse" />
              <p className="text-sm">Loading events...</p>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {/* ===== TODAY SECTION ===== */}
              <div className="space-y-4">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Star className="w-5 h-5 text-yellow-500" />
                  Today
                </h2>

                {/* ===== STILL GOING ON TODAY ===== */}
                {hasCurrentItems && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Still Going On
                    </h3>

                    {/* Your Events Today (Current) */}
                    {yourTodayEvents.map((event) => {
                      const eventStart = new Date(event.startTime as unknown as string);
                      const eventEnd = new Date(event.endTime as unknown as string);
                      
                      return (
                        <div 
                          key={event.id} 
                          className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer border-orange-200 dark:border-orange-800 bg-orange-50/50 dark:bg-orange-950/20"
                          onClick={() => {
                            if (onEventClick) {
                              onEventClick(event.id, eventStart, event.userId, event.type);
                              onClose();
                            }
                          }}
                          data-testid={`your-today-event-${event.id}`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm truncate">{event.title}</p>
                              <Badge variant="outline" className="text-xs py-0 h-5 border-orange-300 text-orange-600">
                                Your Event
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <Clock className="w-3 h-3" />
                              {format(eventStart, "h:mm a")} - {format(eventEnd, "h:mm a")}
                            </div>
                            {event.location && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="w-3 h-3" />
                                {event.location}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Friends' Events Today (Current) */}
                    {friendsTodayEvents.map((event: CalendarEntryResponse) => {
                      const eventStart = new Date(event.startTime as unknown as string);
                      const eventEnd = new Date(event.endTime as unknown as string);
                      const category = getEventCategory(event);
                      
                      return (
                        <div 
                          key={event.id} 
                          className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer"
                          onClick={() => {
                            if (onEventClick) {
                              onEventClick(event.id, eventStart, event.userId, event.type);
                              onClose();
                            }
                          }}
                          data-testid={`friend-today-event-${event.id}`}
                        >
                          <div className="flex items-start gap-3">
                            <Avatar className="h-9 w-9 shrink-0">
                              <AvatarImage src={event.host?.profileImageUrl || undefined} />
                              <AvatarFallback className="text-xs">
                                {(event.host?.firstName || event.host?.username || event.host?.email || "?")[0].toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium text-sm truncate">{event.title}</p>
                                <Badge className={`text-xs py-0 h-5 ${category.color}`}>
                                  {category.label}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                by {event.host?.username || event.host?.firstName || "Someone"}
                              </p>
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                                <Clock className="w-3 h-3" />
                                {format(eventStart, "h:mm a")} - {format(eventEnd, "h:mm a")}
                              </div>
                              {event.location && (
                                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                  <MapPin className="w-3 h-3" />
                                  {event.location}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Friend Availability Today (Current) */}
                    {sortedFriendAvailability.map((slot) => {
                      const slotStart = new Date(slot.startTime as unknown as string);
                      const slotEnd = new Date(slot.endTime as unknown as string);
                      
                      return (
                        <div 
                          key={slot.id} 
                          className="p-3 border border-green-200 bg-green-50 dark:bg-green-950 dark:border-green-800 rounded-lg hover-elevate transition-all cursor-pointer"
                          onClick={() => {
                            if (onEventClick) {
                              onEventClick(slot.id, slotStart, slot.userId, slot.type);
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
                            <Badge variant="outline" className="bg-green-100 text-green-700 border-green-300 text-xs py-0 h-5">
                              Available
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}


                {/* ===== EARLIER TODAY ===== */}
                {hasPastItems && (
                  <div className="space-y-3 opacity-60">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Earlier Today
                    </h3>

                    {/* Your Past Events Today */}
                    {yourPastTodayEvents.map((event) => {
                      const eventStart = new Date(event.startTime as unknown as string);
                      const eventEnd = new Date(event.endTime as unknown as string);
                      
                      return (
                        <div 
                          key={event.id} 
                          className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/20"
                          onClick={() => {
                            if (onEventClick) {
                              onEventClick(event.id, eventStart, event.userId, event.type);
                              onClose();
                            }
                          }}
                          data-testid={`your-past-today-event-${event.id}`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm truncate">{event.title}</p>
                              <Badge variant="outline" className="text-xs py-0 h-5 border-gray-300 text-gray-500">
                                Your Event
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <Clock className="w-3 h-3" />
                              {format(eventStart, "h:mm a")} - {format(eventEnd, "h:mm a")}
                            </div>
                            {event.location && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="w-3 h-3" />
                                {event.location}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Friends' Past Events Today */}
                    {pastFriendsTodayEvents.map((event: CalendarEntryResponse) => {
                      const eventStart = new Date(event.startTime as unknown as string);
                      const eventEnd = new Date(event.endTime as unknown as string);
                      
                      return (
                        <div 
                          key={event.id} 
                          className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer border-gray-200 dark:border-gray-700"
                          onClick={() => {
                            if (onEventClick) {
                              onEventClick(event.id, eventStart, event.userId, event.type);
                              onClose();
                            }
                          }}
                          data-testid={`friend-past-today-event-${event.id}`}
                        >
                          <div className="flex items-start gap-3">
                            <Avatar className="h-9 w-9 shrink-0">
                              <AvatarImage src={event.host?.profileImageUrl || undefined} />
                              <AvatarFallback className="text-xs">
                                {(event.host?.firstName || event.host?.username || event.host?.email || "?")[0].toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium text-sm truncate">{event.title}</p>
                                <Badge variant="outline" className="text-xs py-0 h-5 border-gray-300 text-gray-500">
                                  Ended
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                by {event.host?.username || event.host?.firstName || "Someone"}
                              </p>
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                                <Clock className="w-3 h-3" />
                                {format(eventStart, "h:mm a")} - {format(eventEnd, "h:mm a")}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Past Friend Availability Today */}
                    {sortedPastFriendAvailability.map((slot) => {
                      const slotStart = new Date(slot.startTime as unknown as string);
                      const slotEnd = new Date(slot.endTime as unknown as string);
                      
                      return (
                        <div 
                          key={slot.id} 
                          className="p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover-elevate transition-all cursor-pointer"
                          onClick={() => {
                            if (onEventClick) {
                              onEventClick(slot.id, slotStart, slot.userId, slot.type);
                              onClose();
                            }
                          }}
                          data-testid={`past-today-availability-${slot.id}`}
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
                                {slot.host?.username || slot.host?.firstName || "Friend"} was available
                              </p>
                              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="w-3 h-3" />
                                {format(slotStart, "h:mm a")} - {format(slotEnd, "h:mm a")}
                              </div>
                            </div>
                            <Badge variant="outline" className="text-xs py-0 h-5 border-gray-300 text-gray-500">
                              Ended
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ===== THIS MONTH SECTION ===== */}
              {(yourThisMonthEvents.length > 0 || friendsThisMonthEvents.length > 0) && (
                <div className="space-y-4 pt-2 border-t">
                  <h2 className="text-base font-bold text-foreground flex items-center gap-2 pt-2">
                    <Calendar className="w-5 h-5 text-blue-500" />
                    This Month
                  </h2>

                  {yourThisMonthEvents.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-muted-foreground">Your Events</h3>
                      {yourThisMonthEvents.map((event) => {
                        const eventStart = new Date(event.startTime as unknown as string);
                        return (
                          <div
                            key={event.id}
                            className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer border-orange-200 dark:border-orange-800 bg-orange-50/50 dark:bg-orange-950/20"
                            onClick={() => { if (onEventClick) { onEventClick(event.id, eventStart, event.userId, event.type); onClose(); } }}
                            data-testid={`your-this-month-event-${event.id}`}
                          >
                            <p className="font-medium text-sm truncate">{event.title}</p>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <Clock className="w-3 h-3" />
                              {format(eventStart, "EEE, MMM d")} at {format(eventStart, "h:mm a")}
                            </div>
                            {event.location && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="w-3 h-3" />{event.location}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {friendsThisMonthEvents.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-muted-foreground">Friends' Events</h3>
                      {friendsThisMonthEvents.map((event: CalendarEntryResponse) => {
                        const eventStart = new Date(event.startTime as unknown as string);
                        const category = getEventCategory(event);
                        return (
                          <div
                            key={event.id}
                            className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer"
                            onClick={() => { if (onEventClick) { onEventClick(event.id, eventStart, event.userId, event.type); onClose(); } }}
                            data-testid={`friend-this-month-event-${event.id}`}
                          >
                            <div className="flex items-start gap-3">
                              <Avatar className="h-8 w-8 shrink-0">
                                <AvatarImage src={event.host?.profileImageUrl || undefined} />
                                <AvatarFallback className="text-xs">{(event.host?.username || event.host?.firstName || "?")[0].toUpperCase()}</AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-medium text-sm truncate">{event.title}</p>
                                  <Badge className={`text-xs py-0 h-5 ${category.color}`}>{category.label}</Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">{format(eventStart, "EEE, MMM d")} at {format(eventStart, "h:mm a")}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ===== ON THE HORIZON SECTION ===== */}
              {(yourFutureEvents.length > 0 || friendsFutureEvents.length > 0) && (
                <div className="space-y-4 pt-2 border-t">
                  <h2 className="text-base font-bold text-foreground flex items-center gap-2 pt-2">
                    <Rocket className="w-5 h-5 text-purple-500" />
                    On the Horizon
                  </h2>

                  {yourFutureEvents.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-muted-foreground">Your Events</h3>
                      {yourFutureEvents.map((event) => {
                        const eventStart = new Date(event.startTime as unknown as string);
                        return (
                          <div
                            key={event.id}
                            className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20"
                            onClick={() => { if (onEventClick) { onEventClick(event.id, eventStart, event.userId, event.type); onClose(); } }}
                            data-testid={`your-future-event-${event.id}`}
                          >
                            <p className="font-medium text-sm truncate">{event.title}</p>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <Clock className="w-3 h-3" />
                              {format(eventStart, "EEE, MMM d, yyyy")} at {format(eventStart, "h:mm a")}
                            </div>
                            {event.location && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="w-3 h-3" />{event.location}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {friendsFutureEvents.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-muted-foreground">Friends' Events</h3>
                      {friendsFutureEvents.map((event: CalendarEntryResponse) => {
                        const eventStart = new Date(event.startTime as unknown as string);
                        const category = getEventCategory(event);
                        return (
                          <div
                            key={event.id}
                            className="p-3 border rounded-lg hover-elevate transition-all cursor-pointer"
                            onClick={() => { if (onEventClick) { onEventClick(event.id, eventStart, event.userId, event.type); onClose(); } }}
                            data-testid={`friend-future-event-${event.id}`}
                          >
                            <div className="flex items-start gap-3">
                              <Avatar className="h-8 w-8 shrink-0">
                                <AvatarImage src={event.host?.profileImageUrl || undefined} />
                                <AvatarFallback className="text-xs">{(event.host?.username || event.host?.firstName || "?")[0].toUpperCase()}</AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-medium text-sm truncate">{event.title}</p>
                                  <Badge className={`text-xs py-0 h-5 ${category.color}`}>{category.label}</Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">{format(eventStart, "EEE, MMM d, yyyy")} at {format(eventStart, "h:mm a")}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ===== IN YOUR AREA SECTION ===== */}
              <div className="space-y-4 pt-2 border-t">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2 pt-2">
                  <Ticket className="w-5 h-5 text-pink-500" />
                  Things Going on in Your Area
                </h2>

                {isLoadingLocation || isLoadingTodayLocal || isLoadingUpcomingLocal ? (
                  <div className="p-4 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin" />
                    <p className="text-xs">Finding local events...</p>
                  </div>
                ) : locationDenied || (!location && !isLoadingLocation) ? (
                  <div className="p-4 text-center rounded-lg border border-dashed border-pink-300 dark:border-pink-700 bg-pink-50/50 dark:bg-pink-950/20">
                    <MapPinned className="w-6 h-6 mx-auto mb-2 text-pink-400" />
                    <p className="text-sm font-medium text-foreground mb-1">Discover events near you</p>
                    <p className="text-xs text-muted-foreground mb-3">Share your location to see what's happening in your area</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={requestLocation}
                      data-testid="button-share-location"
                    >
                      <MapPin className="w-4 h-4" />
                      Share Location
                    </Button>
                  </div>
                ) : (todayLocalEvents.length === 0 && upcomingLocalEvents.length === 0) ? (
                  <p className="text-sm text-muted-foreground text-center py-3">No local events found nearby</p>
                ) : (
                  <div className="space-y-2">
                    {todayLocalEvents.slice(0, 3).map((event) => (
                      <LocalEventCard key={event.id} event={event} />
                    ))}
                    {upcomingLocalEvents.slice(0, 5).map((event) => (
                      <a
                        key={event.id}
                        href={event.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block p-2 border rounded-lg hover-elevate transition-all text-sm"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium truncate">{event.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {event.startDate && format(parseISO(event.startDate), "EEE, MMM d")}
                              {event.venue && ` • ${event.venue}`}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Empty state */}
              {yourTodayEvents.length === 0 && friendsTodayEvents.length === 0 && sortedFriendAvailability.length === 0 && yourThisMonthEvents.length === 0 && friendsThisMonthEvents.length === 0 && yourFutureEvents.length === 0 && friendsFutureEvents.length === 0 && !isLoadingLocation && !locationDenied && (
                <div className="p-6 text-center text-muted-foreground">
                  <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Nothing on the docket yet</p>
                  <p className="text-xs mt-1">Check back later or create an event!</p>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
