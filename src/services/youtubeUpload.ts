import { DashboardConfig, VideoRecord, YouTubePrivacy } from "../types";
import { updateVideo } from "./dashboardService";

export interface YouTubeUploadJob {
  videoId: string;
  storagePath: string;
  title: string;
  channelId: string;
  privacyStatus: YouTubePrivacy;
  publishAt: string | null;
}

/**
 * Records a YouTube upload job. A later worker can read videos whose
 * youtube.uploadState is "queued", upload the file at storagePath with the
 * YouTube Data API, then store youtube.videoId and set status to "uploaded".
 * The browser does not call the YouTube API.
 */
export async function queueYouTubeUpload(video: VideoRecord, config: DashboardConfig, job: Pick<YouTubeUploadJob, "privacyStatus" | "publishAt">): Promise<void> {
  const queuedAt = new Date().toISOString();
  await updateVideo(video.id, {
    status: "queued",
    youtube: {
      ...video.youtube,
      channelId: config.channel.channelId,
      privacyStatus: job.privacyStatus,
      publishAt: job.publishAt,
      uploadState: "queued",
      uploadError: null,
      queuedAt,
    },
  });
}

export async function markUploadedManually(
  video: VideoRecord,
  input: { youtubeVideoId: string; uploadDate: string | null; views: number; revenueCents: number }
): Promise<void> {
  await updateVideo(video.id, {
    status: "uploaded",
    uploadDate: input.uploadDate,
    views: input.views,
    revenueCents: input.revenueCents,
    youtube: {
      ...video.youtube,
      videoId: input.youtubeVideoId.trim() || null,
      uploadState: "uploaded",
      uploadError: null,
    },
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
