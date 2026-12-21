import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/app-header";
import { RatingBadge } from "@/components/rating-badge";
import { StatusBadge } from "@/components/status-badge";
import { parseInitialAnswerText } from "@/lib/entries";
import { db } from "@/lib/firebase";
import { getUserById } from "@/lib/firestore-cases";
import { getLearnerAssignmentDetail } from "@/lib/firestore-entries";
import {
  retryProbingQuestionsAction,
  submitInitialAnswerAction,
  submitRevisionAction,
} from "../../actions";
import { AnswerForm } from "./answer-form";
import { AssignmentTabs, type LearnerTabId } from "./assignment-tabs";
import { RetryQuestionsButton } from "./retry-questions-button";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function LearnerAssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string; assignmentId: string }>;
}) {
  await connection();
  const { id, assignmentId } = await params;

  const [learner, detail] = await Promise.all([
    getUserById(db, id),
    getLearnerAssignmentDetail(db, id, assignmentId),
  ]);

  if (!learner || learner.role !== "learner" || !detail) {
    notFound();
  }

  const isTransfer = detail.kind === "transfer";
  const initialEntry = detail.entries.find(
    (entry) => entry.type === "initial_answer",
  );
  const parsedInitial = initialEntry
    ? parseInitialAnswerText(initialEntry.text)
    : null;

  const boundSubmitInitial = submitInitialAnswerAction.bind(
    null,
    id,
    assignmentId,
  );

  // Dedicated independent challenge view (no AI questions, hints, or revision).
  if (isTransfer) {
    return (
      <div className="flex min-h-full flex-col">
        <AppHeader user={{ name: learner.name, role: learner.role }} />

        <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-6 sm:px-6">
          <Link
            href={`/learner/${id}`}
            className="inline-block rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            ← Back to assignments
          </Link>

          <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100">
                    {detail.case.title}
                  </h1>
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                    Independent challenge
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Assigned {formatDateTime(detail.createdAt)}
                </p>
              </div>
              <StatusBadge status={detail.status} />
            </div>
            <p className="border-t border-zinc-200 pt-2.5 whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
              {detail.case.scenario}
            </p>
          </section>

          {!initialEntry && detail.status === "assigned" ? (
            <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Submit your independent response
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  No AI questions, hints, or revision follow this challenge.
                  Submit once for coach review.
                </p>
              </div>
              <AnswerForm
                action={boundSubmitInitial}
                idPrefix="transfer"
                noteText="You can submit once. Your response is locked immediately and sent to your coach."
                submitLabel="Submit independent response"
              />
            </section>
          ) : (
            <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Your independent response
                </h2>
                <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Locked · Submitted once
                </span>
              </div>
              {initialEntry && (
                <>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Submitted {formatDateTime(initialEntry.createdAt)}
                  </p>
                  {parsedInitial ? (
                    <div className="space-y-3">
                      <div>
                        <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                          My answer
                        </h3>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                          {parsedInitial.answer}
                        </p>
                      </div>
                      <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                        <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                          My reasoning
                        </h3>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                          {parsedInitial.reasoning}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                      {initialEntry.text}
                    </p>
                  )}
                </>
              )}
              {!detail.transferFeedback && (
                <p className="rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-400">
                  Saved and awaiting coach review.
                </p>
              )}
            </section>
          )}

          {detail.transferFeedback && detail.transferFeedback.length > 0 && (
            <section className="space-y-3 rounded-lg border border-emerald-200 bg-white p-4 sm:p-5 dark:border-emerald-900 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Coach feedback
                </h2>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Published
                </span>
              </div>

              <ul className="divide-y divide-zinc-200 overflow-hidden rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {detail.transferFeedback.map((item) => (
                  <li
                    key={item.label}
                    className="bg-zinc-50/60 dark:bg-zinc-950/40"
                  >
                    <details className="group">
                      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm hover:bg-zinc-100/80 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600 dark:hover:bg-zinc-900/70 dark:focus-visible:outline-indigo-400 [&::-webkit-details-marker]:hidden">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.label}
                        </span>
                        <span className="flex items-center gap-2 text-xs">
                          <RatingBadge rating={item.rating} />
                          <span className="font-medium text-indigo-600 dark:text-indigo-400">
                            <span className="group-open:hidden">
                              Explanation +
                            </span>
                            <span className="hidden group-open:inline">
                              Hide −
                            </span>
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

              <p className="text-xs">
                <Link
                  href={`/learner/${id}/progress`}
                  className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  View progress comparison →
                </Link>
              </p>
            </section>
          )}
        </main>
      </div>
    );
  }

  const aiQuestions = detail.entries.filter(
    (entry) => entry.type === "ai_question",
  );
  const revisionEntry = detail.entries.find(
    (entry) => entry.type === "learner_revision",
  );

  const hasFeedback = Boolean(detail.feedback && detail.feedback.length > 0);
  const hasRevisionTab = aiQuestions.length > 0 || Boolean(revisionEntry);
  const latestTab: LearnerTabId = hasFeedback
    ? "feedback"
    : hasRevisionTab
      ? "revision"
      : "first";

  const boundRetryQuestions = retryProbingQuestionsAction.bind(
    null,
    id,
    assignmentId,
  );
  const boundSubmitRevision = submitRevisionAction.bind(null, id, assignmentId);

  const firstAnswerForm =
    !initialEntry && detail.status === "assigned" ? (
      <AnswerForm action={boundSubmitInitial} idPrefix="initial" />
    ) : null;

  const retryQuestionsPanel =
    initialEntry && aiQuestions.length === 0 && detail.status === "answered" ? (
      <div className="space-y-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/40">
        <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
          Follow-up questions aren&apos;t ready yet
        </h2>
        <p className="text-xs text-amber-900 dark:text-amber-200">
          Your first answer is safely saved and locked. Click below to generate
          up to 2 follow-up questions.
        </p>
        <RetryQuestionsButton action={boundRetryQuestions} />
      </div>
    ) : null;

  const revisionForm =
    !revisionEntry && aiQuestions.length > 0 && detail.status === "probed" ? (
      <AnswerForm
        action={boundSubmitRevision}
        idPrefix="revision"
        answerLabel="My revised answer"
        reasoningLabel="My revised reasoning"
        reasoningHint="Explain what changed or what new evidence/assumptions you considered."
        noteText="You can submit one revision. It is locked after saving and appended to the thread."
        submitLabel="Submit revision"
      />
    ) : null;

  return (
    <div className="flex min-h-full flex-col">
      <AppHeader user={{ name: learner.name, role: learner.role }} />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-6 sm:px-6">
        <Link
          href={`/learner/${id}`}
          className="inline-block rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
        >
          ← Back to assignments
        </Link>

        <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100">
                {detail.case.title}
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Assigned {formatDateTime(detail.createdAt)}
              </p>
            </div>
            <StatusBadge status={detail.status} />
          </div>
          <p className="border-t border-zinc-200 pt-2.5 whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
            {detail.case.scenario}
          </p>
        </section>

        <AssignmentTabs
          latestTab={latestTab}
          hasFeedback={hasFeedback}
          hasRevisionTab={hasRevisionTab}
          firstAnswerLocked={Boolean(initialEntry)}
          firstAnswerSubmittedLabel={
            initialEntry ? formatDateTime(initialEntry.createdAt) : null
          }
          firstAnswerParsed={parsedInitial}
          firstAnswerRaw={initialEntry ? initialEntry.text : null}
          firstAnswerForm={firstAnswerForm}
          retryQuestionsPanel={retryQuestionsPanel}
          questions={aiQuestions.map((q) => ({ id: q.id, text: q.text }))}
          revisionLocked={Boolean(revisionEntry)}
          revisionSubmittedLabel={
            revisionEntry ? formatDateTime(revisionEntry.createdAt) : null
          }
          revisionParsed={
            revisionEntry ? parseInitialAnswerText(revisionEntry.text) : null
          }
          revisionRaw={revisionEntry ? revisionEntry.text : null}
          revisionForm={revisionForm}
          feedback={detail.feedback}
        />
      </main>
    </div>
  );
}
