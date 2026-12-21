"use client";

import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "./actions";

const MAX_GOALS = 5;
const initialState: ActionState = { error: null, success: null };

interface GoalDraft {
  key: number;
  text: string;
  criterion: string;
}

function makeInitialRows(): GoalDraft[] {
  return [
    { key: 1, text: "", criterion: "" },
    { key: 2, text: "", criterion: "" },
  ];
}

export function CreateCaseForm({
  action,
}: {
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [title, setTitle] = useState("");
  const [scenario, setScenario] = useState("");
  const [rows, setRows] = useState<GoalDraft[]>(makeInitialRows);
  const [nextKey, setNextKey] = useState(3);
  const [state, formAction, pending] = useActionState(action, initialState);

  useEffect(() => {
    if (state.success) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTitle("");
      setScenario("");
      setRows(makeInitialRows());
      setNextKey(3);
    }
  }, [state.success]);

  function updateRow(key: number, field: "text" | "criterion", value: string) {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  function addRow() {
    if (rows.length >= MAX_GOALS) return;
    setRows((prev) => [...prev, { key: nextKey, text: "", criterion: "" }]);
    setNextKey((k) => k + 1);
  }

  function removeRow(key: number) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((row) => row.key !== key));
  }

  return (
    <form action={formAction} noValidate className="space-y-4">
      <div>
        <label
          htmlFor="case-title"
          className="mb-1.5 block text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          Case title
        </label>
        <input
          id="case-title"
          name="title"
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Regional Coffee Chain Margin Drop"
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <div>
        <label
          htmlFor="case-scenario"
          className="mb-1.5 block text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          Business scenario (visible to learner)
        </label>
        <textarea
          id="case-scenario"
          name="scenario"
          rows={4}
          required
          value={scenario}
          onChange={(e) => setScenario(e.target.value)}
          placeholder="Describe the situation and ask the learner for their recommendation and reasoning."
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Private thinking goals &amp; criteria (max {MAX_GOALS})
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Hidden from learners. The AI probes gaps against these without
              ever revealing or grading them.
            </p>
          </div>
          {rows.length < MAX_GOALS && (
            <button
              type="button"
              onClick={addRow}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-indigo-500 dark:focus-visible:outline-indigo-400"
            >
              + Add goal
            </button>
          )}
        </div>

        <div className="space-y-3">
          {rows.map((row, index) => (
            <div
              key={row.key}
              className="space-y-2.5 rounded-md border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
                  Goal {index + 1}
                </span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    className="rounded px-1.5 py-0.5 text-xs text-zinc-600 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-zinc-400 dark:hover:text-red-400"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor={`goal-text-${row.key}`}
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Private goal
                </label>
                <input
                  id={`goal-text-${row.key}`}
                  name="goalText"
                  type="text"
                  value={row.text}
                  onChange={(e) => updateRow(row.key, "text", e.target.value)}
                  placeholder="e.g. Separate revenue volume from unit margin drivers"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor={`goal-criterion-${row.key}`}
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Criterion (what &ldquo;Demonstrated&rdquo; looks like)
                </label>
                <textarea
                  id={`goal-criterion-${row.key}`}
                  name="goalCriterion"
                  rows={2}
                  value={row.criterion}
                  onChange={(e) =>
                    updateRow(row.key, "criterion", e.target.value)
                  }
                  placeholder="e.g. Explicitly distinguishes top-line growth from cost/discount erosion per unit using data needed to verify."
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {state.error && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          {state.error}
        </p>
      )}
      {state.success && (
        <p
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          {state.success}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400"
      >
        {pending ? "Creating..." : "Create case"}
      </button>
    </form>
  );
}
