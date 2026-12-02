export type VideoStatus = "submitted" | "ready" | "queued" | "uploaded" | "live";

export type ReviewState = "pending" | "approved" | "changes_requested";

export type InspirationStatus = "assigned" | "in_progress" | "submitted" | "skipped";

export type YouTubeUploadState =
  | "not_started"
  | "writing"
  | "queued"
  | "uploading"
  | "uploaded"
  | "failed";

export type YouTubePrivacy = "public" | "unlisted" | "private";

/** Rate for one editor. Partners have none. Missing on config docs saved before pay existed. */
export interface EditorPay {
  perShortCents: number;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  active: boolean;
  pay?: EditorPay;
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

export type YouTubeLinkSource = "upload" | "manual" | "auto_match" | "import";

export type RevenueSource = "manual" | "youtube";

/** Active shorts belong to an editor or are waiting to be claimed. Untracked shorts predate this dashboard. */
export type TrackingState = "active" | "untracked";

export interface YouTubeMeta {
  videoId: string | null;
  url: string | null;
  channelId: string;
  title: string | null;
  description: string | null;
  privacyStatus: YouTubePrivacy | null;
  publishAt: string | null;
  publishedAt: string | null;
  uploadState: YouTubeUploadState;
  uploadError: string | null;
  queuedAt: string | null;
  uploadStartedAt: string | null;
  linkedBy: YouTubeLinkSource | null;
  likes: number;
  comments: number;
  syncedAt: string | null;
}

export interface YouTubeSyncSummary {
  linked: number;
  imported: number;
  updated: number;
  missing: number;
  revenueUpdated: number;
  revenueNote: string | null;
}

export interface ChannelMonth {
  month: string;
  revenueCents: number;
  views: number;
  partial: boolean;
}

export interface ChannelFinance {
  available: boolean;
  currency: string;
  timezone: string;
  updatedAt: string | null;
  months: ChannelMonth[];
  note: string | null;
}

export interface YouTubeConnectionStatus {
  connected: boolean;
  channelId: string;
  channelTitle: string;
  connectedAt: string | null;
  canUpload: boolean;
  canReadRevenue: boolean;
  lastSyncAt: string | null;
  lastSyncSummary: YouTubeSyncSummary | null;
  lastError: string | null;
  revenueNote: string | null;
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
  /** Missing on older documents. Those stay active. */
  tracking: TrackingState;
  inspirationId: string | null;
  inspirationUrl: string | null;
  title: string;
  uploadDate: string | null;
  submittedAt: string;
  views: number;
  revenueCents: number;
  revenueSource: RevenueSource;
  /** The hand-entered revenue that YouTube's figure replaced, if any. */
  revenueManualCents: number | null;
  /** YouTube earnings by Pacific-Time month, in cents. Absent until a sync has run. */
  revenueByMonth: Record<string, number>;
  status: VideoStatus;
  review: ReviewMeta;
  fileName: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  youtube: YouTubeMeta;
  /** Cents locked onto this short. Null or missing until the owner locks a rate. */
  editorPayCents?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type PayMethod = "paypal" | "wise" | "bank" | "other";

export interface PaymentRecord {
  id: string;
  editorId: string;
  editorEmail: string;
  editorName: string;
  amountCents: number;
  paidAt: string;
  method: PayMethod;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface AdjustmentRecord {
  id: string;
  editorId: string;
  editorEmail: string;
  editorName: string;
  amountCents: number;
  note: string;
  createdBy: string;
  createdAt: string;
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
