import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { connectedClients, disconnectIfRevoked } from "./youtubeClient";
import { bucket, DATABASE, db, errorMessage, REGION, SECRETS, shortsUrl, STATUS_DOC, VIDEOS } from "./shared";

const MIN_SCHEDULE_LEAD_MS = 15 * 60 * 1000;

function cleanTitle(value: unknown, fallback: string): string {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return (text || fallback).slice(0, 100);
}

function cleanDescription(value: unknown): string {
  return String(value ?? "").replace(/[<>]/g, "").slice(0, 5000);
}

function schedule(publishAt: unknown): string | null {
  if (typeof publishAt !== "string" || !publishAt) return null;
  const time = Date.parse(publishAt);
  if (Number.isNaN(time) || time < Date.now() + MIN_SCHEDULE_LEAD_MS) return null;
  return new Date(time).toISOString();
}

export const ytagentPostQueuedShort = onDocumentUpdated(
  {
    document: "ytagent_videos/{videoDocId}",
    database: DATABASE,
    region: REGION,
    secrets: SECRETS,
    timeoutSeconds: 540,
    memory: "1GiB",
    retry: false,
  },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!after || after.youtube?.uploadState !== "queued" || before?.youtube?.uploadState === "queued") return;

    const ref = VIDEOS.doc(event.params.videoDocId);
    const claimed = await db.runTransaction(async (tx) => {
      const current = await tx.get(ref);
      if (current.get("youtube.uploadState") !== "queued") return false;
      tx.update(ref, {
        "youtube.uploadState": "uploading",
        "youtube.uploadError": null,
        "youtube.uploadStartedAt": new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return true;
    });
    if (!claimed) return;

    const fail = async (message: string) => {
      await ref.update({
        status: "ready",
        "youtube.uploadState": "failed",
        "youtube.uploadError": message,
        updatedAt: new Date().toISOString(),
      });
    };

    const clients = await connectedClients();
    if (!clients) return fail("YouTube is not connected. Connect it in Settings, then post again.");
    if (!after.storagePath) return fail("This record has no uploaded file to post.");
    if (after.youtube?.videoId) return fail(`Already on YouTube as ${after.youtube.videoId}. Clear the YouTube link first if you want to post it again.`);

    const file = bucket().file(String(after.storagePath));
    const [exists] = await file.exists();
    if (!exists) return fail("The final cut file is missing from storage.");

    const publishAt = schedule(after.youtube?.publishAt);
    if (after.youtube?.publishAt && !publishAt) {
      return fail("The scheduled time is less than 15 minutes away. Pick a later time and post again.");
    }
    const privacyStatus = publishAt ? "private" : String(after.youtube?.privacyStatus ?? "public");

    try {
      const response = await clients.youtube.videos.insert({
        part: ["snippet", "status"],
        notifySubscribers: true,
        requestBody: {
          snippet: {
            title: cleanTitle(after.youtube?.title, String(after.title ?? "RPM Trivia")),
            description: cleanDescription(after.youtube?.description ?? "#shorts"),
            categoryId: "24",
          },
          status: {
            privacyStatus,
            publishAt: publishAt ?? undefined,
            selfDeclaredMadeForKids: false,
            containsSyntheticMedia: false,
          },
        },
        media: {
          mimeType: String(after.contentType || "video/mp4"),
          body: file.createReadStream(),
        },
      });

      const videoId = response.data.id;
      if (!videoId) throw new Error("YouTube accepted the upload but returned no video id.");
      const now = new Date().toISOString();
      await ref.update({
        status: privacyStatus === "public" ? "live" : "uploaded",
        uploadDate: publishAt ?? now,
        "youtube.videoId": videoId,
        "youtube.url": shortsUrl(videoId),
        "youtube.channelId": clients.channelId,
        "youtube.privacyStatus": privacyStatus,
        "youtube.publishAt": publishAt,
        "youtube.uploadState": "uploaded",
        "youtube.uploadError": null,
        "youtube.linkedBy": "upload",
        "youtube.uploadedAt": now,
        updatedAt: now,
      });
      logger.info("Posted short", { record: ref.id, videoId });
    } catch (error) {
      logger.error("YouTube upload failed", error);
      await disconnectIfRevoked(error);
      const message = errorMessage(error);
      await fail(/quota/i.test(message) ? `YouTube's daily upload limit was hit. Post again tomorrow. (${message})` : message);
      await STATUS_DOC.set({ lastError: `Upload failed: ${message}`, updatedAt: new Date().toISOString() }, { merge: true });
    }
  }
);
