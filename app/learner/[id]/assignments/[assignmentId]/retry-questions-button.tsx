"use client";

import { useActionState } from "react";
import type { AnswerActionState } from "../../actions";

const initialState: AnswerActionState = { error: null, submitted: false };

export function RetryQuestionsButton({
  action,
}: {
  action: (
    prevState: AnswerActionState,
    formData: FormData,
  ) => Promise<AnswerActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form action={formAction} className="space-y-3">
      {state.error && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400"
      >
        {pending ? "Generating questions..." : "Retry follow-up questions"}
      </button>
    </form>
  );
}
