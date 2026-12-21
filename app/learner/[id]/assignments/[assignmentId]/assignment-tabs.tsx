"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { RatingBadge } from "@/components/rating-badge";
import type { LearnerFeedbackItem } from "@/lib/types";

export type LearnerTabId = "feedback" | "revision" | "first";

export interface ParsedAnswerProp {
  answer: string;
  reasoning: string;
}

export interface SerializedQuestion {
  id: string;
  text: string;
}

interface AssignmentTabsProps {
  latestTab: LearnerTabId;
  hasFeedback: boolean;
  hasRevisionTab: boolean;
  firstAnswerLocked: boolean;
  firstAnswerSubmittedLabel: string | null;
  firstAnswerParsed: ParsedAnswerProp | null;
  firstAnswerRaw: string | null;
  firstAnswerForm: ReactNode | null;
  retryQuestionsPanel: ReactNode | null;
  questions: SerializedQuestion[];
  revisionLocked: boolean;
  revisionSubmittedLabel: string | null;
  revisionParsed: ParsedAnswerProp | null;
  revisionRaw: string | null;
  revisionForm: ReactNode | null;
  feedback: LearnerFeedbackItem[] | null;
}

function AnswerContent({
  parsed,
  raw,
  answerHeading,
  reasoningHeading,
}: {
  parsed: ParsedAnswerProp | null;
  raw: string | null;
  answerHeading: string;
  reasoningHeading: string;
}) {
  if (!parsed) {
    return (
      <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
        {raw ?? ""}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div>
        <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {answerHeading}
        </h3>
        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
          {parsed.answer}
        </p>
      </div>
      <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {reasoningHeading}
        </h3>
        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
          {parsed.reasoning}
        </p>
      </div>
    </div>
  );
}

export function AssignmentTabs({
  latestTab,
  hasFeedback,
  hasRevisionTab,
  firstAnswerLocked,
  firstAnswerSubmittedLabel,
  firstAnswerParsed,
  firstAnswerRaw,
  firstAnswerForm,
  retryQuestionsPanel,
  questions,
  revisionLocked,
  revisionSubmittedLabel,
  revisionParsed,
  revisionRaw,
  revisionForm,
  feedback,
}: AssignmentTabsProps) {
  const [selection, setSelection] = useState<{
    forStage: LearnerTabId;
    tab: LearnerTabId | null;
  }>({ forStage: latestTab, tab: null });
  const tabRefs = useRef<Partial<Record<LearnerTabId, HTMLButtonElement | null>>>({});

  const visibleTabs: Array<{ id: LearnerTabId; label: string }> = [];
  if (hasFeedback) visibleTabs.push({ id: "feedback", label: "Feedback" });
  if (hasRevisionTab) visibleTabs.push({ id: "revision", label: "Revision" });
  visibleTabs.push({ id: "first", label: "First answer" });

  const requestedTab =
    selection.forStage === latestTab && selection.tab
      ? selection.tab
      : latestTab;
  const activeTab = visibleTabs.some((t) => t.id === requestedTab)
    ? requestedTab
    : latestTab;

  function selectTab(tabId: LearnerTabId) {
    setSelection({ forStage: latestTab, tab: tabId });
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % visibleTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = visibleTabs.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const target = visibleTabs[nextIndex];
    selectTab(target.id);
    tabRefs.current[target.id]?.focus();
  }

  const needsRevision = Boolean(revisionForm) && !revisionLocked;

  return (
    <div className="space-y-4">
      {visibleTabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Assignment stages"
          className="flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800"
        >
          {visibleTabs.map((tab, index) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={
                  isActive
                    ? "whitespace-nowrap border-b-2 border-indigo-600 px-3.5 py-2 text-sm font-semibold text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:border-indigo-400 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
                    : "whitespace-nowrap border-b-2 border-transparent px-3.5 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:text-zinc-400 dark:hover:text-zinc-100 dark:focus-visible:outline-indigo-400"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Feedback tab panel */}
      {hasFeedback && feedback && (
        <section
          id="panel-feedback"
          role="tabpanel"
          aria-labelledby="tab-feedback"
          hidden={activeTab !== "feedback"}
          className="space-y-3 rounded-lg border border-emerald-200 bg-white p-4 sm:p-5 dark:border-emerald-900 dark:bg-zinc-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Coach feedback
            </h2>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              Published
            </span>
          </div>

          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {feedback.map((item) => (
              <li key={item.label} className="bg-zinc-50/60 dark:bg-zinc-950/40">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm hover:bg-zinc-100/80 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:hover:bg-zinc-900/70 dark:focus-visible:outline-indigo-400 [&::-webkit-details-marker]:hidden">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.label}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        Initial: <RatingBadge rating={item.initialRating} />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Revised: <RatingBadge rating={item.revisedRating} />
                      </span>
                      <span className="font-medium text-indigo-600 dark:text-indigo-400">
                        <span className="group-open:hidden">Explanation +</span>
                        <span className="hidden group-open:inline">Hide −</span>
                      </span>
                    </span>
                  </summary>
                  <div className="border-t border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
                    <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                      {item.explanation}
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Revision tab panel (kept mounted so typed revision text is preserved) */}
      {hasRevisionTab && (
        <section
          id="panel-revision"
          role="tabpanel"
          aria-labelledby="tab-revision"
          hidden={activeTab !== "revision"}
          className="space-y-4"
        >
          {questions.length > 0 && (
            <div className="space-y-2.5 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Follow-up questions
              </h2>
              <ol className="list-inside list-decimal space-y-2 text-sm leading-6 text-zinc-900 dark:text-zinc-100">
                {questions.map((q) => (
                  <li
                    key={q.id}
                    className="rounded-md border border-indigo-100 bg-white px-3 py-2 dark:border-indigo-900/70 dark:bg-zinc-900"
                  >
                    {q.text}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {needsRevision && firstAnswerLocked && (
            <details className="group overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:hover:bg-zinc-800/50 dark:focus-visible:outline-indigo-400 [&::-webkit-details-marker]:hidden">
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  Your first answer
                  {firstAnswerSubmittedLabel && (
                    <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                      ({firstAnswerSubmittedLabel})
                    </span>
                  )}
                </span>
                <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  <span className="group-open:hidden">Show +</span>
                  <span className="hidden group-open:inline">Hide −</span>
                </span>
              </summary>
              <div className="border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
                <AnswerContent
                  parsed={firstAnswerParsed}
                  raw={firstAnswerRaw}
                  answerHeading="My answer"
                  reasoningHeading="My reasoning"
                />
              </div>
            </details>
          )}

          {needsRevision && revisionForm && (
            <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Revise your answer
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Address the follow-up questions above. Your original answer
                  stays preserved alongside this revision.
                </p>
              </div>
              {revisionForm}
            </div>
          )}

          {revisionLocked && (
            <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Your revision
                </h2>
                <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Locked
                </span>
              </div>
              {revisionSubmittedLabel && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Submitted {revisionSubmittedLabel}
                </p>
              )}
              <AnswerContent
                parsed={revisionParsed}
                raw={revisionRaw}
                answerHeading="My revised answer"
                reasoningHeading="My revised reasoning"
              />
              {!hasFeedback && (
                <p className="rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-400">
                  Your revision is saved and awaiting coach review.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* First answer tab panel (kept mounted so typed first-answer text is preserved) */}
      <section
        id="panel-first"
        role="tabpanel"
        aria-labelledby="tab-first"
        hidden={activeTab !== "first"}
        className="space-y-4"
      >
        {!firstAnswerLocked && firstAnswerForm && (
          <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Submit your first answer
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Answer on your own. After saving, you&apos;ll get up to 2
                follow-up questions to help sharpen your thinking.
              </p>
            </div>
            {firstAnswerForm}
          </div>
        )}

        {firstAnswerLocked && (
          <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Your first answer
              </h2>
              <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                Locked · Unaided baseline
              </span>
            </div>
            {firstAnswerSubmittedLabel && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Submitted {firstAnswerSubmittedLabel}
              </p>
            )}
            <AnswerContent
              parsed={firstAnswerParsed}
              raw={firstAnswerRaw}
              answerHeading="My answer"
              reasoningHeading="My reasoning"
            />
          </div>
        )}

        {retryQuestionsPanel}
      </section>
    </div>
  );
}
