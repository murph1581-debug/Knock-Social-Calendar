import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import type { CalendarEntry } from "@shared/schema";

// Importing the storage module constructs a pg Pool, but does not connect. Use a
// deliberately invalid local URL and mock every database operation below.
process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";

const { db } = await import("./db");
const { DatabaseStorage } = await import("./storage");

const entry = {
  id: 42,
  userId: "host",
  type: "event",
  visibility: "all_friends",
} as CalendarEntry;

afterEach(() => {
  mock.restoreAll();
});

function mockSelects(
  hostFriendships: Array<{ requesterId: string; receiverId: string }>,
  viewerFriendships: Array<{ requesterId: string; receiverId: string }>,
  userRows: Array<Record<string, unknown>> = [],
) {
  const projections: string[][] = [];
  let call = 0;

  mock.method(db as any, "select", (projection: Record<string, unknown>) => {
    const keys = Object.keys(projection);
    projections.push(keys);
    const result = call++ === 0
      ? hostFriendships
      : call === 2
        ? viewerFriendships
        : userRows.map(user => Object.fromEntries(keys.map(key => [key, user[key]])));

    return {
      from() {
        return {
          async where() {
            return result;
          },
        };
      },
    };
  });

  return projections;
}

test("mutual audience intersects both friendship directions and delegates visibility", async () => {
  const storage = new DatabaseStorage();
  const projections = mockSelects(
    [
      { requesterId: "host", receiverId: "attendee" },
      { requesterId: "shared", receiverId: "host" },
      { requesterId: "host", receiverId: "muted" },
      { requesterId: "host", receiverId: "host-only" },
      { requesterId: "host", receiverId: "viewer" },
    ],
    [
      { requesterId: "attendee", receiverId: "viewer" },
      { requesterId: "viewer", receiverId: "shared" },
      { requesterId: "muted", receiverId: "viewer" },
      { requesterId: "viewer", receiverId: "viewer-only" },
      { requesterId: "host", receiverId: "viewer" },
    ],
    [
      {
        id: "shared",
        username: "zoe",
        firstName: null,
        lastName: null,
        profileImageUrl: "/zoe.png",
        email: "must-not-leak@example.com",
      },
      {
        id: "attendee",
        username: "amy-user",
        firstName: "Amy",
        lastName: "Able",
        profileImageUrl: null,
        email: "must-not-leak-either@example.com",
      },
    ],
  );

  const visibilityCalls: string[] = [];
  mock.method(storage, "canViewerSeeEntry", async (_entry, candidateId) => {
    visibilityCalls.push(candidateId);
    // "attendee" and "shared" model canonical attendance/share overrides;
    // "muted" models a candidate denied by canonical visibility.
    return candidateId === "attendee" || candidateId === "shared";
  });

  const result = await storage.getMutualEventAudience(entry, "viewer");

  assert.deepEqual(new Set(visibilityCalls), new Set(["attendee", "shared", "muted"]));
  assert.deepEqual(result, [
    {
      id: "attendee",
      username: "amy-user",
      firstName: "Amy",
      lastName: "Able",
      profileImageUrl: null,
    },
    {
      id: "shared",
      username: "zoe",
      firstName: null,
      lastName: null,
      profileImageUrl: "/zoe.png",
    },
  ]);
  assert.deepEqual(projections[2], [
    "id",
    "username",
    "firstName",
    "lastName",
    "profileImageUrl",
  ]);
  assert.ok(result.every(user => !("email" in user)));
  assert.ok(!visibilityCalls.includes("host"));
  assert.ok(!visibilityCalls.includes("viewer"));
  assert.ok(!visibilityCalls.includes("host-only"));
  assert.ok(!visibilityCalls.includes("viewer-only"));
});

test("mutual audience returns empty without querying users when intersection is empty", async () => {
  const storage = new DatabaseStorage();
  const projections = mockSelects(
    [{ requesterId: "host", receiverId: "host-only" }],
    [{ requesterId: "viewer", receiverId: "viewer-only" }],
  );
  const visibility = mock.method(storage, "canViewerSeeEntry", async () => true);

  assert.deepEqual(await storage.getMutualEventAudience(entry, "viewer"), []);
  assert.equal(visibility.mock.callCount(), 0);
  assert.equal(projections.length, 2);
});