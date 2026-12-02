import React, { useMemo, useState } from "react";
import { formatDate, formatMoney, formatViews, plural } from "../../lib/format";
import { MoneyScope } from "../../lib/money";
import { VideoRecord } from "../../types";

type SortKey = "title" | "earned" | "views" | "perThousand" | "posted";
type SortDir = "asc" | "desc";

const HEADER_LABEL: Record<SortKey, string> = {
  title: "Title",
  earned: "Earned",
  views: "Views",
  perThousand: "Per 1,000",
  posted: "Posted",
};

const SORT_COPY: Record<SortKey, { name: string; asc: string; desc: string }> = {
  title: { name: "title", asc: "A to Z", desc: "Z to A" },
  earned: { name: "earned", asc: "lowest first", desc: "highest first" },
  views: { name: "views", asc: "fewest first", desc: "most first" },
  perThousand: { name: "per 1,000 views", asc: "lowest first", desc: "highest first" },
  posted: { name: "posted date", asc: "oldest first", desc: "newest first" },
};

function inScope(video: VideoRecord, scope: MoneyScope): boolean {
  if (scope === "untracked") return video.tracking === "untracked";
  if (scope === "unclaimed") return !video.editorEmail && video.tracking !== "untracked";
  if (scope !== "all") return video.editorId === scope && video.tracking !== "untracked";
  return true;
}

function editorOf(video: VideoRecord): string {
  if (video.tracking === "untracked") return "Untracked";
  if (!video.editorEmail) return "Unclaimed";
  return video.editorName || "Editor";
}

function postedOf(video: VideoRecord): string | null {
  return video.uploadDate || video.youtube?.publishedAt || video.submittedAt || null;
}

function postedStamp(iso: string | null): number | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : time;
}

/** Same cents-per-1,000 the cell prints, so the sort order matches the dollars on screen. */
function perThousandCents(cents: number, views: number): number | null {
  if (views <= 0) return null;
  return Math.round((cents / views) * 1000);
}

function sortButtonLabel(key: SortKey, active: SortKey, dir: SortDir): string {
  const copy = SORT_COPY[key];
  if (key !== active) return `Sort by ${copy.name}`;
  const name = copy.name.charAt(0).toUpperCase() + copy.name.slice(1);
  return `${name}, ${dir === "asc" ? copy.asc : copy.desc}`;
}

interface Row {
  id: string;
  title: string;
  editor: string;
  cents: number;
  views: number;
  perThousand: number | null;
  likes: number | null;
  comments: number | null;
  posted: string | null;
  postedTime: number | null;
  source: "YouTube" | "Hand";
  url: string;
}

function compareMissingLast(a: number | null, b: number | null, dir: SortDir): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === "asc" ? a - b : b - a;
}

function compareRows(a: Row, b: Row, key: SortKey, dir: SortDir): number {
  let primary = 0;
  if (key === "title") {
    const delta = a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
    primary = dir === "asc" ? delta : -delta;
  } else if (key === "posted") primary = compareMissingLast(a.postedTime, b.postedTime, dir);
  else if (key === "perThousand") primary = compareMissingLast(a.perThousand, b.perThousand, dir);
  else if (key === "views") primary = dir === "asc" ? a.views - b.views : b.views - a.views;
  else primary = dir === "asc" ? a.cents - b.cents : b.cents - a.cents;
  if (primary !== 0) return primary;
  return b.cents - a.cents || b.views - a.views || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
}

function toRow(video: VideoRecord): Row {
  const cents = video.revenueCents || 0;
  const views = video.views || 0;
  const posted = postedOf(video);
  const youtube = video.youtube;
  return {
    id: video.id,
    title: video.title,
    editor: editorOf(video),
    cents,
    views,
    perThousand: perThousandCents(cents, views),
    likes: youtube && Number.isFinite(youtube.likes) ? youtube.likes : null,
    comments: youtube && Number.isFinite(youtube.comments) ? youtube.comments : null,
    posted,
    postedTime: postedStamp(posted),
    source: video.revenueSource === "youtube" ? "YouTube" : "Hand",
    url: youtube?.url || "",
  };
}

