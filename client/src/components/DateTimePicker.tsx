import { useState, useRef, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, ChevronUp, ChevronDown, Check } from "lucide-react";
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
  // When true (editing/viewing an existing event) the actual date/time is shown
  // right away. When false (creating a new event) each button shows its prompt
  // ("Choose start time") until the user actually picks a time, even though the
  // form already holds a sensible default underneath.
  showValuesImmediately?: boolean;
}

const ITEM_HEIGHT = 44;
const VISIBLE_ITEMS = 5;
const CENTER_OFFSET = Math.floor(VISIBLE_ITEMS / 2);

function useTouchDevice() {
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => {
    setIsTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);
  return isTouch;
}

function AmPmToggle({ isPM, onChange }: { isPM: boolean; onChange: (isPM: boolean) => void }) {
  const touchStartY = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => { touchStartY.current = e.touches[0].clientY; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    if (Math.abs(deltaY) > 20) onChange(deltaY > 0);
  };

  return (
    <div
      className="relative select-none touch-none flex flex-col items-center justify-center"
      style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS, width: "100%" }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-background to-transparent z-10 pointer-events-none" style={{ height: ITEM_HEIGHT * 2 }} />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background to-transparent z-10 pointer-events-none" style={{ height: ITEM_HEIGHT * 2 }} />
      <div className="text-muted-foreground/30 cursor-pointer text-base" style={{ height: ITEM_HEIGHT }} onClick={() => onChange(false)}>
        {isPM ? "AM" : ""}
      </div>
      <div className="text-foreground font-semibold text-xl flex items-center justify-center" style={{ height: ITEM_HEIGHT }}>
        {isPM ? "PM" : "AM"}
      </div>
      <div className="text-muted-foreground/30 cursor-pointer text-base" style={{ height: ITEM_HEIGHT }} onClick={() => onChange(true)}>
        {isPM ? "" : "PM"}
      </div>
    </div>
  );
}

