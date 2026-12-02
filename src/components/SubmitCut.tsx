import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { activePeople } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatBytes } from "../lib/format";
import { buildVideoRecord, createVideo, updateInspiration, uploadFinalCut } from "../services/dashboardService";
import { Field, GlassButton, PageIntro } from "./ui";

const SubmitCut: React.FC = () => {
  const { config, inspirations, role, user } = useDashboard();
  const editors = activePeople(config.editors);
  const email = (user?.email || "").toLowerCase();
  const selfEditor = useMemo(() => editors.find((editor) => editor.email.toLowerCase() === email), [editors, email]);
  const lockedEditor = role === "editor";
  const [editorId, setEditorId] = useState(selfEditor?.id || editors[0]?.id || "");
  const chosenEditorId = lockedEditor ? selfEditor?.id || "" : editorId;
  const openLinks = useMemo(
    () =>
      inspirations
        .filter((item) => item.editorId === chosenEditorId && (item.status === "assigned" || item.status === "in_progress"))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [chosenEditorId, inspirations]
  );
  const [inspirationId, setInspirationId] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!openLinks.some((item) => item.id === inspirationId)) setInspirationId(openLinks[0]?.id ?? "");
  }, [inspirationId, openLinks]);

  const onFile = (next: File | null) => {
    if (next && !next.type.startsWith("video/")) {
      toast.error("Drop a video file");
      return;
    }
    setFile(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const editor = editors.find((person) => person.id === chosenEditorId);
    if (!editor) {
      toast.error("Your email is not attached to an active editor");
      return;
    }
    if (!file || !title.trim()) {
      toast.error("Add a title and a final cut");
      return;
    }
    const inspiration = openLinks.find((item) => item.id === inspirationId) ?? null;
    const id = crypto.randomUUID();
    setProgress(0);
    try {
      const uploaded = await uploadFinalCut(id, file, setProgress);
      await createVideo(
        buildVideoRecord({
          id,
          title,
          editor,
          inspiration,
          file,
          storagePath: uploaded.storagePath,
          channelId: config.channel.channelId,
        })
      );
      if (inspiration) await updateInspiration(inspiration.id, { status: "submitted", videoId: id });
      toast.success("Final cut submitted");
      setTitle("");
      setFile(null);
      setProgress(null);
    } catch (error) {
      setProgress(null);
      toast.error(error instanceof Error ? error.message : "Upload failed");
    }
  };

  return (
    <div>
      <PageIntro
        eyebrow={config.channel.name}
        title="Submit a final cut"
        body={`Drop the finished short for ${config.channel.name}. It goes into ${lockedEditor ? "your" : "that editor's"} queue for review and posting.`}
      />
      <form onSubmit={submit} className="liquid-glass-card max-w-2xl space-y-4 p-5 sm:p-6">
        {!lockedEditor && (
          <Field label="Editor">
            <select className="field-input" value={chosenEditorId} onChange={(event) => setEditorId(event.target.value)}>
              {editors.map((editor) => (
                <option key={editor.id} value={editor.id}>
                  {editor.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Inspiration link">
          <select className="field-input" value={inspirationId} onChange={(event) => setInspirationId(event.target.value)}>
            <option value="">None</option>
            {openLinks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.note ? `${item.note} · ` : ""}
                {item.url}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input className="field-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Short title" />
        </Field>
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            onFile(event.dataTransfer.files[0] ?? null);
          }}
          className={`rounded-xl border-2 border-dashed px-4 py-10 text-center ${dragging ? "border-gray-900 bg-gray-50" : "border-gray-300"}`}
        >
          <p className="font-semibold text-gray-900">{file ? file.name : "Drop the final cut here"}</p>
          <p className="mt-1 text-sm text-gray-500">{file ? formatBytes(file.size) : "MP4 or another video file"}</p>
          <label className="mt-4 inline-block cursor-pointer text-sm font-semibold text-gray-900 underline">
            Choose a file
            <input className="hidden" type="file" accept="video/*" onChange={(event) => onFile(event.target.files?.[0] ?? null)} />
          </label>
        </div>
        {progress !== null && <p className="text-sm font-semibold text-gray-700">Uploading {progress}%</p>}
        <GlassButton tone="primary" type="submit" disabled={progress !== null}>
          Submit final cut
        </GlassButton>
      </form>
    </div>
  );
};

export default SubmitCut;
