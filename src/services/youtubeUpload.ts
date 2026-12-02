import { httpsCallable } from "firebase/functions";
import { DashboardConfig, VideoRecord, YouTubePrivacy, YouTubeSyncSummary } from "../types";
import { updateVideoFields } from "./dashboardService";
import { functions } from "./firebaseConfig";

export const DEFAULT_DESCRIPTION = "#shorts #trivia #rpmtrivia";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Accepts a bare id or any youtube.com/shorts, watch, youtu.be, embed, live, Studio, or nocookie embed link. */
export function parseYouTubeVideoId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (VIDEO_ID.test(value)) return value;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    const [, kind, id] = url.pathname.split("/");
    if (host === "youtu.be") return matchId(kind);
    if (host === "studio.youtube.com") return kind === "video" ? matchId(id) : null;
    if (host === "youtube-nocookie.com") return kind === "embed" ? matchId(id) : null;
    if (host !== "youtube.com" && host !== "music.youtube.com") return null;
    const fromQuery = url.searchParams.get("v");
    if (fromQuery) return matchId(fromQuery);
    return ["shorts", "embed", "live", "v"].includes(kind) ? matchId(id) : null;
  } catch {
    return null;
  }
}

function matchId(value: string | undefined): string | null {
  return value && VIDEO_ID.test(value) ? value : null;
}

export function shortsUrl(videoId: string): string {
  return `https://www.youtube.com/shorts/${videoId}`;
}

export function youtubeUrl(video: VideoRecord): string | null {
  if (video.youtube.url) return video.youtube.url;
  const fromId = video.youtube.videoId || (video.id.startsWith("yt_") ? video.id.slice(3) : "");
  return fromId ? shortsUrl(fromId) : null;
}

export interface PostOptions {
  privacyStatus: YouTubePrivacy;
  publishAt: string | null;
  title: string;
  description: string;
  /** Write the title and description on the server, then upload. */
  writeCopy?: boolean;
}

/** Queues the short; the ytagentPostQueuedShort Cloud Function uploads it from storagePath. */
export async function queueYouTubeUpload(video: VideoRecord, config: DashboardConfig, options: PostOptions): Promise<void> {
  await updateVideoFields(video.id, {
    status: "queued",
    "youtube.channelId": config.channel.channelId,
    "youtube.title": options.title.trim() || video.title,
    "youtube.description": options.writeCopy ? null : options.description,
    "youtube.privacyStatus": options.privacyStatus,
    "youtube.publishAt": options.publishAt,
    "youtube.uploadState": options.writeCopy ? "writing" : "queued",
    "youtube.copyState": options.writeCopy ? "pending" : "skipped",
    "youtube.uploadError": null,
    "youtube.queuedAt": new Date().toISOString(),
  });
}

/** Another record already linked to `videoId`, which would double count its views and revenue. */
export function linkedElsewhere(videos: VideoRecord[], video: VideoRecord, videoId: string): VideoRecord | null {
  return videos.find((other) => other.id !== video.id && other.youtube.videoId === videoId) ?? null;
}

export async function linkPostedVideo(video: VideoRecord, linkOrId: string, uploadDate: string | null, videos: VideoRecord[]): Promise<void> {
  const videoId = parseYouTubeVideoId(linkOrId);
  if (!videoId) throw new Error("That doesn't look like a YouTube link or video id.");
  const other = linkedElsewhere(videos, video, videoId);
  if (other) throw new Error(`Already linked to ${other.title}`);
  await updateVideoFields(video.id, {
    status: "uploaded",
    uploadDate: uploadDate ?? video.uploadDate ?? new Date().toISOString(),
    "youtube.videoId": videoId,
    "youtube.url": shortsUrl(videoId),
    "youtube.uploadState": "uploaded",
    "youtube.uploadError": null,
    "youtube.linkedBy": "manual",
  });
}

export const OAUTH_PENDING_KEY = "ytagent:oauthPending";

export async function connectYouTube(): Promise<void> {
  const result = await httpsCallable<{ returnTo: string }, { url: string }>(functions, "ytagentConnectYouTube")({
    returnTo: window.location.origin,
  });
  sessionStorage.setItem(OAUTH_PENDING_KEY, "1");
  window.location.assign(result.data.url);
}

export async function disconnectYouTube(): Promise<void> {
  await httpsCallable(functions, "ytagentDisconnectYouTube")();
}

export async function syncYouTubeNow(): Promise<YouTubeSyncSummary> {
  const result = await httpsCallable<void, YouTubeSyncSummary>(functions, "ytagentSyncYouTubeNow")();
  return result.data;
}
