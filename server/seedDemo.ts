import { db } from "./db";
import { users, friendships, calendarEntries, eventAttendees } from "@shared/schema";
import { eq, and } from "drizzle-orm";

const NED_ID = "53129215";

const TEST_USERS = [
  {
    id: "demo-alice-001",
    username: "alice-johnson",
    firstName: "Alice",
    lastName: "Johnson",
    email: "alice.johnson.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/women/1.jpg",
  },
  {
    id: "demo-bob-002",
    username: "bob-chen",
    firstName: "Bob",
    lastName: "Chen",
    email: "bob.chen.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/men/2.jpg",
  },
  {
    id: "demo-carol-003",
    username: "carol-davis",
    firstName: "Carol",
    lastName: "Davis",
    email: "carol.davis.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/women/3.jpg",
  },
  {
    id: "demo-david-004",
    username: "david-kim",
    firstName: "David",
    lastName: "Kim",
    email: "david.kim.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/men/4.jpg",
  },
  {
    id: "demo-emma-005",
    username: "emma-taylor",
    firstName: "Emma",
    lastName: "Taylor",
    email: "emma.taylor.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/women/5.jpg",
  },
  {
    id: "demo-frank-006",
    username: "frank-miller",
    firstName: "Frank",
    lastName: "Miller",
    email: "frank.miller.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/men/6.jpg",
  },
  {
    id: "demo-grace-007",
    username: "grace-lee",
    firstName: "Grace",
    lastName: "Lee",
    email: "grace.lee.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/women/7.jpg",
  },
  {
    id: "demo-henry-008",
    username: "henry-clark",
    firstName: "Henry",
    lastName: "Clark",
    email: "henry.clark.demo@knockcalendar.com",
    profileImageUrl: "https://randomuser.me/api/portraits/men/8.jpg",
  },
];

// hours/minutes are intended as local MDT (UTC-6) times.
// The server runs UTC, so we add 6h to convert local → UTC,
// then carry any overflow into the next day.
function dayOffset(base: Date, days: number, localHours: number, localMinutes = 0): Date {
  const utcHours = localHours + 6;
  const extraDays = Math.floor(utcHours / 24);
  const d = new Date(base);
  d.setDate(d.getDate() + days + extraDays);
  d.setHours(utcHours % 24, localMinutes, 0, 0);
  return d;
}

