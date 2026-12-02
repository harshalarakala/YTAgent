import React from "react";
import { toast } from "react-toastify";
import { useDashboard } from "../context/DashboardContext";
import { trackGlass } from "../lib/glass";
import { signInWithGoogle } from "../services/authService";

const SignInGate: React.FC = () => {
  const { config } = useDashboard();

  return (
    <section className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-gray-500">YTAgent</p>
      <h1 className="mt-2 text-5xl font-extrabold tracking-tight text-gray-900">{config.channel.name}</h1>
      <p className="mt-4 text-lg text-gray-600">
        Shorts revenue, views, and final cuts for{" "}
        <a className="font-semibold text-gray-900 underline" href={config.channel.url}>
          {config.channel.name}
        </a>
        .
      </p>
      <button
        onClick={() => {
          signInWithGoogle().catch((error: unknown) => {
            const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
            if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
            toast.error(error instanceof Error ? error.message : "Could not sign in");
          });
        }}
        onMouseMove={trackGlass}
        className="liquid-glass-button mt-8 inline-flex items-center justify-center px-5 py-3 text-sm font-semibold text-gray-800"
      >
        <span>Sign in with Google</span>
      </button>
      <p className="mt-6 text-sm text-gray-500">
        Editors drop final cuts here. The channel owner posts them to YouTube and records views and revenue.
      </p>
    </section>
  );
};

export default SignInGate;
