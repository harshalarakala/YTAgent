import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { OWNER_EMAIL } from "../config/defaults";
import { auth, functions, googleProvider } from "./firebaseConfig";

const OWNER_EMAILS = [OWNER_EMAIL];

export const isOwnerAccount = (user: User | null): boolean => {
  if (!user?.email) return false;
  return OWNER_EMAILS.includes(user.email.toLowerCase());
};

export const signInWithGoogle = async (): Promise<{ user: User; isOwner: boolean } | null> => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user, isOwner: isOwnerAccount(result.user) };
  } catch (error) {
    console.error("Error signing in with Google:", error);
    throw error;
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