export async function seedDemoData(): Promise<string[]> {
  const log: string[] = [];

  const now = new Date();
  const monday = new Date(now);
  const day = monday.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diff);
  monday.setHours(0, 0, 0, 0);

  log.push(`Seeding demo data for week starting ${monday.toDateString()}`);

  for (const u of TEST_USERS) {
    const existing = await db.select().from(users).where(eq(users.id, u.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(users).values(u);
      log.push(`Created user: ${u.username}`);
    } else {
      log.push(`User already exists: ${u.username}`);
    }
  }

  for (const u of TEST_USERS) {
    const existingFriendship = await db
      .select()
      .from(friendships)
      .where(
        and(
          eq(friendships.requesterId, NED_ID),
          eq(friendships.receiverId, u.id)
        )
      )
      .limit(1);

    if (existingFriendship.length === 0) {
      await db.insert(friendships).values({
        requesterId: NED_ID,
        receiverId: u.id,
        status: "accepted",
      });
      log.push(`Created friendship: ned-murphy <-> ${u.username}`);
    } else {
      log.push(`Friendship already exists: ned-murphy <-> ${u.username}`);
    }
  }

  const existingNedEvents = await db
    .select()
    .from(calendarEntries)
    .where(and(eq(calendarEntries.userId, NED_ID), eq(calendarEntries.title, "Morning Run")))
    .limit(1);

  if (existingNedEvents.length > 0) {
    log.push("Demo events already exist for ned-murphy, skipping event creation.");
    return log;
  }

  const nedEvents = [
    { start: dayOffset(monday, 0, 7), end: dayOffset(monday, 0, 8), type: "available" as const, title: "Morning Run 🏃", description: "Free for a morning jog!", location: "Riverside Park", openToJoin: true },
    { start: dayOffset(monday, 0, 9), end: dayOffset(monday, 0, 9, 30), type: "event" as const, title: "Team Standup", description: "Weekly team sync", location: "Zoom", openToJoin: false },
    { start: dayOffset(monday, 0, 12), end: dayOffset(monday, 0, 13), type: "event" as const, title: "Lunch with Alice", description: "Catching up over tacos 🌮", location: "The Taco Stand", openToJoin: false },
    { start: dayOffset(monday, 0, 17), end: dayOffset(monday, 0, 18, 30), type: "available" as const, title: "Open for plans", description: "Free after work!", openToJoin: true },

    { start: dayOffset(monday, 1, 8), end: dayOffset(monday, 1, 10), type: "available" as const, title: "Free morning ☀️", description: "Morning is all yours", openToJoin: true },
    { start: dayOffset(monday, 1, 10), end: dayOffset(monday, 1, 11), type: "event" as const, title: "Coffee with Bob", description: "Catch-up at Blue Bottle", location: "Blue Bottle Coffee", openToJoin: false },
    { start: dayOffset(monday, 1, 18, 30), end: dayOffset(monday, 1, 20, 30), type: "event" as const, title: "Family Dinner 🍕", description: "Pizza night at home", location: "Home", openToJoin: false },

    { start: dayOffset(monday, 2, 7), end: dayOffset(monday, 2, 8), type: "event" as const, title: "Yoga Class 🧘", description: "Vinyasa flow", location: "Core Power Yoga", openToJoin: true },
    { start: dayOffset(monday, 2, 12), end: dayOffset(monday, 2, 13), type: "event" as const, title: "Team Lunch 🥗", description: "Wednesday lunch crew", location: "Sweetgreen", openToJoin: false },
    { start: dayOffset(monday, 2, 14), end: dayOffset(monday, 2, 17), type: "available" as const, title: "Free afternoon", description: "Open for plans!", openToJoin: true },
    { start: dayOffset(monday, 2, 17, 30), end: dayOffset(monday, 2, 19), type: "event" as const, title: "Happy Hour 🍻", description: "Team happy hour", location: "The Overlook Bar", openToJoin: true },

    { start: dayOffset(monday, 3, 10), end: dayOffset(monday, 3, 11, 30), type: "unavailable" as const, title: "Doctor Appointment", description: "Annual checkup" },
    { start: dayOffset(monday, 3, 13), end: dayOffset(monday, 3, 16), type: "available" as const, title: "WFH - free to chat", description: "Working from home, ping me!", openToJoin: true },
    { start: dayOffset(monday, 3, 19), end: dayOffset(monday, 3, 21), type: "event" as const, title: "Basketball 🏀", description: "Pickup game at the gym", location: "LA Fitness", openToJoin: true },

    { start: dayOffset(monday, 4, 8), end: dayOffset(monday, 4, 12), type: "available" as const, title: "Free all morning! 🎉", description: "Wide open — let's do something", openToJoin: true },
    { start: dayOffset(monday, 4, 12, 30), end: dayOffset(monday, 4, 13, 30), type: "event" as const, title: "Lunch with Grace", description: "Sushi Friday", location: "Nobu", openToJoin: false },
    { start: dayOffset(monday, 4, 19), end: dayOffset(monday, 4, 22), type: "event" as const, title: "Date Night 🌙", description: "Dinner and a movie", location: "The Landmark", openToJoin: false },

    { start: dayOffset(monday, 5, 10), end: dayOffset(monday, 5, 12), type: "event" as const, title: "Weekend Brunch 🥞", description: "Saturday brunch crew", location: "Sqirl", openToJoin: true },
    { start: dayOffset(monday, 5, 14), end: dayOffset(monday, 5, 18), type: "available" as const, title: "Free Saturday afternoon", description: "Open for anything!", openToJoin: true },
    { start: dayOffset(monday, 5, 20), end: dayOffset(monday, 5, 23), type: "event" as const, title: "Game Night 🎲", description: "Board games and drinks", location: "Carol's place", openToJoin: false },

    { start: dayOffset(monday, 6, 10), end: dayOffset(monday, 6, 12), type: "unavailable" as const, title: "Sleeping in 😴", description: "Sunday morning off" },
    { start: dayOffset(monday, 6, 14), end: dayOffset(monday, 6, 16), type: "available" as const, title: "Sunday afternoon free", openToJoin: true },
    { start: dayOffset(monday, 6, 17), end: dayOffset(monday, 6, 21), type: "event" as const, title: "Family Game Night 🏡", description: "Weekly family tradition", location: "Home", openToJoin: false },
  ];

  for (const ev of nedEvents) {
    await db.insert(calendarEntries).values({
      userId: NED_ID,
      startTime: ev.start,
      endTime: ev.end,
      type: ev.type,
      title: ev.title,
      description: ev.description ?? null,
      location: ev.location ?? null,
      openToJoin: ev.openToJoin ?? false,
      visibility: "all_friends",
    });
  }
  log.push(`Created ${nedEvents.length} events for ned-murphy`);

  const friendEvents: Array<{ userId: string; events: Array<{ dayOff: number; startH: number; endH: number; type: "available" | "event" | "unavailable"; title: string; location?: string }> }> = [
    {
      userId: "demo-alice-001",
      events: [
        { dayOff: 0, startH: 6, endH: 7, type: "event", title: "Morning Pilates 🧘", location: "Studio B" },
        { dayOff: 0, startH: 12, endH: 13, type: "event", title: "Lunch with Ned", location: "The Taco Stand" },
        { dayOff: 1, startH: 9, endH: 12, type: "available", title: "Free morning!" },
        { dayOff: 2, startH: 18, endH: 20, type: "event", title: "Book Club 📚", location: "Barnes & Noble" },
        { dayOff: 3, startH: 7, endH: 8, type: "event", title: "Morning Run 🏃", location: "Runyon Canyon" },
        { dayOff: 4, startH: 14, endH: 18, type: "available", title: "Free Friday afternoon" },
        { dayOff: 5, startH: 10, endH: 12, type: "event", title: "Brunch 🥑", location: "Sqirl" },
      ],
    },
    {
      userId: "demo-bob-002",
      events: [
        { dayOff: 0, startH: 7, endH: 8, type: "event", title: "Morning Run 🏃", location: "Griffith Park" },
        { dayOff: 1, startH: 10, endH: 11, type: "event", title: "Coffee with Ned", location: "Blue Bottle Coffee" },
        { dayOff: 2, startH: 12, endH: 13, type: "event", title: "Team Lunch", location: "Sweetgreen" },
        { dayOff: 3, startH: 18, endH: 21, type: "event", title: "Brewery Tour 🍺", location: "Angel City Brewery" },
        { dayOff: 4, startH: 9, endH: 12, type: "available", title: "Free morning" },
        { dayOff: 5, startH: 8, endH: 12, type: "event", title: "Hiking Trip 🥾", location: "Echo Mountain" },
      ],
    },
    {
      userId: "demo-carol-003",
      events: [
        { dayOff: 0, startH: 9, endH: 10, type: "event", title: "Team Meeting", location: "Office" },
        { dayOff: 1, startH: 14, endH: 16, type: "available", title: "Free afternoon!" },
        { dayOff: 2, startH: 19, endH: 21, type: "event", title: "Game Night 🎲", location: "Home" },
        { dayOff: 3, startH: 12, endH: 13, type: "event", title: "Working lunch", location: "Deskside" },
        { dayOff: 4, startH: 16, endH: 18, type: "available", title: "Friday free time" },
        { dayOff: 5, startH: 11, endH: 14, type: "event", title: "Cooking Class 👨‍🍳", location: "Sur La Table" },
      ],
    },
    {
      userId: "demo-david-004",
      events: [
        { dayOff: 0, startH: 6, endH: 7, type: "event", title: "Gym 💪", location: "LA Fitness" },
        { dayOff: 1, startH: 12, endH: 13, type: "available", title: "Lunch break free" },
        { dayOff: 2, startH: 6, endH: 7, type: "event", title: "Gym 💪", location: "LA Fitness" },
        { dayOff: 3, startH: 12, endH: 13, type: "event", title: "Team Lunch 🥗", location: "Tender Greens" },
        { dayOff: 4, startH: 6, endH: 7, type: "event", title: "Gym 💪", location: "LA Fitness" },
        { dayOff: 5, startH: 9, endH: 12, type: "event", title: "Tennis 🎾", location: "Griffith Park Courts" },
      ],
    },
    {
      userId: "demo-emma-005",
      events: [
        { dayOff: 0, startH: 8, endH: 11, type: "available", title: "Free Monday morning!" },
        { dayOff: 1, startH: 7, endH: 8, type: "event", title: "Pilates Class", location: "Studio 10" },
        { dayOff: 2, startH: 15, endH: 18, type: "available", title: "Open Wednesday PM" },
        { dayOff: 3, startH: 14, endH: 16, type: "event", title: "Gallery Visit 🎨", location: "LACMA" },
        { dayOff: 4, startH: 18, endH: 21, type: "event", title: "Rooftop Drinks 🍹", location: "The NoMad Hotel" },
        { dayOff: 5, startH: 10, endH: 12, type: "event", title: "Saturday Brunch 🥞", location: "République" },
      ],
    },
    {
      userId: "demo-frank-006",
      events: [
        { dayOff: 0, startH: 9, endH: 10, type: "event", title: "Weekly Planning", location: "Office" },
        { dayOff: 1, startH: 14, endH: 17, type: "available", title: "Open Tuesday PM" },
        { dayOff: 2, startH: 13, endH: 16, type: "available", title: "Free Wednesday afternoon" },
        { dayOff: 3, startH: 18, endH: 20, type: "event", title: "Wine Tasting 🍷", location: "Malibu Wine Safaris" },
        { dayOff: 4, startH: 17, endH: 20, type: "event", title: "Wine Tasting 🍷", location: "Wine and Eggs" },
        { dayOff: 5, startH: 7, endH: 12, type: "event", title: "Golf ⛳", location: "Rancho Park Golf" },
      ],
    },
    {
      userId: "demo-grace-007",
      events: [
        { dayOff: 0, startH: 7, endH: 8, type: "event", title: "Spin Class 🚴", location: "SoulCycle" },
        { dayOff: 1, startH: 12, endH: 13, type: "available", title: "Free lunch hour" },
        { dayOff: 2, startH: 18, endH: 20, type: "event", title: "Dinner with friends", location: "Bestia" },
        { dayOff: 3, startH: 9, endH: 11, type: "available", title: "Open Thursday morning" },
        { dayOff: 4, startH: 12, endH: 13, type: "event", title: "Lunch with Ned 🍣", location: "Nobu" },
        { dayOff: 5, startH: 10, endH: 13, type: "event", title: "Farmers Market 🍅", location: "Hollywood Farmers Market" },
      ],
    },
    {
      userId: "demo-henry-008",
      events: [
        { dayOff: 0, startH: 8, endH: 10, type: "available", title: "Monday morning free" },
        { dayOff: 1, startH: 12, endH: 13, type: "event", title: "Client Lunch", location: "Perino's" },
        { dayOff: 2, startH: 17, endH: 19, type: "event", title: "Soccer ⚽", location: "Exposition Park" },
        { dayOff: 3, startH: 13, endH: 16, type: "available", title: "Open Thursday afternoon" },
        { dayOff: 4, startH: 7, endH: 8, type: "event", title: "Morning Swim 🏊", location: "Culver City Plunge" },
        { dayOff: 5, startH: 12, endH: 15, type: "event", title: "BBQ at the park 🔥", location: "Elysian Park" },
      ],
    },
  ];

  for (const { userId, events } of friendEvents) {
    for (const ev of events) {
      const start = dayOffset(monday, ev.dayOff, ev.startH);
      const end = dayOffset(monday, ev.dayOff, ev.endH);
      await db.insert(calendarEntries).values({
        userId,
        startTime: start,
        endTime: end,
        type: ev.type,
        title: ev.title,
        location: ev.location ?? null,
        openToJoin: false,
        visibility: "all_friends",
      });
    }
  }
  log.push(`Created events for ${friendEvents.length} test friends`);

  const aliceId = "demo-alice-001";
  const nedLunchEntry = await db
    .select()
    .from(calendarEntries)
    .where(and(eq(calendarEntries.userId, NED_ID), eq(calendarEntries.title, "Lunch with Alice")))
    .limit(1);
  if (nedLunchEntry.length > 0) {
    const existing = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, nedLunchEntry[0].id)).limit(1);
    if (existing.length === 0) {
      await db.insert(eventAttendees).values({ entryId: nedLunchEntry[0].id, userId: aliceId, status: "going" });
      log.push("Added Alice as attendee for 'Lunch with Alice'");
    }
  }

  const bobId = "demo-bob-002";
  const nedCoffeeEntry = await db
    .select()
    .from(calendarEntries)
    .where(and(eq(calendarEntries.userId, NED_ID), eq(calendarEntries.title, "Coffee with Bob")))
    .limit(1);
  if (nedCoffeeEntry.length > 0) {
    const existing = await db.select().from(eventAttendees).where(eq(eventAttendees.entryId, nedCoffeeEntry[0].id)).limit(1);
    if (existing.length === 0) {
      await db.insert(eventAttendees).values({ entryId: nedCoffeeEntry[0].id, userId: bobId, status: "going" });
      log.push("Added Bob as attendee for 'Coffee with Bob'");
    }
  }

  log.push("✅ Demo seeding complete!");
  return log;
}

