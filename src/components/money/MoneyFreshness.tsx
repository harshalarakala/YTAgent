import React from "react";
import { formatDateTime } from "../../lib/format";
import { ChannelFinance, YouTubeConnectionStatus } from "../../types";

/** How fresh the Money numbers are. */
export function MoneyFreshness({
  status,
  finance,
}: {
  status: YouTubeConnectionStatus | null;
  finance: ChannelFinance | null;
  lifetimeCents: number;
  monthlyCents: number;
}): React.ReactElement | null {
  if (!status && !finance) return null;

  const summary = status?.lastSyncSummary ?? null;
  const notes = uniqueNoteSentences(status?.revenueNote, summary?.revenueNote, finance?.note);

  return (
    <section className="mt-6 space-y-1">
      <p className="text-sm text-gray-600">{lastSyncSentence(status?.lastSyncAt)}</p>
      {notes.length ? <p className="text-sm text-red-700">{notes.join(" ")}</p> : null}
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
