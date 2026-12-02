import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { useAsyncAction } from "../lib/actions";
import { dateInputToIso, formatBytes, formatDate, formatDateTime, formatEastern, parseLinkInput, todayInputValue } from "../lib/format";
import { scheduleTooSoon } from "../lib/posting";
import { compareNewest, editorLabel, editorRoster, formatPace, isAwaitingUpload, isOpenLink, isWaitingToPost, paceForEditor } from "../lib/stats";
import { VIDEO_ACCEPT, videoFileProblem } from "../lib/videoFile";
import {
  createInspiration,
  deleteInspiration,
  openFinalCut,
  resubmitFinalCut,
  reviewVideo,
  updateInspiration,
  updateVideo,
  updateVideoFields,
} from "../services/dashboardService";
import { DEFAULT_DESCRIPTION, linkPostedVideo, queueYouTubeUpload } from "../services/youtubeUpload";
import { InspirationRecord, Person, ReviewState, Role, VideoRecord, YouTubePrivacy } from "../types";
import { EmptyState, Field, GlassButton, InspirationBadge, ReviewBadge, StatusBadge, Tabs, WorkSection } from "./ui";

const Queue: React.FC = () => {
  const { config, videos, inspirations, role, currentEditor } = useDashboard();
  const editors = useMemo(() => {
    if (role === "editor") return currentEditor ? [currentEditor] : [];
    return editorRoster(config.editors, [...inspirations.filter(isOpenLink), ...videos.filter(isAwaitingUpload)]);
  }, [config.editors, currentEditor, inspirations, role, videos]);
  const [editorId, setEditorId] = useState(editors[0]?.id ?? "");

  useEffect(() => {
    if (!editors.some((editor) => editor.id === editorId)) setEditorId(editors[0]?.id ?? "");
  }, [editorId, editors]);

  const editor = editors.find((person) => person.id === editorId) ?? null;
  const openLinks = (id: string) => inspirations.filter((item) => item.editorId === id && isOpenLink(item)).length;
  const waitingCuts = (id: string) => videos.filter((video) => video.editorId === id && isWaitingToPost(video)).length;

  const body =
    role === "owner"
      ? "Send links, review cuts, and post them."
      : role === "management_partner"
        ? "Review each editor's links and cuts."
        : "Your links and cuts waiting to post.";

  return (
    <WorkSection title={role === "editor" ? "Your queue" : "Queues"} body={body}>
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
                label: editorLabel(person, config.editors),
                count: openLinks(person.id) + waitingCuts(person.id),
              }))}
            />
          )}
          {editor && <EditorQueue editor={editor} role={role} />}
        </>
      )}
    </WorkSection>
  );
};

