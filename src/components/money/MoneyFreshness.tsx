import React from "react";
import { formatDateTime, formatMoney, plural } from "../../lib/format";
import { ChannelFinance, YouTubeConnectionStatus, YouTubeSyncSummary } from "../../types";

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

/** How fresh the Money numbers are, and whether the hourly sync saved a month report. */
export function MoneyFreshness({
  status,
  finance,
  lifetimeCents,
  monthlyCents,
}: {
  status: YouTubeConnectionStatus | null;
  finance: ChannelFinance | null;
  lifetimeCents: number;
  monthlyCents: number;
}): React.ReactElement | null {
  if (!status && !finance) return null;

  const summary = status?.lastSyncSummary ?? null;
  const line = statusLine(status);
  const notes = uniqueNoteSentences(status?.revenueNote, summary?.revenueNote, finance?.note);
  const savedAt = reportSavedAt(finance);
  const unfiledCents = lifetimeCents - monthlyCents;
  const disconnected = status?.connected === false;

  return (
    <section className="liquid-glass-card mt-6 p-5">
      <h2 className="text-lg font-bold text-gray-900">Sync</h2>
      <p className={`mt-1 text-xs font-semibold ${line.healthy ? "text-emerald-700" : "text-amber-800"}`}>{line.text}</p>
      {disconnected ? <p className="mt-2 text-sm text-gray-700">YouTube is disconnected, so these figures will not update.</p> : null}
      <p className="mt-2 text-sm text-gray-600">{lastSyncSentence(status?.lastSyncAt)}</p>
      <p className="mt-2 text-sm text-gray-600">
        Sync runs every hour on the server, and again when an overseer opens the dashboard if the last sync is older than 15 minutes.
      </p>
      {summary ? <p className="mt-2 text-sm text-gray-600">{summarySentence(summary)}</p> : null}
      {notes.length ? <p className="mt-2 text-sm text-red-700">{notes.join(" ")}</p> : null}
      {unfiledCents > 0 ? <p className="mt-2 text-sm text-gray-600">{formatMoney(unfiledCents)} is not filed into a month yet.</p> : null}
      <p className="mt-2 text-sm text-gray-600">
        {savedAt ? `Monthly report saved ${formatDateTime(savedAt)}.` : "There is no monthly report yet."}
      </p>
    </section>
  );
}

function ageMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  return Date.now() - then;
}

function howLongAgo(iso: string): string {
  const elapsed = ageMs(iso);
  if (elapsed === null) return "";
  if (elapsed < 60_000) return "just now";
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(elapsed / 3_600_000);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(elapsed / 86_400_000);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

function lastSyncSentence(iso: string | null | undefined): string {
  if (!iso || ageMs(iso) === null) return "No sync has finished yet.";
  const ago = howLongAgo(iso);
  return ago ? `Last sync ${formatDateTime(iso)}, ${ago}.` : `Last sync ${formatDateTime(iso)}.`;
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

function statusLine(status: YouTubeConnectionStatus | null): { healthy: boolean; text: string } {
  const connected = status?.connected === true;
  const age = ageMs(status?.lastSyncAt);
  const fresh = age !== null && age < TWO_HOURS_MS;
  const noted = [status?.revenueNote, status?.lastSyncSummary?.revenueNote].some((note) => Boolean(note?.trim()));
  if (connected && fresh && !noted) {
    return { healthy: true, text: "Healthy. Connected, last sync under 2 hours, and no revenue note." };
  }
  const waiting: string[] = [];
  if (!connected) waiting.push("YouTube is not connected");
  if (!fresh) waiting.push(age === null ? "no sync has finished" : "the last sync is older than 2 hours");
  if (noted) waiting.push("a revenue note is still showing");
  const reason = joinAnd(waiting);
  return { healthy: false, text: `Waiting. ${reason.charAt(0).toUpperCase()}${reason.slice(1)}.` };
}

function summarySentence(summary: YouTubeSyncSummary): string {
  const parts = [`Updated ${plural(summary.updated, "short")}`];
  if (summary.imported) parts.push(`imported ${plural(summary.imported, "short")}`);
  if (summary.missing) parts.push(`${plural(summary.missing, "short")} missing`);
  if (summary.linked) parts.push(`linked ${plural(summary.linked, "short")}`);
  if (summary.revenueUpdated) parts.push(`revenue updated on ${plural(summary.revenueUpdated, "short")}`);
  return `${joinAnd(parts)}.`;
}

function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let current = "";
  for (const char of text) {
    current += char;
    if (char !== "." && char !== "!" && char !== "?") continue;
    const sentence = current.trim();
    if (sentence) sentences.push(sentence);
    current = "";
  }
  const rest = current.trim();
  if (rest) sentences.push(rest);
  return sentences.length ? sentences : [text];
}

function sentenceKey(sentence: string): string {
  return sentence.replace(/\s+/g, " ").replace(/[.!?]+$/, "").trim().toLowerCase();
}

/** Keep each distinct sentence once. A shorter note already inside a longer one is dropped. */
function uniqueNoteSentences(...notes: Array<string | null | undefined>): string[] {
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const note of notes) {
    const trimmed = note?.replace(/\s+/g, " ").trim();
    if (!trimmed) continue;
    for (const piece of splitSentences(trimmed)) {
      const key = sentenceKey(piece);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      kept.push(piece);
    }
  }
  return kept.filter((sentence) => {
    const key = sentenceKey(sentence);
    return !kept.some((other) => {
      const otherKey = sentenceKey(other);
      return otherKey !== key && otherKey.includes(key);
    });
  });
}

function reportSavedAt(finance: ChannelFinance | null): string | null {
  if (!finance?.updatedAt) return null;
  if (finance.available === false && finance.months.length === 0) return null;
  return finance.updatedAt;
}
