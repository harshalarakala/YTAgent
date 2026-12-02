import React from "react";
import { trackGlass } from "../lib/glass";
import { InspirationStatus, ReviewState, VideoStatus } from "../types";

const STATUS_STYLES: Record<VideoStatus, string> = {
  submitted: "bg-gray-100 text-gray-700",
  ready: "bg-blue-50 text-blue-700",
  queued: "bg-amber-50 text-amber-800",
  uploaded: "bg-indigo-50 text-indigo-700",
  live: "bg-emerald-50 text-emerald-700",
};

export const STATUS_LABELS: Record<VideoStatus, string> = {
  submitted: "Submitted",
  ready: "Ready",
  queued: "Queued for YouTube",
  uploaded: "Uploaded",
  live: "Live",
};

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: VideoStatus }) {
  return <Pill className={STATUS_STYLES[status]}>{STATUS_LABELS[status]}</Pill>;
}

const REVIEW_STYLES: Record<ReviewState, string> = {
  pending: "bg-gray-100 text-gray-600",
  approved: "bg-emerald-50 text-emerald-700",
  changes_requested: "bg-red-50 text-red-700",
};

const REVIEW_LABELS: Record<ReviewState, string> = {
  pending: "Review pending",
  approved: "Approved",
  changes_requested: "Changes requested",
};

export function ReviewBadge({ state }: { state: ReviewState }) {
  return <Pill className={REVIEW_STYLES[state]}>{REVIEW_LABELS[state]}</Pill>;
}

const INSPIRATION_STYLES: Record<InspirationStatus, string> = {
  assigned: "bg-blue-50 text-blue-700",
  in_progress: "bg-amber-50 text-amber-800",
  submitted: "bg-emerald-50 text-emerald-700",
  skipped: "bg-gray-100 text-gray-500",
};

const INSPIRATION_LABELS: Record<InspirationStatus, string> = {
  assigned: "To do",
  in_progress: "Editing",
  submitted: "Cut submitted",
  skipped: "Skipped",
};

export function InspirationBadge({ status }: { status: InspirationStatus }) {
  return <Pill className={INSPIRATION_STYLES[status]}>{INSPIRATION_LABELS[status]}</Pill>;
}

export function Tabs({
  items,
  value,
  onChange,
}: {
  items: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-6 flex flex-wrap gap-2 border-b border-gray-200 pb-3">
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-pressed={active}
            className={`rounded-md px-3 py-1.5 text-sm ${
              active ? "bg-gray-900 font-semibold text-white" : "font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
          >
            {item.label}
            {item.count !== undefined ? <span className={active ? "ml-2 text-gray-300" : "ml-2 text-gray-400"}>{item.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function GlassButton({
  children,
  tone = "default",
  className = "",
  type = "button",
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
      type={type}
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">{children}</p>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-gray-700">
      {label}
      <div className="mt-1.5 font-medium">{children}</div>
    </label>
  );
}

/** A block on Overview. One page, so these are sections rather than extra tabs. */
export function WorkSection({ title, body, action, children }: { title: string; body: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-14 border-t border-gray-200 pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">{title}</h2>
          <p className="mt-2 max-w-2xl text-sm text-gray-600">{body}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageIntro({ eyebrow, title, body }: { eyebrow?: string; title: string; body: string }) {
  return (
    <header className="mb-8">
      {eyebrow ? <p className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">{eyebrow}</p> : null}
      <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">{title}</h1>
      <p className="mt-3 max-w-2xl text-base text-gray-600 sm:text-lg">{body}</p>
    </header>
  );
}
