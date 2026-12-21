import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/app-header";
import { StatusBadge } from "@/components/status-badge";
import { db } from "@/lib/firebase";
import {
  getUserById,
  listAssignmentsForCoach,
  listCasesForCoach,
  listLearners,
} from "@/lib/firestore-cases";
import type { CoachAssignmentView } from "@/lib/types";
import {
  addMissingCriteriaAction,
  assignCaseAction,
  createCaseAction,
} from "./actions";
import { AssignCaseForm } from "./assign-case-form";
import { MissingCriteriaForm } from "./missing-criteria-form";
import { NewCasePanel } from "./new-case-panel";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function CoachPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;

  const coach = await getUserById(db, id);
  if (!coach || coach.role !== "coach") {
    notFound();
  }

  const [cases, learners, assignments] = await Promise.all([
    listCasesForCoach(db, id),
    listLearners(db),
    listAssignmentsForCoach(db, id),
  ]);

  const assignmentsByCaseId = new Map<string, CoachAssignmentView[]>();
  for (const assignment of assignments) {
    const list = assignmentsByCaseId.get(assignment.caseId) ?? [];
    list.push(assignment);
    assignmentsByCaseId.set(assignment.caseId, list);
  }

  const awaitingReview = assignments.filter((a) =>
    a.kind === "transfer" ? a.status === "answered" : a.status === "revised",
  );
  const boundCreateCase = createCaseAction.bind(null, id);
  const boundAssignCase = assignCaseAction.bind(null, id);

  return (
    <div className="flex min-h-full flex-col">
      <AppHeader user={{ name: coach.name, role: coach.role }} />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link
            href={`/coach/${id}/progress`}
            className="rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            Progress comparison →
          </Link>
        </div>

        {awaitingReview.length > 0 && (
          <section
            aria-label="Awaiting review"
            className="space-y-2.5 rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900 dark:bg-indigo-950/30"
          >
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Awaiting review ({awaitingReview.length})
            </h2>
            <ul className="space-y-2">
              {awaitingReview.map((assignment) => (
                <li key={assignment.id}>
                  <Link
                    href={`/coach/${id}/reviews/${assignment.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-200/80 bg-white px-3 py-2 text-sm hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-indigo-900/70 dark:bg-zinc-900 dark:hover:border-indigo-600 dark:focus-visible:outline-indigo-400"
                  >
                    <span className="min-w-0 text-zinc-900 dark:text-zinc-100">
                      <span className="font-medium">
                        {assignment.caseTitle}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {" "}
                        · {assignment.learnerName}
                      </span>
                      {assignment.kind === "transfer" && (
                        <span className="ml-2 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                          Independent challenge
                        </span>
                      )}
                    </span>
                    <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      Review →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <NewCasePanel action={boundCreateCase} />

        {cases.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-700 dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No cases yet
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Click &ldquo;New case&rdquo; above to create your first business
              case.
            </p>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Your cases">
            {cases.map((item) => {
              const caseAssignments = assignmentsByCaseId.get(item.id) ?? [];
              const missingCount = item.goals.filter(
                (g) => !g.criterion?.trim(),
              ).length;
              const criteriaLabel =
                missingCount === 0
                  ? "Criteria set"
                  : missingCount === 1
                    ? "1 criterion missing"
                    : `${missingCount} criteria missing`;
              const boundAddCriteria = addMissingCriteriaAction.bind(
                null,
                id,
                item.id,
              );

              return (
                <li
                  key={item.id}
                  className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <details className="group">
                    <summary className="cursor-pointer list-none px-4 py-4 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-indigo-600 sm:px-5 dark:hover:bg-zinc-800/50 dark:focus-visible:outline-indigo-400 [&::-webkit-details-marker]:hidden">
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.title}
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Created {formatDate(item.createdAt)}
                              <span aria-hidden="true"> · </span>
                              {item.goals.length}{" "}
                              {item.goals.length === 1 ? "goal" : "goals"}
                              {caseAssignments.length > 0 && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  Goals locked
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={
                                missingCount === 0
                                  ? "inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "inline-flex items-center rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                              }
                            >
                              {criteriaLabel}
                            </span>
                            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                              <span className="group-open:hidden">
                                Details +
                              </span>
                              <span className="hidden group-open:inline">
                                Hide −
                              </span>
                            </span>
                          </div>
                        </div>

                        {caseAssignments.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {caseAssignments.map((assignment) => {
                              const isTransferAssign =
                                assignment.kind === "transfer";
                              const canOpenReview =
                                assignment.status === "revised" ||
                                assignment.status === "reviewed" ||
                                (isTransferAssign &&
                                  assignment.status === "answered");
                              const needsReview = isTransferAssign
                                ? assignment.status === "answered"
                                : assignment.status === "revised";
                              return canOpenReview ? (
                                <Link
                                  key={assignment.id}
                                  href={`/coach/${id}/reviews/${assignment.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-white px-2 py-1 text-xs text-zinc-700 hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-indigo-900 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:border-indigo-600 dark:focus-visible:outline-indigo-400"
                                >
                                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {assignment.learnerName}
                                  </span>
                                  {isTransferAssign && (
                                    <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                                      Transfer
                                    </span>
                                  )}
                                  <StatusBadge status={assignment.status} />
                                  <span className="font-medium text-indigo-600 dark:text-indigo-400">
                                    {needsReview ? "Review" : "View"}
                                  </span>
                                </Link>
                              ) : (
                                <span
                                  key={assignment.id}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-300"
                                >
                                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {assignment.learnerName}
                                  </span>
                                  {isTransferAssign && (
                                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                      Transfer
                                    </span>
                                  )}
                                  <StatusBadge status={assignment.status} />
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Not assigned yet
                          </p>
                        )}
                      </div>
                    </summary>

                    <div className="space-y-4 border-t border-zinc-200 px-4 py-4 sm:px-5 dark:border-zinc-800">
                      <div className="space-y-1">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                          Scenario (visible to learner)
                        </h3>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                          {item.scenario}
                        </p>
                      </div>

                      <MissingCriteriaForm
                        caseId={item.id}
                        goals={item.goals}
                        action={boundAddCriteria}
                      />
                    </div>
                  </details>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/70 px-4 py-3 sm:px-5 dark:border-zinc-800 dark:bg-zinc-950/40">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Assign to learner
                    </span>
                    <AssignCaseForm
                      caseId={item.id}
                      learners={learners}
                      action={boundAssignCase}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
