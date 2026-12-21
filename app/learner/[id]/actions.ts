"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/firebase";
import {
  generateAndSaveProbingQuestions,
  submitInitialAnswer,
  submitLearnerRevision,
} from "@/lib/firestore-entries";
import { generateProbingQuestionsWithGemini } from "@/lib/gemini";

export interface AnswerActionState {
  error: string | null;
  submitted: boolean;
}

export async function submitInitialAnswerAction(
  learnerId: string,
  assignmentId: string,
  _prevState: AnswerActionState,
  formData: FormData,
): Promise<AnswerActionState> {
  const answer = String(formData.get("answer") ?? "");
  const reasoning = String(formData.get("reasoning") ?? "");

  const result = await submitInitialAnswer(db, learnerId, assignmentId, {
    answer,
    reasoning,
  });

  if (!result.ok) {
    return { error: result.error, submitted: false };
  }

  revalidatePath(`/learner/${learnerId}`);
  revalidatePath(`/learner/${learnerId}/assignments/${assignmentId}`);
  revalidatePath(`/learner/${learnerId}/progress`);
  revalidatePath(`/coach/${result.data.coachId}`);
  revalidatePath(`/coach/${result.data.coachId}/progress`);

  // Independent transfer challenges NEVER call Gemini or generate follow-up questions.
  if (result.data.isTransfer) {
    return { error: null, submitted: true };
  }

  // Initial answer is already durably saved and locked.
  // Trigger Gemini probing questions; on failure, keep the answer and allow retry.
  const probeResult = await generateAndSaveProbingQuestions(
    db,
    generateProbingQuestionsWithGemini,
    learnerId,
    assignmentId,
  );

  revalidatePath(`/learner/${learnerId}`);
  revalidatePath(`/learner/${learnerId}/assignments/${assignmentId}`);
  revalidatePath(`/coach/${result.data.coachId}`);

  if (!probeResult.ok) {
    return { error: probeResult.error, submitted: true };
  }

  return { error: null, submitted: true };
}

export async function retryProbingQuestionsAction(
  learnerId: string,
  assignmentId: string,
  _prevState: AnswerActionState,
): Promise<AnswerActionState> {
  const probeResult = await generateAndSaveProbingQuestions(
    db,
    generateProbingQuestionsWithGemini,
    learnerId,
    assignmentId,
  );

  revalidatePath(`/learner/${learnerId}`);
  revalidatePath(`/learner/${learnerId}/assignments/${assignmentId}`);

  if (!probeResult.ok) {
    return { error: probeResult.error, submitted: false };
  }

  revalidatePath(`/coach/${probeResult.data.coachId}`);
  return { error: null, submitted: true };
}

export async function submitRevisionAction(
  learnerId: string,
  assignmentId: string,
  _prevState: AnswerActionState,
  formData: FormData,
): Promise<AnswerActionState> {
  const answer = String(formData.get("answer") ?? "");
  const reasoning = String(formData.get("reasoning") ?? "");

  const result = await submitLearnerRevision(db, learnerId, assignmentId, {
    answer,
    reasoning,
  });

  if (!result.ok) {
    return { error: result.error, submitted: false };
  }

  revalidatePath(`/learner/${learnerId}`);
  revalidatePath(`/learner/${learnerId}/assignments/${assignmentId}`);
  revalidatePath(`/coach/${result.data.coachId}`);
  return { error: null, submitted: true };
}
