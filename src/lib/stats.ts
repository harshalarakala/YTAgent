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
