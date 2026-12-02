import React, { useMemo, useState } from "react";
import { formatDate, formatMoney, formatViews } from "../../lib/format";
import { MoneyScope } from "../../lib/money";
import { VideoRecord } from "../../types";

function inScope(video: VideoRecord, scope: MoneyScope): boolean {
  if (scope === "unclaimed") return !video.editorEmail;
  if (scope !== "all") return video.editorId === scope;
  return true;
}

/** Every short's lifetime earnings, the same cents the main page adds up. */
export function LifetimeShorts({ videos, scope }: { videos: VideoRecord[]; scope: MoneyScope }): React.ReactElement | null {
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return videos
      .filter((video) => inScope(video, scope))
      .filter((video) => !needle || video.title.toLowerCase().includes(needle) || video.editorName.toLowerCase().includes(needle))
      .map((video) => ({
        id: video.id,
        title: video.title,
        editor: video.editorName || "Unclaimed",
        cents: video.revenueCents || 0,
        views: video.views || 0,
        posted: video.uploadDate || video.youtube?.publishedAt || video.submittedAt,
        source: video.revenueSource === "youtube" ? "YouTube" : "Hand",
        url: video.youtube?.url || "",
      }))
      .sort((a, b) => b.cents - a.cents || b.views - a.views);
  }, [query, scope, videos]);

  if (!videos.length) return null;
  return (
    <section className="liquid-glass-card mt-6 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900">Every short</h2>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search title or editor"
          aria-label="Search shorts"
          className="w-full max-w-xs rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-900"
        />
      </div>
      {rows.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Short</th>
                <th className="py-2 pr-3 font-semibold">Earned</th>
                <th className="py-2 pr-3 font-semibold">Views</th>
                <th className="py-2 pr-3 font-semibold">Per 1,000</th>
                <th className="py-2 pr-3 font-semibold">Posted</th>
                <th className="py-2 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100">
                  <td className="max-w-[16rem] py-2 pr-3">
                    <span className="block truncate font-semibold text-gray-900">{row.url ? <a href={row.url} className="underline decoration-gray-300 underline-offset-2">{row.title}</a> : row.title}</span>
                    <span className="text-xs text-gray-500">{row.editor}</span>
                  </td>
                  <td className="py-2 pr-3 font-semibold text-gray-900">{formatMoney(row.cents)}</td>
                  <td className="py-2 pr-3 text-gray-600">{formatViews(row.views)}</td>
                  <td className="py-2 pr-3 text-gray-600">{row.views > 0 ? formatMoney(Math.round((row.cents / row.views) * 1000)) : "—"}</td>
                  <td className="py-2 pr-3 text-gray-600">{formatDate(row.posted)}</td>
                  <td className="py-2 text-gray-600">{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-3 text-sm text-gray-600">No shorts match that search.</p>
      )}
    </section>
  );
}
