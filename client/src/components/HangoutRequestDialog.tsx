import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, parseISO, addMinutes, startOfHour, addHours } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Calendar, Clock, User } from "lucide-react";
import type { CalendarEntryResponse } from "@shared/schema";
import { useHangouts } from "@/hooks/use-hangouts";
import { useToast } from "@/hooks/use-toast";

const hangoutFormSchema = z.object({
  title: z.string().min(1, "Please describe what you'd like to do"),
  proposedStartTime: z.string(),
  proposedEndTime: z.string(),
});

type HangoutFormValues = z.infer<typeof hangoutFormSchema>;

type HangoutRequestDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  availableSlot: CalendarEntryResponse | null;
};

export function HangoutRequestDialog({ isOpen, onClose, availableSlot }: HangoutRequestDialogProps) {
  const { createHangoutRequest, isCreating } = useHangouts();
  const { toast } = useToast();
  const [timeOption, setTimeOption] = useState<"full" | "custom">("full");

  const form = useForm<HangoutFormValues>({
    resolver: zodResolver(hangoutFormSchema),
    defaultValues: {
      title: "",
      proposedStartTime: "",
      proposedEndTime: "",
    },
  });

  // Update form when availableSlot changes or timeOption changes
  useEffect(() => {
    if (availableSlot && isOpen) {
      const slotStart = parseISO(availableSlot.startTime as unknown as string);
      const slotEnd = parseISO(availableSlot.endTime as unknown as string);
      
      form.reset({
        title: form.getValues("title") || "",
        proposedStartTime: format(slotStart, "yyyy-MM-dd'T'HH:mm"),
        proposedEndTime: format(slotEnd, "yyyy-MM-dd'T'HH:mm"),
      });
      setTimeOption("full");
    }
  }, [availableSlot, isOpen]);

  // When switching to custom, keep the full slot times as starting point
  const handleTimeOptionChange = (value: "full" | "custom") => {
    setTimeOption(value);
    if (availableSlot && value === "full") {
      const slotStart = parseISO(availableSlot.startTime as unknown as string);
      const slotEnd = parseISO(availableSlot.endTime as unknown as string);
      form.setValue("proposedStartTime", format(slotStart, "yyyy-MM-dd'T'HH:mm"));
      form.setValue("proposedEndTime", format(slotEnd, "yyyy-MM-dd'T'HH:mm"));
    }
  };

  const handleSubmit = (values: HangoutFormValues) => {
    if (!availableSlot) return;

    const slotStart = parseISO(availableSlot.startTime as unknown as string);
    const slotEnd = parseISO(availableSlot.endTime as unknown as string);
    const proposedStart = new Date(values.proposedStartTime);
    const proposedEnd = new Date(values.proposedEndTime);

    // Validate that proposed time is within the available slot
    if (proposedStart < slotStart || proposedEnd > slotEnd) {
      toast({
        title: "Invalid time",
        description: `Please choose a time between ${format(slotStart, "h:mm a")} and ${format(slotEnd, "h:mm a")} on ${format(slotStart, "MMMM d")}.`,
        variant: "destructive",
      });
      return;
    }

    // Validate end time is after start time
    if (proposedEnd <= proposedStart) {
      toast({
        title: "Invalid time",
        description: "End time must be after start time",
        variant: "destructive",
      });
      return;
    }

    createHangoutRequest({
      availableSlotId: availableSlot.id,
      title: values.title,
      proposedStartTime: proposedStart.toISOString(),
      proposedEndTime: proposedEnd.toISOString(),
    }, {
      onSuccess: () => {
        toast({
          title: "Request sent!",
          description: `Your hangout request has been sent to ${availableSlot.host?.firstName || 'your friend'}`,
        });
        form.reset();
        onClose();
      },
      onError: () => {
        toast({
          title: "Error",
          description: "Failed to send hangout request",
          variant: "destructive",
        });
      },
    });
  };

  if (!availableSlot) return null;

  const slotStart = parseISO(availableSlot.startTime as unknown as string);
  const slotEnd = parseISO(availableSlot.endTime as unknown as string);
  
  // For custom time inputs, constrain min/max to the slot
  const minDateTime = format(slotStart, "yyyy-MM-dd'T'HH:mm");
  const maxDateTime = format(slotEnd, "yyyy-MM-dd'T'HH:mm");
  
  // Get current start time for end time minimum
  const currentStartTime = form.watch("proposedStartTime");

  // Friendly validation message instead of the browser's raw "2026-07-29T08:00" format
  const timeRangeMessage = `Please choose a time between ${format(slotStart, "h:mm a")} and ${format(slotEnd, "h:mm a")} on ${format(slotStart, "MMMM d")}.`;
  const handleInvalidTime = (e: React.FormEvent<HTMLInputElement>) => {
    (e.target as HTMLInputElement).setCustomValidity(timeRangeMessage);
  };
  const clearCustomValidity = (e: React.FormEvent<HTMLInputElement>) => {
    (e.target as HTMLInputElement).setCustomValidity("");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-green-600" />
            Request to Hang Out
          </DialogTitle>
          <DialogDescription>
            {availableSlot.host?.firstName || 'Your friend'} is available during this time. Send a request to meet up!
          </DialogDescription>
        </DialogHeader>

        <div className="bg-green-50 dark:bg-green-950 p-3 rounded-lg border border-green-200 dark:border-green-800 mb-4">
          <div className="flex items-center gap-2 text-sm font-medium text-green-800 dark:text-green-200">
            <Clock className="w-4 h-4" />
            Available: {format(slotStart, "EEE, MMM d")}
          </div>
          <div className="text-sm text-green-700 dark:text-green-300 mt-1">
            {format(slotStart, "h:mm a")} - {format(slotEnd, "h:mm a")}
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>What would you like to do?</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="Coffee, Lunch, Study session..." 
                      {...field} 
                      data-testid="input-hangout-title"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3">
              <Label className="text-sm font-medium">When?</Label>
              <RadioGroup 
                value={timeOption} 
                onValueChange={(v) => handleTimeOptionChange(v as "full" | "custom")}
                className="space-y-2"
              >
                <label 
                  htmlFor="full"
                  className={`flex items-center space-x-2 p-3 rounded-lg border hover-elevate cursor-pointer ${timeOption === "full" ? "border-primary bg-primary/5" : ""}`}
                >
                  <RadioGroupItem value="full" id="full" data-testid="radio-full-time" />
                  <div className="flex-1">
                    <div className="font-medium">Full time slot</div>
                    <div className="text-xs text-muted-foreground">
                      {format(slotStart, "h:mm a")} - {format(slotEnd, "h:mm a")}
                    </div>
                  </div>
                </label>
                <label 
                  htmlFor="custom"
                  className={`flex items-center space-x-2 p-3 rounded-lg border hover-elevate cursor-pointer ${timeOption === "custom" ? "border-primary bg-primary/5" : ""}`}
                >
                  <RadioGroupItem value="custom" id="custom" data-testid="radio-custom-time" />
                  <div className="flex-1">
                    <div className="font-medium">Custom time</div>
                    <div className="text-xs text-muted-foreground">
                      Choose a specific time within this slot
                    </div>
                  </div>
                </label>
              </RadioGroup>
            </div>

            {timeOption === "custom" && (
              <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 dark:bg-gray-900 rounded-lg border">
                <FormField
                  control={form.control}
                  name="proposedStartTime"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] uppercase tracking-wide text-muted-foreground">Start</FormLabel>
                      <FormControl>
                        <input
                          type="datetime-local"
                          {...field}
                          min={minDateTime}
                          max={maxDateTime}
                          onInvalid={handleInvalidTime}
                          onInput={clearCustomValidity}
                          data-testid="input-hangout-start"
                          className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="proposedEndTime"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] uppercase tracking-wide text-muted-foreground">End</FormLabel>
                      <FormControl>
                        <input
                          type="datetime-local"
                          {...field}
                          min={currentStartTime || minDateTime}
                          max={maxDateTime}
                          onInvalid={handleInvalidTime}
                          onInput={clearCustomValidity}
                          data-testid="input-hangout-end"
                          className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <p className="col-span-2 text-xs text-muted-foreground">
                  Times must be within {format(slotStart, "h:mm a")} - {format(slotEnd, "h:mm a")}
                </p>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} data-testid="button-cancel-hangout">
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating} data-testid="button-send-hangout-request">
                {isCreating ? "Sending..." : "Send Request"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
