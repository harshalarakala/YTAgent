import { activePeople } from "../config/defaults";
import { DashboardConfig, InspirationRecord, Person, VideoRecord } from "../types";

const TITLES = ["Engine sounds quiz", "Guess the redline", "Name that badge", "Top speed or not", "Which year is it", "Spot the fake"];
const LINKS = ["abc123", "def456", "ghi789", "jkl012", "mno345", "pqr678"];

function daysAgo(days: number, hour = 15): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function sampleVideo(editor: Person, index: number, offset: number, config: DashboardConfig): VideoRecord {
  const live = index > 0;
  const submittedAt = daysAgo(index * 2 + offset);
  const views = live ? 6000 + ((offset + 1) * 7919 * index) % 30000 : 0;
  return {
    id: `sample-video-${editor.id}-${index}`,
    editorId: editor.id,
    editorEmail: editor.email.toLowerCase(),
    editorName: editor.name,
    inspirationId: null,
    inspirationUrl: `https://www.youtube.com/shorts/${LINKS[(index + offset) % LINKS.length]}`,
    title: TITLES[(index * 2 + offset) % TITLES.length],
    uploadDate: live ? daysAgo(index * 2 + offset, 18) : null,
    submittedAt,
    views,
    revenueCents: live ? Math.round(views * 0.14) : 0,
    status: live ? "live" : "submitted",
    review: live
      ? { state: "approved", note: "", reviewerEmail: config.ownerEmail, reviewedAt: submittedAt }
      : offset === 0
        ? { state: "changes_requested", note: "Trim the intro to under 2 seconds.", reviewerEmail: config.ownerEmail, reviewedAt: submittedAt }
        : { state: "pending", note: "", reviewerEmail: null, reviewedAt: null },
    fileName: `sample-${index + 1}.mp4`,
    storagePath: "",
    contentType: "video/mp4",
    sizeBytes: 8_000_000 + index * 1_500_000,
    youtube: {
      videoId: live ? `sample${offset}${index}` : null,
      channelId: config.channel.channelId,
      privacyStatus: live ? "public" : null,
      publishAt: null,
      uploadState: live ? "uploaded" : "not_started",
      uploadError: null,
      queuedAt: null,
    },
    createdAt: submittedAt,
    updatedAt: submittedAt,
  };
}

function sampleLink(editor: Person, index: number, offset: number): InspirationRecord {
  const createdAt = daysAgo(1, 9 + index);
  return {
    id: `sample-link-${editor.id}-${index}`,
    editorId: editor.id,
    editorEmail: editor.email.toLowerCase(),
    editorName: editor.name,
    url: `https://www.youtube.com/shorts/${LINKS[(index + offset + 3) % LINKS.length]}`,
    note: index === 0 ? "Same pacing, swap in JDM cars" : "",
    status: index === 1 ? "in_progress" : "assigned",
    videoId: null,
    createdAt,
    updatedAt: createdAt,
  };
}

export function buildSampleData(config: DashboardConfig): { videos: VideoRecord[]; inspirations: InspirationRecord[] } {
  const editors = activePeople(config.editors);
  return {
    videos: editors.flatMap((editor, offset) => [0, 1, 2].map((index) => sampleVideo(editor, index, offset, config))),
    inspirations: editors.flatMap((editor, offset) => [0, 1].map((index) => sampleLink(editor, index, offset))),
  };
}
