import { db } from "./db";
import { users, friendships, calendarEntries, eventAttendees } from "@shared/schema";
import { eq, and, inArray } from "drizzle-orm";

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
    { start: dayOffset(monday, 0, 9), end: dayOffset(monday, 0, 9, 30), type: "event" as const, title: "Coffee Catch-up ☕", description: "Monday morning coffee with friends", location: "Alfred Coffee", openToJoin: true },
    { start: dayOffset(monday, 0, 12), end: dayOffset(monday, 0, 13), type: "event" as const, title: "Lunch with Alice", description: "Catching up over tacos 🌮", location: "The Taco Stand", openToJoin: false },
    { start: dayOffset(monday, 0, 17), end: dayOffset(monday, 0, 18, 30), type: "available" as const, title: "Open for plans", description: "Free after work!", openToJoin: true },

    { start: dayOffset(monday, 1, 8), end: dayOffset(monday, 1, 10), type: "available" as const, title: "Free morning ☀️", description: "Morning is all yours", openToJoin: true },
    { start: dayOffset(monday, 1, 10), end: dayOffset(monday, 1, 11), type: "event" as const, title: "Coffee with Bob", description: "Catch-up at Blue Bottle", location: "Blue Bottle Coffee", openToJoin: false },
    { start: dayOffset(monday, 1, 18, 30), end: dayOffset(monday, 1, 20, 30), type: "event" as const, title: "Family Dinner 🍕", description: "Pizza night at home", location: "Home", openToJoin: false },

    { start: dayOffset(monday, 2, 7), end: dayOffset(monday, 2, 8), type: "event" as const, title: "Yoga Class 🧘", description: "Vinyasa flow", location: "Core Power Yoga", openToJoin: true },
    { start: dayOffset(monday, 2, 12), end: dayOffset(monday, 2, 13), type: "event" as const, title: "Lunch with Friends 🥗", description: "Wednesday lunch crew", location: "Sweetgreen", openToJoin: false },
    { start: dayOffset(monday, 2, 14), end: dayOffset(monday, 2, 17), type: "available" as const, title: "Free afternoon", description: "Open for plans!", openToJoin: true },
    { start: dayOffset(monday, 2, 17, 30), end: dayOffset(monday, 2, 19), type: "event" as const, title: "Happy Hour 🍻", description: "Drinks with friends", location: "The Overlook Bar", openToJoin: true },

    { start: dayOffset(monday, 3, 10), end: dayOffset(monday, 3, 11, 30), type: "unavailable" as const, title: "Busy" },
    { start: dayOffset(monday, 3, 13), end: dayOffset(monday, 3, 16), type: "available" as const, title: "Free to hang out", description: "Around all afternoon — ping me!", openToJoin: true },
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
        { dayOff: 1, startH: 9, endH: 12, type: "available", title: "available" },
        { dayOff: 2, startH: 18, endH: 20, type: "event", title: "Book Club 📚", location: "Barnes & Noble" },
        { dayOff: 3, startH: 7, endH: 8, type: "event", title: "Morning Run 🏃", location: "Runyon Canyon" },
        { dayOff: 4, startH: 14, endH: 18, type: "available", title: "available" },
        { dayOff: 5, startH: 10, endH: 12, type: "event", title: "Brunch 🥑", location: "Sqirl" },
      ],
    },
    {
      userId: "demo-bob-002",
      events: [
        { dayOff: 0, startH: 7, endH: 8, type: "event", title: "Morning Run 🏃", location: "Griffith Park" },
        { dayOff: 1, startH: 10, endH: 11, type: "event", title: "Coffee with Ned", location: "Blue Bottle Coffee" },
        { dayOff: 2, startH: 12, endH: 13, type: "event", title: "Lunch with Friends", location: "Sweetgreen" },
        { dayOff: 3, startH: 18, endH: 21, type: "event", title: "Brewery Tour 🍺", location: "Angel City Brewery" },
        { dayOff: 4, startH: 9, endH: 12, type: "available", title: "available" },
        { dayOff: 5, startH: 8, endH: 12, type: "event", title: "Hiking Trip 🥾", location: "Echo Mountain" },
      ],
    },
    {
      userId: "demo-carol-003",
      events: [
        { dayOff: 0, startH: 9, endH: 10, type: "event", title: "Morning Coffee ☕", location: "Alfred Coffee" },
        { dayOff: 1, startH: 14, endH: 16, type: "available", title: "available" },
        { dayOff: 2, startH: 19, endH: 21, type: "event", title: "Game Night 🎲", location: "Home" },
        { dayOff: 3, startH: 12, endH: 13, type: "event", title: "Lunch Date 🥪", location: "Sweetgreen" },
        { dayOff: 4, startH: 16, endH: 18, type: "available", title: "available" },
        { dayOff: 5, startH: 11, endH: 14, type: "event", title: "Cooking Class 👨‍🍳", location: "Sur La Table" },
      ],
    },
    {
      userId: "demo-david-004",
      events: [
        { dayOff: 0, startH: 6, endH: 7, type: "event", title: "Gym 💪", location: "LA Fitness" },
        { dayOff: 1, startH: 12, endH: 13, type: "available", title: "available" },
        { dayOff: 2, startH: 6, endH: 7, type: "event", title: "Gym 💪", location: "LA Fitness" },
        { dayOff: 3, startH: 12, endH: 13, type: "event", title: "Lunch with Friends 🥗", location: "Tender Greens" },
        { dayOff: 4, startH: 6, endH: 7, type: "event", title: "Gym 💪", location: "LA Fitness" },
        { dayOff: 5, startH: 9, endH: 12, type: "event", title: "Tennis 🎾", location: "Griffith Park Courts" },
      ],
    },
    {
      userId: "demo-emma-005",
      events: [
        { dayOff: 0, startH: 8, endH: 11, type: "available", title: "available" },
        { dayOff: 1, startH: 7, endH: 8, type: "event", title: "Pilates Class", location: "Studio 10" },
        { dayOff: 2, startH: 15, endH: 18, type: "available", title: "available" },
        { dayOff: 3, startH: 14, endH: 16, type: "event", title: "Gallery Visit 🎨", location: "LACMA" },
        { dayOff: 4, startH: 18, endH: 21, type: "event", title: "Rooftop Drinks 🍹", location: "The NoMad Hotel" },
        { dayOff: 5, startH: 10, endH: 12, type: "event", title: "Saturday Brunch 🥞", location: "République" },
      ],
    },
    {
      userId: "demo-frank-006",
      events: [
        { dayOff: 0, startH: 9, endH: 10, type: "event", title: "Coffee Meetup ☕", location: "Verve Coffee" },
        { dayOff: 1, startH: 14, endH: 17, type: "available", title: "available" },
        { dayOff: 2, startH: 13, endH: 16, type: "available", title: "available" },
        { dayOff: 3, startH: 18, endH: 20, type: "event", title: "Wine Tasting 🍷", location: "Malibu Wine Safaris" },
        { dayOff: 4, startH: 17, endH: 20, type: "event", title: "Wine Tasting 🍷", location: "Wine and Eggs" },
        { dayOff: 5, startH: 7, endH: 12, type: "event", title: "Golf ⛳", location: "Rancho Park Golf" },
      ],
    },
    {
      userId: "demo-grace-007",
      events: [
        { dayOff: 0, startH: 7, endH: 8, type: "event", title: "Spin Class 🚴", location: "SoulCycle" },
        { dayOff: 1, startH: 12, endH: 13, type: "available", title: "available" },
        { dayOff: 2, startH: 18, endH: 20, type: "event", title: "Dinner with friends", location: "Bestia" },
        { dayOff: 3, startH: 9, endH: 11, type: "available", title: "available" },
        { dayOff: 4, startH: 12, endH: 13, type: "event", title: "Lunch with Ned 🍣", location: "Nobu" },
        { dayOff: 5, startH: 10, endH: 13, type: "event", title: "Farmers Market 🍅", location: "Hollywood Farmers Market" },
      ],
    },
    {
      userId: "demo-henry-008",
      events: [
        { dayOff: 0, startH: 8, endH: 10, type: "available", title: "available" },
        { dayOff: 1, startH: 12, endH: 13, type: "event", title: "Lunch with Friends", location: "Perino's" },
        { dayOff: 2, startH: 17, endH: 19, type: "event", title: "Soccer ⚽", location: "Exposition Park" },
        { dayOff: 3, startH: 13, endH: 16, type: "available", title: "available" },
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

// ─────────────────────────────────────────────────────────────────────────────
// Knock-Demo account seed  (knockcalendardemo@gmail.com / knock-demo)
// ─────────────────────────────────────────────────────────────────────────────

const KNOCK_DEMO_EMAIL = "knockcalendardemo@gmail.com";

// Reuse 5 of the existing friend profiles (same avatars/names the user liked)
const KD_FRIENDS = TEST_USERS.slice(0, 5); // Alice, Bob, Carol, David, Emma

export async function seedKnockDemoData(): Promise<string[]> {
  const log: string[] = [];

  // ── Resolve demo user ──────────────────────────────────────────────────────
  const [demoUser] = await db.select().from(users).where(eq(users.email, KNOCK_DEMO_EMAIL)).limit(1);
  if (!demoUser) throw new Error(`Demo user ${KNOCK_DEMO_EMAIL} not found — please create the account first.`);
  const DEMO_ID = demoUser.id;
  log.push(`Seeding for: ${demoUser.username} (id=${DEMO_ID})`);

  // ── Ensure friend accounts exist ───────────────────────────────────────────
  for (const u of KD_FRIENDS) {
    const [existing] = await db.select().from(users).where(eq(users.id, u.id)).limit(1);
    if (!existing) {
      await db.insert(users).values(u);
      log.push(`Created friend: ${u.username}`);
    }
  }

  // ── Ensure friendships exist ───────────────────────────────────────────────
  for (const u of KD_FRIENDS) {
    const [existing] = await db.select().from(friendships).where(
      and(eq(friendships.requesterId, DEMO_ID), eq(friendships.receiverId, u.id))
    ).limit(1);
    if (!existing) {
      await db.insert(friendships).values({ requesterId: DEMO_ID, receiverId: u.id, status: "accepted" });
      log.push(`Friendship: knock-demo <-> ${u.username}`);
    }
  }

  // ── Idempotency guard ──────────────────────────────────────────────────────
  const [alreadySeeded] = await db.select().from(calendarEntries)
    .where(and(eq(calendarEntries.userId, DEMO_ID), eq(calendarEntries.title, "available")))
    .limit(1);
  if (alreadySeeded) {
    log.push("Events already seeded for knock-demo — skipping.");
    return log;
  }

  // ── Calendar base ─────────────────────────────────────────────────────────
  // Start from this week's Monday
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day));
  monday.setHours(0, 0, 0, 0);
  log.push(`Week base: ${monday.toDateString()}`);

  // d(daysFromMonday, localHour, localMin?) → UTC Date
  // Local = MDT / UTC-6
  function d(days: number, localHour: number, localMin = 0): Date {
    const utcH = localHour + 6;
    const dt = new Date(monday);
    dt.setDate(dt.getDate() + days + Math.floor(utcH / 24));
    dt.setHours(utcH % 24, localMin, 0, 0);
    return dt;
  }

  const [aliceId, bobId, carolId, davidId, emmaId] = KD_FRIENDS.map(f => f.id);

  // ── Helper: create event entry + add owner as attendee ─────────────────────
  async function addEntry(data: {
    type: "available" | "event" | "unavailable";
    title: string;
    start: Date; end: Date;
    description?: string;
    location?: string;
    openToJoin?: boolean;
    visibility?: "all_friends" | "only_me";
  }) {
    const [entry] = await db.insert(calendarEntries).values({
      userId: DEMO_ID,
      type: data.type,
      title: data.title,
      startTime: data.start,
      endTime: data.end,
      description: data.description ?? null,
      location: data.location ?? null,
      openToJoin: data.openToJoin ?? false,
      visibility: data.visibility ?? "all_friends",
    }).returning();
    // Owner must be an attendee with "going" so the event shows blue
    if (data.type === "event") {
      await db.insert(eventAttendees).values({ entryId: entry.id, userId: DEMO_ID, status: "going" });
    }
    return entry;
  }

  // Helper: add a friend as a "going" attendee on a demo-user event
  async function addFriend(entryId: number, friendId: string) {
    await db.insert(eventAttendees).values({ entryId, userId: friendId, status: "going" });
  }

  // ── WEEK 1 ─────────────────────────────────────────────────────────────────

  // Monday (day 0)
  await addEntry({ type: "available", title: "available", start: d(0,8), end: d(0,10), openToJoin: true });
  const coffeeWithBob = await addEntry({ type: "event", title: "Coffee with Bob", start: d(0,10), end: d(0,11), location: "Blue Bottle Coffee" });
  await addFriend(coffeeWithBob.id, bobId);
  await addEntry({ type: "event", title: "Coffee Catch-up", start: d(0,9), end: d(0,9,30), location: "Alfred Coffee" });
  await addEntry({ type: "available", title: "available", start: d(0,17), end: d(0,19), openToJoin: true });

  // Tuesday (day 1)
  await addEntry({ type: "available", title: "available", start: d(1,9), end: d(1,11), openToJoin: true });
  await addEntry({ type: "event", title: "Yoga Class", start: d(1,7), end: d(1,8), location: "Core Power Yoga" });
  await addEntry({ type: "event", title: "Dinner out", start: d(1,19), end: d(1,21), location: "Bestia" });

  // Wednesday (day 2)
  const lunchCarol = await addEntry({ type: "event", title: "Lunch with Carol", start: d(2,12), end: d(2,13), location: "Sweetgreen" });
  await addFriend(lunchCarol.id, carolId);
  await addEntry({ type: "available", title: "available", start: d(2,14), end: d(2,16), openToJoin: true });
  const happyHourW1 = await addEntry({ type: "event", title: "Happy Hour", start: d(2,17,30), end: d(2,19), location: "The Overlook Bar", openToJoin: true });
  await addFriend(happyHourW1.id, aliceId);
  await addFriend(happyHourW1.id, bobId);

  // Thursday (day 3)
  await addEntry({ type: "unavailable", title: "unavailable", start: d(3,9), end: d(3,10,30) });
  await addEntry({ type: "available", title: "available", start: d(3,11), end: d(3,13), openToJoin: true });
  const basketball = await addEntry({ type: "event", title: "Basketball", start: d(3,18), end: d(3,20), location: "LA Fitness", openToJoin: true });
  await addFriend(basketball.id, bobId);
  await addFriend(basketball.id, davidId);

  // Friday (day 4)
  await addEntry({ type: "available", title: "available", start: d(4,8), end: d(4,12), openToJoin: true });
  const gameNightW1 = await addEntry({ type: "event", title: "Game Night", start: d(4,19), end: d(4,22), location: "Carol's place" });
  await addFriend(gameNightW1.id, aliceId);
  await addFriend(gameNightW1.id, carolId);
  await addFriend(gameNightW1.id, emmaId);

  // Saturday (day 5)
  const brunchW1 = await addEntry({ type: "event", title: "Weekend Brunch", start: d(5,10), end: d(5,12), location: "Sqirl", openToJoin: true });
  await addFriend(brunchW1.id, aliceId);
  await addFriend(brunchW1.id, emmaId);
  await addEntry({ type: "available", title: "available", start: d(5,14), end: d(5,17), openToJoin: true });
  await addEntry({ type: "event", title: "Dinner with family", start: d(5,19), end: d(5,21), location: "Home" });

  // Sunday (day 6)
  await addEntry({ type: "available", title: "available", start: d(6,10), end: d(6,13), openToJoin: true });
  await addEntry({ type: "event", title: "Family Dinner", start: d(6,17), end: d(6,20), location: "Home" });

  // ── WEEK 2 ─────────────────────────────────────────────────────────────────
  // (days 7–13 = next Monday through Sunday)

  // Monday (day 7)
  await addEntry({ type: "available", title: "available", start: d(7,7), end: d(7,9), openToJoin: true });
  await addEntry({ type: "event", title: "Coffee Catch-up", start: d(7,9), end: d(7,9,30), location: "Alfred Coffee" });
  await addEntry({ type: "available", title: "available", start: d(7,17), end: d(7,19), openToJoin: true });

  // Tuesday (day 8)
  await addEntry({ type: "available", title: "available", start: d(8,9), end: d(8,11), openToJoin: true });
  const coffeeW2 = await addEntry({ type: "event", title: "Coffee with Alice", start: d(8,11), end: d(8,12), location: "Alfred Coffee" });
  await addFriend(coffeeW2.id, aliceId);
  await addEntry({ type: "event", title: "Gym", start: d(8,17), end: d(8,18,30), location: "LA Fitness" });

  // Wednesday (day 9)
  await addEntry({ type: "available", title: "available", start: d(9,9), end: d(9,11), openToJoin: true });
  const lunchW2 = await addEntry({ type: "event", title: "Lunch with David", start: d(9,12), end: d(9,13), location: "Tender Greens" });
  await addFriend(lunchW2.id, davidId);
  const bookClub = await addEntry({ type: "event", title: "Book Club", start: d(9,19), end: d(9,21), location: "Barnes & Noble" });
  await addFriend(bookClub.id, emmaId);
  await addFriend(bookClub.id, carolId);

  // Thursday (day 10)
  await addEntry({ type: "available", title: "available", start: d(10,9), end: d(10,13), openToJoin: true });
  const hike = await addEntry({ type: "event", title: "Griffith Park Hike", start: d(10,14), end: d(10,17), location: "Griffith Park", openToJoin: true });
  await addFriend(hike.id, davidId);
  await addEntry({ type: "event", title: "Dinner out", start: d(10,19), end: d(10,21), location: "Nobu" });

  // Friday (day 11)
  await addEntry({ type: "available", title: "available", start: d(11,8), end: d(11,12), openToJoin: true });
  const happyHourW2 = await addEntry({ type: "event", title: "Happy Hour", start: d(11,17), end: d(11,20), location: "The Overlook Bar", openToJoin: true });
  await addFriend(happyHourW2.id, aliceId);
  await addFriend(happyHourW2.id, bobId);
  await addFriend(happyHourW2.id, carolId);
  await addFriend(happyHourW2.id, davidId);
  await addFriend(happyHourW2.id, emmaId);

  // Saturday (day 12)
  const tennis = await addEntry({ type: "event", title: "Tennis", start: d(12,9), end: d(12,11), location: "Griffith Park Courts" });
  await addFriend(tennis.id, davidId);
  await addEntry({ type: "available", title: "available", start: d(12,14), end: d(12,17), openToJoin: true });
  await addEntry({ type: "event", title: "Cooking Class", start: d(12,18), end: d(12,20), location: "Sur La Table" });

  // Sunday (day 13)
  await addEntry({ type: "available", title: "available", start: d(13,11), end: d(13,14), openToJoin: true });
  await addEntry({ type: "event", title: "Movie Night", start: d(13,19), end: d(13,21,30), location: "The Landmark" });

  // ── WEEK 3 ─────────────────────────────────────────────────────────────────
  // (days 14–20) — ensures a full 2 weeks of future content no matter what
  // day of the week the seed runs.

  // Monday (day 14)
  await addEntry({ type: "available", title: "available", start: d(14,8), end: d(14,10), openToJoin: true });
  await addEntry({ type: "event", title: "Breakfast Meetup", start: d(14,8), end: d(14,9), location: "The Griddle Cafe" });
  const coffeeW3 = await addEntry({ type: "event", title: "Coffee with Emma", start: d(14,10), end: d(14,11), location: "Verve Coffee" });
  await addFriend(coffeeW3.id, emmaId);
  await addEntry({ type: "available", title: "available", start: d(14,17), end: d(14,19), openToJoin: true });

  // Tuesday (day 15)
  await addEntry({ type: "event", title: "Yoga Class", start: d(15,7), end: d(15,8), location: "Core Power Yoga" });
  await addEntry({ type: "available", title: "available", start: d(15,12), end: d(15,14), openToJoin: true });
  const tacoTuesday = await addEntry({ type: "event", title: "Taco Tuesday", start: d(15,18,30), end: d(15,20), location: "Guisados", openToJoin: true });
  await addFriend(tacoTuesday.id, bobId);
  await addFriend(tacoTuesday.id, carolId);

  // Wednesday (day 16)
  await addEntry({ type: "available", title: "available", start: d(16,9), end: d(16,11), openToJoin: true });
  const lunchW3 = await addEntry({ type: "event", title: "Lunch with Alice", start: d(16,12), end: d(16,13), location: "Erewhon" });
  await addFriend(lunchW3.id, aliceId);
  await addEntry({ type: "event", title: "Gym", start: d(16,17,30), end: d(16,19), location: "LA Fitness" });
  await addEntry({ type: "unavailable", title: "Busy", start: d(16,14), end: d(16,15) });

  // Thursday (day 17)
  await addEntry({ type: "available", title: "available", start: d(17,10), end: d(17,13), openToJoin: true });
  const trivia = await addEntry({ type: "event", title: "Trivia Night", start: d(17,19), end: d(17,21), location: "The Roost", openToJoin: true });
  await addFriend(trivia.id, bobId);
  await addFriend(trivia.id, davidId);

  // Friday (day 18)
  await addEntry({ type: "available", title: "available", start: d(18,8), end: d(18,12), openToJoin: true });
  const gameNightW3 = await addEntry({ type: "event", title: "Game Night", start: d(18,19), end: d(18,22), location: "David's place" });
  await addFriend(gameNightW3.id, davidId);
  await addFriend(gameNightW3.id, emmaId);
  await addFriend(gameNightW3.id, carolId);

  // Saturday (day 19)
  const beachDay = await addEntry({ type: "event", title: "Beach Day", start: d(19,10), end: d(19,15), location: "Santa Monica Beach", openToJoin: true });
  await addFriend(beachDay.id, aliceId);
  await addFriend(beachDay.id, bobId);
  await addEntry({ type: "available", title: "available", start: d(19,17), end: d(19,20), openToJoin: true });

  // Sunday (day 20)
  await addEntry({ type: "available", title: "available", start: d(20,10), end: d(20,13), openToJoin: true });
  await addEntry({ type: "event", title: "Sunday Roast", start: d(20,17), end: d(20,19,30), location: "Home" });

  log.push(`Created 3 weeks of events for knock-demo`);

  // ── Friend calendar entries ─────────────────────────────────────────────────
  // So the demo user can browse friends' calendars during the App Store review

  type FriendEv = { dayOff: number; sh: number; sm?: number; eh: number; em?: number; type: "available"|"event"|"unavailable"; title: string; loc?: string; share?: boolean };

  const friendSchedules: { userId: string; events: FriendEv[] }[] = [
    {
      userId: aliceId,
      events: [
        { dayOff: 0, sh: 6, eh: 7, type: "event", title: "Morning Pilates", loc: "Studio B" },
        { dayOff: 0, sh: 12, eh: 13, type: "event", title: "Lunch with friends", loc: "Sweetgreen" },
        { dayOff: 1, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 2, sh: 18, eh: 20, type: "event", title: "Book Club", loc: "Barnes & Noble" },
        { dayOff: 3, sh: 7, eh: 8, type: "event", title: "Morning Run", loc: "Runyon Canyon" },
        { dayOff: 4, sh: 14, eh: 18, type: "available", title: "available" },
        { dayOff: 5, sh: 10, eh: 12, type: "event", title: "Brunch", loc: "Sqirl" },
        { dayOff: 6, sh: 15, eh: 18, type: "available", title: "available" },
        { dayOff: 7, sh: 8, eh: 10, type: "available", title: "available" },
        { dayOff: 8, sh: 7, eh: 8, type: "event", title: "Pilates Class", loc: "Studio 10" },
        { dayOff: 9, sh: 15, eh: 18, type: "available", title: "available" },
        { dayOff: 10, sh: 14, eh: 16, type: "event", title: "Gallery Visit", loc: "LACMA" },
        { dayOff: 11, sh: 18, eh: 21, type: "event", title: "Rooftop Drinks", loc: "The NoMad Hotel" },
        { dayOff: 12, sh: 10, eh: 12, type: "event", title: "Saturday Brunch", loc: "République" },
        { dayOff: 14, sh: 6, eh: 7, type: "event", title: "Morning Pilates", loc: "Studio B" },
        { dayOff: 15, sh: 14, eh: 17, type: "available", title: "available" },
        { dayOff: 16, sh: 18, eh: 20, type: "event", title: "Book Club", loc: "Barnes & Noble" },
        { dayOff: 17, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 18, sh: 19, eh: 21, type: "event", title: "Dinner with friends", loc: "Bavel" },
        { dayOff: 19, sh: 10, eh: 12, type: "available", title: "available" },
        { dayOff: 20, sh: 15, eh: 18, type: "available", title: "available" },
      ],
    },
    {
      userId: bobId,
      events: [
        { dayOff: 0, sh: 7, eh: 8, type: "event", title: "Morning Run", loc: "Griffith Park" },
        { dayOff: 1, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 2, sh: 12, eh: 13, type: "event", title: "Lunch with Friends", loc: "Sweetgreen" },
        { dayOff: 3, sh: 18, eh: 21, type: "event", title: "Brewery Tour", loc: "Angel City Brewery", share: true },
        { dayOff: 4, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 5, sh: 8, eh: 12, type: "event", title: "Hiking Trip", loc: "Echo Mountain" },
        { dayOff: 7, sh: 7, eh: 8, type: "event", title: "Morning Run", loc: "Griffith Park" },
        { dayOff: 8, sh: 10, eh: 11, type: "unavailable", title: "Busy" },
        { dayOff: 9, sh: 12, eh: 13, type: "available", title: "available" },
        { dayOff: 10, sh: 18, eh: 20, type: "event", title: "Trivia Night", loc: "The Roost" },
        { dayOff: 11, sh: 14, eh: 17, type: "available", title: "available" },
        { dayOff: 12, sh: 10, eh: 14, type: "event", title: "Farmers Market", loc: "Hollywood Farmers Market" },
        { dayOff: 14, sh: 7, eh: 8, type: "event", title: "Morning Run", loc: "Griffith Park" },
        { dayOff: 15, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 16, sh: 18, eh: 20, type: "event", title: "Climbing Gym", loc: "Sender One" },
        { dayOff: 17, sh: 12, eh: 14, type: "available", title: "available" },
        { dayOff: 18, sh: 17, eh: 19, type: "available", title: "available" },
        { dayOff: 19, sh: 8, eh: 12, type: "event", title: "Hiking Trip", loc: "Eaton Canyon" },
        { dayOff: 20, sh: 14, eh: 16, type: "available", title: "available" },
      ],
    },
    {
      userId: carolId,
      events: [
        { dayOff: 0, sh: 9, eh: 10, type: "event", title: "Morning Yoga", loc: "Core Power Yoga" },
        { dayOff: 1, sh: 14, eh: 16, type: "available", title: "available" },
        { dayOff: 2, sh: 19, eh: 21, type: "event", title: "Game Night", loc: "Home" },
        { dayOff: 3, sh: 12, eh: 13, type: "event", title: "Lunch Date", loc: "Sweetgreen" },
        { dayOff: 4, sh: 16, eh: 18, type: "available", title: "available" },
        { dayOff: 5, sh: 11, eh: 14, type: "event", title: "Cooking Class", loc: "Sur La Table" },
        { dayOff: 7, sh: 9, eh: 10, type: "event", title: "Morning Yoga", loc: "Core Power Yoga" },
        { dayOff: 8, sh: 12, eh: 14, type: "available", title: "available" },
        { dayOff: 9, sh: 18, eh: 20, type: "event", title: "Pottery Class", loc: "LA Pottery" },
        { dayOff: 10, sh: 13, eh: 16, type: "available", title: "available" },
        { dayOff: 11, sh: 19, eh: 22, type: "event", title: "Concert", loc: "Hollywood Bowl", share: true },
        { dayOff: 12, sh: 9, eh: 12, type: "event", title: "Yoga Retreat", loc: "Malibu" },
        { dayOff: 14, sh: 9, eh: 10, type: "event", title: "Morning Yoga", loc: "Core Power Yoga" },
        { dayOff: 15, sh: 12, eh: 14, type: "available", title: "available" },
        { dayOff: 16, sh: 18, eh: 20, type: "event", title: "Pottery Class", loc: "LA Pottery" },
        { dayOff: 17, sh: 14, eh: 16, type: "available", title: "available" },
        { dayOff: 18, sh: 16, eh: 18, type: "available", title: "available" },
        { dayOff: 19, sh: 11, eh: 14, type: "event", title: "Cooking Class", loc: "Sur La Table" },
        { dayOff: 20, sh: 10, eh: 13, type: "available", title: "available" },
      ],
    },
    {
      userId: davidId,
      events: [
        { dayOff: 0, sh: 6, eh: 7, type: "event", title: "Gym", loc: "LA Fitness" },
        { dayOff: 1, sh: 12, eh: 13, type: "available", title: "available" },
        { dayOff: 2, sh: 6, eh: 7, type: "event", title: "Gym", loc: "LA Fitness" },
        { dayOff: 3, sh: 12, eh: 13, type: "event", title: "Lunch with Friends", loc: "Tender Greens" },
        { dayOff: 4, sh: 6, eh: 7, type: "event", title: "Gym", loc: "LA Fitness" },
        { dayOff: 5, sh: 9, eh: 12, type: "event", title: "Tennis", loc: "Griffith Park Courts" },
        { dayOff: 6, sh: 14, eh: 17, type: "available", title: "available" },
        { dayOff: 7, sh: 6, eh: 7, type: "event", title: "Gym", loc: "LA Fitness" },
        { dayOff: 8, sh: 12, eh: 13, type: "available", title: "available" },
        { dayOff: 9, sh: 17, eh: 19, type: "event", title: "Soccer", loc: "Exposition Park" },
        { dayOff: 10, sh: 7, eh: 8, type: "event", title: "Morning Swim", loc: "Culver City Plunge" },
        { dayOff: 11, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 12, sh: 8, eh: 12, type: "event", title: "Golf", loc: "Rancho Park Golf" },
        { dayOff: 14, sh: 6, eh: 7, type: "event", title: "Gym", loc: "LA Fitness" },
        { dayOff: 15, sh: 12, eh: 13, type: "available", title: "available" },
        { dayOff: 16, sh: 6, eh: 7, type: "event", title: "Gym", loc: "LA Fitness" },
        { dayOff: 17, sh: 17, eh: 19, type: "event", title: "Soccer", loc: "Exposition Park" },
        { dayOff: 18, sh: 9, eh: 12, type: "available", title: "available" },
        { dayOff: 19, sh: 8, eh: 11, type: "event", title: "Tennis", loc: "Griffith Park Courts" },
        { dayOff: 20, sh: 14, eh: 17, type: "available", title: "available" },
      ],
    },
    {
      userId: emmaId,
      events: [
        { dayOff: 0, sh: 8, eh: 11, type: "available", title: "available" },
        { dayOff: 1, sh: 7, eh: 8, type: "event", title: "Pilates Class", loc: "Studio 10" },
        { dayOff: 2, sh: 15, eh: 18, type: "available", title: "available" },
        { dayOff: 3, sh: 14, eh: 16, type: "event", title: "Gallery Visit", loc: "LACMA" },
        { dayOff: 4, sh: 18, eh: 21, type: "event", title: "Rooftop Drinks", loc: "The NoMad Hotel" },
        { dayOff: 5, sh: 10, eh: 12, type: "event", title: "Saturday Brunch", loc: "République" },
        { dayOff: 6, sh: 13, eh: 16, type: "available", title: "available" },
        { dayOff: 7, sh: 9, eh: 11, type: "available", title: "available" },
        { dayOff: 8, sh: 17, eh: 19, type: "event", title: "Spin Class", loc: "SoulCycle" },
        { dayOff: 9, sh: 12, eh: 13, type: "available", title: "available" },
        { dayOff: 10, sh: 19, eh: 21, type: "event", title: "Dinner with friends", loc: "Bestia" },
        { dayOff: 11, sh: 10, eh: 14, type: "available", title: "available" },
        { dayOff: 12, sh: 11, eh: 13, type: "event", title: "Brunch", loc: "Sqirl" },
        { dayOff: 14, sh: 9, eh: 11, type: "available", title: "available" },
        { dayOff: 15, sh: 7, eh: 8, type: "event", title: "Pilates Class", loc: "Studio 10" },
        { dayOff: 16, sh: 15, eh: 18, type: "available", title: "available" },
        { dayOff: 17, sh: 17, eh: 19, type: "event", title: "Spin Class", loc: "SoulCycle" },
        { dayOff: 18, sh: 12, eh: 14, type: "available", title: "available" },
        { dayOff: 19, sh: 19, eh: 21, type: "event", title: "Dinner with friends", loc: "Bestia" },
        { dayOff: 20, sh: 13, eh: 16, type: "available", title: "available" },
      ],
    },
  ];

  let friendEventCount = 0;
  for (const { userId: friendId, events } of friendSchedules) {
    // Skip if friend already has events (prevents doubles when Ned seed ran first)
    const [existingFriendEvent] = await db.select().from(calendarEntries)
      .where(eq(calendarEntries.userId, friendId)).limit(1);
    if (existingFriendEvent) {
      log.push(`Skipping friend ${friendId} — already has events`);
      continue;
    }
    for (const ev of events) {
      const start = d(ev.dayOff, ev.sh, ev.sm ?? 0);
      const end = d(ev.dayOff, ev.eh, ev.em ?? 0);
      await db.insert(calendarEntries).values({
        userId: friendId,
        type: ev.type,
        title: ev.title,
        startTime: start,
        endTime: end,
        location: ev.loc ?? null,
        // Unified model: visible = joinable, so friend events are open to join
        openToJoin: ev.type === "event",
        allowGuestsToShare: ev.type === "event" && !!ev.share,
        visibility: "all_friends",
      });
      friendEventCount++;
    }
  }
  log.push(`Created ${friendEventCount} events across 5 friends`);
  log.push("✅ knock-demo seeding complete!");
  return log;
}

