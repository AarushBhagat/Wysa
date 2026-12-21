import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/app-header";
import { RatingBadge } from "@/components/rating-badge";
import { StatusBadge } from "@/components/status-badge";
import { parseInitialAnswerText } from "@/lib/entries";
import { db } from "@/lib/firebase";
import { getUserById } from "@/lib/firestore-cases";
import { getCoachReviewDetail } from "@/lib/firestore-reviews";
import { getMissingCriteriaCount } from "@/lib/transfer";
import {
  createTransferCaseAction,
  publishReviewAction,
  publishTransferReviewAction,
} from "../../actions";
import { CreateTransferForm } from "./create-transfer-form";
import { ReviewForm } from "./review-form";
import { ReviewTabs, type ReviewTabId } from "./review-tabs";
import { TransferReviewForm } from "./transfer-review-form";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function CoachReviewPage({
  params,
}: {
  params: Promise<{ id: string; assignmentId: string }>;
}) {
  await connection();
  const { id, assignmentId } = await params;

  const [coach, detail] = await Promise.all([
    getUserById(db, id),
    getCoachReviewDetail(db, id, assignmentId),
  ]);

  if (!coach || coach.role !== "coach" || !detail) {
    notFound();
  }

  const isTransfer = detail.kind === "transfer";
  const missingCriteriaCount = getMissingCriteriaCount(detail.caseDoc.goals);

  const goalInfoById = new Map(
    detail.caseDoc.goals.map((g, index) => [
      g.id,
      { label: `Area ${index + 1}`, text: g.text },
    ]),
  );

  const initialEntry = detail.entries.find((e) => e.type === "initial_answer");
  const aiQuestions = detail.entries.filter((e) => e.type === "ai_question");
  const revisionEntry = detail.entries.find(
    (e) => e.type === "learner_revision",
  );

  const latestTab: ReviewTabId = revisionEntry
    ? "revision"
    : aiQuestions.length > 0
      ? "questions"
      : "initial";

  const boundPublish = publishReviewAction.bind(null, id, assignmentId);
  const boundPublishTransfer = publishTransferReviewAction.bind(
    null,
    id,
    assignmentId,
  );
  const boundCreateTransfer = createTransferCaseAction.bind(
    null,
    id,
    assignmentId,
  );

  const showInteractiveForm =
    (!isTransfer && detail.status === "revised") ||
    (isTransfer && detail.status === "answered");

  return (
    <div className="flex min-h-full flex-col">
      <AppHeader user={{ name: coach.name, role: coach.role }} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/coach/${id}`}
            className="inline-block rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            ← Back to your cases
          </Link>
          <Link
            href={`/coach/${id}/progress`}
            className="inline-block rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            Progress comparison →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
          {/* Left column: scenario + tabbed learner answers (scrollable on wide screens) */}
          <div className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:pr-1">
            <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                      {detail.caseDoc.title}
                    </h1>
                    {isTransfer && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                        Independent challenge
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Learner:{" "}
                    <span className="font-medium">{detail.learner.name}</span>
                    <span aria-hidden="true"> · </span>
                    Assigned {formatDateTime(detail.createdAt)}
                  </p>
                  {isTransfer && detail.sourceAssignmentId && (
                    <p className="mt-1 text-xs">
                      <Link
                        href={`/coach/${id}/reviews/${detail.sourceAssignmentId}`}
                        className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        View original assignment →
                      </Link>
                    </p>
                  )}
                </div>
                <StatusBadge status={detail.status} />
              </div>

              <div className="border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Scenario
                </h2>
                <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                  {detail.caseDoc.scenario}
                </p>
              </div>
            </section>

            <ReviewTabs
              latestTab={latestTab}
              isTransfer={isTransfer}
              initialSubmittedLabel={
                initialEntry ? formatDateTime(initialEntry.createdAt) : null
              }
              initialParsed={
                initialEntry ? parseInitialAnswerText(initialEntry.text) : null
              }
              initialRaw={initialEntry ? initialEntry.text : null}
              questions={aiQuestions.map((q) => {
                const target = q.goalId ? goalInfoById.get(q.goalId) : null;
                return {
                  id: q.id,
                  text: q.text,
                  targetLabel: target
                    ? `${target.label} — ${target.text}`
                    : null,
                };
              })}
              revisionSubmittedLabel={
                revisionEntry ? formatDateTime(revisionEntry.createdAt) : null
              }
              revisionParsed={
                revisionEntry
                  ? parseInitialAnswerText(revisionEntry.text)
                  : null
              }
              revisionRaw={revisionEntry ? revisionEntry.text : null}
            />
          </div>

          {/* Right column: rating form (with goals/criteria) + transfer creation */}
          <div className="space-y-4">
            <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Review &amp; feedback
                </h2>
                {detail.status === "reviewed" && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Published · Read-only
                  </span>
                )}
              </div>

              {!isTransfer && detail.status === "revised" && (
                <ReviewForm goals={detail.caseDoc.goals} action={boundPublish} />
              )}

              {isTransfer && detail.status === "answered" && (
                <TransferReviewForm
                  goals={detail.caseDoc.goals}
                  action={boundPublishTransfer}
                />
              )}

              {!isTransfer && detail.status === "reviewed" && detail.review && (
                <div className="space-y-3">
                  {detail.reviewedAt && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Published {formatDateTime(detail.reviewedAt)}
                    </p>
                  )}
                  <ul className="space-y-2.5">
                    {detail.caseDoc.goals.map((goal, index) => {
                      const item = detail.review?.[goal.id];
                      if (!item) return null;
                      return (
                        <li
                          key={goal.id}
                          className="space-y-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                        >
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            <span className="mr-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                              Area {index + 1}:
                            </span>
                            {goal.text}
                          </p>
                          {goal.criterion?.trim() && (
                            <p className="text-xs text-zinc-600 dark:text-zinc-400">
                              Demonstrated: {goal.criterion}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                            <span className="inline-flex items-center gap-1.5">
                              Initial: <RatingBadge rating={item.initialRating} />
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              Revised: <RatingBadge rating={item.revisedRating} />
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                            {item.explanation}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {isTransfer &&
                detail.status === "reviewed" &&
                detail.transferReview && (
                  <div className="space-y-3">
                    {detail.reviewedAt && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Published {formatDateTime(detail.reviewedAt)}
                      </p>
                    )}
                    <ul className="space-y-2.5">
                      {detail.caseDoc.goals.map((goal, index) => {
                        const item = detail.transferReview?.[goal.id];
                        if (!item) return null;
                        return (
                          <li
                            key={goal.id}
                            className="space-y-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                                <span className="mr-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                  Area {index + 1}:
                                </span>
                                {goal.text}
                              </p>
                              <RatingBadge rating={item.rating} />
                            </div>
                            {goal.criterion?.trim() && (
                              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                                Demonstrated: {goal.criterion}
                              </p>
                            )}
                            <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                              {item.explanation}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

              {!showInteractiveForm && detail.status !== "reviewed" && (
                <div className="space-y-3">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {isTransfer
                      ? "You can rate and publish feedback once the learner submits their independent response."
                      : "You can rate and publish feedback once the learner submits their revision."}
                  </p>
                  <ul className="divide-y divide-zinc-200 rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-3 text-xs dark:divide-zinc-800 dark:border-zinc-700 dark:bg-zinc-950/60">
                    {detail.caseDoc.goals.map((goal, index) => (
                      <li
                        key={goal.id}
                        className="space-y-0.5 py-2 first:pt-0 last:pb-0"
                      >
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">
                          Area {index + 1}: {goal.text}
                        </p>
                        <p className="text-zinc-600 dark:text-zinc-400">
                          {goal.criterion?.trim()
                            ? `Demonstrated: ${goal.criterion}`
                            : "No criterion set"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {!isTransfer && detail.status === "reviewed" && (
              <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Unaided transfer case
                </h2>

                {detail.transferAssignmentId ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950/60">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      A transfer case has already been created for{" "}
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {detail.learner.name}
                      </span>
                      .
                    </span>
                    <Link
                      href={`/coach/${id}/reviews/${detail.transferAssignmentId}`}
                      className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Open transfer case →
                    </Link>
                  </div>
                ) : missingCriteriaCount > 0 ? (
                  <p className="rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-300">
                    Cannot create a transfer case while {missingCriteriaCount}{" "}
                    {missingCriteriaCount === 1 ? "goal is" : "goals are"}{" "}
                    missing criteria. Add the missing criteria on{" "}
                    <Link
                      href={`/coach/${id}`}
                      className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      your cases page
                    </Link>{" "}
                    first.
                  </p>
                ) : (
                  <CreateTransferForm action={boundCreateTransfer} />
                )}
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
