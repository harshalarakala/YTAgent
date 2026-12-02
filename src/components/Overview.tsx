import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { activePeople } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatMoney, formatViews } from "../lib/format";
import { sumTotals, totalsForEditor, totalsForPartner } from "../lib/stats";
import { PageIntro, StatCard } from "./ui";

const Overview: React.FC = () => {
  const { config, visibleVideos, role, user } = useDashboard();
  const editors = activePeople(config.editors).filter((editor) => {
    if (role === "owner") return true;
    if (role === "editor") return editor.email.toLowerCase() === (user?.email || "").toLowerCase();
    return visibleVideos.some((video) => video.editorId === editor.id);
  });
  const partners = activePeople(config.partners).filter((partner) => {
    if (role === "owner") return true;
    return visibleVideos.some((video) => video.partnerId === partner.id);
  });
  const totals = useMemo(() => sumTotals(visibleVideos), [visibleVideos]);
  const dailyShorts = editors.length * config.cadence.shortsPerEditorPerDay;
  const scope = role === "owner" ? "Across every editor" : role === "partner" ? "Shorts attributed to you" : "Your shorts";

  return (
    <div>
      <PageIntro
        eyebrow="YTAgent"
        title={config.channel.name}
        body={`${scope} on ${config.channel.name}. Editors, partners, and the daily short count come from dashboard settings.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Money earned" value={formatMoney(totals.revenueCents)} detail={scope} />
        <StatCard label="Views" value={formatViews(totals.views)} detail={`${formatViews(totals.count)} shorts in this view`} />
        <StatCard
          label="Editors"
          value={String(editors.length)}
          detail={`${config.cadence.shortsPerEditorPerDay} short${config.cadence.shortsPerEditorPerDay === 1 ? "" : "s"} per editor each day`}
        />
        <StatCard
          label="Daily shorts"
          value={String(dailyShorts)}
          detail={`${partners.length} active partner${partners.length === 1 ? "" : "s"}`}
        />
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {editors.map((editor, index) => {
          const editorTotals = totalsForEditor(visibleVideos, editor.id);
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
            </motion.article>
          );
        })}
      </div>

      {partners.length > 0 && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {partners.map((partner) => {
            const partnerTotals = totalsForPartner(visibleVideos, partner.id);
            return (
              <article key={partner.id} className="liquid-glass-card p-5">
                <p className="text-sm font-medium text-gray-500">Partner</p>
                <h2 className="mt-1 text-2xl font-extrabold text-gray-900">{partner.name}</h2>
                <p className="mt-3 text-sm text-gray-600">
                  {formatMoney(partnerTotals.revenueCents)} · {formatViews(partnerTotals.views)} views · {partnerTotals.count} short{partnerTotals.count === 1 ? "" : "s"}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Overview;
