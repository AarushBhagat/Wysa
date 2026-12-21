import type { ParseResult } from "./cases";
import type { AssignmentDoc, CaseDoc, Goal } from "./types";

export interface RawTransferCaseInput {
  title: string;
  scenario: string;
}

export interface ParsedTransferCaseInput {
  title: string;
  scenario: string;
}

function normalizeScenarioForComparison(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export function isTransferAssignment(
  assignment: Pick<AssignmentDoc, "kind">,
  caseDoc?: Pick<CaseDoc, "kind">,
): boolean {
  return assignment.kind === "transfer" || caseDoc?.kind === "transfer";
}

export function getMissingCriteriaCount(goals: Goal[]): number {
  return goals.filter((g) => !g.criterion?.trim()).length;
}

export function canCreateTransferCase(
  sourceAssignment: AssignmentDoc,
  sourceCase: CaseDoc,
): ParseResult<{ eligible: true }> {
  if (isTransferAssignment(sourceAssignment, sourceCase)) {
    return {
      ok: false,
      error: "Cannot create a transfer case from another transfer case.",
    };
  }
  if (sourceAssignment.status !== "reviewed") {
    return {
      ok: false,
      error:
        "Publish feedback on this assignment before creating a transfer case.",
    };
  }
  if (sourceAssignment.transferAssignmentId) {
    return {
      ok: false,
      error: "A transfer case has already been created for this assignment.",
    };
  }
  const missingCount = getMissingCriteriaCount(sourceCase.goals);
  if (missingCount > 0) {
    return {
      ok: false,
      error: `Cannot create a transfer case while ${missingCount} ${missingCount === 1 ? "goal is" : "goals are"} missing criteria.`,
    };
  }
  if (sourceCase.goals.length === 0) {
    return {
      ok: false,
      error: "Cannot create a transfer case without goals.",
    };
  }
  return { ok: true, data: { eligible: true } };
}

export function parseTransferCaseInput(
  raw: RawTransferCaseInput,
  originalScenario: string,
): ParseResult<ParsedTransferCaseInput> {
  const title = raw.title.trim();
  const scenario = raw.scenario.trim();

  if (!title) {
    return { ok: false, error: "Please enter a title for the transfer case." };
  }
  if (!scenario) {
    return {
      ok: false,
      error: "Please enter a new scenario for the transfer case.",
    };
  }
  if (
    normalizeScenarioForComparison(scenario) ===
    normalizeScenarioForComparison(originalScenario)
  ) {
    return {
      ok: false,
      error:
        "The transfer scenario must be different from the original scenario.",
    };
  }

  return { ok: true, data: { title, scenario } };
}

/**
 * Copies the original case's goals and criteria verbatim and locked.
 */
export function buildTransferCaseRecord(
  sourceCase: CaseDoc,
  sourceAssignment: AssignmentDoc,
  input: ParsedTransferCaseInput,
  now: string = new Date().toISOString(),
): Omit<CaseDoc, "id"> {
  const copiedGoals: Goal[] = sourceCase.goals.map((g) => {
    const goal: Goal = { id: g.id, text: g.text };
    if (g.criterion !== undefined) goal.criterion = g.criterion;
    if (g.criterionAddedAt !== undefined) {
      goal.criterionAddedAt = g.criterionAddedAt;
    }
    return goal;
  });

  return {
    coachId: sourceCase.coachId,
    title: input.title,
    scenario: input.scenario,
    goals: copiedGoals,
    kind: "transfer",
    sourceAssignmentId: sourceAssignment.id,
    createdAt: now,
  };
}

export function buildTransferAssignmentRecord(
  transferCaseId: string,
  sourceAssignment: AssignmentDoc,
  now: string = new Date().toISOString(),
): Omit<AssignmentDoc, "id"> {
  return {
    caseId: transferCaseId,
    learnerId: sourceAssignment.learnerId,
    status: "assigned",
    goalMarks: {},
    kind: "transfer",
    sourceAssignmentId: sourceAssignment.id,
    createdAt: now,
  };
}
