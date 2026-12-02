import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { defineSecret } from "firebase-functions/params";
import { HttpsError } from "firebase-functions/v2/https";

initializeApp();

export const REGION = "us-central1";
export const DATABASE = "main";
export const OWNER_EMAIL = "harshal.arakala@gmail.com";
export const DASHBOARD_URL = "https://ytagent.harshalarakala.com/";
const DASHBOARD_ORIGINS = ["https://ytagent.harshalarakala.com", "http://ytagent.harshalarakala.com", "http://localhost:3000"];

export function isDashboardOrigin(value: unknown): value is string {
  return typeof value === "string" && DASHBOARD_ORIGINS.includes(value);
}

export function dashboardUrlFor(origin: unknown): string {
  return isDashboardOrigin(origin) ? `${origin}/` : DASHBOARD_URL;
}

export const CLIENT_ID = defineSecret("YTAGENT_YOUTUBE_CLIENT_ID");
export const CLIENT_SECRET = defineSecret("YTAGENT_YOUTUBE_CLIENT_SECRET");
export const SECRETS = [CLIENT_ID, CLIENT_SECRET];

export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
];

export const db = getFirestore(DATABASE);
export const STORAGE_BUCKET = "personalwebsite-85df2.firebasestorage.app";
export const bucket = () => getStorage().bucket(STORAGE_BUCKET);

export const CONFIG_DOC = db.doc("ytagent_config/dashboard");
export const STATUS_DOC = db.doc("ytagent_youtube/status");
export const FINANCE_DOC = db.doc("ytagent_youtube/finance");
export const TOKEN_DOC = db.doc("ytagent_private/youtube");
export const VIDEOS = db.collection("ytagent_videos");

export function oauthRedirectUri(): string {
  const project = process.env.GCLOUD_PROJECT ?? "personalwebsite-85df2";
  return `https://${REGION}-${project}.cloudfunctions.net/ytagentYouTubeOAuthCallback`;
}

type CallerAuth = { token: Record<string, unknown> } | undefined;

/** Lowercased email of a verified Google sign-in, or "" if there isn't one. */
export function verifiedEmail(auth: CallerAuth): string {
  if (typeof auth?.token.email !== "string" || auth.token.email_verified !== true) return "";
  return auth.token.email.toLowerCase();
}

export function requireOwner(auth: CallerAuth): void {
  if (verifiedEmail(auth) !== OWNER_EMAIL) {
    throw new HttpsError("permission-denied", "Only the channel owner can do this.");
  }
}

export function shortsUrl(videoId: string): string {
  return `https://www.youtube.com/shorts/${videoId}`;
}

export function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const response = (error as { response?: { data?: { error?: { message?: string } } } }).response;
    const apiMessage = response?.data?.error?.message;
    if (apiMessage) return apiMessage;
  }
  return error instanceof Error ? error.message : String(error);
}

export function errorStatus(error: unknown): number | null {
  if (error && typeof error === "object") {
    const code = (error as { code?: unknown; status?: unknown }).code ?? (error as { status?: unknown }).status;
    if (typeof code === "number") return code;
    if (typeof code === "string" && /^\d+$/.test(code)) return Number(code);
  }
  return null;
}
