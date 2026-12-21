import { GOAL_RATING_LABELS } from "@/lib/reviews";
import type { GoalRating } from "@/lib/types";

const RATING_STYLES: Record<GoalRating, string> = {
  not_demonstrated:
    "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  partially_demonstrated:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300",
  demonstrated:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
};

export function RatingBadge({ rating }: { rating: GoalRating }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${RATING_STYLES[rating]}`}
    >
      {GOAL_RATING_LABELS[rating]}
    </span>
  );
}
