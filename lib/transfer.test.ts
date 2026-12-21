import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it, vi } from "vitest";
import {
  generateAndSaveProbingQuestions,
  getLearnerAssignmentDetail,
  submitInitialAnswer,
  submitLearnerRevision,
} from "./firestore-entries";
import { publishTransferReview } from "./firestore-reviews";
import { createTransferCaseForCoach } from "./firestore-transfer";
import { parseTransferCaseInput } from "./transfer";
import type { AssignmentDoc, CaseDoc } from "./types";

type DocData = Record<string, unknown>;

function createMockFirestore(
  initial: Record<string, Record<string, DocData>> = {},
) {
  let seq = 1;
  const store = new Map<string, DocData>();

  for (const [collection, docs] of Object.entries(initial)) {
    for (const [id, data] of Object.entries(docs)) {
      store.set(`${collection}/${id}`, structuredClone(data));
    }
  }

  function makeSnap(fullPath: string) {
    const id = fullPath.split("/").pop() ?? fullPath;
    const data = store.get(fullPath);
    return {
      id,
      exists: data !== undefined,
      data: () => (data ? structuredClone(data) : undefined),
    };
  }

  function listCollection(
    prefix: string,
    filters: Array<[string, unknown]>,
  ) {
    const prefixWithSlash = `${prefix}/`;
    const docs = [...store.entries()]
      .filter(([key]) => {
        if (!key.startsWith(prefixWithSlash)) return false;
        const rest = key.slice(prefixWithSlash.length);
        return !rest.includes("/");
      })
      .filter(([, data]) =>
        filters.every(([field, value]) => data[field] === value),
      )
      .map(([key]) => makeSnap(key));
    return { docs, empty: docs.length === 0 };
  }

  function makeDocRef(fullPath: string) {
    const id = fullPath.split("/").pop() ?? fullPath;
    return {
      id,
      path: fullPath,
      async get() {
        return makeSnap(fullPath);
      },
      collection(subName: string) {
        return makeCollectionRef(`${fullPath}/${subName}`, []);
      },
    };
  }

  function makeCollectionRef(
    prefix: string,
    filters: Array<[string, unknown]>,
  ) {
    return {
      path: prefix,
      where(field: string, _op: string, value: unknown) {
        return makeCollectionRef(prefix, [...filters, [field, value]]);
      },
      async get() {
        return listCollection(prefix, filters);
      },
      doc(id?: string) {
        const docId = id ?? `auto-${seq++}`;
        return makeDocRef(`${prefix}/${docId}`);
      },
      _filters: filters,
    };
  }

  const db = {
    collection(name: string) {
      return makeCollectionRef(name, []);
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (target: unknown) => Promise<unknown>;
        set: (ref: { path: string }, data: DocData) => void;
        update: (ref: { path: string }, patch: DocData) => void;
      }) => Promise<T>,
    ): Promise<T> {
      const staged: Array<() => void> = [];
      const tx = {
        async get(target: unknown) {
          const ref = target as {
            path: string;
            _filters?: Array<[string, unknown]>;
          };
          if (ref._filters) {
            return listCollection(ref.path, ref._filters);
          }
          return makeSnap(ref.path);
        },
        set(ref: { path: string }, data: DocData) {
          staged.push(() => {
            store.set(ref.path, structuredClone(data));
          });
        },
        update(ref: { path: string }, patch: DocData) {
          staged.push(() => {
            const existing = store.get(ref.path);
            if (!existing) throw new Error("Missing document on update");
            store.set(ref.path, { ...existing, ...structuredClone(patch) });
          });
        },
      };

      const result = await fn(tx);
      for (const apply of staged) apply();
      return result;
    },
  };

  return {
    db: db as unknown as Firestore,
    dump(path: string) {
      return store.get(path);
    },
    listEntries(assignmentId: string) {
      return listCollection(`assignments/${assignmentId}/entries`, []).docs;
    },
  };
}

