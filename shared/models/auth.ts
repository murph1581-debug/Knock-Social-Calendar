import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  username: varchar("username", { length: 20 }).unique(),
  profileImageUrl: varchar("profile_image_url"),
  // Minutes to add to local time to get UTC (JS getTimezoneOffset semantics).
  // Refreshed by the client so day-before reminders fire at local 7:30 PM.
  tzOffsetMinutes: integer("tz_offset_minutes"),
  // Day-before event reminder preferences. When disabled, no reminders are sent.
  // reminderMinutesOfDay is minutes since local midnight (default 19:30 = 1170).
  remindersEnabled: boolean("reminders_enabled").notNull().default(true),
  reminderMinutesOfDay: integer("reminder_minutes_of_day").notNull().default(1170),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
