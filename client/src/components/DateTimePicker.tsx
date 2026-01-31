import { useState, useRef, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, ChevronUp, ChevronDown } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DateTimePickerProps {
  startValue: string;
  endValue: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  disabled?: boolean;
  minEndDate?: string;
}

const ITEM_HEIGHT = 40;
const VISIBLE_ITEMS = 7;
const CENTER_OFFSET = Math.floor(VISIBLE_ITEMS / 2);

function AmPmToggle({ 
  isPM, 
  onChange 
}: { 
  isPM: boolean; 
  onChange: (isPM: boolean) => void;
}) {
  const touchStartY = useRef(0);
  
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };
  
  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    if (Math.abs(deltaY) > 20) {
      onChange(deltaY > 0);
    }
  };

  return (
    <div 
      className="relative select-none touch-none flex flex-col items-center justify-center"
      style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS, width: '100%' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div 
        className="absolute inset-x-0 top-0 bg-gradient-to-b from-background to-transparent z-10 pointer-events-none" 
        style={{ height: ITEM_HEIGHT * 2.5 }}
      />
      <div 
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background to-transparent z-10 pointer-events-none" 
        style={{ height: ITEM_HEIGHT * 2.5 }}
      />
      
      <div 
        className="text-muted-foreground/30 cursor-pointer text-lg"
        style={{ height: ITEM_HEIGHT }}
        onClick={() => onChange(false)}
      >
        {isPM ? 'AM' : ''}
      </div>
      <div 
        className="text-foreground font-medium text-2xl flex items-center justify-center"
        style={{ height: ITEM_HEIGHT }}
      >
        {isPM ? 'PM' : 'AM'}
      </div>
      <div 
        className="text-muted-foreground/30 cursor-pointer text-lg"
        style={{ height: ITEM_HEIGHT }}
        onClick={() => onChange(true)}
      >
        {isPM ? '' : 'PM'}
      </div>
    </div>
  );
}

