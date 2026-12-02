import { auth as googleAuth, youtube, youtube_v3 } from "@googleapis/youtube";
import { youtubeAnalytics, youtubeAnalytics_v2 } from "@googleapis/youtubeanalytics";
import { FieldValue } from "firebase-admin/firestore";
import { CLIENT_ID, CLIENT_SECRET, oauthRedirectUri, STATUS_DOC, TOKEN_DOC } from "./shared";

export type OAuth2Client = InstanceType<typeof googleAuth.OAuth2>;

export function oauthClient(): OAuth2Client {
  return new googleAuth.OAuth2({
    clientId: CLIENT_ID.value(),
    clientSecret: CLIENT_SECRET.value(),
    redirectUri: oauthRedirectUri(),
  });
}

export interface ConnectedClients {
  auth: OAuth2Client;
  youtube: youtube_v3.Youtube;
  analytics: youtubeAnalytics_v2.Youtubeanalytics;
  channelId: string;
  uploadsPlaylistId: string | null;
}

export async function connectedClients(): Promise<ConnectedClients | null> {
  const snapshot = await TOKEN_DOC.get();
  const refreshToken = snapshot.get("refreshToken");
  if (typeof refreshToken !== "string" || !refreshToken) return null;

  const auth = oauthClient();
  auth.setCredentials({ refresh_token: refreshToken });
  auth.on("tokens", (tokens) => {
    if (tokens.refresh_token && tokens.refresh_token !== refreshToken) {
      TOKEN_DOC.set({ refreshToken: tokens.refresh_token, updatedAt: FieldValue.serverTimestamp() }, { merge: true }).catch(() => undefined);
    }
  });

  return {
    auth,
    youtube: youtube({ version: "v3", auth }),
    analytics: youtubeAnalytics({ version: "v2", auth }),
    channelId: String(snapshot.get("channelId") ?? ""),
    uploadsPlaylistId: snapshot.get("uploadsPlaylistId") ? String(snapshot.get("uploadsPlaylistId")) : null,
  };
}

export async function markDisconnected(reason: string): Promise<void> {
  await STATUS_DOC.set({ connected: false, lastError: reason, updatedAt: new Date().toISOString() }, { merge: true });
}

export function isRevokedGrant(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /invalid_grant|Token has been expired or revoked/i.test(text);
}
