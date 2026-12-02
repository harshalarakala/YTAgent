import React, { useMemo, useRef, useState } from "react";
import { canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { formatDateTime, formatMoney, formatViews, plural } from "../lib/format";
import {
  buildMoney,
  earnedFor,
  formatMonthChange,
  lifetimeFor,
  moneyCsv,
  monthDelta,
  monthLabel,
  MonthReport,
  pacificMonth,
  sampleFinance,
  scopedTotals,
  shortsFor,
  yearTotals,
  YearLine,
} from "../lib/money";
import { editorLabel, editorRoster } from "../lib/stats";
import { EditorComparison } from "./money/EditorComparison";
import { LifetimeShorts } from "./money/LifetimeShorts";
import { MoneyFreshness } from "./money/MoneyFreshness";
import { RevenueBreakdown } from "./money/RevenueBreakdown";
import { GlassButton, PageIntro, StatCard, Tabs } from "./ui";

const Money: React.FC = () => {
  const { config, videos, role, channelFinance, sampleData, youtubeStatus } = useDashboard();
  const oversee = canOversee(role);
  const finance = sampleData ? sampleFinance(videos) : channelFinance;
  const roster = useMemo(() => editorRoster(config.editors, videos), [config.editors, videos]);
  const report = useMemo(() => buildMoney(videos, oversee ? finance : null, roster), [finance, oversee, roster, videos]);
  const [selected, setSelected] = useState<string | null>(null);
  const [editorFilter, setEditorFilter] = useState("all");
  const scope =
    oversee && (editorFilter === "all" || editorFilter === "unclaimed" || editorFilter === "untracked" || roster.some((editor) => editor.id === editorFilter))
      ? editorFilter
      : "all";
  const monthList = useRef<HTMLUListElement>(null);
  const month = report.months.find((item) => item.month === selected) ?? report.months[0] ?? null;
  const totals = useMemo(() => scopedTotals(report, scope), [report, scope]);
  const lifetime = lifetimeFor(videos, scope);
  const amountOf = (item: MonthReport) => earnedFor(item, scope);
  const peak = Math.max(1, ...report.months.map((item) => Math.abs(amountOf(item))));
  const year = pacificMonth()?.slice(0, 4) ?? "";
  const yearLines = useMemo(() => linesForYear(report, year, scope, oversee, roster, config.editors), [config.editors, oversee, report, roster, scope, year]);

  const download = () => {
    const file = new Blob([moneyCsv(report, lifetimeFor(videos, "all"))], { type: "text/csv" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${config.channel.name.replace(/\s+/g, "-").toLowerCase()}-money.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const onMonthKey = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = report.months.findIndex((item) => item.month === month?.month);
    if (index < 0) return;
    // The list is newest first, so left steps toward the older month.
    const next = report.months[index + (event.key === "ArrowLeft" ? 1 : -1)];
    if (!next) return;
    setSelected(next.month);
    const button = monthList.current?.querySelector<HTMLButtonElement>(`[data-month="${next.month}"]`);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest" });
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
          {finance?.available && finance.updatedAt ? `YouTube figures as of ${formatDateTime(finance.updatedAt)}.` : "Monthly figures arrive on the next sync."}
        </p>
        <GlassButton onClick={download} disabled={!report.months.length}>
          Download CSV
        </GlassButton>
      </div>

      {oversee ? (
        <Tabs
          value={scope}
          onChange={setEditorFilter}
          items={[
            { id: "all", label: "All" },
            ...roster.map((editor) => ({ id: editor.id, label: editorLabel(editor, config.editors) })),
            { id: "unclaimed", label: "Unclaimed" },
            { id: "untracked", label: "Untracked" },
          ]}
        />
      ) : null}

      <div className="mb-4">
        <StatCard label="Total earned" value={formatMoney(lifetime)} detail={totalEarnedDetail(lifetime, totals.allTimeCents, scope)} />
      </div>

      <h2 className="text-lg font-bold text-gray-900">Monthly YouTube figures</h2>
      <p className="mt-1 text-sm text-gray-600">Each card is a total from YouTube's monthly reports.</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={report.thisMonth?.partial ? "This month so far on YouTube" : "This month on YouTube"}
          value={formatMoney(totals.thisMonthCents)}
          detail="YouTube monthly figure"
        />
        <StatCard
          label="Last full month on YouTube"
          value={formatMoney(totals.lastFullCents)}
          detail={report.lastFullMonth ? monthLabel(report.lastFullMonth.month) : "No finished YouTube month yet"}
        />
        <StatCard
          label="All time in months"
          value={formatMoney(totals.allTimeCents)}
          detail={
            totals.averageFullCents !== null
              ? `YouTube months added together · ${formatMoney(totals.averageFullCents)} average full month`
              : "YouTube months added together"
          }
        />
        <StatCard
          label="Best full month on YouTube"
          value={totals.best ? formatMoney(earnedFor(totals.best, scope)) : "—"}
          detail={totals.best ? monthLabel(totals.best.month) : "Needs a finished YouTube month"}
        />
      </div>

      {report.months.length === 0 ? (
        <p className="mt-8 text-sm text-gray-600">
          The monthly report is saved on the next sync. YouTube needs the Partner Program before it sends monthly earnings.
          {report.manualLifetimeCents ? ` ${formatMoney(report.manualLifetimeCents)} was entered by hand and has no month, so it stays in Total earned.` : ""}
        </p>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="liquid-glass-card p-5">
            <h2 className="text-lg font-bold text-gray-900">By month</h2>
            <ul
              ref={monthList}
              tabIndex={0}
              aria-label="Months"
              onKeyDown={onMonthKey}
              className="mt-4 space-y-2 rounded-md outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
            >
              {report.months.map((item) => {
                const amount = amountOf(item);
                const width = Math.max(2, Math.round((Math.abs(amount) / peak) * 100));
                const active = item.month === month?.month;
                const delta = monthDelta(report.months, item, scope);
                return (
                  <li key={item.month}>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-month={item.month}
                      aria-current={active ? "true" : undefined}
                      onClick={() => setSelected(item.month)}
                      className={`w-full rounded-md px-2 py-1.5 text-left ${active ? "bg-gray-100" : "hover:bg-gray-50"}`}
                    >
                      <span className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-semibold text-gray-900">{monthLabel(item.month, item.partial)}</span>
                        <span className={amount < 0 ? "font-bold text-red-700" : "font-bold text-gray-900"}>{formatMoney(amount)}</span>
                      </span>
                      {delta ? (
                        <span className={`mt-0.5 block text-xs ${delta.cents < 0 ? "text-red-700" : "text-gray-500"}`}>{formatMonthChange(delta)}</span>
                      ) : null}
                      <span className="mt-1 block h-1.5 rounded-full bg-gray-100">
                        <span className={`block h-1.5 rounded-full ${amount < 0 ? "bg-red-400" : "bg-gray-900"}`} style={{ width: `${width}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          {month ? <MonthDetail month={month} oversee={oversee} shorts={shortsFor(month, scope)} year={year} yearLines={yearLines} /> : null}
        </div>
      )}

      <MoneyFreshness status={youtubeStatus} finance={finance} lifetimeCents={lifetime} monthlyCents={totals.allTimeCents} />
      <RevenueBreakdown videos={videos} scope={scope} monthlyCents={totals.allTimeCents} />
      <EditorComparison videos={videos} report={report} roster={roster} oversee={oversee} />
      <LifetimeShorts videos={videos} scope={scope} />
      <Notes reportManual={report.manualLifetimeCents} oversee={oversee} hasGap={report.months.some((item) => item.gapCents)} />
    </div>
  );
};

function totalEarnedDetail(lifetime: number, monthlyCents: number, scope: string): string {
  const notInAMonth = lifetime - monthlyCents;
  if (notInAMonth > 0) return `${formatMoney(notInAMonth)} is not in a month yet.`;
  if (notInAMonth < 0) {
    return `YouTube's months add up to ${formatMoney(monthlyCents)}. That is ${formatMoney(-notInAMonth)} above Total earned.`;
  }
  return scope === "all" ? "Same total as the main page. It adds up every short." : "This adds up every short in this view.";
}

function linesForYear(
  report: ReturnType<typeof buildMoney>,
  year: string,
  scope: string,
  oversee: boolean,
  roster: ReturnType<typeof editorRoster>,
  configured: Parameters<typeof editorLabel>[1]
): YearLine[] {
  const totals = yearTotals(report, year);
  const nameOf = (id: string, fallback: string) => {
    const person = roster.find((editor) => editor.id === id);
    return person ? editorLabel(person, configured) : fallback;
  };
  if (scope === "unclaimed") return [{ id: "unclaimed", name: "Unclaimed", cents: totals.unclaimedCents }];
  if (scope === "untracked") return [{ id: "untracked", name: "Untracked", cents: totals.untrackedCents }];
  if (scope !== "all") {
    const found = totals.editors.find((editor) => editor.id === scope);
    return [{ id: scope, name: nameOf(scope, found?.name ?? "Editor"), cents: found?.cents ?? 0 }];
  }
  const seen = new Set<string>();
  const lines: YearLine[] = [];
  const add = (id: string, name: string, cents: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    lines.push({ id, name, cents });
  };
  if (oversee) {
    for (const editor of roster) {
      const found = totals.editors.find((line) => line.id === editor.id);
      add(editor.id, editorLabel(editor, configured), found?.cents ?? 0);
    }
  }
  for (const editor of totals.editors) add(editor.id, nameOf(editor.id, editor.name), editor.cents);
  lines.sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
  if (totals.unclaimedCents) lines.push({ id: "unclaimed", name: "Unclaimed", cents: totals.unclaimedCents });
  if (totals.untrackedCents) lines.push({ id: "untracked", name: "Untracked", cents: totals.untrackedCents });
  return lines;
}

function MonthDetail({
  month,
  oversee,
  shorts,
  year,
  yearLines,
}: {
  month: MonthReport;
  oversee: boolean;
  shorts: MonthReport["shorts"];
  year: string;
  yearLines: YearLine[];
}) {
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
        {month.untrackedCents ? (
          <li className="flex justify-between gap-3">
            <span className="text-gray-700">Untracked · {plural(month.untrackedVideos, "short")}</span>
            <span className="font-semibold text-gray-900">{formatMoney(month.untrackedCents)}</span>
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
      {shorts.length ? (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Shorts that earned</p>
          <ul className="mt-2 space-y-1 text-sm">
            {shorts.slice(0, 8).map((video) => (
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
      {yearLines.length ? (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{year ? `${year} to date` : "This year"}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {yearLines.map((line) => (
              <li key={line.id} className="flex justify-between gap-3">
                <span className="text-gray-700">{line.name}</span>
                <span className="font-semibold text-gray-900">{formatMoney(line.cents)}</span>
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
