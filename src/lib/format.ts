export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format((Number.isFinite(cents) ? cents : 0) / 100);
}

export function formatViews(views: number): string {
  return new Intl.NumberFormat("en-US").format(Number.isFinite(views) ? views : 0);
}

/** plural(3, "short") → "3 shorts" */
export function plural(count: number, noun: string, pluralNoun = `${noun}s`): string {
  return `${formatViews(count)} ${count === 1 ? noun : pluralNoun}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatEastern(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** "$1,200.50" → 120050 cents. Empty is 0; anything else that isn't a non-negative amount is null. */
export function parseMoneyInput(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!cleaned) return 0;
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === ".") return null;
  return Math.round(Number(cleaned) * 100);
}

/** "12,000" → 12000. Empty is 0; anything else that isn't a whole non-negative number is null. */
export function parseCountInput(value: string): number | null {
  const cleaned = value.replace(/[,\s]/g, "");
  if (!cleaned) return 0;
  return /^\d+$/.test(cleaned) ? Number(cleaned) : null;
}

const TRACKING_PARAMS = ["si", "feature", "igsh", "igshid", "utm_source", "utm_medium", "utm_campaign"];

/** A full http(s) link without share-tracking params, or null if it isn't one. */
export function parseLinkInput(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol) || !/^[^.]+(\.[^.]+)+$/.test(url.hostname)) return null;
    TRACKING_PARAMS.forEach((param) => url.searchParams.delete(param));
    return url.toString();
  } catch {
    return null;
  }
}

export function centsToDollarInput(cents: number): string {
  return ((Number.isFinite(cents) ? cents : 0) / 100).toFixed(2);
}

export function todayInputValue(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function dateInputToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function isoToDateInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
