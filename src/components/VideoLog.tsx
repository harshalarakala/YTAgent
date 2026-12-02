import React, { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { activePeople, canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import {
  centsToDollarInput,
  dateInputToIso,
  dollarsToCents,
  formatDate,
  formatDateTime,
  formatMoney,
  formatViews,
  isoToDateInput,
} from "../lib/format";
import { compareNewest, runningViewsByVideo, totalsForEditor } from "../lib/stats";
import { deleteVideo, updateVideo } from "../services/dashboardService";
import { parseYouTubeVideoId, youtubeUrl } from "../services/youtubeUpload";
import { VideoRecord, VideoStatus } from "../types";
import { Field, GlassButton, PageIntro, ReviewBadge, StatusBadge, Tabs } from "./ui";

const STATUSES: VideoStatus[] = ["submitted", "ready", "queued", "uploaded", "live"];

const VideoLog: React.FC = () => {
  const { config, videos, role } = useDashboard();
  const [editorId, setEditorId] = useState("all");
  const running = useMemo(() => runningViewsByVideo(videos), [videos]);
  const ordered = useMemo(
    () => videos.filter((video) => editorId === "all" || video.editorId === editorId).sort(compareNewest),
    [editorId, videos]
  );
  const editors = activePeople(config.editors);

  return (
    <div>
      <PageIntro
        eyebrow={config.channel.name}
        title="Video log"
        body="Each short with its editor, views, and revenue. Running views are that editor's total through the short, oldest first."
      />
      {canOversee(role) && editors.length > 1 && (
        <Tabs
          value={editorId}
          onChange={setEditorId}
          items={[
            { id: "all", label: "All editors", count: videos.length },
            ...editors.map((editor) => ({
              id: editor.id,
              label: editor.name,
              count: videos.filter((video) => video.editorId === editor.id).length,
            })),
          ]}
        />
      )}
      {ordered.length === 0 ? (
        <p className="text-gray-600">No shorts yet. Final cuts show up here after an editor submits one.</p>
      ) : (
        <div className="space-y-3">
          {ordered.map((video) => (
            <VideoRow
              key={video.id}
              video={video}
              runningViews={running.get(video.id) ?? video.views}
              editorTotal={totalsForEditor(videos, video.editorId).views}
              canEdit={role === "owner"}
            />
          ))}
        </div>
      )}
    </div>
  );
};

function VideoRow({
  video,
  runningViews,
  editorTotal,
  canEdit,
}: {
  video: VideoRecord;
  runningViews: number;
  editorTotal: number;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const link = youtubeUrl(video);

  return (
    <article className="liquid-glass-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">{video.title}</h2>
            <StatusBadge status={video.status} />
            <ReviewBadge state={video.review.state} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {video.editorName} · {formatDate(video.uploadDate || video.submittedAt)}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-4 text-sm sm:text-right">
          <div>
            <dt className="text-gray-500">Views</dt>
            <dd className="font-bold text-gray-900">{formatViews(video.views)}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Running</dt>
            <dd className="font-bold text-gray-900">{formatViews(runningViews)}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Revenue</dt>
            <dd className="font-bold text-gray-900">{formatMoney(video.revenueCents)}</dd>
          </div>
        </dl>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-2 text-xs text-gray-500">
        <span>
          {video.editorName} total views {formatViews(editorTotal)}
        </span>
        {link ? (
          <>
            <span>·</span>
            <a className="font-semibold text-gray-900 underline" href={link} target="_blank" rel="noreferrer">
              Watch on YouTube
            </a>
            {video.youtube.privacyStatus && video.youtube.privacyStatus !== "public" ? <span>({video.youtube.privacyStatus})</span> : null}
          </>
        ) : null}
        {video.youtube.syncedAt ? (
          <>
            <span>·</span>
            <span>
              {formatViews(video.youtube.likes)} likes · {formatViews(video.youtube.comments)} comments · synced {formatDateTime(video.youtube.syncedAt)}
            </span>
          </>
        ) : null}
        <span>·</span>
        <span>{video.revenueSource === "youtube" ? "Revenue from YouTube" : "Revenue entered by hand"}</span>
      </p>
      {video.youtube.uploadError && video.youtube.videoId ? (
        <p className="mt-2 text-xs text-red-700">{video.youtube.uploadError}</p>
      ) : null}
      {canEdit && (
        <div className="mt-3">
          <GlassButton onClick={() => setOpen((value) => !value)}>{open ? "Close" : "Edit"}</GlassButton>
          {open && <EditForm video={video} onDone={() => setOpen(false)} />}
        </div>
      )}
    </article>
  );
}

function EditForm({ video, onDone }: { video: VideoRecord; onDone: () => void }) {
  const [title, setTitle] = useState(video.title);
  const [views, setViews] = useState(String(video.views));
  const [revenue, setRevenue] = useState(centsToDollarInput(video.revenueCents));
  const [status, setStatus] = useState<VideoStatus>(video.status);
  const [uploadDate, setUploadDate] = useState(isoToDateInput(video.uploadDate));
  const [youtubeLink, setYoutubeLink] = useState(youtubeUrl(video) ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const videoId = youtubeLink.trim() ? parseYouTubeVideoId(youtubeLink) : null;
    if (youtubeLink.trim() && !videoId) {
      toast.error("That doesn't look like a YouTube link or video id.");
      return;
    }
    const revenueCents = dollarsToCents(revenue);
    const relinked = videoId !== video.youtube.videoId;
    setSaving(true);
    try {
      await updateVideo(video.id, {
        title: title.trim() || video.title,
        views: Math.max(0, Math.round(Number(views) || 0)),
        revenueCents,
        revenueSource: revenueCents === video.revenueCents ? video.revenueSource : "manual",
        status,
        uploadDate: dateInputToIso(uploadDate),
        youtube: {
          ...video.youtube,
          videoId,
          url: videoId ? `https://www.youtube.com/shorts/${videoId}` : null,
          uploadState: videoId ? "uploaded" : relinked ? "not_started" : video.youtube.uploadState,
          uploadError: relinked ? null : video.youtube.uploadError,
          linkedBy: relinked ? (videoId ? "manual" : null) : video.youtube.linkedBy,
          syncedAt: relinked ? null : video.youtube.syncedAt,
        },
      });
      toast.success("Saved");
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save this short");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Remove ${video.title}?`)) return;
    try {
      await deleteVideo(video.id);
      toast.success("Removed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove this short");
    }
  };

  return (
    <div className="mt-4 grid gap-3 border-t border-gray-200 pt-4 sm:grid-cols-2">
      <Field label="Title">
        <input className="field-input" value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>
      <Field label="Status">
        <select className="field-input" value={status} onChange={(event) => setStatus(event.target.value as VideoStatus)}>
          {STATUSES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Views">
        <input className="field-input" inputMode="numeric" value={views} onChange={(event) => setViews(event.target.value)} />
      </Field>
      <Field label="Revenue (USD)">
        <input className="field-input" inputMode="decimal" value={revenue} onChange={(event) => setRevenue(event.target.value)} />
      </Field>
      <Field label="Upload date">
        <input className="field-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} />
      </Field>
      <Field label="YouTube link">
        <input
          className="field-input"
          value={youtubeLink}
          onChange={(event) => setYoutubeLink(event.target.value)}
          placeholder="https://youtube.com/shorts/…"
        />
      </Field>
      {video.youtube.syncedAt ? (
        <p className="text-xs text-gray-500 sm:col-span-2">
          Views{video.revenueSource === "youtube" ? " and revenue" : ""} sync from YouTube every 3 hours, so edits to them get replaced at the next sync.
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <GlassButton tone="primary" onClick={save} disabled={saving}>
          {saving ? "Saving" : "Save"}
        </GlassButton>
        <GlassButton tone="danger" onClick={remove}>
          Remove
        </GlassButton>
      </div>
    </div>
  );
}

export default VideoLog;
