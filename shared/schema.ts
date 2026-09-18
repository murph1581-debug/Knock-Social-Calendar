import { pgTable, text, serial, integer, boolean, timestamp, varchar, uniqueIndex } from "drizzle-orm/pg-core";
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
  // Muting: requesterMuted=true means the requester has muted the receiver (receiver can't see requester's events)
  requesterMuted: boolean("requester_muted").default(false),
  // receiverMuted=true means the receiver has muted the requester (requester can't see receiver's events)
  receiverMuted: boolean("receiver_muted").default(false),
  // requesterNotified=true once the original requester has seen that their request was accepted
  requesterNotified: boolean("requester_notified").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Friend Groups table
export const friendGroups = pgTable("friend_groups", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Members of friend groups
export const friendGroupMembers = pgTable("friend_group_members", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull().references(() => friendGroups.id),
  friendId: varchar("friend_id").notNull().references(() => users.id),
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
  // If true, joined guests may share (extend visibility of) this event with their own friends
  allowGuestsToShare: boolean("allow_guests_to_share").default(false),
  // If true (default), the host gets a notification whenever a friend joins this event
  notifyOnJoin: boolean("notify_on_join").default(true),
  // If true (default), attendees may post comments on this event; if false, only the host can
  allowAttendeeComments: boolean("allow_attendee_comments").default(true),
  // Visibility control
  visibility: text("visibility", { enum: ["all_friends", "specific_group", "specific_friends", "only_me"] }).notNull().default("all_friends"),
  visibleToGroupId: integer("visible_to_group_id").references(() => friendGroups.id),
  visibleToFriendIds: text("visible_to_friend_ids").array(),
  // RSVP - when true, invited friends get a formal invitation and can respond
  requiresRsvp: boolean("requires_rsvp").default(false),
  // Recurrence fields
  recurrenceType: text("recurrence_type", { enum: ["none", "daily", "weekly", "biweekly", "monthly", "custom"] }).default("none"),
  recurrenceDays: text("recurrence_days").array(), // For custom: ["monday", "wednesday", etc.]
  recurrenceEndDate: timestamp("recurrence_end_date"),
  parentEntryId: integer("parent_entry_id"), // For recurring instances to reference parent
  createdAt: timestamp("created_at").defaultNow(),
});

