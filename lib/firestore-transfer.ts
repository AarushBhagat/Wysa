import type { Firestore } from "firebase-admin/firestore";
import type { ParseResult } from "./cases";
import { getUserById } from "./firestore-cases";
import {
  buildTransferAssignmentRecord,
  buildTransferCaseRecord,
  canCreateTransferCase,
  parseTransferCaseInput,
  type RawTransferCaseInput,
} from "./transfer";
import type { AssignmentDoc, CaseDoc } from "./types";

export interface CreateTransferSuccess {
  transferCase: CaseDoc;
  transferAssignment: AssignmentDoc;
}

/**
 * Creates a transfer case and assignment linked to a reviewed standard assignment.
 * Enforces coach ownership, all criteria present, non-identical scenario, and
 * at most one transfer case per source assignment inside a single transaction.
 */
export async function createTransferCaseForCoach(
  db: Firestore,
  coachId: string,
  sourceAssignmentId: string,
  raw: RawTransferCaseInput,
  now: string = new Date().toISOString(),
): Promise<ParseResult<CreateTransferSuccess>> {
  const cleanSourceId = sourceAssignmentId.trim();
  if (!cleanSourceId) {
    return { ok: false, error: "Source assignment ID is required." };
  }

  const coach = await getUserById(db, coachId);
  if (!coach || coach.role !== "coach") {
    return { ok: false, error: "Coach account not found." };
  }

  const sourceAssignmentRef = db.collection("assignments").doc(cleanSourceId);

  try {
    return await db.runTransaction(async (tx) => {
      const sourceAssignSnap = await tx.get(sourceAssignmentRef);
      if (!sourceAssignSnap.exists) {
        return { ok: false, error: "Source assignment not found." };
      }
      const sourceAssignment: AssignmentDoc = {
        id: sourceAssignSnap.id,
        ...(sourceAssignSnap.data() as Omit<AssignmentDoc, "id">),
      };

      const sourceCaseSnap = await tx.get(
        db.collection("cases").doc(sourceAssignment.caseId),
      );
      if (!sourceCaseSnap.exists) {
        return { ok: false, error: "Source case not found." };
      }
      const sourceCase: CaseDoc = {
        id: sourceCaseSnap.id,
        ...(sourceCaseSnap.data() as Omit<CaseDoc, "id">),
      };

      if (sourceCase.coachId !== coachId) {
        return {
          ok: false,
          error: "You can only create transfer cases for your own assignments.",
        };
      }

      const eligible = canCreateTransferCase(sourceAssignment, sourceCase);
      if (!eligible.ok) return eligible;

      const parsed = parseTransferCaseInput(raw, sourceCase.scenario);
      if (!parsed.ok) return parsed;

      const transferCaseRef = db.collection("cases").doc();
      const transferAssignRef = db.collection("assignments").doc();

      const transferCaseData = buildTransferCaseRecord(
        sourceCase,
        sourceAssignment,
        parsed.data,
        now,
      );
      const transferAssignData = buildTransferAssignmentRecord(
        transferCaseRef.id,
        sourceAssignment,
        now,
      );

      tx.set(transferCaseRef, transferCaseData);
      tx.set(transferAssignRef, transferAssignData);
      tx.update(sourceAssignmentRef, {
        transferAssignmentId: transferAssignRef.id,
      });

      return {
        ok: true,
        data: {
          transferCase: { id: transferCaseRef.id, ...transferCaseData },
          transferAssignment: {
            id: transferAssignRef.id,
            ...transferAssignData,
          },
        },
      };
    });
  } catch {
    return {
      ok: false,
      error:
        "Could not create the transfer case. Your text is safe—please try again.",
    };
  }
}
