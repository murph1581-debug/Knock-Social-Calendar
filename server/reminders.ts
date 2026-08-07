import { storage } from "./storage";
import { sendPushNotification } from "./pushNotifications";

// Day-before event reminders: at ~7:30 PM in each user's local timezone,
// push a reminder for every event they host or are attending (going/maybe)
// that starts the next day. Dedupe is handled by the event_reminders table,
// so restarts and overlapping ticks can't double-notify.

const CHECK_INTERVAL_MS = 10 * 60 * 1000; // every 10 minutes
const REMINDER_HOUR = 19;
const REMINDER_MINUTE = 30;
// Window width must be >= check interval so no tick misses it
const WINDOW_MINUTES = 15;

export async function sendDayBeforeReminders(now: Date = new Date()): Promise<void> {
  let candidates: { userId: string; tzOffsetMinutes: number }[] = [];
  try {
    candidates = await storage.getPushUsersWithTz();
  } catch (err) {
    console.error("[reminders] failed to load candidates:", err);
    return;
  }

  for (const { userId, tzOffsetMinutes } of candidates) {
    try {
      // Local time = UTC - offset (JS getTimezoneOffset semantics)
      const localNow = new Date(now.getTime() - tzOffsetMinutes * 60 * 1000);
      const minutesOfDay = localNow.getUTCHours() * 60 + localNow.getUTCMinutes();
      const target = REMINDER_HOUR * 60 + REMINDER_MINUTE;
      if (minutesOfDay < target || minutesOfDay >= target + WINDOW_MINUTES) continue;

      // Tomorrow, in the user's local timezone
      const localTomorrowStart = new Date(Date.UTC(
        localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate() + 1
      ));
      const localTomorrowEnd = new Date(localTomorrowStart.getTime() + 24 * 60 * 60 * 1000);
      // Convert local range back to UTC
      const startUtc = new Date(localTomorrowStart.getTime() + tzOffsetMinutes * 60 * 1000);
      const endUtc = new Date(localTomorrowEnd.getTime() + tzOffsetMinutes * 60 * 1000);

      const events = await storage.getEventsUserAttendsInRange(userId, startUtc, endUtc);
      for (const event of events) {
        const isNew = await storage.tryRecordEventReminder(event.id, userId);
        if (!isNew) continue;

        const localStart = new Date(new Date(event.startTime).getTime() - tzOffsetMinutes * 60 * 1000);
        let hours = localStart.getUTCHours();
        const mins = localStart.getUTCMinutes();
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12 || 12;
        const timeStr = `${hours}:${mins.toString().padStart(2, "0")} ${ampm}`;

        sendPushNotification(userId, {
          type: "event_reminder",
          title: "Tomorrow on your calendar",
          body: `${event.title} at ${timeStr}`,
          tag: `event-reminder-${event.id}`,
          data: { eventId: event.id },
        }).catch(console.error);
      }
    } catch (err) {
      console.error(`[reminders] failed for user ${userId}:`, err);
    }
  }
}

export function startReminderScheduler(): void {
  setInterval(() => {
    sendDayBeforeReminders().catch(console.error);
  }, CHECK_INTERVAL_MS);
  // Also run shortly after boot so a restart during the window still fires
  setTimeout(() => sendDayBeforeReminders().catch(console.error), 15 * 1000);
  console.log("[reminders] day-before reminder scheduler started");
}
