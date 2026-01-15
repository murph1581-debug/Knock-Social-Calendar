import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, parseISO, isWithinInterval } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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

  const form = useForm<HangoutFormValues>({
    resolver: zodResolver(hangoutFormSchema),
    defaultValues: {
      title: "",
      proposedStartTime: "",
      proposedEndTime: "",
    },
  });

  // Update form when availableSlot changes using useEffect
  useEffect(() => {
    if (availableSlot && isOpen) {
      const slotStart = format(parseISO(availableSlot.startTime as unknown as string), "yyyy-MM-dd'T'HH:mm");
      const slotEnd = format(parseISO(availableSlot.endTime as unknown as string), "yyyy-MM-dd'T'HH:mm");
      form.reset({
        title: "",
        proposedStartTime: slotStart,
        proposedEndTime: slotEnd,
      });
    }
  }, [availableSlot, isOpen, form]);

  const handleSubmit = (values: HangoutFormValues) => {
    if (!availableSlot) return;

    // Validate that proposed time is within the available slot
    const slotStart = parseISO(availableSlot.startTime as unknown as string);
    const slotEnd = parseISO(availableSlot.endTime as unknown as string);
    const proposedStart = new Date(values.proposedStartTime);
    const proposedEnd = new Date(values.proposedEndTime);

    if (proposedStart < slotStart || proposedEnd > slotEnd) {
      toast({
        title: "Invalid time",
        description: "Your proposed time must be within the available slot",
        variant: "destructive",
      });
      return;
    }

    createHangoutRequest({
      availableSlotId: availableSlot.id,
      title: values.title,
      proposedStartTime: values.proposedStartTime,
      proposedEndTime: values.proposedEndTime,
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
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

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="proposedStartTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Time</FormLabel>
                    <FormControl>
                      <Input 
                        type="datetime-local" 
                        {...field} 
                        data-testid="input-hangout-start"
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
                    <FormLabel>End Time</FormLabel>
                    <FormControl>
                      <Input 
                        type="datetime-local" 
                        {...field} 
                        data-testid="input-hangout-end"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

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
