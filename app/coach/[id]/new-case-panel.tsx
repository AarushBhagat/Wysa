"use client";

import { useState } from "react";
import type { ActionState } from "./actions";
import { CreateCaseForm } from "./create-case-form";

export function NewCasePanel({
  action,
}: {
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Your cases
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Expand a case to view the scenario, private goals, and criteria.
          </p>
        </div>

        <button
          type="button"
          aria-expanded={open}
          aria-controls="new-case-panel"
          onClick={() => setOpen((prev) => !prev)}
          className={
            open
              ? "inline-flex items-center justify-center rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-indigo-400"
              : "inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400"
          }
        >
          {open ? "Close form" : "New case"}
        </button>
      </div>

      {/* Keep mounted when hidden so typed text is preserved if toggled. */}
      <section
        id="new-case-panel"
        hidden={!open}
        aria-label="Create a new case"
        className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            New case
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Goals &amp; criteria stay hidden from learners
          </span>
        </div>
        <CreateCaseForm action={action} />
      </section>
    </div>
  );
}
