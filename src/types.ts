export type VideoStatus = "submitted" | "ready" | "queued" | "uploaded" | "live";

export type ReviewState = "pending" | "approved" | "changes_requested";

export type InspirationStatus = "assigned" | "in_progress" | "submitted" | "skipped";

export type YouTubeUploadState =
  | "not_started"
  | "queued"
  | "uploading"
  | "uploaded"
  | "failed";

export type YouTubePrivacy = "public" | "unlisted" | "private";

export interface Person {
  id: string;
  name: string;
  email: string;
  active: boolean;
}

export interface ChannelConfig {
  name: string;
  channelId: string;
  url: string;
}

export interface CadenceConfig {
  shortsPerEditorPerDay: number;
}

export interface DashboardConfig {
  channel: ChannelConfig;
  cadence: CadenceConfig;
  editors: Person[];
  managementPartners: Person[];
  ownerEmail: string;
  editorEmails: string[];
  managementPartnerEmails: string[];
}

export interface YouTubeMeta {
  videoId: string | null;
  channelId: string;
  privacyStatus: YouTubePrivacy | null;
  publishAt: string | null;
  uploadState: YouTubeUploadState;
  uploadError: string | null;
  queuedAt: string | null;
}

export interface ReviewMeta {
  state: ReviewState;
  note: string;
  reviewerEmail: string | null;
  reviewedAt: string | null;
}

export interface VideoRecord {
  id: string;
  editorId: string;
  editorEmail: string;
  editorName: string;
  inspirationId: string | null;
  inspirationUrl: string | null;
  title: string;
  uploadDate: string | null;
  submittedAt: string;
  views: number;
  revenueCents: number;
  status: VideoStatus;
  review: ReviewMeta;
  fileName: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  youtube: YouTubeMeta;
  createdAt: string;
  updatedAt: string;
}

export type VideoPatch = Partial<Omit<VideoRecord, "id" | "createdAt">>;

export interface InspirationRecord {
  id: string;
  editorId: string;
  editorEmail: string;
  editorName: string;
  url: string;
  note: string;
  status: InspirationStatus;
  videoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type InspirationPatch = Partial<Omit<InspirationRecord, "id" | "createdAt">>;

export type Role = "owner" | "editor" | "management_partner" | "none";
