"use client";

import { useActionState, useEffect, useState } from "react";
import { RatingBadge } from "@/components/rating-badge";
import { GOAL_RATINGS, GOAL_RATING_LABELS, isGoalRating } from "@/lib/reviews";
import type { Goal } from "@/lib/types";
import type { ActionState } from "../../actions";

const initialState: ActionState = { error: null, success: null };

interface TransferGoalDraft {
  rating: string;
  explanation: string;
}

function isTransferDraftComplete(draft: TransferGoalDraft | undefined): boolean {
  if (!draft) return false;
  return isGoalRating(draft.rating) && draft.explanation.trim().length > 0;
}

export function TransferReviewForm({
  goals,
  action,
}: {
  goals: Goal[];
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [drafts, setDrafts] = useState<Record<string, TransferGoalDraft>>(
    () => {
      const init: Record<string, TransferGoalDraft> = {};
      for (const goal of goals) {
        init[goal.id] = { rating: "", explanation: "" };
      }
      return init;
    },
  );

  const [openByGoalId, setOpenByGoalId] = useState<Record<string, boolean>>(
    () => {
      const init: Record<string, boolean> = {};
      goals.forEach((goal, index) => {
        init[goal.id] = index === 0;
      });
      return init;
    },
  );

  const [state, formAction, pending] = useActionState(action, initialState);

  const completedCount = goals.filter((g) =>
    isTransferDraftComplete(drafts[g.id]),
  ).length;

  const hasUnsavedInput =
    !state.success &&
    goals.some((g) => {
      const d = drafts[g.id];
      return Boolean(d && (d.rating || d.explanation.trim().length > 0));
    });

  useEffect(() => {
    if (!hasUnsavedInput) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedInput]);

  function openFirstIncompleteArea() {
    const firstIncomplete = goals.find(
      (g) => !isTransferDraftComplete(drafts[g.id]),
    );
    if (!firstIncomplete) return;
    setOpenByGoalId((prev) => ({ ...prev, [firstIncomplete.id]: true }));
  }

  function updateDraft(
    goalId: string,
    field: keyof TransferGoalDraft,
    value: string,
  ) {
    setDrafts((prev) => ({
      ...prev,
      [goalId]: {
        ...(prev[goalId] ?? { rating: "", explanation: "" }),
        [field]: value,
      },
    }));
  }

  function toggleCard(goalId: string) {
    setOpenByGoalId((prev) => ({ ...prev, [goalId]: !prev[goalId] }));
  }

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={openFirstIncompleteArea}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <span>Private goals &amp; criteria (hidden from learner)</span>
        <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          {completedCount} of {goals.length} complete
        </span>
      </div>

      <div className="space-y-2.5">
        {goals.map((goal, index) => {
          const draft = drafts[goal.id] ?? { rating: "", explanation: "" };
          const areaLabel = `Area ${index + 1}`;
          const isOpen = Boolean(openByGoalId[goal.id]);
          const isComplete = isTransferDraftComplete(draft);

          return (
            <div
              key={goal.id}
              className="overflow-hidden rounded-md border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <input type="hidden" name="goalId" value={goal.id} />

              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`transfer-area-body-${goal.id}`}
                onClick={() => toggleCard(goal.id)}
                className="flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-zinc-100/80 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:hover:bg-zinc-900/70 dark:focus-visible:outline-indigo-400"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    <span className="mr-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {areaLabel}:
                    </span>
                    {goal.text}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      Transfer:{" "}
                      {isGoalRating(draft.rating) ? (
                        <RatingBadge rating={draft.rating} />
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 pt-0.5 text-xs">
                  <span
                    className={
                      isComplete
                        ? "font-medium text-emerald-700 dark:text-emerald-400"
                        : "text-zinc-500 dark:text-zinc-400"
                    }
                  >
                    {isComplete ? "Done" : "Incomplete"}
                  </span>
                  <span className="font-medium text-indigo-600 dark:text-indigo-400">
                    {isOpen ? "Hide −" : "Open +"}
                  </span>
                </div>
              </button>

              <div
                id={`transfer-area-body-${goal.id}`}
                hidden={!isOpen}
                className="space-y-3 border-t border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                {goal.criterion?.trim() && (
                  <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      Demonstrated:
                    </span>{" "}
                    {goal.criterion}
                  </p>
                )}

                <div>
                  <label
                    htmlFor={`transfer-rating-${goal.id}`}
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Transfer rating (unaided)
                  </label>
                  <select
                    id={`transfer-rating-${goal.id}`}
                    name={`rating:${goal.id}`}
                    value={draft.rating}
                    onChange={(e) =>
                      updateDraft(goal.id, "rating", e.target.value)
                    }
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:max-w-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus-visible:outline-indigo-400"
                  >
                    <option value="">Select rating...</option>
                    {GOAL_RATINGS.map((rating) => (
                      <option key={rating} value={rating}>
                        {GOAL_RATING_LABELS[rating]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`transfer-explanation-${goal.id}`}
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Explanation (shown to learner as &ldquo;{areaLabel}&rdquo;)
                  </label>
                  <textarea
                    id={`transfer-explanation-${goal.id}`}
                    name={`explanation:${goal.id}`}
                    rows={3}
                    value={draft.explanation}
                    onChange={(e) =>
                      updateDraft(goal.id, "explanation", e.target.value)
                    }
                    placeholder="Explain how the learner applied this area independently."
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-indigo-400"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-0 space-y-2.5 border-t border-zinc-200 bg-white pt-3 pb-1 dark:border-zinc-800 dark:bg-zinc-900">
        {state.error && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
          >
            {state.error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Read-only after publishing.
          </p>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            {pending ? "Publishing..." : "Publish feedback"}
          </button>
        </div>
      </div>
    </form>
  );
}
