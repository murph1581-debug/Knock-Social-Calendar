import { useMemo, useState } from "react";
import { format, isAfter, startOfDay, parseISO, addDays } from "date-fns";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Clock, MapPin, Users, CalendarCheck, UserMinus, VolumeX, Volume2 } from "lucide-react";
import type { CalendarEntryResponse, User } from "@shared/schema";
import { useFriends } from "@/hooks/use-friends";

interface FriendKnockboardSheetProps {
  isOpen: boolean;
  onClose: () => void;
  friend: User;
  friendDisplayName: string;
  entries: CalendarEntryResponse[];
  onEventClick: (entry: CalendarEntryResponse) => void;
  isOwnView?: boolean;
  friendshipId?: number;
  isMuted?: boolean;
  onFriendDeleted?: () => void;
}

function formatTimeRange(start: string, end: string): string {
  const s = parseISO(start);
  const e = parseISO(end);
  const startStr = format(s, "h:mm a");
  const endStr = format(e, "h:mm a");
  const mins = (e.getTime() - s.getTime()) / 60000;
  if (mins >= 1380) return startStr;
  return `${startStr} – ${endStr}`;
}

function groupByDay(entries: CalendarEntryResponse[]) {
  const map = new Map<string, CalendarEntryResponse[]>();
  for (const entry of entries) {
    const key = format(parseISO(entry.startTime as unknown as string), "yyyy-MM-dd");
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(entry);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
}

function formatDayHeader(dateStr: string): string {
  const date = parseISO(dateStr);
  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);
  if (format(date, "yyyy-MM-dd") === format(today, "yyyy-MM-dd")) return "Today";
  if (format(date, "yyyy-MM-dd") === format(tomorrow, "yyyy-MM-dd")) return "Tomorrow";
  return format(date, "EEEE, MMMM d");
}

