import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { getLearnerAssignmentDetail } from "./firestore-entries";
import {
  getCoachReviewDetail,
  publishCoachReview,
} from "./firestore-reviews";
import {
  deriveGoalMarks,
  formatCoachFeedbackEntryText,
  parseReviewInput,
  toLearnerFeedbackView,
} from "./reviews";
import type { AssignmentDoc, CaseDoc } from "./types";

type DocData = Record<string, unknown>;

interface MockStoreOptions {
  failOnWrite?: boolean;
}

function createMockFirestore(
  initial: Record<string, Record<string, DocData>> = {},
  options: MockStoreOptions = {},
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
      if (options.failOnWrite) {
        throw new Error("Simulated Firestore write failure");
      }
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

const sampleCase: CaseDoc = {
  id: "case-1",
  coachId: "coach-asha",
  title: "Margin Drop",
  scenario: "Revenue rose 15% while profit fell 8%.",
  goals: [
    {
      id: "goal-secret-1",
      text: "PRIVATE_GOAL_VOLUME_VS_MARGIN",
      criterion: "PRIVATE_CRITERION_DISTINGUISH_DRIVERS",
    },
    {
      id: "goal-secret-2",
      text: "PRIVATE_GOAL_DATA_CHECK",
      criterion: "PRIVATE_CRITERION_NAME_DATA_SOURCE",
    },
    {
      id: "goal-secret-3",
      text: "PRIVATE_GOAL_TRADEOFF",
      criterion: "PRIVATE_CRITERION_WEIGH_RISK",
    },
  ],
  createdAt: "2026-12-21T09:00:00.000Z",
};

describe("parseReviewInput and deriveGoalMarks", () => {
  it("requires valid initial rating, revised rating, and explanation for every goal", () => {
    expect(
      parseReviewInput(sampleCase.goals, {
        "goal-secret-1": {
          initialRating: "demonstrated",
          revisedRating: "demonstrated",
          explanation: "Clear breakdown.",
        },
      }).ok,
    ).toBe(false);

    expect(
      parseReviewInput(sampleCase.goals, {
        "goal-secret-1": {
          initialRating: "invalid_value",
          revisedRating: "demonstrated",
          explanation: "Clear.",
        },
        "goal-secret-2": {
          initialRating: "partially_demonstrated",
          revisedRating: "demonstrated",
          explanation: "Good.",
        },
        "goal-secret-3": {
          initialRating: "not_demonstrated",
          revisedRating: "partially_demonstrated",
          explanation: "Improved.",
        },
      }).ok,
    ).toBe(false);

    expect(
      parseReviewInput(sampleCase.goals, {
        "goal-secret-1": {
          initialRating: "demonstrated",
          revisedRating: "demonstrated",
          explanation: "  ",
        },
        "goal-secret-2": {
          initialRating: "partially_demonstrated",
          revisedRating: "demonstrated",
          explanation: "Good.",
        },
        "goal-secret-3": {
          initialRating: "not_demonstrated",
          revisedRating: "partially_demonstrated",
          explanation: "Improved.",
        },
      }).ok,
    ).toBe(false);
  });

  it("derives binary goalMarks from initial rating only (only demonstrated counts as met)", () => {
    const parsed = parseReviewInput(sampleCase.goals, {
      "goal-secret-1": {
        initialRating: "demonstrated",
        revisedRating: "demonstrated",
        explanation: "  Strong initial separation.  ",
      },
      "goal-secret-2": {
        initialRating: "partially_demonstrated",
        revisedRating: "demonstrated",
        explanation: "Added the right data check after probing.",
      },
      "goal-secret-3": {
        initialRating: "not_demonstrated",
        revisedRating: "demonstrated",
        explanation: "Named risks in the revised answer.",
      },
    });

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data["goal-secret-1"].explanation).toBe(
      "Strong initial separation.",
    );
    expect(deriveGoalMarks(sampleCase.goals, parsed.data)).toEqual({
      "goal-secret-1": "met",
      "goal-secret-2": "not_yet",
      "goal-secret-3": "not_yet",
    });
  });
});

