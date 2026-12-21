import type { Firestore } from "firebase-admin/firestore";
import type { ParseResult } from "./cases";
import { getUserById } from "./firestore-cases";
import {
  deriveGoalMarks,
  deriveTransferGoalMarks,
  formatCoachFeedbackEntryText,
  formatTransferFeedbackEntryText,
  parseReviewInput,
  parseTransferReviewInput,
  toLearnerFeedbackView,
  toLearnerTransferFeedbackView,
  type RawGoalReviewInput,
  type RawTransferGoalReviewInput,
} from "./reviews";
import { isTransferAssignment } from "./transfer";
import type {
  AssignmentDoc,
  AssignmentStatus,
  CaseDoc,
  CaseKind,
  EntryDoc,
  GoalReviewItem,
  TransferGoalReviewItem,
} from "./types";

export interface CoachReviewDetail {
  assignmentId: string;
  status: AssignmentStatus;
  kind: CaseKind;
  sourceAssignmentId: string | null;
  transferAssignmentId: string | null;
  createdAt: string;
  reviewedAt: string | null;
  learner: {
    id: string;
    name: string;
  };
  caseDoc: CaseDoc;
  entries: EntryDoc[];
  review: Record<string, GoalReviewItem> | null;
  transferReview: Record<string, TransferGoalReviewItem> | null;
}

export interface PublishReviewSuccess {
  learnerId: string;
  reviewedAt: string;
}

export async function getCoachReviewDetail(
  db: Firestore,
  coachId: string,
  assignmentId: string,
): Promise<CoachReviewDetail | null> {
  const coach = await getUserById(db, coachId);
  if (!coach || coach.role !== "coach") return null;

  const assignmentRef = db.collection("assignments").doc(assignmentId);
  const assignmentSnap = await assignmentRef.get();
  if (!assignmentSnap.exists) return null;

  const assignment: AssignmentDoc = {
    id: assignmentSnap.id,
    ...(assignmentSnap.data() as Omit<AssignmentDoc, "id">),
  };

  const [caseSnap, entriesSnap, learner] = await Promise.all([
    db.collection("cases").doc(assignment.caseId).get(),
    assignmentRef.collection("entries").get(),
    getUserById(db, assignment.learnerId),
  ]);

  if (!caseSnap.exists) return null;
  const caseDoc: CaseDoc = {
    id: caseSnap.id,
    ...(caseSnap.data() as Omit<CaseDoc, "id">),
  };

  if (caseDoc.coachId !== coachId) return null;

  const entries: EntryDoc[] = entriesSnap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<EntryDoc, "id">),
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    assignmentId: assignment.id,
    status: assignment.status,
    kind: assignment.kind ?? caseDoc.kind ?? "standard",
    sourceAssignmentId: assignment.sourceAssignmentId ?? null,
    transferAssignmentId: assignment.transferAssignmentId ?? null,
    createdAt: assignment.createdAt,
    reviewedAt: assignment.reviewedAt ?? null,
    learner: {
      id: assignment.learnerId,
      name: learner?.name ?? assignment.learnerId,
    },
    caseDoc,
    entries,
    review: assignment.review ?? null,
    transferReview: assignment.transferReview ?? null,
  };
}

/**
 * Publishes coach review ratings + explanations atomically for a standard assignment.
 */
export async function publishCoachReview(
  db: Firestore,
  coachId: string,
  assignmentId: string,
  rawByGoalId: Record<string, RawGoalReviewInput>,
  now: string = new Date().toISOString(),
): Promise<ParseResult<PublishReviewSuccess>> {
  const coach = await getUserById(db, coachId);
  if (!coach || coach.role !== "coach") {
    return { ok: false, error: "Coach account not found." };
  }

  const assignmentRef = db.collection("assignments").doc(assignmentId);

  try {
    return await db.runTransaction(async (tx) => {
      const assignmentSnap = await tx.get(assignmentRef);
      if (!assignmentSnap.exists) {
        return { ok: false, error: "Assignment not found." };
      }

      const assignment: AssignmentDoc = {
        id: assignmentSnap.id,
        ...(assignmentSnap.data() as Omit<AssignmentDoc, "id">),
      };

      const caseSnap = await tx.get(
        db.collection("cases").doc(assignment.caseId),
      );
      if (!caseSnap.exists) {
        return { ok: false, error: "Associated case was not found." };
      }
      const caseDoc: CaseDoc = {
        id: caseSnap.id,
        ...(caseSnap.data() as Omit<CaseDoc, "id">),
      };

      if (caseDoc.coachId !== coachId) {
        return {
          ok: false,
          error: "You can only review assignments for your own cases.",
        };
      }

      if (isTransferAssignment(assignment, caseDoc)) {
        return {
          ok: false,
          error: "Use transfer review for independent transfer challenges.",
        };
      }

      const entriesCol = assignmentRef.collection("entries");
      const existingFeedback = await tx.get(
        entriesCol.where("type", "==", "coach_feedback"),
      );
      if (assignment.status === "reviewed" || !existingFeedback.empty) {
        return {
          ok: false,
          error: "Feedback has already been published and is read-only.",
        };
      }
      if (assignment.status !== "revised") {
        return {
          ok: false,
          error:
            "Feedback can only be published after the learner submits their revision.",
        };
      }

      const parsed = parseReviewInput(caseDoc.goals, rawByGoalId);
      if (!parsed.ok) return parsed;

      const goalMarks = deriveGoalMarks(caseDoc.goals, parsed.data);
      const publishedDoc: AssignmentDoc = {
        ...assignment,
        status: "reviewed",
        goalMarks,
        review: parsed.data,
        reviewedAt: now,
      };
      const learnerFeedback = toLearnerFeedbackView(publishedDoc, caseDoc);
      const feedbackEntryText = formatCoachFeedbackEntryText(
        learnerFeedback ?? [],
      );

      const entryRef = entriesCol.doc();
      const entryData: Omit<EntryDoc, "id"> = {
        type: "coach_feedback",
        text: feedbackEntryText,
        createdAt: now,
      };

      tx.set(entryRef, entryData);
      tx.update(assignmentRef, {
        status: "reviewed",
        goalMarks,
        review: parsed.data,
        reviewedAt: now,
      });

      return {
        ok: true,
        data: {
          learnerId: assignment.learnerId,
          reviewedAt: now,
        },
      };
    });
  } catch {
    return {
      ok: false,
      error:
        "Could not publish feedback. Your ratings and explanations are still here—please try again.",
    };
  }
}

