import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/app-header";
import {
  ProgressComparisonCard,
  ProgressDisclaimerBanner,
} from "@/components/progress-comparison";
import { db } from "@/lib/firebase";
import { getUserById } from "@/lib/firestore-cases";
import { listProgressPairsForLearner } from "@/lib/firestore-progress";

export default async function LearnerProgressPage({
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

  // Server-projected with neutral "Area 1", "Area 2", ... labels (never private goals/criteria).
  const pairs = await listProgressPairsForLearner(db, id);

  return (
    <div className="flex min-h-full flex-col">
      <AppHeader user={{ name: learner.name, role: learner.role }} />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-8 sm:px-6">
        <Link
          href={`/learner/${id}`}
          className="inline-block rounded text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
        >
          ← Back to assignments
        </Link>

        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Your progress
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Compare your initial response, revised response, and independent
            challenge results across each area.
          </p>
        </div>

        <ProgressDisclaimerBanner />

        {pairs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-700 dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No progress comparisons yet
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Once your coach publishes feedback on a case, your comparison will
              appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pairs.map((pair) => (
              <ProgressComparisonCard
                key={pair.sourceAssignmentId}
                pair={pair}
                showLearnerName={false}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
