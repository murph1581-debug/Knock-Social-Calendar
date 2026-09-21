import * as React from "react";
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { EventAudience, getEventAudienceLabel } from "./EventAudience";

const base = {
  id: 1, type: "event", visibility: "all_friends", userId: "host",
  visibleToFriendIds: null, allowGuestsToShare: false,
} as const;

test("all-friends wording is based on the setting, never an audience count", () => {
  assert.equal(getEventAudienceLabel({ ...base, audienceCount: 2 }),
    "Visible to all of the host’s friends");
});

test("selected count deduplicates friends and excludes the host", () => {
  assert.equal(getEventAudienceLabel({
    ...base, visibility: "specific_friends",
    visibleToFriendIds: ["host", "friend-1", "friend-2", "friend-1"],
  }), "Visible to 2 of the host’s friends");
});

test("group audience uses server count, not attendee count or a guessed zero", () => {
  assert.equal(getEventAudienceLabel({ ...base, visibility: "specific_group", audienceCount: 5 }),
    "Visible to 5 of the host’s friends");
  assert.equal(getEventAudienceLabel({ ...base, visibility: "specific_group" }),
    "Visible to a selected group of the host’s friends");
});

test("guest sharing is disclosed separately, without an audience name list", () => {
  const html = renderToStaticMarkup(<EventAudience event={{
    ...base, visibility: "specific_friends", visibleToFriendIds: ["private-friend-id"],
    allowGuestsToShare: true,
  }} />);
  assert.match(html, /Visible to 1 of the host’s friends/);
  assert.match(html, /Guests can share with their friends/);
  assert.doesNotMatch(html, /private-friend-id|See list/);
  assert.doesNotMatch(renderToStaticMarkup(<EventAudience event={base} />), /Guests can share/);
});

test("private settings do not claim guest sharing; masked blocks show no audience", () => {
  assert.doesNotMatch(renderToStaticMarkup(<EventAudience event={{
    ...base, visibility: "only_me", allowGuestsToShare: true,
  }} />), /Guests can share/);
  assert.equal(renderToStaticMarkup(<EventAudience event={{ ...base, isMasked: true }} />), "");
  assert.equal(getEventAudienceLabel({ ...base, type: "available" }), null);
});

test("mutual friend list starts closed with an accessible link-style button", () => {
  const html = renderToStaticMarkup(<EventAudience event={base} />);
  assert.match(html, /See mutual/);
  assert.doesNotMatch(html, /See mutual friends/);
  assert.match(html, /type="button"/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /mutual-audience-list/);
});

test("compact audience labels fit alongside the mutual link", () => {
  assert.equal(getEventAudienceLabel(base, true), "Visible to all friends");
  assert.equal(getEventAudienceLabel({ ...base, visibility: "specific_friends", audienceCount: 5 }, true), "Visible to 5 friends");
  assert.equal(getEventAudienceLabel({ ...base, type: "available" }, true), null);
});