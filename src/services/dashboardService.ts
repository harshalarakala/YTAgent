import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytesResumable } from "firebase/storage";
import { DEFAULT_CONFIG, withDerivedEmails } from "../config/defaults";
import {
  DashboardConfig,
  Person,
  VideoPatch,
  VideoRecord,
  VideoStatus,
  YouTubeMeta,
  YouTubePrivacy,
  YouTubeUploadState,
} from "../types";
import { auth, db, storage } from "./firebaseConfig";

const CONFIG_DOC = doc(db, "ytagent_config", "dashboard");
const VIDEOS = collection(db, "ytagent_videos");

export function subscribeConfig(
  onData: (config: DashboardConfig | null) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    CONFIG_DOC,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(normalizeConfig(snapshot.data()));
    },
    (error) => onError(error.message)
  );
}

export function subscribeVideos(
  onData: (videos: VideoRecord[]) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    VIDEOS,
    (snapshot) => {
      onData(snapshot.docs.map((item) => normalizeVideo(item.id, item.data())));
    },
    (error) => onError(error.message)
  );
}

export async function seedDashboardConfig(): Promise<void> {
  await setDoc(CONFIG_DOC, withDerivedEmails(DEFAULT_CONFIG));
}

export async function saveDashboardConfig(config: DashboardConfig): Promise<void> {
  await setDoc(CONFIG_DOC, withDerivedEmails(config));
}

