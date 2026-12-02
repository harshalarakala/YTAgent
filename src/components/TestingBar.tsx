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
    <section className="mb-6 border border-gray-200 px-4 py-3 text-sm text-gray-600">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-gray-900">Testing</span>
          <span className="text-gray-500">View as</span>
          {options.map((option) => {
            const active = option.id === viewAs;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setViewAs(option.id)}
                className={active ? "font-semibold text-gray-900" : "text-gray-500 hover:text-gray-900"}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={sampleData} onChange={(event) => setSampleData(event.target.checked)} />
            Sample data
          </label>
          <button type="button" className="text-gray-500 hover:text-gray-900" onClick={() => setTestingTools(false)}>
            Hide tools
          </button>
        </div>
      </div>
      {testing && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            Viewing as <strong className="font-semibold text-gray-900">{viewing}</strong>.{" "}
            {sampleData
              ? "Showing sample shorts and links. Nothing you do here is saved."
              : "Showing real data. Anything you do here saves for real, under your account."}
          </span>
          <button
            type="button"
            className="font-semibold text-gray-900"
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
