import { activePeople } from "../config/defaults";
import { pacificMonth } from "./money";
import { emptyYouTube } from "../services/dashboardService";
import { shortsUrl } from "../services/youtubeUpload";
import { AdjustmentRecord, DashboardConfig, InspirationRecord, PaymentRecord, Person, VideoRecord, YouTubeConnectionStatus } from "../types";

/** Sample Pay shows the first active editor at this rate, with two locked shorts. */
export const SAMPLE_EDITOR_RATE_CENTS = 500;

export function sampleRateCents(editorId: string, editors: Person[]): number | null {
  const first = activePeople(editors)[0];
  return first && first.id === editorId ? SAMPLE_EDITOR_RATE_CENTS : null;
}

const TITLES = ["Engine sounds quiz", "Guess the redline", "Name that badge", "Top speed or not", "Which year is it", "Spot the fake"];
const LINKS = ["abc123", "def456", "ghi789", "jkl012", "mno345", "pqr678"];

function daysAgo(days: number, hour = 15): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function sampleVideo(editor: Person, index: number, offset: number, config: DashboardConfig, lockRate = false): VideoRecord {
  const live = index > 0;
  const submittedAt = daysAgo(index * 2 + offset);
  const views = live ? 6000 + ((offset + 1) * 7919 * index) % 30000 : 0;
  return {
    id: `sample-video-${editor.id}-${index}`,
    editorId: editor.id,
    editorEmail: editor.email.toLowerCase(),
    editorName: editor.name,
    inspirationId: null,
    inspirationUrl: shortsUrl(LINKS[(index + offset) % LINKS.length]),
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
    revenueSource: live ? "youtube" : "manual",
    revenueManualCents: null,
    revenueByMonth: live
      ? {
          [pacificMonth(daysAgo(index + 1)) ?? ""]: Math.round(views * 0.05),
          [pacificMonth(daysAgo(0)) ?? ""]: Math.round(views * 0.09),
        }
      : {},
    youtube: {
      ...emptyYouTube(config.channel.channelId),
      videoId: live ? `sampleVid${offset}${index}` : null,
      url: live ? shortsUrl(`sampleVid${offset}${index}`) : null,
      privacyStatus: live ? "public" : null,
      publishedAt: live ? daysAgo(index * 2 + offset, 18) : null,
      uploadState: live ? "uploaded" : "not_started",
      linkedBy: live ? "upload" : null,
      likes: live ? Math.round(views * 0.04) : 0,
      comments: live ? Math.round(views * 0.002) : 0,
      syncedAt: live ? daysAgo(0, 12) : null,
    },
    tracking: "active",
    editorPayCents: lockRate ? SAMPLE_EDITOR_RATE_CENTS : null,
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
    url: shortsUrl(LINKS[(index + offset + 3) % LINKS.length]),
    note: index === 0 ? "Same pacing, swap in JDM cars" : "",
    status: index === 1 ? "in_progress" : "assigned",
    videoId: null,
    createdAt,
    updatedAt: createdAt,
  };
}

export function sampleYouTubeStatus(config: DashboardConfig): YouTubeConnectionStatus {
  const synced = activePeople(config.editors).length * 2;
  return {
    connected: true,
    channelId: config.channel.channelId,
    channelTitle: config.channel.name,
    connectedAt: daysAgo(7, 10),
    canUpload: true,
    canReadRevenue: true,
    lastSyncAt: daysAgo(0, 12),
    lastSyncSummary: { linked: 0, imported: 1, updated: synced, missing: 0, revenueUpdated: synced, revenueNote: null },
    lastError: null,
    revenueNote: null,
  };
}

function samplePayment(editor: Person, config: DashboardConfig): PaymentRecord {
  const paidAt = daysAgo(0, 16);
  return {
    id: `sample-payment-${editor.id}`,
    editorId: editor.id,
    editorEmail: editor.email.toLowerCase(),
    editorName: editor.name,
    amountCents: 1000,
    paidAt,
    method: "paypal",
    note: "Sample payment",
    createdBy: config.ownerEmail,
    createdAt: paidAt,
  };
}

function sampleAdjustment(editor: Person, config: DashboardConfig): AdjustmentRecord {
  const createdAt = daysAgo(0, 11);
  return {
    id: `sample-adjustment-${editor.id}`,
    editorId: editor.id,
    editorEmail: editor.email.toLowerCase(),
    editorName: editor.name,
    amountCents: 200,
    note: "Weekend rush",
    createdBy: config.ownerEmail,
    createdAt,
  };
}

export function buildSampleData(config: DashboardConfig): {
  videos: VideoRecord[];
  inspirations: InspirationRecord[];
  payments: PaymentRecord[];
  adjustments: AdjustmentRecord[];
} {
  const editors = activePeople(config.editors);
  const claimed = editors.flatMap((editor, offset) =>
    [0, 1, 2].map((index) => sampleVideo(editor, index, offset, config, offset === 0 && index > 0))
  );
  const unclaimed = editors[0]
    ? [
        {
          ...sampleVideo(editors[0], 1, 9, config),
          id: "sample-unclaimed",
          editorId: "",
          editorEmail: "",
          editorName: "",
          title: "Unclaimed short",
          tracking: "active" as const,
          editorPayCents: null,
        },
        {
          ...sampleVideo(editors[0], 2, 9, config),
          id: "sample-untracked",
          editorId: "",
          editorEmail: "",
          editorName: "",
          title: "Short from before the dashboard",
          tracking: "untracked" as const,
          editorPayCents: null,
        },
      ]
    : [];
  const first = editors[0];
  if (first) {
    claimed
      .filter((video) => video.editorId === first.id && video.editorPayCents != null)
      .forEach((video, index) => {
        video.uploadDate = daysAgo(index, 18);
      });
  }
  return {
    videos: [...claimed, ...unclaimed],
    inspirations: editors.flatMap((editor, offset) => [0, 1].map((index) => sampleLink(editor, index, offset))),
    payments: first ? [samplePayment(first, config)] : [],
    adjustments: first ? [sampleAdjustment(first, config)] : [],
  };
}
