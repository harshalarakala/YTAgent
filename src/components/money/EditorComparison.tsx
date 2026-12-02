import React, { useMemo } from "react";
import { formatMoney, formatViews } from "../../lib/format";
import { earnedFor, lifetimeFor, MoneyReport, pacificMonth } from "../../lib/money";
import { isUnclaimed, isUntracked } from "../../lib/stats";
import { editorLabel } from "../../lib/stats";
import { Person, VideoRecord } from "../../types";

/** Ranks editors by the same lifetime total the main page uses. */
export function EditorComparison({
  videos,
  report,
  roster,
  oversee,
}: {
  videos: VideoRecord[];
  report: MoneyReport;
  roster: Person[];
  oversee: boolean;
}): React.ReactElement | null {
  const rows = useMemo(() => {
    const currentKey = pacificMonth();
    const thisMonth = currentKey ? report.months.find((month) => month.month === currentKey) ?? null : null;
    const lastMonth = report.lastFullMonth;

    const ranked = roster
      .map((editor) => {
        const mine = videos.filter((video) => video.editorId === editor.id);
        return {
          id: editor.id,
          name: editorLabel(editor, roster),
          lifetime: lifetimeFor(videos, editor.id),
          shorts: mine.length,
          views: mine.reduce((sum, video) => sum + (video.views || 0), 0),
          thisMonth: thisMonth ? earnedFor(thisMonth, editor.id) : 0,
          lastMonth: lastMonth ? earnedFor(lastMonth, editor.id) : 0,
        };
      })
      .sort((a, b) => b.lifetime - a.lifetime);

    const unclaimed = videos.filter(isUnclaimed);
    const untracked = videos.filter(isUntracked);
    const extra = [
      unclaimed.length
        ? {
            id: "unclaimed",
            name: "Unclaimed",
            lifetime: lifetimeFor(videos, "unclaimed"),
            shorts: unclaimed.length,
            views: unclaimed.reduce((sum, video) => sum + (video.views || 0), 0),
            thisMonth: thisMonth ? earnedFor(thisMonth, "unclaimed") : 0,
            lastMonth: lastMonth ? earnedFor(lastMonth, "unclaimed") : 0,
          }
        : null,
      untracked.length
        ? {
            id: "untracked",
            name: "Untracked",
            lifetime: lifetimeFor(videos, "untracked"),
            shorts: untracked.length,
            views: untracked.reduce((sum, video) => sum + (video.views || 0), 0),
            thisMonth: thisMonth ? earnedFor(thisMonth, "untracked") : 0,
            lastMonth: lastMonth ? earnedFor(lastMonth, "untracked") : 0,
          }
        : null,
    ].filter((row): row is NonNullable<typeof row> => row !== null);
    return [...ranked, ...extra];
  }, [report, roster, videos]);

  if (!oversee || roster.length < 2) return null;

  const total = rows.reduce((sum, row) => sum + row.lifetime, 0);

  return (
    <section className="liquid-glass-card mt-6 min-w-0 p-5">
      <h2 className="text-lg font-bold text-gray-900">Editors</h2>
      <p className="mt-1 text-sm text-gray-600">
        Ranked by total earned, the same lifetime amount as the main page. Share is their part of that combined total. This month and last full month match the month bars.
      </p>
      <div className="mt-3 max-w-full overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="py-2 pr-3 font-semibold">Editor</th>
              <th className="py-2 pr-3 font-semibold">Total earned</th>
              <th className="py-2 pr-3 font-semibold">Share</th>
              <th className="py-2 pr-3 font-semibold">This month</th>
              <th className="py-2 pr-3 font-semibold">Last full month</th>
              <th className="py-2 pr-3 font-semibold">Shorts</th>
              <th className="py-2 pr-3 font-semibold">Views</th>
              <th className="py-2 font-semibold">Per 1,000 views</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const share = total > 0 ? (row.lifetime / total) * 100 : 0;
              const width = Math.max(0, Math.min(100, share));
              return (
                <tr key={row.id} className="border-t border-gray-100">
                  <td className="py-2 pr-3 font-semibold text-gray-900">{row.name}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-900">{formatMoney(row.lifetime)}</td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                        <div className="h-1.5 rounded-full bg-gray-900" style={{ width: `${width}%` }} />
                      </div>
                      <span className="whitespace-nowrap text-gray-600">{Math.round(share)}%</span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-900">{formatMoney(row.thisMonth)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-900">{formatMoney(row.lastMonth)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-600">{formatViews(row.shorts)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-600">{formatViews(row.views)}</td>
                  <td className="whitespace-nowrap py-2 text-gray-600">
                    {row.views > 0 ? formatMoney(Math.round((row.lifetime / row.views) * 1000)) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
