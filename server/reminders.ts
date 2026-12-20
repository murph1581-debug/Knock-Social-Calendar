import { sql } from "drizzle-orm";
import { db } from "./db";
import { storage } from "./storage";
import { PUSH_ENABLED, sendPushNotification } from "./pushNotifications";

// Day-before event reminders: at each user's preferred local time (default 7:30 PM),
// push a reminder for every event they host or are attending (going/maybe)
// that starts the next day. Dedupe is handled by the event_reminders table,
// so restarts and overlapping ticks can't double-notify.

const CHECK_INTERVAL_MS = 10 * 60 * 1000; // every 10 minutes
// Window width must be >= check interval so no tick misses it
const WINDOW_MINUTES = 15;

export async function sendDayBeforeReminders(now: Date = new Date()): Promise<void> {
  let candidates: { userId: string; tzOffsetMinutes: number; reminderMinutesOfDay: number }[] = [];
  try {
    candidates = await storage.getPushUsersWithTz();
  } catch (err) {
    console.error("[reminders] failed to load candidates:", err);
    return;
  }

  for (const { userId, tzOffsetMinutes, reminderMinutesOfDay } of candidates) {
    try {
      // Local time = UTC - offset (JS getTimezoneOffset semantics)
      const localNow = new Date(now.getTime() - tzOffsetMinutes * 60 * 1000);
      const minutesOfDay = localNow.getUTCHours() * 60 + localNow.getUTCMinutes();
      const target = reminderMinutesOfDay;
      // Wrap-aware distance since the target time, so windows that cross
      // midnight (e.g. a 23:55 reminder checked at 00:05) still match.
      const sinceTarget = ((minutesOfDay - target) % 1440 + 1440) % 1440;
      if (sinceTarget >= WINDOW_MINUTES) continue;

      // Anchor date math to the day the window started, so a post-midnight
      // tick still reminds about the correct "tomorrow".
      const localAnchor = new Date(localNow.getTime() - sinceTarget * 60 * 1000);

      // Tomorrow, in the user's local timezone
      const localTomorrowStart = new Date(Date.UTC(
        localAnchor.getUTCFullYear(), localAnchor.getUTCMonth(), localAnchor.getUTCDate() + 1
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

// Idempotent schema guard: the project deploys without a migration step
// (drizzle-kit push is dev-only), so ensure the reminder preference columns
// exist before the scheduler queries them against an older database.
async function ensureReminderColumns(): Promise<void> {
  await db.execute(sql`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS reminders_enabled boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS reminder_minutes_of_day integer NOT NULL DEFAULT 1170
  `);
}

export function startReminderScheduler(): void {
  if (!PUSH_ENABLED) {
    console.warn("[reminders] scheduler not started: push notifications are disabled");
    return;
  }
  const ready = ensureReminderColumns().catch((err) => {
    console.error("[reminders] failed to ensure reminder columns:", err);
  });
  setInterval(() => {
    ready.then(() => sendDayBeforeReminders()).catch(console.error);
  }, CHECK_INTERVAL_MS);
  // Also run shortly after boot so a restart during the window still fires
  setTimeout(() => ready.then(() => sendDayBeforeReminders()).catch(console.error), 15 * 1000);
  console.log("[reminders] day-before reminder scheduler started");
}
