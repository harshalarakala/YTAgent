import React, { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { activePeople, canOversee } from "../config/defaults";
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
import { assignmentLabel, compareNewest, editorLabel, editorRoster, isUnclaimed, isUntracked, runningViewsByVideo } from "../lib/stats";
import { assignVideoEditor, deleteVideo, updateVideoFields } from "../services/dashboardService";
import { linkedElsewhere, parseYouTubeVideoId, shortsUrl, youtubeUrl } from "../services/youtubeUpload";
import { Person, VideoRecord, VideoStatus } from "../types";
import { EmptyState, Field, GlassButton, PageIntro, ReviewBadge, STATUS_LABELS, StatusBadge, Tabs } from "./ui";

const STATUSES = Object.keys(STATUS_LABELS) as VideoStatus[];

export const UNTRACKED_NOTE =
  "Untracked is for shorts that were already on the channel before this dashboard. They still count toward the channel's views and revenue. They are not part of an editor's queue or daily pace, and nobody needs to claim them.";

const VideoLog: React.FC = () => {
  const { config, videos, unclaimedVideos, role, currentEditor } = useDashboard();
  const [editorId, setEditorId] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const claimed = useMemo(() => videos.filter((video) => video.editorEmail && !isUntracked(video)), [videos]);
  const unclaimed = useMemo(
    () => (role === "editor" ? unclaimedVideos : videos).filter(isUnclaimed),
    [role, unclaimedVideos, videos]
  );
  const untracked = useMemo(() => videos.filter(isUntracked), [videos]);
  const running = useMemo(() => runningViewsByVideo(videos), [videos]);
  const needle = query.trim().toLowerCase();
  const matches = (video: VideoRecord) =>
    !needle || video.title.toLowerCase().includes(needle) || assignmentLabel(video).toLowerCase().includes(needle);
  const ordered = useMemo(() => {
    const source =
      editorId === "unclaimed" ? unclaimed : editorId === "untracked" ? untracked : claimed.filter((video) => editorId === "all" || video.editorId === editorId);
    return source
      .filter((video) => !needle || video.title.toLowerCase().includes(needle) || assignmentLabel(video).toLowerCase().includes(needle))
      .sort(compareNewest);
  }, [claimed, editorId, needle, unclaimed, untracked]);
  const editors = useMemo(() => editorRoster(config.editors, claimed), [claimed, config.editors]);

  return (
    <div>
      <PageIntro
        title="Videos"
        body={
          role === "editor"
            ? "Click a short to open it on YouTube. Claim any unclaimed one you made."
            : "Click a short to open it on YouTube. Assign who made it, or mark older ones as untracked."
        }
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search title"
          aria-label="Search shorts"
          className="field-input max-w-xs"
        />
        <p className="text-sm text-gray-500">{ordered.length} in this view</p>
      </div>
      {canOversee(role) && (
        <Tabs
          value={editorId}
          onChange={setEditorId}
          items={[
            { id: "all", label: "All editors", count: claimed.length },
            ...editors.map((editor) => ({
              id: editor.id,
              label: editorLabel(editor, config.editors),
              count: claimed.filter((video) => video.editorId === editor.id).length,
            })),
            { id: "unclaimed", label: "Unclaimed", count: unclaimed.length },
            { id: "untracked", label: "Untracked", count: untracked.length },
          ]}
        />
      )}
      {editorId === "untracked" ? <p className="mb-4 max-w-3xl text-sm text-gray-600">{UNTRACKED_NOTE}</p> : null}
      {role === "editor" && editorId === "all" && unclaimed.filter(matches).length > 0 ? (
        <section className="mb-8">
          <h2 className="mb-1 text-xl font-extrabold text-gray-900">Unclaimed on {config.channel.name}</h2>
          <p className="mb-3 text-sm text-gray-600">Claim the ones you made. {currentEditor ? "" : "Your editor profile has no email yet, so claiming is off."}</p>
          <ShortGrid
            videos={[...unclaimed].filter(matches).sort(compareNewest)}
            running={running}
            selectedId={selectedId}
            onSelect={setSelectedId}
            canEdit={false}
          />
        </section>
      ) : null}
      {ordered.length === 0 ? (
        role === "editor" && editorId === "all" && unclaimed.some(matches) ? null : (
          <EmptyState>{needle ? "No shorts match that search." : "No shorts in this view yet."}</EmptyState>
        )
      ) : (
        <ShortGrid videos={ordered} running={running} selectedId={selectedId} onSelect={setSelectedId} canEdit={role === "owner"} />
      )}
    </div>
  );
};

function AssignEditor({ video }: { video: VideoRecord }) {
  const { config, role, currentEditor } = useDashboard();
  const { busy, run } = useAsyncAction();
  const editors = activePeople(config.editors);
  const [editorId, setEditorId] = useState(video.editorId || editors[0]?.id || "");
  const chosen = editors.find((editor) => editor.id === editorId) ?? null;

  const give = (editor: Person, key: string, success: string) => run(key, () => assignVideoEditor(video.id, editor, "active"), success);

  if (role === "editor") {
    if (!isUnclaimed(video)) return null;
    return (
      <div className="mt-3">
        <GlassButton disabled={busy !== null || !currentEditor} onClick={() => currentEditor && give(currentEditor, "claim", "Claimed. It now counts toward you.")}>
          {busy === "claim" ? "Claiming" : "This is mine"}
        </GlassButton>
      </div>
    );
  }
  if (role !== "owner") return null;
  return (
    <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <p className="text-sm font-semibold text-gray-900">Assignment</p>
      <p className="mt-1 text-sm text-gray-600">{UNTRACKED_NOTE}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select className="field-input w-auto" value={editorId} onChange={(event) => setEditorId(event.target.value)} aria-label="Editor">
          {editors.map((editor) => (
            <option key={editor.id} value={editor.id}>
              {editor.name}
            </option>
          ))}
        </select>
        <GlassButton disabled={busy !== null || !chosen} onClick={() => chosen && give(chosen, "assign", `Assigned to ${chosen.name}`)}>
          {busy === "assign" ? "Assigning" : "Assign"}
        </GlassButton>
        <GlassButton
          disabled={busy !== null || isUntracked(video)}
          onClick={() => run("untracked", () => assignVideoEditor(video.id, null, "untracked"), "Marked untracked. It stays in the channel totals and leaves the daily pace.")}
        >
          {busy === "untracked" ? "Saving" : "Mark untracked"}
        </GlassButton>
        {video.editorEmail || isUntracked(video) ? (
          <GlassButton disabled={busy !== null} onClick={() => run("clear", () => assignVideoEditor(video.id, null, "active"), "Left unclaimed.")}>
            {busy === "clear" ? "Saving" : "Leave unclaimed"}
          </GlassButton>
        ) : null}
      </div>
    </div>
  );
}

function ShortGrid({
  videos,
  running,
  selectedId,
  onSelect,
  canEdit,
}: {
  videos: VideoRecord[];
  running: Map<string, number>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  canEdit: boolean;
}) {
  const selected = videos.find((video) => video.id === selectedId) ?? null;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {videos.map((video) => (
          <ShortCard key={video.id} video={video} selected={video.id === selectedId} onSelect={() => onSelect(video.id === selectedId ? null : video.id)} />
        ))}
      </div>
      {selected ? (
        <ShortDetail video={selected} runningViews={running.get(selected.id) ?? selected.views} canEdit={canEdit} onClose={() => onSelect(null)} />
      ) : null}
    </div>
  );
}

