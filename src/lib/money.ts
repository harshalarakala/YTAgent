import { editorLabel, editorRoster } from "./stats";
import { ChannelFinance, Person, VideoRecord } from "../types";

/** YouTube Studio reports months in Pacific Time. `en-CA` formats that as YYYY-MM-DD. */
export function pacificMonth(iso: string | Date | null = new Date()): string | null {
  if (!iso) return null;
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit" }).format(date).slice(0, 7);
}

export function monthLabel(month: string, partial = false): string {
  const [year, raw] = month.split("-");
  const date = new Date(Date.UTC(Number(year), Number(raw) - 1, 1));
  const name = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  return partial ? `${name} so far` : name;
}

export interface EditorSlice {
  id: string;
  name: string;
  cents: number;
  videos: number;
}

export interface EarningShort {
  id: string;
  title: string;
  editorName: string;
  cents: number;
}

export interface MonthReport {
  month: string;
  partial: boolean;
  channelCents: number | null;
  views: number | null;
  editors: EditorSlice[];
  unclaimedCents: number;
  unclaimedVideos: number;
  trackedCents: number;
  /** Channel total minus the shorts in the log. Null when YouTube gave no channel total. */
  gapCents: number | null;
  /** Hand-entered revenue on shorts posted this month. Not earnings from that month. */
  manualPostedCents: number;
  shorts: EarningShort[];
}

export interface MoneyReport {
  months: MonthReport[];
  thisMonth: MonthReport | null;
  lastFullMonth: MonthReport | null;
  allTimeCents: number;
  averageFullCents: number | null;
  best: MonthReport | null;
  manualLifetimeCents: number;
  trackedLifetimeCents: number;
}

export function buildMoney(videos: VideoRecord[], finance: ChannelFinance | null, roster: Person[]): MoneyReport {
  const channel = new Map((finance?.available ? finance.months : []).map((month) => [month.month, month]));
  const buckets = new Map<string, MonthReport>();

  const bucket = (month: string): MonthReport => {
    const existing = buckets.get(month);
    if (existing) return existing;
    const fromChannel = channel.get(month);
    const created: MonthReport = {
      month,
      partial: fromChannel?.partial ?? month === pacificMonth(),
      channelCents: fromChannel ? fromChannel.revenueCents : null,
      views: fromChannel ? fromChannel.views : null,
      editors: [],
      unclaimedCents: 0,
      unclaimedVideos: 0,
      trackedCents: 0,
      gapCents: null,
      manualPostedCents: 0,
      shorts: [],
    };
    buckets.set(month, created);
    return created;
  };

  for (const month of Array.from(channel.keys())) bucket(month);

  for (const video of videos) {
    if (video.revenueSource !== "youtube") {
      const posted = pacificMonth(video.uploadDate || video.submittedAt);
      if (posted && video.revenueCents) bucket(posted).manualPostedCents += video.revenueCents;
      continue;
    }
    for (const [month, cents] of Object.entries(video.revenueByMonth)) {
      if (!cents) continue;
      const row = bucket(month);
      row.trackedCents += cents;
      row.shorts.push({ id: video.id, title: video.title, editorName: video.editorName || "Unclaimed", cents });
      if (!video.editorEmail) {
        row.unclaimedCents += cents;
        row.unclaimedVideos += 1;
        continue;
      }
      const slice = row.editors.find((editor) => editor.id === video.editorId);
      if (slice) {
        slice.cents += cents;
        slice.videos += 1;
      } else {
        const person = roster.find((editor) => editor.id === video.editorId);
        row.editors.push({
          id: video.editorId,
          name: person ? editorLabel(person, roster) : video.editorName || "Editor",
          cents,
          videos: 1,
        });
      }
    }
  }

  const months = Array.from(buckets.values())
    .map((row) => ({
      ...row,
      editors: row.editors.sort((a, b) => b.cents - a.cents),
      shorts: row.shorts.sort((a, b) => b.cents - a.cents),
      gapCents: row.channelCents === null ? null : row.channelCents - row.trackedCents,
    }))
    .sort((a, b) => b.month.localeCompare(a.month));

  const full = months.filter((month) => !month.partial);
  const earned = (month: MonthReport) => month.channelCents ?? month.trackedCents;
  return {
    months,
    thisMonth: months.find((month) => month.month === pacificMonth()) ?? null,
    lastFullMonth: full[0] ?? null,
    allTimeCents: months.reduce((sum, month) => sum + earned(month), 0),
    averageFullCents: full.length ? Math.round(full.reduce((sum, month) => sum + earned(month), 0) / full.length) : null,
    best: full.reduce<MonthReport | null>((top, month) => (top && earned(top) >= earned(month) ? top : month), null),
    manualLifetimeCents: videos.filter((video) => video.revenueSource !== "youtube").reduce((sum, video) => sum + video.revenueCents, 0),
    trackedLifetimeCents: months.reduce((sum, month) => sum + month.trackedCents, 0),
  };
}

export function moneyCsv(report: MoneyReport): string {
  const lines = ["month,editor,youtube_usd,shorts,hand_entered_on_shorts_posted_usd,channel_usd,views,not_in_log_usd"];
  const usd = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
  for (const month of [...report.months].sort((a, b) => a.month.localeCompare(b.month))) {
    const row = (editor: string, cents: number | null, shorts: number) =>
      [month, editor, usd(cents), shorts || "", editor === "Channel" ? usd(month.manualPostedCents) : "", editor === "Channel" ? usd(month.channelCents) : "", editor === "Channel" ? month.views ?? "" : "", editor === "Channel" ? usd(month.gapCents) : ""].join(",");
    lines.push(row("Channel", month.channelCents ?? month.trackedCents, month.shorts.length));
    for (const editor of month.editors) lines.push(row(editor.name.replace(/,/g, " "), editor.cents, editor.videos));
    if (month.unclaimedCents) lines.push(row("Unclaimed", month.unclaimedCents, month.unclaimedVideos));
  }
  return lines.join("\n");
}

export function sampleFinance(videos: VideoRecord[]): ChannelFinance {
  const report = buildMoney(videos, null, editorRoster([], videos));
  return {
    available: true,
    currency: "USD",
    timezone: "America/Los_Angeles",
    updatedAt: new Date().toISOString(),
    note: null,
    months: report.months.map((month) => ({
      month: month.month,
      revenueCents: month.trackedCents + (month.partial ? 0 : 850),
      views: month.shorts.length * 4000,
      partial: month.partial,
    })),
  };
}
