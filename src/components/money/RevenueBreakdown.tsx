import React, { useMemo } from "react";
import { formatMoney, plural } from "../../lib/format";
import { MoneyScope } from "../../lib/money";
import { VideoRecord } from "../../types";

function inScope(video: VideoRecord, scope: MoneyScope): boolean {
  if (scope === "untracked") return video.tracking === "untracked";
  if (scope === "unclaimed") return !video.editorEmail && video.tracking !== "untracked";
  if (scope !== "all") return video.editorId === scope && video.tracking !== "untracked";
  return true;
}

function finite(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function monthTotal(video: VideoRecord): number {
  return Object.values(video.revenueByMonth || {}).reduce((sum, cents) => sum + finite(cents), 0);
}

/** Share of `basis` as a CSS width. $0, negatives, and non-finite numbers never produce NaN. */
function barWidth(cents: number, basis: number): string {
  if (!Number.isFinite(cents) || !Number.isFinite(basis) || basis <= 0 || cents === 0) return "0%";
  const width = (Math.abs(cents) / basis) * 100;
  if (!Number.isFinite(width) || width <= 0) return "0%";
  return `${Math.min(100, width)}%`;
}

function toneFor(cents: number, tone: string): string {
  return cents < 0 ? "bg-red-400" : tone;
}

function moneyClass(cents: number): string {
  return cents < 0 ? "shrink-0 font-semibold text-red-700" : "shrink-0 font-semibold text-gray-900";
}

type Slice = {
  id: string;
  label: string;
  detail: string;
  cents: number;
  /** Null when this figure is not a sum of shorts in the log. */
  shorts: number | null;
  views: number;
  tone: string;
};

function peak(rows: Slice[]): number {
  return rows.reduce((max, row) => Math.max(max, Math.abs(finite(row.cents))), 0);
}

function StackedBar({ rows }: { rows: Slice[] }): React.ReactElement {
  const basis = rows.reduce((sum, row) => sum + Math.abs(finite(row.cents)), 0);
  return (
    <div className="mt-3 flex h-2 gap-px overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
      {basis > 0
        ? rows.map((row) => {
            if (row.cents === 0) return null;
            const width = barWidth(row.cents, basis);
            if (width === "0%") return null;
            return <div key={row.id} className={`h-full shrink-0 ${toneFor(row.cents, row.tone)}`} style={{ width, minWidth: "3px" }} />;
          })
        : null}
    </div>
  );
}

function SliceList({ rows, basis }: { rows: Slice[]; basis: number }): React.ReactElement {
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-gray-700">
              <span className={`h-2 w-2 shrink-0 rounded-full ${toneFor(row.cents, row.tone)}`} aria-hidden="true" />
              <span>{row.label}</span>
            </span>
            <span className={moneyClass(row.cents)}>{formatMoney(row.cents)}</span>
          </div>
          <p className="mt-0.5 text-xs text-gray-500">{row.shorts === null ? row.detail : `${plural(row.shorts, "short")} · ${plural(row.views, "view")}`}</p>
          {row.shorts === null ? null : <p className="text-xs text-gray-500">{row.detail}</p>}
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
            <div
              className={`h-full rounded-full ${toneFor(row.cents, row.tone)}`}
              style={{ width: barWidth(row.cents, basis), minWidth: row.cents !== 0 && basis > 0 ? "3px" : "0px" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function unfiledDetail(cents: number): string {
  if (cents < 0) return "Monthly amounts add up to more than the lifetime total.";
  if (cents === 0) return "The lifetime total is fully inside a month.";
  return "Still only on the lifetime total.";
}

function gapDetail(cents: number): string {
  if (cents > 0) return "Total earned is ahead of YouTube's channel months by this much.";
  if (cents < 0) return "YouTube's channel months are ahead of Total earned by this much.";
  return "Total earned and YouTube's channel months match.";
}

/** Explains Total earned: YouTube vs hand-entered, what is already in a month, and the channel month gap. */
export function RevenueBreakdown({ videos, scope, monthlyCents }: { videos: VideoRecord[]; scope: MoneyScope; monthlyCents: number }): React.ReactElement | null {
  const breakdown = useMemo(() => {
    const youtube = { cents: 0, shorts: 0, views: 0 };
    const manual = { cents: 0, shorts: 0, views: 0 };
    const filed = { cents: 0, shorts: 0, views: 0 };
    const unfiled = { cents: 0, shorts: 0, views: 0 };
    let lifetime = 0;
    let totalShorts = 0;
    let totalViews = 0;
    let overlap = 0;

    for (const video of videos.filter((item) => inScope(item, scope))) {
      const cents = finite(video.revenueCents);
      const views = finite(video.views);
      const months = monthTotal(video);
      const source = video.revenueSource === "youtube" ? youtube : manual;
      source.cents += cents;
      source.shorts += 1;
      source.views += views;
      lifetime += cents;
      totalShorts += 1;
      totalViews += views;
      filed.cents += months;
      if (months !== 0) {
        filed.shorts += 1;
        filed.views += views;
      }
      const remainder = cents - months;
      unfiled.cents += remainder;
      if (remainder !== 0) {
        unfiled.shorts += 1;
        unfiled.views += views;
        if (months !== 0) overlap += 1;
      }
    }

    const channel = finite(monthlyCents);
    const gap = lifetime - channel;
    const figures = [youtube.cents, manual.cents, filed.cents, unfiled.cents];
    if (scope === "all") figures.push(channel, gap);
    if (figures.every((cents) => cents === 0)) return null;

    const sources: Slice[] = [
      {
        id: "youtube",
        label: "From YouTube",
        detail: youtube.cents < 0 ? "YouTube adjustments on these shorts." : "Revenue YouTube reported on the short.",
        cents: youtube.cents,
        shorts: youtube.shorts,
        views: youtube.views,
        tone: "bg-gray-900",
      },
      {
        id: "manual",
        label: "Entered by hand",
        detail: "Revenue typed in on the short.",
        cents: manual.cents,
        shorts: manual.shorts,
        views: manual.views,
        tone: "bg-amber-500",
      },
    ];
    const months: Slice[] = [
      {
        id: "filed",
        label: "Already in a month",
        detail: filed.cents < 0 ? "YouTube adjustments already saved under a month." : "Already saved under a month on the short.",
        cents: filed.cents,
        shorts: filed.shorts,
        views: filed.views,
        tone: "bg-emerald-600",
      },
      {
        id: "unfiled",
        label: "Not in a month yet",
        detail: unfiledDetail(unfiled.cents),
        cents: unfiled.cents,
        shorts: unfiled.shorts,
        views: unfiled.views,
        tone: "bg-gray-400",
      },
    ];
    const channelRows: Slice[] = [
      {
        id: "lifetime",
        label: "Total earned",
        detail: "Every short in this view, added up.",
        cents: lifetime,
        shorts: totalShorts,
        views: totalViews,
        tone: "bg-gray-900",
      },
      {
        id: "channel",
        label: "Channel months",
        detail: "YouTube's own sum of the channel's months.",
        cents: channel,
        shorts: null,
        views: 0,
        tone: "bg-sky-600",
      },
      {
        id: "gap",
        label: "Gap",
        detail: gapDetail(gap),
        cents: gap,
        shorts: totalShorts,
        views: totalViews,
        tone: "bg-gray-400",
      },
    ];

    return { lifetime, totalShorts, totalViews, overlap, sources, months, channelRows };
  }, [monthlyCents, scope, videos]);

  if (!breakdown) return null;
  const overlap =
    breakdown.overlap > 0
      ? ` ${plural(breakdown.overlap, "short")} ${breakdown.overlap === 1 ? "is" : "are"} in both rows, because part of the money is in a month and part is still outside one.`
      : "";

  return (
    <section className="liquid-glass-card mt-6 p-5">
      <h2 className="text-lg font-bold text-gray-900">Where the total comes from</h2>
      <p className="mt-2 text-sm text-gray-600">
        Total earned is {formatMoney(breakdown.lifetime)} across {plural(breakdown.totalShorts, "short")} and {plural(breakdown.totalViews, "view")}.
        {scope === "all" ? " That is the same number as Money earned on the main page." : " This is only the shorts in this view."}
      </p>

      <h3 className="mt-5 text-sm font-semibold text-gray-900">YouTube and hand-entered</h3>
      <p className="mt-1 text-sm text-gray-600">These two amounts add up to Total earned.</p>
      <StackedBar rows={breakdown.sources} />
      <SliceList rows={breakdown.sources} basis={peak(breakdown.sources)} />

      <h3 className="mt-5 text-sm font-semibold text-gray-900">In a month</h3>
      <p className="mt-1 text-sm text-gray-600">Money already inside a month, and money not in any month yet, also add up to Total earned.{overlap}</p>
      <StackedBar rows={breakdown.months} />
      <SliceList rows={breakdown.months} basis={peak(breakdown.months)} />

      {scope === "all" ? (
        <>
          <h3 className="mt-5 text-sm font-semibold text-gray-900">YouTube's channel months</h3>
          <p className="mt-1 text-sm text-gray-600">YouTube's own month sum for the channel, set next to Total earned. The gap is Total earned minus that sum.</p>
          <SliceList rows={breakdown.channelRows} basis={peak(breakdown.channelRows)} />
        </>
      ) : null}
    </section>
  );
}