const baseSeed = {
  users: {
    "coach-asha": { name: "Asha", role: "coach" },
    "coach-other": { name: "Other", role: "coach" },
    "learner-ravi": { name: "Ravi", role: "learner" },
    "learner-meera": { name: "Meera", role: "learner" },
  },
  cases: {
    "case-1": {
      coachId: "coach-asha",
      title: "Gym Churn Case",
      scenario: "A city gym lost 20% of members after raising fees.",
      goals: [
        {
          id: "g-secret-1",
          text: "PRIVATE_GOAL_SEGMENT_MEMBERS",
          criterion: "PRIVATE_CRIT_SPLITS_NEW_VS_TENURED",
          criterionAddedAt: "2026-12-20T09:00:00.000Z",
        },
        {
          id: "g-secret-2",
          text: "PRIVATE_GOAL_CHECK_ALTERNATIVES",
          criterion: "PRIVATE_CRIT_NAMES_COMPETITOR_DATA",
          criterionAddedAt: "2026-12-20T09:00:00.000Z",
        },
      ],
      createdAt: "2026-12-20T09:00:00.000Z",
    },
    "case-missing-crit": {
      coachId: "coach-asha",
      title: "Legacy Case",
      scenario: "Legacy scenario without criteria.",
      goals: [{ id: "g-legacy", text: "Legacy goal without criterion" }],
      createdAt: "2026-12-19T09:00:00.000Z",
    },
  },
  assignments: {
    "assign-reviewed": {
      caseId: "case-1",
      learnerId: "learner-ravi",
      status: "reviewed",
      goalMarks: { "g-secret-1": "not_yet", "g-secret-2": "met" },
      review: {
        "g-secret-1": {
          initialRating: "not_demonstrated",
          revisedRating: "demonstrated",
          explanation: "Good revision on segmentation.",
        },
        "g-secret-2": {
          initialRating: "demonstrated",
          revisedRating: "demonstrated",
          explanation: "Strong competitive check.",
        },
      },
      reviewedAt: "2026-12-20T12:00:00.000Z",
      createdAt: "2026-12-20T10:00:00.000Z",
    },
    "assign-unreviewed": {
      caseId: "case-1",
      learnerId: "learner-meera",
      status: "revised",
      goalMarks: {},
      createdAt: "2026-12-20T10:05:00.000Z",
    },
    "assign-missing-crit": {
      caseId: "case-missing-crit",
      learnerId: "learner-ravi",
      status: "reviewed",
      goalMarks: {},
      createdAt: "2026-12-19T12:00:00.000Z",
    },
  },
};

describe("parseTransferCaseInput", () => {
  it("rejects empty fields and scenarios identical to the original (ignoring whitespace/case)", () => {
    const orig = "A city gym lost 20% of members after raising fees.";
    expect(parseTransferCaseInput({ title: " ", scenario: "New" }, orig).ok).toBe(
      false,
    );
    expect(parseTransferCaseInput({ title: "New", scenario: "  " }, orig).ok).toBe(
      false,
    );
    expect(
      parseTransferCaseInput(
        {
          title: "Copy",
          scenario: "  a   CITY gym lost 20% of members after raising fees. ",
        },
        orig,
      ).ok,
    ).toBe(false);
    expect(
      parseTransferCaseInput(
        {
          title: "Cafe Pricing",
          scenario: "A neighborhood cafe raised espresso prices by 15%.",
        },
        orig,
      ).ok,
    ).toBe(true);
  });
});

