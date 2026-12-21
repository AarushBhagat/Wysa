import type { Firestore } from "firebase-admin/firestore";
import { buildProbePrompt, validateProbingQuestionsResponse } from "./ai-probe";
import type { ParseResult } from "./cases";
import {
  formatInitialAnswerText,
  parseInitialAnswerInput,
  toLearnerAssignmentDetailView,
  type RawInitialAnswerInput,
} from "./entries";
import { getUserById } from "./firestore-cases";
import type { ProbeGeneratorFn } from "./gemini";
import { isTransferAssignment } from "./transfer";
import type {
  AssignmentDoc,
  CaseDoc,
  EntryDoc,
  LearnerAssignmentDetailView,
} from "./types";

export interface SubmitEntrySuccess {
  entry: EntryDoc;
  coachId: string;
  isTransfer?: boolean;
}

export interface GenerateQuestionsSuccess {
  entries: EntryDoc[];
  coachId: string;
}

export async function getLearnerAssignmentDetail(
  db: Firestore,
  learnerId: string,
  assignmentId: string,
): Promise<LearnerAssignmentDetailView | null> {
  const assignmentRef = db.collection("assignments").doc(assignmentId);
  const assignmentSnap = await assignmentRef.get();
  if (!assignmentSnap.exists) return null;

  const assignment: AssignmentDoc = {
    id: assignmentSnap.id,
    ...(assignmentSnap.data() as Omit<AssignmentDoc, "id">),
  };

  if (assignment.learnerId !== learnerId) return null;

  const [caseSnap, entriesSnap] = await Promise.all([
    db.collection("cases").doc(assignment.caseId).get(),
    assignmentRef.collection("entries").get(),
  ]);

  if (!caseSnap.exists) return null;

  const caseDoc: CaseDoc = {
    id: caseSnap.id,
    ...(caseSnap.data() as Omit<CaseDoc, "id">),
  };

  const entries: EntryDoc[] = entriesSnap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<EntryDoc, "id">),
  }));

  return toLearnerAssignmentDetailView(assignment, caseDoc, entries);
}

export async function submitInitialAnswer(
  db: Firestore,
  learnerId: string,
  assignmentId: string,
  raw: RawInitialAnswerInput,
  now: string = new Date().toISOString(),
): Promise<ParseResult<SubmitEntrySuccess>> {
  const parsed = parseInitialAnswerInput(raw);
  if (!parsed.ok) return parsed;

  const learner = await getUserById(db, learnerId);
  if (!learner || learner.role !== "learner") {
    return { ok: false, error: "Learner account not found." };
  }

  const assignmentRef = db.collection("assignments").doc(assignmentId);

  try {
    return await db.runTransaction(async (tx) => {
      const assignmentSnap = await tx.get(assignmentRef);
      if (!assignmentSnap.exists) {
        return { ok: false, error: "Assignment not found." };
      }

      const assignment = assignmentSnap.data() as Omit<AssignmentDoc, "id">;
      if (assignment.learnerId !== learnerId) {
        return {
          ok: false,
          error: "You can only answer your own assignments.",
        };
      }

      const entriesCol = assignmentRef.collection("entries");
      const existingInitial = await tx.get(
        entriesCol.where("type", "==", "initial_answer"),
      );
      if (assignment.status !== "assigned" || !existingInitial.empty) {
        return {
          ok: false,
          error:
            "Your first answer is already locked because it is your unaided baseline.",
        };
      }

      const caseSnap = await tx.get(
        db.collection("cases").doc(assignment.caseId),
      );
      if (!caseSnap.exists) {
        return { ok: false, error: "Associated case was not found." };
      }
      const caseData = caseSnap.data() as Omit<CaseDoc, "id">;

      const entryRef = entriesCol.doc();
      const entryData: Omit<EntryDoc, "id"> = {
        type: "initial_answer",
        text: formatInitialAnswerText(parsed.data),
        createdAt: now,
      };

      tx.set(entryRef, entryData);
      tx.update(assignmentRef, { status: "answered" });

      return {
        ok: true,
        data: {
          entry: { id: entryRef.id, ...entryData },
          coachId: caseData.coachId,
          isTransfer: isTransferAssignment(
            { kind: assignment.kind },
            { kind: caseData.kind },
          ),
        },
      };
    });
  } catch {
    return {
      ok: false,
      error: "Could not save your answer. Your text is safe—please try again.",
    };
  }
}

