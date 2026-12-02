import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { toast } from "react-toastify";
import { OWNER_EMAIL } from "../config/defaults";
import { errorMessage } from "../lib/actions";
import { auth, functions, googleProvider } from "./firebaseConfig";

const CANCELLED_SIGN_IN = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];
const POPUP_UNAVAILABLE = ["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"];
const SIGN_IN_MESSAGES: Record<string, string> = {
  "auth/network-request-failed": "Couldn't reach Google. Check your connection and try again.",
  "auth/too-many-requests": "Too many sign-in attempts. Wait a minute and try again.",
  "auth/user-disabled": "This Google account has been disabled.",
  "auth/unauthorized-domain": "Sign-in isn't enabled for this address yet. Use ytagent.harshalarakala.com.",
};

const errorCode = (error: unknown): string => (error as { code?: string } | null)?.code ?? "";

export const isOwnerAccount = (user: User | null): boolean => user?.email?.toLowerCase() === OWNER_EMAIL;

/** Opens the Google popup, or a full-page redirect where popups are blocked; closing it is not an error. */
export const signInWithGoogle = async (): Promise<void> => {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (popupError) {
    let error = popupError;
    if (CANCELLED_SIGN_IN.includes(errorCode(error))) return;
    if (POPUP_UNAVAILABLE.includes(errorCode(error))) {
      try {
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirectError) {
        error = redirectError;
      }
    }
    console.error("Error signing in with Google:", error);
    toast.error(
      SIGN_IN_MESSAGES[errorCode(error)] ??
        (errorCode(error).startsWith("auth/")
          ? "Couldn't sign in with Google. Try again, or open this page in your regular browser."
          : errorMessage(error, "Could not sign in"))
    );
  }
};

export const signOut = async (): Promise<void> => {
  try {
    await firebaseSignOut(auth);
  } catch (error) {
    console.error("Error signing out:", error);
  }
};

/** Syncs the Storage access claim with Settings, then refreshes the ID token if it changed. */
export const refreshMyAccess = async (): Promise<void> => {
  if (!auth.currentUser) return;
  try {
    const result = await httpsCallable<void, { changed: boolean }>(functions, "ytagentRefreshMyAccess")();
    if (result.data.changed) await auth.currentUser?.getIdToken(true);
  } catch (error) {
    console.warn("Could not refresh YTAgent access:", error);
  }
};

export const onAuthChange = (callback: (user: User | null) => void): (() => void) => {
  return onAuthStateChanged(auth, callback);
};