function posterSources(videoId: string | null): string[] {
  if (!videoId) return [];
  return [`https://i.ytimg.com/vi/${videoId}/oardefault.jpg`, `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`];
}

function ShortCard({ video, selected, onSelect }: { video: VideoRecord; selected: boolean; onSelect: () => void }) {
  const sources = posterSources(video.youtube.videoId || (video.id.startsWith("yt_") ? video.id.slice(3) : null));
  const [source, setSource] = useState(0);
  const src = sources[source];
  const link = youtubeUrl(video);
  const face = (
    <>
      {src ? (
        <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" onError={() => setSource((current) => current + 1)} />
      ) : (
        <span className="absolute inset-0 bg-gradient-to-b from-gray-600 to-gray-900" />
      )}
      <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/20" />
      <span className="pointer-events-none absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-900 opacity-0 shadow-lg transition group-hover:opacity-100">
        <span className="ml-0.5 text-lg leading-none">▶</span>
      </span>
      <span className="absolute inset-x-0 top-0 flex flex-wrap gap-1 p-2">
        <StatusBadge status={video.status} />
        {isUntracked(video) ? <span className="inline-flex rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-gray-900">Untracked</span> : null}
        {video.youtube.privacyStatus && video.youtube.privacyStatus !== "public" ? (
          <span className="inline-flex rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">{video.youtube.privacyStatus}</span>
        ) : null}
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3 text-white">
        <span className="line-clamp-2 block text-sm font-bold leading-snug">{video.title}</span>
        <span className="mt-1 block text-xs font-semibold">
          {formatViews(video.views)} views · {formatMoney(video.revenueCents)}
        </span>
        <span className="mt-0.5 block truncate text-xs text-white/75">
          {assignmentLabel(video)} · {formatDate(video.uploadDate || video.submittedAt)}
        </span>
      </span>
    </>
  );

  return (
    <div className={`group relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-gray-900 shadow-sm ring-2 ring-offset-2 ${selected ? "ring-gray-900" : "ring-transparent"}`}>
      {link ? (
        <a href={link} target="_blank" rel="noreferrer" className="absolute inset-0 block" aria-label={`Open ${video.title} on YouTube`}>
          {face}
        </a>
      ) : (
        <button type="button" onClick={onSelect} className="absolute inset-0 block text-left" aria-label={`Details for ${video.title}`}>
          {face}
        </button>
      )}
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="absolute bottom-3 right-3 z-10 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-gray-900 shadow"
      >
        {selected ? "Close" : "Details"}
      </button>
    </div>
  );
}