export function FriendKnockboardSheet({
  isOpen,
  onClose,
  friend,
  friendDisplayName,
  entries,
  onEventClick,
  isOwnView = false,
  friendshipId,
  isMuted,
  onFriendDeleted,
}: FriendKnockboardSheetProps) {
  const now = new Date();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMuteConfirm, setShowMuteConfirm] = useState(false);
  const { removeFriend, muteFriend, unmuteFriend } = useFriends();

  const handleDelete = () => {
    if (!friendshipId) return;
    removeFriend(friendshipId, {
      onSuccess: () => {
        setShowDeleteConfirm(false);
        onFriendDeleted?.();
      }
    });
  };

  const handleMute = () => {
    if (!friendshipId) return;
    muteFriend(friendshipId, {
      onSuccess: () => setShowMuteConfirm(false)
    });
  };

  const handleUnmute = () => {
    if (!friendshipId) return;
    unmuteFriend(friendshipId);
  };

  const upcomingEntries = useMemo(() => {
    const cutoff = addDays(now, 30);
    return entries
      .filter((e) => {
        const endTime = parseISO(e.endTime as unknown as string);
        const startTime = parseISO(e.startTime as unknown as string);
        if (!isAfter(endTime, now)) return false;
        if (!isAfter(cutoff, startTime)) return false;

        if (isOwnView) {
          // Show: events I'm hosting OR events I've agreed to attend (going/maybe)
          // Also show my own availability slots
          if (e.type === "available") return true;
          if (e.type === "unavailable") return false;
          if (e.type === "event") {
            return (
              e.userId === friend.id ||
              (e.isAttendee &&
                (e.viewerAttendanceStatus === "going" ||
                  e.viewerAttendanceStatus === "maybe"))
            );
          }
          return false;
        } else {
          // Friend view: events open to join or user is attendee, plus availability
          if (e.type === "available") return true;
          if (e.type === "event") return e.openToJoin || e.isAttendee;
          return false;
        }
      })
      .sort((a, b) =>
        (a.startTime as unknown as string).localeCompare(b.startTime as unknown as string)
      );
  }, [entries, now, isOwnView, friend.id]);

  const grouped = useMemo(() => groupByDay(upcomingEntries), [upcomingEntries]);

  const title = isOwnView ? "My Knockboard" : `${friendDisplayName}'s Knockboard`;
  const subtitle = isOwnView
    ? "Your events & commitments · next 30 days"
    : "Upcoming events & availability · next 30 days";
  const emptyMessage = isOwnView
    ? "Nothing on your calendar in the next 30 days."
    : `Nothing on ${friendDisplayName}'s calendar in the next 30 days.`;

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="h-[75vh] rounded-t-2xl px-0 pb-0 flex flex-col"
      >
        <SheetHeader className="px-5 pt-2 pb-3 border-b flex-shrink-0">
          <div className="flex items-center gap-3">
            <Avatar className="h-9 w-9">
              <AvatarImage src={friend.profileImageUrl || undefined} />
              <AvatarFallback>{friendDisplayName[0]?.toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <SheetTitle className="text-base leading-tight">{title}</SheetTitle>
              <SheetDescription className="text-xs leading-tight">{subtitle}</SheetDescription>
            </div>
            {!isOwnView && friendshipId && (
              <div className="flex items-center gap-1 flex-shrink-0">
                {isMuted ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={handleUnmute}
                    data-testid="button-unmute-friend"
                  >
                    <Volume2 className="w-3.5 h-3.5 mr-1" />
                    Unmute
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setShowMuteConfirm(true)}
                    data-testid="button-mute-friend"
                  >
                    <VolumeX className="w-3.5 h-3.5 mr-1" />
                    Mute
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => setShowDeleteConfirm(true)}
                  data-testid="button-delete-friend"
                >
                  <UserMinus className="w-3.5 h-3.5 mr-1" />
                  Remove
                </Button>
              </div>
            )}
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1">
          <div className="px-4 py-3 space-y-5">
            {grouped.length === 0 && (
              <div className="text-center text-muted-foreground py-12">
                <CalendarCheck className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm">{emptyMessage}</p>
              </div>
            )}

            {grouped.map(([dateKey, dayEntries]) => (
              <div key={dateKey}>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  {formatDayHeader(dateKey)}
                </p>
                <div className="space-y-2">
                  {dayEntries.map((entry) => (
                    <EntryCard
                      key={entry.id}
                      entry={entry}
                      isOwnView={isOwnView}
                      currentUserId={friend.id}
                      onClick={() => {
                        onEventClick(entry);
                        onClose();
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </SheetContent>

      {/* Delete Friend Confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {friendDisplayName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove {friendDisplayName} as a friend? You will no longer see each other's calendars and they will be removed from your friend groups.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
              data-testid="button-confirm-delete-friend"
            >
              Remove Friend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mute Friend Confirmation */}
      <AlertDialog open={showMuteConfirm} onOpenChange={setShowMuteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mute {friendDisplayName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to mute {friendDisplayName}? They will no longer be able to see events you create, with two exceptions: events where you are both attending (e.g. a mutual friend invited you both), and events where you specifically invite them. You can unmute them at any time from their profile.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleMute}
              data-testid="button-confirm-mute-friend"
            >
              Mute Friend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

function EntryCard({
  entry,
  isOwnView,
  currentUserId,
  onClick,
}: {
  entry: CalendarEntryResponse;
  isOwnView: boolean;
  currentUserId: string;
  onClick: () => void;
}) {
  const startTime = entry.startTime as unknown as string;
  const endTime = entry.endTime as unknown as string;
  const isAvailable = entry.type === "available";
  const isHost = entry.userId === currentUserId;

  const attendeeCount = entry.attendees?.filter(
    (a) => a.status === "going" || a.status === "maybe"
  ).length ?? 0;

  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-xl border p-3 transition-colors ${
        isAvailable
          ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 hover:bg-green-100 dark:hover:bg-green-900/40"
          : "bg-card border-border hover:bg-muted/50"
      }`}
      data-testid={`knockboard-entry-${entry.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-sm font-semibold truncate ${
                isAvailable ? "text-green-700 dark:text-green-400" : ""
              }`}
            >
              {isAvailable ? "Free — available to hang" : entry.title}
            </span>
            {isOwnView && isHost && !isAvailable && (
              <Badge variant="secondary" className="text-xs px-1.5 py-0 h-4 bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                Hosting
              </Badge>
            )}
            {isOwnView && !isHost && entry.isAttendee && !isAvailable && (
              entry.viewerAttendanceStatus === 'maybe' ? (
                <Badge variant="secondary" className="text-xs px-1.5 py-0 h-4 bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300">
                  Maybe
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-xs px-1.5 py-0 h-4 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                  Going
                </Badge>
              )
            )}
            {!isOwnView && entry.isAttendee && !isAvailable && (
              entry.viewerAttendanceStatus === 'maybe' ? (
                <Badge variant="secondary" className="text-xs px-1.5 py-0 h-4 bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300">
                  Maybe
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-xs px-1.5 py-0 h-4 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                  Going
                </Badge>
              )
            )}
            {entry.requiresRsvp && !isAvailable && (
              <Badge variant="outline" className="text-xs px-1.5 py-0 h-4">
                RSVP
              </Badge>
            )}
          </div>

          {!isOwnView && isAvailable && entry.host && (
            <p className="text-xs text-muted-foreground mt-0.5">via {entry.host.username || entry.host.firstName}</p>
          )}

          <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
            <Clock className="w-3 h-3 flex-shrink-0" />
            <span>{formatTimeRange(startTime, endTime)}</span>
          </div>

          {entry.location && (
            <div className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
              <MapPin className="w-3 h-3 flex-shrink-0" />
              <span className="truncate">{entry.location}</span>
            </div>
          )}

          {attendeeCount > 0 && (
            <div className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
              <Users className="w-3 h-3 flex-shrink-0" />
              <span>{attendeeCount} going</span>
            </div>
          )}
        </div>

        {entry.openToJoin && !isAvailable && (
          <Badge className="text-xs px-1.5 py-0 h-5 flex-shrink-0 bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 border-0">
            Open
          </Badge>
        )}
      </div>
    </button>
  );
}
