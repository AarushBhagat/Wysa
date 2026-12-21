import { randomUUID } from "node:crypto";
import type {
  AssignmentDoc,
  CaseDoc,
  Goal,
  LearnerAssignmentView,
  LearnerCaseView,
} from "./types";

export const MAX_GOALS_PER_CASE = 5;

export interface RawGoalInput {
  text: string;
  criterion: string;
}

export interface RawCaseInput {
  title: string;
  scenario: string;
  goals: RawGoalInput[];
}

export interface ParsedCaseInput {
  title: string;
  scenario: string;
  goals: Goal[];
}

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function parseCaseInput(
  raw: RawCaseInput,
  makeId: () => string = () => randomUUID(),
  now: string = new Date().toISOString(),
): ParseResult<ParsedCaseInput> {
  const title = raw.title.trim();
  const scenario = raw.scenario.trim();

  if (!title) {
    return { ok: false, error: "Please enter a short case title." };
  }
  if (!scenario) {
    return { ok: false, error: "Please enter a business scenario." };
  }

  // Drop rows where both goal text and criterion are blank.
  const nonEmptyRows = raw.goals
    .map((row) => ({
      text: row.text.trim(),
      criterion: row.criterion.trim(),
    }))
    .filter((row) => row.text.length > 0 || row.criterion.length > 0);

  if (nonEmptyRows.length === 0) {
    return {
      ok: false,
      error: "Please add at least one private thinking goal with a criterion.",
    };
  }
  if (nonEmptyRows.length > MAX_GOALS_PER_CASE) {
    return {
      ok: false,
      error: `Please keep private thinking goals to at most ${MAX_GOALS_PER_CASE}.`,
    };
  }

  for (let i = 0; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i];
    if (!row.text) {
      return {
        ok: false,
        error: `Goal ${i + 1} is missing its private goal text.`,
      };
    }
    if (!row.criterion) {
      return {
        ok: false,
        error: `Goal ${i + 1} needs a criterion describing what "Demonstrated" looks like.`,
      };
    }
  }

  const goals: Goal[] = nonEmptyRows.map((row) => ({
    id: makeId(),
    text: row.text,
    criterion: row.criterion,
    criterionAddedAt: now,
  }));

  return {
    ok: true,
    data: { title, scenario, goals },
  };
}

/**
 * Adds criteria ONLY to goals that currently have no criterion.
 * Never modifies goal IDs, goal text, or previously set criteria.
 */
export function applyMissingCriteria(
  existingGoals: Goal[],
  criteriaByGoalId: Record<string, string>,
  now: string = new Date().toISOString(),
): ParseResult<{ goals: Goal[]; addedCount: number }> {
  let addedCount = 0;

  const updatedGoals = existingGoals.map((goal) => {
    const alreadyHasCriterion = Boolean(goal.criterion?.trim());
    if (alreadyHasCriterion) {
      return goal;
    }
    const incoming = (criteriaByGoalId[goal.id] ?? "").trim();
    if (!incoming) {
      return goal;
    }
    addedCount += 1;
    return {
      ...goal,
      criterion: incoming,
      criterionAddedAt: now,
    };
  });

  if (addedCount === 0) {
    const anyMissing = existingGoals.some((g) => !g.criterion?.trim());
    if (!anyMissing) {
      return {
        ok: false,
        error: "All goals already have criteria and are locked.",
      };
    }
    return {
      ok: false,
      error: "Please enter a criterion for at least one goal missing one.",
    };
  }

  return {
    ok: true,
    data: { goals: updatedGoals, addedCount },
  };
}

export function buildCaseRecord(
  input: ParsedCaseInput,
  coachId: string,
  now: string = new Date().toISOString(),
): Omit<CaseDoc, "id"> {
  return {
    coachId,
    title: input.title,
    scenario: input.scenario,
    goals: input.goals.map((g) => {
      const goal: Goal = { id: g.id, text: g.text };
      if (g.criterion !== undefined) goal.criterion = g.criterion;
      if (g.criterionAddedAt !== undefined) {
        goal.criterionAddedAt = g.criterionAddedAt;
      }
      return goal;
    }),
    createdAt: now,
  };
}

export function buildAssignmentRecord(
  caseId: string,
  learnerId: string,
  now: string = new Date().toISOString(),
): Omit<AssignmentDoc, "id"> {
  return {
    caseId,
    learnerId,
    status: "assigned",
    goalMarks: {},
    createdAt: now,
  };
}

/**
 * Explicit allowlist projection for learner-facing payloads.
 * Private goals and criteria must never be passed to learner views or client components.
 */
export function toLearnerCaseView(caseDoc: CaseDoc): LearnerCaseView {
  return {
    id: caseDoc.id,
    title: caseDoc.title,
    scenario: caseDoc.scenario,
  };
}

export function toLearnerAssignmentView(
  assignment: AssignmentDoc,
  caseDoc: CaseDoc,
): LearnerAssignmentView {
  return {
    id: assignment.id,
    case: toLearnerCaseView(caseDoc),
    status: assignment.status,
    kind: assignment.kind ?? caseDoc.kind ?? "standard",
    createdAt: assignment.createdAt,
  };
}
