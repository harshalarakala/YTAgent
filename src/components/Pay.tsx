import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { activePeople, canOversee } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { useAsyncAction } from "../lib/actions";
import { centsToDollarInput, formatMoney, formatViews, parseMoneyInput, plural } from "../lib/format";
import { monthLabel } from "../lib/money";
import {
  balanceFor,
  easternDateInputToIso,
  easternMonth,
  easternMonthNow,
  easternTodayInput,
  formatEasternDate,
  isPayLocked,
  ledgerLines,
  PAY_METHODS,
  parseSignedMoneyInput,
  payCsv,
  payMethodLabel,
  unlockedPosts,
} from "../lib/pay";
import { sampleRateCents } from "../lib/sampleData";
import { editorRoster } from "../lib/stats";
import { deleteAdjustment, deletePayment, lockEditorPay, recordAdjustment, recordPayment, setShortPay } from "../services/dashboardService";
import { AdjustmentRecord, PaymentRecord, PayMethod, Person, VideoRecord } from "../types";
import { EmptyState, Field, GlassButton, PageIntro, StatCard } from "./ui";

const Pay: React.FC = () => {
  const { config, videos, payments, adjustments, role, currentEditor, sampleData } = useDashboard();
  const oversee = canOversee(role);
  const active = oversee ? activePeople(config.editors) : currentEditor ? [currentEditor] : [];
  const former = useMemo(() => {
    if (!oversee) return [];
    return editorRoster(config.editors, [...videos.filter(isPayLocked), ...payments, ...adjustments]).filter((editor) => !editor.active);
  }, [adjustments, config.editors, oversee, payments, videos]);
  const names = useMemo(() => {
    const roster = editorRoster(config.editors, [...videos, ...payments, ...adjustments]);
    return new Map(roster.map((editor) => [editor.id, editor.name]));
  }, [adjustments, config.editors, payments, videos]);
  const lines = useMemo(
    () => ledgerLines(videos, adjustments, payments).map((line) => ({ ...line, editor: names.get(line.editorId) ?? line.editor })),
    [adjustments, names, payments, videos]
  );

  const download = () => {
    const file = new Blob([payCsv(lines)], { type: "text/csv" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${config.channel.name.replace(/\s+/g, "-").toLowerCase()}-pay.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageIntro
        title="Pay"
        body={
          oversee
            ? "A rate per posted short, what each editor has earned, and what has been paid. Owed is earned minus paid."
            : "What your posted shorts have earned, what has been paid, and what is still owed."
        }
      />
      <div className="mb-6 flex justify-end">
        <GlassButton onClick={download} disabled={!lines.length}>
          Download CSV
        </GlassButton>
      </div>
      {active.length === 0 && former.length === 0 ? (
        <EmptyState>{oversee ? "Add an editor in Settings to track pay." : "Your editor profile isn't available yet."}</EmptyState>
      ) : (
        <div className="space-y-4">
          {active.map((editor) => (
            <EditorPayCard key={editor.id} editor={editor} label="Editor" sampleData={sampleData} />
          ))}
        </div>
      )}
      {former.length ? (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm font-semibold text-gray-700">Former editors ({former.length})</summary>
          <div className="mt-4 space-y-4">
            {former.map((editor) => (
              <EditorPayCard key={editor.id} editor={editor} label="Former editor" sampleData={sampleData} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
};

function EditorPayCard({ editor, label, sampleData }: { editor: Person; label: string; sampleData: boolean }) {
  const { config, videos, payments, adjustments, role } = useDashboard();
  const { busy, run } = useAsyncAction();
  const mine = useMemo(() => videos.filter((video) => video.editorId === editor.id), [editor.id, videos]);
  const minePayments = useMemo(() => payments.filter((item) => item.editorId === editor.id), [editor.id, payments]);
  const mineAdjustments = useMemo(() => adjustments.filter((item) => item.editorId === editor.id), [adjustments, editor.id]);
  const balance = useMemo(() => balanceFor(editor.id, mine, mineAdjustments, minePayments), [editor.id, mine, mineAdjustments, minePayments]);
  const unlocked = useMemo(() => unlockedPosts(editor.id, mine), [editor.id, mine]);
  const rateCents = sampleData ? (sampleRateCents(editor.id, config.editors) ?? editor.pay?.perShortCents ?? 0) : (editor.pay?.perShortCents ?? 0);
  const months = useMemo(() => monthsFor(mine, mineAdjustments, minePayments), [mine, mineAdjustments, minePayments]);
  const [selected, setSelected] = useState<string | null>(null);
  const month = selected && months.includes(selected) ? selected : months[0] ?? "";
  const monthShorts = mine
    .filter((video) => isPayLocked(video) && easternMonth(video.uploadDate) === month)
    .sort((a, b) => (b.uploadDate ?? "").localeCompare(a.uploadDate ?? ""));
  const undated = mine.filter((video) => isPayLocked(video) && !video.uploadDate);
  const monthAdjustments = mineAdjustments.filter((item) => easternMonth(item.createdAt) === month);
  const monthPayments = minePayments.filter((item) => easternMonth(item.paidAt) === month);
  const monthEmpty = !monthShorts.length && !monthAdjustments.length && !monthPayments.length;

  const lock = () => {
    run(
      "lock",
      () => lockEditorPay(editor.id, mine, rateCents),
      (count) => (count ? `Locked ${formatMoney(rateCents)} on ${plural(count, "short")}` : "No shorts needed a rate."),
      "Could not lock the rate"
    );
  };

  return (
    <article className="liquid-glass-card p-5 sm:p-6">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <h2 className="mt-1 text-2xl font-extrabold text-gray-900">{editor.name}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Rate" value={formatMoney(rateCents)} detail={rateCents ? "Per short" : "Not set"} />
        <StatCard label="Posted shorts" value={formatViews(balance.postedCount)} detail="Counting toward owed" />
        <StatCard label="Earned" value={formatMoney(balance.earnedCents)} detail="Locked shorts plus adjustments" />
        <StatCard label="Paid" value={formatMoney(balance.paidCents)} />
        <StatCard label="Owed" value={formatMoney(balance.owedCents)} detail="Earned minus paid" />
      </div>
      {unlocked.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-gray-700">{unlockedLabel(unlocked.length)}</p>
          {role === "owner" ? (
            <GlassButton onClick={lock} disabled={busy !== null}>
              {busy === "lock" ? "Locking" : "Lock current rate"}
            </GlassButton>
          ) : null}
        </div>
      ) : null}
      {role === "owner" && unlocked.length > 0 ? (
        <p className="mt-2 text-xs text-gray-500">Locks {formatMoney(rateCents)} on each posted short that does not have a rate yet.</p>
      ) : null}

      <div className="mt-6 max-w-xs">
        <Field label="Eastern Time, when it was posted">
          <select className="field-input" value={month} onChange={(event) => setSelected(event.target.value)}>
            {months.map((item) => (
              <option key={item} value={item}>
                {monthLabel(item)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {monthEmpty ? <div className="mt-4"><EmptyState>Nothing in this month.</EmptyState></div> : null}
      {monthShorts.length ? (
        <LedgerSection title="Posted shorts">
          {monthShorts.map((video) => (
            <ShortRow key={video.id} video={video} />
          ))}
        </LedgerSection>
      ) : null}
      {undated.length ? (
        <LedgerSection title="No post date">
          {undated.map((video) => (
            <ShortRow key={video.id} video={video} />
          ))}
        </LedgerSection>
      ) : null}
      {monthAdjustments.length ? (
        <LedgerSection title="Adjustments">
          {monthAdjustments.map((item) => (
            <AdjustmentRow key={item.id} item={item} />
          ))}
        </LedgerSection>
      ) : null}
      {monthPayments.length ? (
        <LedgerSection title="Payments">
          {monthPayments.map((item) => (
            <PaymentRow key={item.id} item={item} />
          ))}
        </LedgerSection>
      ) : null}

      {role === "owner" ? <OwnerForms editor={editor} /> : null}
    </article>
  );
}

function monthsFor(videos: VideoRecord[], adjustments: AdjustmentRecord[], payments: PaymentRecord[]): string[] {
  const found = new Set<string>();
  const now = easternMonthNow();
  if (now) found.add(now);
  for (const video of videos) {
    if (!isPayLocked(video)) continue;
    const month = easternMonth(video.uploadDate);
    if (month) found.add(month);
  }
  for (const item of adjustments) {
    const month = easternMonth(item.createdAt);
    if (month) found.add(month);
  }
  for (const item of payments) {
    const month = easternMonth(item.paidAt);
    if (month) found.add(month);
  }
  return Array.from(found).sort().reverse();
}

function unlockedLabel(count: number): string {
  return count === 1 ? "1 posted short has no rate locked" : `${formatViews(count)} posted shorts have no rate locked`;
}

function LedgerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="text-sm font-bold text-gray-900">{title}</h3>
      <ul className="mt-2 divide-y divide-gray-200">{children}</ul>
    </section>
  );
}

function ShortRow({ video }: { video: VideoRecord }) {
  const { role } = useDashboard();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-semibold text-gray-900">{video.title}</p>
        <p className="text-xs text-gray-500">{video.uploadDate ? formatEasternDate(video.uploadDate) : "No post date"}</p>
      </div>
      {role === "owner" ? <ShortRateEditor video={video} /> : <p className="font-bold text-gray-900">{formatMoney(video.editorPayCents ?? 0)}</p>}
    </li>
  );
}

function ShortRateEditor({ video }: { video: VideoRecord }) {
  const [value, setValue] = useState(centsToDollarInput(video.editorPayCents ?? 0));
  const { busy, run } = useAsyncAction();
  useEffect(() => {
    setValue(centsToDollarInput(video.editorPayCents ?? 0));
  }, [video.editorPayCents, video.id]);

  const save = () => {
    if (!value.trim()) {
      toast.error("Enter a dollar amount like 5.00");
      return;
    }
    const cents = parseMoneyInput(value);
    if (cents == null) {
      toast.error("Enter a dollar amount like 5.00");
      return;
    }
    if (cents === (video.editorPayCents ?? 0)) return;
    run("save", () => setShortPay(video.id, cents), "Rate saved", "Could not save this rate");
  };

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <input
        className="field-input w-28"
        inputMode="decimal"
        aria-label={`Rate for ${video.title}`}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <GlassButton tone="primary" type="submit" disabled={busy !== null}>
        {busy === "save" ? "Saving" : "Save"}
      </GlassButton>
    </form>
  );
}

function AdjustmentRow({ item }: { item: AdjustmentRecord }) {
  const { role } = useDashboard();
  const { busy, run } = useAsyncAction();
  const remove = () => {
    if (!window.confirm(`Delete this ${formatMoney(item.amountCents)} adjustment?`)) return;
    run("delete", () => deleteAdjustment(item.id), "Adjustment removed", "Could not remove the adjustment");
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-semibold text-gray-900">{item.note}</p>
        <p className="text-xs text-gray-500">{formatEasternDate(item.createdAt)}</p>
      </div>
      <div className="flex items-center gap-3">
        <p className="font-bold text-gray-900">{formatMoney(item.amountCents)}</p>
        {role === "owner" ? (
          <GlassButton tone="danger" onClick={remove} disabled={busy !== null}>
            {busy === "delete" ? "Removing" : "Delete"}
          </GlassButton>
        ) : null}
      </div>
    </li>
  );
}

function PaymentRow({ item }: { item: PaymentRecord }) {
  const { role } = useDashboard();
  const { busy, run } = useAsyncAction();
  const remove = () => {
    if (!window.confirm(`Delete this ${formatMoney(item.amountCents)} payment?`)) return;
    run("delete", () => deletePayment(item.id), "Payment removed", "Could not remove the payment");
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-semibold text-gray-900">
          {payMethodLabel(item.method)}
          {item.note ? ` · ${item.note}` : ""}
        </p>
        <p className="text-xs text-gray-500">{formatEasternDate(item.paidAt)}</p>
      </div>
      <div className="flex items-center gap-3">
        <p className="font-bold text-gray-900">{formatMoney(item.amountCents)}</p>
        {role === "owner" ? (
          <GlassButton tone="danger" onClick={remove} disabled={busy !== null}>
            {busy === "delete" ? "Removing" : "Delete"}
          </GlassButton>
        ) : null}
      </div>
    </li>
  );
}

function OwnerForms({ editor }: { editor: Person }) {
  const { busy, run } = useAsyncAction();
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(easternTodayInput);
  const [method, setMethod] = useState<PayMethod>("paypal");
  const [paymentNote, setPaymentNote] = useState("");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentNote, setAdjustmentNote] = useState("");

  const savePayment = async () => {
    const amountCents = parseMoneyInput(paymentAmount);
    if (amountCents == null || amountCents <= 0) {
      toast.error("Enter a payment greater than $0.");
      return;
    }
    const paidAt = easternDateInputToIso(paymentDate);
    if (!paidAt) {
      toast.error("Pick the day it was paid.");
      return;
    }
    const saved = await run(
      "payment",
      () => recordPayment({ editor, amountCents, paidAt, method, note: paymentNote }),
      "Payment recorded",
      "Could not record the payment"
    );
    if (saved) {
      setPaymentAmount("");
      setPaymentNote("");
    }
  };

  const saveAdjustment = async () => {
    const amountCents = parseSignedMoneyInput(adjustmentAmount);
    if (amountCents == null || amountCents === 0) {
      toast.error("Enter an adjustment other than $0. Use a minus for money taken off.");
      return;
    }
    if (!adjustmentNote.trim()) {
      toast.error("An adjustment needs a note.");
      return;
    }
    const saved = await run(
      "adjustment",
      () => recordAdjustment({ editor, amountCents, note: adjustmentNote }),
      "Adjustment added",
      "Could not add the adjustment"
    );
    if (saved) {
      setAdjustmentAmount("");
      setAdjustmentNote("");
    }
  };

  return (
    <div className="mt-6 grid gap-4 border-t border-gray-200 pt-6 lg:grid-cols-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void savePayment();
        }}
      >
        <h3 className="text-sm font-bold text-gray-900">Record payment</h3>
        <div className="mt-3 space-y-3">
          <Field label="Amount">
            <input className="field-input" inputMode="decimal" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder="10.00" />
          </Field>
          <Field label="Paid on">
            <input className="field-input" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
          </Field>
          <Field label="Method">
            <select className="field-input" value={method} onChange={(event) => setMethod(event.target.value as PayMethod)}>
              {PAY_METHODS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Note">
            <input className="field-input" value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} />
          </Field>
          <GlassButton tone="primary" type="submit" disabled={busy !== null}>
            {busy === "payment" ? "Saving" : "Record payment"}
          </GlassButton>
        </div>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void saveAdjustment();
        }}
      >
        <h3 className="text-sm font-bold text-gray-900">Add adjustment</h3>
        <div className="mt-3 space-y-3">
          <Field label="Amount">
            <input
              className="field-input"
              inputMode="decimal"
              value={adjustmentAmount}
              onChange={(event) => setAdjustmentAmount(event.target.value)}
              placeholder="-2.00 or 2.00"
            />
          </Field>
          <Field label="Note">
            <input className="field-input" value={adjustmentNote} onChange={(event) => setAdjustmentNote(event.target.value)} />
          </Field>
          <GlassButton tone="primary" type="submit" disabled={busy !== null}>
            {busy === "adjustment" ? "Saving" : "Add adjustment"}
          </GlassButton>
        </div>
      </form>
    </div>
  );
}

export default Pay;
