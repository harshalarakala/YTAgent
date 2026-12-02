import React, { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { useAsyncAction } from "../lib/actions";
import {
  centsToDollarInput,
  dateInputToIso,
  formatDate,
  formatDateTime,
  formatMoney,
  formatViews,
  isoToDateInput,
  parseCountInput,
  parseMoneyInput,
} from "../lib/format";
import { compareNewest, editorLabel, editorRoster, runningViewsByVideo } from "../lib/stats";
import { deleteVideo, updateVideoFields } from "../services/dashboardService";
import { linkedElsewhere, parseYouTubeVideoId, shortsUrl, youtubeUrl } from "../services/youtubeUpload";
import { VideoRecord, VideoStatus } from "../types";
import { EmptyState, Field, GlassButton, PageIntro, ReviewBadge, STATUS_LABELS, StatusBadge, Tabs } from "./ui";

const STATUSES = Object.keys(STATUS_LABELS) as VideoStatus[];

const VideoLog: React.FC = () => {
  const { config, videos, role } = useDashboard();
  const [editorId, setEditorId] = useState("all");
  const running = useMemo(() => runningViewsByVideo(videos), [videos]);
  const ordered = useMemo(
    () => videos.filter((video) => editorId === "all" || video.editorId === editorId).sort(compareNewest),
    [editorId, videos]
  );
  const editors = useMemo(() => editorRoster(config.editors, videos), [config.editors, videos]);

  return (
    <div>
      <PageIntro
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
              label: editorLabel(editor, config.editors),
              count: videos.filter((video) => video.editorId === editor.id).length,
            })),
          ]}
        />
      )}
      {ordered.length === 0 ? (
        <EmptyState>No shorts yet. Final cuts show up here after an editor submits one.</EmptyState>
      ) : (
        <div className="space-y-3">
          {ordered.map((video) => (
            <VideoRow key={video.id} video={video} runningViews={running.get(video.id) ?? video.views} canEdit={role === "owner"} />
          ))}
        </div>
      )}
    </div>
  );
};

