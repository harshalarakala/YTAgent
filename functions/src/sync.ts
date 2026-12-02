import { DocumentSnapshot, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { assertConnected } from "./oauth";
import { ConnectedClients, connectedClients, disconnectIfRevoked } from "./youtubeClient";
import { CONFIG_DOC, db, errorMessage, errorStatus, FINANCE_DOC, OWNER_EMAIL, REGION, SECRETS, shortsUrl, STATUS_DOC, VIDEOS, verifiedEmail } from "./shared";

const RECENT_UPLOADS_TO_SCAN = 500;
const MAX_SHORT_SECONDS = 180;
const STALE_UPLOAD_MS = 20 * 60 * 1000;
const REVENUE_LAG_MS = 3 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SyncSummary {
  linked: number;
  imported: number;
  updated: number;
  missing: number;
  revenueUpdated: number;
  revenueNote: string | null;
}

function normalizeTitle(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/#\w+/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function instant(value: unknown): number | null {
  if (value == null || value === "") return null;
  const time = Date.parse(String(value));
  return Number.isFinite(time) ? time : null;
}

function daysApart(left: unknown, right: unknown): number | null {
  const a = instant(left);
  const b = instant(right);
  if (a === null || b === null) return null;
  return Math.abs(a - b) / DAY_MS;
}

/**
 * YouTube's publish time fills a blank upload day and replaces an auto-match.
 * A manual link keeps a day the owner chose when that day is more than two days
 * from both the record and the upload; otherwise a save-day stamp is corrected.
 */
function uploadDateFromYouTube(doc: DocumentSnapshot, publishedAt: string | null, linkedBy: unknown): string | undefined {
  if (!publishedAt || instant(publishedAt) === null) return undefined;
  const current = doc.get("uploadDate");
  if (current == null || current === "") return publishedAt;
  if (instant(current) === instant(publishedAt)) return undefined;
  if (linkedBy === "auto_match") return publishedAt;
  if (linkedBy !== "manual") return undefined;

  const fromCreated = daysApart(current, doc.get("createdAt"));
  const fromUpdated = daysApart(current, doc.get("updatedAt"));
  const stampedAtSave = (fromCreated !== null && fromCreated <= 1) || (fromUpdated !== null && fromUpdated <= 1);
  if (!stampedAtSave) return undefined;

  const fromPublished = daysApart(current, publishedAt);
  if (fromCreated !== null && fromCreated > 2 && fromPublished !== null && fromPublished > 2) return undefined;
  return publishedAt;
}

async function recentUploads(clients: ConnectedClients) {
  const items: { videoId: string; title: string; publishedAt: string | null }[] = [];
  if (!clients.uploadsPlaylistId) return items;
  let pageToken: string | undefined;
  do {
    const page = await clients.youtube.playlistItems.list({
      part: ["snippet", "contentDetails"],
      playlistId: clients.uploadsPlaylistId,
      maxResults: 50,
      pageToken,
    });
    for (const item of page.data.items ?? []) {
      const videoId = item.contentDetails?.videoId;
      if (videoId) items.push({ videoId, title: item.snippet?.title ?? "", publishedAt: item.contentDetails?.videoPublishedAt ?? null });
    }
    pageToken = page.data.nextPageToken ?? undefined;
  } while (pageToken && items.length < RECENT_UPLOADS_TO_SCAN);
  return items;
}

function uploadInFlight(doc: QueryDocumentSnapshot): boolean {
  if (doc.get("youtube.uploadState") !== "uploading") return false;
  const startedAt = Date.parse(String(doc.get("youtube.uploadStartedAt") ?? ""));
  return Number.isFinite(startedAt) && Date.now() - startedAt < STALE_UPLOAD_MS;
}

function durationSeconds(value: string | null | undefined): number | null {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value ?? "");
  if (!match) return null;
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
}