export async function removeKnockDemoData(): Promise<string[]> {
  const log: string[] = [];

  const [demoUser] = await db.select().from(users).where(eq(users.email, KNOCK_DEMO_EMAIL)).limit(1);
  if (!demoUser) {
    log.push("Demo user not found — nothing to remove.");
    return log;
  }
  const DEMO_ID = demoUser.id;

  // Remove demo user's events and attendee rows
  const demoEntries = await db.select().from(calendarEntries).where(eq(calendarEntries.userId, DEMO_ID));
  for (const entry of demoEntries) {
    await db.delete(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
  }
  await db.delete(calendarEntries).where(eq(calendarEntries.userId, DEMO_ID));

  // Remove ALL friend events (clears both old Ned-seed events and knock-demo events)
  const friendIds = KD_FRIENDS.map(f => f.id);
  for (const friendId of friendIds) {
    const friendEntries = await db.select().from(calendarEntries)
      .where(eq(calendarEntries.userId, friendId));
    for (const entry of friendEntries) {
      await db.delete(eventAttendees).where(eq(eventAttendees.entryId, entry.id));
      await db.delete(calendarEntries).where(eq(calendarEntries.id, entry.id));
    }
    // Remove attendee rows where friend joined demo user's events
    await db.delete(eventAttendees).where(eq(eventAttendees.userId, friendId));
  }
  log.push(`Cleared all events for ${friendIds.length} friends`);

  // Remove friendships between demo user and these friends
  for (const friendId of friendIds) {
    await db.delete(friendships).where(
      and(eq(friendships.requesterId, DEMO_ID), eq(friendships.receiverId, friendId))
    );
  }

  log.push("✅ knock-demo data removed.");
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

  const demoTitles = ["Morning Run 🏃", "Team Standup", "Coffee Catch-up ☕", "Lunch with Alice", "Open for plans", "Free morning ☀️", "Coffee with Bob", "Family Dinner 🍕", "Yoga Class 🧘", "Team Lunch 🥗", "Lunch with Friends 🥗", "Free afternoon", "Happy Hour 🍻", "Doctor Appointment", "Busy", "WFH - free to chat", "Free to hang out", "Basketball 🏀", "Free all morning! 🎉", "Lunch with Grace", "Date Night 🌙", "Weekend Brunch 🥞", "Free Saturday afternoon", "Game Night 🎲", "Sleeping in 😴", "Sunday afternoon free", "Family Game Night 🏡"];

  for (const ev of nedEvents) {
    if (demoTitles.includes(ev.title)) {
      await db.delete(eventAttendees).where(eq(eventAttendees.entryId, ev.id));
      await db.delete(calendarEntries).where(eq(calendarEntries.id, ev.id));
    }
  }

  log.push(`✅ Demo data removed`);
  return log;
}