describe("toLearnerFeedbackView", () => {
  const baseAssignment: AssignmentDoc = {
    id: "assign-1",
    caseId: "case-1",
    learnerId: "learner-ravi",
    status: "revised",
    goalMarks: {},
    review: {
      "goal-secret-1": {
        initialRating: "partially_demonstrated",
        revisedRating: "demonstrated",
        explanation: "Good improvement after the follow-up.",
      },
      "goal-secret-2": {
        initialRating: "not_demonstrated",
        revisedRating: "partially_demonstrated",
        explanation: "Started identifying what to verify.",
      },
      "goal-secret-3": {
        initialRating: "demonstrated",
        revisedRating: "demonstrated",
        explanation: "Clear trade-off from the start.",
      },
    },
    createdAt: "2026-12-21T09:05:00.000Z",
  };

  it("returns null before publishing even if review data is present", () => {
    expect(toLearnerFeedbackView(baseAssignment, sampleCase)).toBeNull();
  });

  it("uses Area 1/2/3 labels and strips private goals, criteria, and goal IDs after publishing", () => {
    const view = toLearnerFeedbackView(
      { ...baseAssignment, status: "reviewed" },
      sampleCase,
    );

    expect(view).toEqual([
      {
        label: "Area 1",
        initialRating: "partially_demonstrated",
        revisedRating: "demonstrated",
        explanation: "Good improvement after the follow-up.",
      },
      {
        label: "Area 2",
        initialRating: "not_demonstrated",
        revisedRating: "partially_demonstrated",
        explanation: "Started identifying what to verify.",
      },
      {
        label: "Area 3",
        initialRating: "demonstrated",
        revisedRating: "demonstrated",
        explanation: "Clear trade-off from the start.",
      },
    ]);

    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("PRIVATE_");
    expect(serialized).not.toContain("goal-secret");
    expect(serialized).not.toContain("criterion");

    const entryText = formatCoachFeedbackEntryText(view ?? []);
    expect(entryText).toContain("Area 1:");
    expect(entryText).not.toContain("PRIVATE_");
    expect(entryText).not.toContain("goal-secret");
  });
});

