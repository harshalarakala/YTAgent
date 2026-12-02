import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { activePeople, canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatMoney, formatViews } from "../lib/format";
import { isAwaitingUpload, sumTotals, totalsForEditor } from "../lib/stats";
import { PageIntro, StatCard } from "./ui";
import YouTubeConnection from "./YouTubeConnection";

const Overview: React.FC = () => {
  const { config, videos, inspirations, role, currentEditor } = useDashboard();
  const editors = canOversee(role) ? activePeople(config.editors) : currentEditor ? [currentEditor] : [];
  const totals = useMemo(() => sumTotals(videos), [videos]);
  const waiting = videos.filter(isAwaitingUpload);
  const needsReview = waiting.filter((video) => video.review.state === "pending").length;
  const openLinks = inspirations.filter((item) => item.status === "assigned" || item.status === "in_progress");
  const perDay = config.cadence.shortsPerEditorPerDay;
  const scope = canOversee(role) ? "Across every editor" : "Your shorts";

  return (
    <div>
      <PageIntro
        eyebrow="YTAgent"
        title={config.channel.name}
        body={
          canOversee(role)
            ? `Money and views across every editor on ${config.channel.name}, plus what is waiting in each queue.`
            : `Your shorts on ${config.channel.name}, and what is waiting in your queue.`
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Money earned" value={formatMoney(totals.revenueCents)} detail={scope} />
        <StatCard label="Views" value={formatViews(totals.views)} detail={`${formatViews(totals.count)} short${totals.count === 1 ? "" : "s"}`} />
        <StatCard
          label="Waiting to post"
          value={String(waiting.length)}
          detail={`${needsReview} still need${needsReview === 1 ? "s" : ""} review`}
        />
        <StatCard
          label="Daily shorts"
          value={String(editors.length * perDay)}
          detail={`${editors.length} editor${editors.length === 1 ? "" : "s"} × ${perDay} a day · ${openLinks.length} open link${openLinks.length === 1 ? "" : "s"}`}
        />
      </div>

      {canOversee(role) ? (
        <div className="mt-4">
          <YouTubeConnection compact />
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {editors.map((editor, index) => {
          const editorTotals = totalsForEditor(videos, editor.id);
          const editorLinks = openLinks.filter((item) => item.editorId === editor.id).length;
          const editorWaiting = waiting.filter((video) => video.editorId === editor.id).length;
          return (
            <motion.article
              key={editor.id}
              className="liquid-glass-card p-5"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <p className="text-sm font-medium text-gray-500">Editor</p>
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
                Queue: {editorLinks} link{editorLinks === 1 ? "" : "s"} to copy · {editorWaiting} cut{editorWaiting === 1 ? "" : "s"} to post
              </p>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
};

export default Overview;