export async function uploadFinalCut(
  videoId: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<{ storagePath: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in before uploading a final cut.");
  const storagePath = `ytagent/final-cuts/${user.uid}/${videoId}/${safeFileName(file.name)}`;
  const task = uploadBytesResumable(ref(storage, storagePath), file, {
    contentType: file.type || "video/mp4",
  });

  await new Promise<void>((resolve, reject) => {
    task.on(
      "state_changed",
      (snapshot) => {
        if (!snapshot.totalBytes) return;
        onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
      },
      (error) => reject(error),
      () => resolve()
    );
  });

  return { storagePath };
}

export async function createVideo(record: VideoRecord): Promise<void> {
  await setDoc(doc(VIDEOS, record.id), record);
}

export async function updateVideo(id: string, patch: VideoPatch): Promise<void> {
  await updateDoc(doc(VIDEOS, id), {
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteVideo(id: string): Promise<void> {
  await deleteDoc(doc(VIDEOS, id));
}

export async function openFinalCut(storagePath: string): Promise<void> {
  const url = await getDownloadURL(ref(storage, storagePath));
  window.open(url, "_blank", "noopener,noreferrer");
}

export function emptyYouTube(channelId: string): YouTubeMeta {
  return {
    videoId: null,
    channelId,
    privacyStatus: null,
    publishAt: null,
    uploadState: "not_started",
    uploadError: null,
    queuedAt: null,
  };
}

export function buildVideoRecord(input: {
  id: string;
  title: string;
  editor: Person;
  partner: Person | null;
  file: File;
  storagePath: string;
  channelId: string;
}): VideoRecord {
  const now = new Date().toISOString();
  return {
    id: input.id,
    editorId: input.editor.id,
    editorEmail: input.editor.email.trim().toLowerCase(),
    editorName: input.editor.name,
    partnerId: input.partner?.id ?? null,
    partnerEmail: input.partner?.email.trim().toLowerCase() || null,
    partnerName: input.partner?.name ?? null,
    title: input.title.trim(),
    uploadDate: null,
    submittedAt: now,
    views: 0,
    revenueCents: 0,
    status: "submitted",
    fileName: input.file.name,
    storagePath: input.storagePath,
    contentType: input.file.type || "video/mp4",
    sizeBytes: input.file.size,
    youtube: emptyYouTube(input.channelId),
    createdAt: now,
    updatedAt: now,
  };
}

function safeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  return cleaned.slice(0, 120) || "final-cut.mp4";
}

function normalizeConfig(data: DocumentData): DashboardConfig {
  const editors = Array.isArray(data.editors) ? data.editors.map(normalizePerson) : DEFAULT_CONFIG.editors;
  const partners = Array.isArray(data.partners) ? data.partners.map(normalizePerson) : DEFAULT_CONFIG.partners;
  return withDerivedEmails({
    channel: {
      name: stringOr(data.channel?.name, DEFAULT_CONFIG.channel.name),
      channelId: stringOr(data.channel?.channelId, DEFAULT_CONFIG.channel.channelId),
      url: stringOr(data.channel?.url, DEFAULT_CONFIG.channel.url),
    },
    cadence: {
      shortsPerEditorPerDay: numberOr(data.cadence?.shortsPerEditorPerDay, 1),
    },
    editors,
    partners,
    ownerEmail: stringOr(data.ownerEmail, DEFAULT_CONFIG.ownerEmail),
    editorEmails: [],
    partnerEmails: [],
  });
}

function normalizePerson(value: DocumentData): Person {
  return {
    id: stringOr(value.id, crypto.randomUUID()),
    name: stringOr(value.name, "Untitled"),
    email: stringOr(value.email, ""),
    active: value.active !== false,
  };
}

function normalizeVideo(id: string, data: DocumentData): VideoRecord {
  const status = isStatus(data.status) ? data.status : "submitted";
  return {
    id,
    editorId: stringOr(data.editorId, ""),
    editorEmail: stringOr(data.editorEmail, ""),
    editorName: stringOr(data.editorName, "Editor"),
    partnerId: data.partnerId ? String(data.partnerId) : null,
    partnerEmail: data.partnerEmail ? String(data.partnerEmail) : null,
    partnerName: data.partnerName ? String(data.partnerName) : null,
    title: stringOr(data.title, "Untitled short"),
    uploadDate: data.uploadDate ? String(data.uploadDate) : null,
    submittedAt: stringOr(data.submittedAt, data.createdAt || new Date().toISOString()),
    views: numberOr(data.views, 0),
    revenueCents: numberOr(data.revenueCents, 0),
    status,
    fileName: stringOr(data.fileName, ""),
    storagePath: stringOr(data.storagePath, ""),
    contentType: stringOr(data.contentType, "video/mp4"),
    sizeBytes: numberOr(data.sizeBytes, 0),
    youtube: normalizeYouTube(data.youtube, stringOr(data.youtube?.channelId, DEFAULT_CONFIG.channel.channelId)),
    createdAt: stringOr(data.createdAt, data.submittedAt || new Date().toISOString()),
    updatedAt: stringOr(data.updatedAt, data.createdAt || new Date().toISOString()),
  };
}

function normalizeYouTube(value: DocumentData | undefined, channelId: string): YouTubeMeta {
  const uploadState = isUploadState(value?.uploadState) ? value?.uploadState : "not_started";
  const privacy = isPrivacy(value?.privacyStatus) ? value?.privacyStatus : null;
  return {
    videoId: value?.videoId ? String(value.videoId) : null,
    channelId: stringOr(value?.channelId, channelId),
    privacyStatus: privacy,
    publishAt: value?.publishAt ? String(value.publishAt) : null,
    uploadState,
    uploadError: value?.uploadError ? String(value.uploadError) : null,
    queuedAt: value?.queuedAt ? String(value.queuedAt) : null,
  };
}

function isStatus(value: unknown): value is VideoStatus {
  return value === "submitted" || value === "ready" || value === "queued" || value === "uploaded" || value === "live";
}

function isUploadState(value: unknown): value is YouTubeUploadState {
  return value === "not_started" || value === "queued" || value === "uploading" || value === "uploaded" || value === "failed";
}

function isPrivacy(value: unknown): value is YouTubePrivacy {
  return value === "public" || value === "unlisted" || value === "private";
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : fallback;
}

export function currentUser(): User | null {
  return auth.currentUser;
}
