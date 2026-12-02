import React, { useMemo } from "react";
import { formatMoney } from "../../lib/format";
import { earnedFor, MoneyReport, pacificMonth } from "../../lib/money";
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
    const current = pacificMonth();
    const last = report.lastFullMonth?.month ?? null;
    return roster
      .map((editor) => {
        const mine = videos.filter((video) => video.editorId === editor.id && video.editorEmail);
        const lifetime = mine.reduce((sum, video) => sum + (video.revenueCents || 0), 0);
        const views = mine.reduce((sum, video) => sum + (video.views || 0), 0);
        const thisMonth = current ? report.months.find((month) => month.month === current) : null;
        const lastMonth = last ? report.months.find((month) => month.month === last) : null;
        return {
          id: editor.id,
          name: editorLabel(editor, roster),
          shorts: mine.length,
          lifetime,
          views,
          thisMonth: thisMonth ? earnedFor(thisMonth, editor.id) : 0,
          lastMonth: lastMonth ? earnedFor(lastMonth, editor.id) : 0,
        };
      })
      .sort((a, b) => b.lifetime - a.lifetime);
  }, [report, roster, videos]);

  if (!oversee || rows.length < 2) return null;
  const total = rows.reduce((sum, row) => sum + row.lifetime, 0) || 1;
  return (
    <section className="liquid-glass-card mt-6 p-5">
      <h2 className="text-lg font-bold text-gray-900">Editors</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="py-2 pr-3 font-semibold">Editor</th>
              <th className="py-2 pr-3 font-semibold">Total earned</th>
              <th className="py-2 pr-3 font-semibold">Share</th>
              <th className="py-2 pr-3 font-semibold">This month</th>
              <th className="py-2 pr-3 font-semibold">Last full month</th>
              <th className="py-2 font-semibold">Shorts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-gray-100">
                <td className="py-2 pr-3 font-semibold text-gray-900">{row.name}</td>
                <td className="py-2 pr-3 text-gray-900">{formatMoney(row.lifetime)}</td>
                <td className="py-2 pr-3 text-gray-600">{Math.round((row.lifetime / total) * 100)}%</td>
                <td className="py-2 pr-3 text-gray-900">{formatMoney(row.thisMonth)}</td>
                <td className="py-2 pr-3 text-gray-900">{formatMoney(row.lastMonth)}</td>
                <td className="py-2 text-gray-600">{row.shorts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
