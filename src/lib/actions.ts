import { useState } from "react";
import { toast } from "react-toastify";

export function errorMessage(error: unknown, fallback = "Something went wrong."): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  const message = error instanceof Error ? error.message : "";
  const unreachable = code === "functions/internal" && message.toLowerCase() === "internal";
  if (code === "functions/not-found" || unreachable) {
    return "The YouTube functions aren't deployed yet. Run the deploy steps in FIREBASE_SETUP.md.";
  }
  return message || fallback;
}

/** Runs one async action at a time, toasting the result. `busy` is the key of the running action. */
export function useAsyncAction() {
  const [busy, setBusy] = useState<string | null>(null);

  const run = async <T>(
    key: string,
    action: () => Promise<T>,
    success?: string | ((result: T) => string),
    fallback?: string
  ): Promise<boolean> => {
    setBusy(key);
    try {
      const result = await action();
      const message = typeof success === "function" ? success(result) : success;
      if (message) toast.success(message);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, fallback));
      return false;
    } finally {
      setBusy(null);
    }
  };

  return { busy, run };
}
