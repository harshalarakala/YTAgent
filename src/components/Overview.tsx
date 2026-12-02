import React, { useMemo } from "react";
import { activePeople, canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatMoney, formatViews, plural } from "../lib/format";
import { editorRoster, formatPace, isWaitingToPost, paceForEditor, sumTotals, totalsForEditor } from "../lib/stats";
import { Person, VideoRecord } from "../types";
import Pay from "./Pay";
import Queue from "./Queue";
import SubmitCut from "./SubmitCut";
import VideoLog from "./VideoLog";
import YouTubeConnection from "./YouTubeConnection";

const Overview: React.FC = () => {
  const { config, videos, inspirations, role, currentEditor } = useDashboard();
  const oversee = canOversee(role);
  const editors = oversee ? activePeople(config.editors) : currentEditor ? [currentEditor] : [];
  const formerEditors = useMemo(
    () => (oversee ? editorRoster(config.editors, [...videos, ...inspirations]).filter((editor) => !editor.active) : []),
    [config.editors, inspirations, oversee, videos]
  );
  const totals = useMemo(() => sumTotals(videos), [videos]);
  const waiting = videos.filter(isWaitingToPost);
  const perDay = config.cadence.shortsPerEditorPerDay;

  return (
    <div>
      <p className="text-sm text-gray-600">
        {oversee ? "The queue, every short, and pay." : "Your queue, your shorts, and your pay."}
      </p>

      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex items-baseline gap-2">
          <dt className="text-gray-500">Money earned</dt>
          <dd className="font-semibold text-gray-900">{formatMoney(totals.revenueCents)}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="text-gray-500">Views</dt>
          <dd className="font-semibold text-gray-900">{formatViews(totals.views)}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="text-gray-500">Waiting to post</dt>
          <dd className="font-semibold text-gray-900">{waiting.length}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="text-gray-500">Daily shorts</dt>
          <dd className="font-semibold text-gray-900">{editors.length * perDay}</dd>
        </div>
      </dl>

      {oversee ? (
        <>
          <div className="mt-4">
            <YouTubeConnection compact />
          </div>
          <EditorCards editors={editors} videos={videos} perDay={perDay} />
          {formerEditors.length ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-gray-700">
                Former editors ({formerEditors.length})
              </summary>
              <EditorCards editors={formerEditors} videos={videos} perDay={perDay} className="mt-3" />
            </details>
          ) : null}
        </>
      ) : null}

      {role === "editor" ? <SubmitCut /> : null}
      <Queue />
      <VideoLog />
      <Pay />
    </div>
  );
};

function EditorCards({
  editors,
  videos,
  perDay,
  className = "mt-4",
}: {
  editors: Person[];
  videos: VideoRecord[];
  perDay: number;
  className?: string;
}) {
  return (
    <div className={`grid gap-3 md:grid-cols-2 ${className}`}>
      {editors.map((editor) => {
        const editorTotals = totalsForEditor(videos, editor.id);
        const pace = paceForEditor(editor, videos, perDay);
        return (
          <article key={editor.id} className="liquid-glass-card px-4 py-3">
            <h2 className="text-base font-semibold text-gray-900">{editor.name}</h2>
            {pace ? <p className="mt-0.5 text-sm text-gray-600">{formatPace(pace)}</p> : null}
            <p className="mt-1 text-sm text-gray-600">
              {formatMoney(editorTotals.revenueCents)} earned · {formatViews(editorTotals.views)} views · {plural(editorTotals.count, "short")}
            </p>
          </article>
        );
      })}
    </div>
  );
}

export default Overview;
