import { parseMoneyInput } from "./format";
import { AdjustmentRecord, PaymentRecord, PayMethod, VideoRecord } from "../types";

/** Pay months follow the calendar in Eastern Time, which is when a short was posted. */
export const EASTERN_TIME = "America/New_York";

export const PAY_METHODS: { id: PayMethod; label: string }[] = [
  { id: "paypal", label: "PayPal" },
  { id: "wise", label: "Wise" },
  { id: "bank", label: "Bank" },
  { id: "other", label: "Other" },
];

export function payMethodLabel(method: PayMethod): string {
  return PAY_METHODS.find((item) => item.id === method)?.label ?? "Other";
}

/** Missing, blank, or non-numeric becomes 0. Negatives become 0. */
export function nonNegativeCents(value: unknown): number {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount));
}

/** Missing or blank stays unlocked. Anything numeric locks as a non-negative integer of cents. */
export function normalizeLockedCents(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "string" && !value.trim()) return null;
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.max(0, Math.round(amount));
}

/** Like parseMoneyInput, but a leading minus is allowed. Empty is 0. */
export function parseSignedMoneyInput(value: string): number | null {
  const trimmed = value.trim();
  const negative = trimmed.startsWith("-");
  const parsed = parseMoneyInput(negative ? trimmed.slice(1) : trimmed);
  if (parsed == null) return null;
  return negative ? -parsed : parsed;
}

export function easternMonth(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: EASTERN_TIME, year: "numeric", month: "2-digit" }).format(date).slice(0, 7);
}

export function easternMonthNow(): string {
  return easternMonth(new Date().toISOString()) ?? "";
}

/** Today's calendar day in Eastern Time, as YYYY-MM-DD. */
export function easternTodayInput(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: EASTERN_TIME, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** A date input the owner picked, stored as noon Eastern so the month matches that day. */
export function easternDateInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  for (const hour of [17, 16]) {
    const iso = new Date(Date.UTC(year, month - 1, day, hour, 0, 0)).toISOString();
    const formatted = new Intl.DateTimeFormat("en-CA", {
      timeZone: EASTERN_TIME,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
    if (formatted === value) return iso;
  }
  return null;
}

export function formatEasternDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN_TIME,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/** Posted means it is on YouTube. A submitted cut does not count, even with a lock. */
export function isPostedShort(video: VideoRecord): boolean {
  return (video.status === "uploaded" || video.status === "live") && Boolean(video.youtube.videoId);
}

export function isPayLocked(video: VideoRecord): boolean {
  return isPostedShort(video) && video.editorPayCents != null;
}

export interface PayBalance {
  earnedCents: number;
  paidCents: number;
  owedCents: number;
  postedCount: number;
}

/** Earned is locked cents plus adjustments. Paid is payments. Owed is earned minus paid. */
export function balanceFor(
  editorId: string,
  videos: VideoRecord[],
  adjustments: AdjustmentRecord[],
  payments: PaymentRecord[]
): PayBalance {
  const locked = videos.filter((video) => video.editorId === editorId && isPayLocked(video));
  const earnedCents =
    locked.reduce((sum, video) => sum + (video.editorPayCents ?? 0), 0) +
    adjustments.filter((item) => item.editorId === editorId).reduce((sum, item) => sum + item.amountCents, 0);
  const paidCents = payments.filter((item) => item.editorId === editorId).reduce((sum, item) => sum + item.amountCents, 0);
  return {
    earnedCents,
    paidCents,
    owedCents: earnedCents - paidCents,
    postedCount: locked.length,
  };
}

export function unlockedPosts(editorId: string, videos: VideoRecord[]): VideoRecord[] {
  return videos.filter((video) => video.editorId === editorId && isPostedShort(video) && video.editorPayCents == null);
}

export interface LedgerLine {
  month: string;
  editorId: string;
  editor: string;
  kind: "per_short" | "adjustment" | "payment";
  title: string;
  amountCents: number;
  note: string;
}

export function ledgerLines(videos: VideoRecord[], adjustments: AdjustmentRecord[], payments: PaymentRecord[]): LedgerLine[] {
  const lines: LedgerLine[] = [];
  for (const video of videos) {
    if (!isPayLocked(video)) continue;
    lines.push({
      month: easternMonth(video.uploadDate) ?? "",
      editorId: video.editorId,
      editor: video.editorName,
      kind: "per_short",
      title: video.title,
      amountCents: video.editorPayCents ?? 0,
      note: "",
    });
  }
  for (const adjustment of adjustments) {
    lines.push({
      month: easternMonth(adjustment.createdAt) ?? "",
      editorId: adjustment.editorId,
      editor: adjustment.editorName,
      kind: "adjustment",
      title: "",
      amountCents: adjustment.amountCents,
      note: adjustment.note,
    });
  }
  for (const payment of payments) {
    lines.push({
      month: easternMonth(payment.paidAt) ?? "",
      editorId: payment.editorId,
      editor: payment.editorName,
      kind: "payment",
      title: "",
      amountCents: payment.amountCents,
      note: payment.note,
    });
  }
  const kindOrder = { per_short: 0, adjustment: 1, payment: 2 };
  return lines.sort((a, b) => {
    const month = (b.month || "0000-00").localeCompare(a.month || "0000-00");
    if (month) return month;
    const editor = a.editor.localeCompare(b.editor);
    if (editor) return editor;
    return kindOrder[a.kind] - kindOrder[b.kind] || a.title.localeCompare(b.title);
  });
}

function csvField(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function payCsv(lines: LedgerLine[]): string {
  const rows = lines.map((line) =>
    [line.month, line.editor, line.kind, line.title, (line.amountCents / 100).toFixed(2), line.note].map(csvField).join(",")
  );
  return ["month,editor,kind,title,amount_usd,note", ...rows].join("\n");
}
