import { test } from "node:test";
import assert from "node:assert/strict";
import { eventFormSchema, sharingChoiceMessage } from "./event-form-schema";

const event = {
  type: "event", title: "Sharing test",
  startTime: "2026-10-03T18:00", endTime: "2026-10-03T22:00",
};

test("new events must explicitly choose a sharing permission", () => {
  for (const allowGuestsToShare of [null, undefined]) {
    const result = eventFormSchema.safeParse({ ...event, allowGuestsToShare });
    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.error.issues.some(issue =>
        issue.path[0] === "allowGuestsToShare" && issue.message === sharingChoiceMessage));
    }
  }
});

test("both Yes and No are valid and retain their saved boolean", () => {
  for (const allowGuestsToShare of [true, false]) {
    const parsed = eventFormSchema.parse({ ...event, allowGuestsToShare });
    assert.equal(parsed.allowGuestsToShare, allowGuestsToShare);
  }
});

test("availability and blocked time do not require a sharing choice", () => {
  for (const type of ["available", "unavailable"]) {
    assert.equal(eventFormSchema.safeParse({ ...event, type, title: "", allowGuestsToShare: null }).success, true);
  }
});

test("changing an availability entry to an event requires a choice", () => {
  const available = eventFormSchema.parse({ ...event, type: "available" });
  assert.equal(eventFormSchema.safeParse({ ...available, type: "event" }).success, false);
});