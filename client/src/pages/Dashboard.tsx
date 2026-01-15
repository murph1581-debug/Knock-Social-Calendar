import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useCalendar } from "@/hooks/use-calendar";
import { CalendarGrid } from "@/components/CalendarGrid";
import { FriendList } from "@/components/FriendList";
import { EventDialog } from "@/components/EventDialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ChevronLeft, ChevronRight, LogOut, Calendar as CalendarIcon, Loader2 } from "lucide-react";
import { addWeeks, subWeeks, format } from "date-fns";
import type { CalendarEntryResponse, User } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedFriend, setSelectedFriend] = useState<User | undefined>(undefined);
  
  // Dialog State
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Date | undefined>(undefined);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEntryResponse | undefined>(undefined);

  // Fetch Calendar Data
  // If selectedFriend is set, fetch THEIR calendar, else fetch MINE
  const { 
    entries, 
    isLoading, 
    createEntry, 
    updateEntry, 
    deleteEntry, 
    joinEvent, 
    leaveEvent,
    isMutating 
  } = useCalendar({ 
    userId: selectedFriend?.id, // undefined means "me" in backend usually, or we pass user?.id explicit
    start: subWeeks(currentDate, 1).toISOString(), // buffer
    end: addWeeks(currentDate, 2).toISOString(),
  });

  const isOwner = !selectedFriend || selectedFriend.id === user?.id;

  // Handlers
  const handleSlotClick = (date: Date) => {
    // Only owner can create events on empty slots
    // Friends can only click existing events
    if (isOwner) {
      setSelectedSlot(date);
      setSelectedEvent(undefined);
      setIsDialogOpen(true);
    }
  };

  const handleEventClick = (entry: CalendarEntryResponse) => {
    setSelectedEvent(entry);
    setSelectedSlot(undefined);
    setIsDialogOpen(true);
  };

  const handleCreateOrUpdate = (data: any) => {
    if (selectedEvent && isOwner) {
      updateEntry({ id: selectedEvent.id, ...data }, {
        onSuccess: () => setIsDialogOpen(false)
      });
    } else if (isOwner) {
      createEntry(data, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  const handleDelete = () => {
    if (selectedEvent && isOwner) {
      if (confirm("Are you sure you want to delete this event?")) {
        deleteEntry(selectedEvent.id, {
          onSuccess: () => setIsDialogOpen(false)
        });
      }
    }
  };

  const handleJoin = () => {
    if (selectedEvent) {
      joinEvent({ id: selectedEvent.id, status: "going" }, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  const handleLeave = () => {
    if (selectedEvent) {
      leaveEvent(selectedEvent.id, {
        onSuccess: () => setIsDialogOpen(false)
      });
    }
  };

  if (!user) return null;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar: Friends List */}
      <div className="w-80 border-r bg-white hidden lg:block shadow-xl z-20">
        <FriendList 
          onSelectFriend={(friend) => {
            if (selectedFriend?.id === friend.id) {
              setSelectedFriend(undefined); // Deselect to show own calendar
            } else {
              setSelectedFriend(friend);
            }
          }}
          selectedFriendId={selectedFriend?.id}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-gray-50/30">
        {/* Header */}
        <header className="h-16 border-b bg-white flex items-center justify-between px-6 shadow-sm z-10">
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
              {/* Mobile Menu Trigger would go here */}
              <CalendarIcon className="w-6 h-6 text-primary" />
            </div>
            
            <h1 className="text-xl font-bold font-display flex items-center gap-2">
              {selectedFriend ? (
                <>
                  <span className="text-muted-foreground">Viewing</span>
                  <span className="text-primary">{selectedFriend.username}'s Calendar</span>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedFriend(undefined)} className="ml-2 h-6 text-xs border">
                    Back to Me
                  </Button>
                </>
              ) : (
                "My Calendar"
              )}
            </h1>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <Button variant="ghost" size="icon" onClick={() => setCurrentDate(subWeeks(currentDate, 1))} className="h-8 w-8 hover:bg-white shadow-none">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <div className="px-4 text-sm font-medium w-32 text-center">
                {format(currentDate, "MMMM yyyy")}
              </div>
              <Button variant="ghost" size="icon" onClick={() => setCurrentDate(addWeeks(currentDate, 1))} className="h-8 w-8 hover:bg-white shadow-none">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            <div className="flex items-center gap-3 pl-6 border-l">
              <Avatar className="h-8 w-8 border border-gray-200">
                <AvatarImage src={user.profileImageUrl || undefined} />
                <AvatarFallback>{user.username[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <Button variant="ghost" size="icon" onClick={() => logout()} className="text-muted-foreground hover:text-destructive">
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </header>

        {/* Calendar View */}
        <div className="flex-1 overflow-hidden relative">
          {isLoading && (
            <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          )}
          
          <CalendarGrid 
            currentDate={currentDate}
            entries={entries}
            onSlotClick={handleSlotClick}
            onEventClick={handleEventClick}
            isOwner={isOwner}
          />
        </div>
      </div>

      {/* Create/Edit Modal */}
      <EventDialog 
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        selectedDate={selectedSlot}
        existingEvent={selectedEvent}
        isOwner={isOwner}
        onSubmit={handleCreateOrUpdate}
        onDelete={handleDelete}
        onJoin={handleJoin}
        onLeave={handleLeave}
        isProcessing={isMutating}
      />
    </div>
  );
}