/**
 * Calls the injected Gemini generator outside the transaction, validates the
 * JSON strictly, and appends 1-2 `ai_question` entries atomically.
 * On any failure, the learner's initial answer and `answered` status stay intact.
 */
export async function generateAndSaveProbingQuestions(
  db: Firestore,
  generate: ProbeGeneratorFn,
  learnerId: string,
  assignmentId: string,
  now: string = new Date().toISOString(),
): Promise<ParseResult<GenerateQuestionsSuccess>> {
  const learner = await getUserById(db, learnerId);
  if (!learner || learner.role !== "learner") {
    return { ok: false, error: "Learner account not found." };
  }

  const assignmentRef = db.collection("assignments").doc(assignmentId);
  const assignmentSnap = await assignmentRef.get();
  if (!assignmentSnap.exists) {
    return { ok: false, error: "Assignment not found." };
  }

  const assignment = assignmentSnap.data() as Omit<AssignmentDoc, "id">;
  if (assignment.learnerId !== learnerId) {
    return { ok: false, error: "You can only access your own assignments." };
  }
  if (assignment.status !== "answered") {
    return {
      ok: false,
      error: "Follow-up questions can only be generated once after your first answer.",
    };
  }

  const [caseSnap, entriesSnap] = await Promise.all([
    db.collection("cases").doc(assignment.caseId).get(),
    assignmentRef.collection("entries").get(),
  ]);

  if (!caseSnap.exists) {
    return { ok: false, error: "Associated case was not found." };
  }
  const caseData = caseSnap.data() as Omit<CaseDoc, "id">;

  if (
    isTransferAssignment(
      { kind: assignment.kind },
      { kind: caseData.kind },
    )
  ) {
    return {
      ok: false,
      error:
        "Follow-up questions are disabled on independent transfer challenges.",
    };
  }

  const entries: EntryDoc[] = entriesSnap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<EntryDoc, "id">),
  }));

  if (entries.some((e) => e.type === "ai_question")) {
    return {
      ok: false,
      error: "Follow-up questions have already been generated for this assignment.",
    };
  }

  const initialEntry = entries.find((e) => e.type === "initial_answer");
  if (!initialEntry) {
    return {
      ok: false,
      error: "Submit your first answer before generating follow-up questions.",
    };
  }

  const prompt = buildProbePrompt({
    scenario: caseData.scenario,
    initialAnswerText: initialEntry.text,
    goals: caseData.goals,
  });

  let rawResponse: string;
  try {
    rawResponse = await generate(prompt);
  } catch {
    return {
      ok: false,
      error:
        "Your first answer is saved, but we could not generate follow-up questions right now. Please retry.",
    };
  }

  const validated = validateProbingQuestionsResponse(
    rawResponse,
    caseData.goals,
  );
  if (!validated.ok) {
    return {
      ok: false,
      error:
        "Your first answer is saved, but the follow-up questions failed validation. Please retry.",
    };
  }

  const baseMs = Date.parse(now);
  const safeBaseMs = Number.isNaN(baseMs) ? Date.now() : baseMs;

  try {
    return await db.runTransaction(async (tx) => {
      const freshSnap = await tx.get(assignmentRef);
      if (!freshSnap.exists) {
        return { ok: false, error: "Assignment not found." };
      }
      const freshAssignment = freshSnap.data() as Omit<AssignmentDoc, "id">;
      if (freshAssignment.learnerId !== learnerId) {
        return { ok: false, error: "You can only access your own assignments." };
      }

      const entriesCol = assignmentRef.collection("entries");
      const existingQuestions = await tx.get(
        entriesCol.where("type", "==", "ai_question"),
      );
      if (freshAssignment.status !== "answered" || !existingQuestions.empty) {
        return {
          ok: false,
          error:
            "Follow-up questions have already been generated for this assignment.",
        };
      }

      const savedEntries: EntryDoc[] = [];
      for (let i = 0; i < validated.data.length; i++) {
        const q = validated.data[i];
        const entryRef = entriesCol.doc();
        const entryData: Omit<EntryDoc, "id"> = {
          type: "ai_question",
          text: q.question,
          goalId: q.goalId,
          createdAt: new Date(safeBaseMs + i).toISOString(),
        };
        tx.set(entryRef, entryData);
        savedEntries.push({ id: entryRef.id, ...entryData });
      }

      tx.update(assignmentRef, { status: "probed" });

      return {
        ok: true,
        data: {
          entries: savedEntries,
          coachId: caseData.coachId,
        },
      };
    });
  } catch {
    return {
      ok: false,
      error:
        "Your first answer is saved, but saving the follow-up questions failed. Please retry.",
    };
  }
}

