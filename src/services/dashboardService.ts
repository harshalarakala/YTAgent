import {
  collection,
  CollectionReference,
  deleteDoc,
  doc,
  DocumentData,
  onSnapshot,
  query,
  Query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytesResumable } from "firebase/storage";
import { DEFAULT_CONFIG, withDerivedEmails } from "../config/defaults";
import { nonNegativeCents, normalizeLockedCents } from "../lib/pay";
import { videoContentType } from "../lib/videoFile";
import {
  AdjustmentRecord,
  ChannelFinance,
  ChannelMonth,
  DashboardConfig,
  InspirationPatch,
  InspirationRecord,
  InspirationStatus,
  PaymentRecord,
  PayMethod,
  Person,
  ReviewMeta,
  ReviewState,
  Role,
  VideoPatch,
  VideoRecord,
  VideoStatus,
  YouTubeConnectionStatus,
  YouTubeLinkSource,
  YouTubeMeta,
  YouTubePrivacy,
  YouTubeUploadState,
} from "../types";
import { auth, db, storage } from "./firebaseConfig";

const CONFIG_DOC = doc(db, "ytagent_config", "dashboard");
const YOUTUBE_STATUS_DOC = doc(db, "ytagent_youtube", "status");
const FINANCE_DOC = doc(db, "ytagent_youtube", "finance");
const VIDEOS = collection(db, "ytagent_videos");
const INSPIRATIONS = collection(db, "ytagent_inspirations");
const PAYMENTS = collection(db, "ytagent_payments");
const ADJUSTMENTS = collection(db, "ytagent_adjustments");

let sampleMode = false;

export function setSampleMode(enabled: boolean): void {
  sampleMode = enabled;
}

function guardWrite(): void {
  if (sampleMode) throw new Error("Sample data is read-only. Turn off sample data in testing mode to save changes.");
}

export function subscribeConfig(
  onData: (config: DashboardConfig | null) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    CONFIG_DOC,
    (snapshot) => {
      if (!snapshot.exists() && snapshot.metadata.fromCache) return;
      onData(snapshot.exists() ? normalizeConfig(snapshot.data()) : null);
    },
    (error) => onError(error.message)
  );
}

export function subscribeVideos(
  role: Role,
  email: string,
  onData: (videos: VideoRecord[]) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    scoped(VIDEOS, role, email),
    (snapshot) => onData(snapshot.docs.map((item) => normalizeVideo(item.id, item.data()))),
    (error) => onError(error.message)
  );
}

export function subscribeUnclaimedVideos(
  onData: (videos: VideoRecord[]) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    query(VIDEOS, where("editorEmail", "==", "")),
    (snapshot) => onData(snapshot.docs.map((item) => normalizeVideo(item.id, item.data()))),
    (error) => onError(error.message)
  );
}

export function subscribeInspirations(
  role: Role,
  email: string,
  onData: (items: InspirationRecord[]) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    scoped(INSPIRATIONS, role, email),
    (snapshot) => onData(snapshot.docs.map((item) => normalizeInspiration(item.id, item.data()))),
    (error) => onError(error.message)
  );
}

export function subscribePayments(
  role: Role,
  email: string,
  onData: (payments: PaymentRecord[]) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    scoped(PAYMENTS, role, email),
    (snapshot) => onData(snapshot.docs.map((item) => normalizePayment(item.id, item.data()))),
    (error) => onError(error.message)
  );
}

export function subscribeAdjustments(
  role: Role,
  email: string,
  onData: (adjustments: AdjustmentRecord[]) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    scoped(ADJUSTMENTS, role, email),
    (snapshot) => onData(snapshot.docs.map((item) => normalizeAdjustment(item.id, item.data()))),
    (error) => onError(error.message)
  );
}

function scoped(source: CollectionReference, role: Role, email: string): Query | CollectionReference {
  return role === "editor" ? query(source, where("editorEmail", "==", email)) : source;
}

export async function seedDashboardConfig(): Promise<void> {
  await setDoc(CONFIG_DOC, withDerivedEmails(DEFAULT_CONFIG));
}

