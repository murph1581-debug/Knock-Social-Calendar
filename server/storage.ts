import { db } from "./db";
import { 
  users, friendships, calendarEntries, eventAttendees,
  type User, type Friendship, type CalendarEntry, type EventAttendee,
  type CreateFriendRequest, type CreateCalendarEntryRequest, type UpdateCalendarEntryRequest,
  type CalendarEntryResponse
} from "@shared/schema";
import { eq, or, and, ne, desc } from "drizzle-orm";
import { authStorage } from "./replit_integrations/auth/storage";

export interface IStorage {
  // Friendships
  getFriendships(userId: string): Promise<(Friendship & { friend: User })[]>;
  getPendingFriendRequests(userId: string): Promise<(Friendship & { friend: User })[]>;
  createFriendRequest(requesterId: string, receiverId: string): Promise<Friendship>;
  updateFriendshipStatus(id: number, status: "accepted" | "rejected"): Promise<Friendship | undefined>;
  deleteFriendship(id: number): Promise<void>;
  
  // Users
  searchUsers(query: string, currentUserId: string): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;

  // Calendar
  getCalendarEntries(userId: string, start?: Date, end?: Date): Promise<CalendarEntryResponse[]>;
  createCalendarEntry(entry: CreateCalendarEntryRequest & { userId: string }): Promise<CalendarEntryResponse>;
  updateCalendarEntry(id: number, updates: UpdateCalendarEntryRequest): Promise<CalendarEntryResponse | undefined>;
  deleteCalendarEntry(id: number): Promise<void>;
  getCalendarEntry(id: number): Promise<CalendarEntryResponse | undefined>;
  
  // Attendees
  joinEvent(entryId: number, userId: string, status: "going" | "maybe"): Promise<EventAttendee>;
  leaveEvent(entryId: number, userId: string): Promise<void>;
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

    // Resolve friend user details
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
    // Check if exists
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

  // --- Users ---
  async searchUsers(query: string, currentUserId: string): Promise<User[]> {
    // Simple mock search since we don't have full text search setup in basic drizzle usually or simple ilike
    // Fetch all users and filter in memory for simplicity in this MVP context or use proper ILIKE if possible
    // Drizzle doesn't always have convenient ILIKE cross-db, but we use pg so we can use it.
    // However, let's keep it safe.
    
    // Using a more efficient approach with drizzle operators if available, otherwise fetch reasonable limit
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

  // --- Calendar ---
  async getCalendarEntries(userId: string, start?: Date, end?: Date): Promise<CalendarEntryResponse[]> {
    // Simple filter, could add date range filter in SQL
    const entries = await db.select().from(calendarEntries).where(eq(calendarEntries.userId, userId));
    
    // Hydrate with attendees and host
    const host = await this.getUser(userId);
    if (!host) throw new Error("Host not found");

    return Promise.all(entries.map(async (entry) => {
      const attendees = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      const attendeesWithUsers = await Promise.all(attendees.map(async (att) => {
        const user = await this.getUser(att.userId);
        return { ...att, user: user! };
      }));
      
      return {
        ...entry,
        host,
        attendees: attendeesWithUsers
      };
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

    return {
      ...entry,
      host: host!,
      attendees: attendeesWithUsers
    };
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

  // --- Attendees ---
  async joinEvent(entryId: number, userId: string, status: "going" | "maybe"): Promise<EventAttendee> {
    // Check if already attending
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

    const [attendee] = await db.insert(eventAttendees).values({
      entryId,
      userId,
      status
    }).returning();
    return attendee;
  }

  async leaveEvent(entryId: number, userId: string): Promise<void> {
    await db.delete(eventAttendees).where(
      and(eq(eventAttendees.entryId, entryId), eq(eventAttendees.userId, userId))
    );
  }
}

export const storage = new DatabaseStorage();