function ShortDetail({
  video,
  runningViews,
  canEdit,
  onClose,
}: {
  video: VideoRecord;
  runningViews: number;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(false);
  const link = youtubeUrl(video);

  return (
    <section className="liquid-glass-card mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">{video.title}</h2>
            <ReviewBadge state={video.review.state} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {assignmentLabel(video)} · {formatDate(video.uploadDate || video.submittedAt)} · running {formatViews(runningViews)}
          </p>
          {isUntracked(video) ? <p className="mt-2 max-w-2xl text-sm text-gray-600">{UNTRACKED_NOTE}</p> : null}
          <p className="mt-1 text-xs text-gray-500">
            {video.youtube.syncedAt
              ? `${formatViews(video.youtube.likes)} likes · ${formatViews(video.youtube.comments)} comments · synced ${formatDateTime(video.youtube.syncedAt)} · `
              : ""}
            {video.revenueSource === "youtube"
              ? `Revenue from YouTube${video.revenueManualCents ? ` (replaced ${formatMoney(video.revenueManualCents)} entered by hand)` : ""}`
              : "Revenue entered by hand"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {link ? (
            <a className="liquid-glass-button inline-flex items-center px-4 py-2 text-sm font-semibold text-gray-700" href={link} target="_blank" rel="noreferrer">
              <span>Watch</span>
            </a>
          ) : null}
          <GlassButton onClick={onClose}>Close</GlassButton>
        </div>
      </div>
      {video.youtube.uploadError && video.youtube.videoId ? <p className="mt-3 text-xs text-red-700">{video.youtube.uploadError}</p> : null}
      <AssignEditor video={video} />
      {canEdit && (
        <div className="mt-4">
          <GlassButton onClick={() => setOpen((value) => !value)}>{open ? "Close edit" : "Edit"}</GlassButton>
          {open ? <EditForm video={video} onDone={() => setOpen(false)} /> : null}
        </div>
      )}
    </section>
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
