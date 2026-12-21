import { toLearnerCaseView, type ParseResult } from "./cases";
import {
  toLearnerFeedbackView,
  toLearnerTransferFeedbackView,
} from "./reviews";
import type {
  AssignmentDoc,
  CaseDoc,
  EntryDoc,
  LearnerAssignmentDetailView,
  LearnerEntryView,
} from "./types";

const ANSWER_HEADER = "Answer:\n";
const REASONING_SEPARATOR = "\n\nReasoning:\n";

export interface RawInitialAnswerInput {
  answer: string;
  reasoning: string;
}

export interface ParsedInitialAnswer {
  answer: string;
  reasoning: string;
}

export function parseInitialAnswerInput(
  raw: RawInitialAnswerInput,
): ParseResult<ParsedInitialAnswer> {
  const answer = raw.answer.trim();
  const reasoning = raw.reasoning.trim();

  if (!answer) {
    return { ok: false, error: "Please enter your answer." };
  }
  if (!reasoning) {
    return {
      ok: false,
      error: "Please explain your reasoning before submitting.",
    };
  }

  return { ok: true, data: { answer, reasoning } };
}

export function formatInitialAnswerText(input: ParsedInitialAnswer): string {
  return `${ANSWER_HEADER}${input.answer}${REASONING_SEPARATOR}${input.reasoning}`;
}

export function parseInitialAnswerText(text: string): ParsedInitialAnswer | null {
  if (!text.startsWith(ANSWER_HEADER)) {
    return null;
  }
  const sepIndex = text.indexOf(REASONING_SEPARATOR, ANSWER_HEADER.length);
  if (sepIndex === -1) {
    return null;
  }
  return {
    answer: text.slice(ANSWER_HEADER.length, sepIndex),
    reasoning: text.slice(sepIndex + REASONING_SEPARATOR.length),
  };
}

/**
 * Explicit allowlist projection for learner-facing entries.
 * Never exposes private `goalId` references to the learner's browser.
 */
export function toLearnerEntryView(entry: EntryDoc): LearnerEntryView {
  return {
    id: entry.id,
    type: entry.type,
    text: entry.text,
    createdAt: entry.createdAt,
  };
}

/**
 * Explicit allowlist projection for the learner assignment detail payload.
 * Excludes private `goals`, `goalMarks`, and entry `goalId` fields.
 */
export function toLearnerAssignmentDetailView(
  assignment: AssignmentDoc,
  caseDoc: CaseDoc,
  entries: EntryDoc[],
): LearnerAssignmentDetailView {
  return {
    id: assignment.id,
    case: toLearnerCaseView(caseDoc),
    status: assignment.status,
    kind: assignment.kind ?? caseDoc.kind ?? "standard",
    createdAt: assignment.createdAt,
    entries: [...entries]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(toLearnerEntryView),
    feedback: toLearnerFeedbackView(assignment, caseDoc),
    transferFeedback: toLearnerTransferFeedbackView(assignment, caseDoc),
  };
}
