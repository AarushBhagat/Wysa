"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "../../actions";

const initialState: ActionState = { error: null, success: null };

export function CreateTransferForm({
  action,
}: {
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [title, setTitle] = useState("");
  const [scenario, setScenario] = useState("");
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form action={formAction} noValidate className="space-y-4">
      <div>
        <label
          htmlFor="transfer-title"
          className="mb-1 block text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          Transfer case title
        </label>
        <input
          id="transfer-title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Second Location Pricing Change"
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <div>
        <label
          htmlFor="transfer-scenario"
          className="mb-1 block text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          New scenario (must differ from the original)
        </label>
        <textarea
          id="transfer-scenario"
          name="scenario"
          rows={4}
          value={scenario}
          onChange={(e) => setScenario(e.target.value)}
          placeholder="Describe a new, similar business situation testing the same goals without repeating the original scenario."
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        The original goals and criteria are copied verbatim and locked. The
        learner will complete this once with no AI questions, hints, or
        revision.
      </p>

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
        {pending ? "Creating transfer case..." : "Create transfer case"}
      </button>
    </form>
  );
}