function EditorQueue({ editor, role }: { editor: Person; role: Role }) {
  const { config, videos, inspirations } = useDashboard();
  const [showDone, setShowDone] = useState(false);
  const links = useMemo(
    () =>
      inspirations
        .filter((item) => item.editorId === editor.id && (showDone || isOpenLink(item)))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [editor.id, inspirations, showDone]
  );
  const cuts = useMemo(
    () => videos.filter((video) => video.editorId === editor.id && isAwaitingUpload(video)).sort(compareNewest),
    [editor.id, videos]
  );
  const pace = paceForEditor(editor, videos, config.cadence.shortsPerEditorPerDay);

  return (
    <div className="grid gap-8 xl:grid-cols-2 xl:gap-6">
      {pace ? <p className="text-sm text-gray-600 xl:col-span-2">{formatPace(pace)}</p> : null}
      <section>
        <div className={`flex items-center justify-between gap-3 ${editor.active ? "mb-4" : "mb-1"}`}>
          <h2 className="text-xl font-extrabold text-gray-900">Inspiration links</h2>
          <button type="button" className="rounded-md text-sm font-semibold text-gray-600 hover:text-gray-900" onClick={() => setShowDone((value) => !value)}>
            {showDone ? "Hide finished" : "Show finished"}
          </button>
        </div>
        {editor.active ? null : <p className="mb-4 text-sm text-gray-600">{editor.name} is inactive. Post or skip what's left.</p>}
        {role === "owner" && editor.active && <AddInspiration editor={editor} />}
        <div className="space-y-3">
          {links.length === 0 ? (
            <EmptyState>No open links for {editor.name}.</EmptyState>
          ) : (
            links.map((item) => <InspirationCard key={item.id} item={item} role={role} />)
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-extrabold text-gray-900">Final cuts to post</h2>
        <div className="space-y-4">
          {cuts.length === 0 ? (
            <EmptyState>Nothing from {editor.name} is waiting.</EmptyState>
          ) : (
            cuts.map((video) => <CutCard key={video.id} video={video} role={role} />)
          )}
        </div>
      </section>
    </div>
  );
}

function AddInspiration({ editor }: { editor: Person }) {
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const { busy, run } = useAsyncAction();

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const link = parseLinkInput(url);
    if (!link) {
      toast.error("Paste a full link, like https://www.youtube.com/shorts/…");
      return;
    }
    run(
      "add",
      async () => {
        await createInspiration(editor, link, note);
        setUrl("");
        setNote("");
      },
      `Sent to ${editor.name}`,
      "Could not add the link"
    );
  };

  return (
    <form onSubmit={add} className="mb-4 space-y-3">
      <Field label="Link">
        <input className="field-input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.youtube.com/shorts/..." />
      </Field>
      <Field label="Note">
        <input className="field-input" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" />
      </Field>
      <GlassButton tone="primary" type="submit" disabled={busy !== null}>
        {busy ? "Adding" : "Add to queue"}
      </GlassButton>
    </form>
  );
}

function InspirationCard({ item, role }: { item: InspirationRecord; role: Role }) {
  const { busy, run } = useAsyncAction();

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
      {isOpenLink(item) && (role === "editor" || role === "owner") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {role === "editor" && item.status === "assigned" && (
            <GlassButton disabled={busy !== null} onClick={() => run("start", () => updateInspiration(item.id, { status: "in_progress" }), "Marked as editing")}>
              {busy === "start" ? "Saving" : "Start editing"}
            </GlassButton>
          )}
          {role === "owner" && (
            <>
              <GlassButton disabled={busy !== null} onClick={() => run("skip", () => updateInspiration(item.id, { status: "skipped" }), "Skipped")}>
                {busy === "skip" ? "Skipping" : "Skip"}
              </GlassButton>
              <GlassButton
                tone="danger"
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm("Remove this link?")) run("remove", () => deleteInspiration(item.id), "Removed");
                }}
              >
                {busy === "remove" ? "Removing" : "Remove"}
              </GlassButton>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function CutCard({ video, role }: { video: VideoRecord; role: Role }) {
  const { busy, run } = useAsyncAction();
  const reviewer = canOversee(role);
  const changesRequested = video.review.state === "changes_requested";
  const posting = video.youtube.uploadState === "writing" || video.youtube.uploadState === "queued" || video.youtube.uploadState === "uploading";

  return (
    <article className="liquid-glass-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold text-gray-900">{video.title}</h3>
        <StatusBadge status={video.status} />
        <ReviewBadge state={video.review.state} />
      </div>
      <p className="mt-1 break-all text-sm text-gray-600">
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
      {video.review.note && !reviewer ? (
        <p className={`mt-3 rounded-md px-3 py-2 text-sm ${changesRequested ? "bg-red-50 text-red-700" : "bg-gray-50 text-gray-700"}`}>
          <span className="font-semibold">{changesRequested ? "Changes requested:" : "Review:"}</span> {video.review.note}
        </p>
      ) : null}
      <div className="mt-4">
        <GlassButton disabled={busy !== null} onClick={() => run("open", () => openFinalCut(video.storagePath))}>
          {busy ? "Opening" : "Open final cut"}
        </GlassButton>
      </div>
      {role === "editor" && changesRequested && !posting && <ResubmitCut video={video} />}
      {reviewer && <ReviewForm video={video} />}
      {role === "owner" && <UploadControls video={video} />}
    </article>
  );
}

function ResubmitCut({ video }: { video: VideoRecord }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [fileName, setFileName] = useState("");
  const { run } = useAsyncAction();

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const problem = videoFileProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setFileName(file.name);
    setProgress(0);
    await run("resubmit", () => resubmitFinalCut(video, file, setProgress), "Fixed version sent for review", "Upload failed");
    setProgress(null);
    setFileName("");
  };

  return (
    <div className="mt-4">
      <Field label="Resubmit">
        <div className="flex flex-wrap items-center gap-3">
          <input
            className="block text-sm text-gray-700"
            type="file"
            accept={VIDEO_ACCEPT}
            disabled={progress !== null}
            onChange={(event) => {
              choose(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {fileName ? (
            <span className="min-w-0 break-all text-sm text-gray-600">
              {fileName}
              {progress !== null ? ` · Uploading ${progress}%` : ""}
            </span>
          ) : null}
        </div>
      </Field>
    </div>
  );
}

function ReviewForm({ video }: { video: VideoRecord }) {
  const [note, setNote] = useState(video.review.note);
  const { busy, run } = useAsyncAction();

  const save = (state: ReviewState) =>
    run(state, () => reviewVideo(video.id, state, note), state === "approved" ? "Approved" : "Changes requested", "Could not save the review");

  return (
    <div className="mt-4 space-y-3">
      <Field label="Note">
        <textarea className="field-input min-h-[72px]" value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <GlassButton tone="primary" disabled={busy !== null} onClick={() => save("approved")}>
          {busy === "approved" ? "Saving" : "Approve"}
        </GlassButton>
        <GlassButton tone="danger" disabled={busy !== null} onClick={() => save("changes_requested")}>
          {busy === "changes_requested" ? "Saving" : "Request changes"}
        </GlassButton>
      </div>
    </div>
  );
}

function UploadControls({ video }: { video: VideoRecord }) {
  const { config, videos, youtubeStatus } = useDashboard();
  const [privacy, setPrivacy] = useState<YouTubePrivacy>(video.youtube.privacyStatus ?? "public");
  const [publishAt, setPublishAt] = useState("");
  const [title, setTitle] = useState(video.youtube.title ?? video.title);
  const [description, setDescription] = useState(video.youtube.description ?? DEFAULT_DESCRIPTION);
  const [link, setLink] = useState("");
  const [uploadDate, setUploadDate] = useState(todayInputValue());
  const { busy, run } = useAsyncAction();
  const canPost = youtubeStatus?.connected === true && youtubeStatus.canUpload;
  const writing = video.youtube.uploadState === "writing";
  const uploading = video.youtube.uploadState === "uploading";
  const posting = writing || uploading || video.youtube.uploadState === "queued";
  const now = useNow(posting);
  const startedAt = uploading ? video.youtube.uploadStartedAt : video.youtube.queuedAt;
  const stuck = posting && (!startedAt || now - Date.parse(startedAt) > STUCK_AFTER_MS);
  const fallback = "Could not update this cut";

  const reset = () =>
    run(
      "reset",
      () =>
        updateVideoFields(video.id, {
          status: "ready",
          "youtube.uploadState": "failed",
          "youtube.uploadError": uploading
            ? "Upload timed out. Check YouTube Studio before retrying."
            : "The upload never started. Check that the YouTube functions are deployed, then try again.",
        }),
      "Reset",
      fallback
    );

  const send = (writeCopy: boolean) => {
    const scheduled = !writeCopy || !publishAt ? null : new Date(publishAt);
    if (writeCopy && publishAt && scheduleTooSoon(new Date(publishAt).toISOString())) {
      toast.error("Schedule at least 15 minutes ahead, or leave Publish at empty.");
      return;
    }
    if (!writeCopy && publishAt) {
      toast.error("Clear Publish at to post now, or use Schedule.");
      return;
    }
    run(
      writeCopy ? "schedule" : "post",
      () =>
        queueYouTubeUpload(video, config, {
          privacyStatus: privacy,
          publishAt: scheduled ? scheduled.toISOString() : null,
          title,
          description,
          writeCopy,
        }),
      writeCopy ? "Writing the title and description" : "Posting to YouTube",
      fallback
    );
  };

  if (posting) {
    return (
      <div className="mt-4 text-sm text-gray-700">
        <p className="font-semibold text-gray-900">
          {stuck ? "This upload looks stuck" : writing ? "Writing the title and description…" : uploading ? "Uploading to YouTube…" : "Waiting to upload…"}
        </p>
        <p className="mt-1">
          {stuck
            ? `Started ${startedAt ? formatDateTime(startedAt) : "a while ago"}. Reset to post again or paste the link.`
            : video.youtube.publishAt
              ? `Goes public ${formatEastern(video.youtube.publishAt)}.${video.youtube.title ? ` ${video.youtube.title}` : ""}`
              : "Moves to Videos once YouTube has the file."}
        </p>
        {stuck ? (
          <GlassButton className="mt-3" disabled={busy !== null} onClick={reset}>
            {busy === "reset" ? "Resetting" : "Reset"}
          </GlassButton>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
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
        <Field label="Publish at">
          <input className="field-input" type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} />
        </Field>
      </div>
      <p className="text-sm text-gray-600">Schedule writes the title and description, then uploads. An empty time uses the next 9:35 AM or 9:46 PM ET. Approved shorts are also picked up then.</p>
      <div className="flex flex-wrap gap-2">
        <GlassButton tone="primary" disabled={busy !== null || !canPost} onClick={() => send(true)}>
          {busy === "schedule" ? "Sending" : "Schedule"}
        </GlassButton>
        <GlassButton disabled={busy !== null || !canPost} onClick={() => send(false)}>
          {busy === "post" ? "Sending" : "Post now"}
        </GlassButton>
        {video.status !== "ready" ? (
          <GlassButton disabled={busy !== null} onClick={() => run("ready", () => updateVideo(video.id, { status: "ready" }), "Marked ready", fallback)}>
            {busy === "ready" ? "Saving" : "Mark ready"}
          </GlassButton>
        ) : null}
      </div>
      {!canPost ? (
        <p className="text-xs text-gray-500">
          {youtubeStatus?.connected ? "Reconnect YouTube in Settings and allow uploads to post from here." : "Connect YouTube in Settings to post from here."}
        </p>
      ) : null}

      <div className="space-y-3">
        <p className="text-sm text-gray-600">Paste a link you posted, or it links by title on the next sync.</p>
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
          <Field label="YouTube link">
            <input
              className="field-input"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://youtube.com/shorts/…"
            />
          </Field>
          <Field label="Upload date">
            <input className="field-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} />
          </Field>
        </div>
        <GlassButton
          disabled={busy !== null || !link.trim()}
          onClick={() => run("link", () => linkPostedVideo(video, link, dateInputToIso(uploadDate), videos), "Linked to YouTube", fallback)}
        >
          {busy === "link" ? "Saving" : "Save link"}
        </GlassButton>
      </div>
    </div>
  );
}

const STUCK_AFTER_MS = 15 * 60 * 1000;

/** Current time, ticking every minute while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

export default Queue;
