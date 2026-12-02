import { httpsCallable } from "firebase/functions";
import { DashboardConfig, VideoRecord, YouTubePrivacy, YouTubeSyncSummary } from "../types";
import { updateVideo } from "./dashboardService";
import { functions } from "./firebaseConfig";

export const DEFAULT_DESCRIPTION = "#shorts #trivia #rpmtrivia";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Accepts a bare id or any youtube.com/shorts, watch, youtu.be, embed, or live link. */
export function parseYouTubeVideoId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (VIDEO_ID.test(value)) return value;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    if (host === "youtu.be") return matchId(url.pathname.slice(1));
    if (host !== "youtube.com" && host !== "music.youtube.com") return null;
    const fromQuery = url.searchParams.get("v");
    if (fromQuery) return matchId(fromQuery);
    const [, kind, id] = url.pathname.split("/");
    return ["shorts", "embed", "live", "v"].includes(kind) ? matchId(id) : null;
  } catch {
    return null;
  }
}

function matchId(value: string | undefined): string | null {
  return value && VIDEO_ID.test(value) ? value : null;
}

export function youtubeUrl(video: VideoRecord): string | null {
  if (video.youtube.url) return video.youtube.url;
  return video.youtube.videoId ? `https://www.youtube.com/shorts/${video.youtube.videoId}` : null;
}

export interface PostOptions {
  privacyStatus: YouTubePrivacy;
  publishAt: string | null;
  title: string;
  description: string;
}

/** Queues the short; the ytagentPostQueuedShort Cloud Function uploads it from storagePath. */
export async function queueYouTubeUpload(video: VideoRecord, config: DashboardConfig, options: PostOptions): Promise<void> {
  await updateVideo(video.id, {
    status: "queued",
    youtube: {
      ...video.youtube,
      channelId: config.channel.channelId,
      title: options.title.trim() || video.title,
      description: options.description,
      privacyStatus: options.privacyStatus,
      publishAt: options.publishAt,
      uploadState: "queued",
      uploadError: null,
      queuedAt: new Date().toISOString(),
    },
  });
}

export async function linkPostedVideo(video: VideoRecord, linkOrId: string, uploadDate: string | null): Promise<void> {
  const videoId = parseYouTubeVideoId(linkOrId);
  if (!videoId) throw new Error("That doesn't look like a YouTube link or video id.");
  await updateVideo(video.id, {
    status: "uploaded",
    uploadDate: uploadDate ?? video.uploadDate ?? new Date().toISOString(),
    youtube: {
      ...video.youtube,
      videoId,
      url: `https://www.youtube.com/shorts/${videoId}`,
      uploadState: "uploaded",
      uploadError: null,
      linkedBy: "manual",
    },
  });
}

export async function unlinkPostedVideo(video: VideoRecord): Promise<void> {
  await updateVideo(video.id, {
    status: "ready",
    youtube: { ...video.youtube, videoId: null, url: null, uploadState: "not_started", uploadError: null, linkedBy: null, syncedAt: null },
  });
}

export async function markLive(video: VideoRecord): Promise<void> {
  await updateVideo(video.id, {
    status: "live",
    youtube: {
      ...video.youtube,
      uploadState: video.youtube.videoId ? "uploaded" : video.youtube.uploadState,
    },
  });
}

export async function connectYouTube(): Promise<void> {
  const result = await httpsCallable<void, { url: string }>(functions, "ytagentConnectYouTube")();
  window.location.assign(result.data.url);
}

export async function disconnectYouTube(): Promise<void> {
  await httpsCallable(functions, "ytagentDisconnectYouTube")();
}

export async function syncYouTubeNow(): Promise<YouTubeSyncSummary> {
  const result = await httpsCallable<void, YouTubeSyncSummary>(functions, "ytagentSyncYouTubeNow")();
  return result.data;
}

export function callableMessage(error: unknown): string {
  const code = (error as { code?: string })?.code ?? "";
  const message = error instanceof Error ? error.message : "";
  const unreachable = code === "functions/internal" && message.toLowerCase() === "internal";
  if (code === "functions/not-found" || unreachable) {
    return "The YouTube functions aren't deployed yet. Run the deploy steps in FIREBASE_SETUP.md.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}