async function linkManualPosts(
  clients: ConnectedClients,
  docs: QueryDocumentSnapshot[],
  uploads: { videoId: string; title: string; publishedAt: string | null }[],
  writer: FirebaseFirestore.BulkWriter
): Promise<Map<string, string>> {
  const linked = new Map<string, string>();
  const takenIds = new Set(docs.map((doc) => doc.get("youtube.videoId")).filter(Boolean));
  const unlinked = docs.filter(
    (doc) => !doc.get("youtube.videoId") && !uploadInFlight(doc) && doc.get("storagePath") && doc.get("review.state") === "approved"
  );
  if (!unlinked.length) return linked;

  const available = uploads.filter((item) => !takenIds.has(item.videoId));
  const uploadsByTitle = new Map<string, typeof available>();
  for (const item of available) {
    const key = normalizeTitle(item.title);
    if (key) uploadsByTitle.set(key, [...(uploadsByTitle.get(key) ?? []), item]);
  }
  const recordsByTitle = new Map<string, QueryDocumentSnapshot[]>();
  for (const doc of unlinked) {
    const keys = new Set([normalizeTitle(doc.get("title")), normalizeTitle(doc.get("youtube.title"))].filter(Boolean));
    for (const key of keys) recordsByTitle.set(key, [...(recordsByTitle.get(key) ?? []), doc]);
  }

  const now = new Date().toISOString();
  for (const [key, records] of recordsByTitle) {
    const matches = uploadsByTitle.get(key) ?? [];
    if (records.length !== 1 || matches.length !== 1) continue;
    const [record] = records;
    const [match] = matches;
    if (linked.has(record.id) || [...linked.values()].includes(match.videoId)) continue;
    linked.set(record.id, match.videoId);
    writer.update(record.ref, {
      status: "uploaded",
      uploadDate: uploadDateFromYouTube(record, match.publishedAt, "auto_match") ?? record.get("uploadDate") ?? match.publishedAt ?? now,
      "youtube.videoId": match.videoId,
      "youtube.url": shortsUrl(match.videoId),
      "youtube.channelId": clients.channelId,
      "youtube.uploadState": "uploaded",
      "youtube.uploadError": null,
      "youtube.linkedBy": "auto_match",
      updatedAt: now,
    });
  }
  return linked;
}

/** Creates an unclaimed record for every recent Short that isn't in the dashboard yet. */
async function importUnclaimed(
  clients: ConnectedClients,
  docs: QueryDocumentSnapshot[],
  uploads: { videoId: string; title: string; publishedAt: string | null }[],
  alreadyLinked: Set<string>
): Promise<string[]> {
  const taken = new Set<string>(alreadyLinked);
  for (const doc of docs) {
    const videoId = doc.get("youtube.videoId");
    if (typeof videoId === "string" && videoId) taken.add(videoId);
  }
  const fresh = uploads.filter((item) => !taken.has(item.videoId));
  const imported: string[] = [];
  const now = new Date().toISOString();

  for (const batch of chunk(fresh, 50)) {
    const response = await clients.youtube.videos.list({
      part: ["snippet", "contentDetails", "status", "statistics"],
      id: batch.map((item) => item.videoId),
      maxResults: 50,
    });
    const writer = db.bulkWriter();
    for (const item of response.data.items ?? []) {
      const videoId = item.id;
      const seconds = durationSeconds(item.contentDetails?.duration);
      if (!videoId || taken.has(videoId) || seconds === null || seconds <= 0 || seconds > MAX_SHORT_SECONDS) continue;
      if (item.snippet?.channelId && clients.channelId && item.snippet.channelId !== clients.channelId) continue;
      taken.add(videoId);
      const publishedAt = item.snippet?.publishedAt ?? null;
      const privacy = item.status?.privacyStatus ?? null;
      writer.create(VIDEOS.doc(`yt_${videoId}`), {
        id: `yt_${videoId}`,
        editorId: "",
        editorEmail: "",
        editorName: "",
        inspirationId: null,
        inspirationUrl: null,
        title: (item.snippet?.title ?? "Untitled short").slice(0, 100),
        uploadDate: publishedAt,
        submittedAt: publishedAt ?? now,
        views: Number(item.statistics?.viewCount ?? 0),
        revenueCents: 0,
        revenueSource: "youtube",
        status: privacy === "public" ? "live" : "uploaded",
        review: { state: "approved", note: "", reviewerEmail: null, reviewedAt: null },
        fileName: "",
        storagePath: "",
        contentType: "",
        sizeBytes: 0,
        youtube: {
          videoId,
          url: shortsUrl(videoId),
          channelId: clients.channelId,
          title: item.snippet?.title ?? null,
          description: null,
          privacyStatus: privacy,
          publishAt: null,
          publishedAt,
          uploadState: "uploaded",
          uploadError: null,
          queuedAt: null,
          linkedBy: "import",
          likes: Number(item.statistics?.likeCount ?? 0),
          comments: Number(item.statistics?.commentCount ?? 0),
          syncedAt: now,
        },
        createdAt: now,
        updatedAt: now,
      });
      imported.push(videoId);
    }
    await writer.close();
  }
  return imported;
}

