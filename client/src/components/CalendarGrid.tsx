import { useMemo, useState, useRef, useEffect } from "react";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addDays, isSameDay, isToday, parseISO, isWithinInterval, addHours, startOfDay, getHours, setHours, setMinutes, subDays } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Users, Clock, MapPin, X, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CalendarEntryResponse, User } from "@shared/schema";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type CalendarGridProps = {
  currentDate: Date;
  entries: CalendarEntryResponse[];
  onSlotClick: (date: Date) => void;
  onEventClick: (entry: CalendarEntryResponse) => void;
  onDateChange?: (date: Date) => void;
  viewingUser?: User;
  isOwner: boolean;
  isFriendCalendar?: boolean;
};

export function CalendarGrid({ currentDate, entries, onSlotClick, onEventClick, onDateChange, viewingUser, isOwner, isFriendCalendar = false }: CalendarGridProps) {
  const START_HOUR = 0;
  const END_HOUR = 24;
  const HOURS_COUNT = END_HOUR - START_HOUR;

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const allDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const hours = Array.from({ length: HOURS_COUNT }, (_, i) => i + START_HOUR);

  const [mobileStartIndex, setMobileStartIndex] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const visibleDays = isMobile 
    ? allDays.slice(mobileStartIndex, mobileStartIndex + 3)
    : allDays;

  const minSwipeDistance = 50;
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    
    if (isLeftSwipe) {
      setSwipeDirection('left');
      if (mobileStartIndex < allDays.length - 3) {
        setMobileStartIndex(prev => prev + 3);
      } else {
        onDateChange?.(addDays(currentDate, 7));
        setMobileStartIndex(0);
      }
    }
    if (isRightSwipe) {
      setSwipeDirection('right');
      if (mobileStartIndex > 0) {
        setMobileStartIndex(prev => prev - 3);
      } else {
        onDateChange?.(subDays(currentDate, 7));
        setMobileStartIndex(allDays.length - 3);
      }
    }
  };

  // Reset swipe direction after animation
  useEffect(() => {
    if (swipeDirection) {
      const timer = setTimeout(() => setSwipeDirection(null), 300);
      return () => clearTimeout(timer);
    }
  }, [swipeDirection, mobileStartIndex]);

  // Reset mobileStartIndex when currentDate changes externally (e.g., month picker or week buttons)
  useEffect(() => {
    setMobileStartIndex(0);
  }, [currentDate]);

  const weekEntries = useMemo(() => {
    return entries.filter(entry => {
      const start = parseISO(entry.startTime as unknown as string);
      return isWithinInterval(start, { start: weekStart, end: weekEnd });
    });
  }, [entries, weekStart, weekEnd]);

  const getEventStyle = (entry: CalendarEntryResponse) => {
    const start = parseISO(entry.startTime as unknown as string);
    const end = parseISO(entry.endTime as unknown as string);
    
    const startHour = getHours(start) + (start.getMinutes() / 60);
    const endHour = getHours(end) + (end.getMinutes() / 60);
    const duration = endHour - startHour;
    
    const topOffset = startHour - START_HOUR;
    
    return {
      top: `${(topOffset / HOURS_COUNT) * 100}%`,
      height: `${(duration / HOURS_COUNT) * 100}%`,
    };
  };

  const getTypeStyles = (entry: CalendarEntryResponse) => {
    const { type, openToJoin, isMasked, attendees } = entry;
    const hasConfirmedAttendees = attendees?.some(a => a.status === 'going') || false;
    
    if (isMasked) {
      return "bg-gray-200 border-gray-400 text-gray-600 opacity-75 cursor-default";
    }
    
    // Confirmed hangouts/events with attendees show in blue
    if (type === 'event' && hasConfirmedAttendees) {
      return "bg-blue-100 border-blue-300 text-blue-900 hover:bg-blue-200";
    }
    
    if (isFriendCalendar) {
      switch (type) {
        case "available":
          return "bg-emerald-100 border-emerald-300 text-emerald-900 hover:bg-emerald-200 cursor-pointer";
        case "unavailable":
          return "bg-rose-100 border-rose-300 text-rose-900 opacity-80";
        case "event":
          return openToJoin 
            ? "bg-purple-100 border-purple-300 text-purple-900 hover:bg-purple-200" 
            : "bg-purple-50 border-purple-200 text-purple-800";
        default:
          return "bg-gray-100 border-gray-300 text-gray-900";
      }
    }

    switch (type) {
      case "available":
        return "bg-emerald-100 border-emerald-300 text-emerald-900";
      case "unavailable":
        return "bg-rose-100 border-rose-300 text-rose-900 opacity-80";
      case "event":
        return openToJoin 
          ? "bg-orange-100 border-orange-300 text-orange-900 hover:bg-orange-200" 
          : "bg-orange-50 border-orange-200 text-orange-800";
      default:
        return "bg-gray-100 border-gray-300 text-gray-900";
    }
  };

  const getTodayHighlightColor = () => {
    return isFriendCalendar ? "bg-purple-500" : "bg-primary";
  };

  return (
    <div 
      className="flex flex-col h-full bg-white rounded-xl shadow-sm border overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {/* Header: Days of Week */}
      <div className={cn("grid border-b bg-gray-50/50 backdrop-blur", isMobile ? "grid-cols-[2.5rem_1fr_1fr_1fr]" : "grid-cols-[3rem_repeat(7,1fr)]")}>
        <div className="p-2 md:p-4 border-r text-[10px] md:text-xs font-medium text-muted-foreground text-center flex items-center justify-center">
          {isMobile ? "" : `GMT${format(new Date(), "x")}`}
        </div>
        {visibleDays.map((day) => (
          <div 
            key={day.toString()} 
            className={cn(
              "p-2 md:p-3 text-center border-r last:border-r-0 transition-colors",
              isToday(day) ? (isFriendCalendar ? "bg-purple-500/5" : "bg-primary/5") : ""
            )}
          >
            <div className={cn(
              "text-xs md:text-sm font-medium uppercase mb-1", 
              isToday(day) ? (isFriendCalendar ? "text-purple-600" : "text-primary") : "text-muted-foreground"
            )}>
              {format(day, "EEE")}
            </div>
            <div className={cn(
              "text-base md:text-lg font-bold w-8 h-8 flex items-center justify-center mx-auto rounded-full",
              isToday(day) ? `${getTodayHighlightColor()} text-white shadow-md` : "text-foreground"
            )}>
              {format(day, "d")}
            </div>
          </div>
        ))}
      </div>

      
      {/* Grid: Time Slots */}
      <div className="flex-1 overflow-y-auto relative custom-scrollbar" ref={scrollContainerRef}>
        <div className={cn("grid relative", isMobile ? "grid-cols-[2.5rem_1fr_1fr_1fr] min-h-[1200px]" : "grid-cols-[3rem_repeat(7,1fr)] min-h-[1200px]")}>
          {/* Time Labels Column */}
          <div className="border-r bg-gray-50/30 sticky left-0 z-50 w-10 md:w-12">
            {hours.map((hour) => (
              <div key={hour} className="h-12 md:h-[50px] border-b text-xs md:text-sm font-semibold text-muted-foreground pl-1 pr-1 md:pl-1 md:pr-2 text-right relative">
                <span className="-top-2 relative">{format(setHours(new Date(), hour), "ha")}</span>
              </div>
            ))}
          </div>

          {/* Days Columns */}
          {visibleDays.map((day) => {
            const dayEntries = weekEntries.filter(e => isSameDay(parseISO(e.startTime as unknown as string), day));

            return (
              <div key={day.toString()} className="relative border-r last:border-r-0 group">
                {/* Background grid lines */}
                {hours.map((hour) => (
                  <div 
                    key={`${day}-${hour}`}
                    className="h-12 md:h-[50px] border-b transition-colors cursor-pointer hover-elevate"
                    data-testid={`slot-${format(day, 'yyyy-MM-dd')}-${hour}`}
                    onClick={() => {
                      if (isOwner) {
                        const clickedDate = setMinutes(setHours(day, hour), 0);
                        onSlotClick(clickedDate);
                      }
                    }}
                  />
                ))}

                {/* Render Entries */}
                {dayEntries.map((entry) => (
                  <motion.div
                    layoutId={`entry-${entry.id}`}
                    key={entry.id}
                    className={cn(
                      "absolute inset-x-0.5 md:inset-x-1 rounded-md border p-1 md:p-2 text-[10px] md:text-xs shadow-sm overflow-hidden z-10 transition-all",
                      entry.isMasked ? "" : "cursor-pointer",
                      getTypeStyles(entry)
                    )}
                    style={getEventStyle(entry)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!entry.isMasked) {
                        onEventClick(entry);
                      }
                    }}
                    whileHover={entry.isMasked ? {} : { scale: 1.02, zIndex: 20 }}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                  >
                    <div className="font-semibold truncate flex items-center gap-1">
                      {entry.type === 'available' && <Clock className="w-2.5 md:w-3 h-2.5 md:h-3" />}
                      {entry.title}
                    </div>
                    {entry.location && !entry.isMasked && (
                      <div className="hidden md:flex items-center gap-1 text-[10px] opacity-80 truncate mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />
                        {entry.location}
                      </div>
                    )}
                    {entry.type === 'event' && entry.openToJoin && !entry.isMasked && (
                      <div className="absolute bottom-0.5 md:bottom-1 right-0.5 md:right-1">
                         <div className="bg-white/30 backdrop-blur rounded-full px-1 py-0.5 text-[8px] md:text-[10px] flex items-center gap-0.5">
                           <Users className="w-2 md:w-2.5 h-2 md:h-2.5" />
                           {entry.attendees?.length || 0}
                         </div>
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
