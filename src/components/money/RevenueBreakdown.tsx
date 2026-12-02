import React, { useMemo } from "react";
import { formatMoney } from "../../lib/format";
import { MoneyScope } from "../../lib/money";
import { VideoRecord } from "../../types";

function inScope(video: VideoRecord, scope: MoneyScope): boolean {
  if (scope === "unclaimed") return !video.editorEmail;
  if (scope !== "all") return video.editorId === scope;
  return true;
}

/** Splits the same lifetime total the main page shows into YouTube, hand-entered, and not-yet-monthly. */
export function RevenueBreakdown({ videos, scope, monthlyCents }: { videos: VideoRecord[]; scope: MoneyScope; monthlyCents: number }): React.ReactElement | null {
  const rows = useMemo(() => {
    const scoped = videos.filter((video) => inScope(video, scope));
    const youtube = scoped.filter((video) => video.revenueSource === "youtube").reduce((sum, video) => sum + (video.revenueCents || 0), 0);
    const manual = scoped.filter((video) => video.revenueSource !== "youtube").reduce((sum, video) => sum + (video.revenueCents || 0), 0);
    const inMonths = scoped.reduce((sum, video) => sum + Object.values(video.revenueByMonth || {}).reduce((inner, cents) => inner + (cents || 0), 0), 0);
    return [
      { label: "From YouTube", cents: youtube },
      { label: "Entered by hand", cents: manual },
      { label: "Already in a month", cents: inMonths },
      { label: "Channel months", cents: scope === "all" ? monthlyCents : inMonths },
    ].filter((row) => row.cents);
  }, [monthlyCents, scope, videos]);

  if (!rows.length) return null;
  return (
    <section className="liquid-glass-card mt-6 p-5">
      <h2 className="text-lg font-bold text-gray-900">Where the total comes from</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.label} className="flex justify-between gap-3">
            <span className="text-gray-700">{row.label}</span>
            <span className="font-semibold text-gray-900">{formatMoney(row.cents)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