function VideoRow({ video, runningViews, canEdit }: { video: VideoRecord; runningViews: number; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const link = youtubeUrl(video);
  const details = [
    video.youtube.syncedAt
      ? `${formatViews(video.youtube.likes)} likes · ${formatViews(video.youtube.comments)} comments · synced ${formatDateTime(video.youtube.syncedAt)}`
      : null,
    video.revenueSource === "youtube"
      ? `Revenue from YouTube${video.revenueManualCents ? ` (replaced ${formatMoney(video.revenueManualCents)} entered by hand)` : ""}`
      : "Revenue entered by hand",
  ].filter(Boolean);

  return (
    <article className="liquid-glass-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">{video.title}</h2>
            <StatusBadge status={video.status} />
            <ReviewBadge state={video.review.state} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {video.editorName} · {formatDate(video.uploadDate || video.submittedAt)}
          </p>
        </div>
        <dl className="grid shrink-0 grid-cols-3 gap-4 text-sm sm:text-right">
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
        {link ? (
          <>
            <a className="font-semibold text-gray-900 underline" href={link} target="_blank" rel="noreferrer">
              Watch on YouTube
            </a>
            {video.youtube.privacyStatus && video.youtube.privacyStatus !== "public" ? <span>({video.youtube.privacyStatus})</span> : null}
            <span>·</span>
          </>
        ) : null}
        {details.map((detail, index) => (
          <React.Fragment key={detail}>
            {index > 0 ? <span>·</span> : null}
            <span>{detail}</span>
          </React.Fragment>
        ))}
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
  const { videos } = useDashboard();
  const [title, setTitle] = useState(video.title);
  const [views, setViews] = useState(String(video.views));
  const [revenue, setRevenue] = useState(centsToDollarInput(video.revenueCents));
  const [status, setStatus] = useState<VideoStatus>(video.status);
  const [uploadDate, setUploadDate] = useState(isoToDateInput(video.uploadDate));
  const [youtubeLink, setYoutubeLink] = useState(youtubeUrl(video) ?? "");
  const { busy, run } = useAsyncAction();
  const viewCount = parseCountInput(views);
  const revenueCents = parseMoneyInput(revenue);
  const posting = video.youtube.uploadState === "queued" || video.youtube.uploadState === "uploading";

  const save = async () => {
    if (viewCount === null) {
      toast.error("Views must be a whole number like 1200");
      return;
    }
    if (revenueCents === null) {
      toast.error("Revenue must be a dollar amount like 12.50");
      return;
    }
    const videoId = youtubeLink.trim() ? parseYouTubeVideoId(youtubeLink) : null;
    if (!posting && youtubeLink.trim() && !videoId) {
      toast.error("That doesn't look like a YouTube link or video id.");
      return;
    }
    const other = videoId ? linkedElsewhere(videos, video, videoId) : null;
    if (!posting && other) {
      toast.error(`Already linked to ${other.title}`);
      return;
    }

    const fields: Record<string, unknown> = {};
    const nextTitle = title.trim() || video.title;
    if (nextTitle !== video.title) fields.title = nextTitle;
    if (viewCount !== video.views) fields.views = viewCount;
    if (revenueCents !== video.revenueCents) {
      fields.revenueCents = revenueCents;
      fields.revenueSource = "manual";
    }
    if (status !== video.status) fields.status = status;
    if (uploadDate !== isoToDateInput(video.uploadDate)) fields.uploadDate = dateInputToIso(uploadDate);
    if (!posting && videoId !== video.youtube.videoId) {
      Object.assign(fields, {
        "youtube.videoId": videoId,
        "youtube.url": videoId ? shortsUrl(videoId) : null,
        "youtube.uploadState": videoId ? "uploaded" : "not_started",
        "youtube.uploadError": null,
        "youtube.linkedBy": videoId ? "manual" : null,
        "youtube.syncedAt": null,
      });
    }
    if (!Object.keys(fields).length) {
      onDone();
      return;
    }

    const saved = await run("save", () => updateVideoFields(video.id, fields), "Saved", "Could not save this short");
    if (saved) onDone();
  };

  const remove = () => {
    if (!window.confirm(`Remove ${video.title}?`)) return;
    run("remove", () => deleteVideo(video.id), "Removed", "Could not remove this short");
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
              {STATUS_LABELS[item]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Views">
        <input
          className="field-input"
          inputMode="numeric"
          aria-invalid={viewCount === null}
          value={views}
          onChange={(event) => setViews(event.target.value)}
        />
      </Field>
      <Field label="Revenue (USD)">
        <input
          className="field-input"
          inputMode="decimal"
          aria-invalid={revenueCents === null}
          value={revenue}
          onChange={(event) => setRevenue(event.target.value)}
        />
      </Field>
      <Field label="Upload date">
        <input className="field-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} />
      </Field>
      <Field label="YouTube link">
        <input
          className="field-input"
          value={posting ? "" : youtubeLink}
          disabled={posting}
          onChange={(event) => setYoutubeLink(event.target.value)}
          placeholder={posting ? "Posting in progress" : "https://youtube.com/shorts/…"}
        />
      </Field>
      {video.youtube.syncedAt ? (
        <p className="text-xs text-gray-500 sm:col-span-2">
          Views{video.revenueSource === "youtube" ? " and revenue" : ""} sync from YouTube every 3 hours, so edits to them get replaced at the next sync.
        </p>
      ) : null}
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
        <GlassButton tone="primary" onClick={save} disabled={busy !== null}>
          {busy === "save" ? "Saving" : "Save"}
        </GlassButton>
        <GlassButton tone="danger" onClick={remove} disabled={busy !== null}>
          {busy === "remove" ? "Removing" : "Remove"}
        </GlassButton>
      </div>
    </div>
  );
}

export default VideoLog;
