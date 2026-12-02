import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { activePeople, OWNER_EMAIL } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { useAsyncAction } from "../lib/actions";
import { centsToDollarInput, parseMoneyInput, plural } from "../lib/format";
import { ChannelConfig, DashboardConfig, Person } from "../types";
import { Field, GlassButton, PageIntro, Panel } from "./ui";
import YouTubeConnection from "./YouTubeConnection";

type PeopleKind = "editors" | "managementPartners";

const Settings: React.FC = () => {
  const { config, saveConfig, testingTools, setTestingTools } = useDashboard();
  const [draft, setDraft] = useState<DashboardConfig>(config);
  const [rates, setRates] = useState<Record<string, string>>(() => rateInputs(config));
  const { busy, run } = useAsyncAction();

  useEffect(() => {
    setDraft(config);
    setRates(rateInputs(config));
  }, [config]);

  const updatePerson = (kind: PeopleKind, id: string, patch: Partial<Person>) => {
    setDraft((current) => ({
      ...current,
      [kind]: current[kind].map((person) => (person.id === id ? { ...person, ...patch } : person)),
    }));
  };

  const setChannel = (patch: Partial<ChannelConfig>) => {
    setDraft((current) => ({ ...current, channel: { ...current.channel, ...patch } }));
  };

  const addPerson = (kind: PeopleKind) => {
    const label = kind === "editors" ? "editor" : "management partner";
    const id = crypto.randomUUID();
    if (kind === "editors") setRates((current) => ({ ...current, [id]: "0.00" }));
    setDraft((current) => ({
      ...current,
      [kind]: [...current[kind], { id, name: `New ${label}`, email: "", active: true, ...(kind === "editors" ? { pay: { perShortCents: 0 } } : {}) }],
    }));
  };

  const removePerson = (kind: PeopleKind, id: string) => {
    const person = draft[kind].find((item) => item.id === id);
    if (person && !window.confirm(`Remove ${person.name}? They lose access once you save. Their shorts stay in the video log.`)) return;
    setDraft((current) => ({
      ...current,
      [kind]: current[kind].filter((person) => person.id !== id),
    }));
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = peopleProblem(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    const editors: Person[] = [];
    for (const editor of draft.editors) {
      const cents = parseMoneyInput(rates[editor.id] ?? "");
      if (cents == null) {
        toast.error(`${editor.name}: per short must be a dollar amount like 5.00`);
        return;
      }
      editors.push({ ...editor, pay: { perShortCents: cents } });
    }
    run(
      "save",
      () =>
        saveConfig({
          ...draft,
          editors,
          cadence: {
            shortsPerEditorPerDay: Math.max(0, Math.round(Number(draft.cadence.shortsPerEditorPerDay) || 0)),
          },
        }),
      "Dashboard settings saved",
      "Could not save settings"
    );
  };

  const activeEditors = activePeople(draft.editors).length;
  const activePartners = activePeople(draft.managementPartners).length;
  const perDay = Number(draft.cadence.shortsPerEditorPerDay) || 0;

  return (
    <form onSubmit={save}>
      <PageIntro title="Settings" body="Who has access, the channel, and the daily pace. Changes apply once you save." />

      <div className="mb-4">
        <YouTubeConnection />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Channel">
          <div className="space-y-3">
            <Field label="Name">
              <input className="field-input" value={draft.channel.name} onChange={(event) => setChannel({ name: event.target.value })} />
            </Field>
            <Field label="Channel id">
              <input className="field-input" value={draft.channel.channelId} onChange={(event) => setChannel({ channelId: event.target.value })} />
            </Field>
            <Field label="Channel URL">
              <input className="field-input" value={draft.channel.url} onChange={(event) => setChannel({ url: event.target.value })} />
            </Field>
          </div>
        </Panel>

        <Panel title="Pace">
          <Field label="Shorts per editor per day">
            <input
              className="field-input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={draft.cadence.shortsPerEditorPerDay}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  cadence: { shortsPerEditorPerDay: Math.max(0, Math.floor(Number(event.target.value) || 0)) },
                })
              }
            />
          </Field>
          <p className="mt-1 text-xs text-gray-500">A whole number, like 1.</p>
          <p className="mt-3 text-sm text-gray-600">
            {plural(activeEditors, "active editor")} × {perDay} = {plural(activeEditors * perDay, "short")} a day.
          </p>
        </Panel>
      </div>

      <PeopleEditor
        title={`Editors (${activeEditors} active)`}
        description="Each editor gets their own queue. They see their inspiration links and submit final cuts. Per short is dollars, saved with these settings. 0 means not set, and changing it does not rewrite shorts that are already locked."
        people={draft.editors}
        rateFor={(id) => rates[id] ?? ""}
        onRate={(id, value) => setRates((current) => ({ ...current, [id]: value }))}
        onAdd={() => addPerson("editors")}
        onChange={(id, patch) => updatePerson("editors", id, patch)}
        onRemove={(id) => removePerson("editors", id)}
      />
      <PeopleEditor
        title={`Management partners (${activePartners} active)`}
        description="Sees every queue, video, and payment. Can open and review cuts. Cannot post, edit money, or change settings."
        people={draft.managementPartners}
        onAdd={() => addPerson("managementPartners")}
        onChange={(id, patch) => updatePerson("managementPartners", id, patch)}
        onRemove={(id) => removePerson("managementPartners", id)}
      />

      <div className="mt-4">
        <GlassButton tone="primary" type="submit" disabled={busy !== null}>
          {busy ? "Saving" : "Save settings"}
        </GlassButton>
      </div>

      <section className="mt-10 border-t border-gray-200 pt-6">
        <h2 className="text-lg font-bold text-gray-900">Testing mode</h2>
        <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-gray-700">
          <input type="checkbox" checked={testingTools} onChange={(event) => setTestingTools(event.target.checked)} />
          Show testing tools
        </label>
        <p className="mt-1 text-sm text-gray-600">
          View the dashboard as an editor or the management partner, and turn on read-only sample data. Applies to this device only, no save needed.
        </p>
      </section>
    </form>
  );
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function peopleProblem(config: DashboardConfig): string | null {
  const seen = new Map<string, string>();
  const everyone = [...config.editors, ...config.managementPartners];
  for (const person of everyone) {
    const email = person.email.trim().toLowerCase();
    if (!email) continue;
    if (!EMAIL.test(email)) return `${person.name}'s email doesn't look right: ${person.email}`;
    if (email === OWNER_EMAIL) return `${person.email} is the owner account. Use a different email for ${person.name}.`;
    const other = seen.get(email);
    if (other) return `${other} and ${person.name} share ${email}. Each person needs their own Google email.`;
    seen.set(email, person.name);
  }
  return null;
}