function ScrollWheel({
  value, onChange, items, loop = false, padZero = true
}: {
  value: number; onChange: (val: number) => void; items: number[]; loop?: boolean; padZero?: boolean;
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

  const getWrappedIndex = (index: number) => {
    if (loop) return ((index % items.length) + items.length) % items.length;
    return Math.max(0, Math.min(index, items.length - 1));
  };

  const stopAnimation = () => {
    if (animationRef.current) { cancelAnimationFrame(animationRef.current); animationRef.current = null; }
    setIsAnimating(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    stopAnimation();
    const touchY = e.touches[0].clientY;
    touchStartY.current = touchY; lastTouchY.current = touchY;
    lastTouchTime.current = Date.now(); velocity.current = 0;
    isDragging.current = true; setDragOffset(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    e.preventDefault();
    const touchY = e.touches[0].clientY;
    const now = Date.now(); const dt = now - lastTouchTime.current;
    if (dt > 0) velocity.current = (lastTouchY.current - touchY) / dt * 16;
    lastTouchY.current = touchY; lastTouchTime.current = now;
    setDragOffset(touchStartY.current - touchY);
  };

  const handleTouchEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const currentVelocity = velocity.current;
    if (Math.abs(currentVelocity) > 2) {
      setIsAnimating(true);
      let vel = currentVelocity; let accumulatedOffset = dragOffset;
      let currentBaseIndex = baseIndex; const friction = 0.94;
      const animate = () => {
        vel *= friction; accumulatedOffset += vel;
        const indexesMoved = Math.floor(accumulatedOffset / ITEM_HEIGHT);
        if (indexesMoved !== 0) {
          currentBaseIndex = getWrappedIndex(currentBaseIndex + indexesMoved);
          onChange(items[currentBaseIndex]); accumulatedOffset -= indexesMoved * ITEM_HEIGHT;
        }
        if (Math.abs(vel) < 0.3) {
          const finalSnap = Math.round(accumulatedOffset / ITEM_HEIGHT);
          if (finalSnap !== 0) onChange(items[getWrappedIndex(currentBaseIndex + finalSnap)]);
          setDragOffset(0); setIsAnimating(false); return;
        }
        setDragOffset(accumulatedOffset); animationRef.current = requestAnimationFrame(animate);
      };
      animationRef.current = requestAnimationFrame(animate);
    } else {
      const indexOffset = Math.round(dragOffset / ITEM_HEIGHT);
      if (indexOffset !== 0) onChange(items[getWrappedIndex(baseIndex + indexOffset)]);
      setDragOffset(0);
    }
  };

  useEffect(() => () => stopAnimation(), []);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    onChange(items[getWrappedIndex(baseIndex + (e.deltaY > 0 ? 1 : -1))]);
  };

  const handleClick = (indexOffset: number) => {
    if (indexOffset === 0) return;
    onChange(items[getWrappedIndex(baseIndex + indexOffset)]);
  };

  const currentIndexOffset = dragOffset / ITEM_HEIGHT;
  const renderItems = [];
  for (let i = -CENTER_OFFSET - 1; i <= CENTER_OFFSET + 1; i++) {
    const rawIndex = baseIndex + i;
    if (!loop && (rawIndex < 0 || rawIndex >= items.length)) continue;
    const itemIndex = getWrappedIndex(rawIndex);
    const item = items[itemIndex];
    const visualOffset = i - currentIndexOffset;
    const distanceFromCenter = Math.abs(visualOffset);
    if (distanceFromCenter > CENTER_OFFSET + 0.5) continue;
    const yPosition = (CENTER_OFFSET + visualOffset) * ITEM_HEIGHT;
    let opacity = distanceFromCenter < 0.5 ? 1 : distanceFromCenter < 1.5 ? 0.55 - (distanceFromCenter - 0.5) * 0.15 : 0.3 - (distanceFromCenter - 1.5) * 0.15;
    opacity = Math.max(0.1, Math.min(1, opacity));
    const fontSize = distanceFromCenter < 0.5 ? 22 : distanceFromCenter < 1.5 ? 18 : 15;
    const displayValue = padZero ? item.toString().padStart(2, "0") : item.toString();
    renderItems.push(
      <div
        key={`${i}-${item}`}
        className="absolute left-0 right-0 flex items-center justify-center font-medium cursor-pointer text-foreground"
        style={{
          height: ITEM_HEIGHT, top: yPosition, fontSize: `${fontSize}px`, opacity,
          transition: (isDragging.current || isAnimating) ? "none" : "all 0.15s ease-out",
        }}
        onClick={() => handleClick(i)}
      >
        {displayValue}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative select-none overflow-hidden touch-none group"
      style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS, width: "100%" }}
      onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} onWheel={handleWheel}
    >
      {/* Fade top */}
      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-background to-transparent z-10 pointer-events-none" style={{ height: ITEM_HEIGHT * 1.8 }} />
      {/* Fade bottom */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background to-transparent z-10 pointer-events-none" style={{ height: ITEM_HEIGHT * 1.8 }} />
      {/* Desktop arrow up */}
      <button type="button" onClick={() => onChange(items[getWrappedIndex(baseIndex - 1)])}
        className="absolute top-1 left-1/2 -translate-x-1/2 z-20 p-1 rounded-full bg-muted/80 hover:bg-muted opacity-0 group-hover:opacity-100 transition-opacity hidden lg:block">
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      {/* Desktop arrow down */}
      <button type="button" onClick={() => onChange(items[getWrappedIndex(baseIndex + 1)])}
        className="absolute bottom-1 left-1/2 -translate-x-1/2 z-20 p-1 rounded-full bg-muted/80 hover:bg-muted opacity-0 group-hover:opacity-100 transition-opacity hidden lg:block">
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      <div className="relative h-full">{renderItems}</div>
    </div>
  );
}

