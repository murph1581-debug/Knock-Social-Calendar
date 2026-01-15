import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, addHours, parseISO } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { CalendarEntryResponse } from "@shared/schema";

const eventFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  location: z.string().optional(),
  type: z.enum(["available", "unavailable", "event"]),
  openToJoin: z.boolean().default(false),
  startTime: z.string(),
  endTime: z.string(),
});

type EventFormValues = z.infer<typeof eventFormSchema>;

type EventDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  selectedDate?: Date;
  existingEvent?: CalendarEntryResponse;
  onSubmit: (data: EventFormValues) => void;
  onDelete?: () => void;
  isOwner: boolean;
  onJoin?: () => void;
  onLeave?: () => void;
  isProcessing?: boolean;
};

export function EventDialog({ 
  isOpen, 
  onClose, 
  selectedDate, 
  existingEvent, 
  onSubmit, 
  onDelete, 
  isOwner,
  onJoin,
  onLeave,
  isProcessing 
}: EventDialogProps) {
  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      type: "event",
      openToJoin: false,
      title: "",
      description: "",
      location: "",
    },
  });

  // Reset/Initialize form when opening
  useEffect(() => {
    if (isOpen) {
      if (existingEvent) {
        form.reset({
          title: existingEvent.title,
          description: existingEvent.description || "",
          location: existingEvent.location || "",
          type: existingEvent.type as any,
          openToJoin: existingEvent.openToJoin || false,
          startTime: existingEvent.startTime as unknown as string, // ISO string
          endTime: existingEvent.endTime as unknown as string,
        });
      } else if (selectedDate) {
        const start = selectedDate;
        const end = addHours(start, 1);
        // Important: HTML datetime-local input needs YYYY-MM-DDThh:mm format
        form.reset({
          title: "",
          description: "",
          location: "",
          type: "available",
          openToJoin: true,
          startTime: format(start, "yyyy-MM-dd'T'HH:mm"),
          endTime: format(end, "yyyy-MM-dd'T'HH:mm"),
        });
      }
    }
  }, [isOpen, selectedDate, existingEvent, form]);

  const handleSubmit = (values: EventFormValues) => {
    // Ensure dates are valid ISO strings for backend
    const submissionData = {
      ...values,
      startTime: new Date(values.startTime).toISOString(),
      endTime: new Date(values.endTime).toISOString(),
    };
    onSubmit(submissionData);
  };

  const isReadOnly = !isOwner && !!existingEvent;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>
            {!isOwner && existingEvent 
              ? existingEvent.title 
              : existingEvent 
                ? "Edit Event" 
                : "New Calendar Entry"}
          </DialogTitle>
          <DialogDescription>
             {!isOwner && existingEvent 
               ? `Hosted by ${existingEvent.host?.firstName || 'Friend'}`
               : "Set your availability or plan an event."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input placeholder="Coffee, Work, Gym..." {...field} disabled={isReadOnly} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="startTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} disabled={isReadOnly} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="endTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>End</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} disabled={isReadOnly} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {isOwner && (
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isReadOnly}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="available">Available ✅</SelectItem>
                          <SelectItem value="unavailable">Unavailable ⛔</SelectItem>
                          <SelectItem value="event">Event 🎉</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="openToJoin"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm mt-auto h-[42px]">
                      <div className="space-y-0.5">
                        <FormLabel className="text-sm">Open to Join?</FormLabel>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={isReadOnly}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            )}

            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Location</FormLabel>
                  <FormControl>
                    <Input placeholder="Where is this happening?" {...field} disabled={isReadOnly} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Add details..." 
                      className="resize-none" 
                      {...field} 
                      disabled={isReadOnly}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2 sm:gap-0">
              {/* Actions for OWNER */}
              {isOwner && (
                <>
                  {existingEvent && (
                    <Button 
                      type="button" 
                      variant="destructive" 
                      onClick={onDelete}
                      disabled={isProcessing}
                      className="mr-auto"
                    >
                      Delete
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                  <Button type="submit" disabled={isProcessing}>
                    {existingEvent ? "Save Changes" : "Create Entry"}
                  </Button>
                </>
              )}

              {/* Actions for FRIENDS */}
              {!isOwner && existingEvent && (
                <>
                  {/* Join Logic: Only if openToJoin is true */}
                  {existingEvent.openToJoin ? (
                     existingEvent.isAttendee ? (
                       <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing}>
                         Leave Event
                       </Button>
                     ) : (
                       <Button type="button" className="bg-emerald-600 hover:bg-emerald-700" onClick={onJoin} disabled={isProcessing}>
                         Join Event
                       </Button>
                     )
                  ) : (
                    <div className="text-sm text-muted-foreground italic flex items-center">
                      This event is private.
                    </div>
                  )}
                  <Button type="button" variant="outline" onClick={onClose} className="ml-2">Close</Button>
                </>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
