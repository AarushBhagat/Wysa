"use server";

import { revalidatePath } from "next/cache";
import { MAX_GOALS_PER_CASE, type RawGoalInput } from "@/lib/cases";
import { db } from "@/lib/firebase";
import {
  addMissingCriteriaForCoach,
  assignCaseForCoach,
  createCaseForCoach,
} from "@/lib/firestore-cases";
import {
  publishCoachReview,
  publishTransferReview,
} from "@/lib/firestore-reviews";
import { createTransferCaseForCoach } from "@/lib/firestore-transfer";
import type {
  RawGoalReviewInput,
  RawTransferGoalReviewInput,
} from "@/lib/reviews";

export interface ActionState {
  error: string | null;
  success: string | null;
}

export async function createCaseAction(
  coachId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const title = String(formData.get("title") ?? "");
  const scenario = String(formData.get("scenario") ?? "");

  const goalTexts = formData.getAll("goalText").map((v) => String(v));
  const goalCriteria = formData.getAll("goalCriterion").map((v) => String(v));
  const rowCount = Math.min(
    Math.max(goalTexts.length, goalCriteria.length),
    MAX_GOALS_PER_CASE + 1,
  );

  const goals: RawGoalInput[] = [];
  for (let i = 0; i < rowCount; i++) {
    goals.push({
      text: goalTexts[i] ?? "",
      criterion: goalCriteria[i] ?? "",
    });
  }

  const result = await createCaseForCoach(db, coachId, {
    title,
    scenario,
    goals,
  });

  if (!result.ok) {
    return { error: result.error, success: null };
  }

  revalidatePath(`/coach/${coachId}`);
  return { error: null, success: `Created case "${result.data.title}".` };
}

export async function addMissingCriteriaAction(
  coachId: string,
  caseId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const criteriaByGoalId: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("criterion:")) {
      const goalId = key.slice("criterion:".length);
      criteriaByGoalId[goalId] = String(value);
    }
  }

  const result = await addMissingCriteriaForCoach(
    db,
    coachId,
    caseId,
    criteriaByGoalId,
  );
  if (!result.ok) {
    return { error: result.error, success: null };
  }

  revalidatePath(`/coach/${coachId}`);
  return { error: null, success: "Saved missing criteria." };
}

export async function assignCaseAction(
  coachId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const caseId = String(formData.get("caseId") ?? "");
  const learnerId = String(formData.get("learnerId") ?? "");

  const result = await assignCaseForCoach(db, coachId, caseId, learnerId);
  if (!result.ok) {
    return { error: result.error, success: null };
  }

  revalidatePath(`/coach/${coachId}`);
  revalidatePath(`/learner/${learnerId}`);
  return { error: null, success: "Assigned case to learner." };
}

export async function publishReviewAction(
  coachId: string,
  assignmentId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const goalIds = formData.getAll("goalId").map((v) => String(v));
  const rawByGoalId: Record<string, RawGoalReviewInput> = {};

  for (const goalId of goalIds) {
    rawByGoalId[goalId] = {
      initialRating: String(formData.get(`initialRating:${goalId}`) ?? ""),
      revisedRating: String(formData.get(`revisedRating:${goalId}`) ?? ""),
      explanation: String(formData.get(`explanation:${goalId}`) ?? ""),
    };
  }

  const result = await publishCoachReview(
    db,
    coachId,
    assignmentId,
    rawByGoalId,
  );
  if (!result.ok) {
    return { error: result.error, success: null };
  }

  revalidatePath(`/coach/${coachId}`);
  revalidatePath(`/coach/${coachId}/reviews/${assignmentId}`);
  revalidatePath(`/coach/${coachId}/progress`);
  revalidatePath(`/learner/${result.data.learnerId}`);
  revalidatePath(`/learner/${result.data.learnerId}/progress`);
  revalidatePath(
    `/learner/${result.data.learnerId}/assignments/${assignmentId}`,
  );
  return { error: null, success: "Feedback published." };
}

export async function createTransferCaseAction(
  coachId: string,
  sourceAssignmentId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const title = String(formData.get("title") ?? "");
  const scenario = String(formData.get("scenario") ?? "");

  const result = await createTransferCaseForCoach(
    db,
    coachId,
    sourceAssignmentId,
    { title, scenario },
  );

  if (!result.ok) {
    return { error: result.error, success: null };
  }

  const learnerId = result.data.transferAssignment.learnerId;
  revalidatePath(`/coach/${coachId}`);
  revalidatePath(`/coach/${coachId}/reviews/${sourceAssignmentId}`);
  revalidatePath(`/coach/${coachId}/progress`);
  revalidatePath(`/learner/${learnerId}`);
  revalidatePath(`/learner/${learnerId}/progress`);
  return {
    error: null,
    success: `Created independent transfer challenge "${result.data.transferCase.title}".`,
  };
}

export async function publishTransferReviewAction(
  coachId: string,
  assignmentId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const goalIds = formData.getAll("goalId").map((v) => String(v));
  const rawByGoalId: Record<string, RawTransferGoalReviewInput> = {};

  for (const goalId of goalIds) {
    rawByGoalId[goalId] = {
      rating: String(formData.get(`rating:${goalId}`) ?? ""),
      explanation: String(formData.get(`explanation:${goalId}`) ?? ""),
    };
  }

  const result = await publishTransferReview(
    db,
    coachId,
    assignmentId,
    rawByGoalId,
  );
  if (!result.ok) {
    return { error: result.error, success: null };
  }

  revalidatePath(`/coach/${coachId}`);
  revalidatePath(`/coach/${coachId}/reviews/${assignmentId}`);
  revalidatePath(`/coach/${coachId}/progress`);
  revalidatePath(`/learner/${result.data.learnerId}`);
  revalidatePath(`/learner/${result.data.learnerId}/progress`);
  revalidatePath(
    `/learner/${result.data.learnerId}/assignments/${assignmentId}`,
  );
  return { error: null, success: "Transfer feedback published." };
}
