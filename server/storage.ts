import { db } from "./db";
import { 
  users, friendships, calendarEntries, eventAttendees, friendGroups, friendGroupMembers, hangoutRequests,
  type User, type Friendship, type CalendarEntry, type EventAttendee, type FriendGroup, type HangoutRequest,
  type CreateFriendRequest, type CreateCalendarEntryRequest, type UpdateCalendarEntryRequest,
  type CalendarEntryResponse, type FriendGroupResponse, type HangoutRequestResponse, type InsertHangoutRequest
} from "@shared/schema";
import { eq, or, and, ne, desc, inArray } from "drizzle-orm";
import { authStorage } from "./replit_integrations/auth/storage";

export interface IStorage {
  // Friendships
  getFriendships(userId: string): Promise<(Friendship & { friend: User })[]>;
  getPendingFriendRequests(userId: string): Promise<(Friendship & { friend: User })[]>;
  createFriendRequest(requesterId: string, receiverId: string): Promise<Friendship>;
  updateFriendshipStatus(id: number, status: "accepted" | "rejected"): Promise<Friendship | undefined>;
  deleteFriendship(id: number): Promise<void>;
  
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
  updateUserProfile(userId: string, updates: { firstName?: string; lastName?: string; profileImageUrl?: string }): Promise<User | undefined>;

  // Calendar
  getCalendarEntries(userId: string, viewerId: string, start?: Date, end?: Date): Promise<CalendarEntryResponse[]>;
  createCalendarEntry(entry: CreateCalendarEntryRequest & { userId: string }): Promise<CalendarEntryResponse>;
  updateCalendarEntry(id: number, updates: UpdateCalendarEntryRequest): Promise<CalendarEntryResponse | undefined>;
  deleteCalendarEntry(id: number): Promise<void>;
  getCalendarEntry(id: number): Promise<CalendarEntryResponse | undefined>;
  
  // Attendees/Invites
  joinEvent(entryId: number, userId: string, status: "going" | "maybe" | "invited"): Promise<EventAttendee>;
  leaveEvent(entryId: number, userId: string): Promise<void>;
  inviteToEvent(entryId: number, friendId: string): Promise<EventAttendee>;
  
  // Hangout Requests
  getHangoutRequests(userId: string): Promise<HangoutRequestResponse[]>;
  createHangoutRequest(data: InsertHangoutRequest): Promise<HangoutRequestResponse>;
  updateHangoutRequestStatus(id: number, status: "accepted" | "declined", resultingEventId?: number): Promise<HangoutRequest | undefined>;
  getHangoutRequest(id: number): Promise<HangoutRequestResponse | undefined>;
}

export class DatabaseStorage implements IStorage {
  // --- Friendships ---
  async getFriendships(userId: string): Promise<(Friendship & { friend: User })[]> {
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
      return { ...f, friend };
    }));
    
    return results;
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
      .set({ status })
      .where(eq(friendships.id, id))
      .returning();
    return updated;
  }

  async deleteFriendship(id: number): Promise<void> {
    await db.delete(friendships).where(eq(friendships.id, id));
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
      (u.firstName?.toLowerCase().includes(query.toLowerCase()) || 
       u.lastName?.toLowerCase().includes(query.toLowerCase()) ||
       u.email?.toLowerCase().includes(query.toLowerCase()))
    );
  }

  async getUser(id: string): Promise<User | undefined> {
    return authStorage.getUser(id);
  }

  async updateUserProfile(userId: string, updates: { firstName?: string; lastName?: string; profileImageUrl?: string }): Promise<User | undefined> {
    const [updated] = await db.update(users)
      .set({ 
        ...updates, 
        updatedAt: new Date() 
      })
      .where(eq(users.id, userId))
      .returning();
    return updated;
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

      entries = entries.filter(e => {
        if (e.visibility === 'all_friends') return true;
        if (e.visibility === 'specific_group' && e.visibleToGroupId && viewerGroupIds.includes(e.visibleToGroupId)) return true;
        if (e.visibility === 'specific_friends' && e.visibleToFriendIds && e.visibleToFriendIds.includes(viewerId)) return true;
        return false;
      });
    }

    const host = await this.getUser(userId);
    return Promise.all(entries.map(async (entry) => {
      const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
        const user = await this.getUser(att.userId);
        return { ...att, user: user! };
      }));
      
      // Check if viewer is host, attendee, or invited
      const isHost = userId === viewerId;
      const viewerAttendance = attendees.find(a => a.userId === viewerId);
      const isAttendee = !!viewerAttendance;
      
      // Check if event has confirmed attendees (going or maybe)
      const hasConfirmedAttendees = attendees.some(a => a.status === 'going' || a.status === 'maybe');
      
      // Mask event details if: viewer is not host/attendee AND event has confirmed attendees
      const shouldMask = !isHost && !isAttendee && hasConfirmedAttendees && entry.type === 'event';
      
      if (shouldMask) {
        // Return masked version - show as "Busy" without details
        return { 
          ...entry, 
          title: "Busy",
          description: null,
          location: null,
          host: host!, 
          attendees: [], // Hide attendee list from non-attendees
          isAttendee: false,
          isMasked: true
        };
      }
      
      return { ...entry, host: host!, attendees: attendeesWithUsers, isAttendee, isMasked: false };
    }));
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
    return { ...entry, host: host!, attendees: attendeesWithUsers };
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
    await db.delete(eventAttendees).where(eq(eventAttendees.entryId, id));
    await db.delete(calendarEntries).where(eq(calendarEntries.id, id));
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

  async leaveEvent(entryId: number, userId: string): Promise<void> {
    await db.delete(eventAttendees).where(and(eq(eventAttendees.entryId, entryId), eq(eventAttendees.userId, userId)));
  }

  async inviteToEvent(entryId: number, friendId: string): Promise<EventAttendee> {
    return await this.joinEvent(entryId, friendId, "invited");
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
      const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, req.availableSlotId)).limit(1);
      return { ...req, requester: requester!, availableSlot: slot[0] };
    }));
  }

  async createHangoutRequest(data: InsertHangoutRequest): Promise<HangoutRequestResponse> {
    const [request] = await db.insert(hangoutRequests).values(data).returning();
    const requester = await this.getUser(request.requesterId);
    const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, request.availableSlotId)).limit(1);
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
    const slot = await db.select().from(calendarEntries).where(eq(calendarEntries.id, request.availableSlotId)).limit(1);
    return { ...request, requester: requester!, availableSlot: slot[0] };
  }
}

export const storage = new DatabaseStorage();
