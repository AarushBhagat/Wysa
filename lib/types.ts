export type UserRole = "coach" | "learner";

export interface User {
  id: string;
  name: string;
  role: UserRole;
}

export interface Goal {
  id: string;
  text: string;
  criterion?: string;
  criterionAddedAt?: string;
}

export type CaseKind = "standard" | "transfer";

export interface CaseDoc {
  id: string;
  coachId: string;
  title: string;
  scenario: string;
  goals: Goal[];
  kind?: CaseKind;
  sourceAssignmentId?: string;
  createdAt: string;
}

export interface LearnerCaseView {
  id: string;
  title: string;
  scenario: string;
}

export type AssignmentStatus =
  | "assigned"
  | "answered"
  | "probed"
  | "revised"
  | "reviewed";

export type GoalMark = "met" | "not_yet";

export type GoalRating =
  | "not_demonstrated"
  | "partially_demonstrated"
  | "demonstrated";

export interface GoalReviewItem {
  initialRating: GoalRating;
  revisedRating: GoalRating;
  explanation: string;
}

export interface TransferGoalReviewItem {
  rating: GoalRating;
  explanation: string;
}

export interface AssignmentDoc {
  id: string;
  caseId: string;
  learnerId: string;
  status: AssignmentStatus;
  goalMarks: Record<string, GoalMark>;
  kind?: CaseKind;
  sourceAssignmentId?: string;
  transferAssignmentId?: string;
  review?: Record<string, GoalReviewItem>;
  transferReview?: Record<string, TransferGoalReviewItem>;
  reviewedAt?: string;
  createdAt: string;
}

export interface CoachAssignmentView {
  id: string;
  caseId: string;
  caseTitle: string;
  learnerId: string;
  learnerName: string;
  status: AssignmentStatus;
  kind: CaseKind;
  sourceAssignmentId?: string;
  transferAssignmentId?: string;
  createdAt: string;
}

export interface LearnerAssignmentView {
  id: string;
  case: LearnerCaseView;
  status: AssignmentStatus;
  kind: CaseKind;
  createdAt: string;
}

export type EntryType =
  | "initial_answer"
  | "ai_question"
  | "learner_revision"
  | "coach_feedback";

export interface EntryDoc {
  id: string;
  type: EntryType;
  text: string;
  goalId?: string;
  createdAt: string;
}

export interface LearnerEntryView {
  id: string;
  type: EntryType;
  text: string;
  createdAt: string;
}

export interface LearnerFeedbackItem {
  label: string;
  initialRating: GoalRating;
  revisedRating: GoalRating;
  explanation: string;
}

export interface LearnerTransferFeedbackItem {
  label: string;
  rating: GoalRating;
  explanation: string;
}

export interface LearnerAssignmentDetailView {
  id: string;
  case: LearnerCaseView;
  status: AssignmentStatus;
  kind: CaseKind;
  createdAt: string;
  entries: LearnerEntryView[];
  feedback: LearnerFeedbackItem[] | null;
  transferFeedback: LearnerTransferFeedbackItem[] | null;
}
