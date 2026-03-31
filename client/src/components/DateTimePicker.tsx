import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface DateTimePickerProps {
  startValue: string;
  endValue: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  disabled?: boolean;
  minEndDate?: string;
}

export function DateTimePicker({
  startValue,
  endValue,
  onStartChange,
  onEndChange,
  disabled = false,
  minEndDate,
}: DateTimePickerProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <CalendarIcon className="w-3 h-3" />
          Start
        </label>
        <input
          type="datetime-local"
          value={startValue}
          onChange={(e) => onStartChange(e.target.value)}
          disabled={disabled}
          data-testid="input-start-datetime"
          className={cn(
            "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground",
            "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "[color-scheme:light] dark:[color-scheme:dark]"
          )}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <CalendarIcon className="w-3 h-3" />
          End
        </label>
        <input
          type="datetime-local"
          value={endValue}
          onChange={(e) => onEndChange(e.target.value)}
          disabled={disabled}
          min={minEndDate || startValue}
          data-testid="input-end-datetime"
          className={cn(
            "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground",
            "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "[color-scheme:light] dark:[color-scheme:dark]"
          )}
        />
      </div>
    </div>
  );
}
