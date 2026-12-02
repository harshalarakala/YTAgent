import React, { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useDashboard } from "../context/DashboardContext";
import { centsToDollarInput, dateInputToIso, dollarsToCents, formatDate, formatMoney, formatViews, isoToDateInput } from "../lib/format";
import { compareNewest, runningViewsByVideo, totalsForEditor } from "../lib/stats";
import { deleteVideo, updateVideo } from "../services/dashboardService";
import { VideoRecord, VideoStatus } from "../types";
import { Field, GlassButton, PageIntro, StatusBadge } from "./ui";

const STATUSES: VideoStatus[] = ["submitted", "ready", "queued", "uploaded", "live"];

const VideoLog: React.FC = () => {
  const { config, visibleVideos, role } = useDashboard();
  const ordered = useMemo(() => [...visibleVideos].sort(compareNewest), [visibleVideos]);
  const running = useMemo(() => runningViewsByVideo(visibleVideos), [visibleVideos]);

  return (
    <div>
      <PageIntro
        eyebrow={config.channel.name}
        title="Video log"
        body="Each row keeps the editor, partner, views, and revenue. Running views are that editor's total through the short, oldest first."
      />
      {ordered.length === 0 ? (
        <p className="text-gray-600">No shorts yet. Final cuts show up here after an editor submits one.</p>
      ) : (
        <div className="space-y-3">
          {ordered.map((video) => (
            <VideoRow
              key={video.id}
              video={video}
              runningViews={running.get(video.id) ?? video.views}
              editorTotal={totalsForEditor(visibleVideos, video.editorId).views}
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

  return (
    <article className="liquid-glass-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">{video.title}</h2>
            <StatusBadge status={video.status} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {video.editorName}
            {video.partnerName ? ` · ${video.partnerName}` : ""} · {formatDate(video.uploadDate || video.submittedAt)}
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
      <p className="mt-3 text-xs text-gray-500">
        {video.editorName} total views {formatViews(editorTotal)}
        {video.youtube.videoId ? ` · YouTube ${video.youtube.videoId}` : ""}
      </p>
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
  const { config } = useDashboard();
  const [title, setTitle] = useState(video.title);
  const [views, setViews] = useState(String(video.views));
  const [revenue, setRevenue] = useState(centsToDollarInput(video.revenueCents));
  const [status, setStatus] = useState<VideoStatus>(video.status);
  const [uploadDate, setUploadDate] = useState(isoToDateInput(video.uploadDate));
  const [partnerId, setPartnerId] = useState(video.partnerId ?? "");
  const [youtubeId, setYoutubeId] = useState(video.youtube.videoId ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const partner = config.partners.find((person) => person.id === partnerId) ?? null;
    try {
      await updateVideo(video.id, {
        title: title.trim() || video.title,
        views: Math.max(0, Math.round(Number(views) || 0)),
        revenueCents: dollarsToCents(revenue),
        status,
        uploadDate: dateInputToIso(uploadDate),
        partnerId: partner?.id ?? null,
        partnerEmail: partner?.email.trim().toLowerCase() || null,
        partnerName: partner?.name ?? null,
        youtube: {
          ...video.youtube,
          videoId: youtubeId.trim() || null,
          uploadState: youtubeId.trim() ? "uploaded" : video.youtube.uploadState,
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
      <Field label="Partner">
        <select className="field-input" value={partnerId} onChange={(event) => setPartnerId(event.target.value)}>
          <option value="">None</option>
          {config.partners.map((partner) => (
            <option key={partner.id} value={partner.id}>
              {partner.name}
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
      <Field label="Status">
        <select className="field-input" value={status} onChange={(event) => setStatus(event.target.value as VideoStatus)}>
          {STATUSES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Upload date">
        <input className="field-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} />
      </Field>
      <Field label="YouTube video id">
        <input className="field-input" value={youtubeId} onChange={(event) => setYoutubeId(event.target.value)} placeholder="Filled by a future uploader, or paste it" />
      </Field>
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
