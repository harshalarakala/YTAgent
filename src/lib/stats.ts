import { activePeople } from "../config/defaults";
import { InspirationRecord, Person, VideoRecord } from "../types";

type EditorOwned = Pick<VideoRecord, "editorId" | "editorName" | "editorEmail">;

/** Active editors, then any inactive or removed editor who still owns one of `records`. */
export function editorRoster(configured: Person[], records: EditorOwned[]): Person[] {
  const roster = activePeople(configured);
  const seen = new Set(roster.map((person) => person.id));
  for (const record of records) {
    if (!record.editorId || seen.has(record.editorId)) continue;
    seen.add(record.editorId);
    roster.push(
      configured.find((person) => person.id === record.editorId) ?? {
        id: record.editorId,
        name: record.editorName,
        email: record.editorEmail,
        active: false,
      }
    );
  }
  return roster;
}

export function isUntracked(video: Pick<VideoRecord, "tracking">): boolean {
  return video.tracking === "untracked";
}

export function isUnclaimed(video: Pick<VideoRecord, "editorEmail" | "tracking">): boolean {
  return video.editorEmail.trim().length === 0 && !isUntracked(video);
}

export function assignmentLabel(video: Pick<VideoRecord, "editorEmail" | "editorName" | "tracking">): string {
  if (isUntracked(video)) return "Untracked";
  if (!video.editorEmail.trim()) return "Unclaimed";
  return video.editorName || "Editor";
}

export function editorLabel(editor: Person, configured: Person[]): string {
  if (editor.active) return editor.name;
  return configured.some((person) => person.id === editor.id) ? `${editor.name} (inactive)` : `${editor.name} (removed)`;
}

export interface Totals {
  views: number;
  revenueCents: number;
  count: number;
}

export function sumTotals(videos: VideoRecord[]): Totals {
  return videos.reduce<Totals>(
    (totals, video) => ({
      views: totals.views + video.views,
      revenueCents: totals.revenueCents + video.revenueCents,
      count: totals.count + 1,
    }),
    { views: 0, revenueCents: 0, count: 0 }
  );
}

export function totalsForEditor(videos: VideoRecord[], editorId: string): Totals {
  return sumTotals(videos.filter((video) => video.editorId === editorId));
}

export function runningViewsByVideo(videos: VideoRecord[]): Map<string, number> {
  const grouped = new Map<string, VideoRecord[]>();
  videos.forEach((video) => {
    const list = grouped.get(video.editorId) ?? [];
    list.push(video);
    grouped.set(video.editorId, list);
  });

  const running = new Map<string, number>();
  grouped.forEach((list) => {
    const ordered = [...list].sort((a, b) => chronology(a).localeCompare(chronology(b)));
    let total = 0;
    ordered.forEach((video) => {
      total += video.views;
      running.set(video.id, total);
    });
  });
  return running;
}

function chronology(video: VideoRecord): string {
  return video.uploadDate || video.submittedAt || video.createdAt;
}

export function compareNewest(a: VideoRecord, b: VideoRecord): number {
  return chronology(b).localeCompare(chronology(a));
}

export function isAwaitingUpload(video: VideoRecord): boolean {
  return video.status === "submitted" || video.status === "ready" || video.status === "queued";
}

/** Awaiting upload, but back with the editor until they resubmit. */
export function needsChanges(video: VideoRecord): boolean {
  return isAwaitingUpload(video) && video.review.state === "changes_requested";
}

export function isWaitingToPost(video: VideoRecord): boolean {
  return isAwaitingUpload(video) && video.review.state !== "changes_requested";
}

export function isOpenLink(item: InspirationRecord): boolean {
  return item.status === "assigned" || item.status === "in_progress";
}

/** Rolling window, including today. Not "days since this editor was added". */
const PACE_DAYS = 7;

const DUPLICATE_LINK = "Linked to another record too";

export interface EditorPace {
  delivered: number;
  expected: number;
  behind: boolean;
}

/** Local calendar day, YYYY-MM-DD, in the runtime timezone (the browser zone in the app). */
export function localDayKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function localDayFromIso(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return localDayKey(date);
}

/** The local day a short counts: the day it was posted, or the day it was submitted if it is not posted yet. */
export function deliveryDay(video: VideoRecord): string | null {
  return localDayFromIso(video.uploadDate) ?? localDayFromIso(video.submittedAt);
}