// Event attendees for 'event' type entries
export const eventAttendees = pgTable("event_attendees", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  // Status: going (Yes), maybe (Not sure), declined (No), invited (pending response), requested (asked to join open event)
  status: text("status", { enum: ["going", "maybe", "declined", "invited", "requested"] }).notNull().default("going"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event shares - a joined guest extends an event's visibility to their own friends
// (only allowed when the host set allowGuestsToShare on the entry)
export const eventShares = pgTable("event_shares", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id, { onDelete: 'cascade' }),
  sharedByUserId: varchar("shared_by_user_id").notNull().references(() => users.id),
  // Concrete list of the sharer's friends granted visibility (resolved at share time)
  sharedWithFriendIds: text("shared_with_friend_ids").array().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Day-before event reminders — one row per (event, user) so each person is
// only reminded once, even across server restarts.
export const eventReminders = pgTable("event_reminders", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  sentAt: timestamp("sent_at").defaultNow().notNull(),
}, (table) => [uniqueIndex("event_reminders_entry_user_idx").on(table.entryId, table.userId)]);

// Hangout requests - when a friend wants to meet during an available time slot
export const hangoutRequests = pgTable("hangout_requests", {
  id: serial("id").primaryKey(),
  availableSlotId: integer("available_slot_id").references(() => calendarEntries.id, { onDelete: 'set null' }),
  requesterId: varchar("requester_id").notNull().references(() => users.id),
  title: text("title").notNull(),
  proposedStartTime: timestamp("proposed_start_time").notNull(),
  proposedEndTime: timestamp("proposed_end_time").notNull(),
  status: text("status", { enum: ["pending", "accepted", "declined"] }).notNull().default("pending"),
  resultingEventId: integer("resulting_event_id").references(() => calendarEntries.id),
  requesterNotified: boolean("requester_notified").default(false), // Track if requester was notified of acceptance
  createdAt: timestamp("created_at").defaultNow(),
});

// Event change notifications - when an event's time/date changes, notify attendees
export const eventChangeNotifications = pgTable("event_change_notifications", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  changeType: text("change_type", { enum: ["time_changed", "cancelled"] }).notNull(),
  oldStartTime: timestamp("old_start_time"),
  oldEndTime: timestamp("old_end_time"),
  newStartTime: timestamp("new_start_time"),
  newEndTime: timestamp("new_end_time"),
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Availability knock requests - when a user requests that a friend create available time
export const availabilityKnocks = pgTable("availability_knocks", {
  id: serial("id").primaryKey(),
  requesterId: varchar("requester_id").notNull().references(() => users.id),
  receiverId: varchar("receiver_id").notNull().references(() => users.id),
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event join notifications - when someone joins an event you created
export const eventJoinNotifications = pgTable("event_join_notifications", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  hostId: varchar("host_id").notNull().references(() => users.id), // The event creator who receives the notification
  joinerId: varchar("joiner_id").notNull().references(() => users.id), // The person who joined
  joinerStatus: text("joiner_status", { enum: ["going", "maybe"] }).notNull(),
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event share notifications - notify friends when an event is shared with them
export const eventShareNotifications = pgTable("event_share_notifications", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id, { onDelete: 'cascade' }),
  sharerId: varchar("sharer_id").notNull().references(() => users.id), // The person who shared the event
  recipientId: varchar("recipient_id").notNull().references(() => users.id), // The friend who receives the notification
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event comment notifications - notify host/attendees when someone comments on an event
export const eventCommentNotifications = pgTable("event_comment_notifications", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id, { onDelete: 'cascade' }),
  messageId: integer("message_id").references(() => eventMessages.id, { onDelete: 'cascade' }),
  commenterId: varchar("commenter_id").notNull().references(() => users.id), // The person who commented
  recipientId: varchar("recipient_id").notNull().references(() => users.id), // The host/attendee who receives the notification
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Safety reports - in-app reporting of safety concerns (including child safety)
export const safetyReports = pgTable("safety_reports", {
  id: serial("id").primaryKey(),
  reporterId: varchar("reporter_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  category: varchar("category").notNull(), // 'child_safety' | 'harassment' | 'inappropriate_content' | 'other'
  reportedUsername: varchar("reported_username"),
  description: text("description").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event itinerary items - photos and descriptions for event planning
export const eventItineraryItems = pgTable("event_itinerary_items", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  photoUrl: text("photo_url"), // Optional photo URL from object storage
  description: text("description"), // Optional description
  sortOrder: integer("sort_order").notNull().default(0),
  createdBy: varchar("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

// Event messages - host can send messages to attendees
export const eventMessages = pgTable("event_messages", {
  id: serial("id").primaryKey(),
  entryId: integer("entry_id").notNull().references(() => calendarEntries.id),
  hostId: varchar("host_id").notNull().references(() => users.id),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Push notification subscriptions - store user's push subscription for web notifications
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(), // Public key for encryption
  auth: text("auth").notNull(), // Auth secret
  createdAt: timestamp("created_at").defaultNow(),
});

// Friend recommendations — User A recommends User B to User C (creates two rows, one per direction)
export const friendRecommendations = pgTable("friend_recommendations", {
  id: serial("id").primaryKey(),
  recommenderId: varchar("recommender_id").notNull().references(() => users.id),
  recommendedUserId: varchar("recommended_user_id").notNull().references(() => users.id),
  recommendedToId: varchar("recommended_to_id").notNull().references(() => users.id),
  status: text("status", { enum: ["pending", "accepted", "declined"] }).notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// === SCHEMAS ===

export const insertFriendshipSchema = createInsertSchema(friendships).omit({ 
  id: true, 
  createdAt: true,
  status: true 
});

export const insertFriendGroupSchema = createInsertSchema(friendGroups).omit({
  id: true,
  createdAt: true,
  userId: true
});

export const insertCalendarEntrySchema = createInsertSchema(calendarEntries).omit({ 
  id: true, 
  createdAt: true,
  userId: true 
});

export const insertEventAttendeeSchema = createInsertSchema(eventAttendees).omit({ 
  id: true, 
  createdAt: true 
});

export const insertEventShareSchema = createInsertSchema(eventShares).omit({
  id: true,
  createdAt: true
});

export const insertHangoutRequestSchema = createInsertSchema(hangoutRequests).omit({
  id: true,
  createdAt: true,
  status: true,
  resultingEventId: true
});

export const insertEventChangeNotificationSchema = createInsertSchema(eventChangeNotifications).omit({
  id: true,
  createdAt: true,
  isRead: true
});

export const insertAvailabilityKnockSchema = createInsertSchema(availabilityKnocks).omit({
  id: true,
  createdAt: true,
  isRead: true
});

export const insertEventJoinNotificationSchema = createInsertSchema(eventJoinNotifications).omit({
  id: true,
  createdAt: true,
  isRead: true
});

export const insertEventShareNotificationSchema = createInsertSchema(eventShareNotifications).omit({
  id: true,
  createdAt: true,
  isRead: true
});

export const insertEventCommentNotificationSchema = createInsertSchema(eventCommentNotifications).omit({
  id: true,
  createdAt: true,
  isRead: true
});

export const insertSafetyReportSchema = createInsertSchema(safetyReports).omit({
  id: true,
  reporterId: true,
  createdAt: true
}).extend({
  category: z.enum(["child_safety", "harassment", "inappropriate_content", "other"]),
  description: z.string().min(1, "Please describe your concern").max(5000, "Description is too long"),
  reportedUsername: z.string().max(100).optional().nullable(),
});

export const insertEventItineraryItemSchema = createInsertSchema(eventItineraryItems).omit({
  id: true,
  createdAt: true,
  sortOrder: true,
  createdBy: true,
  entryId: true
});

export const insertPushSubscriptionSchema = createInsertSchema(pushSubscriptions).omit({
  id: true,
  createdAt: true,
  userId: true
});

export const insertEventMessageSchema = createInsertSchema(eventMessages).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  hostId: true,
});

// === EXPLICIT API CONTRACT TYPES ===

// Insert types
export type InsertCalendarEntry = z.infer<typeof insertCalendarEntrySchema>;
export type CreateFriendRequest = z.infer<typeof insertFriendshipSchema>;
export type CreateCalendarEntryRequest = InsertCalendarEntry;
export type UpdateCalendarEntryRequest = Partial<InsertCalendarEntry>;

// Base types
export type User = typeof users.$inferSelect;
export type Friendship = typeof friendships.$inferSelect;
export type FriendGroup = typeof friendGroups.$inferSelect;
export type CalendarEntry = typeof calendarEntries.$inferSelect;
export type EventAttendee = typeof eventAttendees.$inferSelect;
export type EventShare = typeof eventShares.$inferSelect;
export type InsertEventShare = z.infer<typeof insertEventShareSchema>;
export type HangoutRequest = typeof hangoutRequests.$inferSelect;
export type InsertHangoutRequest = z.infer<typeof insertHangoutRequestSchema>;
export type EventChangeNotification = typeof eventChangeNotifications.$inferSelect;
export type InsertEventChangeNotification = z.infer<typeof insertEventChangeNotificationSchema>;
export type AvailabilityKnock = typeof availabilityKnocks.$inferSelect;
export type InsertAvailabilityKnock = z.infer<typeof insertAvailabilityKnockSchema>;
export type EventJoinNotification = typeof eventJoinNotifications.$inferSelect;
export type InsertEventJoinNotification = z.infer<typeof insertEventJoinNotificationSchema>;
export type EventShareNotification = typeof eventShareNotifications.$inferSelect;
export type InsertEventShareNotification = z.infer<typeof insertEventShareNotificationSchema>;
export type EventCommentNotification = typeof eventCommentNotifications.$inferSelect;
export type InsertEventCommentNotification = z.infer<typeof insertEventCommentNotificationSchema>;
export type InsertSafetyReport = z.infer<typeof insertSafetyReportSchema>;
export type SafetyReport = typeof safetyReports.$inferSelect;
export type EventItineraryItem = typeof eventItineraryItems.$inferSelect;
export type InsertEventItineraryItem = z.infer<typeof insertEventItineraryItemSchema>;
export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type InsertPushSubscription = z.infer<typeof insertPushSubscriptionSchema>;
export type EventMessage = typeof eventMessages.$inferSelect;
export type EventMessageResponse = EventMessage & {
  sender?: Pick<User, "id" | "username" | "firstName" | "lastName" | "email"> | null;
};
export type InsertEventMessage = z.infer<typeof insertEventMessageSchema>;
export type FriendRecommendation = typeof friendRecommendations.$inferSelect;
export type FriendRecommendationResponse = FriendRecommendation & {
  recommender: User;
  recommendedUser: User;
};

// Response types
export type FriendshipResponse = Friendship & { 
  friend: User;
  isMuted: boolean; // whether the current user has muted this friend
};

export type FriendGroupResponse = FriendGroup & {
  members: User[]
};

// A friendship the current user requested that has now been accepted by the friend.
export type AcceptedFriendNotificationResponse = Friendship & {
  friend: User;
};

export type CalendarEntryResponse = CalendarEntry & {
  attendees?: (EventAttendee & { user: User })[]; 
  host?: User; 
  isAttendee?: boolean;
  viewerAttendanceStatus?: "going" | "maybe" | "invited" | "requested" | null;
  isMasked?: boolean; // true when viewer is not attendee/host and event has accepted attendees
  audienceCount?: number; // deduplicated audience explicitly selected by the host
};

export type HangoutRequestResponse = HangoutRequest & {
  requester: User;
  availableSlot?: CalendarEntry;
};

export type EventChangeNotificationResponse = EventChangeNotification & {
  event: CalendarEntry;
  host: User;
};

export type AvailabilityKnockResponse = AvailabilityKnock & {
  requester: User;
};

export type EventJoinNotificationResponse = EventJoinNotification & {
  event: CalendarEntry;
  joiner: User;
};

export type EventShareNotificationResponse = EventShareNotification & {
  event: CalendarEntry;
  sharer: User;
};

export type EventItineraryItemResponse = EventItineraryItem & {
  creator: User;
};

export type EventCommentNotificationResponse = EventCommentNotification & {
  event: CalendarEntry;
  commenter: User;
  message?: EventMessage | null;
};
