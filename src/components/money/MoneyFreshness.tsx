import React from "react";
import { formatDateTime, formatMoney } from "../../lib/format";
import { ChannelFinance, YouTubeConnectionStatus } from "../../types";

/** How fresh the Money numbers are, and whether the hourly sync actually saved a month report. */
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
  if (!status?.connected && !finance) return null;
  const summary = status?.lastSyncSummary;
  const gap = lifetimeCents - monthlyCents;
  return (
    <section className="liquid-glass-card mt-6 p-5">
      <h2 className="text-lg font-bold text-gray-900">Sync</h2>
      <p className="mt-2 text-sm text-gray-600">
        {status?.connected
          ? `YouTube is connected. It syncs every hour, and again when this dashboard is opened if the last sync is more than 15 minutes old.`
          : "YouTube is not connected, so these figures will not update on their own."}{" "}
        {status?.lastSyncAt ? `Last sync ${formatDateTime(status.lastSyncAt)}.` : "No sync has finished yet."}
      </p>
      {summary ? (
        <p className="mt-2 text-sm text-gray-600">
          That sync updated {summary.updated} shorts
          {summary.imported ? ` and imported ${summary.imported}` : ""}
          {summary.revenueUpdated ? ` and refreshed revenue on ${summary.revenueUpdated}` : ""}.
        </p>
      ) : null}
      {status?.revenueNote || finance?.note ? <p className="mt-2 text-sm text-red-700">{status?.revenueNote || finance?.note}</p> : null}
      {gap > 0 ? (
        <p className="mt-2 text-sm text-gray-600">
          {formatMoney(gap)} of the total is on shorts that are not in a month yet. The next successful monthly sync files that money under a month.
        </p>
      ) : null}
      {finance?.updatedAt ? <p className="mt-2 text-xs text-gray-500">Monthly report saved {formatDateTime(finance.updatedAt)}.</p> : <p className="mt-2 text-xs text-gray-500">No monthly report has been saved yet.</p>}
    </section>
  );
}
