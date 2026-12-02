import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { activePeople, OWNER_EMAIL } from "../config/defaults";
import { useDashboard } from "../context/DashboardContext";
import { DashboardConfig, Person } from "../types";
import { Field, GlassButton, PageIntro } from "./ui";
import YouTubeConnection from "./YouTubeConnection";

type PeopleKind = "editors" | "managementPartners";

const Settings: React.FC = () => {
  const { config, saveConfig } = useDashboard();
  const [draft, setDraft] = useState<DashboardConfig>(config);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const updatePerson = (kind: PeopleKind, id: string, patch: Partial<Person>) => {
    setDraft((current) => ({
      ...current,
      [kind]: current[kind].map((person) => (person.id === id ? { ...person, ...patch } : person)),
    }));
  };

  const addPerson = (kind: PeopleKind) => {
    const label = kind === "editors" ? "editor" : "management partner";
    setDraft((current) => ({
      ...current,
      [kind]: [...current[kind], { id: crypto.randomUUID(), name: `New ${label}`, email: "", active: true }],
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

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = peopleProblem(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      await saveConfig({
        ...draft,
        cadence: {
          shortsPerEditorPerDay: Math.max(0, Math.round(Number(draft.cadence.shortsPerEditorPerDay) || 0)),
        },
      });
      toast.success("Dashboard settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  };

  const activeEditors = activePeople(draft.editors).length;
  const activePartners = activePeople(draft.managementPartners).length;

  return (
    <form onSubmit={save}>
      <PageIntro
        eyebrow="Settings"
        title={draft.channel.name}
        body="Editors, management partners, and the daily short pace are stored here. The rest of the dashboard reads this record."
      />

      <div className="mb-4">
        <YouTubeConnection />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="liquid-glass-card space-y-3 p-5">
          <h2 className="text-lg font-bold text-gray-900">Channel</h2>
          <Field label="Name">
            <input
              className="field-input"
              value={draft.channel.name}
              onChange={(event) => setDraft({ ...draft, channel: { ...draft.channel, name: event.target.value } })}
            />
          </Field>
          <Field label="Channel id">
            <input
              className="field-input"
              value={draft.channel.channelId}
              onChange={(event) => setDraft({ ...draft, channel: { ...draft.channel, channelId: event.target.value } })}
            />
          </Field>
          <Field label="Channel URL">
            <input
              className="field-input"
              value={draft.channel.url}
              onChange={(event) => setDraft({ ...draft, channel: { ...draft.channel, url: event.target.value } })}
            />
          </Field>
        </section>

        <section className="liquid-glass-card space-y-3 p-5">
          <h2 className="text-lg font-bold text-gray-900">Pace</h2>
          <Field label="Shorts per editor per day">
            <input
              className="field-input"
              type="number"
              min={0}
              value={draft.cadence.shortsPerEditorPerDay}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  cadence: { shortsPerEditorPerDay: Number(event.target.value) },
                })
              }
            />
          </Field>
          <p className="text-sm text-gray-600">
            {activeEditors} active {activeEditors === 1 ? "editor" : "editors"} × {draft.cadence.shortsPerEditorPerDay || 0} ={" "}
            {activeEditors * (Number(draft.cadence.shortsPerEditorPerDay) || 0)}{" "}
            {activeEditors * (Number(draft.cadence.shortsPerEditorPerDay) || 0) === 1 ? "short" : "shorts"} a day.{" "}
            {activePartners} active {activePartners === 1 ? "management partner" : "management partners"}.
          </p>
        </section>
      </div>

      <PeopleEditor
        title={`Editors (${activeEditors} active)`}
        description="Each editor gets their own queue. They see their inspiration links and submit final cuts. Access follows this list as soon as you save."
        people={draft.editors}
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
        <GlassButton tone="primary" type="submit" disabled={saving}>
          {saving ? "Saving" : "Save settings"}
        </GlassButton>
      </div>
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

function PeopleEditor({
  title,
  description,
  people,
  onAdd,
  onChange,
  onRemove,
}: {
  title: string;
  description: string;
  people: Person[];
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Person>) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <section className="liquid-glass-card mt-4 p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <p className="mt-1 text-sm text-gray-600">{description}</p>
        </div>
        <GlassButton type="button" onClick={onAdd}>
          Add
        </GlassButton>
      </div>
      <div className="space-y-3">
        {people.map((person) => (
          <div key={person.id} className="grid gap-2 rounded-lg border border-gray-200 p-3 md:grid-cols-[1fr_1.4fr_auto_auto]">
            <input className="field-input" value={person.name} onChange={(event) => onChange(person.id, { name: event.target.value })} />
            <input
              className="field-input"
              type="email"
              placeholder="Google account email"
              value={person.email}
              onChange={(event) => onChange(person.id, { email: event.target.value })}
            />
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
              <input type="checkbox" checked={person.active} onChange={(event) => onChange(person.id, { active: event.target.checked })} />
              Active
            </label>
            <p className="text-xs text-gray-500 md:col-span-4">
              {!person.email.trim()
                ? "No email yet, so no access."
                : person.active
                  ? "Has access."
                  : "Inactive: no access, history kept."}
            </p>
            <GlassButton type="button" tone="danger" onClick={() => onRemove(person.id)}>
              Remove
            </GlassButton>
          </div>
        ))}
      </div>
    </section>
  );
}

export default Settings;
