export type VideoStatus = "submitted" | "ready" | "queued" | "uploaded" | "live";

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
  partners: Person[];
  ownerEmail: string;
  editorEmails: string[];
  partnerEmails: string[];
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

export interface VideoRecord {
  id: string;
  editorId: string;
  editorEmail: string;
  editorName: string;
  partnerId: string | null;
  partnerEmail: string | null;
  partnerName: string | null;
  title: string;
  uploadDate: string | null;
  submittedAt: string;
  views: number;
  revenueCents: number;
  status: VideoStatus;
  fileName: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  youtube: YouTubeMeta;
  createdAt: string;
  updatedAt: string;
}

export type VideoPatch = Partial<Omit<VideoRecord, "id" | "createdAt">>;

export type Role = "owner" | "editor" | "partner" | "none";
