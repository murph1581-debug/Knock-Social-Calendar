import { useMemo, useState, useRef, useEffect, useCallback, useLayoutEffect } from "react";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addDays, isSameDay, isToday, parseISO, isWithinInterval, addHours, startOfDay, endOfDay, getHours, setHours, setMinutes, subDays, startOfMonth, endOfMonth, isSameMonth, addMonths } from "date-fns";
import { motion, useMotionValue, animate } from "framer-motion";
import { Plus, Users, Clock, MapPin, X, ChevronLeft, ChevronRight, Sun } from "lucide-react";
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
  onVisibleDateChange?: (date: Date) => void; // For updating month header display only
  onMonthDayClick?: (date: Date) => void; // For navigating from month view to day/3day view
  viewingUser?: User;
  isOwner: boolean;
  isFriendCalendar?: boolean;
  viewMode?: 'day' | '3day' | 'month';
  condensed?: boolean;
  hideNavArrows?: boolean;
  onTodayEventsClick?: () => void;
  jumpToTodayNonce?: number;
  hasUnseenFriendEvents?: boolean;
};

export function CalendarGrid({ currentDate, entries, onSlotClick, onEventClick, onDateChange, onVisibleDateChange, onMonthDayClick, viewingUser, isOwner, isFriendCalendar = false, viewMode = '3day', condensed = false, hideNavArrows = false, onTodayEventsClick, jumpToTodayNonce = 0, hasUnseenFriendEvents = false }: CalendarGridProps) {
  const START_HOUR = 0;
  const END_HOUR = 24;
  const HOURS_COUNT = END_HOUR - START_HOUR;
  const HOUR_HEIGHT = condensed ? 25 : 50;
  const GRID_HEIGHT = HOURS_COUNT * HOUR_HEIGHT;

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const allDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const hours = Array.from({ length: HOURS_COUNT }, (_, i) => i + START_HOUR);

  // Calculate mobile start index to center a given date
  const getMobileStartIndexForDate = (date: Date) => {
    const dayOfWeek = date.getDay();
    // Convert to Monday-based index (Mon=0, Tue=1, etc.)
    const mondayBasedIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    // We want the date to be the center (position 1), so startIndex = mondayBasedIndex - 1
    return Math.max(0, Math.min(mondayBasedIndex - 1, 4));
  };

  // Initialize with currentDate centered (currentDate is today on app load)
  const [mobileStartIndex, setMobileStartIndex] = useState(() => getMobileStartIndexForDate(currentDate));
  // Refs to always have current values in animation callbacks (avoid stale closures)
  // Note: mobileStartIndexRef is updated ONLY by swipes and edge refresh, NOT on every render
  // This prevents random re-renders from resetting our swipe position
  const mobileStartIndexRef = useRef(mobileStartIndex);
  const currentDateRef = useRef(currentDate);
  // Only update currentDateRef (it's read-only from props), NOT mobileStartIndexRef
  currentDateRef.current = currentDate;
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const daysWrapperRef = useRef<HTMLDivElement>(null);
  const [isJumpingToToday, setIsJumpingToToday] = useState(false);
  const isSwipeNavigatingRef = useRef(false); // Flag to prevent useEffect from resetting mobileStartIndex during swipe
  const isInitialMount = useRef(true);
  const [hoveredEventId, setHoveredEventId] = useState<number | null>(null);

  const [isMobile, setIsMobile] = useState(false);
  const [isPositionInitialized, setIsPositionInitialized] = useState(false);
  
  // Smooth drag scrolling state
  const dragOffset = useMotionValue(0);
  const baseOffsetRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const touchHistoryRef = useRef<{ x: number; time: number }[]>([]);
  const axisLockRef = useRef<'horizontal' | 'vertical' | null>(null);
  const isDraggingRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const dayWidthRef = useRef(0);
  
  
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);
  
  // Calculate day column width for drag calculations (recompute on resize)
  useEffect(() => {
    const updateDayWidth = () => {
      if (isMobile && daysWrapperRef.current) {
        // Measure the actual wrapper width (the flex-1 container that holds the days)
        const wrapperWidth = daysWrapperRef.current.offsetWidth;
        dayWidthRef.current = wrapperWidth / 3;
        // Update base offset (to hide the 21 extra days on the left)
        baseOffsetRef.current = -21 * dayWidthRef.current;
        setIsPositionInitialized(true);
      }
    };
    
    // Small delay to ensure DOM is ready
    const timer = setTimeout(updateDayWidth, 50);
    
    // Listen for resize events to update width on orientation change
    window.addEventListener('resize', updateDayWidth);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateDayWidth);
    };
  }, [isMobile]);

  // For mobile, pre-render 3-4 weeks of days for smooth scrolling without glitches
  // Uses mobileStartIndex state which triggers re-render when edge refresh happens
  const getVisibleDays = () => {
    // For mobile with day view, show previous, current, and next day for smooth swiping
    if (isMobile && viewMode === 'day') {
      return [subDays(currentDate, 1), currentDate, addDays(currentDate, 1)];
    }
    
    // For mobile with 3-day view, use smooth scrolling
    if (isMobile && viewMode === '3day') {
      // Pre-render 21 days before and 27 days after the current view (7 weeks total)
      // This allows smooth swiping without re-rendering
      const baseDay = addDays(weekStart, mobileStartIndex);
      const days: Date[] = [];
      
      // 21 days before (3 weeks)
      for (let i = 21; i >= 1; i--) {
        days.push(subDays(baseDay, i));
      }
      // Current day and 27 days after (4 weeks total from current position)
      for (let i = 0; i <= 27; i++) {
        days.push(addDays(baseDay, i));
      }
      
      return days; // 49 days total (7 weeks)
    }
    
    // Desktop view modes
    if (viewMode === 'day') {
      return [currentDate];
    }
    
    if (viewMode === '3day') {
      return [subDays(currentDate, 1), currentDate, addDays(currentDate, 1)];
    }
    
    // Default: week view (7 days)
    return allDays;
  };
  
  const visibleDays = getVisibleDays();
  
  // Get grid class based on view mode (desktop only)
  const getGridColsClass = () => {
    if (isMobile) return "";
    if (viewMode === 'day') return "grid grid-cols-1";
    if (viewMode === '3day') return "grid grid-cols-3";
    return "grid grid-cols-7";
  };
  
  // Combined transform: base offset (to hide extra days) + drag offset
  const combinedOffset = useMotionValue(0);
  
  // Update combined offset whenever drag changes
  useEffect(() => {
    const updateCombined = () => {
      const newValue = baseOffsetRef.current + dragOffset.get();
      if (dragOffset.get() === 0) {
        combinedOffset.jump(newValue);
      } else {
        combinedOffset.set(newValue);
      }
    };
    updateCombined();
    const unsubscribe = dragOffset.on("change", updateCombined);
    return () => unsubscribe();
  }, [dragOffset, combinedOffset]);
  
  // Initialize position when dayWidth is calculated
  useEffect(() => {
    if (isPositionInitialized && isMobile) {
      combinedOffset.jump(baseOffsetRef.current);
    }
  }, [isPositionInitialized, isMobile, combinedOffset]);

  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      touchStartRef.current = null;
      touchHistoryRef.current = [];
      axisLockRef.current = null;
      isDraggingRef.current = false;
    };
  }, []);

  // Track navigation version to trigger offset reset
  const [navigationVersion, setNavigationVersion] = useState(0);
  
  // Ref for the touch container to add native event listeners
  const touchContainerRef = useRef<HTMLDivElement>(null);
  
  // Reset offset synchronously when navigation happens (prevents flash)
  useLayoutEffect(() => {
    if (navigationVersion > 0 && isMobile && dayWidthRef.current > 0) {
      // Reset everything for the newly rendered days
      const dayWidth = dayWidthRef.current;
      baseOffsetRef.current = -21 * dayWidth;
      dragOffset.jump(0);
      combinedOffset.jump(-21 * dayWidth);
      mobileStartIndexRef.current = 0;
    }
  }, [navigationVersion, dragOffset, combinedOffset, isMobile]);

  // Native touch handlers for proper axis locking (passive: false required)
  useEffect(() => {
    if (!isMobile) return;
    
    const container = touchContainerRef.current;
    if (!container) return;

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
      touchHistoryRef.current = [{ x: touch.clientX, time: Date.now() }];
      axisLockRef.current = null;
      isDraggingRef.current = false;
      setIsDragging(false);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current) return;
      
      const touch = e.touches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = touch.clientY - touchStartRef.current.y;
      
      // Determine axis lock if not already set (after 10px of movement)
      if (!axisLockRef.current && (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10)) {
        if (Math.abs(deltaX) > Math.abs(deltaY)) {
          axisLockRef.current = 'horizontal';
          isDraggingRef.current = true;
          setIsDragging(true);
        } else {
          axisLockRef.current = 'vertical';
        }
      }
      
      // If locked to horizontal, prevent ALL default behavior and move calendar
      if (axisLockRef.current === 'horizontal') {
        e.preventDefault();
        e.stopPropagation();
        
        // Apply a visual deadzone - don't show movement until drag exceeds threshold
        // This prevents small accidental drags from causing visible event shifting
        const visualDeadzone = 20;
        let visualOffset = 0;
        if (Math.abs(deltaX) > visualDeadzone) {
          visualOffset = deltaX > 0 ? deltaX - visualDeadzone : deltaX + visualDeadzone;
        }
        dragOffset.set(visualOffset);
        
        // Track touch history for velocity calculation (use actual deltaX, not adjusted)
        touchHistoryRef.current.push({ x: touch.clientX, time: Date.now() });
        if (touchHistoryRef.current.length > 3) {
          touchHistoryRef.current.shift();
        }
      }
      // If locked to vertical, allow native scrolling
    };

    const handleTouchEnd = () => {
      if (!touchStartRef.current) return;
      
      const offset = dragOffset.get();
      const dayWidth = dayWidthRef.current || 100;
      
      // Calculate velocity from recent touch history
      let velocity = 0;
      const history = touchHistoryRef.current;
      if (history.length >= 2) {
        const last = history[history.length - 1];
        const prev = history[Math.max(0, history.length - 3)];
        const timeDelta = (last.time - prev.time) / 1000;
        if (timeDelta > 0) {
          velocity = (last.x - prev.x) / timeDelta;
        }
      }
      
      let daysToMove = 0;
      
      if (axisLockRef.current === 'horizontal') {
        const deadzone = dayWidth * 0.25;
        const quickSwipeVelocity = 800;
        
        if (Math.abs(velocity) > quickSwipeVelocity) {
          daysToMove = velocity > 0 ? -3 : 3;
        } else if (Math.abs(offset) > deadzone) {
          const daysMoved = Math.round(-offset / dayWidth);
          daysToMove = Math.max(-3, Math.min(3, daysMoved));
        }
        
        if (daysToMove !== 0) {
          // Calculate the new base offset (just slide, no re-rendering!)
          const newBaseOffset = baseOffsetRef.current + (-daysToMove * dayWidth);
          
          // Animate the dragOffset to snap position, then update base offset
          const targetDragOffset = -daysToMove * dayWidth;
          
          animate(dragOffset, targetDragOffset, {
            type: "tween",
            duration: 0.25, // Fast snap
            ease: [0.25, 0.1, 0.25, 1],
            onComplete: () => {
              // Update base offset to new position and reset drag
              baseOffsetRef.current = newBaseOffset;
              dragOffset.jump(0);
              combinedOffset.jump(newBaseOffset);
              
              // Update mobileStartIndex to track which day is in view
              const currentIndex = mobileStartIndexRef.current;
              const newIndex = currentIndex + daysToMove;
              mobileStartIndexRef.current = newIndex;
              
              // Calculate visible center date for month header.
              // Rendered days are positioned relative to weekStart (see getVisibleDays),
              // so the visible center must be derived from weekStart too. Using currentDate
              // here caused the reported date to drift by (currentDate - weekStart).
              const weekStartValue = startOfWeek(currentDateRef.current, { weekStartsOn: 1 });
              const visibleCenterDate = addDays(weekStartValue, newIndex + 1); // +1 for center of 3-day view
              
              // Check if we're getting close to the edge of pre-rendered days
              // We have 21 days before and 27 days after (index 0 = start of current week)
              // Refresh when within 10 days of edge to avoid blank areas
              if (newIndex < -11 || newIndex > 17) {
                // Need to refresh - center the pre-rendered range on current position
                isSwipeNavigatingRef.current = true;
                
                // Update state to trigger re-render with new days
                // The useLayoutEffect will reset the offset after render
                setMobileStartIndex(0);
                onDateChange?.(visibleCenterDate); // This triggers data refresh
                setNavigationVersion(v => v + 1);
              } else {
                // Just update the month header display without re-rendering
                onVisibleDateChange?.(visibleCenterDate);
              }
            }
          });
        } else {
          // Snap back to original position - gentle roll
          animate(dragOffset, 0, {
            type: "tween",
            duration: 0.2,
            ease: [0.25, 0.1, 0.25, 1],
          });
        }
      }
      
      // Reset touch tracking
      touchStartRef.current = null;
      touchHistoryRef.current = [];
      axisLockRef.current = null;
      isDraggingRef.current = false;
      setIsDragging(false);
    };

    const handleTouchCancel = () => {
      touchStartRef.current = null;
      touchHistoryRef.current = [];
      axisLockRef.current = null;
      isDraggingRef.current = false;
      setIsDragging(false);
      animate(dragOffset, 0, { type: "tween", duration: 0.15, ease: "easeOut" });
    };

    // Add event listeners with passive: false for touchmove to allow preventDefault
    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [isMobile, dragOffset, onDateChange]);

  // Reset swipe direction after animation
  useEffect(() => {
    if (swipeDirection) {
      const timer = setTimeout(() => setSwipeDirection(null), 300);
      return () => clearTimeout(timer);
    }
  }, [swipeDirection, mobileStartIndex]);

  // Reset mobileStartIndex when currentDate changes externally (e.g., month picker or week buttons)
  // Skip reset on initial mount, when isJumpingToToday is true, or during swipe navigation
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    // Skip reset during swipe navigation (we set mobileStartIndex ourselves)
    if (isSwipeNavigatingRef.current) {
      isSwipeNavigatingRef.current = false;
      return;
    }
    if (!isJumpingToToday) {
      mobileStartIndexRef.current = 0; // Sync ref with state
      setMobileStartIndex(0);
    }
    // Only trigger on currentDate changes, not on isJumpingToToday changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDate]);

  const weekEntries = useMemo(() => {
    return entries.filter(entry => {
      const start = parseISO(entry.startTime as unknown as string);
      const end = parseISO(entry.endTime as unknown as string);
      // Include events that overlap with the week (start before week ends AND end after week starts)
      return start <= weekEnd && end >= weekStart;
    });
  }, [entries, weekStart, weekEnd]);

  // Get event style for a specific day (handles multi-day events)
  const getEventStyleForDay = (entry: CalendarEntryResponse, day: Date) => {
    const eventStart = parseISO(entry.startTime as unknown as string);
    const eventEnd = parseISO(entry.endTime as unknown as string);
    const dayStart = startOfDay(day);
    const dayEnd = endOfDay(day);
    
    // Calculate the portion of the event that falls on this day
    const displayStart = eventStart < dayStart ? dayStart : eventStart;
    
    // If event ends on or after this day's end, cap at 24:00
    const extendsToEndOfDay = eventEnd >= dayEnd;
    
    const startHour = getHours(displayStart) + (displayStart.getMinutes() / 60);
    const endHour = extendsToEndOfDay 
      ? 24 // Cap at midnight if event extends past this day
      : getHours(eventEnd) + (eventEnd.getMinutes() / 60);
    const duration = Math.max(endHour - startHour, 0.5); // Minimum 30 min display
    
    const topOffset = startHour - START_HOUR;
    
    return {
      top: `${(topOffset / HOURS_COUNT) * 100}%`,
      height: `${(duration / HOURS_COUNT) * 100}%`,
    };
  };

  // Calculate overlap positions for events on a given day (handles multi-day events)
  const calculateOverlapPositions = (dayEntries: CalendarEntryResponse[], day?: Date) => {
    if (dayEntries.length === 0) return new Map<number, { column: number; totalColumns: number }>();

    // Parse times and sort by start time, adjusting for multi-day events
    const dayStart = day ? startOfDay(day) : new Date(0);
    const dayEnd = day ? endOfDay(day) : new Date(8640000000000000);
    
    const eventsWithTimes = dayEntries.map(entry => {
      const eventStart = parseISO(entry.startTime as unknown as string);
      const eventEnd = parseISO(entry.endTime as unknown as string);
      
      // Calculate the portion of the event that falls on this day
      const displayStart = eventStart < dayStart ? dayStart : eventStart;
      
      // If event ends on or after this day's end, cap at 24:00 (1440 minutes)
      const extendsToEndOfDay = eventEnd >= dayEnd;
      
      return {
        id: entry.id,
        startMinutes: getHours(displayStart) * 60 + displayStart.getMinutes(),
        endMinutes: extendsToEndOfDay ? 24 * 60 : getHours(eventEnd) * 60 + eventEnd.getMinutes(),
      };
    }).sort((a, b) => a.startMinutes - b.startMinutes);

    // Track which column each event is in and overlap groups
    const positions = new Map<number, { column: number; totalColumns: number }>();
    const columns: { endMinutes: number; id: number }[] = [];

    for (const event of eventsWithTimes) {
      // Find first available column (one that ends before this event starts)
      let column = 0;
      while (column < columns.length && columns[column].endMinutes > event.startMinutes) {
        column++;
      }

      // Assign to this column
      if (column < columns.length) {
        columns[column] = { endMinutes: event.endMinutes, id: event.id };
      } else {
        columns.push({ endMinutes: event.endMinutes, id: event.id });
      }

      positions.set(event.id, { column, totalColumns: 0 });
    }

    // Second pass: determine max columns for each overlap group
    for (const event of eventsWithTimes) {
      const overlappingEvents = eventsWithTimes.filter(other => 
        other.startMinutes < event.endMinutes && other.endMinutes > event.startMinutes
      );
      
      const maxColumn = Math.max(...overlappingEvents.map(e => positions.get(e.id)!.column)) + 1;
      
      for (const overlapping of overlappingEvents) {
        const pos = positions.get(overlapping.id)!;
        pos.totalColumns = Math.max(pos.totalColumns, maxColumn);
      }
    }

    return positions;
  };

  const getEventPositionStyle = (
    entry: CalendarEntryResponse, 
    positions: Map<number, { column: number; totalColumns: number }>,
    day: Date
  ) => {
    const baseStyle = getEventStyleForDay(entry, day);
    const position = positions.get(entry.id);
    
    if (!position || position.totalColumns <= 1) {
      return baseStyle;
    }

    const columnWidth = 100 / position.totalColumns;
    const leftOffset = position.column * columnWidth;
    const padding = isMobile ? 1 : 2; // px padding between events

    return {
      ...baseStyle,
      left: `calc(${leftOffset}% + ${padding}px)`,
      right: 'auto',
      width: `calc(${columnWidth}% - ${padding * 2}px)`,
    };
  };

  const isPastEntry = (entry: CalendarEntryResponse) => {
    const endTime = parseISO(entry.endTime as unknown as string);
    return endTime < new Date();
  };

  const getTypeStyles = (entry: CalendarEntryResponse) => {
    const { type, openToJoin, isMasked, viewerAttendanceStatus } = entry;
    const isPast = isPastEntry(entry);
    
    // Check if current viewer is going or maybe
    const isViewerGoing = viewerAttendanceStatus === 'going';
    const isViewerMaybe = viewerAttendanceStatus === 'maybe';

    // True when this is the user's own event and at least one friend is going
    const hasFriendGoing = !isFriendCalendar && type === 'event' && !isMasked && !isPast &&
      (entry.attendees?.some(a => a.status === 'going') ?? false);
    
    if (isMasked) {
      return "bg-gray-200 dark:bg-gray-700 border-gray-400 dark:border-gray-500 text-gray-600 dark:text-gray-300 opacity-75 cursor-default";
    }
    
    // Past entries are grayed out
    if (isPast) {
      return "bg-gray-200 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 opacity-60 cursor-pointer";
    }
    
    // Events where the viewer is going show in blue
    if (type === 'event' && isViewerGoing) {
      return "bg-blue-100 dark:bg-blue-900 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100 hover:bg-blue-200 dark:hover:bg-blue-800";
    }

    // Events where the viewer said "maybe" show blue with a yellow border to draw attention
    if (type === 'event' && isViewerMaybe) {
      return "bg-blue-100 dark:bg-blue-900 border-2 border-yellow-400 dark:border-yellow-500 text-blue-900 dark:text-blue-100 hover:bg-blue-200 dark:hover:bg-blue-800";
    }
    
    if (isFriendCalendar) {
      switch (type) {
        case "available":
          return "bg-emerald-100 dark:bg-emerald-900 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-200 dark:hover:bg-emerald-800 cursor-pointer";
        case "unavailable":
          return "bg-rose-100 dark:bg-rose-900 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 opacity-80";
        case "event":
          // Orange for events user is invited to or can see but hasn't accepted
          return "bg-orange-100 dark:bg-orange-900 border-orange-300 dark:border-orange-700 text-orange-900 dark:text-orange-100 hover:bg-orange-200 dark:hover:bg-orange-800";
        default:
          return "bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100";
      }
    }

    switch (type) {
      case "available":
        return "bg-emerald-100 dark:bg-emerald-900 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100";
      case "unavailable":
        return "bg-rose-100 dark:bg-rose-900 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 opacity-80";
      case "event":
        // Unified model: any visible event is joinable, so all events use the full-color style
        if (hasFriendGoing) {
          return "bg-orange-100 dark:bg-orange-900 border-2 border-purple-400 dark:border-purple-500 text-orange-900 dark:text-orange-100 hover:bg-orange-200 dark:hover:bg-orange-800";
        }
        return "bg-orange-100 dark:bg-orange-900 border-orange-300 dark:border-orange-700 text-orange-900 dark:text-orange-100 hover:bg-orange-200 dark:hover:bg-orange-800";
      default:
        return "bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100";
    }
  };

  const getTodayHighlightColor = () => {
    return isFriendCalendar ? "bg-purple-500 dark:bg-purple-400" : "bg-primary dark:bg-orange-500";
  };

  const getHeaderBgColor = () => {
    return isFriendCalendar ? "bg-purple-50 dark:bg-purple-900/30" : "bg-orange-50 dark:bg-orange-900/30";
  };

  const getTimeColumnBgColor = () => {
    return isFriendCalendar ? "bg-purple-50/50 dark:bg-gray-900" : "bg-orange-50/50 dark:bg-gray-900";
  };

  const handleJumpToToday = () => {
    const today = new Date();
    // Calculate the target start index for today to be in center
    const todayDayOfWeek = today.getDay();
    // Convert to Monday-based index (Mon=0, Tue=1, etc.)
    const mondayBasedIndex = todayDayOfWeek === 0 ? 6 : todayDayOfWeek - 1;
    // We want today to be the center (position 1), so startIndex = mondayBasedIndex - 1
    const targetStartIndex = Math.max(0, Math.min(mondayBasedIndex - 1, 4));
    
    // Set flag to prevent useEffect from resetting mobileStartIndex
    setIsJumpingToToday(true);
    mobileStartIndexRef.current = targetStartIndex;
    setMobileStartIndex(targetStartIndex);
    onDateChange?.(today);
    
    // Reset base offset for pre-rendered content (day 0 of view = index 21 in pre-rendered array)
    const dayWidth = dayWidthRef.current || 100;
    baseOffsetRef.current = -21 * dayWidth;
    dragOffset.jump(0);
    combinedOffset.jump(baseOffsetRef.current);
    
    // Reset flag after a tick
    setTimeout(() => setIsJumpingToToday(false), 100);
  };

  // Trigger jump-to-today when the parent bumps the nonce (e.g. the "take me to today" button)
  const jumpNonceInitial = useRef(true);
  useEffect(() => {
    if (jumpNonceInitial.current) {
      jumpNonceInitial.current = false;
      return;
    }
    handleJumpToToday();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpToTodayNonce]);

  // Combine refs for the container (need both for resize and touch)
  const setContainerRefs = useCallback((node: HTMLDivElement | null) => {
    // Use Object.assign to update ref.current without TypeScript errors
    if (calendarContainerRef) {
      Object.assign(calendarContainerRef, { current: node });
    }
    if (touchContainerRef) {
      Object.assign(touchContainerRef, { current: node });
    }
  }, []);

  // Smooth drag for day and month views (finger-following)
  const viewDragOffset = useMotionValue(0);
  const viewTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const viewAxisLockedRef = useRef<'x' | 'y' | null>(null);
  const viewContainerRef = useRef<HTMLDivElement>(null);
  
  // Combined offset for day view: base offset (to show middle day) + drag offset
  const dayViewCombinedOffset = useMotionValue(0);
  const dayViewBaseOffsetRef = useRef(0);
  
  // Update day view combined offset when drag changes
  useEffect(() => {
    if (!isMobile || viewMode !== 'day') return;
    
    const updateCombined = () => {
      // Base offset is -1/3 of the strip (to center on current day which is the 2nd of 3)
      // The strip is 300% wide, so 1/3 of container = 100% of visible area = days wrapper width
      // Use daysWrapperRef to get width excluding time column
      const daysWrapper = daysWrapperRef.current;
      const wrapperWidth = daysWrapper?.offsetWidth || window.innerWidth;
      dayViewBaseOffsetRef.current = -wrapperWidth; // Offset by one day's width to show middle day
      dayViewCombinedOffset.set(dayViewBaseOffsetRef.current + viewDragOffset.get());
    };
    
    // Initial update
    updateCombined();
    
    // Subscribe to drag offset changes
    const unsubscribe = viewDragOffset.on('change', updateCombined);
    return () => unsubscribe();
  }, [isMobile, viewMode, viewDragOffset, dayViewCombinedOffset]);
  
  // Use non-passive event listeners for day view swipe (allows preventDefault)
  useEffect(() => {
    if (!isMobile || viewMode !== 'day') return;
    
    const container = viewContainerRef.current;
    if (!container) return;
    
    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      viewTouchStartRef.current = { x: touch.clientX, y: touch.clientY };
      viewAxisLockedRef.current = null;
    };
    
    const handleTouchMove = (e: TouchEvent) => {
      if (!viewTouchStartRef.current) return;
      
      const touch = e.touches[0];
      const deltaX = touch.clientX - viewTouchStartRef.current.x;
      const deltaY = touch.clientY - viewTouchStartRef.current.y;
      
      // Lock axis after 10px movement
      if (!viewAxisLockedRef.current && (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10)) {
        viewAxisLockedRef.current = Math.abs(deltaX) > Math.abs(deltaY) ? 'x' : 'y';
      }
      
      // Apply drag offset if horizontal swipe
      if (viewAxisLockedRef.current === 'x') {
        e.preventDefault();
        viewDragOffset.set(deltaX);
      }
    };
    
    const handleTouchEnd = () => {
      if (!viewTouchStartRef.current) return;
      
      const offset = viewDragOffset.get();
      // Use daysWrapperRef width to match the positioning calculation
      const wrapperWidth = daysWrapperRef.current?.offsetWidth || window.innerWidth;
      const threshold = wrapperWidth * 0.2;
      
      if (viewAxisLockedRef.current === 'x' && Math.abs(offset) > threshold) {
        const direction = offset > 0 ? 1 : -1;
        animate(viewDragOffset, direction * wrapperWidth, {
          type: "tween",
          duration: 0.2,
          ease: "easeOut",
          onComplete: () => {
            if (onDateChange) {
              onDateChange(addDays(currentDate, direction > 0 ? -1 : 1));
            }
            // Note: viewDragOffset is reset synchronously by the useLayoutEffect
            // keyed on currentDate, after the new days have rendered. Resetting it
            // here (before React re-renders) caused a one-frame flash of the old day.
          }
        });
      } else {
        animate(viewDragOffset, 0, { type: "tween", duration: 0.2, ease: "easeOut" });
      }
      
      viewTouchStartRef.current = null;
      viewAxisLockedRef.current = null;
    };
    
    // Add non-passive listeners to allow preventDefault
    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    
    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isMobile, viewMode, currentDate, onDateChange, viewDragOffset]);

  // Reset drag offset when date changes — must run synchronously before paint
  // (useLayoutEffect) so the newly-rendered days appear already centered,
  // avoiding a one-frame flash of the old position.
  useLayoutEffect(() => {
    viewDragOffset.jump(0);
    // Recenter the combined offset for the freshly rendered day strip
    if (isMobile && viewMode === 'day') {
      const wrapperWidth = daysWrapperRef.current?.offsetWidth || window.innerWidth;
      dayViewBaseOffsetRef.current = -wrapperWidth;
      dayViewCombinedOffset.jump(-wrapperWidth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDate, viewDragOffset]);

  // Get container width for calculating thresholds
  const getContainerWidth = useCallback(() => {
    return viewContainerRef.current?.offsetWidth || window.innerWidth;
  }, []);

  const handleViewTouchStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    viewTouchStartRef.current = { x: touch.clientX, y: touch.clientY };
    viewAxisLockedRef.current = null;
  }, []);

  const handleViewTouchMove = useCallback((e: React.TouchEvent) => {
    if (!viewTouchStartRef.current) return;
    
    const touch = e.touches[0];
    const deltaX = touch.clientX - viewTouchStartRef.current.x;
    const deltaY = touch.clientY - viewTouchStartRef.current.y;
    
    // Lock axis after 10px movement
    if (!viewAxisLockedRef.current && (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10)) {
      viewAxisLockedRef.current = Math.abs(deltaX) > Math.abs(deltaY) ? 'x' : 'y';
    }
    
    // Apply drag offset if horizontal swipe
    if (viewAxisLockedRef.current === 'x') {
      e.preventDefault();
      // Add resistance at edges (slow down as you drag further)
      const resistance = 0.5;
      viewDragOffset.set(deltaX * resistance + deltaX * 0.5);
    }
  }, [viewDragOffset]);

  const handleMonthTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!viewTouchStartRef.current) return;
    
    const offset = viewDragOffset.get();
    const containerWidth = getContainerWidth();
    const threshold = containerWidth * 0.2; // 20% of screen width
    
    if (viewAxisLockedRef.current === 'x' && Math.abs(offset) > threshold) {
      // Animate out, then change date
      const direction = offset > 0 ? 1 : -1;
      animate(viewDragOffset, direction * containerWidth, {
        type: "tween",
        duration: 0.2,
        ease: "easeOut",
        onComplete: () => {
          if (onDateChange) {
            onDateChange(addMonths(currentDate, direction > 0 ? -1 : 1));
          }
          viewDragOffset.jump(0);
        }
      });
    } else {
      // Snap back
      animate(viewDragOffset, 0, { type: "tween", duration: 0.2, ease: "easeOut" });
    }
    
    viewTouchStartRef.current = null;
    viewAxisLockedRef.current = null;
  }, [currentDate, onDateChange, viewDragOffset, getContainerWidth]);

  const handleDayTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!viewTouchStartRef.current) return;
    
    const offset = viewDragOffset.get();
    const containerWidth = getContainerWidth();
    const threshold = containerWidth * 0.2; // 20% of screen width
    
    if (viewAxisLockedRef.current === 'x' && Math.abs(offset) > threshold) {
      // Animate out, then change date
      const direction = offset > 0 ? 1 : -1;
      animate(viewDragOffset, direction * containerWidth, {
        type: "tween",
        duration: 0.2,
        ease: "easeOut",
        onComplete: () => {
          if (onDateChange) {
            onDateChange(addDays(currentDate, direction > 0 ? -1 : 1));
          }
          viewDragOffset.jump(0);
        }
      });
    } else {
      // Snap back
      animate(viewDragOffset, 0, { type: "tween", duration: 0.2, ease: "easeOut" });
    }
    
    viewTouchStartRef.current = null;
    viewAxisLockedRef.current = null;
  }, [currentDate, onDateChange, viewDragOffset, getContainerWidth]);

  // Helper function for month view events
  const getMonthEventsForDay = (day: Date) => {
    const dayStart = startOfDay(day);
    const dayEnd = endOfDay(day);
    return entries.filter(e => {
      const eventStart = parseISO(e.startTime as unknown as string);
      const eventEnd = parseISO(e.endTime as unknown as string);
      // Strict > on dayStart: an event ending exactly at midnight belongs to
      // the previous day and must not spill onto this (next) day.
      return eventStart <= dayEnd && eventEnd > dayStart;
    });
  };

  // Month view data calculations (needed even if we don't render month view to keep hooks consistent)
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const monthDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  const weeks: Date[][] = [];
  for (let i = 0; i < monthDays.length; i += 7) {
    weeks.push(monthDays.slice(i, i + 7));
  }

  // Month view rendering (works on both desktop and mobile)
  if (viewMode === 'month') {
    return (
      <div 
        ref={viewContainerRef}
        className="flex flex-col h-full bg-background rounded-xl shadow-sm border overflow-hidden"
        onTouchStart={handleViewTouchStart}
        onTouchMove={handleViewTouchMove}
        onTouchEnd={handleMonthTouchEnd}
        style={{ touchAction: 'pan-y pinch-zoom' }}
      >
        {/* Month view header - day names */}
        <div className={cn("grid grid-cols-7 border-b", getHeaderBgColor())}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
            <div key={day} className="p-2 text-center text-xs font-medium text-muted-foreground uppercase">
              {day}
            </div>
          ))}
        </div>
        {/* Month grid - wrapped in motion.div for smooth dragging */}
        <motion.div 
          className="flex-1 overflow-y-auto"
          style={{ x: viewDragOffset }}
        >
          {weeks.map((week, weekIdx) => (
            <div key={weekIdx} className="grid grid-cols-7 border-b last:border-b-0" style={{ minHeight: '100px' }}>
              {week.map(day => {
                const dayEvents = getMonthEventsForDay(day);
                const isCurrentMonth = isSameMonth(day, currentDate);
                const isTodayDay = isToday(day);
                
                return (
                  <div 
                    key={day.toString()} 
                    className={cn(
                      "border-r last:border-r-0 p-1 cursor-pointer hover-elevate transition-colors",
                      !isCurrentMonth && "bg-muted/50 text-muted-foreground",
                      isTodayDay && (isFriendCalendar ? "bg-purple-50 dark:bg-purple-950" : "bg-orange-50 dark:bg-orange-950")
                    )}
                    onClick={() => {
                      if (onMonthDayClick) {
                        onMonthDayClick(day);
                      }
                    }}
                    data-testid={`month-day-${format(day, 'yyyy-MM-dd')}`}
                  >
                    <div className={cn(
                      "text-sm font-medium w-6 h-6 flex items-center justify-center rounded-full mb-1",
                      isTodayDay && (isFriendCalendar ? "bg-purple-500 text-white" : "bg-primary text-white")
                    )}>
                      {format(day, 'd')}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(() => {
                        // Get unique colors - one dot per color type, max 3 dots
                        const colorMap: Record<string, { color: string; event: typeof dayEvents[0] }> = {};
                        for (const event of dayEvents) {
                          const hasAttendees = event.attendees && event.attendees.length > 0;
                          const colorKey = event.type === 'available' 
                            ? 'green' 
                            : event.type === 'unavailable' 
                              ? 'red' 
                              : hasAttendees
                                ? 'blue'
                                : 'orange';
                          const colorClass = event.type === 'available' 
                            ? 'bg-emerald-500' 
                            : event.type === 'unavailable' 
                              ? 'bg-rose-500' 
                              : hasAttendees
                                ? 'bg-blue-500'
                                : 'bg-orange-500';
                          if (!colorMap[colorKey]) {
                            colorMap[colorKey] = { color: colorClass, event };
                          }
                        }
                        const uniqueColors = Object.values(colorMap).slice(0, 3);
                        return uniqueColors.map(({ color, event }, idx) => (
                          <div 
                            key={idx}
                            role="button"
                            tabIndex={0}
                            className={cn(
                              "w-3 h-3 rounded-full cursor-pointer hover:scale-125 transition-transform",
                              color
                            )}
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEventClick(event); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onEventClick(event); }}}
                            title={event.title || event.type}
                            data-testid={`month-event-${event.id}`}
                          />
                        ));
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </motion.div>
      </div>
    );
  }

  return (
    <div 
      ref={(node) => {
        setContainerRefs(node);
        if (viewMode === 'day' && isMobile && node) {
          Object.assign(viewContainerRef, { current: node });
        }
      }}
      className="flex flex-col h-full bg-background rounded-xl shadow-sm border overflow-hidden relative"
      style={isMobile && viewMode === 'day' ? { touchAction: 'pan-y' } : undefined}
    >
      {/* Floating Navigation Arrows - stay centered while scrolling */}
      {!isMobile && onDateChange && !hideNavArrows && (
        <>
          <button
            onClick={() => {
              const increment = viewMode === 'day' ? 1 : viewMode === '3day' ? 3 : 7;
              onDateChange(subDays(currentDate, increment));
            }}
            className="absolute left-[52px] top-1/2 -translate-y-1/2 z-[55] w-8 h-16 flex items-center justify-center bg-background/80 hover:bg-muted border-2 border-border rounded-lg shadow-lg backdrop-blur-sm transition-all hover:scale-105"
            data-testid="button-calendar-nav-left"
          >
            <ChevronLeft className="w-5 h-5 text-foreground" />
          </button>
          <button
            onClick={() => {
              const increment = viewMode === 'day' ? 1 : viewMode === '3day' ? 3 : 7;
              onDateChange(addDays(currentDate, increment));
            }}
            className="absolute right-1 top-1/2 -translate-y-1/2 z-[45] w-8 h-16 flex items-center justify-center bg-background/80 hover:bg-muted border-2 border-border rounded-lg shadow-lg backdrop-blur-sm transition-all hover:scale-105"
            data-testid="button-calendar-nav-right"
          >
            <ChevronRight className="w-5 h-5 text-foreground" />
          </button>
        </>
      )}

      {/* Header: Days of Week - use scrollbar-gutter to match body alignment */}
      <div className={cn("flex border-b backdrop-blur overflow-hidden", getHeaderBgColor())} style={{ scrollbarGutter: 'stable' }}>
        <div className={cn("shrink-0 p-2 md:p-4 border-r text-[10px] md:text-xs font-medium text-muted-foreground text-center flex items-center justify-center", getHeaderBgColor(), isMobile ? "w-12" : "w-12")}>
          <div className="relative flex items-center justify-center">
            {hasUnseenFriendEvents && (
              <span
                className={cn(
                  "absolute inset-0 rounded-full animate-ping opacity-75",
                  isFriendCalendar ? "bg-purple-400" : "bg-orange-400"
                )}
                aria-hidden="true"
              />
            )}
            <motion.button
              onClick={() => onTodayEventsClick?.()}
              animate={hasUnseenFriendEvents ? { scale: [1, 1.15, 1] } : { scale: 1 }}
              transition={
                hasUnseenFriendEvents
                  ? { duration: 1.3, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.2 }
              }
              className={cn(
                "relative z-10 w-6 h-6 md:w-8 md:h-8 rounded-full flex items-center justify-center hover-elevate",
                isFriendCalendar ? "bg-purple-500 text-white" : "bg-orange-500 text-white",
                hasUnseenFriendEvents && "ring-2 ring-offset-1 ring-offset-transparent " +
                  (isFriendCalendar ? "ring-purple-300" : "ring-orange-300")
              )}
              data-testid="button-jump-to-today-trigger"
              aria-label={hasUnseenFriendEvents ? "On the docket today, new friends' events" : "On the docket today"}
            >
              <Sun className="w-3 h-3 md:w-4 md:h-4" />
            </motion.button>
          </div>
        </div>
        {/* Wrapper for days - takes remaining space and clips overflow */}
        <div ref={daysWrapperRef} className="flex-1 overflow-hidden">
          <motion.div 
            className={cn("flex", getGridColsClass())}
            style={isMobile && viewMode === '3day' ? { x: combinedOffset, width: `${(49 / 3) * 100}%` } : isMobile && viewMode === 'day' ? { x: dayViewCombinedOffset, width: '300%' } : undefined}
          >
            {visibleDays.map((day, index) => (
              <div 
                key={day.toString()} 
                className={cn(
                  "p-2 md:p-3 text-center border-r last:border-r-0 shrink-0",
                  isToday(day) ? (isFriendCalendar ? "bg-purple-500/5" : "bg-primary/5") : ""
                )}
                style={isMobile && viewMode === '3day' ? { flexBasis: `${100 / 49}%` } : isMobile && viewMode === 'day' ? { width: `${100 / 3}%` } : undefined}
              >
                <div className={cn(
                  "text-xs md:text-sm font-medium uppercase mb-1", 
                  isToday(day) ? (isFriendCalendar ? "text-purple-600" : "text-primary") : "text-muted-foreground"
                )}>
                  {format(day, "EEE")}
                </div>
                <div className={cn(
                  "text-base md:text-lg font-bold w-8 h-8 flex items-center justify-center mx-auto rounded-full",
                  isToday(day) ? `${getTodayHighlightColor()} text-white dark:text-white shadow-md` : "text-gray-900 dark:text-white"
                )}>
                  {format(day, "d")}
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      </div>

      
      {/* Grid: Time Slots */}
      <div 
        className="flex-1 overflow-y-auto relative custom-scrollbar overflow-x-hidden" 
        style={{ scrollbarGutter: 'stable' }} 
        ref={scrollContainerRef}
      >
        <div className={cn("flex relative")} style={{ minHeight: `${GRID_HEIGHT}px` }}>
          {/* Time Labels Column */}
          <div className={cn("border-r sticky left-0 z-50 shrink-0", getTimeColumnBgColor(), isMobile ? "w-12" : "w-12")}>
            {hours.map((hour) => (
              <div key={hour} className={cn("border-b border-gray-200 dark:border-gray-700 text-xs font-semibold pl-1 pr-1 md:pl-1 md:pr-2 text-right relative", condensed ? "" : "md:text-sm", isFriendCalendar ? "text-gray-500 dark:text-purple-400" : "text-gray-500 dark:text-orange-400")} style={{ height: `${HOUR_HEIGHT}px` }}>
                <span className={cn("relative px-0.5 dark:bg-gray-900", hour === START_HOUR ? "top-0" : "-top-2", isFriendCalendar ? "bg-purple-50" : "bg-orange-50")}>{format(setHours(new Date(), hour), "ha")}</span>
              </div>
            ))}
          </div>

          {/* Wrapper for days columns - takes remaining space */}
          <div className="flex-1 overflow-hidden">
            {/* Days Columns with smooth drag */}
            <motion.div
              className={cn("flex", getGridColsClass())}
              style={isMobile && viewMode === '3day' ? { x: combinedOffset, width: `${(49 / 3) * 100}%` } : isMobile && viewMode === 'day' ? { x: dayViewCombinedOffset, width: '300%' } : undefined}
            >
              {visibleDays.map((day) => {
                // For entries, check if the event overlaps with this day (handles multi-day events)
                const dayStart = startOfDay(day);
                const dayEnd = endOfDay(day);
                const dayEntries = entries.filter(e => {
                  const eventStart = parseISO(e.startTime as unknown as string);
                  const eventEnd = parseISO(e.endTime as unknown as string);
                  // Event overlaps with day if it starts before day ends AND ends after day starts.
                  // Strict > on dayStart: an event ending exactly at midnight belongs to the
                  // previous day, so it won't show a sliver at the top of the next day.
                  return eventStart <= dayEnd && eventEnd > dayStart;
                });
                const overlapPositions = calculateOverlapPositions(dayEntries, day);

                return (
                  <div 
                    key={day.toString()} 
                    className={cn("relative border-r last:border-r-0 group shrink-0")}
                    style={isMobile && viewMode === '3day' ? { flexBasis: `${100 / 49}%` } : isMobile && viewMode === 'day' ? { width: `${100 / 3}%` } : undefined}
                  >
                {/* Background grid lines */}
                {hours.map((hour) => (
                  <div 
                    key={`${day}-${hour}`}
                    className="border-b cursor-pointer hover-elevate"
                    style={{ height: `${HOUR_HEIGHT}px` }}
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
                {dayEntries.map((entry) => {
                  const positionStyle = getEventPositionStyle(entry, overlapPositions, day);
                  // Use this day's rendered height, including condensed and multi-day views.
                  const cardHeight = (parseFloat(positionStyle.height) / 100) * GRID_HEIGHT;
                  const wrapTitle = cardHeight >= (isMobile ? 60 : 76);
                  const hasOverlap = (overlapPositions.get(entry.id)?.totalColumns ?? 0) > 1;
                  const isHovered = hoveredEventId === entry.id;
                  
                  return (
                  <div
                    key={`${entry.id}-${format(day, 'yyyy-MM-dd')}`}
                    className={cn(
                      "absolute rounded-md border p-1 md:p-2 text-[10px] md:text-xs shadow-sm overflow-hidden z-10",
                      !hasOverlap && "inset-x-0.5 md:inset-x-1",
                      entry.isMasked ? "" : "cursor-pointer hover-elevate",
                      getTypeStyles(entry),
                      isHovered && !entry.isMasked && "ring-2 ring-primary/50 brightness-110 z-20",
                    )}
                    style={positionStyle}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!entry.isMasked) {
                        onEventClick(entry);
                      }
                    }}
                    onMouseEnter={() => !isMobile && setHoveredEventId(entry.id)}
                    onMouseLeave={() => !isMobile && setHoveredEventId(null)}
                  >
                    <div className={cn("font-semibold flex gap-1 min-w-0", wrapTitle ? "items-start" : "items-center")}>
                      {entry.type === 'available' && <Clock className="w-2.5 md:w-3 h-2.5 md:h-3 shrink-0" />}
                      <span className={cn("min-w-0", wrapTitle ? "line-clamp-2 break-words" : "truncate")}>{entry.title}</span>
                    </div>
                    {entry.location && !entry.isMasked && (
                      <div className="hidden md:flex items-center gap-1 text-[10px] opacity-80 truncate mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />
                        {entry.location}
                      </div>
                    )}
                    {entry.type === 'event' && !entry.isMasked && (
                      <div className="absolute bottom-0.5 md:bottom-1 right-0.5 md:right-1">
                         <div className="bg-white/30 dark:bg-black/30 backdrop-blur rounded-full px-1 py-0.5 text-[8px] md:text-[10px] flex items-center gap-0.5">
                           <Users className="w-2 md:w-2.5 h-2 md:h-2.5" />
                           {entry.attendees?.length || 0}
                         </div>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
                );
              })}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
