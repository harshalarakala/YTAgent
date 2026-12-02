import React from "react";
import { useDashboard } from "../context/DashboardContext";
import { signInWithGoogle } from "../services/authService";
import { GlassButton } from "./ui";

const SignInGate: React.FC = () => {
  const { config } = useDashboard();

  return (
    <section className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center text-center">
      <p className="text-sm text-gray-500">YTAgent</p>
      <h1 className="mt-2 text-2xl font-semibold text-gray-900">{config.channel.name}</h1>
      <p className="mt-2 max-w-md text-sm text-gray-600">
        Shorts revenue, views, and final cuts for{" "}
        <a className="font-semibold text-gray-900 underline" href={config.channel.url}>
          {config.channel.name}
        </a>.
      </p>
      <GlassButton className="mt-6" tone="primary" onClick={() => signInWithGoogle()}>
        Sign in with Google
      </GlassButton>
      <p className="mt-4 text-sm text-gray-500">
        Editors submit final cuts here. They get reviewed and posted to YouTube from the same queue.
      </p>
    </section>
  );
};

export default SignInGate;