describe("Firestore coach review & publish lifecycle (mocked)", () => {
  const baseSeed = {
    users: {
      "coach-asha": { name: "Asha", role: "coach" },
      "coach-other": { name: "Other", role: "coach" },
      "learner-ravi": { name: "Ravi", role: "learner" },
      "learner-meera": { name: "Meera", role: "learner" },
    },
    cases: {
      "case-1": {
        coachId: sampleCase.coachId,
        title: sampleCase.title,
        scenario: sampleCase.scenario,
        goals: sampleCase.goals,
        createdAt: sampleCase.createdAt,
      },
    },
    assignments: {
      "assign-1": {
        caseId: "case-1",
        learnerId: "learner-ravi",
        status: "revised",
        goalMarks: {},
        createdAt: "2026-12-21T09:05:00.000Z",
      },
      "assign-probed": {
        caseId: "case-1",
        learnerId: "learner-meera",
        status: "probed",
        goalMarks: {},
        createdAt: "2026-12-21T09:06:00.000Z",
      },
    },
    "assignments/assign-1/entries": {
      "e-1": {
        type: "initial_answer",
        text: "Answer:\nCut discounts\n\nReasoning:\nRevenue grew",
        createdAt: "2026-12-21T09:10:00.000Z",
      },
      "e-2": {
        type: "ai_question",
        text: "How would you check unit costs?",
        goalId: "goal-secret-1",
        createdAt: "2026-12-21T09:11:00.000Z",
      },
      "e-3": {
        type: "learner_revision",
        text: "Answer:\nAudit COGS and discounts\n\nReasoning:\nSeparate volume from margin",
        createdAt: "2026-12-21T09:15:00.000Z",
      },
    },
  };

  const validRawReview = {
    "goal-secret-1": {
      initialRating: "partially_demonstrated",
      revisedRating: "demonstrated",
      explanation: "Clear shift toward separating cost and discount drivers.",
    },
    "goal-secret-2": {
      initialRating: "demonstrated",
      revisedRating: "demonstrated",
      explanation: "Strong evidence plan in both answers.",
    },
    "goal-secret-3": {
      initialRating: "not_demonstrated",
      revisedRating: "partially_demonstrated",
      explanation: "Started weighing downside risks after probing.",
    },
  };

  it("blocks cross-coach reads and cross-coach publishes, and blocks publishing before revision", async () => {
    const mock = createMockFirestore(baseSeed);

    expect(
      await getCoachReviewDetail(mock.db, "coach-other", "assign-1"),
    ).toBeNull();
    expect(
      (
        await publishCoachReview(
          mock.db,
          "coach-other",
          "assign-1",
          validRawReview,
        )
      ).ok,
    ).toBe(false);

    // Before learner submits revision
    expect(
      (
        await publishCoachReview(
          mock.db,
          "coach-asha",
          "assign-probed",
          validRawReview,
        )
      ).ok,
    ).toBe(false);
    expect(mock.dump("assignments/assign-probed")?.status).toBe("probed");

    // Learner cannot read another learner's assignment
    expect(
      await getLearnerAssignmentDetail(mock.db, "learner-meera", "assign-1"),
    ).toBeNull();
  });

  it("publishes atomically, preserves prior entries, locks as read-only, keeps 3-level ratings + derived goalMarks, and exposes only Area labels to learner", async () => {
    const mock = createMockFirestore(baseSeed);

    // Before publish, learner sees null feedback
    const before = await getLearnerAssignmentDetail(
      mock.db,
      "learner-ravi",
      "assign-1",
    );
    expect(before?.feedback).toBeNull();

    const published = await publishCoachReview(
      mock.db,
      "coach-asha",
      "assign-1",
      validRawReview,
      "2026-12-21T12:00:00.000Z",
    );
    expect(published.ok).toBe(true);

    const storedAssignment = mock.dump(
      "assignments/assign-1",
    ) as unknown as Omit<AssignmentDoc, "id">;
    expect(storedAssignment.status).toBe("reviewed");
    expect(storedAssignment.reviewedAt).toBe("2026-12-21T12:00:00.000Z");
    expect(storedAssignment.review).toEqual(validRawReview);
    expect(storedAssignment.goalMarks).toEqual({
      "goal-secret-1": "not_yet",
      "goal-secret-2": "met",
      "goal-secret-3": "not_yet",
    });

    // Prior entries preserved, coach_feedback appended (never overwritten)
    const entries = mock.listEntries("assign-1");
    expect(entries).toHaveLength(4);
    expect(entries.map((d) => String(d.data()?.type)).sort()).toEqual([
      "ai_question",
      "coach_feedback",
      "initial_answer",
      "learner_revision",
    ]);

    // Second publish rejected (read-only)
    const secondPublish = await publishCoachReview(
      mock.db,
      "coach-asha",
      "assign-1",
      {
        ...validRawReview,
        "goal-secret-1": {
          initialRating: "demonstrated",
          revisedRating: "demonstrated",
          explanation: "Overwrite attempt",
        },
      },
      "2026-12-21T12:30:00.000Z",
    );
    expect(secondPublish.ok).toBe(false);
    expect(mock.listEntries("assign-1")).toHaveLength(4);
    expect(
      (
        mock.dump("assignments/assign-1") as unknown as Omit<
          AssignmentDoc,
          "id"
        >
      ).review?.["goal-secret-1"].explanation,
    ).not.toBe("Overwrite attempt");

    // Coach view sees goals, criteria, and AI question target
    const coachView = await getCoachReviewDetail(
      mock.db,
      "coach-asha",
      "assign-1",
    );
    expect(coachView?.caseDoc.goals).toHaveLength(3);
    expect(coachView?.entries.find((e) => e.type === "ai_question")?.goalId).toBe(
      "goal-secret-1",
    );

    // Learner view sees published feedback with Area labels only — no goals/criteria/goalId
    const after = await getLearnerAssignmentDetail(
      mock.db,
      "learner-ravi",
      "assign-1",
    );
    expect(after?.feedback).toHaveLength(3);
    expect(after?.feedback?.map((f) => f.label)).toEqual([
      "Area 1",
      "Area 2",
      "Area 3",
    ]);
    const serialized = JSON.stringify(after);
    expect(serialized).not.toContain("PRIVATE_");
    expect(serialized).not.toContain("goal-secret");
    expect(serialized).not.toContain("criterion");
    expect(serialized).not.toContain("goalMarks");
  });

  it("leaves status as revised and appends no entry when publishing fails", async () => {
    const mock = createMockFirestore(baseSeed, { failOnWrite: true });

    const res = await publishCoachReview(
      mock.db,
      "coach-asha",
      "assign-1",
      validRawReview,
    );
    expect(res.ok).toBe(false);
    expect(mock.dump("assignments/assign-1")?.status).toBe("revised");
    expect(mock.listEntries("assign-1")).toHaveLength(3);
  });
});