function TimePickerPopover({
  value, onChange, open, onOpenChange, disabled
}: {
  value: Date; onChange: (date: Date) => void; open: boolean; onOpenChange: (open: boolean) => void; disabled?: boolean;
}) {
  const [hour, setHour] = useState(() => { const h = value.getHours(); return h === 0 ? 12 : h > 12 ? h - 12 : h; });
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
    if (isPM && hour !== 12) hour24 = hour + 12;
    else if (!isPM && hour === 12) hour24 = 0;
    newDate.setHours(hour24, minute, 0, 0);
    onChange(newDate);
    onOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled}
          className={cn(
            "text-base font-semibold text-foreground hover:text-primary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
            "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded px-1"
          )}
          data-testid="time-picker-trigger">
          {format(value, "h:mm a")}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-4 bg-background border shadow-xl z-[80]" align="center">
        <div className="relative">
          {/* Center selection highlight bar */}
          <div
            className="absolute left-0 right-0 bg-primary/10 border-t-2 border-b-2 border-primary/30 rounded-lg pointer-events-none z-0"
            style={{ top: ITEM_HEIGHT * CENTER_OFFSET, height: ITEM_HEIGHT }}
          />
          <div className="flex items-start relative z-10">
            <div className="w-14"><ScrollWheel value={hour} onChange={setHour} items={[1,2,3,4,5,6,7,8,9,10,11,12]} loop padZero={false} /></div>
            <div className="flex items-center justify-center font-bold text-lg text-muted-foreground" style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS, marginTop: 0 }}>:</div>
            <div className="w-14"><ScrollWheel value={minute} onChange={setMinute} items={Array.from({length:60},(_,i)=>i)} loop /></div>
            <div className="w-12"><AmPmToggle isPM={isPM} onChange={setIsPM} /></div>
          </div>
        </div>
        <button
          type="button"
          onClick={applyTime}
          className="mt-3 w-full flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground py-2 text-sm font-medium hover:bg-primary/90 transition-colors"
          data-testid="time-picker-done"
        >
          <Check className="w-4 h-4" /> Done
        </button>
      </PopoverContent>
    </Popover>
  );
}

function DatePickerPopover({
  value, onChange, open, onOpenChange, disabled, minDate
}: {
  value: Date; onChange: (date: Date) => void; open: boolean; onOpenChange: (open: boolean) => void; disabled?: boolean; minDate?: Date;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled}
          className={cn(
            "text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1",
            "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded px-1"
          )}
          data-testid="date-picker-trigger">
          <CalendarIcon className="h-3 w-3" />
          {format(value, value.getFullYear() !== new Date().getFullYear() ? "EEE, MMM d, yyyy" : "EEE, MMM d")}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 bg-background border shadow-xl z-[80]" align="start">
        <Calendar mode="single" selected={value}
          onSelect={(date) => {
            if (date) {
              const newDate = new Date(value);
              newDate.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
              onChange(newDate); onOpenChange(false);
            }
          }}
          disabled={minDate ? (date) => date < minDate : undefined}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}

