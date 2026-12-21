import { RatingBadge } from "@/components/rating-badge";
import {
  PROGRESS_SIGNAL_LABEL,
  UNAIDED_LIMITATION_NOTE,
  type ProgressPairView,
  type StageRating,
  type StageSummary,
} from "@/lib/progress";

function StageCell({ rating }: { rating: StageRating }) {
  if (rating === "pending") {
    return (
      <span className="inline-flex items-center rounded-full border border-dashed border-zinc-300 px-2 py-0.5 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
        pending
      </span>
    );
  }
  return <RatingBadge rating={rating} />;
}

function SummaryCard({
  title,
  summary,
  highlight = false,
}: {
  title: string;
  summary: StageSummary;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        highlight
          ? "rounded-md border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/30"
          : "rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/50"
      }
    >
      <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
        {title}
      </p>
      {summary === "pending" ? (
        <p className="mt-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
          pending
        </p>
      ) : (
        <div className="mt-1 space-y-0.5">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {summary.demonstrated} / {summary.total} Demonstrated
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {summary.partiallyDemonstrated} Partially Demonstrated
          </p>
        </div>
      )}
    </div>
  );
}

export function ProgressComparisonCard({
  pair,
  showLearnerName,
}: {
  pair: ProgressPairView;
  showLearnerName: boolean;
}) {
  const deltaLabel =
    pair.initialVsTransferDelta === "pending"
      ? "pending"
      : pair.initialVsTransferDelta > 0
        ? `+${pair.initialVsTransferDelta}`
        : `${pair.initialVsTransferDelta}`;

  return (
    <article className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {pair.sourceCaseTitle}
            <span className="mx-1.5 font-normal text-zinc-400">→</span>
            {pair.transferCaseTitle ?? (
              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                Transfer pending
              </span>
            )}
          </h2>
          {showLearnerName && (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Learner:{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {pair.learnerName}
              </span>
            </p>
          )}
        </div>

        <div className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200">
          Initial vs Transfer:{" "}
          <span className="font-semibold">{deltaLabel}</span>
          {pair.initialVsTransferDelta !== "pending" && " Demonstrated"}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <SummaryCard
          title="Initial (unaided)"
          summary={pair.initialSummary}
          highlight
        />
        <SummaryCard
          title="Revised (AI-guided)"
          summary={pair.revisedSummary}
        />
        <SummaryCard
          title="Transfer (unaided)"
          summary={pair.transferSummary}
          highlight
        />
      </div>

      <div className="overflow-x-auto rounded-md border border-zinc-200 dark:border-zinc-800">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <th className="px-3 py-2">Goal / Area</th>
              <th className="bg-indigo-50/70 px-3 py-2 text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                Initial (unaided)
              </th>
              <th className="px-3 py-2">Revised (AI-guided)</th>
              <th className="bg-indigo-50/70 px-3 py-2 text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                Transfer (unaided)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {pair.rows.map((row) => (
              <tr key={row.label}>
                <td className="px-3 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                  {row.label}
                </td>
                <td className="bg-indigo-50/30 px-3 py-2.5 dark:bg-indigo-950/20">
                  <StageCell rating={row.initial} />
                </td>
                <td className="px-3 py-2.5">
                  <StageCell rating={row.revised} />
                </td>
                <td className="bg-indigo-50/30 px-3 py-2.5 dark:bg-indigo-950/20">
                  <StageCell rating={row.transfer} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

export function ProgressDisclaimerBanner() {
  return (
    <div className="space-y-1 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-5 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
        {PROGRESS_SIGNAL_LABEL}
      </p>
      <p>{UNAIDED_LIMITATION_NOTE}</p>
    </div>
  );
}
