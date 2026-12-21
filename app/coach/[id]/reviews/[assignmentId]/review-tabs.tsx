"use client";

import { useRef, useState, type KeyboardEvent } from "react";

export type ReviewTabId = "initial" | "questions" | "revision";

export interface ParsedAnswerProp {
  answer: string;
  reasoning: string;
}

export interface ReviewQuestionProp {
  id: string;
  text: string;
  targetLabel: string | null;
}

interface ReviewTabsProps {
  latestTab: ReviewTabId;
  isTransfer: boolean;
  initialSubmittedLabel: string | null;
  initialParsed: ParsedAnswerProp | null;
  initialRaw: string | null;
  questions: ReviewQuestionProp[];
  revisionSubmittedLabel: string | null;
  revisionParsed: ParsedAnswerProp | null;
  revisionRaw: string | null;
}

function AnswerContent({
  parsed,
  raw,
  answerLabel,
  reasoningLabel,
}: {
  parsed: ParsedAnswerProp | null;
  raw: string | null;
  answerLabel: string;
  reasoningLabel: string;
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
        <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {answerLabel}
        </p>
        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
          {parsed.answer}
        </p>
      </div>
      <div className="border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
        <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {reasoningLabel}
        </p>
        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
          {parsed.reasoning}
        </p>
      </div>
    </div>
  );
}

export function ReviewTabs({
  latestTab,
  isTransfer,
  initialSubmittedLabel,
  initialParsed,
  initialRaw,
  questions,
  revisionSubmittedLabel,
  revisionParsed,
  revisionRaw,
}: ReviewTabsProps) {
  const [selection, setSelection] = useState<{
    forStage: ReviewTabId;
    tab: ReviewTabId | null;
  }>({ forStage: latestTab, tab: null });
  const tabRefs = useRef<Partial<Record<ReviewTabId, HTMLButtonElement | null>>>(
    {},
  );

  if (isTransfer) {
    return (
      <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Independent response (no AI inside ThinkLoop)
          </h2>
          {initialSubmittedLabel && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {initialSubmittedLabel}
            </span>
          )}
        </div>
        {initialRaw ? (
          <AnswerContent
            parsed={initialParsed}
            raw={initialRaw}
            answerLabel="Answer"
            reasoningLabel="Reasoning"
          />
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Waiting for the learner&apos;s independent response.
          </p>
        )}
      </div>
    );
  }

  const hasInitial = Boolean(initialRaw);
  const hasQuestions = questions.length > 0;
  const hasRevision = Boolean(revisionRaw);

  if (!hasInitial && !hasQuestions && !hasRevision) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 bg-white p-4 text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
        Waiting for the learner&apos;s first answer.
      </p>
    );
  }

  const visibleTabs: Array<{ id: ReviewTabId; label: string }> = [];
  if (hasInitial) visibleTabs.push({ id: "initial", label: "Initial" });
  if (hasQuestions) {
    visibleTabs.push({ id: "questions", label: "AI questions" });
  }
  if (hasRevision) visibleTabs.push({ id: "revision", label: "Revision" });

  const requestedTab =
    selection.forStage === latestTab && selection.tab
      ? selection.tab
      : latestTab;
  const activeTab = visibleTabs.some((t) => t.id === requestedTab)
    ? requestedTab
    : visibleTabs[visibleTabs.length - 1].id;

  function selectTab(tabId: ReviewTabId) {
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

  return (
    <div className="space-y-3">
      {visibleTabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Learner response stages"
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
                id={`review-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`review-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={
                  isActive
                    ? "whitespace-nowrap border-b-2 border-indigo-600 px-3 py-2 text-sm font-semibold text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:border-indigo-400 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
                    : "whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:text-zinc-400 dark:hover:text-zinc-100 dark:focus-visible:outline-indigo-400"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {hasInitial && (
        <section
          id="review-panel-initial"
          role="tabpanel"
          aria-labelledby="review-tab-initial"
          hidden={activeTab !== "initial"}
          className="space-y-2.5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Initial answer (unaided)
            </h2>
            {initialSubmittedLabel && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {initialSubmittedLabel}
              </span>
            )}
          </div>
          <AnswerContent
            parsed={initialParsed}
            raw={initialRaw}
            answerLabel="Answer"
            reasoningLabel="Reasoning"
          />
        </section>
      )}

      {hasQuestions && (
        <section
          id="review-panel-questions"
          role="tabpanel"
          aria-labelledby="review-tab-questions"
          hidden={activeTab !== "questions"}
          className="space-y-2.5 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900 dark:bg-indigo-950/30"
        >
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            AI probing questions &amp; targeted goal
          </h2>
          <ol className="space-y-2.5">
            {questions.map((q, index) => (
              <li
                key={q.id}
                className="space-y-1.5 rounded-md border border-indigo-100 bg-white p-3 dark:border-indigo-900/70 dark:bg-zinc-900"
              >
                <p className="text-sm leading-6 text-zinc-900 dark:text-zinc-100">
                  <span className="mr-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Q{index + 1}.
                  </span>
                  {q.text}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium text-indigo-700 dark:text-indigo-300">
                    Targeted goal:
                  </span>{" "}
                  {q.targetLabel ?? "Unknown goal"}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {hasRevision && (
        <section
          id="review-panel-revision"
          role="tabpanel"
          aria-labelledby="review-tab-revision"
          hidden={activeTab !== "revision"}
          className="space-y-2.5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Revised answer
            </h2>
            {revisionSubmittedLabel && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {revisionSubmittedLabel}
              </span>
            )}
          </div>
          <AnswerContent
            parsed={revisionParsed}
            raw={revisionRaw}
            answerLabel="Revised answer"
            reasoningLabel="Revised reasoning"
          />
        </section>
      )}
    </div>
  );
}
