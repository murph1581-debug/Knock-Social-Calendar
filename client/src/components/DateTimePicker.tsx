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

const ITEM_HEIGHT = 34;
const VISIBLE_ITEMS = 7;

function ScrollWheel({ 
  value, 
  onChange, 
  items,
  label,
  loop = false,
  displayMap
}: { 
  value: number; 
  onChange: (val: number) => void; 
  items: number[];
  label?: string;
  loop?: boolean;
  displayMap?: Record<number, string>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);
  const currentIndex = items.indexOf(value);

  const getItemAtOffset = (offset: number): number | null => {
    const targetIndex = currentIndex + offset;
    if (loop) {
      const wrappedIndex = ((targetIndex % items.length) + items.length) % items.length;
      return items[wrappedIndex];
    } else {
      if (targetIndex >= 0 && targetIndex < items.length) {
        return items[targetIndex];
      }
      return null;
    }
  };

  const selectByOffset = (offset: number) => {
    const targetIndex = currentIndex + offset;
    if (loop) {
      const wrappedIndex = ((targetIndex % items.length) + items.length) % items.length;
      onChange(items[wrappedIndex]);
    } else {
      const clampedIndex = Math.max(0, Math.min(targetIndex, items.length - 1));
      onChange(items[clampedIndex]);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    e.preventDefault();
    const deltaY = touchStartY.current - e.touches[0].clientY;
    
    if (Math.abs(deltaY) > 12) {
      const direction = deltaY > 0 ? 1 : -1;
      selectByOffset(direction);
      touchStartY.current = e.touches[0].clientY;
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const direction = e.deltaY > 0 ? 1 : -1;
    selectByOffset(direction);
  };

  const visibleItems = [];
  const halfVisible = Math.floor(VISIBLE_ITEMS / 2);
  for (let i = -halfVisible; i <= halfVisible; i++) {
    visibleItems.push({ item: getItemAtOffset(i), offset: i });
  }

  return (
    <div className="flex flex-col items-center">
      {label && <span className="text-xs text-muted-foreground mb-1">{label}</span>}
      <div 
        ref={containerRef}
        className="relative select-none overflow-hidden"
        style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onWheel={handleWheel}
        data-testid={label ? `time-wheel-${label.toLowerCase()}` : undefined}
      >
        <div 
          className="absolute inset-x-0 top-0 bg-gradient-to-b from-background via-background/70 to-transparent z-10 pointer-events-none" 
          style={{ height: ITEM_HEIGHT * 3 }}
        />
        <div 
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background via-background/70 to-transparent z-10 pointer-events-none" 
          style={{ height: ITEM_HEIGHT * 3 }}
        />
        <div 
          className="absolute inset-x-0 border-y border-muted-foreground/20 pointer-events-none z-10" 
          style={{ top: ITEM_HEIGHT * 3, height: ITEM_HEIGHT }}
        />
        
        <div className="h-full flex flex-col">
          {visibleItems.map(({ item, offset }, idx) => {
            const distance = Math.abs(offset);
            return (
              <div
                key={idx}
                className={cn(
                  "flex items-center justify-center font-medium transition-all duration-100 cursor-pointer",
                  offset === 0 
                    ? "text-foreground" 
                    : "text-muted-foreground"
                )}
                style={{
                  height: ITEM_HEIGHT,
                  fontSize: offset === 0 ? '22px' : distance === 1 ? '18px' : distance === 2 ? '15px' : '13px',
                  opacity: offset === 0 ? 1 : distance === 1 ? 0.5 : distance === 2 ? 0.3 : 0.15,
                }}
                onClick={() => item !== null && selectByOffset(offset)}
              >
                {item !== null ? (displayMap && displayMap[item] !== undefined ? displayMap[item] : item.toString().padStart(2, '0')) : ''}
              </div>
            );
          })}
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
        <div className="flex items-start gap-0">
          <div className="w-14">
            <ScrollWheel
              value={hour}
              onChange={setHour}
              items={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
              loop
            />
          </div>
          <div className="w-14">
            <ScrollWheel
              value={minute}
              onChange={setMinute}
              items={Array.from({ length: 60 }, (_, i) => i)}
              loop
            />
          </div>
          <div className="w-14">
            <ScrollWheel
              value={isPM ? 1 : 0}
              onChange={(v) => setIsPM(v === 1)}
              items={[0, 1]}
              displayMap={{ 0: 'AM', 1: 'PM' }}
            />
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
