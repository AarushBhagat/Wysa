"use client";

import { useActionState, useState } from "react";
import type { AnswerActionState } from "../../actions";

const initialState: AnswerActionState = { error: null, submitted: false };

export function AnswerForm({
  action,
  idPrefix = "learner",
  answerLabel = "My answer",
  reasoningLabel = "My reasoning",
  reasoningHint = "Walk through the assumptions, trade-offs, and evidence behind your answer.",
  noteText = "Your first answer is locked after submitting so your coach can see your unaided starting point.",
  submitLabel = "Submit first answer",
}: {
  action: (
    prevState: AnswerActionState,
    formData: FormData,
  ) => Promise<AnswerActionState>;
  idPrefix?: string;
  answerLabel?: string;
  reasoningLabel?: string;
  reasoningHint?: string;
  noteText?: string;
  submitLabel?: string;
}) {
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form action={formAction} noValidate className="space-y-5">
      <div>
        <label
          htmlFor={`${idPrefix}-answer`}
          className="mb-1.5 block text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          {answerLabel}
        </label>
        <textarea
          id={`${idPrefix}-answer`}
          name="answer"
          rows={4}
          required
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="What would you recommend or do first?"
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-reasoning`}
          className="mb-1.5 block text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          {reasoningLabel}
        </label>
        <p className="mb-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          {reasoningHint}
        </p>
        <textarea
          id={`${idPrefix}-reasoning`}
          name="reasoning"
          rows={5}
          required
          value={reasoning}
          onChange={(e) => setReasoning(e.target.value)}
          placeholder="Why does this approach make sense? What facts or risks matter most?"
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <p className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
        {noteText}
      </p>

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
        {pending ? "Submitting..." : submitLabel}
      </button>
    </form>
  );
}