export async function saveDashboardConfig(config: DashboardConfig): Promise<void> {
  guardWrite();
  await setDoc(CONFIG_DOC, withDerivedEmails(config));
}

export async function uploadFinalCut(
  videoId: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<{ storagePath: string }> {
  guardWrite();
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in before uploading a final cut.");
  const storagePath = `ytagent/final-cuts/${user.uid}/${videoId}/${safeFileName(file.name)}`;
  const task = uploadBytesResumable(ref(storage, storagePath), file, {
    contentType: videoContentType(file) ?? "video/mp4",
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

/** An editor's fix for a cut with changes requested: replaces the file and sends it back to review. */
export async function resubmitFinalCut(video: VideoRecord, file: File, onProgress: (percent: number) => void): Promise<void> {
  const { storagePath } = await uploadFinalCut(video.id, file, onProgress);
  const now = new Date().toISOString();
  await updateDoc(doc(VIDEOS, video.id), {
    storagePath,
    fileName: file.name,
    sizeBytes: file.size,
    contentType: videoContentType(file) ?? "video/mp4",
    submittedAt: now,
    status: "submitted",
    review: emptyReview(),
    updatedAt: now,
  });
}

export async function createVideo(record: VideoRecord): Promise<void> {
  guardWrite();
  await setDoc(doc(VIDEOS, record.id), record);
}

export async function updateVideo(id: string, patch: VideoPatch): Promise<void> {
  guardWrite();
  await updateDoc(doc(VIDEOS, id), { ...patch, updatedAt: new Date().toISOString() });
}

/** Writes only the given fields. Use "youtube.x" paths so fields the Cloud Functions write meanwhile aren't overwritten. */
export async function updateVideoFields(id: string, fields: Record<string, unknown>): Promise<void> {
  guardWrite();
  await updateDoc(doc(VIDEOS, id), { ...fields, updatedAt: new Date().toISOString() });
}

export async function deleteVideo(id: string): Promise<void> {
  guardWrite();
  await deleteDoc(doc(VIDEOS, id));
}

export async function reviewVideo(id: string, state: ReviewState, note: string): Promise<void> {
  guardWrite();
  const now = new Date().toISOString();
  await updateDoc(doc(VIDEOS, id), {
    review: {
      state,
      note: note.trim(),
      reviewerEmail: auth.currentUser?.email?.toLowerCase() ?? null,
      reviewedAt: now,
    },
    updatedAt: now,
  });
}

/** Call straight from a click handler: the tab opens before the await, or Safari treats it as an unrequested popup. */
export async function openFinalCut(storagePath: string): Promise<void> {
  if (!storagePath) throw new Error("Sample shorts do not have a video file.");
  const tab = window.open("", "_blank");
  if (!tab) throw new Error("Your browser blocked the new tab. Allow pop-ups for this site and try again.");
  tab.opener = null;
  try {
    tab.location.href = await getDownloadURL(ref(storage, storagePath));
  } catch (error) {
    tab.close();
    throw error;
  }
}

export async function createInspiration(editor: Person, url: string, note: string): Promise<void> {
  guardWrite();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const record: InspirationRecord = {
    id,
    editorId: editor.id,
    editorEmail: editor.email.trim().toLowerCase(),
    editorName: editor.name,
    url: url.trim(),
    note: note.trim(),
    status: "assigned",
    videoId: null,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(INSPIRATIONS, id), record);
}

export async function updateInspiration(id: string, patch: InspirationPatch): Promise<void> {
  guardWrite();
  await updateDoc(doc(INSPIRATIONS, id), { ...patch, updatedAt: new Date().toISOString() });
}

export async function deleteInspiration(id: string): Promise<void> {
  guardWrite();
  await deleteDoc(doc(INSPIRATIONS, id));
}

export function subscribeYouTubeStatus(
  onData: (status: YouTubeConnectionStatus | null) => void,
  onError: (message: string) => void
): () => void {
  return onSnapshot(
    YOUTUBE_STATUS_DOC,
    (snapshot) => onData(snapshot.exists() ? normalizeYouTubeStatus(snapshot.data()) : null),
    (error) => onError(error.message)
  );
}

export function subscribeFinance(onData: (finance: ChannelFinance | null) => void, onError: (message: string) => void): () => void {
  return onSnapshot(
    FINANCE_DOC,
    (snapshot) => onData(snapshot.exists() ? normalizeFinance(snapshot.data()) : null),
    (error) => onError(error.message)
  );
}

function normalizeFinance(data: DocumentData): ChannelFinance {
  const months = Array.isArray(data.months) ? data.months.map(normalizeChannelMonth).filter((month) => month.month) : [];
  return {
    available: data.available !== false,
    currency: stringOr(data.currency, "USD"),
    timezone: stringOr(data.timezone, "America/Los_Angeles"),
    updatedAt: data.updatedAt ? String(data.updatedAt) : null,
    months,
    note: data.note ? String(data.note) : null,
  };
}

function normalizeChannelMonth(value: DocumentData): ChannelMonth {
  return {
    month: /^\d{4}-\d{2}$/.test(String(value?.month ?? "")) ? String(value.month) : "",
    revenueCents: numberOr(value?.revenueCents, 0),
    views: numberOr(value?.views, 0),
    partial: value?.partial === true,
  };
}

export function emptyYouTube(channelId: string): YouTubeMeta {
  return {
    videoId: null,
    url: null,
    channelId,
    title: null,
    description: null,
    privacyStatus: null,
    publishAt: null,
    publishedAt: null,
    uploadState: "not_started",
    uploadError: null,
    queuedAt: null,
    uploadStartedAt: null,
    linkedBy: null,
    likes: 0,
    comments: 0,
    syncedAt: null,
  };
}

function emptyReview(): ReviewMeta {
  return { state: "pending", note: "", reviewerEmail: null, reviewedAt: null };
}

export function buildVideoRecord(input: {
  id: string;
  title: string;
  editor: Person;
  inspiration: InspirationRecord | null;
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
    inspirationId: input.inspiration?.id ?? null,
    inspirationUrl: input.inspiration?.url ?? null,
    title: input.title.trim(),
    uploadDate: null,
    submittedAt: now,
    views: 0,
    revenueCents: 0,
    revenueSource: "manual",
    revenueManualCents: null,
    revenueByMonth: {},
    status: "submitted",
    review: emptyReview(),
    fileName: input.file.name,
    storagePath: input.storagePath,
    contentType: videoContentType(input.file) ?? "video/mp4",
    sizeBytes: input.file.size,
    youtube: emptyYouTube(input.channelId),
    tracking: "active",
    editorPayCents: null,
    createdAt: now,
    updatedAt: now,
  };
}

function safeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  return cleaned.slice(0, 120) || "final-cut.mp4";
}

function normalizeConfig(data: DocumentData): DashboardConfig {
  const editors = Array.isArray(data.editors)
    ? data.editors.map((person: DocumentData, index: number) => normalizePerson(person, `editor-${index}`, true))
    : DEFAULT_CONFIG.editors;
  const managementSource = Array.isArray(data.managementPartners) ? data.managementPartners : data.partners;
  const managementPartners = Array.isArray(managementSource)
    ? managementSource.map((person: DocumentData, index: number) => normalizePerson(person, `partner-${index}`))
    : DEFAULT_CONFIG.managementPartners;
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
    managementPartners,
    ownerEmail: stringOr(data.ownerEmail, DEFAULT_CONFIG.ownerEmail),
    editorEmails: [],
    managementPartnerEmails: [],
  });
}

/** Falls back to an id derived from the list position, so it stays the same across snapshots. */
function normalizePerson(value: DocumentData, fallbackPrefix: string, includePay = false): Person {
  const slug = String(value.email || value.name || "person")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const person: Person = {
    id: stringOr(value.id, `${fallbackPrefix}-${slug}`),
    name: stringOr(value.name, "Untitled"),
    email: stringOr(value.email, ""),
    active: value.active !== false,
  };
  if (!includePay) return person;
  const raw = value.pay && typeof value.pay === "object" ? (value.pay as DocumentData).perShortCents : undefined;
  return { ...person, pay: { perShortCents: nonNegativeCents(raw) } };
}

function normalizeVideo(id: string, data: DocumentData): VideoRecord {
  return {
    id,
    editorId: stringOr(data.editorId, ""),
    editorEmail: stringOr(data.editorEmail, ""),
    editorName: stringOr(data.editorName, ""),
    tracking: data.tracking === "untracked" ? "untracked" : "active",
    inspirationId: data.inspirationId ? String(data.inspirationId) : null,
    inspirationUrl: data.inspirationUrl ? String(data.inspirationUrl) : null,
    title: stringOr(data.title, "Untitled short"),
    uploadDate: data.uploadDate ? String(data.uploadDate) : null,
    submittedAt: stringOr(data.submittedAt, data.createdAt || new Date().toISOString()),
    views: numberOr(data.views, 0),
    revenueCents: numberOr(data.revenueCents, 0),
    revenueSource: data.revenueSource === "youtube" ? "youtube" : "manual",
    revenueManualCents: data.revenueManualCents == null ? null : numberOr(data.revenueManualCents, 0),
    revenueByMonth: normalizeMonthMap(data.revenueByMonth),
    status: isVideoStatus(data.status) ? data.status : "submitted",
    review: normalizeReview(data.review),
    fileName: stringOr(data.fileName, ""),
    storagePath: stringOr(data.storagePath, ""),
    contentType: stringOr(data.contentType, "video/mp4"),
    sizeBytes: numberOr(data.sizeBytes, 0),
    youtube: normalizeYouTube(data.youtube, DEFAULT_CONFIG.channel.channelId),
    editorPayCents: normalizeLockedCents(data.editorPayCents),
    createdAt: stringOr(data.createdAt, data.submittedAt || new Date().toISOString()),
    updatedAt: stringOr(data.updatedAt, data.createdAt || new Date().toISOString()),
  };
}

function normalizeInspiration(id: string, data: DocumentData): InspirationRecord {
  return {
    id,
    editorId: stringOr(data.editorId, ""),
    editorEmail: stringOr(data.editorEmail, ""),
    editorName: stringOr(data.editorName, "Editor"),
    url: stringOr(data.url, ""),
    note: typeof data.note === "string" ? data.note : "",
    status: isInspirationStatus(data.status) ? data.status : "assigned",
    videoId: data.videoId ? String(data.videoId) : null,
    createdAt: stringOr(data.createdAt, new Date().toISOString()),
    updatedAt: stringOr(data.updatedAt, data.createdAt || new Date().toISOString()),
  };
}

function normalizeReview(value: DocumentData | undefined): ReviewMeta {
  return {
    state: isReviewState(value?.state) ? value?.state : "pending",
    note: typeof value?.note === "string" ? value.note : "",
    reviewerEmail: value?.reviewerEmail ? String(value.reviewerEmail) : null,
    reviewedAt: value?.reviewedAt ? String(value.reviewedAt) : null,
  };
}

function normalizeYouTube(value: DocumentData | undefined, channelId: string): YouTubeMeta {
  return {
    videoId: value?.videoId ? String(value.videoId) : null,
    url: value?.url ? String(value.url) : null,
    channelId: stringOr(value?.channelId, channelId),
    title: typeof value?.title === "string" ? value.title : null,
    description: typeof value?.description === "string" ? value.description : null,
    privacyStatus: isPrivacy(value?.privacyStatus) ? value?.privacyStatus : null,
    publishAt: value?.publishAt ? String(value.publishAt) : null,
    publishedAt: value?.publishedAt ? String(value.publishedAt) : null,
    uploadState: isUploadState(value?.uploadState) ? value?.uploadState : "not_started",
    uploadError: value?.uploadError ? String(value.uploadError) : null,
    queuedAt: value?.queuedAt ? String(value.queuedAt) : null,
    uploadStartedAt: value?.uploadStartedAt ? String(value.uploadStartedAt) : null,
    linkedBy: isLinkSource(value?.linkedBy) ? value?.linkedBy : null,
    likes: numberOr(value?.likes, 0),
    comments: numberOr(value?.comments, 0),
    syncedAt: value?.syncedAt ? String(value.syncedAt) : null,
  };
}

function normalizeYouTubeStatus(data: DocumentData): YouTubeConnectionStatus {
  const summary = data.lastSyncSummary;
  return {
    connected: data.connected === true,
    channelId: stringOr(data.channelId, ""),
    channelTitle: stringOr(data.channelTitle, ""),
    connectedAt: data.connectedAt ? String(data.connectedAt) : null,
    canUpload: data.canUpload === true,
    canReadRevenue: data.canReadRevenue === true,
    lastSyncAt: data.lastSyncAt ? String(data.lastSyncAt) : null,
    lastSyncSummary: summary
      ? {
          linked: numberOr(summary.linked, 0),
          imported: numberOr(summary.imported, 0),
          updated: numberOr(summary.updated, 0),
          missing: numberOr(summary.missing, 0),
          revenueUpdated: numberOr(summary.revenueUpdated, 0),
          revenueNote: summary.revenueNote ? String(summary.revenueNote) : null,
        }
      : null,
    lastError: data.lastError ? String(data.lastError) : null,
    revenueNote: data.revenueNote ? String(data.revenueNote) : null,
  };
}

function isLinkSource(value: unknown): value is YouTubeLinkSource {
  return value === "upload" || value === "manual" || value === "auto_match" || value === "import";
}

const PAY_METHODS: PayMethod[] = ["paypal", "wise", "bank", "other"];

function actorEmail(): string {
  const email = auth.currentUser?.email?.toLowerCase() ?? "";
  if (!email) throw new Error("Sign in before recording pay.");
  return email;
}

/** Locks the editor's current rate onto posted shorts that do not have one yet. */
export async function lockEditorPay(editorId: string, videos: VideoRecord[], perShortCents: number): Promise<number> {
  guardWrite();
  const cents = nonNegativeCents(perShortCents);
  const targets = videos.filter(
    (video) =>
      video.editorId === editorId &&
      video.editorPayCents == null &&
      Boolean(video.youtube.videoId) &&
      (video.status === "uploaded" || video.status === "live")
  );
  const now = new Date().toISOString();
  for (let index = 0; index < targets.length; index += 400) {
    const batch = writeBatch(db);
    for (const video of targets.slice(index, index + 400)) {
      batch.update(doc(VIDEOS, video.id), { editorPayCents: cents, updatedAt: now });
    }
    await batch.commit();
  }
  return targets.length;
}

/** Changes one short's locked cents. Sends only editorPayCents and updatedAt. */
export async function setShortPay(videoId: string, amountCents: number): Promise<void> {
  await updateVideoFields(videoId, { editorPayCents: nonNegativeCents(amountCents) });
}

export async function recordPayment(input: {
  editor: Person;
  amountCents: number;
  paidAt: string;
  method: PayMethod;
  note: string;
}): Promise<void> {
  guardWrite();
  const amountCents = Math.round(input.amountCents);
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error("Enter a payment greater than $0.");
  if (!PAY_METHODS.includes(input.method)) throw new Error("Pick how this was paid.");
  if (!input.paidAt) throw new Error("Pick the day it was paid.");
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const record: PaymentRecord = {
    id,
    editorId: input.editor.id,
    editorEmail: input.editor.email.trim().toLowerCase(),
    editorName: input.editor.name,
    amountCents,
    paidAt: input.paidAt,
    method: input.method,
    note: input.note.trim(),
    createdBy: actorEmail(),
    createdAt: now,
  };
  await setDoc(doc(PAYMENTS, id), record);
}

export async function deletePayment(id: string): Promise<void> {
  guardWrite();
  await deleteDoc(doc(PAYMENTS, id));
}

export async function recordAdjustment(input: { editor: Person; amountCents: number; note: string }): Promise<void> {
  guardWrite();
  const amountCents = Math.round(input.amountCents);
  if (!Number.isInteger(amountCents) || amountCents === 0) throw new Error("Enter an adjustment other than $0.");
  const note = input.note.trim();
  if (!note) throw new Error("An adjustment needs a note.");
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const record: AdjustmentRecord = {
    id,
    editorId: input.editor.id,
    editorEmail: input.editor.email.trim().toLowerCase(),
    editorName: input.editor.name,
    amountCents,
    note,
    createdBy: actorEmail(),
    createdAt: now,
  };
  await setDoc(doc(ADJUSTMENTS, id), record);
}

export async function deleteAdjustment(id: string): Promise<void> {
  guardWrite();
  await deleteDoc(doc(ADJUSTMENTS, id));
}

function normalizePayment(id: string, data: DocumentData): PaymentRecord {
  const method = PAY_METHODS.includes(data.method) ? data.method : "other";
  return {
    id,
    editorId: stringOr(data.editorId, ""),
    editorEmail: stringOr(data.editorEmail, ""),
    editorName: stringOr(data.editorName, "Editor"),
    amountCents: Math.max(0, Math.round(numberOr(data.amountCents, 0))),
    paidAt: stringOr(data.paidAt, stringOr(data.createdAt, new Date().toISOString())),
    method,
    note: typeof data.note === "string" ? data.note : "",
    createdBy: stringOr(data.createdBy, ""),
    createdAt: stringOr(data.createdAt, new Date().toISOString()),
  };
}

function normalizeAdjustment(id: string, data: DocumentData): AdjustmentRecord {
  return {
    id,
    editorId: stringOr(data.editorId, ""),
    editorEmail: stringOr(data.editorEmail, ""),
    editorName: stringOr(data.editorName, "Editor"),
    amountCents: Math.round(numberOr(data.amountCents, 0)),
    note: typeof data.note === "string" ? data.note : "",
    createdBy: stringOr(data.createdBy, ""),
    createdAt: stringOr(data.createdAt, new Date().toISOString()),
  };
}

/** Assigns a short to an editor, leaves it unclaimed, or marks it untracked. Untracked clears the editor. */
export async function assignVideoEditor(id: string, editor: Person | null, tracking: "active" | "untracked" = "active"): Promise<void> {
  guardWrite();
  const untracked = tracking === "untracked";
  await updateDoc(doc(VIDEOS, id), {
    editorId: untracked ? "" : editor?.id ?? "",
    editorEmail: untracked ? "" : editor ? editor.email.trim().toLowerCase() : "",
    editorName: untracked ? "" : editor?.name ?? "",
    tracking: untracked ? "untracked" : "active",
    updatedAt: new Date().toISOString(),
  });
}

function isVideoStatus(value: unknown): value is VideoStatus {
  return value === "submitted" || value === "ready" || value === "queued" || value === "uploaded" || value === "live";
}

function isReviewState(value: unknown): value is ReviewState {
  return value === "pending" || value === "approved" || value === "changes_requested";
}

function isInspirationStatus(value: unknown): value is InspirationStatus {
  return value === "assigned" || value === "in_progress" || value === "submitted" || value === "skipped";
}

function isUploadState(value: unknown): value is YouTubeUploadState {
  return value === "not_started" || value === "writing" || value === "queued" || value === "uploading" || value === "uploaded" || value === "failed";
}

function isPrivacy(value: unknown): value is YouTubePrivacy {
  return value === "public" || value === "unlisted" || value === "private";
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function normalizeMonthMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object") return {};
  const months: Record<string, number> = {};
  for (const [month, amount] of Object.entries(value as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const cents = numberOr(amount, 0);
    if (cents !== 0) months[month] = cents;
  }
  return months;
}

function numberOr(value: unknown, fallback: number): number {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : fallback;
}
