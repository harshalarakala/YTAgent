import React, { useMemo, useState } from "react";
import { canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatDateTime, formatMoney, formatViews, plural } from "../lib/format";
import { buildMoney, moneyCsv, monthLabel, MonthReport, sampleFinance } from "../lib/money";
import { editorRoster } from "../lib/stats";
import { GlassButton, PageIntro, StatCard } from "./ui";

const Money: React.FC = () => {
  const { config, videos, role, channelFinance, sampleData, youtubeStatus } = useDashboard();
  const oversee = canOversee(role);
  const finance = sampleData ? sampleFinance(videos) : channelFinance;
  const roster = useMemo(() => editorRoster(config.editors, videos), [config.editors, videos]);
  const report = useMemo(() => buildMoney(videos, oversee ? finance : null, roster), [finance, oversee, roster, videos]);
  const [selected, setSelected] = useState<string | null>(null);
  const month = report.months.find((item) => item.month === (selected ?? report.months[0]?.month)) ?? null;
  const earned = (item: MonthReport) => item.channelCents ?? item.trackedCents;
  const peak = Math.max(1, ...report.months.map((item) => Math.abs(earned(item))));

  const download = () => {
    const file = new Blob([moneyCsv(report)], { type: "text/csv" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${config.channel.name.replace(/\s+/g, "-").toLowerCase()}-money.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageIntro
        title="Money"
        body={
          oversee
            ? "What the channel earned in each month, then who it belongs to. Months follow YouTube, which uses Pacific Time."
            : "What your shorts earned in each month, from YouTube."
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          {finance?.updatedAt ? `YouTube figures as of ${formatDateTime(finance.updatedAt)}.` : "No monthly figures yet. They arrive on the next sync."}{" "}
          {youtubeStatus?.revenueNote ?? finance?.note ?? ""}
        </p>
        <GlassButton onClick={download} disabled={!report.months.length}>
          Download CSV
        </GlassButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={report.thisMonth?.partial ? "This month so far" : "This month"} value={formatMoney(report.thisMonth ? earned(report.thisMonth) : 0)} />
        <StatCard label="Last full month" value={formatMoney(report.lastFullMonth ? earned(report.lastFullMonth) : 0)} detail={report.lastFullMonth ? monthLabel(report.lastFullMonth.month) : "None yet"} />
        <StatCard label="All time" value={formatMoney(report.allTimeCents)} detail={report.averageFullCents !== null ? `${formatMoney(report.averageFullCents)} average full month` : undefined} />
        <StatCard label="Best full month" value={report.best ? formatMoney(earned(report.best)) : "—"} detail={report.best ? monthLabel(report.best.month) : "Needs a finished month"} />
      </div>

      {report.months.length === 0 ? (
        <p className="mt-8 text-sm text-gray-600">
          Nothing to total yet. YouTube only reports monthly earnings for channels in the Partner Program, and a new month can show $0 for about two days.
          {report.manualLifetimeCents ? ` ${formatMoney(report.manualLifetimeCents)} was entered by hand, which has no month, so it is listed below instead of inside a month.` : ""}
        </p>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="liquid-glass-card p-5">
            <h2 className="text-lg font-bold text-gray-900">By month</h2>
            <ul className="mt-4 space-y-2">
              {report.months.map((item) => {
                const amount = earned(item);
                const width = Math.max(2, Math.round((Math.abs(amount) / peak) * 100));
                const active = item.month === month?.month;
                return (
                  <li key={item.month}>
                    <button type="button" onClick={() => setSelected(item.month)} className={`w-full rounded-md px-2 py-1.5 text-left ${active ? "bg-gray-100" : "hover:bg-gray-50"}`}>
                      <span className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-semibold text-gray-900">{monthLabel(item.month, item.partial)}</span>
                        <span className={amount < 0 ? "font-bold text-red-700" : "font-bold text-gray-900"}>{formatMoney(amount)}</span>
                      </span>
                      <span className="mt-1 block h-1.5 rounded-full bg-gray-100">
                        <span className={`block h-1.5 rounded-full ${amount < 0 ? "bg-red-400" : "bg-gray-900"}`} style={{ width: `${width}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          {month ? <MonthDetail month={month} oversee={oversee} /> : null}
        </div>
      )}

      <Notes reportManual={report.manualLifetimeCents} oversee={oversee} hasGap={report.months.some((item) => item.gapCents)} />
    </div>
  );
};

function MonthDetail({ month, oversee }: { month: MonthReport; oversee: boolean }) {
  const change = month.channelCents !== null && month.trackedCents !== month.channelCents;
  return (
    <section className="liquid-glass-card p-5">
      <h2 className="text-lg font-bold text-gray-900">{monthLabel(month.month, month.partial)}</h2>
      {month.partial ? <p className="mt-1 text-sm text-gray-600">This month is still open, and the last two days usually are not in yet.</p> : null}
      {oversee && month.views !== null ? (
        <p className="mt-2 text-sm text-gray-600">
          {formatViews(month.views)} views
          {month.views > 0 ? ` · ${formatMoney(Math.round(((month.channelCents ?? 0) / month.views) * 1000))} per 1,000 views` : ""}
        </p>
      ) : null}
      <ul className="mt-4 space-y-2 text-sm">
        {month.editors.map((editor) => (
          <li key={editor.id} className="flex justify-between gap-3">
            <span className="text-gray-700">
              {editor.name} <span className="text-gray-400">· {plural(editor.videos, "short")}</span>
            </span>
            <span className="font-semibold text-gray-900">{formatMoney(editor.cents)}</span>
          </li>
        ))}
        {month.unclaimedCents ? (
          <li className="flex justify-between gap-3">
            <span className="text-gray-700">Unclaimed · {plural(month.unclaimedVideos, "short")}</span>
            <span className="font-semibold text-gray-900">{formatMoney(month.unclaimedCents)}</span>
          </li>
        ) : null}
        {oversee && month.gapCents ? (
          <li className="flex justify-between gap-3">
            <span className="text-gray-700">{Math.abs(month.gapCents) < 50 ? "Rounding" : month.gapCents > 0 ? "Not in this log" : "More in the log than YouTube reports"}</span>
            <span className="font-semibold text-gray-900">{formatMoney(month.gapCents)}</span>
          </li>
        ) : null}
      </ul>
      {month.manualPostedCents ? (
        <p className="mt-4 text-sm text-gray-600">
          {formatMoney(month.manualPostedCents)} was typed in by hand on shorts posted this month. That is not money earned during the month, so it is not in the total above.
        </p>
      ) : null}
      {change && oversee ? <p className="mt-2 text-xs text-gray-500">YouTube's channel total and the shorts in this log differ by {formatMoney(month.gapCents ?? 0)}.</p> : null}
      {month.shorts.length ? (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Shorts that earned</p>
          <ul className="mt-2 space-y-1 text-sm">
            {month.shorts.slice(0, 8).map((video) => (
              <li key={video.id} className="flex justify-between gap-3">
                <span className="truncate text-gray-700">
                  {video.title} <span className="text-gray-400">· {video.editorName}</span>
                </span>
                <span className="shrink-0 font-semibold text-gray-900">{formatMoney(video.cents)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Notes({ reportManual, oversee, hasGap }: { reportManual: number; oversee: boolean; hasGap: boolean }) {
  const notes = [
    "YouTube revises a month for about two days, and again after month-end, so a finished month can still change.",
    "Assigning or claiming a short moves all of its past months to that editor. Earnings are not split by who owned it at the time.",
    reportManual ? `${formatMoney(reportManual)} entered by hand has no month, so it is kept out of the monthly totals.` : "",
    oversee && hasGap ? "Not in this log is channel money from videos the sync has not imported, such as anything older than the latest 500 or longer than 3 minutes." : "",
    "A negative month is a YouTube adjustment, not a bug.",
  ].filter(Boolean);
  return (
    <ul className="mt-6 space-y-1 text-xs text-gray-500">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

export default Money;
