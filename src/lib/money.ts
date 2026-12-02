import { formatMoney } from "./format";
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
  /** Empty when the short has no editor. */
  editorId: string;
  cents: number;
}

/** "all" is the channel, "unclaimed" is shorts with no editor, anything else is an editor id. */
export type MoneyScope = string;

export interface MonthDelta {
  cents: number;
  /** Null when the prior month earned 0, so a percent would not mean anything. */
  percent: number | null;
  /** False when this month is still partial and the prior month is a full one. */
  comparable: boolean;
}

export interface YearLine {
  id: string;
  name: string;
  cents: number;
}

export interface ScopedTotals {
  thisMonthCents: number;
  lastFullCents: number;
  allTimeCents: number;
  averageFullCents: number | null;
  best: MonthReport | null;
}

export interface MonthReport {
  month: string;
  partial: boolean;
  channelCents: number | null;
  views: number | null;
  editors: EditorSlice[];
  unclaimedCents: number;
  unclaimedVideos: number;
  untrackedCents: number;
  untrackedVideos: number;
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
      untrackedCents: 0,
      untrackedVideos: 0,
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
      const untracked = video.tracking === "untracked";
      row.shorts.push({
        id: video.id,
        title: video.title,
        editorName: untracked ? "Untracked" : video.editorName || "Unclaimed",
        editorId: untracked ? "untracked" : video.editorEmail ? video.editorId : "",
        cents,
      });
      if (untracked) {
        row.untrackedCents += cents;
        row.untrackedVideos += 1;
        continue;
      }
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

function previousMonthKey(month: string): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return null;
  const date = new Date(Date.UTC(Number(match[1]), monthNumber - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Same number as the main page's "Money earned": every short's lifetime amount, including hand-entered. */
export function lifetimeFor(videos: VideoRecord[], scope: MoneyScope): number {
  return videos.reduce((sum, video) => {
    if (scope === "untracked") return video.tracking === "untracked" ? sum + (video.revenueCents || 0) : sum;
    if (scope === "unclaimed") return video.editorEmail || video.tracking === "untracked" ? sum : sum + video.revenueCents;
    if (scope !== "all" && (video.editorId !== scope || video.tracking === "untracked")) return sum;
    return sum + (video.revenueCents || 0);
  }, 0);
}

/** Channel total for "all", otherwise that editor's or the unclaimed shorts. */
export function earnedFor(month: MonthReport, scope: MoneyScope): number {
  if (scope === "all") return month.channelCents ?? month.trackedCents;
  if (scope === "unclaimed") return month.unclaimedCents;
  if (scope === "untracked") return month.untrackedCents;
  return month.editors.find((editor) => editor.id === scope)?.cents ?? 0;
}

/** Change against the previous calendar month. Nothing when that month is missing. */
export function monthDelta(months: MonthReport[], month: MonthReport, scope: MoneyScope): MonthDelta | null {
  const priorKey = previousMonthKey(month.month);
  const prior = priorKey ? months.find((item) => item.month === priorKey) : undefined;
  if (!prior) return null;
  const priorCents = earnedFor(prior, scope);
  const cents = earnedFor(month, scope) - priorCents;
  return {
    cents,
    percent: priorCents === 0 ? null : (cents / priorCents) * 100,
    comparable: !(month.partial && !prior.partial),
  };
}

export function formatMonthChange(delta: MonthDelta): string {
  const amount = `${delta.cents > 0 ? "+" : ""}${formatMoney(delta.cents)}`;
  const rounded = delta.percent === null ? null : Math.round(delta.percent);
  const percent = rounded === null ? "" : ` · ${rounded > 0 ? "+" : ""}${rounded}%`;
  const note = delta.comparable ? "" : " · not comparable to a full month";
  return `${amount}${percent}${note}`;
}

export function shortsFor(month: MonthReport, scope: MoneyScope): EarningShort[] {
  if (scope === "all") return month.shorts;
  if (scope === "unclaimed") return month.shorts.filter((short) => short.editorId === "");
  if (scope === "untracked") return month.shorts.filter((short) => short.editorId === "untracked");
  return month.shorts.filter((short) => short.editorId === scope);
}

/**
 * Each editor's cents in `year` (a Pacific YYYY). Editors who only earned in other years are included at 0.
 * Unclaimed is separate so it is not treated as an editor.
 */
export function yearTotals(report: MoneyReport, year: string): { editors: YearLine[]; unclaimedCents: number; untrackedCents: number } {
  const editors = new Map<string, YearLine>();
  let unclaimedCents = 0;
  let untrackedCents = 0;
  for (const month of report.months) {
    const inYear = month.month.slice(0, 4) === year;
    if (inYear) {
      unclaimedCents += month.unclaimedCents;
      untrackedCents += month.untrackedCents;
    }
    for (const editor of month.editors) {
      const existing = editors.get(editor.id);
      if (existing) {
        if (inYear) existing.cents += editor.cents;
      } else {
        editors.set(editor.id, { id: editor.id, name: editor.name, cents: inYear ? editor.cents : 0 });
      }
    }
  }
  return {
    editors: Array.from(editors.values()).sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name)),
    unclaimedCents,
    untrackedCents,
  };
}

/** Same channel totals when scope is "all". Other scopes use that slice of each month. */
export function scopedTotals(report: MoneyReport, scope: MoneyScope): ScopedTotals {
  const amount = (month: MonthReport) => earnedFor(month, scope);
  if (scope === "all") {
    return {
      thisMonthCents: report.thisMonth ? amount(report.thisMonth) : 0,
      lastFullCents: report.lastFullMonth ? amount(report.lastFullMonth) : 0,
      allTimeCents: report.allTimeCents,
      averageFullCents: report.averageFullCents,
      best: report.best,
    };
  }
  const full = report.months.filter((month) => !month.partial);
  return {
    thisMonthCents: report.thisMonth ? amount(report.thisMonth) : 0,
    lastFullCents: report.lastFullMonth ? amount(report.lastFullMonth) : 0,
    allTimeCents: report.months.reduce((sum, month) => sum + amount(month), 0),
    averageFullCents: full.length ? Math.round(full.reduce((sum, month) => sum + amount(month), 0) / full.length) : null,
    best: full.reduce<MonthReport | null>((top, month) => (top && amount(top) >= amount(month) ? top : month), null),
  };
}

/**
 * Header stays on the first line. Month rows follow, then two summary rows.
 * Pass `lifetimeCents` from lifetimeFor(videos, "all") so the lifetime row matches Total earned.
 */
export function moneyCsv(report: MoneyReport, lifetimeCents?: number): string {
  const lines = ["month,editor,youtube_usd,shorts,hand_entered_on_shorts_posted_usd,channel_usd,views,not_in_log_usd"];
  const usd = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
  for (const month of [...report.months].sort((a, b) => a.month.localeCompare(b.month))) {
    const row = (editor: string, cents: number | null, shorts: number) =>
      [month.month, editor, usd(cents), shorts || "", editor === "Channel" ? usd(month.manualPostedCents) : "", editor === "Channel" ? usd(month.channelCents) : "", editor === "Channel" ? month.views ?? "" : "", editor === "Channel" ? usd(month.gapCents) : ""].join(",");
    lines.push(row("Channel", month.channelCents ?? month.trackedCents, month.shorts.length));
    for (const editor of month.editors) lines.push(row(editor.name.replace(/,/g, " "), editor.cents, editor.videos));
    if (month.unclaimedCents) lines.push(row("Unclaimed", month.unclaimedCents, month.unclaimedVideos));
    if (month.untrackedCents) lines.push(row("Untracked", month.untrackedCents, month.untrackedVideos));
  }
  const lifetime = lifetimeCents ?? report.trackedLifetimeCents + report.manualLifetimeCents;
  lines.push(["", "Lifetime total", usd(lifetime), "", "", "", "", ""].join(","));
  lines.push(["", "Hand-entered total", "", "", usd(report.manualLifetimeCents), "", "", ""].join(","));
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
