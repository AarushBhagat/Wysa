import { describe, expect, it } from "vitest";
import {
  buildProgressComparison,
  PROGRESS_SIGNAL_LABEL,
  UNAIDED_LIMITATION_NOTE,
} from "./progress";
import type { AssignmentDoc, CaseDoc } from "./types";

const sourceCase: CaseDoc = {
  id: "case-1",
  coachId: "coach-asha",
  title: "Gym Churn",
  scenario: "Gym lost members after raising prices.",
  goals: [
    {
      id: "g-secret-1",
      text: "PRIVATE_GOAL_SEGMENT_MEMBERS",
      criterion: "PRIVATE_CRIT_1",
    },
    {
      id: "g-secret-2",
      text: "PRIVATE_GOAL_CHECK_COSTS",
      criterion: "PRIVATE_CRIT_2",
    },
    {
      id: "g-secret-3",
      text: "PRIVATE_GOAL_TEST_ASSUMPTION",
      criterion: "PRIVATE_CRIT_3",
    },
  ],
  createdAt: "2026-12-20T09:00:00.000Z",
};

const transferCase: CaseDoc = {
  ...sourceCase,
  id: "case-2",
  title: "Cafe Pricing",
  scenario: "Cafe raised espresso prices.",
  kind: "transfer",
  sourceAssignmentId: "assign-1",
  createdAt: "2026-12-21T09:00:00.000Z",
};

const reviewedSource: AssignmentDoc = {
  id: "assign-1",
  caseId: "case-1",
  learnerId: "learner-ravi",
  status: "reviewed",
  goalMarks: {
    "g-secret-1": "not_yet",
    "g-secret-2": "met",
    "g-secret-3": "not_yet",
  },
  review: {
    "g-secret-1": {
      initialRating: "not_demonstrated",
      revisedRating: "demonstrated",
      explanation: "Improved after AI probe.",
    },
    "g-secret-2": {
      initialRating: "demonstrated",
      revisedRating: "demonstrated",
      explanation: "Strong from the start.",
    },
    "g-secret-3": {
      initialRating: "partially_demonstrated",
      revisedRating: "partially_demonstrated",
      explanation: "Partial evidence plan.",
    },
  },
  reviewedAt: "2026-12-20T12:00:00.000Z",
  createdAt: "2026-12-20T10:00:00.000Z",
};

const reviewedTransfer: AssignmentDoc = {
  id: "assign-2",
  caseId: "case-2",
  learnerId: "learner-ravi",
  status: "reviewed",
  kind: "transfer",
  sourceAssignmentId: "assign-1",
  goalMarks: {
    "g-secret-1": "met",
    "g-secret-2": "met",
    "g-secret-3": "not_yet",
  },
  transferReview: {
    "g-secret-1": {
      rating: "demonstrated",
      explanation: "Applied independently.",
    },
    "g-secret-2": {
      rating: "demonstrated",
      explanation: "Consistent cost check.",
    },
    "g-secret-3": {
      rating: "partially_demonstrated",
      explanation: "Still partial.",
    },
  },
  reviewedAt: "2026-12-21T12:00:00.000Z",
  createdAt: "2026-12-21T10:00:00.000Z",
};

describe("buildProgressComparison", () => {
  it("calculates stage counts, keeps Partially Demonstrated visible, and shows goal text for coach", () => {
    const view = buildProgressComparison({
      sourceCase,
      sourceAssignment: reviewedSource,
      transferCase,
      transferAssignment: reviewedTransfer,
      learnerName: "Ravi",
      audience: "coach",
    });

    expect(view.rows).toEqual([
      {
        label: "PRIVATE_GOAL_SEGMENT_MEMBERS",
        initial: "not_demonstrated",
        revised: "demonstrated",
        transfer: "demonstrated",
      },
      {
        label: "PRIVATE_GOAL_CHECK_COSTS",
        initial: "demonstrated",
        revised: "demonstrated",
        transfer: "demonstrated",
      },
      {
        label: "PRIVATE_GOAL_TEST_ASSUMPTION",
        initial: "partially_demonstrated",
        revised: "partially_demonstrated",
        transfer: "partially_demonstrated",
      },
    ]);

    expect(view.initialSummary).toEqual({
      demonstrated: 1,
      partiallyDemonstrated: 1,
      notDemonstrated: 1,
      total: 3,
    });
    expect(view.revisedSummary).toEqual({
      demonstrated: 2,
      partiallyDemonstrated: 1,
      notDemonstrated: 0,
      total: 3,
    });
    expect(view.transferSummary).toEqual({
      demonstrated: 2,
      partiallyDemonstrated: 1,
      notDemonstrated: 0,
      total: 3,
    });
    expect(view.initialVsTransferDelta).toBe(1);
    expect(PROGRESS_SIGNAL_LABEL).toBe(
      "One transfer case is a signal, not proof of improvement.",
    );
    expect(UNAIDED_LIMITATION_NOTE).toContain("no AI help inside ThinkLoop");
  });

  it("uses Area 1/2/3 labels for learner and strips private goal text, criteria, and IDs", () => {
    const view = buildProgressComparison({
      sourceCase,
      sourceAssignment: reviewedSource,
      transferCase,
      transferAssignment: reviewedTransfer,
      learnerName: "",
      audience: "learner",
    });

    expect(view.rows.map((r) => r.label)).toEqual([
      "Area 1",
      "Area 2",
      "Area 3",
    ]);
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("PRIVATE_");
    expect(serialized).not.toContain("g-secret");
    expect(serialized).not.toContain("criterion");
  });

  it('shows "pending" for missing/unreviewed stages, never zero', () => {
    const pendingTransfer = buildProgressComparison({
      sourceCase,
      sourceAssignment: reviewedSource,
      transferCase: null,
      transferAssignment: null,
      learnerName: "Ravi",
      audience: "coach",
    });

    expect(pendingTransfer.initialSummary).not.toBe("pending");
    expect(pendingTransfer.transferSummary).toBe("pending");
    expect(pendingTransfer.initialVsTransferDelta).toBe("pending");
    expect(pendingTransfer.rows.every((r) => r.transfer === "pending")).toBe(
      true,
    );

    const pendingSource = buildProgressComparison({
      sourceCase,
      sourceAssignment: {
        ...reviewedSource,
        status: "revised",
        review: undefined,
      },
      transferCase: null,
      transferAssignment: null,
      learnerName: "Ravi",
      audience: "learner",
    });

    expect(pendingSource.initialSummary).toBe("pending");
    expect(pendingSource.revisedSummary).toBe("pending");
    expect(pendingSource.transferSummary).toBe("pending");
    expect(pendingSource.initialVsTransferDelta).toBe("pending");
  });
});
