import { InspirationRecord, VideoRecord } from "../types";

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

export function isOpenLink(item: InspirationRecord): boolean {
  return item.status === "assigned" || item.status === "in_progress";
}
