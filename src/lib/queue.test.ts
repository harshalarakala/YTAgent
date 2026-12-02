import { parseLinkInput } from "./format";
import { scheduleTooSoon } from "./posting";
import { isAwaitingUpload, isOpenLink, isWaitingToPost, needsChanges } from "./stats";
import { InspirationRecord, VideoRecord } from "../types";

function cut(patch: Partial<VideoRecord>): VideoRecord {
  return {
    status: "submitted",
    review: { state: "pending", note: "", reviewerEmail: null, reviewedAt: null },
    youtube: { uploadState: "not_started" },
    ...patch,
  } as VideoRecord;
}

function link(status: InspirationRecord["status"]): InspirationRecord {
  return { status } as InspirationRecord;
}

test("a submitted or ready cut stays in the queue until it is on YouTube", () => {
  expect(isAwaitingUpload(cut({ status: "submitted" }))).toBe(true);
  expect(isAwaitingUpload(cut({ status: "ready" }))).toBe(true);
  expect(isAwaitingUpload(cut({ status: "queued" }))).toBe(true);
  expect(isAwaitingUpload(cut({ status: "live" }))).toBe(false);
  expect(isAwaitingUpload(cut({ status: "uploaded" }))).toBe(false);
});

test("changes requested leave the post list and stay with the editor", () => {
  const waiting = cut({ review: { state: "changes_requested", note: "Trim the intro", reviewerEmail: null, reviewedAt: null } });
  expect(needsChanges(waiting)).toBe(true);
  expect(isWaitingToPost(waiting)).toBe(false);
  expect(isWaitingToPost(cut({}))).toBe(true);
});

test("open queue links are the ones still assigned or being edited", () => {
  expect(isOpenLink(link("assigned"))).toBe(true);
  expect(isOpenLink(link("in_progress"))).toBe(true);
  expect(isOpenLink(link("submitted"))).toBe(false);
  expect(isOpenLink(link("skipped"))).toBe(false);
});

test("a queue link must be a full http address", () => {
  expect(parseLinkInput("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toMatch(/^https:\/\/www.youtube.com\/shorts\/dQw4w9WgXcQ/);
  expect(parseLinkInput("youtube.com/shorts/dQw4w9WgXcQ")).toBeNull();
  expect(parseLinkInput("https://")).toBeNull();
});

test("a schedule under 15 minutes is rejected, and posting now is an empty time", () => {
  const now = Date.parse("2026-12-02T21:00:00.000Z");
  expect(scheduleTooSoon(new Date(now + 14 * 60 * 1000).toISOString(), now)).toBe(true);
  expect(scheduleTooSoon(new Date(now + 15 * 60 * 1000).toISOString(), now)).toBe(false);
  expect(scheduleTooSoon("not-a-time", now)).toBe(true);
});