/** The Analytics revenue for a video, or null when writing it would wipe a value YouTube hasn't caught up to yet. */
function revenueToWrite(doc: DocumentSnapshot, youtubeCents: number, publishedAt: string | null): number | null {
  const currentCents = Number(doc.get("revenueCents")) || 0;
  const manual = doc.get("revenueSource") !== "youtube";
  if (!manual && youtubeCents === currentCents) return null;
  if (youtubeCents > 0 || currentCents <= 0) return youtubeCents;
  if (manual) return null;
  const published = Date.parse(publishedAt ?? "");
  return Number.isFinite(published) && Date.now() - published >= REVENUE_LAG_MS ? youtubeCents : null;
}

async function syncRevenue(
  clients: ConnectedClients,
  byVideoId: Map<string, DocumentSnapshot>,
  publishedAtById: Map<string, string | null>,
  earliest: Date,
  writer: FirebaseFirestore.BulkWriter
) {
  const ids = [...byVideoId.keys()];
  const now = new Date().toISOString();
  let updated = 0;
  for (const batch of chunk(ids, 200)) {
    const report = await clients.analytics.reports.query({
      ids: "channel==MINE",
      startDate: isoDate(earliest),
      endDate: isoDate(new Date()),
      metrics: "estimatedRevenue",
      dimensions: "video",
      filters: `video==${batch.join(",")}`,
      maxResults: 200,
      sort: "-estimatedRevenue",
      currency: "USD",
    });
    for (const row of report.data.rows ?? []) {
      const videoId = String(row[0]);
      const doc = byVideoId.get(videoId);
      if (!doc) continue;
      const cents = revenueToWrite(doc, Math.round((Number(row[1]) || 0) * 100), publishedAtById.get(videoId) ?? doc.get("youtube.publishedAt") ?? null);
      if (cents === null) continue;
      const manualCents = doc.get("revenueSource") !== "youtube" ? Number(doc.get("revenueCents")) || 0 : 0;
      writer.update(doc.ref, {
        revenueCents: cents,
        revenueSource: "youtube",
        "youtube.revenueSyncedAt": now,
        ...(manualCents > 0 ? { revenueManualCents: manualCents } : {}),
      });
      updated += 1;
    }
  }
  return updated;
}

function pacificMonth(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit" }).format(date).slice(0, 7);
}

/** Pages through a report. Stops if YouTube repeats a page instead of advancing. */
async function reportRows(clients: ConnectedClients, params: Record<string, unknown>): Promise<unknown[][]> {
  const rows: unknown[][] = [];
  let startIndex = 1;
  let previous = "";
  for (;;) {
    const report = await clients.analytics.reports.query({ ...params, startIndex, maxResults: 200 });
    const batch = (report.data.rows ?? []) as unknown[][];
    if (!batch.length) break;
    const marker = JSON.stringify(batch[0]);
    if (marker === previous) break;
    previous = marker;
    rows.push(...batch);
    if (batch.length < 200 || rows.length > 20000) break;
    startIndex += batch.length;
  }
  return rows;
}

