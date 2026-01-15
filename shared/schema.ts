import { pgTable, text, serial, integer, boolean, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users } from "./models/auth";

// Re-export users and sessions for auth
export * from "./models/auth";

// === TABLE DEFINITIONS ===

// Friendships table to track connections between users
export const friendships = pgTable("friendships", {
  id: serial("id").primaryKey(),
  requesterId: varchar("requester_id").notNull().references(() => users.id),
  receiverId: varchar("receiver_id").notNull().references(() => users.id),
  status: text("status", { enum: ["pending", "accepted"] }).notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Calendar entries table
export const calendarEntries = pgTable("calendar_entries", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  // Type: available (green), unavailable (red), event (blue)
  type: text("type", { enum: ["available", "unavailable", "event"] }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  location: text("location"),
  // If true, friends can join this event (for 'event' type) or book this slot (for 'available' type)
  openToJoin: boolean("open_to_join").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event attendees for 'event' type entries
export const eventAttendees = pgTable("event_attendees", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  status: text("status", { enum: ["going", "maybe"] }).notNull().default("going"),
  createdAt: timestamp("created_at").defaultNow(),
});

// === SCHEMAS ===

export const insertFriendshipSchema = createInsertSchema(friendships).omit({ 
  id: true, 
  createdAt: true,
  status: true // Status is handled by backend logic (starts as pending)
});

export const insertCalendarEntrySchema = createInsertSchema(calendarEntries).omit({ 
  id: true, 
  createdAt: true,
  userId: true // userId comes from auth context
});

export const insertEventAttendeeSchema = createInsertSchema(eventAttendees).omit({ 
  id: true, 
  createdAt: true 
});

// === EXPLICIT API CONTRACT TYPES ===

// Base types
export type User = typeof users.$inferSelect;
export type Friendship = typeof friendships.$inferSelect;
export type CalendarEntry = typeof calendarEntries.$inferSelect;
export type EventAttendee = typeof eventAttendees.$inferSelect;

// Request types
export type CreateFriendRequest = { receiverId: string };
export type RespondFriendRequest = { status: "accepted" | "rejected" }; // rejected deletes the row

// Calendar requests
export type CreateCalendarEntryRequest = z.infer<typeof insertCalendarEntrySchema>;
export type UpdateCalendarEntryRequest = Partial<CreateCalendarEntryRequest>;

// Response types
export type FriendshipResponse = Friendship & { 
  friend: User // Resolved friend details
};

export type CalendarEntryResponse = CalendarEntry & {
  attendees?: (EventAttendee & { user: User })[]; // Include attendees with user details
  host?: User; // Include host details
  isAttendee?: boolean; // Is current user attending?
};
