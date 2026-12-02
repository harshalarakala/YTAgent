import React from "react";
import { activePeople, ROLE_LABELS } from "../config/defaults";
import { useDashboard, ViewAs } from "../context/DashboardContext";

const TestingBar: React.FC = () => {
  const { config, viewAs, setViewAs, sampleData, setSampleData, testingTools, setTestingTools, testing, currentEditor, role } = useDashboard();
  if (!testingTools) return null;

  const options: { id: ViewAs; label: string }[] = [
    { id: "self", label: "Me (owner)" },
    { id: "management_partner", label: ROLE_LABELS.management_partner },
    ...activePeople(config.editors).map((editor) => ({ id: `editor:${editor.id}` as ViewAs, label: editor.name })),
  ];

  const viewing = role === "editor" && currentEditor ? `${currentEditor.name} (editor)` : ROLE_LABELS[role];

  return (
    <section
      className={`mb-8 rounded-xl border px-4 py-3 text-sm ${
        testing ? "border-amber-300 bg-amber-50 text-amber-900" : "border-gray-200 bg-gray-50 text-gray-700"
      }`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">Testing</span>
          <span className="text-xs opacity-70">View as</span>
          {options.map((option) => {
            const active = option.id === viewAs;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setViewAs(option.id)}
                className={`rounded-md px-2.5 py-1 text-xs ${
                  active ? "bg-gray-900 font-semibold text-white" : "bg-white font-medium text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-4 text-xs">
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={sampleData} onChange={(event) => setSampleData(event.target.checked)} />
            Sample data
          </label>
          <button type="button" className="rounded-md font-semibold underline opacity-70 hover:opacity-100" onClick={() => setTestingTools(false)}>
            Hide tools
          </button>
        </div>
      </div>
      {testing && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span>
            Viewing as <strong>{viewing}</strong>.{" "}
            {sampleData
              ? "Showing sample shorts and links. Nothing you do here is saved."
              : "Showing real data. Anything you do here saves for real, under your account."}
          </span>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setViewAs("self");
              setSampleData(false);
            }}
          >
            Exit testing
          </button>
        </div>
      )}
    </section>
  );
};

export default TestingBar;
