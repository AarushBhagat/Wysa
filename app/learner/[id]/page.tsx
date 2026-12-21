import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/app-header";
import { StatusBadge } from "@/components/status-badge";
import { db } from "@/lib/firebase";
import { getUserById, listAssignmentsForLearner } from "@/lib/firestore-cases";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function LearnerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;

  const learner = await getUserById(db, id);
  if (!learner || learner.role !== "learner") {
    notFound();
  }

  // Only safe, projected views leave the server — private goals are excluded.
  const assignments = await listAssignmentsForLearner(db, id);

  return (
    <div className="flex min-h-full flex-col">
      <AppHeader user={{ name: learner.name, role: learner.role }} />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Your assignments
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Open a case to read the scenario and submit your response with
              reasoning.
            </p>
          </div>
          <Link
            href={`/learner/${id}/progress`}
            className="rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
          >
            Your progress →
          </Link>
        </div>

        {assignments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-700 dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No cases assigned yet
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              When your coach assigns a business case, it will appear here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {assignments.map((assignment) => {
              const isTransfer = assignment.kind === "transfer";
              const cta = isTransfer
                ? assignment.status === "assigned"
                  ? "Open independent challenge →"
                  : assignment.status === "reviewed"
                    ? "View feedback →"
                    : "View submitted response →"
                : assignment.status === "assigned"
                  ? "Open & submit first answer →"
                  : assignment.status === "answered"
                    ? "Retry follow-up questions →"
                    : assignment.status === "probed"
                      ? "Reflect & submit revision →"
                      : assignment.status === "reviewed"
                        ? "View feedback →"
                        : "View thread →";

              return (
                <li key={assignment.id}>
                  <Link
                    href={`/learner/${id}/assignments/${assignment.id}`}
                    className="block rounded-lg border border-zinc-200 bg-white p-4 hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-indigo-700 dark:focus-visible:outline-indigo-400"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {assignment.case.title}
                        </h2>
                        {isTransfer && (
                          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                            Independent challenge
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <StatusBadge status={assignment.status} />
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                          {formatDate(assignment.createdAt)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-sm font-medium text-indigo-600 dark:text-indigo-400">
                      {cta}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