/** YouTube's month dimension only accepts a range that starts on the 1st and ends on the last day of a month. */
function monthQueryBounds(earliest: Date): { completedStart: string; completedEnd: string; currentStart: string; currentEnd: string; current: string } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(earliest);
  const nowParts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const num = (list: Intl.DateTimeFormatPart[], type: string) => Number(list.find((part) => part.type === type)?.value);
  const stamp = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const year = num(parts, "year");
  const month = num(parts, "month");
  const nowYear = num(nowParts, "year");
  const nowMonth = num(nowParts, "month");
  const previous = nowMonth === 1 ? { year: nowYear - 1, month: 12 } : { year: nowYear, month: nowMonth - 1 };
  const lastOf = (valueYear: number, valueMonth: number) => new Date(Date.UTC(valueYear, valueMonth, 0)).getUTCDate();
  return {
    completedStart: stamp(year, month, 1),
    completedEnd: stamp(previous.year, previous.month, lastOf(previous.year, previous.month)),
    currentStart: stamp(nowYear, nowMonth, 1),
    currentEnd: stamp(nowYear, nowMonth, num(nowParts, "day")),
    current: pacificMonth(),
  };
}

/** Channel earnings by month, plus each short's earnings by month. Months are Pacific Time, matching YouTube Studio. */
async function syncMonthly(clients: ConnectedClients, byVideoId: Map<string, DocumentSnapshot>, earliest: Date): Promise<void> {
  const bounds = monthQueryBounds(new Date(Math.min(earliest.getTime(), Date.now())));
  const completed = bounds.completedStart <= bounds.completedEnd;
  const channelRows = completed
    ? await reportRows(clients, {
        ids: "channel==MINE",
        startDate: bounds.completedStart,
        endDate: bounds.completedEnd,
        metrics: "estimatedRevenue,views",
        dimensions: "month",
        currency: "USD",
        sort: "month",
      })
    : [];
  const currentRows = await reportRows(clients, {
    ids: "channel==MINE",
    startDate: bounds.currentStart,
    endDate: bounds.currentEnd,
    metrics: "estimatedRevenue,views",
    dimensions: "day",
    currency: "USD",
  });
  const currentTotals = currentRows.reduce(
    (sum, row) => ({ revenue: sum.revenue + (Number(row[1]) || 0), views: sum.views + (Number(row[2]) || 0) }),
    { revenue: 0, views: 0 }
  );
  const months = [
    ...channelRows.map((row) => ({
      month: String(row[0]).slice(0, 7),
      revenueCents: Math.round((Number(row[1]) || 0) * 100),
      views: Math.round(Number(row[2]) || 0),
      partial: false,
    })),
    {
      month: bounds.current,
      revenueCents: Math.round(currentTotals.revenue * 100),
      views: Math.round(currentTotals.views),
      partial: true,
    },
  ];

  const byVideo = new Map<string, Record<string, number>>();
  const addMonth = (videoId: string, month: string, cents: number) => {
    const currentMonths = byVideo.get(videoId) ?? {};
    currentMonths[month] = (currentMonths[month] ?? 0) + cents;
    byVideo.set(videoId, currentMonths);
  };
  for (const batch of chunk([...byVideoId.keys()], 200)) {
    if (completed) {
      const rows = await reportRows(clients, {
        ids: "channel==MINE",
        startDate: bounds.completedStart,
        endDate: bounds.completedEnd,
        metrics: "estimatedRevenue",
        dimensions: "month,video",
        filters: `video==${batch.join(",")}`,
        currency: "USD",
        sort: "month",
      });
      for (const row of rows) addMonth(String(row[1]), String(row[0]).slice(0, 7), Math.round((Number(row[2]) || 0) * 100));
    }
    const currentVideoRows = await reportRows(clients, {
      ids: "channel==MINE",
      startDate: bounds.currentStart,
      endDate: bounds.currentEnd,
      metrics: "estimatedRevenue",
      dimensions: "video",
      filters: `video==${batch.join(",")}`,
      currency: "USD",
    });
    for (const row of currentVideoRows) addMonth(String(row[0]), bounds.current, Math.round((Number(row[1]) || 0) * 100));
  }

  const now = new Date().toISOString();
  const writer = db.bulkWriter();
  for (const [videoId, revenueByMonth] of byVideo) {
    const doc = byVideoId.get(videoId);
    if (doc?.exists) writer.update(doc.ref, { revenueByMonth });
  }
  await writer.close();
  await FINANCE_DOC.set({
    available: true,
    currency: "USD",
    timezone: "America/Los_Angeles",
    months,
    note: null,
    updatedAt: now,
  });
}