/** Every short's lifetime earnings, the same cents the main page adds up. */
export function LifetimeShorts({ videos, scope }: { videos: VideoRecord[]; scope: MoneyScope }): React.ReactElement | null {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "earned", dir: "desc" });
  const needle = query.trim().toLowerCase();
  const rows = useMemo(() => {
    return videos
      .filter((video) => inScope(video, scope))
      .filter((video) => {
        if (!needle) return true;
        const editor = editorOf(video);
        return video.title.toLowerCase().includes(needle) || editor.toLowerCase().includes(needle) || video.editorName.toLowerCase().includes(needle);
      })
      .map(toRow)
      .sort((a, b) => compareRows(a, b, sort.key, sort.dir));
  }, [needle, scope, sort.dir, sort.key, videos]);
  const visibleCents = rows.reduce((sum, row) => sum + row.cents, 0);

  const chooseSort = (key: SortKey) => {
    setSort((current) => {
      if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
      return { key, dir: key === "title" ? "asc" : "desc" };
    });
  };

  if (!videos.length) return null;
  return (
    <section className="liquid-glass-card mt-6 min-w-0 p-5">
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
      <p className="mt-3 text-sm text-gray-700">
        On screen: <span className="font-semibold text-gray-900">{formatMoney(visibleCents)}</span> from {plural(rows.length, "short")}
      </p>
      {rows.length ? (
        <div className="mt-3 max-w-full overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="text-xs text-gray-500">
              <tr>
                <SortHeader labelKey="title" sort={sort} onSort={chooseSort} />
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Editor
                </th>
                <SortHeader labelKey="earned" sort={sort} onSort={chooseSort} />
                <SortHeader labelKey="views" sort={sort} onSort={chooseSort} />
                <SortHeader labelKey="perThousand" sort={sort} onSort={chooseSort} />
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Likes
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Comments
                </th>
                <SortHeader labelKey="posted" sort={sort} onSort={chooseSort} />
                <th scope="col" className="py-2 font-semibold">
                  Source
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100">
                  <td className="max-w-[16rem] py-2 pr-3">
                    {row.url ? (
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate font-semibold text-gray-900 underline decoration-gray-300 underline-offset-2"
                      >
                        {row.title}
                      </a>
                    ) : (
                      <span className="block truncate font-semibold text-gray-900">{row.title}</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-gray-600">{row.editor}</td>
                  <td className="py-2 pr-3 font-semibold text-gray-900">{formatMoney(row.cents)}</td>
                  <td className="py-2 pr-3 text-gray-600">{formatViews(row.views)}</td>
                  <td className="py-2 pr-3 text-gray-600">{row.perThousand === null ? "—" : formatMoney(row.perThousand)}</td>
                  <td className="py-2 pr-3 text-gray-600">{row.likes === null ? "—" : formatViews(row.likes)}</td>
                  <td className="py-2 pr-3 text-gray-600">{row.comments === null ? "—" : formatViews(row.comments)}</td>
                  <td className="py-2 pr-3 text-gray-600">{formatDate(row.posted)}</td>
                  <td className="py-2 text-gray-600">{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : needle ? (
        <p className="mt-3 text-sm text-gray-600">No shorts match that search.</p>
      ) : null}
    </section>
  );
}

function SortHeader({
  labelKey,
  sort,
  onSort,
}: {
  labelKey: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSort: (key: SortKey) => void;
}): React.ReactElement {
  const active = sort.key === labelKey;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined} className="py-2 pr-3 font-semibold">
      <button
        type="button"
        onClick={() => onSort(labelKey)}
        aria-label={sortButtonLabel(labelKey, sort.key, sort.dir)}
        className={`whitespace-nowrap rounded-sm text-left uppercase tracking-wide hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 ${
          active ? "text-gray-900" : "text-gray-500"
        }`}
      >
        {HEADER_LABEL[labelKey]}
        {active ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
}