function ScrollWheel({ 
  value, 
  onChange, 
  items,
  loop = false,
  displayMap,
  padZero = true
}: { 
  value: number; 
  onChange: (val: number) => void; 
  items: number[];
  loop?: boolean;
  displayMap?: Record<number, string>;
  padZero?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const touchStartY = useRef(0);
  const lastTouchY = useRef(0);
  const lastTouchTime = useRef(0);
  const velocity = useRef(0);
  const isDragging = useRef(false);
  const animationRef = useRef<number | null>(null);
  const baseIndex = items.indexOf(value);

  const getWrappedIndex = (index: number): number => {
    if (loop) {
      return ((index % items.length) + items.length) % items.length;
    }
    return Math.max(0, Math.min(index, items.length - 1));
  };

  const stopAnimation = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    setIsAnimating(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    stopAnimation();
    const touchY = e.touches[0].clientY;
    touchStartY.current = touchY;
    lastTouchY.current = touchY;
    lastTouchTime.current = Date.now();
    velocity.current = 0;
    isDragging.current = true;
    setDragOffset(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    e.preventDefault();
    
    const touchY = e.touches[0].clientY;
    const now = Date.now();
    const dt = now - lastTouchTime.current;
    
    if (dt > 0) {
      velocity.current = (lastTouchY.current - touchY) / dt * 16;
    }
    
    lastTouchY.current = touchY;
    lastTouchTime.current = now;
    
    const deltaY = touchStartY.current - touchY;
    setDragOffset(deltaY);
  };

  const handleTouchEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;
    
    const currentVelocity = velocity.current;
    
    if (Math.abs(currentVelocity) > 2) {
      setIsAnimating(true);
      let vel = currentVelocity;
      let accumulatedOffset = dragOffset;
      let currentBaseIndex = baseIndex;
      const friction = 0.94;
      
      const animate = () => {
        vel *= friction;
        accumulatedOffset += vel;
        
        const indexesMoved = Math.floor(accumulatedOffset / ITEM_HEIGHT);
        if (indexesMoved !== 0) {
          currentBaseIndex = getWrappedIndex(currentBaseIndex + indexesMoved);
          onChange(items[currentBaseIndex]);
          accumulatedOffset -= indexesMoved * ITEM_HEIGHT;
        }
        
        if (Math.abs(vel) < 0.3) {
          const finalSnap = Math.round(accumulatedOffset / ITEM_HEIGHT);
          if (finalSnap !== 0) {
            const newIndex = getWrappedIndex(currentBaseIndex + finalSnap);
            onChange(items[newIndex]);
          }
          setDragOffset(0);
          setIsAnimating(false);
          return;
        }
        
        setDragOffset(accumulatedOffset);
        animationRef.current = requestAnimationFrame(animate);
      };
      
      animationRef.current = requestAnimationFrame(animate);
    } else {
      const indexOffset = Math.round(dragOffset / ITEM_HEIGHT);
      if (indexOffset !== 0) {
        const newIndex = getWrappedIndex(baseIndex + indexOffset);
        onChange(items[newIndex]);
      }
      setDragOffset(0);
    }
  };
  
  useEffect(() => {
    return () => stopAnimation();
  }, []);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const direction = e.deltaY > 0 ? 1 : -1;
    const newIndex = getWrappedIndex(baseIndex + direction);
    onChange(items[newIndex]);
  };

  const handleClick = (indexOffset: number) => {
    if (indexOffset === 0) return;
    const newIndex = getWrappedIndex(baseIndex + indexOffset);
    onChange(items[newIndex]);
  };

  const currentIndexOffset = dragOffset / ITEM_HEIGHT;
  
  const renderItems = [];
  const extraItems = 2;
  for (let i = -CENTER_OFFSET - extraItems; i <= CENTER_OFFSET + extraItems; i++) {
    const rawIndex = baseIndex + i;
    
    if (!loop && (rawIndex < 0 || rawIndex >= items.length)) continue;
    
    const itemIndex = getWrappedIndex(rawIndex);
    const item = items[itemIndex];
    
    const visualOffset = i - currentIndexOffset;
    const distanceFromCenter = Math.abs(visualOffset);
    
    if (distanceFromCenter > CENTER_OFFSET + 1) continue;
    
    const yPosition = (CENTER_OFFSET + visualOffset) * ITEM_HEIGHT;
    
    let opacity = 1;
    let fontSize = 24;
    
    if (distanceFromCenter < 0.5) {
      opacity = 1;
      fontSize = 24;
    } else if (distanceFromCenter < 1.5) {
      opacity = 0.6 - (distanceFromCenter - 0.5) * 0.2;
      fontSize = 22 - (distanceFromCenter - 0.5) * 2;
    } else if (distanceFromCenter < 2.5) {
      opacity = 0.4 - (distanceFromCenter - 1.5) * 0.15;
      fontSize = 20 - (distanceFromCenter - 1.5) * 2;
    } else {
      opacity = 0.25 - (distanceFromCenter - 2.5) * 0.1;
      fontSize = 18 - (distanceFromCenter - 2.5) * 2;
    }
    
    opacity = Math.max(0.1, Math.min(1, opacity));
    fontSize = Math.max(14, fontSize);

    const displayValue = displayMap && displayMap[item] !== undefined 
      ? displayMap[item] 
      : (padZero ? item.toString().padStart(2, '0') : item.toString());

    renderItems.push(
      <div
        key={`${i}-${item}`}
        className="absolute left-0 right-0 flex items-center justify-center font-medium cursor-pointer text-foreground"
        style={{
          height: ITEM_HEIGHT,
          top: yPosition,
          fontSize: `${fontSize}px`,
          opacity,
          transition: (isDragging.current || isAnimating) ? 'none' : 'all 0.15s ease-out',
        }}
        onClick={() => handleClick(i)}
      >
        {displayValue}
      </div>
    );
  }

  const handleIncrement = () => {
    const newIndex = getWrappedIndex(baseIndex + 1);
    onChange(items[newIndex]);
  };

  const handleDecrement = () => {
    const newIndex = getWrappedIndex(baseIndex - 1);
    onChange(items[newIndex]);
  };

  return (
    <div 
      ref={containerRef}
      className="relative select-none overflow-hidden touch-none group"
      style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS, width: '100%' }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
    >
      <div 
        className="absolute inset-x-0 top-0 bg-gradient-to-b from-background to-transparent z-10 pointer-events-none" 
        style={{ height: ITEM_HEIGHT * 2.5 }}
      />
      <div 
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background to-transparent z-10 pointer-events-none" 
        style={{ height: ITEM_HEIGHT * 2.5 }}
      />
      
      {/* Up arrow button - visible on hover for desktop */}
      <button
        type="button"
        onClick={handleDecrement}
        className="absolute top-1 left-1/2 -translate-x-1/2 z-20 p-1 rounded-full bg-muted/80 hover:bg-muted opacity-0 group-hover:opacity-100 transition-opacity hidden lg:block"
        aria-label="Previous value"
      >
        <ChevronUp className="w-4 h-4" />
      </button>
      
      {/* Down arrow button - visible on hover for desktop */}
      <button
        type="button"
        onClick={handleIncrement}
        className="absolute bottom-1 left-1/2 -translate-x-1/2 z-20 p-1 rounded-full bg-muted/80 hover:bg-muted opacity-0 group-hover:opacity-100 transition-opacity hidden lg:block"
        aria-label="Next value"
      >
        <ChevronDown className="w-4 h-4" />
      </button>
      
      <div className="relative h-full">
        {renderItems}
      </div>
    </div>
  );
}