/**
 * Publishes a single unaided rating + explanation per goal for a transfer assignment.
 * Requires `status === "answered"` and no prior `coach_feedback` entry.
 */
export async function publishTransferReview(
  db: Firestore,
  coachId: string,
  assignmentId: string,
  rawByGoalId: Record<string, RawTransferGoalReviewInput>,
  now: string = new Date().toISOString(),
): Promise<ParseResult<PublishReviewSuccess>> {
  const coach = await getUserById(db, coachId);
  if (!coach || coach.role !== "coach") {
    return { ok: false, error: "Coach account not found." };
  }

  const assignmentRef = db.collection("assignments").doc(assignmentId);

  try {
    return await db.runTransaction(async (tx) => {
      const assignmentSnap = await tx.get(assignmentRef);
      if (!assignmentSnap.exists) {
        return { ok: false, error: "Assignment not found." };
      }

      const assignment: AssignmentDoc = {
        id: assignmentSnap.id,
        ...(assignmentSnap.data() as Omit<AssignmentDoc, "id">),
      };

      const caseSnap = await tx.get(
        db.collection("cases").doc(assignment.caseId),
      );
      if (!caseSnap.exists) {
        return { ok: false, error: "Associated case was not found." };
      }
      const caseDoc: CaseDoc = {
        id: caseSnap.id,
        ...(caseSnap.data() as Omit<CaseDoc, "id">),
      };

      if (caseDoc.coachId !== coachId) {
        return {
          ok: false,
          error: "You can only review assignments for your own cases.",
        };
      }

      if (!isTransferAssignment(assignment, caseDoc)) {
        return {
          ok: false,
          error: "This assignment is not a transfer challenge.",
        };
      }

      const entriesCol = assignmentRef.collection("entries");
      const existingFeedback = await tx.get(
        entriesCol.where("type", "==", "coach_feedback"),
      );
      if (assignment.status === "reviewed" || !existingFeedback.empty) {
        return {
          ok: false,
          error: "Feedback has already been published and is read-only.",
        };
      }
      if (assignment.status !== "answered") {
        return {
          ok: false,
          error:
            "Feedback can only be published after the learner submits their independent response.",
        };
      }

      const parsed = parseTransferReviewInput(caseDoc.goals, rawByGoalId);
      if (!parsed.ok) return parsed;

      const goalMarks = deriveTransferGoalMarks(caseDoc.goals, parsed.data);
      const publishedDoc: AssignmentDoc = {
        ...assignment,
        status: "reviewed",
        goalMarks,
        transferReview: parsed.data,
        reviewedAt: now,
      };
      const learnerFeedback = toLearnerTransferFeedbackView(
        publishedDoc,
        caseDoc,
      );
      const feedbackEntryText = formatTransferFeedbackEntryText(
        learnerFeedback ?? [],
      );

      const entryRef = entriesCol.doc();
      const entryData: Omit<EntryDoc, "id"> = {
        type: "coach_feedback",
        text: feedbackEntryText,
        createdAt: now,
      };

      tx.set(entryRef, entryData);
      tx.update(assignmentRef, {
        status: "reviewed",
        goalMarks,
        transferReview: parsed.data,
        reviewedAt: now,
      });

      return {
        ok: true,
        data: {
          learnerId: assignment.learnerId,
          reviewedAt: now,
        },
      };
    });
  } catch {
    return {
      ok: false,
      error:
        "Could not publish feedback. Your ratings and explanations are still here—please try again.",
    };
  }
}
