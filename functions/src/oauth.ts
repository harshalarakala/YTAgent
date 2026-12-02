import { randomBytes } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { connectedClients, oauthClient } from "./youtubeClient";
import { youtube } from "@googleapis/youtube";
import {
  CONFIG_DOC,
  DASHBOARD_URL,
  db,
  errorMessage,
  REGION,
  requireOwner,
  SCOPES,
  SECRETS,
  STATUS_DOC,
  TOKEN_DOC,
} from "./shared";

const STATE_TTL_MS = 10 * 60 * 1000;
const stateDoc = (state: string) => db.doc(`ytagent_private/oauth_state_${state}`);

function backToDashboard(result: "connected" | "error", detail?: string): string {
  const url = new URL(DASHBOARD_URL);
  url.searchParams.set("youtube", result);
  if (detail) url.searchParams.set("detail", detail.slice(0, 200));
  return url.toString();
}

export const ytagentConnectYouTube = onCall({ region: REGION, secrets: SECRETS }, async (request) => {
  requireOwner(request.auth);
  const state = randomBytes(24).toString("hex");
  await stateDoc(state).set({ createdAt: Date.now(), uid: request.auth?.uid ?? null });

  const url = oauthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: SCOPES,
    state,
  });
  return { url };
});

export const ytagentYouTubeOAuthCallback = onRequest({ region: REGION, secrets: SECRETS }, async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const denied = typeof req.query.error === "string" ? req.query.error : "";

  try {
    if (!/^[a-f0-9]{48}$/.test(state)) throw new Error("Missing or invalid sign-in state.");
    const stored = await stateDoc(state).get();
    await stateDoc(state).delete();
    if (!stored.exists || Date.now() - Number(stored.get("createdAt")) > STATE_TTL_MS) {
      throw new Error("This connect link expired. Start again from Settings.");
    }
    if (denied) throw new Error(`Google sign-in was cancelled (${denied}).`);
    if (!code) throw new Error("Google did not return an authorization code.");

    const auth = oauthClient();
    const { tokens } = await auth.getToken(code);
    if (!tokens.refresh_token) throw new Error("Google did not return a refresh token. Remove the app's access at myaccount.google.com/permissions and try again.");
    auth.setCredentials(tokens);

    const granted = new Set((tokens.scope ?? "").split(" "));
    const missingUpload = !granted.has("https://www.googleapis.com/auth/youtube.upload");

    const channels = await youtube({ version: "v3", auth }).channels.list({ part: ["snippet", "contentDetails"], mine: true });
    const channel = channels.data.items?.[0];
    if (!channel?.id) throw new Error("That Google account has no YouTube channel.");

    const config = await CONFIG_DOC.get();
    const expectedChannelId = String(config.get("channel.channelId") ?? "").trim();
    if (expectedChannelId && channel.id !== expectedChannelId) {
      throw new Error(`You picked "${channel.snippet?.title ?? channel.id}", but the dashboard is set to channel ${expectedChannelId}. Choose the RPM Trivia brand account when Google asks.`);
    }

    const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads ?? null;
    await TOKEN_DOC.set({
      refreshToken: tokens.refresh_token,
      scope: tokens.scope ?? "",
      channelId: channel.id,
      uploadsPlaylistId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await STATUS_DOC.set({
      connected: true,
      channelId: channel.id,
      channelTitle: channel.snippet?.title ?? "",
      connectedAt: new Date().toISOString(),
      canUpload: !missingUpload,
      canReadRevenue: granted.has("https://www.googleapis.com/auth/yt-analytics-monetary.readonly"),
      lastError: missingUpload ? "Upload permission was not granted, so automatic posting is off." : null,
      updatedAt: new Date().toISOString(),
    }, { merge: true });

    res.redirect(302, backToDashboard("connected"));
  } catch (error) {
    logger.warn("YouTube connect failed", error);
    res.redirect(302, backToDashboard("error", errorMessage(error)));
  }
});

export const ytagentDisconnectYouTube = onCall({ region: REGION, secrets: SECRETS }, async (request) => {
  requireOwner(request.auth);
  const clients = await connectedClients();
  if (clients) {
    try {
      const token = (await TOKEN_DOC.get()).get("refreshToken");
      await clients.auth.revokeToken(String(token));
    } catch (error) {
      logger.warn("Revoking YouTube token failed", error);
    }
  }
  await TOKEN_DOC.delete();
  await STATUS_DOC.set({ connected: false, canUpload: false, canReadRevenue: false, lastError: null, updatedAt: new Date().toISOString() }, { merge: true });
  return { ok: true };
});

export function assertConnected<T>(value: T | null): T {
  if (!value) throw new HttpsError("failed-precondition", "Connect the RPM Trivia YouTube channel in Settings first.");
  return value;
}