function isClaimed(video: VideoRecord): boolean {
  return video.editorEmail.trim().length > 0;
}

function isMarkedDuplicate(video: VideoRecord): boolean {
  return (video.youtube.uploadError ?? "").startsWith(DUPLICATE_LINK);
}

function rankKeeper(a: VideoRecord, b: VideoRecord): number {
  const claimed = (video: VideoRecord) => (video.editorEmail.trim() ? 0 : 1);
  const byClaim = claimed(a) - claimed(b);
  if (byClaim !== 0) return byClaim;
  const submitted = (video: VideoRecord) => (video.status === "submitted" ? 1 : 0);
  const byStatus = submitted(a) - submitted(b);
  if (byStatus !== 0) return byStatus;
  const byTime = (a.submittedAt || a.createdAt).localeCompare(b.submittedAt || b.createdAt);
  return byTime || a.id.localeCompare(b.id);
}

/**
 * Records that must not count. A second copy of the same YouTube video never counts.
 * A submitted cut that repeats an inspiration already on another record does not count either.
 */
function duplicateIds(videos: VideoRecord[]): Set<string> {
  const youtube = new Map<string, VideoRecord[]>();
  const inspiration = new Map<string, VideoRecord[]>();
  for (const video of videos) {
    if (video.youtube.videoId) {
      const list = youtube.get(video.youtube.videoId) ?? [];
      list.push(video);
      youtube.set(video.youtube.videoId, list);
    }
    if (video.inspirationId) {
      const list = inspiration.get(video.inspirationId) ?? [];
      list.push(video);
      inspiration.set(video.inspirationId, list);
    }
  }

  const ids = new Set<string>();
  const extras = (group: VideoRecord[], submittedOnly: boolean) => {
    if (group.length < 2) return;
    [...group]
      .sort(rankKeeper)
      .slice(1)
      .forEach((video) => {
        if (!submittedOnly || video.status === "submitted") ids.add(video.id);
      });
  };
  youtube.forEach((group) => extras(group, false));
  inspiration.forEach((group) => extras(group, true));
  return ids;
}

function deliveredForEditor(videos: VideoRecord[], editorId: string): VideoRecord[] {
  const duplicates = duplicateIds(videos);
  return videos.filter((video) => {
    if (video.editorId !== editorId || !isClaimed(video)) return false;
    if (duplicates.has(video.id) || isMarkedDuplicate(video)) return false;
    return deliveryDay(video) !== null;
  });
}

function trailingDayKeys(now: Date, days: number): Set<string> {
  const keys = new Set<string>();
  for (let offset = 0; offset < days; offset += 1) {
    keys.add(localDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)));
  }
  return keys;
}

/** Shorts this editor posted or submitted on one local calendar day. */
export function shortsOnLocalDay(videos: VideoRecord[], editorId: string, day: Date): number {
  const key = localDayKey(day);
  return deliveredForEditor(videos, editorId).filter((video) => deliveryDay(video) === key).length;
}

/** Shorts this editor delivered on the last 7 local days, including today. */
export function trailingShorts(videos: VideoRecord[], editorId: string, now = new Date()): number {
  const days = trailingDayKeys(now, PACE_DAYS);
  return deliveredForEditor(videos, editorId).filter((video) => {
    const day = deliveryDay(video);
    return day !== null && days.has(day);
  }).length;
}

/**
 * Pace over the last 7 local days, including today. Expected is cadence × 7.
 * Inactive editors are not scored. A daily target of 0 has no expected count and is never behind.
 */
export function paceForEditor(editor: Person, videos: VideoRecord[], shortsPerDay: number, now = new Date()): EditorPace | null {
  if (!editor.active) return null;
  const delivered = trailingShorts(videos, editor.id, now);
  const perDay = Number.isFinite(shortsPerDay) && shortsPerDay > 0 ? shortsPerDay : 0;
  if (perDay === 0) return { delivered, expected: 0, behind: false };
  const expected = perDay * PACE_DAYS;
  return { delivered, expected, behind: delivered < expected };
}

/** "This week 4 of 7, your time", "This week 2 of 7 · Behind, your time", or "No daily target". */
export function formatPace(pace: EditorPace): string {
  if (pace.expected <= 0) return "No daily target";
  const week = `This week ${pace.delivered} of ${pace.expected}`;
  return pace.behind ? `${week} · Behind, your time` : `${week}, your time`;
}
