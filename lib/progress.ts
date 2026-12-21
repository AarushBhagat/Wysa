import type { AssignmentDoc, CaseDoc, GoalRating } from "./types";

export const PROGRESS_SIGNAL_LABEL =
  "One transfer case is a signal, not proof of improvement.";

export const UNAIDED_LIMITATION_NOTE =
  'Note: "Unaided" means no AI help inside ThinkLoop. Outside tools cannot be checked, and the learner had already seen feedback on the first case before attempting the transfer case.';

export type StageRating = GoalRating | "pending";
export type ProgressAudience = "coach" | "learner";

export interface StageCountSummary {
  demonstrated: number;
  partiallyDemonstrated: number;
  notDemonstrated: number;
  total: number;
}

export type StageSummary = StageCountSummary | "pending";

export interface GoalProgressRow {
  label: string;
  initial: StageRating;
  revised: StageRating;
  transfer: StageRating;
}

export interface ProgressPairView {
  sourceAssignmentId: string;
  transferAssignmentId: string | null;
  learnerId: string;
  learnerName: string;
  sourceCaseTitle: string;
  transferCaseTitle: string | null;
  sourceStatus: AssignmentDoc["status"];
  transferStatus: AssignmentDoc["status"] | "pending";
  rows: GoalProgressRow[];
  initialSummary: StageSummary;
  revisedSummary: StageSummary;
  transferSummary: StageSummary;
  initialVsTransferDelta: number | "pending";
}

function summarizeStage(ratings: StageRating[]): StageSummary {
  if (ratings.length === 0 || ratings.some((r) => r === "pending")) {
    return "pending";
  }

  let demonstrated = 0;
  let partiallyDemonstrated = 0;
  let notDemonstrated = 0;

  for (const r of ratings) {
    if (r === "demonstrated") demonstrated += 1;
    else if (r === "partially_demonstrated") partiallyDemonstrated += 1;
    else if (r === "not_demonstrated") notDemonstrated += 1;
  }

  return {
    demonstrated,
    partiallyDemonstrated,
    notDemonstrated,
    total: ratings.length,
  };
}

/**
 * Pure calculation for a linked (original + optional transfer) assignment pair.
 * - Coach audience receives goal text as each row's label.
 * - Learner audience receives neutral "Area 1", "Area 2", ... labels with zero
 *   goal IDs, goal text, or criteria.
 * - Missing/unpublished stages always return "pending", never zero.
 */
export function buildProgressComparison(params: {
  sourceCase: CaseDoc;
  sourceAssignment: AssignmentDoc;
  transferCase: CaseDoc | null;
  transferAssignment: AssignmentDoc | null;
  learnerName: string;
  audience: ProgressAudience;
}): ProgressPairView {
  const {
    sourceCase,
    sourceAssignment,
    transferCase,
    transferAssignment,
    learnerName,
    audience,
  } = params;

  const sourceReviewed =
    sourceAssignment.status === "reviewed" && Boolean(sourceAssignment.review);
  const transferReviewed =
    transferAssignment !== null &&
    transferAssignment.status === "reviewed" &&
    Boolean(transferAssignment.transferReview);

  const rows: GoalProgressRow[] = sourceCase.goals.map((goal, index) => {
    const sourceItem = sourceReviewed
      ? sourceAssignment.review?.[goal.id]
      : undefined;
    const transferItem = transferReviewed
      ? transferAssignment.transferReview?.[goal.id]
      : undefined;

    return {
      label: audience === "coach" ? goal.text : `Area ${index + 1}`,
      initial: sourceItem ? sourceItem.initialRating : "pending",
      revised: sourceItem ? sourceItem.revisedRating : "pending",
      transfer: transferItem ? transferItem.rating : "pending",
    };
  });

  const initialSummary = summarizeStage(rows.map((r) => r.initial));
  const revisedSummary = summarizeStage(rows.map((r) => r.revised));
  const transferSummary = summarizeStage(rows.map((r) => r.transfer));

  const initialVsTransferDelta: number | "pending" =
    initialSummary !== "pending" && transferSummary !== "pending"
      ? transferSummary.demonstrated - initialSummary.demonstrated
      : "pending";

  return {
    sourceAssignmentId: sourceAssignment.id,
    transferAssignmentId: transferAssignment?.id ?? null,
    learnerId: sourceAssignment.learnerId,
    learnerName,
    sourceCaseTitle: sourceCase.title,
    transferCaseTitle: transferCase?.title ?? null,
    sourceStatus: sourceAssignment.status,
    transferStatus: transferAssignment?.status ?? "pending",
    rows,
    initialSummary,
    revisedSummary,
    transferSummary,
    initialVsTransferDelta,
  };
}
