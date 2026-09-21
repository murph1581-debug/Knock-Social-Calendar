import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function ReminderSettingsDialog({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user, updateProfile, isUpdatingProfile } = useAuth();
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(true);
  const [time, setTime] = useState("19:30");

  useEffect(() => {
    if (!open || !user) return;
    setEnabled(user.remindersEnabled ?? true);
    const minutes = user.reminderMinutesOfDay ?? 1170;
    setTime(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
  }, [open, user?.id, user?.remindersEnabled, user?.reminderMinutesOfDay]);

  const save = () => {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      toast({ title: "Choose a reminder time", description: "Please enter a valid time.", variant: "destructive" });
      return;
    }
    const [hours, minutes] = time.split(":").map(Number);
    updateProfile({ remindersEnabled: enabled, reminderMinutesOfDay: hours * 60 + minutes }, {
      onSuccess: () => {
        onOpenChange(false);
        toast({ title: "Reminder settings saved" });
      },
      onError: () => toast({
        title: "Couldn't save reminders", description: "Please try again.", variant: "destructive",
      }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!isUpdatingProfile) onOpenChange(value); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Event reminders</DialogTitle>
          <DialogDescription>Choose whether and when to get a push reminder the day before your events. Push notifications must be enabled on your device.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="reminders-enabled">Event reminders</Label>
            <Switch id="reminders-enabled" checked={enabled} onCheckedChange={setEnabled}
              disabled={isUpdatingProfile} data-testid="switch-reminders-enabled" />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="reminder-time">Reminder time</Label>
            <Input id="reminder-time" type="time" value={time} onChange={event => setTime(event.target.value)}
              disabled={!enabled || isUpdatingProfile} className="w-36" data-testid="input-reminder-time" />
          </div>
          <p className="text-xs text-muted-foreground">Uses your local time. Turning reminders off keeps your chosen time saved.</p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isUpdatingProfile} data-testid="button-cancel-reminders">Cancel</Button>
          <Button onClick={save} disabled={isUpdatingProfile} data-testid="button-save-reminders">
            {isUpdatingProfile ? "Saving…" : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}