import React from "react";
import { trackGlass } from "../lib/glass";
import { VideoStatus } from "../types";

const STATUS_STYLES: Record<VideoStatus, string> = {
  submitted: "bg-gray-100 text-gray-700",
  ready: "bg-blue-50 text-blue-700",
  queued: "bg-amber-50 text-amber-800",
  uploaded: "bg-indigo-50 text-indigo-700",
  live: "bg-emerald-50 text-emerald-700",
};

const STATUS_LABELS: Record<VideoStatus, string> = {
  submitted: "Submitted",
  ready: "Ready",
  queued: "Queued for YouTube",
  uploaded: "Uploaded",
  live: "Live",
};

export function StatusBadge({ status }: { status: VideoStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function GlassButton({
  children,
  tone = "default",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "default" | "primary" | "danger" }) {
  const toneClass =
    tone === "primary" ? "liquid-glass-dark text-white" : tone === "danger" ? "text-red-700" : "text-gray-700";
  const style =
    tone === "primary"
      ? ({ background: "rgba(17, 24, 39, 0.92)", borderColor: "rgba(17, 24, 39, 0.7)", color: "white" } as React.CSSProperties)
      : tone === "danger"
        ? ({ background: "rgba(254, 242, 242, 0.9)", borderColor: "rgba(254, 202, 202, 0.9)", color: "#b91c1c" } as React.CSSProperties)
        : undefined;

  return (
    <button
      {...props}
      onMouseMove={trackGlass}
      className={`liquid-glass-button inline-flex items-center justify-center px-4 py-2 text-sm font-semibold ${toneClass} ${className}`}
      style={style}
    >
      <span>{children}</span>
    </button>
  );
}

export function StatCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <article onMouseMove={trackGlass} className="liquid-glass-card p-5">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900">{value}</p>
      {detail ? <p className="mt-2 text-sm text-gray-600">{detail}</p> : null}
    </article>
  );
}

export function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="liquid-glass-card p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-gray-700">
      {label}
      <div className="mt-1.5 font-medium">{children}</div>
    </label>
  );
}

export function PageIntro({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <header className="mb-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-gray-500">{eyebrow}</p>
      <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">{title}</h1>
      <p className="mt-3 max-w-2xl text-base text-gray-600 sm:text-lg">{body}</p>
    </header>
  );
}
