"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "./actions";
import type { Goal } from "@/lib/types";

const initialState: ActionState = { error: null, success: null };

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function MissingCriteriaForm({
  caseId,
  goals,
  action,
}: {
  caseId: string;
  goals: Goal[];
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState(action, initialState);

  const hasMissing = goals.some((g) => !g.criterion?.trim());

  const content = (
    <div className="space-y-3 rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-950/60">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
          Private thinking goals &amp; criteria (coach &amp; AI only)
        </p>
        {hasMissing && (
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Add criteria
          </span>
        )}
      </div>

      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {goals.map((goal, index) => {
          const hasCriterion = Boolean(goal.criterion?.trim());
          return (
            <li
              key={goal.id}
              className="space-y-2 py-3 first:pt-1 last:pb-1"
            >
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                <span className="mr-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {index + 1}.
                </span>
                {goal.text}
              </p>

              {hasCriterion ? (
                <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Demonstrated:
                  </span>{" "}
                  {goal.criterion}
                  {goal.criterionAddedAt && (
                    <span className="ml-1.5 text-zinc-500 dark:text-zinc-500">
                      (added {formatDateTime(goal.criterionAddedAt)})
                    </span>
                  )}
                </p>
              ) : (
                <div className="space-y-1">
                  <label
                    htmlFor={`criterion-${caseId}-${goal.id}`}
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Add criteria — what &ldquo;Demonstrated&rdquo; looks like
                  </label>
                  <textarea
                    id={`criterion-${caseId}-${goal.id}`}
                    name={`criterion:${goal.id}`}
                    rows={2}
                    value={values[goal.id] ?? ""}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        [goal.id]: e.target.value,
                      }))
                    }
                    placeholder='Describe what "Demonstrated" looks like for this goal'
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {hasMissing && (
        <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Each criterion can be added only once. Goal text stays locked.
          </p>

          {state.error && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {state.error}
            </p>
          )}
          {state.success && (
            <p
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {state.success}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            {pending ? "Saving criteria..." : "Save criteria"}
          </button>
        </div>
      )}

      {!hasMissing && state.success && (
        <p
          role="status"
          className="border-t border-zinc-200 pt-2.5 text-xs text-emerald-700 dark:border-zinc-800 dark:text-emerald-400"
        >
          {state.success}
        </p>
      )}
    </div>
  );

  if (!hasMissing) {
    return content;
  }

  return <form action={formAction}>{content}</form>;
}
