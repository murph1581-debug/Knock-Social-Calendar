import { useMemo } from "react";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addDays, isSameDay, isToday, parseISO, isWithinInterval, addHours, startOfDay, getHours, setHours, setMinutes } from "date-fns";
import { motion } from "framer-motion";
import { Plus, Users, Clock, MapPin, X } from "lucide-react";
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
  viewingUser?: User; // If viewing someone else's calendar
  isOwner: boolean;
};

export function CalendarGrid({ currentDate, entries, onSlotClick, onEventClick, viewingUser, isOwner }: CalendarGridProps) {
  // Calendar View Configuration
  const START_HOUR = 8; // 8 AM
  const END_HOUR = 23; // 11 PM
  const HOURS_COUNT = END_HOUR - START_HOUR;

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 }); // Monday start
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const hours = Array.from({ length: HOURS_COUNT }, (_, i) => i + START_HOUR);

  // Filter entries for this week to avoid unnecessary processing
  const weekEntries = useMemo(() => {
    return entries.filter(entry => {
      const start = parseISO(entry.startTime as unknown as string);
      return isWithinInterval(start, { start: weekStart, end: weekEnd });
    });
  }, [entries, weekStart, weekEnd]);

  // Positioning helper
  const getEventStyle = (entry: CalendarEntryResponse) => {
    const start = parseISO(entry.startTime as unknown as string);
    const end = parseISO(entry.endTime as unknown as string);
    
    // Calculate vertical position
    const startHour = getHours(start) + (start.getMinutes() / 60);
    const endHour = getHours(end) + (end.getMinutes() / 60);
    const duration = endHour - startHour;
    
    // Relative to grid start
    const topOffset = startHour - START_HOUR;
    
    return {
      top: `${(topOffset / HOURS_COUNT) * 100}%`,
      height: `${(duration / HOURS_COUNT) * 100}%`,
    };
  };

  const getTypeStyles = (type: string, openToJoin: boolean, isMasked?: boolean) => {
    // Masked events show as gray/busy
    if (isMasked) {
      return "bg-gray-200 border-gray-400 text-gray-600 opacity-75 cursor-default";
    }
    
    switch (type) {
      case "available":
        return "bg-emerald-100 border-emerald-300 text-emerald-900 hover:bg-emerald-200";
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

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border overflow-hidden">
      {/* Header: Days of Week */}
      <div className="grid grid-cols-8 border-b bg-gray-50/50 backdrop-blur">
        <div className="p-4 border-r text-xs font-medium text-muted-foreground text-center flex items-center justify-center">
          GMT{format(new Date(), "x")}
        </div>
        {days.map((day) => (
          <div 
            key={day.toString()} 
            className={cn(
              "p-3 text-center border-r last:border-r-0 transition-colors",
              isToday(day) ? "bg-primary/5" : ""
            )}
          >
            <div className={cn("text-xs font-medium uppercase mb-1", isToday(day) ? "text-primary" : "text-muted-foreground")}>
              {format(day, "EEE")}
            </div>
            <div className={cn(
              "text-lg font-bold w-8 h-8 flex items-center justify-center mx-auto rounded-full",
              isToday(day) ? "bg-primary text-primary-foreground shadow-md" : "text-foreground"
            )}>
              {format(day, "d")}
            </div>
          </div>
        ))}
      </div>

      {/* Grid: Time Slots */}
      <div className="flex-1 overflow-y-auto relative custom-scrollbar">
        <div className="grid grid-cols-8 relative min-h-[800px]">
          {/* Time Labels Column */}
          <div className="border-r bg-gray-50/30 sticky left-0 z-10">
            {hours.map((hour) => (
              <div key={hour} className="h-20 border-b text-xs text-muted-foreground p-2 text-right relative">
                <span className="-top-2.5 relative">{format(setHours(new Date(), hour), "h a")}</span>
              </div>
            ))}
          </div>

          {/* Days Columns */}
          {days.map((day) => {
            // Find entries for this day
            const dayEntries = weekEntries.filter(e => isSameDay(parseISO(e.startTime as unknown as string), day));

            return (
              <div key={day.toString()} className="relative border-r last:border-r-0 group">
                {/* Background grid lines */}
                {hours.map((hour) => (
                  <div 
                    key={`${day}-${hour}`}
                    className="h-20 border-b hover:bg-gray-50/80 transition-colors cursor-pointer"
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
                      "absolute inset-x-1 rounded-md border p-2 text-xs shadow-sm overflow-hidden z-10 transition-all",
                      entry.isMasked ? "" : "cursor-pointer",
                      getTypeStyles(entry.type, entry.openToJoin || false, entry.isMasked)
                    )}
                    style={getEventStyle(entry)}
                    onClick={(e) => {
                      e.stopPropagation();
                      // Don't open event dialog for masked entries
                      if (!entry.isMasked) {
                        onEventClick(entry);
                      }
                    }}
                    whileHover={entry.isMasked ? {} : { scale: 1.02, zIndex: 20 }}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                  >
                    <div className="font-semibold truncate flex items-center gap-1">
                      {entry.type === 'available' && <Clock className="w-3 h-3" />}
                      {entry.title}
                    </div>
                    {entry.location && !entry.isMasked && (
                      <div className="flex items-center gap-1 text-[10px] opacity-80 truncate mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />
                        {entry.location}
                      </div>
                    )}
                    {entry.type === 'event' && entry.openToJoin && !entry.isMasked && (
                      <div className="absolute bottom-1 right-1">
                         <div className="bg-white/30 backdrop-blur rounded-full px-1.5 py-0.5 text-[10px] flex items-center gap-0.5">
                           <Users className="w-2.5 h-2.5" />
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
