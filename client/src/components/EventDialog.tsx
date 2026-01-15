import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, addHours } from "date-fns";
import { UserPlus, Users } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useGroups } from "@/hooks/use-groups";
import { useFriends } from "@/hooks/use-friends";
import type { CalendarEntryResponse, FriendGroupResponse } from "@shared/schema";

const eventFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  location: z.string().optional(),
  type: z.enum(["available", "unavailable", "event"]),
  openToJoin: z.boolean().default(false),
  startTime: z.string(),
  endTime: z.string(),
  visibility: z.enum(["all_friends", "specific_group"]).default("all_friends"),
  visibleToGroupId: z.number().optional().nullable(),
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
  onInvite?: (friendId: string) => void;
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
  onInvite,
  isProcessing 
}: EventDialogProps) {
  const { groups } = useGroups();
  const { friends } = useFriends();
  const [showInviteSection, setShowInviteSection] = useState(false);

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      type: "event",
      openToJoin: false,
      title: "",
      description: "",
      location: "",
      visibility: "all_friends",
      visibleToGroupId: null,
    },
  });

  const watchedVisibility = form.watch("visibility");
  const watchedType = form.watch("type");

  useEffect(() => {
    if (isOpen) {
      if (existingEvent) {
        form.reset({
          title: existingEvent.title,
          description: existingEvent.description || "",
          location: existingEvent.location || "",
          type: existingEvent.type as any,
          openToJoin: existingEvent.openToJoin || false,
          startTime: existingEvent.startTime as unknown as string,
          endTime: existingEvent.endTime as unknown as string,
          visibility: existingEvent.visibility as any || "all_friends",
          visibleToGroupId: existingEvent.visibleToGroupId || null,
        });
      } else if (selectedDate) {
        const start = selectedDate;
        const end = addHours(start, 1);
        form.reset({
          title: "",
          description: "",
          location: "",
          type: "available",
          openToJoin: true,
          startTime: format(start, "yyyy-MM-dd'T'HH:mm"),
          endTime: format(end, "yyyy-MM-dd'T'HH:mm"),
          visibility: "all_friends",
          visibleToGroupId: null,
        });
      }
      setShowInviteSection(false);
    }
  }, [isOpen, selectedDate, existingEvent, form]);

  const handleSubmit = (values: EventFormValues) => {
    const submissionData = {
      ...values,
      startTime: new Date(values.startTime).toISOString(),
      endTime: new Date(values.endTime).toISOString(),
      visibleToGroupId: values.visibility === "specific_group" ? values.visibleToGroupId : null,
    };
    onSubmit(submissionData);
  };

  const isReadOnly = !isOwner && !!existingEvent;
  const selectedGroup = groups.find(g => g.id === form.watch("visibleToGroupId"));

  const attendeeUserIds = existingEvent?.attendees?.map(a => a.userId) || [];
  const uninvitedFriends = friends.filter(f => !attendeeUserIds.includes(f.friend.id));

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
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
                    <Input placeholder="Coffee, Work, Gym..." {...field} disabled={isReadOnly} data-testid="input-event-title" />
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
                      <Input type="datetime-local" {...field} disabled={isReadOnly} data-testid="input-start-time" />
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
                      <Input type="datetime-local" {...field} disabled={isReadOnly} data-testid="input-end-time" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {isOwner && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isReadOnly}>
                          <FormControl>
                            <SelectTrigger data-testid="select-event-type">
                              <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="available">Available</SelectItem>
                            <SelectItem value="unavailable">Unavailable</SelectItem>
                            <SelectItem value="event">Event</SelectItem>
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
                            data-testid="switch-open-to-join"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>

                {/* Visibility Section */}
                <div className="space-y-3 p-3 bg-gray-50 rounded-lg border">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Users className="w-4 h-4" />
                    Who can see this?
                  </div>
                  
                  <FormField
                    control={form.control}
                    name="visibility"
                    render={({ field }) => (
                      <FormItem>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-visibility">
                              <SelectValue placeholder="Select visibility" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="all_friends">All Friends</SelectItem>
                            <SelectItem value="specific_group">Specific Group</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />

                  {watchedVisibility === "specific_group" && (
                    <FormField
                      control={form.control}
                      name="visibleToGroupId"
                      render={({ field }) => (
                        <FormItem>
                          <Select 
                            onValueChange={(val) => field.onChange(val ? Number(val) : null)} 
                            value={field.value?.toString() || ""}
                          >
                            <FormControl>
                              <SelectTrigger data-testid="select-group">
                                <SelectValue placeholder="Select a group" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {groups.map(group => (
                                <SelectItem key={group.id} value={group.id.toString()}>
                                  {group.name} ({group.members.length} members)
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {selectedGroup && watchedVisibility === "specific_group" && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {selectedGroup.members.map(m => (
                        <Badge key={m.id} variant="secondary" className="text-xs">
                          {m.firstName || m.email}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Location</FormLabel>
                  <FormControl>
                    <Input placeholder="Where is this happening?" {...field} disabled={isReadOnly} data-testid="input-location" />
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
                      data-testid="input-description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Attendees Section */}
            {existingEvent && existingEvent.attendees && existingEvent.attendees.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium">Attendees ({existingEvent.attendees.length})</div>
                <div className="flex flex-wrap gap-2">
                  {existingEvent.attendees.map(att => (
                    <div key={att.id} className="flex items-center gap-1 bg-gray-100 rounded-full px-2 py-1">
                      <Avatar className="w-5 h-5">
                        <AvatarImage src={att.user?.profileImageUrl || undefined} />
                        <AvatarFallback className="text-[10px]">{(att.user?.firstName || "U")[0]}</AvatarFallback>
                      </Avatar>
                      <span className="text-xs">{att.user?.firstName}</span>
                      <Badge variant="outline" className="text-[10px] h-4">{att.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invite Friends Section (Owner only, for events) */}
            {isOwner && existingEvent && existingEvent.type === "event" && onInvite && (
              <div className="space-y-2">
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  className="gap-2"
                  onClick={() => setShowInviteSection(!showInviteSection)}
                  data-testid="button-toggle-invite"
                >
                  <UserPlus className="w-4 h-4" />
                  Invite Friends
                </Button>
                
                {showInviteSection && uninvitedFriends.length > 0 && (
                  <div className="flex flex-wrap gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    {uninvitedFriends.map(f => (
                      <Button
                        key={f.friend.id}
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="gap-1 h-7"
                        onClick={() => onInvite(f.friend.id)}
                        data-testid={`button-invite-${f.friend.id}`}
                      >
                        <Avatar className="w-4 h-4">
                          <AvatarImage src={f.friend.profileImageUrl || undefined} />
                          <AvatarFallback className="text-[8px]">{(f.friend.firstName || "U")[0]}</AvatarFallback>
                        </Avatar>
                        {f.friend.firstName}
                      </Button>
                    ))}
                  </div>
                )}
                {showInviteSection && uninvitedFriends.length === 0 && (
                  <p className="text-xs text-muted-foreground">All friends have been invited!</p>
                )}
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              {isOwner && (
                <>
                  {existingEvent && (
                    <Button 
                      type="button" 
                      variant="destructive" 
                      onClick={onDelete}
                      disabled={isProcessing}
                      className="mr-auto"
                      data-testid="button-delete-event"
                    >
                      Delete
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={onClose} data-testid="button-cancel">Cancel</Button>
                  <Button type="submit" disabled={isProcessing} data-testid="button-save-event">
                    {existingEvent ? "Save Changes" : "Create Entry"}
                  </Button>
                </>
              )}

              {!isOwner && existingEvent && (
                <>
                  {existingEvent.openToJoin ? (
                     existingEvent.isAttendee ? (
                       <Button type="button" variant="destructive" onClick={onLeave} disabled={isProcessing} data-testid="button-leave-event">
                         Leave Event
                       </Button>
                     ) : (
                       <Button type="button" className="bg-emerald-600 hover:bg-emerald-700" onClick={onJoin} disabled={isProcessing} data-testid="button-join-event">
                         Join Event
                       </Button>
                     )
                  ) : (
                    <div className="text-sm text-muted-foreground italic flex items-center">
                      This event is private.
                    </div>
                  )}
                  <Button type="button" variant="outline" onClick={onClose} className="ml-2" data-testid="button-close">Close</Button>
                </>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