describe("Transfer case creation, server-enforced no-AI, review, and privacy", () => {
  it("copies goals and criteria verbatim, links both records, and blocks duplicates, missing criteria, unreviewed sources, and non-owner coaches", async () => {
    const mock = createMockFirestore(baseSeed);

    // Non-owner coach blocked
    expect(
      (
        await createTransferCaseForCoach(
          mock.db,
          "coach-other",
          "assign-reviewed",
          {
            title: "Cafe Transfer",
            scenario: "A cafe raised prices and saw fewer morning visits.",
          },
        )
      ).ok,
    ).toBe(false);

    // Unreviewed source blocked
    expect(
      (
        await createTransferCaseForCoach(
          mock.db,
          "coach-asha",
          "assign-unreviewed",
          {
            title: "Cafe Transfer",
            scenario: "A cafe raised prices and saw fewer morning visits.",
          },
        )
      ).ok,
    ).toBe(false);

    // Missing criterion blocked
    expect(
      (
        await createTransferCaseForCoach(
          mock.db,
          "coach-asha",
          "assign-missing-crit",
          {
            title: "Legacy Transfer",
            scenario: "A completely different legacy follow-up scenario.",
          },
        )
      ).ok,
    ).toBe(false);

    // Identical scenario blocked
    expect(
      (
        await createTransferCaseForCoach(
          mock.db,
          "coach-asha",
          "assign-reviewed",
          {
            title: "Same Scenario",
            scenario: "A city gym lost 20% of members after raising fees.",
          },
        )
      ).ok,
    ).toBe(false);

    // Valid transfer case
    const created = await createTransferCaseForCoach(
      mock.db,
      "coach-asha",
      "assign-reviewed",
      {
        title: "Cafe Pricing Transfer",
        scenario: "A cafe raised prices by 15% and saw weekday orders drop.",
      },
      "2026-12-21T10:00:00.000Z",
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const { transferCase, transferAssignment } = created.data;
    expect(transferCase.kind).toBe("transfer");
    expect(transferCase.sourceAssignmentId).toBe("assign-reviewed");
    expect(transferCase.goals).toEqual(baseSeed.cases["case-1"].goals);

    expect(transferAssignment.kind).toBe("transfer");
    expect(transferAssignment.learnerId).toBe("learner-ravi");
    expect(transferAssignment.sourceAssignmentId).toBe("assign-reviewed");
    expect(transferAssignment.status).toBe("assigned");

    expect(
      (mock.dump("assignments/assign-reviewed") as unknown as Omit<AssignmentDoc, "id">)
        .transferAssignmentId,
    ).toBe(transferAssignment.id);

    // Duplicate transfer case blocked
    const dup = await createTransferCaseForCoach(
      mock.db,
      "coach-asha",
      "assign-reviewed",
      {
        title: "Second Transfer",
        scenario: "Another brand new scenario.",
      },
    );
    expect(dup.ok).toBe(false);

    // Cannot create a transfer case from a transfer case
    expect(
      (
        await createTransferCaseForCoach(
          mock.db,
          "coach-asha",
          transferAssignment.id,
          {
            title: "Nested",
            scenario: "Brand new nested scenario.",
          },
        )
      ).ok,
    ).toBe(false);
  });

  it("blocks AI probing and revisions on the server, submits once, reviews once, and keeps learner payloads private", async () => {
    const mock = createMockFirestore(baseSeed);

    const created = await createTransferCaseForCoach(
      mock.db,
      "coach-asha",
      "assign-reviewed",
      {
        title: "Cafe Pricing Transfer",
        scenario: "A cafe raised prices by 15% and saw weekday orders drop.",
      },
      "2026-12-21T10:00:00.000Z",
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const transferId = created.data.transferAssignment.id;

    // Submit independent answer once
    const submit1 = await submitInitialAnswer(
      mock.db,
      "learner-ravi",
      transferId,
      {
        answer: "Split regulars from walk-ins first",
        reasoning: "Need to compare churn against nearby cafe prices.",
      },
      "2026-12-21T10:10:00.000Z",
    );
    expect(submit1.ok).toBe(true);
    if (!submit1.ok) return;
    expect(submit1.data.isTransfer).toBe(true);
    expect(mock.dump(`assignments/${transferId}`)?.status).toBe("answered");

    // Second submission rejected
    expect(
      (
        await submitInitialAnswer(mock.db, "learner-ravi", transferId, {
          answer: "Overwrite",
          reasoning: "Nope",
        })
      ).ok,
    ).toBe(false);

    // Server refuses AI probing AND never invokes Gemini generator spy
    const geminiSpy = vi.fn(async () => '{"questions":[]}');
    const probeAttempt = await generateAndSaveProbingQuestions(
      mock.db,
      geminiSpy,
      "learner-ravi",
      transferId,
    );
    expect(probeAttempt.ok).toBe(false);
    expect(geminiSpy).not.toHaveBeenCalled();

    // Server refuses learner revision
    const revAttempt = await submitLearnerRevision(
      mock.db,
      "learner-ravi",
      transferId,
      { answer: "Revised", reasoning: "Not allowed" },
    );
    expect(revAttempt.ok).toBe(false);
    expect(mock.listEntries(transferId)).toHaveLength(1);

    // Other learner cannot access transfer assignment
    expect(
      await getLearnerAssignmentDetail(mock.db, "learner-meera", transferId),
    ).toBeNull();

    // Before publish, learner feedback is null and goals/criteria are absent
    const before = await getLearnerAssignmentDetail(
      mock.db,
      "learner-ravi",
      transferId,
    );
    expect(before?.transferFeedback).toBeNull();
    expect(JSON.stringify(before)).not.toContain("PRIVATE_");

    // Publish transfer review (owner only)
    const rawTransferReview = {
      "g-secret-1": {
        rating: "demonstrated",
        explanation: "Segmented customer groups independently.",
      },
      "g-secret-2": {
        rating: "partially_demonstrated",
        explanation: "Mentioned competitors without specific data.",
      },
    };

    expect(
      (
        await publishTransferReview(
          mock.db,
          "coach-other",
          transferId,
          rawTransferReview,
        )
      ).ok,
    ).toBe(false);

    const published = await publishTransferReview(
      mock.db,
      "coach-asha",
      transferId,
      rawTransferReview,
      "2026-12-21T11:00:00.000Z",
    );
    expect(published.ok).toBe(true);

    const stored = mock.dump(`assignments/${transferId}`) as unknown as Omit<
      AssignmentDoc,
      "id"
    >;
    expect(stored.status).toBe("reviewed");
    expect(stored.goalMarks).toEqual({
      "g-secret-1": "met",
      "g-secret-2": "not_yet",
    });

    // Read-only after publish
    expect(
      (
        await publishTransferReview(
          mock.db,
          "coach-asha",
          transferId,
          rawTransferReview,
        )
      ).ok,
    ).toBe(false);
    expect(mock.listEntries(transferId)).toHaveLength(2);

    // Learner view after publish uses Area 1 / Area 2 and leaks zero private text/IDs
    const after = await getLearnerAssignmentDetail(
      mock.db,
      "learner-ravi",
      transferId,
    );
    expect(after?.transferFeedback).toEqual([
      {
        label: "Area 1",
        rating: "demonstrated",
        explanation: "Segmented customer groups independently.",
      },
      {
        label: "Area 2",
        rating: "partially_demonstrated",
        explanation: "Mentioned competitors without specific data.",
      },
    ]);
    const serialized = JSON.stringify(after);
    expect(serialized).not.toContain("PRIVATE_");
    expect(serialized).not.toContain("g-secret");
    expect(serialized).not.toContain("criterion");
    expect(serialized).not.toContain("goalMarks");

    // Ensure original case was never modified
    expect(
      (mock.dump("cases/case-1") as unknown as Omit<CaseDoc, "id">).scenario,
    ).toBe("A city gym lost 20% of members after raising fees.");
  });
});
