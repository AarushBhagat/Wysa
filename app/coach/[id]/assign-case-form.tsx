"use client";

import { useActionState } from "react";
import type { ActionState } from "./actions";
import type { User } from "@/lib/types";

const initialState: ActionState = { error: null, success: null };

export function AssignCaseForm({
  caseId,
  learners,
  action,
}: {
  caseId: string;
  learners: User[];
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);

  if (learners.length === 0) {
    return (
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        No learners found. Seed demo users from the home page first.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="caseId" value={caseId} />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`learner-${caseId}`} className="sr-only">
          Select learner
        </label>
        <select
          id={`learner-${caseId}`}
          name="learnerId"
          defaultValue={learners[0].id}
          className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus-visible:outline-indigo-400"
        >
          {learners.map((learner) => (
            <option key={learner.id} value={learner.id}>
              {learner.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400"
        >
          {pending ? "Assigning..." : "Assign"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {state.error}
        </p>
      )}
      {state.success && (
        <p
          role="status"
          className="text-xs text-emerald-700 dark:text-emerald-400"
        >
          {state.success}
        </p>
      )}
    </form>
  );
}
