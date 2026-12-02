import React, { useMemo } from "react";
import { formatMoney } from "../../lib/format";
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

function moneyClass(cents: number): string {
  return cents < 0 ? "shrink-0 font-semibold text-red-700" : "shrink-0 font-semibold text-gray-900";
}

type Slice = {
  id: string;
  label: string;
  cents: number;
};

function Rows({ rows }: { rows: Slice[] }): React.ReactElement {
  return (
    <ul className="mt-3 space-y-2 border-t border-gray-100 pt-3 first:border-t-0 first:pt-0">
      {rows.map((row) => (
        <li key={row.id} className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-gray-700">{row.label}</span>
          <span className={moneyClass(row.cents)}>{formatMoney(row.cents)}</span>
        </li>
      ))}
    </ul>
  );
}

/** YouTube vs hand-entered, what is already in a month, and the channel month gap. */
export function RevenueBreakdown({ videos, scope, monthlyCents }: { videos: VideoRecord[]; scope: MoneyScope; monthlyCents: number }): React.ReactElement | null {
  const breakdown = useMemo(() => {
    let youtube = 0;
    let manual = 0;
    let filed = 0;
    let unfiled = 0;
    let lifetime = 0;

    for (const video of videos.filter((item) => inScope(item, scope))) {
      const cents = finite(video.revenueCents);
      const months = monthTotal(video);
      if (video.revenueSource === "youtube") youtube += cents;
      else manual += cents;
      lifetime += cents;
      filed += months;
      unfiled += cents - months;
    }

    const channel = finite(monthlyCents);
    const gap = lifetime - channel;
    const figures = [youtube, manual, filed, unfiled];
    if (scope === "all") figures.push(channel, gap);
    if (figures.every((cents) => cents === 0)) return null;

    const sources: Slice[] = [
      { id: "youtube", label: "From YouTube", cents: youtube },
      { id: "manual", label: "Entered by hand", cents: manual },
    ];
    const months: Slice[] = [
      { id: "filed", label: "Already in a month", cents: filed },
      { id: "unfiled", label: "Not in a month yet", cents: unfiled },
    ];
    const channelRows: Slice[] = [
      { id: "lifetime", label: "Total earned", cents: lifetime },
      { id: "channel", label: "Channel months", cents: channel },
      { id: "gap", label: "Gap", cents: gap },
    ];
    return { sources, months, channelRows };
  }, [monthlyCents, scope, videos]);

  if (!breakdown) return null;

  return (
    <section className="liquid-glass-card mt-6 p-5">
      <h2 className="text-lg font-bold text-gray-900">Breakdown</h2>
      <div>
        <Rows rows={breakdown.sources} />
        <Rows rows={breakdown.months} />
        {scope === "all" ? <Rows rows={breakdown.channelRows} /> : null}
      </div>
    </section>
  );
}