function rateInputs(config: DashboardConfig): Record<string, string> {
  return Object.fromEntries(config.editors.map((editor) => [editor.id, centsToDollarInput(editor.pay?.perShortCents ?? 0)]));
}

function PeopleEditor({
  title,
  description,
  people,
  rateFor,
  onRate,
  onAdd,
  onChange,
  onRemove,
}: {
  title: string;
  description: string;
  people: Person[];
  rateFor?: (id: string) => string;
  onRate?: (id: string, value: string) => void;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Person>) => void;
  onRemove: (id: string) => void;
}) {
  const columns = onRate ? "md:grid-cols-[1fr_1.4fr_8rem_auto_auto]" : "md:grid-cols-[1fr_1.4fr_auto_auto]";
  return (
    <section className="liquid-glass-card mt-4 p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <p className="mt-1 text-sm text-gray-600">{description}</p>
        </div>
        <GlassButton onClick={onAdd}>Add</GlassButton>
      </div>
      <div className="space-y-3">
        {people.map((person) => (
          <div key={person.id} className={`grid items-center gap-2 rounded-lg border border-gray-200 p-3 ${columns}`}>
            <input
              className="field-input"
              aria-label="Name"
              value={person.name}
              onChange={(event) => onChange(person.id, { name: event.target.value })}
            />
            <input
              className="field-input"
              type="email"
              aria-label="Google account email"
              placeholder="Google account email"
              value={person.email}
              onChange={(event) => onChange(person.id, { email: event.target.value })}
            />
            {onRate ? (
              <label className="block text-xs font-semibold text-gray-500">
                Per short
                <input
                  className="field-input mt-1"
                  inputMode="decimal"
                  aria-label={`Per short for ${person.name}`}
                  value={rateFor?.(person.id) ?? ""}
                  onChange={(event) => onRate(person.id, event.target.value)}
                />
              </label>
            ) : null}
            <div className="flex items-center justify-between gap-3 md:contents">
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <input type="checkbox" checked={person.active} onChange={(event) => onChange(person.id, { active: event.target.checked })} />
                Active
              </label>
              <GlassButton tone="danger" onClick={() => onRemove(person.id)}>
                Remove
              </GlassButton>
            </div>
            <p className={`text-xs text-gray-500 ${onRate ? "md:col-span-5" : "md:col-span-4"}`}>
              {!person.email.trim()
                ? "No email yet, so no access."
                : person.active
                  ? "Has access."
                  : "Inactive: no access, history kept."}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default Settings;