/**
 * Appends a single learner revision once probing questions exist.
 * Never overwrites the initial answer, AI questions, or any existing revision.
 */
export async function submitLearnerRevision(
  db: Firestore,
  learnerId: string,
  assignmentId: string,
  raw: RawInitialAnswerInput,
  now: string = new Date().toISOString(),
): Promise<ParseResult<SubmitEntrySuccess>> {
  const parsed = parseInitialAnswerInput(raw);
  if (!parsed.ok) return parsed;

  const learner = await getUserById(db, learnerId);
  if (!learner || learner.role !== "learner") {
    return { ok: false, error: "Learner account not found." };
  }

  const assignmentRef = db.collection("assignments").doc(assignmentId);

  try {
    return await db.runTransaction(async (tx) => {
      const assignmentSnap = await tx.get(assignmentRef);
      if (!assignmentSnap.exists) {
        return { ok: false, error: "Assignment not found." };
      }

      const assignment = assignmentSnap.data() as Omit<AssignmentDoc, "id">;
      if (assignment.learnerId !== learnerId) {
        return {
          ok: false,
          error: "You can only revise your own assignments.",
        };
      }

      const entriesCol = assignmentRef.collection("entries");
      const existingRevision = await tx.get(
        entriesCol.where("type", "==", "learner_revision"),
      );
      if (!existingRevision.empty) {
        return {
          ok: false,
          error: "You have already submitted your revision.",
        };
      }
      if (assignment.status !== "probed") {
        return {
          ok: false,
          error:
            "Please wait for follow-up questions before submitting your revision.",
        };
      }

      const caseSnap = await tx.get(
        db.collection("cases").doc(assignment.caseId),
      );
      if (!caseSnap.exists) {
        return { ok: false, error: "Associated case was not found." };
      }
      const caseData = caseSnap.data() as Omit<CaseDoc, "id">;

      if (
        isTransferAssignment(
          { kind: assignment.kind },
          { kind: caseData.kind },
        )
      ) {
        return {
          ok: false,
          error:
            "Revisions are disabled on independent transfer challenges.",
        };
      }

      const entryRef = entriesCol.doc();
      const entryData: Omit<EntryDoc, "id"> = {
        type: "learner_revision",
        text: formatInitialAnswerText(parsed.data),
        createdAt: now,
      };

      tx.set(entryRef, entryData);
      tx.update(assignmentRef, { status: "revised" });

      return {
        ok: true,
        data: {
          entry: { id: entryRef.id, ...entryData },
          coachId: caseData.coachId,
          isTransfer: false,
        },
      };
    });
  } catch {
    return {
      ok: false,
      error: "Could not save your revision. Your text is safe—please try again.",
    };
  }
}