function TimePicker({ 
  value, 
  onChange,
  open,
  onOpenChange,
  disabled 
}: { 
  value: Date; 
  onChange: (date: Date) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
}) {
  const [hour, setHour] = useState(() => {
    const h = value.getHours();
    return h === 0 ? 12 : h > 12 ? h - 12 : h;
  });
  const [minute, setMinute] = useState(value.getMinutes());
  const [isPM, setIsPM] = useState(value.getHours() >= 12);

  useEffect(() => {
    const h = value.getHours();
    setHour(h === 0 ? 12 : h > 12 ? h - 12 : h);
    setMinute(value.getMinutes());
    setIsPM(h >= 12);
  }, [value]);

  const applyTime = () => {
    const newDate = new Date(value);
    let hour24 = hour;
    if (isPM && hour !== 12) {
      hour24 = hour + 12;
    } else if (!isPM && hour === 12) {
      hour24 = 0;
    }
    newDate.setHours(hour24, minute, 0, 0);
    onChange(newDate);
    onOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "text-lg font-semibold text-foreground hover:text-primary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
            "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded px-1"
          )}
          data-testid="time-picker-trigger"
        >
          {format(value, "h:mm a")}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3 bg-background border shadow-lg" align="center">
        <div className="relative">
          <div 
            className="absolute left-0 right-0 bg-muted/50 rounded-lg pointer-events-none z-0"
            style={{ 
              top: ITEM_HEIGHT * CENTER_OFFSET,
              height: ITEM_HEIGHT
            }}
          />
          <div className="flex items-start relative z-10">
            <div className="w-16">
              <ScrollWheel
                value={hour}
                onChange={setHour}
                items={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
                loop
                padZero={false}
              />
            </div>
            <div className="w-16">
              <ScrollWheel
                value={minute}
                onChange={setMinute}
                items={Array.from({ length: 60 }, (_, i) => i)}
                loop
              />
            </div>
            <div className="w-14">
              <AmPmToggle
                isPM={isPM}
                onChange={setIsPM}
              />
            </div>
          </div>
        </div>
        <Button 
          type="button"
          className="w-full mt-3" 
          size="sm"
          onClick={applyTime}
          data-testid="time-picker-done"
        >
          Done
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function DatePicker({
  value,
  onChange,
  open,
  onOpenChange,
  disabled,
  minDate
}: {
  value: Date;
  onChange: (date: Date) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  minDate?: Date;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "text-sm font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1",
            "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded px-1"
          )}
          data-testid="date-picker-trigger"
        >
          <CalendarIcon className="h-3.5 w-3.5" />
          {format(value, "EEE, MMM d")}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 bg-background border shadow-lg" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(date) => {
            if (date) {
              const newDate = new Date(value);
              newDate.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
              onChange(newDate);
              onOpenChange(false);
            }
          }}
          disabled={minDate ? (date) => date < minDate : undefined}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}

export function DateTimePicker({
  startValue,
  endValue,
  onStartChange,
  onEndChange,
  disabled = false,
  minEndDate
}: DateTimePickerProps) {
  const [startDateOpen, setStartDateOpen] = useState(false);
  const [startTimeOpen, setStartTimeOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const [endTimeOpen, setEndTimeOpen] = useState(false);

  // Parse dates with fallback for invalid values
  const parseDate = (value: string, fallback: Date): Date => {
    if (!value) return fallback;
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? fallback : parsed;
  };

  const now = new Date();
  const defaultStart = new Date(now);
  defaultStart.setMinutes(0, 0, 0);
  const defaultEnd = new Date(defaultStart);
  defaultEnd.setHours(defaultEnd.getHours() + 1);

  const startDate = parseDate(startValue, defaultStart);
  const endDate = parseDate(endValue, defaultEnd);
  const minEnd = minEndDate ? parseDate(minEndDate, defaultStart) : undefined;

  const handleStartDateChange = (newDate: Date) => {
    const formatted = format(newDate, "yyyy-MM-dd'T'HH:mm");
    onStartChange(formatted);
  };

  const handleStartTimeChange = (newDate: Date) => {
    const formatted = format(newDate, "yyyy-MM-dd'T'HH:mm");
    onStartChange(formatted);
  };

  const handleEndDateChange = (newDate: Date) => {
    const formatted = format(newDate, "yyyy-MM-dd'T'HH:mm");
    onEndChange(formatted);
  };

  const handleEndTimeChange = (newDate: Date) => {
    const formatted = format(newDate, "yyyy-MM-dd'T'HH:mm");
    onEndChange(formatted);
  };

  return (
    <div className="flex items-stretch justify-between gap-4 py-3">
      <div className="flex-1 text-center">
        <div className="space-y-1">
          <DatePicker
            value={startDate}
            onChange={handleStartDateChange}
            open={startDateOpen}
            onOpenChange={setStartDateOpen}
            disabled={disabled}
          />
          <TimePicker
            value={startDate}
            onChange={handleStartTimeChange}
            open={startTimeOpen}
            onOpenChange={setStartTimeOpen}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="flex items-center text-muted-foreground">
        <span className="text-sm">to</span>
      </div>

      <div className="flex-1 text-center">
        <div className="space-y-1">
          <DatePicker
            value={endDate}
            onChange={handleEndDateChange}
            open={endDateOpen}
            onOpenChange={setEndDateOpen}
            disabled={disabled}
            minDate={minEnd}
          />
          <TimePicker
            value={endDate}
            onChange={handleEndTimeChange}
            open={endTimeOpen}
            onOpenChange={setEndTimeOpen}
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  );
}
