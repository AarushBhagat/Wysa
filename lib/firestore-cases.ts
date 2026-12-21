import type { Firestore } from "firebase-admin/firestore";
import {
  applyMissingCriteria,
  buildAssignmentRecord,
  buildCaseRecord,
  parseCaseInput,
  toLearnerAssignmentView,
  type ParseResult,
  type RawCaseInput,
} from "./cases";
import type {
  AssignmentDoc,
  CaseDoc,
  CoachAssignmentView,
  LearnerAssignmentView,
  User,
} from "./types";

function sortByCreatedAtDesc<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getUserById(
  db: Firestore,
  userId: string,
): Promise<User | null> {
  const snap = await db.collection("users").doc(userId).get();
  if (!snap.exists) return null;
  const data = snap.data() as Omit<User, "id">;
  return { id: snap.id, name: data.name, role: data.role };
}

export async function listLearners(db: Firestore): Promise<User[]> {
  const snap = await db
    .collection("users")
    .where("role", "==", "learner")
    .get();
  return snap.docs
    .map((doc) => {
      const data = doc.data() as Omit<User, "id">;
      return { id: doc.id, name: data.name, role: data.role };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createCaseForCoach(
  db: Firestore,
  coachId: string,
  raw: RawCaseInput,
  options?: { makeId?: () => string; now?: string },
): Promise<ParseResult<CaseDoc>> {
  const coach = await getUserById(db, coachId);
  if (!coach || coach.role !== "coach") {
    return { ok: false, error: "Coach account not found." };
  }

  const now = options?.now ?? new Date().toISOString();
  const parsed = parseCaseInput(raw, options?.makeId, now);
  if (!parsed.ok) return parsed;

  const record = buildCaseRecord(parsed.data, coachId, now);
  const ref = await db.collection("cases").add(record);
  return { ok: true, data: { id: ref.id, ...record } };
}

/**
 * Adds missing criteria ONCE on an existing case (unassigned or legacy assigned).
 * Runs inside a transaction so goal IDs, goal text, and existing criteria can
 * never be altered or overwritten.
 */
export async function addMissingCriteriaForCoach(
  db: Firestore,
  coachId: string,
  caseId: string,
  criteriaByGoalId: Record<string, string>,
  now: string = new Date().toISOString(),
): Promise<ParseResult<CaseDoc>> {
  const cleanCaseId = caseId.trim();
  if (!cleanCaseId) {
    return { ok: false, error: "Case ID is required." };
  }

  const coach = await getUserById(db, coachId);
  if (!coach || coach.role !== "coach") {
    return { ok: false, error: "Coach account not found." };
  }

  const caseRef = db.collection("cases").doc(cleanCaseId);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(caseRef);
    if (!snap.exists) {
      return { ok: false, error: "Case not found." };
    }

    const caseData = snap.data() as Omit<CaseDoc, "id">;
    if (caseData.coachId !== coachId) {
      return { ok: false, error: "You can only update your own cases." };
    }

    const updated = applyMissingCriteria(caseData.goals, criteriaByGoalId, now);
    if (!updated.ok) return updated;

    tx.update(caseRef, { goals: updated.data.goals });
    return {
      ok: true,
      data: {
        id: snap.id,
        ...caseData,
        goals: updated.data.goals,
      },
    };
  });
}

export async function listCasesForCoach(
  db: Firestore,
  coachId: string,
): Promise<CaseDoc[]> {
  const snap = await db
    .collection("cases")
    .where("coachId", "==", coachId)
    .get();
  const cases = snap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<CaseDoc, "id">),
  }));
  return sortByCreatedAtDesc(cases);
}

export async function assignCaseForCoach(
  db: Firestore,
  coachId: string,
  caseId: string,
  learnerId: string,
  now?: string,
): Promise<ParseResult<AssignmentDoc>> {
  const cleanCaseId = caseId.trim();
  const cleanLearnerId = learnerId.trim();
  if (!cleanCaseId || !cleanLearnerId) {
    return { ok: false, error: "Please choose a case and a learner." };
  }

  const [coach, learner, caseSnap] = await Promise.all([
    getUserById(db, coachId),
    getUserById(db, cleanLearnerId),
    db.collection("cases").doc(cleanCaseId).get(),
  ]);

  if (!coach || coach.role !== "coach") {
    return { ok: false, error: "Coach account not found." };
  }
  if (!learner || learner.role !== "learner") {
    return { ok: false, error: "Selected learner was not found." };
  }
  if (!caseSnap.exists) {
    return { ok: false, error: "Selected case was not found." };
  }

  const caseData = caseSnap.data() as Omit<CaseDoc, "id">;
  if (caseData.coachId !== coachId) {
    return { ok: false, error: "You can only assign your own cases." };
  }

  const record = buildAssignmentRecord(cleanCaseId, cleanLearnerId, now);
  const ref = await db.collection("assignments").add(record);
  return { ok: true, data: { id: ref.id, ...record } };
}

export async function listAssignmentsForCoach(
  db: Firestore,
  coachId: string,
): Promise<CoachAssignmentView[]> {
  const [cases, learners, assignmentsSnap] = await Promise.all([
    listCasesForCoach(db, coachId),
    listLearners(db),
    db.collection("assignments").get(),
  ]);

  const caseById = new Map(cases.map((c) => [c.id, c]));
  const learnerById = new Map(learners.map((l) => [l.id, l]));

  const rows: CoachAssignmentView[] = [];
  for (const doc of assignmentsSnap.docs) {
    const data = doc.data() as Omit<AssignmentDoc, "id">;
    const caseDoc = caseById.get(data.caseId);
    if (!caseDoc) continue;
    const learner = learnerById.get(data.learnerId);
    rows.push({
      id: doc.id,
      caseId: data.caseId,
      caseTitle: caseDoc.title,
      learnerId: data.learnerId,
      learnerName: learner?.name ?? data.learnerId,
      status: data.status,
      kind: data.kind ?? caseDoc.kind ?? "standard",
      sourceAssignmentId: data.sourceAssignmentId,
      transferAssignmentId: data.transferAssignmentId,
      createdAt: data.createdAt,
    });
  }

  return sortByCreatedAtDesc(rows);
}

/**
 * Returns assignments for a learner projected through `toLearnerAssignmentView`
 * so private goals and criteria are excluded before data leaves the server boundary.
 */
export async function listAssignmentsForLearner(
  db: Firestore,
  learnerId: string,
): Promise<LearnerAssignmentView[]> {
  const snap = await db
    .collection("assignments")
    .where("learnerId", "==", learnerId)
    .get();

  const assignments = snap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<AssignmentDoc, "id">),
  }));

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

  const views: LearnerAssignmentView[] = [];
  for (const assignment of assignments) {
    const caseDoc = caseById.get(assignment.caseId);
    if (!caseDoc) continue;
    views.push(toLearnerAssignmentView(assignment, caseDoc));
  }

  return sortByCreatedAtDesc(views);
}
