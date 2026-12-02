import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { activePeople, canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { dateInputToIso, formatBytes, formatDate, todayInputValue } from "../lib/format";
import { compareNewest, isAwaitingUpload } from "../lib/stats";
import {
  createInspiration,
  deleteInspiration,
  openFinalCut,
  reviewVideo,
  updateInspiration,
  updateVideo,
} from "../services/dashboardService";
import { DEFAULT_DESCRIPTION, linkPostedVideo, queueYouTubeUpload } from "../services/youtubeUpload";
import { InspirationRecord, Person, ReviewState, Role, VideoRecord, YouTubePrivacy } from "../types";
import { Field, GlassButton, InspirationBadge, PageIntro, ReviewBadge, StatusBadge, Tabs } from "./ui";

const Queue: React.FC = () => {
  const { config, videos, inspirations, role, currentEditor } = useDashboard();
  const editors = useMemo(() => {
    if (role === "editor") return currentEditor ? [currentEditor] : [];
    return activePeople(config.editors);
  }, [config.editors, currentEditor, role]);
  const [editorId, setEditorId] = useState(editors[0]?.id ?? "");

  useEffect(() => {
    if (!editors.some((editor) => editor.id === editorId)) setEditorId(editors[0]?.id ?? "");
  }, [editorId, editors]);

  const editor = editors.find((person) => person.id === editorId) ?? null;
  const openLinks = (id: string) =>
    inspirations.filter((item) => item.editorId === id && (item.status === "assigned" || item.status === "in_progress")).length;
  const waitingCuts = (id: string) => videos.filter((video) => video.editorId === id && isAwaitingUpload(video)).length;

  const body =
    role === "owner"
      ? "Each editor has a queue. Send inspiration links to copy, review their final cuts, and post them to YouTube."
      : role === "management_partner"
        ? "Each editor's inspiration links and the cuts waiting to be posted. Review a cut to approve it or ask for changes."
        : "Inspiration links to copy, and your final cuts waiting to be posted.";

  return (
    <div>
      <PageIntro eyebrow={config.channel.name} title={role === "editor" ? "Your queue" : "Editor queues"} body={body} />
      {editors.length === 0 ? (
        <p className="text-gray-600">
          {role === "editor" ? "Your email is not attached to an active editor yet." : "Add an active editor in Settings to start a queue."}
        </p>
      ) : (
        <>
          {editors.length > 1 && (
            <Tabs
              value={editorId}
              onChange={setEditorId}
              items={editors.map((person) => ({
                id: person.id,
                label: person.name,
                count: openLinks(person.id) + waitingCuts(person.id),
              }))}
            />
          )}
          {editor && <EditorQueue editor={editor} role={role} />}
        </>
      )}
    </div>
  );
};

function EditorQueue({ editor, role }: { editor: Person; role: Role }) {
  const { config, videos, inspirations } = useDashboard();
  const [showDone, setShowDone] = useState(false);
  const links = useMemo(
    () =>
      inspirations
        .filter((item) => item.editorId === editor.id)
        .filter((item) => showDone || item.status === "assigned" || item.status === "in_progress")
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [editor.id, inspirations, showDone]
  );
  const cuts = useMemo(
    () => videos.filter((video) => video.editorId === editor.id && isAwaitingUpload(video)).sort(compareNewest),
    [editor.id, videos]
  );
  const perDay = config.cadence.shortsPerEditorPerDay;

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold text-gray-900">Inspiration links</h2>
          <button type="button" className="text-sm font-semibold text-gray-600 hover:text-gray-900" onClick={() => setShowDone((value) => !value)}>
            {showDone ? "Hide finished" : "Show finished"}
          </button>
        </div>
        <p className="mb-4 text-sm text-gray-600">
          {editor.name} makes {perDay} short{perDay === 1 ? "" : "s"} a day. Oldest link first.
        </p>
        {role === "owner" && <AddInspiration editor={editor} />}
        <div className="space-y-3">
          {links.length === 0 ? (
            <p className="text-sm text-gray-500">No open links for {editor.name}.</p>
          ) : (
            links.map((item) => <InspirationCard key={item.id} item={item} role={role} />)
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-extrabold text-gray-900">Final cuts to post</h2>
        <p className="mb-4 text-sm text-gray-600">
          {cuts.length === 0 ? `Nothing from ${editor.name} is waiting.` : `${cuts.length} waiting from ${editor.name}.`}
        </p>
        <div className="space-y-4">
          {cuts.map((video) => (
            <CutCard key={video.id} video={video} role={role} />
          ))}
        </div>
      </section>
    </div>
  );
}

function AddInspiration({ editor }: { editor: Person }) {
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^https?:\/\//i.test(url.trim())) {
      toast.error("Paste a full link starting with https://");
      return;
    }
    setSaving(true);
    try {
      await createInspiration(editor, url, note);
      setUrl("");
      setNote("");
      toast.success(`Sent to ${editor.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add the link");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={add} className="liquid-glass-card mb-4 space-y-3 p-4">
      <Field label={`Send ${editor.name} a video to copy`}>
        <input className="field-input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.youtube.com/shorts/..." />
      </Field>
      <Field label="Note (optional)">
        <input className="field-input" value={note} onChange={(event) => setNote(event.target.value)} placeholder="What to keep, what to change" />
      </Field>
      <GlassButton tone="primary" type="submit" disabled={saving}>
        {saving ? "Adding" : "Add to queue"}
      </GlassButton>
    </form>
  );
}

function InspirationCard({ item, role }: { item: InspirationRecord; role: Role }) {
  const run = (action: Promise<void>, message: string) =>
    action.then(() => toast.success(message)).catch((error: Error) => toast.error(error.message));
  const open = item.status === "assigned" || item.status === "in_progress";

  return (
    <article className="liquid-glass-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <InspirationBadge status={item.status} />
        <span className="text-xs text-gray-500">Sent {formatDate(item.createdAt)}</span>
      </div>
      <a className="mt-2 block break-all text-sm font-semibold text-gray-900 underline" href={item.url} target="_blank" rel="noreferrer">
        {item.url}
      </a>
      {item.note ? <p className="mt-2 text-sm text-gray-600">{item.note}</p> : null}
      {open && (role === "editor" || role === "owner") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {role === "editor" && item.status === "assigned" && (
            <GlassButton onClick={() => run(updateInspiration(item.id, { status: "in_progress" }), "Marked as editing")}>Start editing</GlassButton>
          )}
          {role === "owner" && (
            <>
              <GlassButton onClick={() => run(updateInspiration(item.id, { status: "skipped" }), "Skipped")}>Skip</GlassButton>
              <GlassButton
                tone="danger"
                onClick={() => {
                  if (window.confirm("Remove this link?")) run(deleteInspiration(item.id), "Removed");
                }}
              >
                Remove
              </GlassButton>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function CutCard({ video, role }: { video: VideoRecord; role: Role }) {
  return (
    <article className="liquid-glass-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold text-gray-900">{video.title}</h3>
        <StatusBadge status={video.status} />
        <ReviewBadge state={video.review.state} />
      </div>
      <p className="mt-1 text-sm text-gray-600">
        {video.fileName} · {formatBytes(video.sizeBytes)} · submitted {formatDate(video.submittedAt)}
      </p>
      {video.inspirationUrl ? (
        <p className="mt-1 break-all text-xs text-gray-500">
          Copied from{" "}
          <a className="underline" href={video.inspirationUrl} target="_blank" rel="noreferrer">
            {video.inspirationUrl}
          </a>
        </p>
      ) : null}
      {video.review.note ? (
        <p className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700">
          <span className="font-semibold">Review:</span> {video.review.note}
        </p>
      ) : null}
      <div className="mt-4">
        <GlassButton onClick={() => openFinalCut(video.storagePath).catch((error: Error) => toast.error(error.message))}>
          Open final cut
        </GlassButton>
      </div>
      {canOversee(role) && <ReviewForm video={video} />}
      {role === "owner" && <UploadControls video={video} />}
    </article>
  );
}

function ReviewForm({ video }: { video: VideoRecord }) {
  const [note, setNote] = useState(video.review.note);
  const [busy, setBusy] = useState(false);

  const save = async (state: ReviewState) => {
    setBusy(true);
    try {
      await reviewVideo(video.id, state, note);
      toast.success(state === "approved" ? "Approved" : "Changes requested");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the review");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 space-y-3 border-t border-gray-200 pt-4">
      <p className="text-sm font-semibold text-gray-900">Review</p>
      <Field label="Note for the editor">
        <textarea className="field-input min-h-[72px]" value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <GlassButton tone="primary" disabled={busy} onClick={() => save("approved")}>
          Approve
        </GlassButton>
        <GlassButton tone="danger" disabled={busy} onClick={() => save("changes_requested")}>
          Request changes
        </GlassButton>
      </div>
    </div>
  );
}

function UploadControls({ video }: { video: VideoRecord }) {
  const { config, youtubeStatus } = useDashboard();
  const [privacy, setPrivacy] = useState<YouTubePrivacy>(video.youtube.privacyStatus ?? "public");
  const [publishAt, setPublishAt] = useState("");
  const [title, setTitle] = useState(video.youtube.title ?? video.title);
  const [description, setDescription] = useState(video.youtube.description ?? DEFAULT_DESCRIPTION);
  const [link, setLink] = useState("");
  const [uploadDate, setUploadDate] = useState(todayInputValue());
  const [busy, setBusy] = useState(false);
  const canPost = youtubeStatus?.connected === true && youtubeStatus.canUpload;
  const posting = video.youtube.uploadState === "queued" || video.youtube.uploadState === "uploading";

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

  const post = () => {
    const scheduled = publishAt ? new Date(publishAt) : null;
    if (scheduled && scheduled.getTime() < Date.now() + 15 * 60 * 1000) {
      toast.error("Schedule at least 15 minutes ahead, or leave Publish at empty to post now.");
      return;
    }
    run(
      () => queueYouTubeUpload(video, config, { privacyStatus: privacy, publishAt: scheduled ? scheduled.toISOString() : null, title, description }),
      scheduled ? "Uploading now, set to go public at the scheduled time" : "Posting to YouTube"
    );
  };

  if (posting) {
    return (
      <div className="mt-5 border-t border-gray-200 pt-4 text-sm text-gray-700">
        <p className="font-semibold text-gray-900">
          {video.youtube.uploadState === "uploading" ? "Uploading to YouTube…" : "Waiting to upload…"}
        </p>
        <p className="mt-1">This card moves to Videos with its link once YouTube has the file.</p>
      </div>
    );
  }

  return (
    <div className="mt-5 space-y-4 border-t border-gray-200 pt-4">
      <p className="text-sm font-semibold text-gray-900">Post to {config.channel.name}</p>
      {video.youtube.uploadState === "failed" && video.youtube.uploadError ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">Last attempt failed: {video.youtube.uploadError}</p>
      ) : null}
      <Field label="YouTube title">
        <input className="field-input" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>
      <Field label="Description">
        <textarea className="field-input min-h-[64px]" maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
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
      </div>
      <div className="flex flex-wrap gap-2">
        <GlassButton tone="primary" disabled={busy || !canPost} onClick={post}>
          {video.youtube.uploadState === "failed" ? "Try again" : publishAt ? "Schedule on YouTube" : "Post to YouTube"}
        </GlassButton>
        {video.status !== "ready" ? (
          <GlassButton disabled={busy} onClick={() => run(() => updateVideo(video.id, { status: "ready" }), "Marked ready")}>
            Mark ready
          </GlassButton>
        ) : null}
      </div>
      {!canPost ? (
        <p className="text-xs text-gray-500">
          {youtubeStatus?.connected ? "Reconnect YouTube in Settings and allow uploads to post from here." : "Connect YouTube in Settings to post from here."}
        </p>
      ) : null}

      <div className="space-y-3 rounded-lg border border-gray-200 p-3">
        <p className="text-sm text-gray-600">
          Posted it yourself? Paste the link. Shorts posted with this exact title also link on their own at the next sync.
        </p>
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
          <input
            className="field-input"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="https://youtube.com/shorts/…"
          />
          <input className="field-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} />
        </div>
        <GlassButton disabled={busy || !link.trim()} onClick={() => run(() => linkPostedVideo(video, link, dateInputToIso(uploadDate)), "Linked to YouTube")}>
          Save link
        </GlassButton>
      </div>
    </div>
  );
}

export default Queue;