export async function removeDemoData(): Promise<string[]> {
  const log: string[] = [];
  const demoIds = TEST_USERS.map(u => u.id);

  for (const uid of demoIds) {
    await db.delete(eventAttendees).where(eq(eventAttendees.userId, uid));
    await db.delete(calendarEntries).where(eq(calendarEntries.userId, uid));
    await db.delete(friendships).where(eq(friendships.receiverId, uid));
    await db.delete(friendships).where(eq(friendships.requesterId, uid));
    await db.delete(users).where(eq(users.id, uid));
  }

  const nedEvents = await db
    .select()
    .from(calendarEntries)
    .where(eq(calendarEntries.userId, NED_ID));

  const demoTitles = ["Morning Run 🏃", "Team Standup", "Lunch with Alice", "Open for plans", "Free morning ☀️", "Coffee with Bob", "Family Dinner 🍕", "Yoga Class 🧘", "Team Lunch 🥗", "Free afternoon", "Happy Hour 🍻", "Doctor Appointment", "WFH - free to chat", "Basketball 🏀", "Free all morning! 🎉", "Lunch with Grace", "Date Night 🌙", "Weekend Brunch 🥞", "Free Saturday afternoon", "Game Night 🎲", "Sleeping in 😴", "Sunday afternoon free", "Family Game Night 🏡"];

  for (const ev of nedEvents) {
    if (demoTitles.includes(ev.title)) {
      await db.delete(eventAttendees).where(eq(eventAttendees.entryId, ev.id));
      await db.delete(calendarEntries).where(eq(calendarEntries.id, ev.id));
    }
  }

  log.push(`✅ Demo data removed`);
  return log;
}
