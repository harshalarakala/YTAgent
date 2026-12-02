import { getAuth } from "firebase-admin/auth";
import { DocumentData } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { CONFIG_DOC, DATABASE, OWNER_EMAIL, REGION } from "./shared";

type AccessRole = "owner" | "editor" | "management_partner";

const CLAIM = "ytagentRole";

function rolesByEmail(config: DocumentData | undefined): Map<string, AccessRole> {
  const roles = new Map<string, AccessRole>();
  const add = (emails: unknown, role: AccessRole) => {
    if (!Array.isArray(emails)) return;
    for (const value of emails) {
      const email = String(value).trim().toLowerCase();
      if (email && !roles.has(email)) roles.set(email, role);
    }
  };
  roles.set(OWNER_EMAIL, "owner");
  add(config?.managementPartnerEmails, "management_partner");
  add(config?.editorEmails, "editor");
  return roles;
}

/** Returns true when the claim changed. */
async function applyRole(uid: string, current: Record<string, unknown> | undefined, role: AccessRole | null): Promise<boolean> {
  const existing = (current?.[CLAIM] as string | undefined) ?? null;
  if (existing === role) return false;
  const next = { ...(current ?? {}) };
  if (role) next[CLAIM] = role;
  else delete next[CLAIM];
  await getAuth().setCustomUserClaims(uid, next);
  return true;
}

export const ytagentSyncAccessOnConfig = onDocumentWritten(
  { document: "ytagent_config/dashboard", database: DATABASE, region: REGION },
  async (event) => {
    const before = rolesByEmail(event.data?.before.data());
    const after = rolesByEmail(event.data?.after.data());
    const emails = new Set([...before.keys(), ...after.keys()]);

    for (const email of emails) {
      const role = after.get(email) ?? null;
      if ((before.get(email) ?? null) === role) continue;
      try {
        const user = await getAuth().getUserByEmail(email);
        await applyRole(user.uid, user.customClaims, role);
        if (!role || (before.get(email) === "management_partner" && role !== "management_partner")) {
          await getAuth().revokeRefreshTokens(user.uid);
        }
        logger.info("Updated YTAgent access", { email, role });
      } catch (error) {
        if ((error as { code?: string }).code !== "auth/user-not-found") logger.error("Could not update access", { email, error });
      }
    }
  }
);

export const ytagentRefreshMyAccess = onCall({ region: REGION }, async (request) => {
  const email = typeof request.auth?.token.email === "string" ? request.auth.token.email.toLowerCase() : "";
  if (!request.auth || !email || request.auth.token.email_verified !== true) {
    throw new HttpsError("unauthenticated", "Sign in with a verified Google account.");
  }
  const role = rolesByEmail((await CONFIG_DOC.get()).data()).get(email) ?? null;
  const user = await getAuth().getUser(request.auth.uid);
  const changed = await applyRole(user.uid, user.customClaims, role);
  return { role, changed };
});