export async function syncYouTube(): Promise<SyncSummary> {
  const clients = assertConnected(await connectedClients());
  const summary: SyncSummary = { linked: 0, imported: 0, updated: 0, missing: 0, revenueUpdated: 0, revenueNote: null };
  const startedAt = new Date().toISOString();

  try {
    const docs = (await VIDEOS.get()).docs;
    const uploads = await recentUploads(clients);
    const linkWriter = db.bulkWriter();
    const linked = await linkManualPosts(clients, docs, uploads, linkWriter);
    await linkWriter.close();
    summary.linked = linked.size;
    const imported = await importUnclaimed(clients, docs, uploads, new Set(linked.values()));
    summary.imported = imported.length;

    const writer = db.bulkWriter();
    const now = new Date().toISOString();
    const byVideoId = new Map<string, DocumentSnapshot>();
    for (const doc of docs) {
      const videoId = linked.get(doc.id) ?? doc.get("youtube.videoId");
      if (typeof videoId !== "string" || !videoId) continue;
      const kept = byVideoId.get(videoId);
      if (kept) {
        writer.update(doc.ref, { "youtube.uploadError": `Linked to another record too (${kept.get("title") ?? kept.id}). Clear one of the links.`, "youtube.syncedAt": now });
        continue;
      }
      byVideoId.set(videoId, doc);
    }
    for (const batch of chunk(imported, 100)) {
      const fresh = await db.getAll(...batch.map((videoId) => VIDEOS.doc(`yt_${videoId}`)));
      for (const doc of fresh) {
        const videoId = doc.get("youtube.videoId");
        if (doc.exists && typeof videoId === "string") byVideoId.set(videoId, doc);
      }
    }

    let earliest = new Date();
    const publishedAtById = new Map<string, string | null>();
    for (const batch of chunk([...byVideoId.keys()], 50)) {
      const response = await clients.youtube.videos.list({ part: ["statistics", "status", "snippet"], id: batch, maxResults: 50 });
      const found = new Map((response.data.items ?? []).map((item) => [item.id ?? "", item]));
      for (const videoId of batch) {
        const doc = byVideoId.get(videoId)!;
        const item = found.get(videoId);
        if (!item) {
          summary.missing += 1;
          writer.update(doc.ref, { "youtube.uploadError": "Not found on YouTube. It may be deleted, or the link is wrong.", "youtube.syncedAt": now });
          continue;
        }
        if (item.snippet?.channelId && clients.channelId && item.snippet.channelId !== clients.channelId) {
          writer.update(doc.ref, { "youtube.uploadError": "This video belongs to a different channel.", "youtube.syncedAt": now });
          continue;
        }
        const privacy = item.status?.privacyStatus ?? null;
        const publishedAt = item.snippet?.publishedAt ?? null;
        publishedAtById.set(videoId, publishedAt);
        if (publishedAt && Date.parse(publishedAt) < earliest.getTime()) earliest = new Date(publishedAt);
        const linkedBy = linked.has(doc.id) ? "auto_match" : doc.get("youtube.linkedBy");
        const uploadDate = uploadDateFromYouTube(doc, publishedAt, linkedBy);
        writer.update(doc.ref, {
          views: Number(item.statistics?.viewCount ?? 0),
          status: privacy === "public" ? "live" : "uploaded",
          "youtube.url": shortsUrl(videoId),
          "youtube.privacyStatus": privacy,
          "youtube.publishedAt": publishedAt,
          "youtube.likes": Number(item.statistics?.likeCount ?? 0),
          "youtube.comments": Number(item.statistics?.commentCount ?? 0),
          "youtube.youtubeTitle": item.snippet?.title ?? null,
          "youtube.uploadState": "uploaded",
          "youtube.uploadError": null,
          "youtube.syncedAt": now,
          ...(uploadDate ? { uploadDate } : {}),
        });
        summary.updated += 1;
      }
    }
    await writer.close();

    const status = await STATUS_DOC.get();
    if (byVideoId.size && status.get("canReadRevenue") !== false) {
      const revenueWriter = db.bulkWriter();
      try {
        summary.revenueUpdated = await syncRevenue(clients, byVideoId, publishedAtById, earliest, revenueWriter);
      } catch (error) {
        summary.revenueNote =
          errorStatus(error) === 403
            ? "YouTube didn't share revenue. That needs the channel in the YouTube Partner Program. Monthly totals stay empty and hand-entered amounts are kept."
            : `Revenue sync failed: ${errorMessage(error)}`;
      }
      await revenueWriter.close();
      try {
        await syncMonthly(clients, byVideoId, earliest);
      } catch (error) {
        const monthlyNote =
          errorStatus(error) === 403
            ? "YouTube didn't share monthly revenue. That needs the channel in the YouTube Partner Program."
            : `Monthly totals failed: ${errorMessage(error)}`;
        summary.revenueNote = summary.revenueNote ? `${summary.revenueNote} ${monthlyNote}` : monthlyNote;
        await FINANCE_DOC.set({ available: false, note: monthlyNote, updatedAt: new Date().toISOString() }, { merge: true });
      }
    }

    await STATUS_DOC.set({
      lastSyncAt: startedAt,
      lastSyncSummary: summary,
      lastError: null,
      revenueNote: summary.revenueNote,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    return summary;
  } catch (error) {
    logger.error("YouTube sync failed", error);
    await disconnectIfRevoked(error);
    await STATUS_DOC.set({ lastError: `Sync failed: ${errorMessage(error)}`, updatedAt: new Date().toISOString() }, { merge: true });
    throw error;
  }
}

async function requireOverseer(auth: { token: Record<string, unknown> } | undefined) {
  const email = verifiedEmail(auth);
  if (!email) throw new HttpsError("unauthenticated", "Sign in first.");
  if (email === OWNER_EMAIL) return;
  const partners = ((await CONFIG_DOC.get()).get("managementPartnerEmails") ?? []) as string[];
  if (!partners.map((value) => value.toLowerCase()).includes(email)) {
    throw new HttpsError("permission-denied", "Only the owner or a management partner can sync YouTube.");
  }
}

export const ytagentSyncYouTubeNow = onCall({ region: REGION, secrets: SECRETS, timeoutSeconds: 300 }, async (request) => {
  await requireOverseer(request.auth);
  try {
    return await syncYouTube();
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", errorMessage(error));
  }
});

export const ytagentScheduledYouTubeSync = onSchedule(
  { schedule: "every 60 minutes", timeZone: "America/Los_Angeles", region: REGION, secrets: SECRETS, timeoutSeconds: 300 },
  async () => {
    if (!(await connectedClients())) return;
    await syncYouTube();
  }
);
