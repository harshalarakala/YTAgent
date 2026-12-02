import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { toast } from "react-toastify";
import { OWNER_EMAIL } from "../config/defaults";
import { errorMessage } from "../lib/actions";
import { auth, functions, googleProvider } from "./firebaseConfig";

const CANCELLED_SIGN_IN = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];

export const isOwnerAccount = (user: User | null): boolean => user?.email?.toLowerCase() === OWNER_EMAIL;

/** Opens the Google popup; closing it is not an error. */
export const signInWithGoogle = async (): Promise<void> => {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    if (CANCELLED_SIGN_IN.includes((error as { code?: string })?.code ?? "")) return;
    console.error("Error signing in with Google:", error);
    toast.error(errorMessage(error, "Could not sign in"));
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
