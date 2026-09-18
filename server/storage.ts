import { db } from "./db";
import { 
  users, friendships, calendarEntries, eventAttendees, eventShares, friendGroups, friendGroupMembers, hangoutRequests, eventChangeNotifications, availabilityKnocks, eventJoinNotifications, eventShareNotifications, eventCommentNotifications, safetyReports, eventItineraryItems, pushSubscriptions, eventMessages, friendRecommendations, eventReminders,
  type User, type Friendship, type CalendarEntry, type EventAttendee, type EventShare, type FriendGroup, type HangoutRequest, type EventChangeNotification, type AvailabilityKnock, type EventJoinNotification, type EventItineraryItem, type PushSubscription, type EventMessage, type EventMessageResponse, type FriendRecommendation, type FriendRecommendationResponse,
  type CreateFriendRequest, type CreateCalendarEntryRequest, type UpdateCalendarEntryRequest,
  type CalendarEntryResponse, type FriendGroupResponse, type HangoutRequestResponse, type InsertHangoutRequest, type EventChangeNotificationResponse, type AvailabilityKnockResponse, type EventJoinNotificationResponse, type EventShareNotificationResponse, type EventCommentNotificationResponse, type EventItineraryItemResponse, type InsertEventItineraryItem, type InsertSafetyReport, type SafetyReport
} from "@shared/schema";
import { eq, or, and, ne, desc, inArray, gte, lt } from "drizzle-orm";
import { authStorage } from "./replit_integrations/auth/storage";

export type MutualAudienceUser = Pick<User, "id" | "username" | "firstName" | "lastName" | "profileImageUrl">;

export interface IStorage {
  // Friendships
  getFriendships(userId: string): Promise<(Friendship & { friend: User })[]>;
  getPendingFriendRequests(userId: string): Promise<(Friendship & { friend: User })[]>;
  getAcceptedFriendNotifications(userId: string): Promise<(Friendship & { friend: User })[]>;
  markFriendRequestNotified(id: number): Promise<void>;
  getFriendshipById(id: number): Promise<Friendship | undefined>;
  createFriendRequest(requesterId: string, receiverId: string): Promise<Friendship>;
  updateFriendshipStatus(id: number, status: "accepted" | "rejected"): Promise<Friendship | undefined>;
  deleteFriendship(id: number): Promise<void>;
  muteFriend(id: number, userId: string): Promise<void>;
  unmuteFriend(id: number, userId: string): Promise<void>;
  
  // Groups
  getGroups(userId: string): Promise<FriendGroupResponse[]>;
  createGroup(userId: string, name: string): Promise<FriendGroupResponse>;
  updateGroup(id: number, name: string): Promise<FriendGroupResponse | undefined>;
  deleteGroup(id: number): Promise<void>;
  addGroupMember(groupId: number, friendId: string): Promise<void>;
  removeGroupMember(groupId: number, friendId: string): Promise<void>;

  // Users
  searchUsers(query: string, currentUserId: string): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;
  updateUserProfile(userId: string, updates: { firstName?: string; lastName?: string; profileImageUrl?: string; username?: string; remindersEnabled?: boolean; reminderMinutesOfDay?: number }): Promise<User | undefined>;
  checkUsernameAvailability(username: string, excludeUserId?: string): Promise<boolean>;

  // Calendar
  getCalendarEntries(userId: string, viewerId: string, start?: Date, end?: Date): Promise<CalendarEntryResponse[]>;
  createCalendarEntry(entry: CreateCalendarEntryRequest & { userId: string }): Promise<CalendarEntryResponse>;
  updateCalendarEntry(id: number, updates: UpdateCalendarEntryRequest): Promise<CalendarEntryResponse | undefined>;
  deleteCalendarEntry(id: number): Promise<void>;
  deleteCalendarEntryWithFutureRecurrences(id: number, userId: string): Promise<void>;
  getCalendarEntry(id: number): Promise<CalendarEntryResponse | undefined>;
  
  // Visibility (visible = joinable)
  canViewerSeeEntry(entry: CalendarEntry, viewerId: string): Promise<boolean>;
  getMutualEventAudience(entry: CalendarEntry, viewerId: string): Promise<MutualAudienceUser[]>;

  // Event shares - guest extends event visibility to their own friends
  createEventShare(entryId: number, sharedByUserId: string, friendIds: string[]): Promise<EventShare>;
  setEventShare(entryId: number, sharedByUserId: string, friendIds: string[]): Promise<EventShare | undefined>;
  getEventShareForUser(entryId: number, sharedByUserId: string): Promise<EventShare | undefined>;

  // Attendees/Invites
  joinEvent(entryId: number, userId: string, status: "going" | "maybe" | "invited"): Promise<EventAttendee>;
  leaveEvent(entryId: number, userId: string, unshare?: boolean): Promise<void>;
  inviteToEvent(entryId: number, friendId: string): Promise<EventAttendee>;
  updateAttendeeStatus(entryId: number, userId: string, status: "going" | "maybe" | "declined"): Promise<EventAttendee | undefined>;
  
  // Hangout Requests
  getHangoutRequests(userId: string): Promise<HangoutRequestResponse[]>;
  getAcceptedHangoutRequests(userId: string): Promise<HangoutRequestResponse[]>;
  markHangoutRequestNotified(id: number): Promise<void>;
  createHangoutRequest(data: InsertHangoutRequest): Promise<HangoutRequestResponse>;
  updateHangoutRequestStatus(id: number, status: "accepted" | "declined", resultingEventId?: number): Promise<HangoutRequest | undefined>;
  getHangoutRequest(id: number): Promise<HangoutRequestResponse | undefined>;
  
  // Notifications - events specifically shared with user (not all_friends)
  getSpecificEventNotifications(userId: string): Promise<CalendarEntryResponse[]>;
  
  // Today's events - events user is invited to, open events from friends, and confirmed events
  getTodayEvents(userId: string, tzOffset?: number): Promise<CalendarEntryResponse[]>;
  
  // Upcoming friends' events - for the docket/upcoming view
  getUpcomingFriendsEvents(userId: string, startDate: Date, endDate: Date): Promise<CalendarEntryResponse[]>;
  
  // Event change notifications - notify attendees when event times change
  createEventChangeNotifications(entryId: number, attendeeUserIds: string[], changeType: "time_changed" | "cancelled", oldStart: Date, oldEnd: Date, newStart: Date, newEnd: Date): Promise<void>;
  getEventChangeNotifications(userId: string): Promise<EventChangeNotificationResponse[]>;
  markEventChangeNotificationRead(id: number): Promise<void>;
  
  // Availability knocks - request friend to create available time
  createAvailabilityKnock(requesterId: string, receiverId: string): Promise<AvailabilityKnockResponse>;
  getAvailabilityKnocks(userId: string): Promise<AvailabilityKnockResponse[]>;
  markAvailabilityKnockRead(id: number): Promise<void>;
  getRecentKnockToFriend(requesterId: string, receiverId: string): Promise<AvailabilityKnock | null>;
  
  // Event join notifications - notify host when someone joins their event
  createEventJoinNotification(entryId: number, hostId: string, joinerId: string, joinerStatus: "going" | "maybe"): Promise<EventJoinNotificationResponse>;
  getEventJoinNotifications(userId: string): Promise<EventJoinNotificationResponse[]>;
  markEventJoinNotificationRead(id: number): Promise<void>;
  
  // Notification management
  markAllNotificationsRead(userId: string): Promise<void>;
  deleteEventJoinNotification(id: number, userId: string): Promise<boolean>;

  // Event share notifications - notify friends when an event is shared with them
  createEventShareNotifications(entryId: number, sharerId: string, recipientIds: string[]): Promise<string[]>;
  getEventShareNotifications(userId: string): Promise<EventShareNotificationResponse[]>;
  markEventShareNotificationRead(id: number, userId: string): Promise<void>;
  deleteEventShareNotification(id: number, userId: string): Promise<boolean>;
  deleteEventChangeNotification(id: number, userId: string): Promise<boolean>;
  deleteAvailabilityKnock(id: number, userId: string): Promise<boolean>;

  // Event comment notifications - notify host/attendees when someone comments on an event
  createEventCommentNotifications(entryId: number, messageId: number, commenterId: string, recipientIds: string[]): Promise<void>;
  getEventCommentNotifications(userId: string): Promise<EventCommentNotificationResponse[]>;
  markEventCommentNotificationRead(id: number, userId: string): Promise<void>;
  deleteEventCommentNotification(id: number, userId: string): Promise<boolean>;

  // Safety reports - in-app reporting of safety concerns (including child safety)
  createSafetyReport(reporterId: string, data: InsertSafetyReport): Promise<SafetyReport>;
  
  // Event itinerary
  getItineraryItems(entryId: number): Promise<EventItineraryItemResponse[]>;
  getItineraryItem(id: number): Promise<EventItineraryItemResponse | undefined>;
  createItineraryItem(entryId: number, createdBy: string, data: InsertEventItineraryItem): Promise<EventItineraryItemResponse>;
  updateItineraryItem(id: number, entryId: number, updates: Partial<EventItineraryItem>): Promise<EventItineraryItemResponse | undefined>;
  deleteItineraryItem(id: number, entryId: number): Promise<boolean>;
  
  // Push subscriptions
  savePushSubscription(userId: string, endpoint: string, p256dh: string, auth: string): Promise<PushSubscription>;
  updateUserTzOffset(userId: string, tzOffsetMinutes: number): Promise<void>;
  getPushUsersWithTz(): Promise<{ userId: string; tzOffsetMinutes: number; reminderMinutesOfDay: number }[]>;
  getEventsUserAttendsInRange(userId: string, startUtc: Date, endUtc: Date): Promise<{ id: number; title: string; startTime: Date }[]>;
  tryRecordEventReminder(entryId: number, userId: string): Promise<boolean>;
  getPushSubscriptions(userId: string): Promise<PushSubscription[]>;
  deletePushSubscription(endpoint: string): Promise<boolean>;
  getAllPushSubscriptionsForUsers(userIds: string[]): Promise<PushSubscription[]>;

  // Event messages
  getEventMessages(entryId: number): Promise<EventMessageResponse[]>;
  createEventMessage(entryId: number, hostId: string, content: string): Promise<EventMessage>;
  updateEventMessage(id: number, entryId: number, content: string): Promise<EventMessage | undefined>;
  deleteEventMessage(id: number, entryId: number): Promise<boolean>;

