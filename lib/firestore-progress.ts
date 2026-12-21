import type { Firestore } from "firebase-admin/firestore";
import { listCasesForCoach, listLearners } from "./firestore-cases";
import { buildProgressComparison, type ProgressPairView } from "./progress";
import { isTransferAssignment } from "./transfer";
import type { AssignmentDoc, CaseDoc } from "./types";

function sortPairsNewestFirst(pairs: ProgressPairView[]): ProgressPairView[] {
  return pairs;
}

export async function listProgressPairsForCoach(
  db: Firestore,
  coachId: string,
): Promise<ProgressPairView[]> {
  const [cases, learners, assignmentsSnap] = await Promise.all([
    listCasesForCoach(db, coachId),
    listLearners(db),
    db.collection("assignments").get(),
  ]);

  const caseById = new Map(cases.map((c) => [c.id, c]));
  const learnerById = new Map(learners.map((l) => [l.id, l]));

  const assignmentById = new Map<string, AssignmentDoc>();
  const coachAssignments: AssignmentDoc[] = [];

  for (const doc of assignmentsSnap.docs) {
    const assignment: AssignmentDoc = {
      id: doc.id,
      ...(doc.data() as Omit<AssignmentDoc, "id">),
    };
    if (!caseById.has(assignment.caseId)) continue;
    assignmentById.set(assignment.id, assignment);
    coachAssignments.push(assignment);
  }

  coachAssignments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pairs: ProgressPairView[] = [];
  for (const assignment of coachAssignments) {
    const sourceCase = caseById.get(assignment.caseId);
    if (!sourceCase) continue;
    if (isTransferAssignment(assignment, sourceCase)) continue;

    // Include reviewed assignments or assignments that already have a linked transfer.
    if (assignment.status !== "reviewed" && !assignment.transferAssignmentId) {
      continue;
    }

    const transferAssignment = assignment.transferAssignmentId
      ? (assignmentById.get(assignment.transferAssignmentId) ?? null)
      : null;
    const transferCase = transferAssignment
      ? (caseById.get(transferAssignment.caseId) ?? null)
      : null;

    pairs.push(
      buildProgressComparison({
        sourceCase,
        sourceAssignment: assignment,
        transferCase,
        transferAssignment,
        learnerName: learnerById.get(assignment.learnerId)?.name ?? assignment.learnerId,
        audience: "coach",
      }),
    );
  }

  return sortPairsNewestFirst(pairs);
}

/**
 * Returns only this learner's progress pairs, projected with "Area N" labels
 * so private goals, criteria, and goal IDs never leave the server boundary.
 */
export async function listProgressPairsForLearner(
  db: Firestore,
  learnerId: string,
): Promise<ProgressPairView[]> {
  const snap = await db
    .collection("assignments")
    .where("learnerId", "==", learnerId)
    .get();

  const assignments: AssignmentDoc[] = snap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<AssignmentDoc, "id">),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const assignmentById = new Map(assignments.map((a) => [a.id, a]));
  const uniqueCaseIds = [...new Set(assignments.map((a) => a.caseId))];
  const caseSnaps = await Promise.all(
    uniqueCaseIds.map((id) => db.collection("cases").doc(id).get()),
  );

  const caseById = new Map<string, CaseDoc>();
  for (const caseSnap of caseSnaps) {
    if (!caseSnap.exists) continue;
    caseById.set(caseSnap.id, {
      id: caseSnap.id,
      ...(caseSnap.data() as Omit<CaseDoc, "id">),
    });
  }

  const pairs: ProgressPairView[] = [];
  for (const assignment of assignments) {
    const sourceCase = caseById.get(assignment.caseId);
    if (!sourceCase) continue;
    if (isTransferAssignment(assignment, sourceCase)) continue;

    if (assignment.status !== "reviewed" && !assignment.transferAssignmentId) {
      continue;
    }

    const transferAssignment = assignment.transferAssignmentId
      ? (assignmentById.get(assignment.transferAssignmentId) ?? null)
      : null;
    const transferCase = transferAssignment
      ? (caseById.get(transferAssignment.caseId) ?? null)
      : null;

    pairs.push(
      buildProgressComparison({
        sourceCase,
        sourceAssignment: assignment,
        transferCase,
        transferAssignment,
        learnerName: "",
        audience: "learner",
      }),
    );
  }

  return sortPairsNewestFirst(pairs);
}
