import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { activePeople, canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatMoney, formatViews, plural } from "../lib/format";
import { editorRoster, formatPace, isOpenLink, isUnclaimed, isUntracked, isWaitingToPost, needsChanges, paceForEditor, sumTotals, totalsForEditor } from "../lib/stats";
import { InspirationRecord, Person, VideoRecord } from "../types";
import Pay from "./Pay";
import Queue from "./Queue";
import SubmitCut from "./SubmitCut";
import VideoLog from "./VideoLog";
import { PageIntro, StatCard } from "./ui";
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
  const needsReview = waiting.filter((video) => video.review.state === "pending").length;
  const changesRequested = videos.filter(needsChanges).length;
  const openLinks = inspirations.filter(isOpenLink);
  const unclaimed = videos.filter(isUnclaimed).length;
  const untracked = videos.filter(isUntracked).length;
  const perDay = config.cadence.shortsPerEditorPerDay;

  return (
    <div>
      <PageIntro
        eyebrow="YTAgent"
        title={config.channel.name}
        body={
          oversee
            ? "The queue, every short, and pay. Money has the monthly totals."
            : "Your queue, your shorts, and your pay. Money has the monthly totals."
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Money earned" value={formatMoney(totals.revenueCents)} />
        <StatCard
          label="Views"
          value={formatViews(totals.views)}
          detail={`${plural(totals.count, "short")}${unclaimed ? ` · ${plural(unclaimed, "unclaimed")}` : ""}${untracked ? ` · ${plural(untracked, "untracked")}` : ""}`}
        />
        <StatCard
          label="Waiting to post"
          value={String(waiting.length)}
          detail={[
            needsReview ? `${plural(needsReview, "cut")} to review` : "Nothing to review",
            changesRequested ? `${changesRequested} ${changesRequested === 1 ? "needs" : "need"} changes` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <StatCard
          label="Daily shorts"
          value={String(editors.length * perDay)}
          detail={`${plural(editors.length, "editor")} × ${perDay} a day · ${plural(openLinks.length, "open link")}`}
        />
      </div>

      {oversee ? (
        <>
          <div className="mt-4">
            <YouTubeConnection compact />
          </div>
          <EditorCards editors={editors} videos={videos} waiting={waiting} openLinks={openLinks} perDay={perDay} />
          {formerEditors.length ? (
            <details className="mt-8">
              <summary className="cursor-pointer text-sm font-semibold text-gray-700">
                Former editors ({formerEditors.length})
              </summary>
              <EditorCards
                editors={formerEditors}
                videos={videos}
                waiting={waiting}
                openLinks={openLinks}
                perDay={perDay}
                label="Former editor"
                className="mt-4"
              />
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
  waiting,
  openLinks,
  perDay,
  label = "Editor",
  className = "mt-8",
}: {
  editors: Person[];
  videos: VideoRecord[];
  waiting: VideoRecord[];
  openLinks: InspirationRecord[];
  perDay: number;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`grid gap-4 md:grid-cols-2 ${className}`}>
      {editors.map((editor, index) => {
        const editorTotals = totalsForEditor(videos, editor.id);
        const editorLinks = openLinks.filter((item) => item.editorId === editor.id).length;
        const editorWaiting = waiting.filter((video) => video.editorId === editor.id).length;
        const editorChanges = videos.filter((video) => video.editorId === editor.id && needsChanges(video)).length;
        const pace = paceForEditor(editor, videos, perDay);
        return (
          <motion.article
            key={editor.id}
            className="liquid-glass-card p-5"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <p className="text-sm font-medium text-gray-500">{label}</p>
            <h2 className="mt-1 text-2xl font-extrabold text-gray-900">{editor.name}</h2>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-gray-500">Earned</dt>
                <dd className="mt-1 font-bold text-gray-900">{formatMoney(editorTotals.revenueCents)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Total views</dt>
                <dd className="mt-1 font-bold text-gray-900">{formatViews(editorTotals.views)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Shorts</dt>
                <dd className="mt-1 font-bold text-gray-900">{editorTotals.count}</dd>
              </div>
            </dl>
            <p className="mt-4 text-sm text-gray-600">
              Queue: {plural(editorLinks, "link")} to copy · {plural(editorWaiting, "cut")} to post
              {editorChanges ? ` · ${editorChanges} ${editorChanges === 1 ? "needs" : "need"} changes` : ""}
            </p>
            {pace ? <p className="mt-1 text-sm text-gray-600">{formatPace(pace)}</p> : null}
          </motion.article>
        );
      })}
    </div>
  );
}

export default Overview;