  // Friend recommendations
  createRecommendations(recommenderId: string, friendIds: string[]): Promise<void>;
  getPendingRecommendations(userId: string): Promise<FriendRecommendationResponse[]>;
  respondToRecommendation(id: number, userId: string, action: 'accept' | 'decline'): Promise<void>;

  // Account deletion
  deleteAccount(userId: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  private async enrichAudienceCounts(entries: CalendarEntryResponse[]): Promise<CalendarEntryResponse[]> {
    const countableEntries = entries.filter(entry =>
      entry.type === 'event' &&
      !entry.isMasked &&
      (entry.visibility === 'specific_friends' || entry.visibility === 'specific_group')
    );

    const groupIds = Array.from(new Set(
      countableEntries
        .filter(entry => entry.visibility === 'specific_group' && entry.visibleToGroupId != null)
        .map(entry => entry.visibleToGroupId!)
    ));
    const groupMembers = groupIds.length > 0
      ? await db.select({
          groupId: friendGroupMembers.groupId,
          friendId: friendGroupMembers.friendId,
        })
          .from(friendGroupMembers)
          .where(inArray(friendGroupMembers.groupId, groupIds))
      : [];
    const friendIdsByGroup = new Map<number, Set<string>>();
    for (const member of groupMembers) {
      const friendIds = friendIdsByGroup.get(member.groupId) ?? new Set<string>();
      friendIds.add(member.friendId);
      friendIdsByGroup.set(member.groupId, friendIds);
    }

    return entries.map(entry => {
      if (entry.type !== 'event' || entry.isMasked) return entry;
      if (entry.visibility === 'specific_friends') {
        const audienceIds = new Set(
          (entry.visibleToFriendIds ?? []).filter(friendId => friendId !== entry.userId)
        );
        return { ...entry, audienceCount: audienceIds.size };
      }
      if (entry.visibility === 'specific_group') {
        const audienceIds = new Set(
          entry.visibleToGroupId == null
            ? []
            : friendIdsByGroup.get(entry.visibleToGroupId) ?? []
        );
        audienceIds.delete(entry.userId);
        return { ...entry, audienceCount: audienceIds.size };
      }
      return entry;
    });
  }

  // --- Friendships ---
  async getFriendships(userId: string): Promise<(Friendship & { friend: User; isMuted: boolean })[]> {
    const friends = await db.select()
      .from(friendships)
      .where(
        and(
          or(eq(friendships.requesterId, userId), eq(friendships.receiverId, userId)),
          eq(friendships.status, "accepted")
        )
      );

    const results = await Promise.all(friends.map(async (f) => {
      const friendId = f.requesterId === userId ? f.receiverId : f.requesterId;
      const friend = await authStorage.getUser(friendId);
      if (!friend) throw new Error(`User not found: ${friendId}`);
      // isMuted = "have I (userId) muted this friend?"
      const isMuted = f.requesterId === userId ? (f.requesterMuted ?? false) : (f.receiverMuted ?? false);
      return { ...f, friend, isMuted };
    }));
    
    // Alphabetical order by display name (username first, matching how the UI renders friends)
    return results.sort((a, b) => {
      const displayName = (u: User) =>
        (u.username || `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email || "").toLowerCase();
      return displayName(a.friend).localeCompare(displayName(b.friend));
    });
  }

  async getPendingFriendRequests(userId: string): Promise<(Friendship & { friend: User })[]> {
    const requests = await db.select()
      .from(friendships)
      .where(
        and(
          eq(friendships.receiverId, userId),
          eq(friendships.status, "pending")
        )
      );
      
    const results = await Promise.all(requests.map(async (f) => {
      const friend = await authStorage.getUser(f.requesterId);
      if (!friend) throw new Error(`User not found: ${f.requesterId}`);
      return { ...f, friend };
    }));
    
    return results;
  }

  // Friendships the user originally requested that have now been accepted but
  // not yet acknowledged by the requester.
  async getAcceptedFriendNotifications(userId: string): Promise<(Friendship & { friend: User })[]> {
    const accepted = await db.select()
      .from(friendships)
      .where(
        and(
          eq(friendships.requesterId, userId),
          eq(friendships.status, "accepted"),
          eq(friendships.requesterNotified, false)
        )
      )
      .orderBy(desc(friendships.createdAt));

    const results = await Promise.all(accepted.map(async (f) => {
      const friend = await authStorage.getUser(f.receiverId);
      if (!friend) throw new Error(`User not found: ${f.receiverId}`);
      return { ...f, friend };
    }));

    return results;
  }

  async markFriendRequestNotified(id: number): Promise<void> {
    await db.update(friendships)
      .set({ requesterNotified: true })
      .where(eq(friendships.id, id));
  }

  async getFriendshipById(id: number): Promise<Friendship | undefined> {
    const [friendship] = await db.select().from(friendships).where(eq(friendships.id, id));
    return friendship;
  }

  async createFriendRequest(requesterId: string, receiverId: string): Promise<Friendship> {
    const existing = await db.select().from(friendships).where(
      or(
        and(eq(friendships.requesterId, requesterId), eq(friendships.receiverId, receiverId)),
        and(eq(friendships.requesterId, receiverId), eq(friendships.receiverId, requesterId))
      )
    ).limit(1);

    if (existing.length > 0) return existing[0];

    const [friendship] = await db.insert(friendships).values({
      requesterId,
      receiverId,
      status: "pending"
    }).returning();
    return friendship;
  }

  async updateFriendshipStatus(id: number, status: "accepted" | "rejected"): Promise<Friendship | undefined> {
    if (status === "rejected") {
      await this.deleteFriendship(id);
      return undefined;
    }

    const [updated] = await db.update(friendships)
      .set({ status, requesterNotified: false })
      .where(eq(friendships.id, id))
      .returning();
    return updated;
  }

  async deleteFriendship(id: number): Promise<void> {
    // First, get the friendship to find both users
    const [friendship] = await db.select().from(friendships).where(eq(friendships.id, id));
    if (friendship) {
      // Get all groups belonging to both users
      const requesterGroups = await db.select().from(friendGroups).where(eq(friendGroups.userId, friendship.requesterId));
      const receiverGroups = await db.select().from(friendGroups).where(eq(friendGroups.userId, friendship.receiverId));
      
      // Remove the friend from all groups of the requester
      for (const group of requesterGroups) {
        await db.delete(friendGroupMembers).where(
          and(eq(friendGroupMembers.groupId, group.id), eq(friendGroupMembers.friendId, friendship.receiverId))
        );
      }
      
      // Remove the friend from all groups of the receiver
      for (const group of receiverGroups) {
        await db.delete(friendGroupMembers).where(
          and(eq(friendGroupMembers.groupId, group.id), eq(friendGroupMembers.friendId, friendship.requesterId))
        );
      }
    }
    
    // Delete the friendship
    await db.delete(friendships).where(eq(friendships.id, id));
  }

  async muteFriend(id: number, userId: string): Promise<void> {
    const [friendship] = await db.select().from(friendships).where(eq(friendships.id, id));
    if (!friendship) return;
    if (friendship.requesterId === userId) {
      await db.update(friendships).set({ requesterMuted: true }).where(eq(friendships.id, id));
    } else if (friendship.receiverId === userId) {
      await db.update(friendships).set({ receiverMuted: true }).where(eq(friendships.id, id));
    }
  }

  async unmuteFriend(id: number, userId: string): Promise<void> {
    const [friendship] = await db.select().from(friendships).where(eq(friendships.id, id));
    if (!friendship) return;
    if (friendship.requesterId === userId) {
      await db.update(friendships).set({ requesterMuted: false }).where(eq(friendships.id, id));
    } else if (friendship.receiverId === userId) {
      await db.update(friendships).set({ receiverMuted: false }).where(eq(friendships.id, id));
    }
  }

  // --- Groups ---
  async getGroups(userId: string): Promise<FriendGroupResponse[]> {
    const groups = await db.select().from(friendGroups).where(eq(friendGroups.userId, userId));
    return Promise.all(groups.map(async (g) => {
      const members = await db.select().from(friendGroupMembers).where(eq(friendGroupMembers.groupId, g.id));
      const memberUsers = await Promise.all(members.map(async (m) => (await this.getUser(m.friendId))!));
      return { ...g, members: memberUsers };
    }));
  }

  async createGroup(userId: string, name: string): Promise<FriendGroupResponse> {
    const [group] = await db.insert(friendGroups).values({ userId, name }).returning();
    return { ...group, members: [] };
  }

  async updateGroup(id: number, name: string): Promise<FriendGroupResponse | undefined> {
    const [updated] = await db.update(friendGroups).set({ name }).where(eq(friendGroups.id, id)).returning();
    if (!updated) return undefined;
    const members = await db.select().from(friendGroupMembers).where(eq(friendGroupMembers.groupId, id));
    const memberUsers = await Promise.all(members.map(async (m) => (await this.getUser(m.friendId))!));
    return { ...updated, members: memberUsers };
  }

  async deleteGroup(id: number): Promise<void> {
    // First, update any calendar entries that reference this group
    await db.update(calendarEntries)
      .set({ visibleToGroupId: null, visibility: 'all_friends' })
      .where(eq(calendarEntries.visibleToGroupId, id));
    // Then delete group members and the group itself
    await db.delete(friendGroupMembers).where(eq(friendGroupMembers.groupId, id));
    await db.delete(friendGroups).where(eq(friendGroups.id, id));
  }

  async addGroupMember(groupId: number, friendId: string): Promise<void> {
    await db.insert(friendGroupMembers).values({ groupId, friendId }).onConflictDoNothing();
  }

  async removeGroupMember(groupId: number, friendId: string): Promise<void> {
    await db.delete(friendGroupMembers).where(and(eq(friendGroupMembers.groupId, groupId), eq(friendGroupMembers.friendId, friendId)));
  }

  // --- Users ---
  async searchUsers(query: string, currentUserId: string): Promise<User[]> {
    const allUsers = await db.select().from(users).limit(50); 
    return allUsers.filter(u => 
      u.id !== currentUserId && 
      (u.username?.toLowerCase().includes(query.toLowerCase()) ||
       u.firstName?.toLowerCase().includes(query.toLowerCase()) || 
       u.lastName?.toLowerCase().includes(query.toLowerCase()) ||
       u.email?.toLowerCase().includes(query.toLowerCase()))
    );
  }

  async getUser(id: string): Promise<User | undefined> {
    return authStorage.getUser(id);
  }

  async updateUserProfile(userId: string, updates: { firstName?: string; lastName?: string; profileImageUrl?: string; username?: string; remindersEnabled?: boolean; reminderMinutesOfDay?: number }): Promise<User | undefined> {
    // If updating username, check availability first
    if (updates.username) {
      const isAvailable = await this.checkUsernameAvailability(updates.username, userId);
      if (!isAvailable) {
        throw new Error("Username is already taken");
      }
    }
    
    const [updated] = await db.update(users)
      .set({ 
        ...updates, 
        updatedAt: new Date() 
      })
      .where(eq(users.id, userId))
      .returning();
    return updated;
  }

  async checkUsernameAvailability(username: string, excludeUserId?: string): Promise<boolean> {
    const existingUsers = await db.select()
      .from(users)
      .where(eq(users.username, username.toLowerCase()));
    
    if (existingUsers.length === 0) return true;
    if (excludeUserId && existingUsers.length === 1 && existingUsers[0].id === excludeUserId) return true;
    return false;
  }

  // --- Calendar ---
  async getCalendarEntries(userId: string, viewerId: string, start?: Date, end?: Date): Promise<CalendarEntryResponse[]> {
    let entries = await db.select().from(calendarEntries).where(eq(calendarEntries.userId, userId));
    
    // Filtering by visibility
    if (userId !== viewerId) {
      const viewerGroups = await db.select({ groupId: friendGroupMembers.groupId })
        .from(friendGroupMembers)
        .where(eq(friendGroupMembers.friendId, viewerId));
      
      const viewerGroupIds = viewerGroups.map(vg => vg.groupId);
      
      // Check if the owner has muted the viewer
      const [ownerViewerFriendship] = await db.select()
        .from(friendships)
        .where(or(
          and(eq(friendships.requesterId, userId), eq(friendships.receiverId, viewerId)),
          and(eq(friendships.requesterId, viewerId), eq(friendships.receiverId, userId))
        ))
        .limit(1);
      const isViewerMutedByOwner = ownerViewerFriendship
        ? (ownerViewerFriendship.requesterId === userId
            ? (ownerViewerFriendship.requesterMuted ?? false)
            : (ownerViewerFriendship.receiverMuted ?? false))
        : false;

      // Get all events where viewer is actively going/maybe (for mute check)
      const viewerActiveAttendances = await db.select({ entryId: eventAttendees.entryId })
        .from(eventAttendees)
        .where(and(
          eq(eventAttendees.userId, viewerId),
          or(eq(eventAttendees.status, 'going'), eq(eventAttendees.status, 'maybe'))
        ));
      const viewerActiveEntryIds = viewerActiveAttendances.map(a => a.entryId);

      // Get all events where viewer is an attendee (any status — for non-muted visibility)
      const viewerAttendingEntries = await db.select({ entryId: eventAttendees.entryId })
        .from(eventAttendees)
        .where(eq(eventAttendees.userId, viewerId));
      const viewerAttendingEntryIds = viewerAttendingEntries.map(a => a.entryId);

      // Shares that grant this viewer visibility (a guest shared the event with them).
      // Only shares that are still valid (host allows sharing, sharer still attending) count.
      let sharedWithViewerEntryIds: number[] = [];
      if (entries.length > 0) {
        sharedWithViewerEntryIds = await this.getValidShareEntryIdsForViewer(viewerId, entries.map(e => e.id));
      }

      entries = entries.filter(e => {
        // Private events are never visible to anyone but the owner
        if (e.visibility === 'only_me') return false;
        // Block Out entries show to friends as a detail-less "Unavailable" block
        // (masked during processing below); hidden entirely if viewer is muted
        if (e.type === 'unavailable') return !isViewerMutedByOwner;
        // If owner has muted the viewer, restrict visibility with two exceptions:
        // 1. Events the viewer is actively attending (going/maybe) — shared attendance
        // 2. Events the owner specifically invited the viewer to — explicit invite overrides mute
        if (isViewerMutedByOwner) {
          if (viewerActiveEntryIds.includes(e.id)) return true;
          if (e.visibility === 'specific_friends' && e.visibleToFriendIds?.includes(viewerId)) return true;
          return false;
        }
        // If viewer is an attendee of this event, they can always see it
        if (viewerAttendingEntryIds.includes(e.id)) return true;
        // A guest shared this event with the viewer
        if (sharedWithViewerEntryIds.includes(e.id)) return true;
        if (e.visibility === 'all_friends') return true;
        if (e.visibility === 'specific_group' && e.visibleToGroupId && viewerGroupIds.includes(e.visibleToGroupId)) return true;
        if (e.visibility === 'specific_friends' && e.visibleToFriendIds && e.visibleToFriendIds.includes(viewerId)) return true;
        return false;
      });
    }

    // Include events the calendar owner is attending (going or maybe)
    // This works for both viewing own calendar and viewing a friend's calendar
    const targetUserAttendances = await db.select({ entryId: eventAttendees.entryId })
      .from(eventAttendees)
      .where(and(
        eq(eventAttendees.userId, userId),
        or(eq(eventAttendees.status, 'going'), eq(eventAttendees.status, 'maybe'))
      ));
    
    const attendedEntryIds = targetUserAttendances.map(a => a.entryId);
    const existingEntryIds = entries.map(e => e.id);
    const newEntryIds = attendedEntryIds.filter(id => !existingEntryIds.includes(id));
    
    if (newEntryIds.length > 0) {
      const attendedEntries = await db.select()
        .from(calendarEntries)
        .where(inArray(calendarEntries.id, newEntryIds));
      
      // If viewing someone else's calendar, only show events where the viewer is also
      // invited/attending, or where a guest shared the event with the viewer
      if (userId !== viewerId) {
        const viewerAttendances = await db.select({ entryId: eventAttendees.entryId })
          .from(eventAttendees)
          .where(eq(eventAttendees.userId, viewerId));
        const viewerAttendedIds = viewerAttendances.map(a => a.entryId);

        const attendedSharedIds = await this.getValidShareEntryIdsForViewer(viewerId, newEntryIds);

        // Filter to only include events where viewer is host, also invited, or shared-with
        const visibleAttendedEntries = attendedEntries.filter(e => 
          e.userId === viewerId || viewerAttendedIds.includes(e.id) || attendedSharedIds.includes(e.id)
        );
        entries = [...entries, ...visibleAttendedEntries];
      } else {
        entries = [...entries, ...attendedEntries];
      }
    }

    // Note: events merely shared with the viewer are intentionally NOT added to
    // their own calendar. An event only lands on someone's personal calendar
    // when they're actually attending (going/maybe). Shared events are
    // discoverable via the docket (/api/friends/upcoming-events) and when
    // browsing the sharer's calendar.

    // Get accepted hangout requests for available slots to subtract taken time
    const availableSlotIds = entries.filter(e => e.type === 'available').map(e => e.id);
    let acceptedHangouts: { availableSlotId: number | null; proposedStartTime: Date; proposedEndTime: Date }[] = [];
    if (availableSlotIds.length > 0) {
      acceptedHangouts = await db.select({
        availableSlotId: hangoutRequests.availableSlotId,
        proposedStartTime: hangoutRequests.proposedStartTime,
        proposedEndTime: hangoutRequests.proposedEndTime
      })
        .from(hangoutRequests)
        .where(and(
          inArray(hangoutRequests.availableSlotId, availableSlotIds),
          eq(hangoutRequests.status, "accepted")
        ));
    }

    // Process all entries
    const processedEntries: CalendarEntryResponse[] = [];
    
    for (const entry of entries) {
      const host = await this.getUser(entry.userId);
      const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
        const user = await this.getUser(att.userId);
        return { ...att, user: user! };
      }));
      
      // Check if viewer is host, attendee, or invited
      const isHost = entry.userId === viewerId;
      const viewerAttendance = attendees.find(a => a.userId === viewerId);
      const isAttendee = !!viewerAttendance;
      const viewerAttendanceStatus = viewerAttendance?.status as "going" | "maybe" | "invited" | "requested" | null || null;

      // Block Out entries are shown to friends as a masked, detail-less "Unavailable" block
      if (entry.type === 'unavailable' && !isHost) {
        processedEntries.push({
          ...entry,
          title: 'Unavailable',
          description: null,
          location: null,
          host: host!,
          attendees: [],
          isAttendee: false,
          viewerAttendanceStatus: null,
          isMasked: true,
        });
        continue;
      }
      
      // For available slots viewed by someone other than the owner, subtract accepted hangout times
      if (entry.type === 'available' && userId !== viewerId) {
        const slotHangouts = acceptedHangouts.filter(h => h.availableSlotId === entry.id);
        if (slotHangouts.length > 0) {
          // Sort hangouts by start time
          slotHangouts.sort((a, b) => new Date(a.proposedStartTime).getTime() - new Date(b.proposedStartTime).getTime());
          
          // Create remaining time segments
          const slotStart = new Date(entry.startTime as unknown as string);
          const slotEnd = new Date(entry.endTime as unknown as string);
          let currentStart = slotStart;
          
          for (const hangout of slotHangouts) {
            const hangoutStart = new Date(hangout.proposedStartTime);
            const hangoutEnd = new Date(hangout.proposedEndTime);
            
            // If there's a gap before this hangout, add it as an available segment
            if (currentStart < hangoutStart) {
              const segmentEntry = {
                ...entry,
                id: entry.id * 1000 + processedEntries.length, // Generate unique ID for segment
                startTime: currentStart,
                endTime: hangoutStart,
                host: host!,
                attendees: attendeesWithUsers,
                isAttendee,
                viewerAttendanceStatus,
                isMasked: false
              };
              processedEntries.push(segmentEntry as CalendarEntryResponse);
            }
            currentStart = hangoutEnd > currentStart ? hangoutEnd : currentStart;
          }
          
          // Add remaining time after all hangouts
          if (currentStart < slotEnd) {
            const segmentEntry = {
              ...entry,
              id: entry.id * 1000 + processedEntries.length, // Generate unique ID for segment
              startTime: currentStart,
              endTime: slotEnd,
              host: host!,
              attendees: attendeesWithUsers,
              isAttendee,
              viewerAttendanceStatus,
              isMasked: false
            };
            processedEntries.push(segmentEntry as CalendarEntryResponse);
          }
          
          continue; // Don't add the original slot
        }
      }
      
      processedEntries.push({ ...entry, host: host!, attendees: attendeesWithUsers, isAttendee, viewerAttendanceStatus, isMasked: false });
    }
    
    return this.enrichAudienceCounts(processedEntries);
  }

  async getCalendarEntry(id: number): Promise<CalendarEntryResponse | undefined> {
    const [entry] = await db.select().from(calendarEntries).where(eq(calendarEntries.id, id));
    if (!entry) return undefined;
    const host = await this.getUser(entry.userId);
    const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
    const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
      const user = await this.getUser(att.userId);
      return { ...att, user: user! };
    }));
    const [response] = await this.enrichAudienceCounts([
      { ...entry, host: host!, attendees: attendeesWithUsers },
    ]);
    return response;
  }

  // A share only grants access while the host still allows guest sharing AND the
  // sharer is still the host or an active (going/maybe) attendee of the event.
  private async getValidShareEntryIdsForViewer(viewerId: string, entryIds?: number[]): Promise<number[]> {
    let shareRows;
    if (entryIds) {
      if (entryIds.length === 0) return [];
      shareRows = await db.select().from(eventShares).where(inArray(eventShares.entryId, entryIds));
    } else {
      shareRows = await db.select().from(eventShares);
    }
    const relevant = shareRows.filter(s => s.sharedWithFriendIds?.includes(viewerId));
    if (relevant.length === 0) return [];

    const relEntryIds = Array.from(new Set(relevant.map(s => s.entryId)));
    const entryRows = await db.select()
      .from(calendarEntries)
      .where(inArray(calendarEntries.id, relEntryIds));
    const entryById = new Map(entryRows.map(e => [e.id, e]));

    const valid = new Set<number>();
    for (const share of relevant) {
      if (valid.has(share.entryId)) continue;
      const entry = entryById.get(share.entryId);
      if (!entry || !entry.allowGuestsToShare) continue;
      // Private events are never visible through guest shares
      if (entry.visibility === 'only_me') continue;
      // A share stays valid until the sharer explicitly revokes it (unshare on
      // leave) or the host turns off guest sharing — the sharer leaving the
      // event no longer silently revokes visibility for their friends.
      valid.add(share.entryId);
    }
    return Array.from(valid);
  }

  // Unified visibility check: "can see = can join". Used to authorize joins/shares.
  async canViewerSeeEntry(entry: CalendarEntry, viewerId: string): Promise<boolean> {
    if (entry.userId === viewerId) return true;

    // Attendee (any status) can always see the event
    const [attendance] = await db.select()
      .from(eventAttendees)
      .where(and(eq(eventAttendees.entryId, entry.id), eq(eventAttendees.userId, viewerId)))
      .limit(1);
    if (attendance) return true;

    if (entry.visibility === 'only_me') return false;

    // A guest shared this event with the viewer — only counts while the share is
    // still valid (host allows guest sharing and the sharer still qualifies)
    const validSharedIds = await this.getValidShareEntryIdsForViewer(viewerId, [entry.id]);
    if (validSharedIds.includes(entry.id)) return true;

    // All other paths require an accepted, non-muted friendship with the host
    const [friendship] = await db.select()
      .from(friendships)
      .where(or(
        and(eq(friendships.requesterId, entry.userId), eq(friendships.receiverId, viewerId)),
        and(eq(friendships.requesterId, viewerId), eq(friendships.receiverId, entry.userId))
      ))
      .limit(1);
    if (!friendship || friendship.status !== 'accepted') return false;
    const isViewerMutedByOwner = friendship.requesterId === entry.userId
      ? (friendship.requesterMuted ?? false)
      : (friendship.receiverMuted ?? false);

    // Muted friends can't see any friendship-based visibility, including
    // specific_friends (invited/attendee viewers were already allowed above)
    if (isViewerMutedByOwner) return false;
    if (entry.visibility === 'specific_friends') {
      return entry.visibleToFriendIds?.includes(viewerId) ?? false;
    }
    if (entry.visibility === 'all_friends') return true;
    if (entry.visibility === 'specific_group' && entry.visibleToGroupId) {
      const [member] = await db.select()
        .from(friendGroupMembers)
        .where(and(
          eq(friendGroupMembers.groupId, entry.visibleToGroupId),
          eq(friendGroupMembers.friendId, viewerId)
        ))
        .limit(1);
      return !!member;
    }
    return false;
  }

  async getMutualEventAudience(entry: CalendarEntry, viewerId: string): Promise<MutualAudienceUser[]> {
    // Find accepted friendships in either direction for both the host and viewer.
    // Muting does not remove someone from this initial social-graph intersection;
    // actual event access is decided below by the canonical visibility function.
    const acceptedFriendIds = async (userId: string): Promise<Set<string>> => {
      const rows = await db.select({
        requesterId: friendships.requesterId,
        receiverId: friendships.receiverId,
      })
        .from(friendships)
        .where(and(
          eq(friendships.status, "accepted"),
          or(eq(friendships.requesterId, userId), eq(friendships.receiverId, userId))
        ));

      return new Set(rows.map(row =>
        row.requesterId === userId ? row.receiverId : row.requesterId
      ));
    };

    const [hostFriendIds, viewerFriendIds] = await Promise.all([
      acceptedFriendIds(entry.userId),
      acceptedFriendIds(viewerId),
    ]);
    const candidateIds = Array.from(hostFriendIds).filter(candidateId =>
      candidateId !== entry.userId &&
      candidateId !== viewerId &&
      viewerFriendIds.has(candidateId)
    );
    if (candidateIds.length === 0) return [];

    // canViewerSeeEntry intentionally remains the sole visibility authority so
    // attendance and valid shares override mute in exactly the same way as they
    // do when opening the event itself.
    const visibility = await Promise.all(
      candidateIds.map(async candidateId => ({
        candidateId,
        canSee: await this.canViewerSeeEntry(entry, candidateId),
      }))
    );
    const visibleCandidateIds = visibility
      .filter(candidate => candidate.canSee)
      .map(candidate => candidate.candidateId);
    if (visibleCandidateIds.length === 0) return [];

    const audience = await db.select({
      id: users.id,
      username: users.username,
      firstName: users.firstName,
      lastName: users.lastName,
      profileImageUrl: users.profileImageUrl,
    })
      .from(users)
      .where(inArray(users.id, visibleCandidateIds));

    const readableName = (user: MutualAudienceUser) =>
      (`${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.username || "").toLocaleLowerCase();
    return audience.sort((a, b) =>
      readableName(a).localeCompare(readableName(b)) ||
      (a.username ?? "").localeCompare(b.username ?? "") ||
      a.id.localeCompare(b.id)
    );
  }

  async createEventShare(entryId: number, sharedByUserId: string, friendIds: string[]): Promise<EventShare> {
    const [existing] = await db.select()
      .from(eventShares)
      .where(and(eq(eventShares.entryId, entryId), eq(eventShares.sharedByUserId, sharedByUserId)))
      .limit(1);
    if (existing) {
      const merged = Array.from(new Set([...(existing.sharedWithFriendIds || []), ...friendIds]));
      const [updated] = await db.update(eventShares)
        .set({ sharedWithFriendIds: merged })
        .where(eq(eventShares.id, existing.id))
        .returning();
      return updated;
    }
    const [created] = await db.insert(eventShares)
      .values({ entryId, sharedByUserId, sharedWithFriendIds: friendIds })
      .returning();
    return created;
  }

  async setEventShare(entryId: number, sharedByUserId: string, friendIds: string[]): Promise<EventShare | undefined> {
    const [existing] = await db.select()
      .from(eventShares)
      .where(and(eq(eventShares.entryId, entryId), eq(eventShares.sharedByUserId, sharedByUserId)))
      .limit(1);
    if (friendIds.length === 0) {
      if (existing) await db.delete(eventShares).where(eq(eventShares.id, existing.id));
      return undefined;
    }
    if (existing) {
      const [updated] = await db.update(eventShares)
        .set({ sharedWithFriendIds: friendIds })
        .where(eq(eventShares.id, existing.id))
        .returning();
      return updated;
    }
    const [created] = await db.insert(eventShares)
      .values({ entryId, sharedByUserId, sharedWithFriendIds: friendIds })
      .returning();
    return created;
  }

  async getEventShareForUser(entryId: number, sharedByUserId: string): Promise<EventShare | undefined> {
    const [share] = await db.select()
      .from(eventShares)
      .where(and(eq(eventShares.entryId, entryId), eq(eventShares.sharedByUserId, sharedByUserId)))
      .limit(1);
    return share;
  }

  async createCalendarEntry(entryData: CreateCalendarEntryRequest & { userId: string }): Promise<CalendarEntryResponse> {
    const [entry] = await db.insert(calendarEntries).values(entryData).returning();
    return (await this.getCalendarEntry(entry.id))!;
  }

  async updateCalendarEntry(id: number, updates: UpdateCalendarEntryRequest): Promise<CalendarEntryResponse | undefined> {
    const [updated] = await db.update(calendarEntries).set(updates).where(eq(calendarEntries.id, id)).returning();
    if (!updated) return undefined;
    return await this.getCalendarEntry(id);
  }

  async deleteCalendarEntry(id: number): Promise<void> {
    // Remove every row that references this entry before deleting it,
    // otherwise the FK constraints abort the delete.
    await db.delete(eventJoinNotifications).where(eq(eventJoinNotifications.entryId, id));
    await db.delete(eventChangeNotifications).where(eq(eventChangeNotifications.entryId, id));
    await db.delete(eventShareNotifications).where(eq(eventShareNotifications.entryId, id));
    await db.delete(eventCommentNotifications).where(eq(eventCommentNotifications.entryId, id));
    await db.delete(eventMessages).where(eq(eventMessages.entryId, id));
    await db.delete(eventItineraryItems).where(eq(eventItineraryItems.entryId, id));
    await db.delete(eventAttendees).where(eq(eventAttendees.entryId, id));
    await db.delete(eventShares).where(eq(eventShares.entryId, id));
    await db.delete(eventReminders).where(eq(eventReminders.entryId, id));
    await db.delete(calendarEntries).where(eq(calendarEntries.id, id));
  }

  async deleteCalendarEntryWithFutureRecurrences(id: number, userId: string): Promise<void> {
    // Get the entry to find its recurrence pattern
    const entry = await this.getCalendarEntry(id);
    if (!entry) return;

    // Get all entries from this user with the same recurrence pattern
    // that start on or after the deleted entry's start time
    const allUserEntries = await db.select().from(calendarEntries)
      .where(eq(calendarEntries.userId, userId));

    const entryStartTime = new Date(entry.startTime as unknown as string);
    const entryEndTime = new Date(entry.endTime as unknown as string);
    const entryDuration = entryEndTime.getTime() - entryStartTime.getTime();
    const entryCreatedAt = entry.createdAt ? new Date(entry.createdAt as unknown as string).getTime() : 0;
    
    // Find entries that match the recurrence pattern and are in the future
    // Use multiple criteria to ensure we only delete entries from the same series
    const entriesToDelete = allUserEntries.filter(e => {
      // Same recurrence type
      if (e.recurrenceType !== entry.recurrenceType) return false;
      // Same title (for recurring events)
      if (e.title !== entry.title) return false;
      // Same type (event, available, etc.)
      if (e.type !== entry.type) return false;
      // Same duration (matching events have same duration)
      const eStartTime = new Date(e.startTime as unknown as string);
      const eEndTime = new Date(e.endTime as unknown as string);
      const eDuration = eEndTime.getTime() - eStartTime.getTime();
      if (eDuration !== entryDuration) return false;
      // Same createdAt timestamp (events created together in a batch)
      const eCreatedAt = e.createdAt ? new Date(e.createdAt as unknown as string).getTime() : 0;
      if (Math.abs(eCreatedAt - entryCreatedAt) > 5000) return false; // Within 5 seconds
      // Start time is on or after the entry we're deleting from
      return eStartTime >= entryStartTime;
    });

    // Delete all matching entries (full cleanup so FK constraints can't abort)
    for (const e of entriesToDelete) {
      await this.deleteCalendarEntry(e.id);
    }
  }

  // --- Attendees/Invites ---
  async joinEvent(entryId: number, userId: string, status: "going" | "maybe" | "invited"): Promise<EventAttendee> {
    const existing = await db.select().from(eventAttendees).where(
      and(eq(eventAttendees.entryId, entryId), eq(eventAttendees.userId, userId))
    ).limit(1);

    if (existing.length > 0) {
      const [updated] = await db.update(eventAttendees)
        .set({ status })
        .where(eq(eventAttendees.id, existing[0].id))
        .returning();
      return updated;
    }

    const [attendee] = await db.insert(eventAttendees).values({ entryId, userId, status }).returning();
    return attendee;
  }

  async leaveEvent(entryId: number, userId: string, unshare = false): Promise<void> {
    await db.delete(eventAttendees).where(and(eq(eventAttendees.entryId, entryId), eq(eventAttendees.userId, userId)));
    if (unshare) {
      await db.delete(eventShares).where(and(eq(eventShares.entryId, entryId), eq(eventShares.sharedByUserId, userId)));
    }
  }

  async inviteToEvent(entryId: number, friendId: string): Promise<EventAttendee> {
    return await this.joinEvent(entryId, friendId, "invited");
  }

  async updateAttendeeStatus(entryId: number, userId: string, status: "going" | "maybe" | "declined"): Promise<EventAttendee | undefined> {
    const existing = await db.select().from(eventAttendees).where(
      and(eq(eventAttendees.entryId, entryId), eq(eventAttendees.userId, userId))
    ).limit(1);

    if (existing.length === 0) return undefined;

    const [updated] = await db.update(eventAttendees)
      .set({ status })
      .where(eq(eventAttendees.id, existing[0].id))
      .returning();
    return updated;
  }

  // --- Hangout Requests ---
  async getHangoutRequests(userId: string): Promise<HangoutRequestResponse[]> {
    // Get requests for available slots owned by this user
    const userSlots = await db.select({ id: calendarEntries.id })
      .from(calendarEntries)
      .where(and(eq(calendarEntries.userId, userId), eq(calendarEntries.type, "available")));
    
    const slotIds = userSlots.map(s => s.id);
    if (slotIds.length === 0) return [];

    const requests = await db.select()
      .from(hangoutRequests)
      .where(and(
        inArray(hangoutRequests.availableSlotId, slotIds),
        eq(hangoutRequests.status, "pending")
      ))
      .orderBy(desc(hangoutRequests.createdAt));

    return Promise.all(requests.map(async (req) => {
      const requester = await this.getUser(req.requesterId);
      const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, req.availableSlotId!)).limit(1);
      return { ...req, requester: requester!, availableSlot: slot[0] };
    }));
  }

  async createHangoutRequest(data: InsertHangoutRequest): Promise<HangoutRequestResponse> {
    const [request] = await db.insert(hangoutRequests).values(data).returning();
    const requester = await this.getUser(request.requesterId);
    const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, request.availableSlotId!)).limit(1);
    return { ...request, requester: requester!, availableSlot: slot[0] };
  }

