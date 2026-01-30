import { useState, useRef, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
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

function ScrollWheel({ 
  value, 
  onChange, 
  items,
  label 
}: { 
  value: number; 
  onChange: (val: number) => void; 
  items: number[];
  label: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimeout = useRef<NodeJS.Timeout>();

  const scrollToValue = useCallback((val: number, smooth = true) => {
    if (scrollRef.current) {
      const index = items.indexOf(val);
      if (index !== -1) {
        scrollRef.current.scrollTo({
          top: index * ITEM_HEIGHT,
          behavior: smooth ? 'smooth' : 'auto'
        });
      }
    }
  }, [items]);

  useEffect(() => {
    scrollToValue(value, false);
  }, []);

  useEffect(() => {
    if (!isScrolling) {
      scrollToValue(value, false);
    }
  }, [value, isScrolling, scrollToValue]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    
    setIsScrolling(true);
    
    if (scrollTimeout.current) {
      clearTimeout(scrollTimeout.current);
    }
    
    scrollTimeout.current = setTimeout(() => {
      if (!scrollRef.current) return;
      
      const scrollTop = scrollRef.current.scrollTop;
      const index = Math.round(scrollTop / ITEM_HEIGHT);
      const clampedIndex = Math.max(0, Math.min(index, items.length - 1));
      const newValue = items[clampedIndex];
      
      scrollRef.current.scrollTo({
        top: clampedIndex * ITEM_HEIGHT,
        behavior: 'smooth'
      });
      
      if (newValue !== value) {
        onChange(newValue);
      }
      
      setIsScrolling(false);
    }, 100);
  };

  return (
    <div className="flex flex-col items-center">
      <span className="text-xs text-muted-foreground mb-1">{label}</span>
      <div className="relative h-[120px] w-14 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-background to-transparent z-10 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-background to-transparent z-10 pointer-events-none" />
        <div className="absolute inset-x-0 top-10 h-10 border-y border-primary/20 pointer-events-none z-10" />
        <div 
          ref={scrollRef}
          className="h-full overflow-y-scroll scrollbar-hide"
          onScroll={handleScroll}
          style={{ 
            paddingTop: ITEM_HEIGHT, 
            paddingBottom: ITEM_HEIGHT,
            WebkitOverflowScrolling: 'touch',
            touchAction: 'pan-y',
            overscrollBehavior: 'contain'
          }}
          data-testid={`time-wheel-${label.toLowerCase()}`}
        >
          {items.map((item) => (
            <div
              key={item}
              className={cn(
                "h-10 flex items-center justify-center text-lg font-semibold cursor-pointer snap-center transition-all",
                item === value ? "text-foreground scale-110" : "text-muted-foreground/50"
              )}
              onClick={() => {
                onChange(item);
                scrollToValue(item);
              }}
            >
              {item.toString().padStart(2, '0')}
            </div>
          ))}
        </div>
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
      <PopoverContent className="w-auto p-4 bg-background border shadow-lg" align="center">
        <div className="flex items-center gap-1">
          <ScrollWheel
            value={hour}
            onChange={setHour}
            items={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
            label="Hour"
          />
          <span className="text-2xl font-semibold mt-6">:</span>
          <ScrollWheel
            value={minute}
            onChange={setMinute}
            items={Array.from({ length: 60 }, (_, i) => i)}
            label="Min"
          />
          <div className="flex flex-col gap-1 ml-2 mt-6">
            <Button
              type="button"
              variant={!isPM ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs px-3"
              onClick={() => setIsPM(false)}
              data-testid="time-picker-am"
            >
              AM
            </Button>
            <Button
              type="button"
              variant={isPM ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs px-3"
              onClick={() => setIsPM(true)}
              data-testid="time-picker-pm"
            >
              PM
            </Button>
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
