import { DocumentData, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { connectedClients } from "./youtubeClient";
import { DATABASE, db, REGION, SECRETS, VIDEOS } from "./shared";
import { STYLE_DESCRIPTION, cleanDescription, cleanTitle, nextOpenSlot, parseCopy, slotKey, slotOnDay } from "./namingCore";

const MODEL_URL = "https://text.pollinations.ai/openai";
const CAR_ERA_MS = Date.parse("2026-07-01T00:00:00.000Z");
const EXAMPLES_DOC = db.doc("ytagent_youtube/copyExamples");
const EXAMPLE_TTL_MS = 12 * 60 * 60 * 1000;

const FALLBACK_TITLES = [
  "Maybach STRUGGLES with this TEST!",
  "MOST QUESTIONABLE cars that the RICH drive!",
  "Did they RUIN this HELLCAT?",
  "You won’t BELIEVE how much power this FERRARI makes!",
  "They DESTROYED his HELLCAT!",
  "How they MOGGED Teslas FLYING CAR!",
  "How he drove ONE MILLION MILES!",
  "He DROVE faster than SOUND!",
  "How you can drive a TANK to WORK!",
  "GM SUED this company over the HUMMER!",
  "He STOLE this MILITARY tank!",
  "Why HUMMER SUED your favorite VIDEO GAMES!",
];

interface Example {
  title: string;
  description: string;
}

function durationSeconds(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!match) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return seconds > 0 ? seconds : null;
}

function isExample(value: unknown): value is Example {
  if (!value || typeof value !== "object") return false;
  const record = value as { title?: unknown; description?: unknown };
  return typeof record.title === "string" && typeof record.description === "string";
}

async function channelExamples(): Promise<Example[]> {
  const cached = await EXAMPLES_DOC.get();
  const updated = Date.parse(String(cached.get("updatedAt") ?? ""));
  const stored = cached.get("examples");
  if (Array.isArray(stored) && stored.length >= 8 && Number.isFinite(updated) && Date.now() - updated < EXAMPLE_TTL_MS) {
    return stored.filter(isExample).slice(0, 30);
  }

  const clients = await connectedClients();
  if (!clients?.uploadsPlaylistId) return [];
  const listed = await clients.youtube.playlistItems.list({
    part: ["contentDetails"],
    playlistId: clients.uploadsPlaylistId,
    maxResults: 50,
  });
  const ids = (listed.data.items ?? [])
    .map((item) => item.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));
  if (!ids.length) return [];
  const videos = await clients.youtube.videos.list({
    part: ["snippet", "contentDetails"],
    id: ids,
    maxResults: 50,
  });
  const byId = new Map((videos.data.items ?? []).map((item) => [item.id, item]));
  const fresh: Example[] = [];
  for (const id of ids) {
    const item = byId.get(id);
    const seconds = durationSeconds(item?.contentDetails?.duration);
    const published = Date.parse(item?.snippet?.publishedAt ?? "");
    if (!item || seconds === null || seconds > 180 || !Number.isFinite(published) || published < CAR_ERA_MS) continue;
    const title = cleanTitle(item.snippet?.title);
    const description = cleanDescription(item.snippet?.description);
    if (!title || /your queries/i.test(description)) continue;
    fresh.push({ title, description });
  }
  if (fresh.length) {
    await EXAMPLES_DOC.set({ updatedAt: new Date().toISOString(), examples: fresh.slice(0, 40) });
  }
  return fresh.slice(0, 30);
}

function promptFor(subject: string, examples: Example[]): { system: string; user: string } {
  const titles = (examples.length ? examples.map((item) => item.title) : FALLBACK_TITLES).slice(0, 25);
  const written = examples.find((item) => item.description && !/your queries/i.test(item.description))?.description || STYLE_DESCRIPTION;
  return {
    system: [
      "You name one RPM Trivia YouTube Short and write its description.",
      "Titles are one line. Put the surprising word in CAPITALS. They often start with How, Why, Did, He, They, This, or These. No hashtags.",
      "The description is two plain sentences about this short, like the sample. No hashtags, no keyword list, and no 'Your Queries'.",
      "Use only the subject. Do not invent a different car, number, or event.",
      'Reply with JSON only: {"title":"...","description":"..."}',
    ].join(" "),
    user: ["Recent titles:", ...titles.map((title) => `- ${title}`), "", "Description to match:", written, "", "Subject:", subject].join("\n"),
  };
}

async function writeCopy(subject: string, examples: Example[]): Promise<{ title: string; description: string }> {
  const prompt = promptFor(subject, examples);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);
  let response: Response;
  try {
    response = await fetch(MODEL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai-fast",
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 402 || response.status === 429) {
    throw new Error("The free naming service is busy. Try again in a minute.");
  }
  if (!response.ok) throw new Error(`The naming service returned ${response.status}.`);
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
  const content = data.choices?.[0]?.message?.content;
  const copy = parseCopy(typeof content === "string" ? content : "");
  if (!copy) throw new Error("The naming service didn't return a title and description.");
  return copy;
}