  async updateHangoutRequestStatus(id: number, status: "accepted" | "declined", resultingEventId?: number): Promise<HangoutRequest | undefined> {
    const updateData: Partial<HangoutRequest> = { status };
    if (resultingEventId) {
      updateData.resultingEventId = resultingEventId;
    }
    const [updated] = await db.update(hangoutRequests)
      .set(updateData)
      .where(eq(hangoutRequests.id, id))
      .returning();
    return updated;
  }

  async getHangoutRequest(id: number): Promise<HangoutRequestResponse | undefined> {
    const [request] = await db.select().from(hangoutRequests).where(eq(hangoutRequests.id, id));
    if (!request) return undefined;
    const requester = await this.getUser(request.requesterId);
    const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, request.availableSlotId!)).limit(1);
    return { ...request, requester: requester!, availableSlot: slot[0] };
  }

  async getAcceptedHangoutRequests(userId: string): Promise<HangoutRequestResponse[]> {
    // Get accepted hangout requests that this user made (they are the requester)
    // Only return ones the user hasn't dismissed yet (requesterNotified = false)
    const requests = await db.select()
      .from(hangoutRequests)
      .where(and(
        eq(hangoutRequests.requesterId, userId),
        eq(hangoutRequests.status, "accepted"),
        eq(hangoutRequests.requesterNotified, false)
      ))
      .orderBy(desc(hangoutRequests.createdAt));

    return Promise.all(requests.map(async (req) => {
      const requester = await this.getUser(req.requesterId);
      const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, req.availableSlotId!)).limit(1);
      return { ...req, requester: requester!, availableSlot: slot[0] };
    }));
  }

  async markHangoutRequestNotified(id: number): Promise<void> {
    await db.update(hangoutRequests)
      .set({ requesterNotified: true })
      .where(eq(hangoutRequests.id, id));
  }

  // --- Notifications ---
  async getSpecificEventNotifications(userId: string): Promise<CalendarEntryResponse[]> {
    // Get all friends
    const friendsList = await this.getFriendships(userId);
    const friendIds = friendsList.map(f => f.friend.id);

    // Get groups the user belongs to
    const userGroups = await db.select({ groupId: friendGroupMembers.groupId })
      .from(friendGroupMembers)
      .where(eq(friendGroupMembers.friendId, userId));
    const userGroupIds = userGroups.map(g => g.groupId);

    // Get all calendar entries from friends (specifically-shared events).
    const allFriendEntries = friendIds.length > 0
      ? await db.select().from(calendarEntries).where(inArray(calendarEntries.userId, friendIds))
      : [];

    // Filter to only entries specifically shared (not all_friends visibility)
    const specificEntries = allFriendEntries.filter(e => {
      // Must be an event type
      if (e.type !== 'event') return false;
      // Only include specific_friends or specific_group visibility (not all_friends)
      if (e.visibility === 'specific_friends' && e.visibleToFriendIds?.includes(userId)) return true;
      if (e.visibility === 'specific_group' && e.visibleToGroupId && userGroupIds.includes(e.visibleToGroupId)) return true;
      return false;
    });

    // Also include any event this user was personally invited to (attendee
    // status 'invited'), regardless of the event's visibility. This covers
    // invites to "all friends can see" events, which the visibility filter
    // above intentionally skips but which still warrant a bell notification.
    const invitedRows = await db.select({ entryId: eventAttendees.entryId })
      .from(eventAttendees)
      .where(and(eq(eventAttendees.userId, userId), eq(eventAttendees.status, 'invited')));
    const alreadyIncluded = new Set(specificEntries.map(e => e.id));
    const missingInvitedIds = invitedRows
      .map(r => r.entryId)
      .filter(id => !alreadyIncluded.has(id));
    if (missingInvitedIds.length > 0) {
      const invitedEntries = await db.select()
        .from(calendarEntries)
        .where(inArray(calendarEntries.id, missingInvitedIds));
      specificEntries.push(...invitedEntries.filter(e => e.type === 'event'));
    }

    // Get full entry responses with host and attendees
    const responses = await Promise.all(specificEntries.map(async (entry) => {
      const host = await this.getUser(entry.userId);
      const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
        const user = await this.getUser(att.userId);
        return { ...att, user: user! };
      }));
      const viewerAttendance = attendees.find(a => a.userId === userId);
      return { ...entry, host: host!, attendees: attendeesWithUsers, isAttendee: !!viewerAttendance, isMasked: false };
    }));
    return this.enrichAudienceCounts(responses);
  }

  async getTodayEvents(userId: string, tzOffset: number = 0): Promise<CalendarEntryResponse[]> {
    // tzOffset is in minutes, same as JavaScript's getTimezoneOffset()
    // Positive values mean west of UTC, negative mean east
    const now = new Date();
    // Adjust for user's timezone to get their "local" current time
    const userLocalTime = new Date(now.getTime() - tzOffset * 60 * 1000);
    // Get start and end of day in user's timezone, then convert to UTC for comparison
    const startOfDayLocal = new Date(userLocalTime.getFullYear(), userLocalTime.getMonth(), userLocalTime.getDate());
    const endOfDayLocal = new Date(userLocalTime.getFullYear(), userLocalTime.getMonth(), userLocalTime.getDate() + 1);
    // Convert back to UTC for database comparison
    const startOfDay = new Date(startOfDayLocal.getTime() + tzOffset * 60 * 1000);
    const endOfDay = new Date(endOfDayLocal.getTime() + tzOffset * 60 * 1000);

    // Get all friends
    const friendsList = await this.getFriendships(userId);
    const friendIds = friendsList.map(f => f.friend.id);

    // Get groups the user belongs to
    const userGroups = await db.select({ groupId: friendGroupMembers.groupId })
      .from(friendGroupMembers)
      .where(eq(friendGroupMembers.friendId, userId));
    const userGroupIds = userGroups.map(g => g.groupId);

    // Get all calendar entries from friends for today
    let friendEntries: CalendarEntry[] = [];
    if (friendIds.length > 0) {
      friendEntries = await db.select()
        .from(calendarEntries)
        .where(inArray(calendarEntries.userId, friendIds));
    }

    // Filter to today's entries
    friendEntries = friendEntries.filter(e => {
      const entryStart = new Date(e.startTime);
      return entryStart >= startOfDay && entryStart < endOfDay;
    });

    // Filter visible entries - include events AND available slots
    const visibleEntries = friendEntries.filter(e => {
      // Include available slots and events (not unavailable which is private)
      if (e.type === 'unavailable') return false;
      if (e.visibility === 'only_me') return false;
      if (e.visibility === 'all_friends') return true;
      if (e.visibility === 'specific_friends' && e.visibleToFriendIds?.includes(userId)) return true;
      if (e.visibility === 'specific_group' && e.visibleToGroupId && userGroupIds.includes(e.visibleToGroupId)) return true;
      return false;
    });

    // Get user's own entries for today (events AND available slots)
    let ownEntries = await db.select()
      .from(calendarEntries)
      .where(eq(calendarEntries.userId, userId));
    
    ownEntries = ownEntries.filter(e => {
      // Include events and available slots (not unavailable for today view)
      if (e.type === 'unavailable') return false;
      const entryStart = new Date(e.startTime);
      return entryStart >= startOfDay && entryStart < endOfDay;
    });

    // Get events user is attending
    const userAttendances = await db.select()
      .from(eventAttendees)
      .where(eq(eventAttendees.userId, userId));
    
    const attendingEntryIds = userAttendances
      .filter(a => a.status === 'going' || a.status === 'maybe')
      .map(a => a.entryId);

    // Combine all entries
    const allEntryIds = new Set<number>();
    const allEntries: CalendarEntry[] = [];
    
    // Add own entries
    for (const entry of ownEntries) {
      if (!allEntryIds.has(entry.id)) {
        allEntryIds.add(entry.id);
        allEntries.push(entry);
      }
    }
    
    // Add visible friend entries
    for (const entry of visibleEntries) {
      if (!allEntryIds.has(entry.id)) {
        allEntryIds.add(entry.id);
        allEntries.push(entry);
      }
    }

    // Add events the user is attending (that might be from today)
    if (attendingEntryIds.length > 0) {
      const attendingEntries = await db.select()
        .from(calendarEntries)
        .where(inArray(calendarEntries.id, attendingEntryIds));
      
      for (const entry of attendingEntries) {
        const entryStart = new Date(entry.startTime);
        if (entryStart >= startOfDay && entryStart < endOfDay && !allEntryIds.has(entry.id)) {
          allEntryIds.add(entry.id);
          allEntries.push(entry);
        }
      }
    }

    // Add events guests validly shared with the user (may come from non-friends
    // or events whose visibility settings wouldn't otherwise include the user)
    const sharedEntryIds = await this.getValidShareEntryIdsForViewer(userId);
    const newSharedIds = sharedEntryIds.filter(id => !allEntryIds.has(id));
    if (newSharedIds.length > 0) {
      const sharedEntries = await db.select()
        .from(calendarEntries)
        .where(inArray(calendarEntries.id, newSharedIds));
      for (const entry of sharedEntries) {
        if (entry.type !== 'event' || entry.userId === userId) continue;
        const entryStart = new Date(entry.startTime);
        if (entryStart >= startOfDay && entryStart < endOfDay) {
          allEntryIds.add(entry.id);
          allEntries.push(entry);
        }
      }
    }

    // Get full entry responses
    const responses = await Promise.all(allEntries.map(async (entry) => {
      const host = await this.getUser(entry.userId);
      const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
        const user = await this.getUser(att.userId);
        return { ...att, user: user! };
      }));
      const viewerAttendance = attendees.find(a => a.userId === userId);
      const isHost = entry.userId === userId;
      return { 
        ...entry, 
        host: host!, 
        attendees: attendeesWithUsers, 
        isAttendee: !!viewerAttendance,
        isHost,
        isMasked: false 
      };
    }));
    return this.enrichAudienceCounts(responses);
  }

  async getUpcomingFriendsEvents(userId: string, startDate: Date, endDate: Date): Promise<CalendarEntryResponse[]> {
    // Get all friends
    const friendsList = await this.getFriendships(userId);
    const friendIds = friendsList.map(f => f.friend.id);

    // Get groups the user belongs to
    const userGroups = await db.select({ groupId: friendGroupMembers.groupId })
      .from(friendGroupMembers)
      .where(eq(friendGroupMembers.friendId, userId));
    const userGroupIds = userGroups.map(g => g.groupId);

    // Get events user is attending (to include them even if visibility doesn't match)
    const userAttendances = await db.select()
      .from(eventAttendees)
      .where(eq(eventAttendees.userId, userId));
    const attendingEntryIds = userAttendances.map(a => a.entryId);

    // Get all calendar entries from friends within date range
    let friendEntries = friendIds.length > 0
      ? await db.select()
          .from(calendarEntries)
          .where(inArray(calendarEntries.userId, friendIds))
      : [];

    // Filter to date range
    friendEntries = friendEntries.filter(e => {
      const entryStart = new Date(e.startTime);
      const entryEnd = new Date(e.endTime);
      // Event overlaps with our date range
      return entryEnd >= startDate && entryStart <= endDate;
    });

    // Filter visible entries
    const visibleEntries = friendEntries.filter(e => {
      // Private events are never visible to others
      if (e.visibility === 'only_me') return false;
      // If user is attending this event, always show it
      if (attendingEntryIds.includes(e.id)) return true;
      // Only show events (not available/unavailable slots in this context)
      if (e.type !== 'event') return false;
      if (e.visibility === 'all_friends') return true;
      if (e.visibility === 'specific_friends' && e.visibleToFriendIds?.includes(userId)) return true;
      if (e.visibility === 'specific_group' && e.visibleToGroupId && userGroupIds.includes(e.visibleToGroupId)) return true;
      return false;
    });

    // Include events guests validly shared with the user (may come from
    // non-friends or events with restrictive visibility settings)
    const includedIds = new Set(visibleEntries.map(e => e.id));
    const sharedEntryIds = (await this.getValidShareEntryIdsForViewer(userId))
      .filter(id => !includedIds.has(id));
    if (sharedEntryIds.length > 0) {
      const sharedEntries = await db.select()
        .from(calendarEntries)
        .where(inArray(calendarEntries.id, sharedEntryIds));
      for (const entry of sharedEntries) {
        if (entry.type !== 'event' || entry.userId === userId) continue;
        const entryStart = new Date(entry.startTime);
        const entryEnd = new Date(entry.endTime);
        if (entryEnd >= startDate && entryStart <= endDate) {
          visibleEntries.push(entry);
        }
      }
    }

    // Get full entry responses
    const responses = await Promise.all(visibleEntries.map(async (entry) => {
      const host = await this.getUser(entry.userId);
      const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
        const user = await this.getUser(att.userId);
        return { ...att, user: user! };
      }));
      const viewerAttendance = attendees.find(a => a.userId === userId);
      return { 
        ...entry, 
        host: host!, 
        attendees: attendeesWithUsers, 
        isAttendee: !!viewerAttendance,
        viewerAttendanceStatus: viewerAttendance?.status as "going" | "maybe" | "invited" | "requested" | null || null,
        isMasked: false 
      };
    }));
    return this.enrichAudienceCounts(responses);
  }

  // --- Event Change Notifications ---
  async createEventChangeNotifications(
    entryId: number, 
    attendeeUserIds: string[], 
    changeType: "time_changed" | "cancelled", 
    oldStart: Date, 
    oldEnd: Date, 
    newStart: Date, 
    newEnd: Date
  ): Promise<void> {
    for (const userId of attendeeUserIds) {
      await db.insert(eventChangeNotifications).values({
        entryId,
        userId,
        changeType,
        oldStartTime: oldStart,
        oldEndTime: oldEnd,
        newStartTime: newStart,
        newEndTime: newEnd,
      });
    }
  }

  async getEventChangeNotifications(userId: string): Promise<EventChangeNotificationResponse[]> {
    // Return all notifications (read and unread) - UI will style them differently
    const notifications = await db.select()
      .from(eventChangeNotifications)
      .where(eq(eventChangeNotifications.userId, userId))
      .orderBy(desc(eventChangeNotifications.createdAt));
    
    return Promise.all(notifications.map(async (notif) => {
      const entry = await db.select().from(calendarEntries).where(eq(calendarEntries.id, notif.entryId)).then(r => r[0]);
      const host = await this.getUser(entry?.userId || "");
      return {
        ...notif,
        event: entry!,
        host: host!
      };
    }));
  }

  async markEventChangeNotificationRead(id: number): Promise<void> {
    await db.update(eventChangeNotifications)
      .set({ isRead: true })
      .where(eq(eventChangeNotifications.id, id));
  }

  // --- Availability Knocks ---
  async createAvailabilityKnock(requesterId: string, receiverId: string): Promise<AvailabilityKnockResponse> {
    const [knock] = await db.insert(availabilityKnocks)
      .values({ requesterId, receiverId })
      .returning();
    const requester = await this.getUser(requesterId);
    return { ...knock, requester: requester! };
  }

  async getAvailabilityKnocks(userId: string): Promise<AvailabilityKnockResponse[]> {
    // Return all knocks (read and unread) - UI will style them differently
    const knocks = await db.select()
      .from(availabilityKnocks)
      .where(eq(availabilityKnocks.receiverId, userId))
      .orderBy(desc(availabilityKnocks.createdAt));
    
    return Promise.all(knocks.map(async (knock) => {
      const requester = await this.getUser(knock.requesterId);
      return { ...knock, requester: requester! };
    }));
  }

  async markAvailabilityKnockRead(id: number): Promise<void> {
    await db.update(availabilityKnocks)
      .set({ isRead: true })
      .where(eq(availabilityKnocks.id, id));
  }

  async getRecentKnockToFriend(requesterId: string, receiverId: string): Promise<AvailabilityKnock | null> {
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    
    const recentKnock = await db.select()
      .from(availabilityKnocks)
      .where(
        and(
          eq(availabilityKnocks.requesterId, requesterId),
          eq(availabilityKnocks.receiverId, receiverId),
          gte(availabilityKnocks.createdAt, oneWeekAgo)
        )
      )
      .limit(1);
    
    return recentKnock.length > 0 ? recentKnock[0] : null;
  }

  async createEventJoinNotification(entryId: number, hostId: string, joinerId: string, joinerStatus: "going" | "maybe"): Promise<EventJoinNotificationResponse> {
    const [notification] = await db.insert(eventJoinNotifications)
      .values({ entryId, hostId, joinerId, joinerStatus })
      .returning();
    
    const event = await db.select().from(calendarEntries).where(eq(calendarEntries.id, entryId)).then(r => r[0]);
    const joiner = await this.getUser(joinerId);
    return { ...notification, event: event!, joiner: joiner! };
  }

  async getEventJoinNotifications(userId: string): Promise<EventJoinNotificationResponse[]> {
    // Return all notifications (read and unread) - UI will style them differently
    const notifications = await db.select()
      .from(eventJoinNotifications)
      .where(eq(eventJoinNotifications.hostId, userId))
      .orderBy(desc(eventJoinNotifications.createdAt));
    
    return Promise.all(notifications.map(async (notif) => {
      const event = await db.select().from(calendarEntries).where(eq(calendarEntries.id, notif.entryId)).then(r => r[0]);
      const joiner = await this.getUser(notif.joinerId);
      return { ...notif, event: event!, joiner: joiner! };
    }));
  }

  async markEventJoinNotificationRead(id: number): Promise<void> {
    await db.update(eventJoinNotifications)
      .set({ isRead: true })
      .where(eq(eventJoinNotifications.id, id));
  }

  async createSafetyReport(reporterId: string, data: InsertSafetyReport): Promise<SafetyReport> {
    const [report] = await db.insert(safetyReports)
      .values({ ...data, reporterId })
      .returning();
    return report;
  }

  // Creates notifications only for recipients who don't already have one for
  // this entry+sharer, so re-sharing doesn't spam. Returns the recipient ids
  // that were actually notified.
  async createEventShareNotifications(entryId: number, sharerId: string, recipientIds: string[]): Promise<string[]> {
    if (recipientIds.length === 0) return [];
    const existing = await db.select({ recipientId: eventShareNotifications.recipientId })
      .from(eventShareNotifications)
      .where(
        and(
          eq(eventShareNotifications.entryId, entryId),
          eq(eventShareNotifications.sharerId, sharerId),
          inArray(eventShareNotifications.recipientId, recipientIds)
        )
      );
    const alreadyNotified = new Set(existing.map(e => e.recipientId));
    const newRecipients = recipientIds.filter(rid => !alreadyNotified.has(rid) && rid !== sharerId);
    if (newRecipients.length === 0) return [];
    await db.insert(eventShareNotifications)
      .values(newRecipients.map(recipientId => ({ entryId, sharerId, recipientId })));
    return newRecipients;
  }

  async getEventShareNotifications(userId: string): Promise<EventShareNotificationResponse[]> {
    const notifications = await db.select()
      .from(eventShareNotifications)
      .where(eq(eventShareNotifications.recipientId, userId))
      .orderBy(desc(eventShareNotifications.createdAt));

    const results = await Promise.all(notifications.map(async (notif) => {
      const event = await db.select().from(calendarEntries).where(eq(calendarEntries.id, notif.entryId)).then(r => r[0]);
      const sharer = await this.getUser(notif.sharerId);
      if (!event || !sharer) return null;
      return { ...notif, event, sharer };
    }));
    // Only surface shares for upcoming events that still exist
    const now = new Date();
    return results.filter((r): r is EventShareNotificationResponse => r !== null && new Date(r.event.endTime) >= now);
  }

  async markEventShareNotificationRead(id: number, userId: string): Promise<void> {
    await db.update(eventShareNotifications)
      .set({ isRead: true })
      .where(and(
        eq(eventShareNotifications.id, id),
        eq(eventShareNotifications.recipientId, userId)
      ));
  }

  async deleteEventShareNotification(id: number, userId: string): Promise<boolean> {
    const result = await db.delete(eventShareNotifications)
      .where(
        and(
          eq(eventShareNotifications.id, id),
          eq(eventShareNotifications.recipientId, userId)
        )
      )
      .returning({ id: eventShareNotifications.id });
    return result.length > 0;
  }

  async createEventCommentNotifications(entryId: number, messageId: number, commenterId: string, recipientIds: string[]): Promise<void> {
    const recipients = recipientIds.filter(rid => rid !== commenterId);
    if (recipients.length === 0) return;
    await db.insert(eventCommentNotifications)
      .values(recipients.map(recipientId => ({ entryId, messageId, commenterId, recipientId })));
  }

  async getEventCommentNotifications(userId: string): Promise<EventCommentNotificationResponse[]> {
    const notifications = await db.select()
      .from(eventCommentNotifications)
      .where(eq(eventCommentNotifications.recipientId, userId))
      .orderBy(desc(eventCommentNotifications.createdAt));

    const results = await Promise.all(notifications.map(async (notif) => {
      const event = await db.select().from(calendarEntries).where(eq(calendarEntries.id, notif.entryId)).then(r => r[0]);
      const commenter = await this.getUser(notif.commenterId);
      if (!event || !commenter) return null;
      const message = notif.messageId
        ? await db.select().from(eventMessages).where(eq(eventMessages.id, notif.messageId)).then(r => r[0] ?? null)
        : null;
      return { ...notif, event, commenter, message };
    }));
    return results.filter((r): r is NonNullable<typeof results[number]> => r !== null);
  }

  async markEventCommentNotificationRead(id: number, userId: string): Promise<void> {
    await db.update(eventCommentNotifications)
      .set({ isRead: true })
      .where(and(
        eq(eventCommentNotifications.id, id),
        eq(eventCommentNotifications.recipientId, userId)
      ));
  }

  async deleteEventCommentNotification(id: number, userId: string): Promise<boolean> {
    const result = await db.delete(eventCommentNotifications)
      .where(
        and(
          eq(eventCommentNotifications.id, id),
          eq(eventCommentNotifications.recipientId, userId)
        )
      )
      .returning({ id: eventCommentNotifications.id });
    return result.length > 0;
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    // Mark all event comment notifications as read
    await db.update(eventCommentNotifications)
      .set({ isRead: true })
      .where(eq(eventCommentNotifications.recipientId, userId));

    // Mark all event share notifications as read
    await db.update(eventShareNotifications)
      .set({ isRead: true })
      .where(eq(eventShareNotifications.recipientId, userId));

    // Mark all event join notifications as read
    await db.update(eventJoinNotifications)
      .set({ isRead: true })
      .where(eq(eventJoinNotifications.hostId, userId));
    
    // Mark all event change notifications as read
    await db.update(eventChangeNotifications)
      .set({ isRead: true })
      .where(eq(eventChangeNotifications.userId, userId));
    
    // Mark all availability knocks as read
    await db.update(availabilityKnocks)
      .set({ isRead: true })
      .where(eq(availabilityKnocks.receiverId, userId));
    
    // Mark accepted hangout requests as notified
    await db.update(hangoutRequests)
      .set({ requesterNotified: true })
      .where(
        and(
          eq(hangoutRequests.requesterId, userId),
          eq(hangoutRequests.status, 'accepted'),
          eq(hangoutRequests.requesterNotified, false)
        )
      );

    // Mark accepted friend requests as acknowledged by the requester
    await db.update(friendships)
      .set({ requesterNotified: true })
      .where(
        and(
          eq(friendships.requesterId, userId),
          eq(friendships.status, 'accepted'),
          eq(friendships.requesterNotified, false)
        )
      );
  }

  async deleteEventJoinNotification(id: number, userId: string): Promise<boolean> {
    const result = await db.delete(eventJoinNotifications)
      .where(
        and(
          eq(eventJoinNotifications.id, id),
          eq(eventJoinNotifications.hostId, userId)
        )
      )
      .returning({ id: eventJoinNotifications.id });
    return result.length > 0;
  }

  async deleteEventChangeNotification(id: number, userId: string): Promise<boolean> {
    const result = await db.delete(eventChangeNotifications)
      .where(
        and(
          eq(eventChangeNotifications.id, id),
          eq(eventChangeNotifications.userId, userId)
        )
      )
      .returning({ id: eventChangeNotifications.id });
    return result.length > 0;
  }

  async deleteAvailabilityKnock(id: number, userId: string): Promise<boolean> {
    const result = await db.delete(availabilityKnocks)
      .where(
        and(
          eq(availabilityKnocks.id, id),
          eq(availabilityKnocks.receiverId, userId)
        )
      )
      .returning({ id: availabilityKnocks.id });
    return result.length > 0;
  }

  // --- Event Itinerary ---
  async getItineraryItems(entryId: number): Promise<EventItineraryItemResponse[]> {
    const items = await db.select()
      .from(eventItineraryItems)
      .where(eq(eventItineraryItems.entryId, entryId))
      .orderBy(eventItineraryItems.sortOrder);
    
    const results = await Promise.all(items.map(async (item) => {
      const creator = await authStorage.getUser(item.createdBy);
      if (!creator) throw new Error(`User not found: ${item.createdBy}`);
      return { ...item, creator };
    }));
    
    return results;
  }

  async createItineraryItem(entryId: number, createdBy: string, data: InsertEventItineraryItem): Promise<EventItineraryItemResponse> {
    // Get max sort order for this entry
    const existingItems = await db.select({ sortOrder: eventItineraryItems.sortOrder })
      .from(eventItineraryItems)
      .where(eq(eventItineraryItems.entryId, entryId))
      .orderBy(desc(eventItineraryItems.sortOrder))
      .limit(1);
    
    const nextSortOrder = existingItems.length > 0 ? (existingItems[0].sortOrder + 1) : 0;
    
    const [item] = await db.insert(eventItineraryItems)
      .values({
        ...data,
        entryId,
        createdBy,
        sortOrder: nextSortOrder,
      })
      .returning();
    
    const creator = await authStorage.getUser(createdBy);
    if (!creator) throw new Error(`User not found: ${createdBy}`);
    
    return { ...item, creator };
  }

  async getItineraryItem(id: number): Promise<EventItineraryItemResponse | undefined> {
    const [item] = await db.select()
      .from(eventItineraryItems)
      .where(eq(eventItineraryItems.id, id))
      .limit(1);
    
    if (!item) return undefined;
    
    const creator = await authStorage.getUser(item.createdBy);
    if (!creator) throw new Error(`User not found: ${item.createdBy}`);
    
    return { ...item, creator };
  }

  async updateItineraryItem(id: number, entryId: number, updates: Partial<EventItineraryItem>): Promise<EventItineraryItemResponse | undefined> {
    const [item] = await db.update(eventItineraryItems)
      .set(updates)
      .where(
        and(
          eq(eventItineraryItems.id, id),
          eq(eventItineraryItems.entryId, entryId)
        )
      )
      .returning();
    
    if (!item) return undefined;
    
    const creator = await authStorage.getUser(item.createdBy);
    if (!creator) throw new Error(`User not found: ${item.createdBy}`);
    
    return { ...item, creator };
  }

  async deleteItineraryItem(id: number, entryId: number): Promise<boolean> {
    const result = await db.delete(eventItineraryItems)
      .where(
        and(
          eq(eventItineraryItems.id, id),
          eq(eventItineraryItems.entryId, entryId)
        )
      )
      .returning({ id: eventItineraryItems.id });
    return result.length > 0;
  }

  // --- Push Subscriptions ---
  async savePushSubscription(userId: string, endpoint: string, p256dh: string, auth: string): Promise<PushSubscription> {
    // First, try to delete any existing subscription with this endpoint
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
    
    // Insert new subscription
    const [subscription] = await db.insert(pushSubscriptions)
      .values({ userId, endpoint, p256dh, auth })
      .returning();
    return subscription;
  }

  async updateUserTzOffset(userId: string, tzOffsetMinutes: number): Promise<void> {
    await db.update(users).set({ tzOffsetMinutes }).where(eq(users.id, userId));
  }

  async getPushUsersWithTz(): Promise<{ userId: string; tzOffsetMinutes: number; reminderMinutesOfDay: number }[]> {
    const rows = await db.selectDistinct({
      userId: pushSubscriptions.userId,
      tzOffsetMinutes: users.tzOffsetMinutes,
      reminderMinutesOfDay: users.reminderMinutesOfDay,
    })
      .from(pushSubscriptions)
      .innerJoin(users, eq(pushSubscriptions.userId, users.id))
      .where(eq(users.remindersEnabled, true));
    return rows.filter((r): r is { userId: string; tzOffsetMinutes: number; reminderMinutesOfDay: number } => r.tzOffsetMinutes !== null);
  }

  async getEventsUserAttendsInRange(userId: string, startUtc: Date, endUtc: Date): Promise<{ id: number; title: string; startTime: Date }[]> {
    // Events the user hosts
    const hosted = await db.select({ id: calendarEntries.id, title: calendarEntries.title, startTime: calendarEntries.startTime })
      .from(calendarEntries)
      .where(and(
        eq(calendarEntries.userId, userId),
        eq(calendarEntries.type, 'event'),
        gte(calendarEntries.startTime, startUtc),
        lt(calendarEntries.startTime, endUtc)
      ));
    // Events the user is going to / maybe attending
    const attending = await db.select({ id: calendarEntries.id, title: calendarEntries.title, startTime: calendarEntries.startTime })
      .from(eventAttendees)
      .innerJoin(calendarEntries, eq(eventAttendees.entryId, calendarEntries.id))
      .where(and(
        eq(eventAttendees.userId, userId),
        or(eq(eventAttendees.status, 'going'), eq(eventAttendees.status, 'maybe')),
        eq(calendarEntries.type, 'event'),
        gte(calendarEntries.startTime, startUtc),
        lt(calendarEntries.startTime, endUtc)
      ));
    const seen = new Set<number>();
    return [...hosted, ...attending].filter(e => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  }

  async tryRecordEventReminder(entryId: number, userId: string): Promise<boolean> {
    const inserted = await db.insert(eventReminders)
      .values({ entryId, userId })
      .onConflictDoNothing()
      .returning();
    return inserted.length > 0;
  }

  async getPushSubscriptions(userId: string): Promise<PushSubscription[]> {
    return db.select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));
  }

  async deletePushSubscription(endpoint: string): Promise<boolean> {
    const result = await db.delete(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint))
      .returning({ id: pushSubscriptions.id });
    return result.length > 0;
  }

  async getAllPushSubscriptionsForUsers(userIds: string[]): Promise<PushSubscription[]> {
    if (userIds.length === 0) return [];
    return db.select()
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, userIds));
  }

  // --- Event Messages ---
  async getEventMessages(entryId: number): Promise<EventMessageResponse[]> {
    const rows = await db.select({
      message: eventMessages,
      sender: users,
    })
      .from(eventMessages)
      .leftJoin(users, eq(eventMessages.hostId, users.id))
      .where(eq(eventMessages.entryId, entryId))
      .orderBy(eventMessages.createdAt);
    return rows.map(({ message, sender }) => ({
      ...message,
      sender: sender
        ? { id: sender.id, username: sender.username, firstName: sender.firstName, lastName: sender.lastName, email: sender.email }
        : null,
    }));
  }

  async createEventMessage(entryId: number, hostId: string, content: string): Promise<EventMessage> {
    const [msg] = await db.insert(eventMessages)
      .values({ entryId, hostId, content })
      .returning();
    return msg;
  }

  async updateEventMessage(id: number, entryId: number, content: string): Promise<EventMessage | undefined> {
    const [msg] = await db.update(eventMessages)
      .set({ content, updatedAt: new Date() })
      .where(and(eq(eventMessages.id, id), eq(eventMessages.entryId, entryId)))
      .returning();
    return msg;
  }

  async deleteEventMessage(id: number, entryId: number): Promise<boolean> {
    const result = await db.delete(eventMessages)
      .where(and(eq(eventMessages.id, id), eq(eventMessages.entryId, entryId)))
      .returning({ id: eventMessages.id });
    return result.length > 0;
  }

  // --- Friend Recommendations ---
  async createRecommendations(recommenderId: string, friendIds: string[]): Promise<void> {
    const rows: { recommenderId: string; recommendedUserId: string; recommendedToId: string }[] = [];
    // Create every unique pair bidirectionally
    for (let i = 0; i < friendIds.length; i++) {
      for (let j = i + 1; j < friendIds.length; j++) {
        const a = friendIds[i];
        const b = friendIds[j];
        rows.push({ recommenderId, recommendedUserId: b, recommendedToId: a }); // a sees b
        rows.push({ recommenderId, recommendedUserId: a, recommendedToId: b }); // b sees a
      }
    }
    if (rows.length === 0) return;
    // Deduplicate — skip any pair that already has a row from this recommender
    const existingPairs = await db.select()
      .from(friendRecommendations)
      .where(eq(friendRecommendations.recommenderId, recommenderId));
    const deduplicated = rows.filter(r => !existingPairs.some(
      e => e.recommendedUserId === r.recommendedUserId && e.recommendedToId === r.recommendedToId
    ));
    if (deduplicated.length > 0) {
      await db.insert(friendRecommendations).values(deduplicated);
    }
  }

  async getPendingRecommendations(userId: string): Promise<FriendRecommendationResponse[]> {
    const recs = await db.select()
      .from(friendRecommendations)
      .where(and(
        eq(friendRecommendations.recommendedToId, userId),
        eq(friendRecommendations.status, 'pending')
      ));
    // Filter out users who are already friends
    const myFriendships = await db.select()
      .from(friendships)
      .where(and(
        or(eq(friendships.requesterId, userId), eq(friendships.receiverId, userId)),
      ));
    const myFriendIds = new Set(myFriendships.map(f => f.requesterId === userId ? f.receiverId : f.requesterId));
    const filtered = recs.filter(r => !myFriendIds.has(r.recommendedUserId) && r.recommendedUserId !== userId);
    return Promise.all(filtered.map(async (r) => {
      const recommender = await authStorage.getUser(r.recommenderId);
      const recommendedUser = await authStorage.getUser(r.recommendedUserId);
      return { ...r, recommender: recommender!, recommendedUser: recommendedUser! };
    }));
  }

  async respondToRecommendation(id: number, userId: string, action: 'accept' | 'decline'): Promise<void> {
    await db.update(friendRecommendations)
      .set({ status: action === 'accept' ? 'accepted' : 'declined' })
      .where(and(eq(friendRecommendations.id, id), eq(friendRecommendations.recommendedToId, userId)));
  }

  async deleteAccount(userId: string): Promise<void> {
    const ownedEntries = await db.select({ id: calendarEntries.id })
      .from(calendarEntries)
      .where(eq(calendarEntries.userId, userId));
    const ownedEntryIds = ownedEntries.map(e => e.id);

    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
    await db.delete(availabilityKnocks).where(
      or(eq(availabilityKnocks.requesterId, userId), eq(availabilityKnocks.receiverId, userId))
    );
    await db.delete(eventJoinNotifications).where(
      or(eq(eventJoinNotifications.hostId, userId), eq(eventJoinNotifications.joinerId, userId))
    );
    await db.delete(eventChangeNotifications).where(eq(eventChangeNotifications.userId, userId));
    await db.delete(eventShareNotifications).where(
      or(eq(eventShareNotifications.sharerId, userId), eq(eventShareNotifications.recipientId, userId))
    );
    await db.delete(eventCommentNotifications).where(
      or(eq(eventCommentNotifications.commenterId, userId), eq(eventCommentNotifications.recipientId, userId))
    );
    await db.delete(friendRecommendations).where(
      or(
        eq(friendRecommendations.recommenderId, userId),
        eq(friendRecommendations.recommendedUserId, userId),
        eq(friendRecommendations.recommendedToId, userId)
      )
    );

    if (ownedEntryIds.length > 0) {
      await db.delete(eventJoinNotifications).where(inArray(eventJoinNotifications.entryId, ownedEntryIds));
      await db.delete(eventChangeNotifications).where(inArray(eventChangeNotifications.entryId, ownedEntryIds));
      await db.delete(eventItineraryItems).where(inArray(eventItineraryItems.entryId, ownedEntryIds));
      await db.delete(eventMessages).where(inArray(eventMessages.entryId, ownedEntryIds));
      await db.delete(eventAttendees).where(inArray(eventAttendees.entryId, ownedEntryIds));
      await db.delete(eventShares).where(inArray(eventShares.entryId, ownedEntryIds));
    }
    await db.delete(eventShares).where(eq(eventShares.sharedByUserId, userId));
    await db.delete(eventItineraryItems).where(eq(eventItineraryItems.createdBy, userId));
    await db.delete(eventMessages).where(eq(eventMessages.hostId, userId));
    await db.delete(eventAttendees).where(eq(eventAttendees.userId, userId));
    await db.delete(hangoutRequests).where(eq(hangoutRequests.requesterId, userId));

    const userGroups = await db.select({ id: friendGroups.id })
      .from(friendGroups)
      .where(eq(friendGroups.userId, userId));
    const userGroupIds = userGroups.map(g => g.id);
    await db.delete(friendGroupMembers).where(eq(friendGroupMembers.friendId, userId));
    if (userGroupIds.length > 0) {
      await db.delete(friendGroupMembers).where(inArray(friendGroupMembers.groupId, userGroupIds));
      await db.delete(friendGroups).where(eq(friendGroups.userId, userId));
    }

    await db.delete(friendships).where(
      or(eq(friendships.requesterId, userId), eq(friendships.receiverId, userId))
    );
    await db.delete(calendarEntries).where(eq(calendarEntries.userId, userId));
    await db.delete(users).where(eq(users.id, userId));
  }
}

export const storage = new DatabaseStorage();
