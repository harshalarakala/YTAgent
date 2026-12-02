import React, { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useDashboard } from "../context/DashboardContext";
import { dateInputToIso, dollarsToCents, formatBytes, formatDate, todayInputValue } from "../lib/format";
import { compareNewest } from "../lib/stats";
import { openFinalCut, updateVideo } from "../services/dashboardService";
import { markLive, markUploadedManually, queueYouTubeUpload } from "../services/youtubeUpload";
import { VideoRecord, YouTubePrivacy } from "../types";
import { Field, GlassButton, PageIntro, StatusBadge } from "./ui";

const Queue: React.FC = () => {
  const { config, visibleVideos, role } = useDashboard();
  const items = useMemo(
    () => visibleVideos.filter((video) => video.status === "submitted" || video.status === "ready" || video.status === "queued").sort(compareNewest),
    [visibleVideos]
  );

  return (
    <div>
      <PageIntro
        eyebrow={config.channel.name}
        title="Upload queue"
        body="Editors drop the finished short here. YouTube upload stays manual for now. Queueing stores the job so an uploader can be added later without changing this screen."
      />
      {items.length === 0 ? (
        <p className="text-gray-600">Nothing is waiting. Submitted final cuts will land in this queue.</p>
      ) : (
        <div className="space-y-4">
          {items.map((video) => (
            <QueueCard key={video.id} video={video} canManage={role === "owner"} />
          ))}
        </div>
      )}
    </div>
  );
};

function QueueCard({ video, canManage }: { video: VideoRecord; canManage: boolean }) {
  const { config } = useDashboard();
  const [privacy, setPrivacy] = useState<YouTubePrivacy>("public");
  const [publishAt, setPublishAt] = useState("");
  const [youtubeId, setYoutubeId] = useState(video.youtube.videoId ?? "");
  const [uploadDate, setUploadDate] = useState(todayInputValue());
  const [views, setViews] = useState(String(video.views || ""));
  const [revenue, setRevenue] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update this cut");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="liquid-glass-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold text-gray-900">{video.title}</h2>
        <StatusBadge status={video.status} />
      </div>
      <p className="mt-1 text-sm text-gray-600">
        {video.editorName}
        {video.partnerName ? ` · ${video.partnerName}` : ""} · {video.fileName} · {formatBytes(video.sizeBytes)} · submitted {formatDate(video.submittedAt)}
      </p>
      <div className="mt-4">
        <GlassButton onClick={() => openFinalCut(video.storagePath).catch((error: Error) => toast.error(error.message))}>
          Open final cut
        </GlassButton>
      </div>

      {canManage && (
        <div className="mt-5 grid gap-4 border-t border-gray-200 pt-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-900">Prepare</p>
            <GlassButton disabled={busy} onClick={() => run(() => updateVideo(video.id, { status: "ready" }), "Marked ready")}>
              Mark ready
            </GlassButton>
          </div>
          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-900">Queue for YouTube</p>
            <Field label="Privacy">
              <select className="field-input" value={privacy} onChange={(event) => setPrivacy(event.target.value as YouTubePrivacy)}>
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
            </Field>
            <Field label="Publish at (optional)">
              <input className="field-input" type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} />
            </Field>
            <GlassButton
              tone="primary"
              disabled={busy}
              onClick={() =>
                run(
                  () =>
                    queueYouTubeUpload(video, config, {
                      privacyStatus: privacy,
                      publishAt: publishAt ? new Date(publishAt).toISOString() : null,
                    }),
                  "Queued for a future YouTube upload"
                )
              }
            >
              Queue upload
            </GlassButton>
          </div>
          <div className="space-y-3 lg:col-span-2">
            <p className="text-sm font-semibold text-gray-900">Already on {config.channel.name}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="YouTube video id">
                <input className="field-input" value={youtubeId} onChange={(event) => setYoutubeId(event.target.value)} />
              </Field>
              <Field label="Upload date">
                <input className="field-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} />
              </Field>
              <Field label="Views">
                <input className="field-input" inputMode="numeric" value={views} onChange={(event) => setViews(event.target.value)} />
              </Field>
              <Field label="Revenue (USD)">
                <input className="field-input" inputMode="decimal" value={revenue} onChange={(event) => setRevenue(event.target.value)} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <GlassButton
                tone="primary"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      markUploadedManually(video, {
                        youtubeVideoId: youtubeId,
                        uploadDate: dateInputToIso(uploadDate),
                        views: Math.max(0, Math.round(Number(views) || 0)),
                        revenueCents: dollarsToCents(revenue || "0"),
                      }),
                    "Marked uploaded"
                  )
                }
              >
                Mark uploaded
              </GlassButton>
              <GlassButton disabled={busy} onClick={() => run(() => markLive(video), "Marked live")}>
                Mark live
              </GlassButton>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

export default Queue;
