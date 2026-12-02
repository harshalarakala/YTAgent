import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";

const apiKey = process.env.REACT_APP_FIREBASE_API_KEY;
if (!apiKey) {
  throw new Error("Missing REACT_APP_FIREBASE_API_KEY. Add it to .env.");
}

const firebaseConfig = {
  apiKey,
  authDomain: "personalwebsite-85df2.firebaseapp.com",
  projectId: "personalwebsite-85df2",
  storageBucket: "personalwebsite-85df2.firebasestorage.app",
  messagingSenderId: "195786252954",
  appId: "1:195786252954:web:6d2b89489907e94dd87523",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, "main");
const auth = getAuth(app);
const storage = getStorage(app);
const functions = getFunctions(app, "us-central1");
const googleProvider = new GoogleAuthProvider();

try {
  const anyProvider = googleProvider as GoogleAuthProvider & {
    setCustomParameters?: (params: Record<string, string>) => void;
    customParameters?: Record<string, string>;
  };
  if (typeof anyProvider.setCustomParameters === "function") {
    anyProvider.setCustomParameters({ prompt: "select_account" });
  } else {
    anyProvider.customParameters = { prompt: "select_account" };
  }
} catch {
  // Older SDK builds still sign in without the account picker hint.
}

export { auth, db, functions, googleProvider, storage };