function subjectFrom(data: DocumentData, note: string): string {
  const lines = [
    data.title ? `Working title: ${String(data.title).trim()}` : "",
    data.youtube?.title && data.youtube.title !== data.title ? `Title draft: ${String(data.youtube.title).trim()}` : "",
    note ? `Note: ${note}` : "",
    data.inspirationUrl ? `Source: ${String(data.inspirationUrl).trim()}` : "",
    data.fileName ? `File: ${String(data.fileName).trim()}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

function isReady(doc: QueryDocumentSnapshot): boolean {
  if (doc.get("review.state") !== "approved") return false;
  if (doc.get("status") !== "ready" && doc.get("status") !== "submitted") return false;
  if (doc.get("tracking") === "untracked") return false;
  if (!doc.get("storagePath") || doc.get("youtube.videoId")) return false;
  const state = doc.get("youtube.uploadState") ?? "not_started";
  return state === "not_started" || state === "failed";
}

function takenSlotKeys(docs: QueryDocumentSnapshot[], ignoreId = ""): Set<string> {
  const taken = new Set<string>();
  for (const doc of docs) {
    if (doc.id === ignoreId) continue;
    const state = doc.get("youtube.uploadState");
    const publishAt = doc.get("youtube.publishAt");
    if (typeof publishAt !== "string" || !publishAt || state === "failed" || state === "not_started") continue;
    const time = Date.parse(publishAt);
    if (Number.isFinite(time)) taken.add(slotKey(new Date(time)));
  }
  return taken;
}

async function scheduleOne(hour: number, minute: number): Promise<void> {
  const now = new Date();
  const slot = slotOnDay(now, hour, minute);
  if (Date.parse(slot.publishAt) < now.getTime() + 15 * 60 * 1000) {
    logger.info("Skipped a slot that is under 15 minutes away", { slot: slot.key });
    return;
  }
  const snap = await VIDEOS.get();
  if (takenSlotKeys(snap.docs).has(slot.key)) {
    logger.info("Slot already has a short", { slot: slot.key });
    return;
  }
  const ready = snap.docs.filter(isReady).sort((left, right) => String(left.get("submittedAt") ?? "").localeCompare(String(right.get("submittedAt") ?? "")));
  const next = ready[0];
  if (!next) {
    logger.info("No approved short is waiting", { slot: slot.key });
    return;
  }
  await next.ref.update({
    status: "queued",
    "youtube.publishAt": slot.publishAt,
    "youtube.privacyStatus": "public",
    "youtube.uploadState": "writing",
    "youtube.copyState": "pending",
    "youtube.uploadError": null,
    "youtube.queuedAt": now.toISOString(),
    updatedAt: now.toISOString(),
  });
  logger.info("Queued a short for naming", { record: next.id, slot: slot.key });
}

export const ytagentScheduleMorningShort = onSchedule(
  { schedule: "35 8 * * *", timeZone: "America/New_York", region: REGION, timeoutSeconds: 60 },
  () => scheduleOne(9, 35)
);

export const ytagentScheduleEveningShort = onSchedule(
  { schedule: "46 20 * * *", timeZone: "America/New_York", region: REGION, timeoutSeconds: 60 },
  () => scheduleOne(21, 46)
);

export const ytagentNameQueuedShort = onDocumentUpdated(
  {
    document: "ytagent_videos/{videoDocId}",
    database: DATABASE,
    region: REGION,
    secrets: SECRETS,
    timeoutSeconds: 120,
    memory: "512MiB",
    retry: false,
  },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!after || after.youtube?.uploadState !== "writing" || before?.youtube?.uploadState === "writing") return;

    const ref = VIDEOS.doc(event.params.videoDocId);
    const claimed = await db.runTransaction(async (tx) => {
      const current = await tx.get(ref);
      if (current.get("youtube.uploadState") !== "writing") return "busy";
      if (current.get("youtube.copyState") === "running") return "busy";
      const requested = Date.parse(String(current.get("youtube.publishAt") ?? ""));
      const requestedOk = Number.isFinite(requested) && requested >= Date.now() + 15 * 60 * 1000;
      const snap = await tx.get(VIDEOS);
      const taken = takenSlotKeys(snap.docs, ref.id);
      const requestedKey = requestedOk ? slotKey(new Date(requested)) : "";
      const slot = requestedKey && !taken.has(requestedKey) ? { publishAt: new Date(requested).toISOString() } : nextOpenSlot(new Date(), taken);
      if (!slot) return "no-slot";
      const publishAt = slot.publishAt;
      tx.update(ref, {
        "youtube.copyState": "running",
        "youtube.publishAt": publishAt,
        "youtube.copyStartedAt": new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return publishAt;
    });
    if (claimed === "busy") return;
    if (claimed === "no-slot") {
      await ref.update({
        status: "ready",
        "youtube.uploadState": "failed",
        "youtube.copyState": "failed",
        "youtube.uploadError": "No 9:35 AM or 9:46 PM ET slot is open in the next two weeks.",
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const fail = async (message: string) => {
      await ref.update({
        status: "ready",
        "youtube.uploadState": "failed",
        "youtube.copyState": "failed",
        "youtube.uploadError": message,
        updatedAt: new Date().toISOString(),
      });
    };

    try {
      const latest = (await ref.get()).data();
      if (!latest) return;
      let note = "";
      if (latest.inspirationId) {
        const inspiration = await db.doc(`ytagent_inspirations/${latest.inspirationId}`).get();
        note = typeof inspiration.get("note") === "string" ? inspiration.get("note") : "";
      }
      const subject = subjectFrom(latest, note);
      if (!subject.trim()) return fail("Add a title or a note before scheduling this short.");

      let examples: Example[] = [];
      try {
        examples = await channelExamples();
      } catch (error) {
        logger.warn("Could not read recent shorts for style", error);
      }
      const copy = await writeCopy(subject, examples);
      await ref.update({
        status: "queued",
        "youtube.title": copy.title,
        "youtube.description": copy.description,
        "youtube.publishAt": claimed,
        "youtube.privacyStatus": latest.youtube?.privacyStatus || "public",
        "youtube.uploadState": "queued",
        "youtube.copyState": "done",
        "youtube.uploadError": null,
        "youtube.queuedAt": new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      logger.info("Named short and queued the upload", { record: ref.id, publishAt: claimed });
    } catch (error) {
      logger.error("Naming a short failed", error);
      const message = error instanceof Error ? error.message : "Could not write the title and description.";
      await fail(message);
    }
  }
);