function DesktopDateTimePicker({ startValue, endValue, onStartChange, onEndChange, disabled }: DateTimePickerProps) {
  const [startDateOpen, setStartDateOpen] = useState(false);
  const [startTimeOpen, setStartTimeOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const [endTimeOpen, setEndTimeOpen] = useState(false);

  const parseDate = (value: string, fallback: Date) => {
    if (!value) return fallback;
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? fallback : parsed;
  };

  const now = new Date();
  const defaultStart = new Date(now); defaultStart.setMinutes(0, 0, 0);
  const defaultEnd = new Date(defaultStart); defaultEnd.setHours(defaultEnd.getHours() + 1);

  const startDate = parseDate(startValue, defaultStart);
  const endDate = parseDate(endValue, defaultEnd);

  const fmtISO = (d: Date) => format(d, "yyyy-MM-dd'T'HH:mm");

  const handleStartDate = (d: Date) => onStartChange(fmtISO(d));
  const handleStartTime = (d: Date) => onStartChange(fmtISO(d));
  const handleEndDate = (d: Date) => onEndChange(fmtISO(d));
  const handleEndTime = (d: Date) => onEndChange(fmtISO(d));

  return (
    <div className="grid grid-cols-2 gap-2">
      {/* Start */}
      <div className="flex flex-col gap-1 p-2 rounded-lg border border-input bg-muted/30">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium flex items-center gap-1">
          <CalendarIcon className="w-2.5 h-2.5" /> Start Time
        </span>
        <DatePickerPopover value={startDate} onChange={handleStartDate} open={startDateOpen} onOpenChange={setStartDateOpen} disabled={disabled} />
        <TimePickerPopover value={startDate} onChange={handleStartTime} open={startTimeOpen} onOpenChange={setStartTimeOpen} disabled={disabled} />
      </div>
      {/* End */}
      <div className="flex flex-col gap-1 p-2 rounded-lg border border-input bg-muted/30">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium flex items-center gap-1">
          <CalendarIcon className="w-2.5 h-2.5" /> End Time
        </span>
        <DatePickerPopover value={endDate} onChange={handleEndDate} open={endDateOpen} onOpenChange={setEndDateOpen} disabled={disabled} />
        <TimePickerPopover value={endDate} onChange={handleEndTime} open={endTimeOpen} onOpenChange={setEndTimeOpen} disabled={disabled} />
      </div>
    </div>
  );
}

function MobileDateTimePicker({ startValue, endValue, onStartChange, onEndChange, disabled, showValuesImmediately }: DateTimePickerProps) {
  // accent-color steers the OS-native picker's blue UI to our brand orange.
  // The native datetime-local input is overlaid transparently on top of a
  // styled button so tapping the button opens the OS picker; the button shows
  // the chosen value (or a prompt) since the native input itself is hidden.
  const accentStyle = { accentColor: "hsl(var(--primary))" } as React.CSSProperties;

  // On a new event the form already holds a default time, but we keep showing
  // the prompt ("Choose start time") until the user actually picks one. Editing
  // an existing event shows the real value right away via showValuesImmediately.
  const [startPicked, setStartPicked] = useState(false);
  const [endPicked, setEndPicked] = useState(false);

  // datetime-local values look like "2026-05-29T21:00" (local time, no tz).
  // Date on the first line, time on the second.
  const renderValue = (value: string) => {
    const parsed = new Date(value);
    if (!value || isNaN(parsed.getTime())) return null;
    return (
      <span className="flex flex-col items-center leading-tight">
        <span className="text-xs font-medium text-muted-foreground">{format(parsed, parsed.getFullYear() !== new Date().getFullYear() ? "MMM d, yyyy" : "MMM d")}</span>
        <span className="text-sm font-semibold text-foreground">{format(parsed, "h:mm a")}</span>
      </span>
    );
  };

  // Phones open the OS picker automatically when the overlaid input is tapped,
  // but desktop browsers only focus the (invisible) input — so explicitly open
  // the browser's picker on click where supported.
  const openPicker = (e: React.MouseEvent<HTMLInputElement>) => {
    try {
      (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      // showPicker can throw (e.g. not user-activated or unsupported) — the
      // input is still focused, so keyboard editing remains possible.
    }
  };

  const startContent = (showValuesImmediately || startPicked) ? renderValue(startValue) : null;
  const endContent = (showValuesImmediately || endPicked) ? renderValue(endValue) : null;

  // Two-line prompt ("Choose start" / "time") so both buttons wrap identically
  // and stay the same size as the two-line value display.
  const renderPrompt = (firstLine: string) => (
    <span className="flex flex-col items-center leading-tight">
      <span className="text-sm font-semibold text-foreground">{firstLine}</span>
      <span className="text-sm font-semibold text-foreground">time</span>
    </span>
  );

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          aria-hidden="true"
          tabIndex={-1}
          className="w-full min-h-[3.5rem] flex items-center justify-center rounded-lg border border-input bg-background px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {startContent ?? renderPrompt("Choose start")}
        </button>
        <input
          type="datetime-local" value={startValue}
          onFocus={() => setStartPicked(true)}
          onClick={openPicker}
          onChange={(e) => { setStartPicked(true); onStartChange(e.target.value); }}
          disabled={disabled} data-testid="input-start-datetime"
          aria-label="Choose start time"
          style={accentStyle}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />
      </div>
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          aria-hidden="true"
          tabIndex={-1}
          className="w-full min-h-[3.5rem] flex items-center justify-center rounded-lg border border-input bg-background px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {endContent ?? renderPrompt("Choose end")}
        </button>
        <input
          type="datetime-local" value={endValue}
          onFocus={() => setEndPicked(true)}
          onClick={openPicker}
          onChange={(e) => { setEndPicked(true); onEndChange(e.target.value); }}
          disabled={disabled} data-testid="input-end-datetime"
          aria-label="Choose end time"
          style={accentStyle}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
}

export function DateTimePicker(props: DateTimePickerProps) {
  // Use the native datetime-local picker everywhere. It's clean on iOS, and
  // browsers on desktop/Android render their own equivalent. accentColor
  // tints the OS picker's selected date / confirm UI to our brand orange,
  // while "today" stays in the OS's default blue — so the two are visually
  // distinct.
  return <MobileDateTimePicker {...props} />;
}
