import type { ParseResult } from "./cases";
import type {
  AssignmentDoc,
  CaseDoc,
  Goal,
  GoalMark,
  GoalRating,
  GoalReviewItem,
  LearnerFeedbackItem,
  LearnerTransferFeedbackItem,
  TransferGoalReviewItem,
} from "./types";

export const GOAL_RATINGS: readonly GoalRating[] = [
  "not_demonstrated",
  "partially_demonstrated",
  "demonstrated",
] as const;

export const GOAL_RATING_LABELS: Record<GoalRating, string> = {
  not_demonstrated: "Not Demonstrated",
  partially_demonstrated: "Partially Demonstrated",
  demonstrated: "Demonstrated",
};

export interface RawGoalReviewInput {
  initialRating: string;
  revisedRating: string;
  explanation: string;
}

export function isGoalRating(value: string): value is GoalRating {
  return (GOAL_RATINGS as readonly string[]).includes(value);
}

export function parseReviewInput(
  goals: Goal[],
  rawByGoalId: Record<string, RawGoalReviewInput>,
): ParseResult<Record<string, GoalReviewItem>> {
  if (goals.length === 0) {
    return { ok: false, error: "This case has no goals to review." };
  }

  const review: Record<string, GoalReviewItem> = {};

  for (let i = 0; i < goals.length; i++) {
    const goal = goals[i];
    const areaLabel = `Area ${i + 1}`;
    const raw = rawByGoalId[goal.id];

    if (!raw || !isGoalRating(raw.initialRating)) {
      return {
        ok: false,
        error: `Please select an initial rating for ${areaLabel}.`,
      };
    }
    if (!isGoalRating(raw.revisedRating)) {
      return {
        ok: false,
        error: `Please select a revised rating for ${areaLabel}.`,
      };
    }

    const explanation = raw.explanation.trim();
    if (!explanation) {
      return {
        ok: false,
        error: `Please enter an explanation for ${areaLabel}.`,
      };
    }

    review[goal.id] = {
      initialRating: raw.initialRating,
      revisedRating: raw.revisedRating,
      explanation,
    };
  }

  return { ok: true, data: review };
}

/**
 * Derives binary unaided marks from the initial answer rating only.
 * Only "demonstrated" counts as "met"; partial and not demonstrated count as "not_yet".
 */
export function deriveGoalMarks(
  goals: Goal[],
  review: Record<string, GoalReviewItem>,
): Record<string, GoalMark> {
  const marks: Record<string, GoalMark> = {};
  for (const goal of goals) {
    const item = review[goal.id];
    if (!item) continue;
    marks[goal.id] = item.initialRating === "demonstrated" ? "met" : "not_yet";
  }
  return marks;
}

/**
 * Explicit allowlist projection for learner-facing feedback.
 * Returns null until the review is published (`status === "reviewed"`).
 * Uses neutral "Area N" labels and never exposes goal IDs, goal text, or criteria.
 */
export function toLearnerFeedbackView(
  assignment: AssignmentDoc,
  caseDoc: CaseDoc,
): LearnerFeedbackItem[] | null {
  if (assignment.status !== "reviewed" || !assignment.review) {
    return null;
  }

  const items: LearnerFeedbackItem[] = [];
  for (let i = 0; i < caseDoc.goals.length; i++) {
    const goal = caseDoc.goals[i];
    const item = assignment.review[goal.id];
    if (!item) continue;
    items.push({
      label: `Area ${i + 1}`,
      initialRating: item.initialRating,
      revisedRating: item.revisedRating,
      explanation: item.explanation,
    });
  }

  return items.length > 0 ? items : null;
}

export interface RawTransferGoalReviewInput {
  rating: string;
  explanation: string;
}

export function parseTransferReviewInput(
  goals: Goal[],
  rawByGoalId: Record<string, RawTransferGoalReviewInput>,
): ParseResult<Record<string, TransferGoalReviewItem>> {
  if (goals.length === 0) {
    return { ok: false, error: "This transfer case has no goals to review." };
  }

  const review: Record<string, TransferGoalReviewItem> = {};

  for (let i = 0; i < goals.length; i++) {
    const goal = goals[i];
    const areaLabel = `Area ${i + 1}`;
    const raw = rawByGoalId[goal.id];

    if (!raw || !isGoalRating(raw.rating)) {
      return {
        ok: false,
        error: `Please select a rating for ${areaLabel}.`,
      };
    }

    const explanation = raw.explanation.trim();
    if (!explanation) {
      return {
        ok: false,
        error: `Please enter an explanation for ${areaLabel}.`,
      };
    }

    review[goal.id] = {
      rating: raw.rating,
      explanation,
    };
  }

  return { ok: true, data: review };
}

export function deriveTransferGoalMarks(
  goals: Goal[],
  review: Record<string, TransferGoalReviewItem>,
): Record<string, GoalMark> {
  const marks: Record<string, GoalMark> = {};
  for (const goal of goals) {
    const item = review[goal.id];
    if (!item) continue;
    marks[goal.id] = item.rating === "demonstrated" ? "met" : "not_yet";
  }
  return marks;
}

/**
 * Explicit allowlist projection for learner-facing transfer feedback.
 * Returns null until published (`status === "reviewed"`).
 * Uses neutral "Area N" labels and never exposes goal IDs, goal text, or criteria.
 */
export function toLearnerTransferFeedbackView(
  assignment: AssignmentDoc,
  caseDoc: CaseDoc,
): LearnerTransferFeedbackItem[] | null {
  if (assignment.status !== "reviewed" || !assignment.transferReview) {
    return null;
  }

  const items: LearnerTransferFeedbackItem[] = [];
  for (let i = 0; i < caseDoc.goals.length; i++) {
    const goal = caseDoc.goals[i];
    const item = assignment.transferReview[goal.id];
    if (!item) continue;
    items.push({
      label: `Area ${i + 1}`,
      rating: item.rating,
      explanation: item.explanation,
    });
  }

  return items.length > 0 ? items : null;
}

export function formatTransferFeedbackEntryText(
  items: LearnerTransferFeedbackItem[],
): string {
  return items
    .map(
      (item) =>
        `${item.label}: Transfer — ${GOAL_RATING_LABELS[item.rating]}\n${item.explanation}`,
    )
    .join("\n\n");
}

/**
 * Formats published feedback as neutral plain text for the append-only entries log.
 * Uses "Area N" labels so private goal text and criteria never enter the entry text.
 */
export function formatCoachFeedbackEntryText(
  items: LearnerFeedbackItem[],
): string {
  return items
    .map(
      (item) =>
        `${item.label}: Initial — ${GOAL_RATING_LABELS[item.initialRating]}; Revised — ${GOAL_RATING_LABELS[item.revisedRating]}\n${item.explanation}`,
    )
    .join("\n\n");
}
