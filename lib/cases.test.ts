import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
  applyMissingCriteria,
  buildAssignmentRecord,
  MAX_GOALS_PER_CASE,
  parseCaseInput,
  toLearnerAssignmentView,
  toLearnerCaseView,
} from "./cases";
import {
  addMissingCriteriaForCoach,
  assignCaseForCoach,
  createCaseForCoach,
  listAssignmentsForCoach,
  listAssignmentsForLearner,
} from "./firestore-cases";
import type { AssignmentDoc, CaseDoc } from "./types";

type DocData = Record<string, unknown>;

function createMockFirestore(
  initial: Record<string, Record<string, DocData>> = {},
) {
  let seq = 1;
  const collections = new Map<string, Map<string, DocData>>();

  for (const [name, docs] of Object.entries(initial)) {
    const map = new Map<string, DocData>();
    for (const [id, data] of Object.entries(docs)) {
      map.set(id, structuredClone(data));
    }
    collections.set(name, map);
  }

  function ensureCollection(name: string) {
    let map = collections.get(name);
    if (!map) {
      map = new Map<string, DocData>();
      collections.set(name, map);
    }
    return map;
  }

  function makeSnap(id: string, data: DocData | undefined) {
    return {
      id,
      exists: data !== undefined,
      data: () => (data ? structuredClone(data) : undefined),
    };
  }

  function buildDocRef(name: string, id: string) {
    return {
      id,
      _col: name,
      async get() {
        return makeSnap(id, ensureCollection(name).get(id));
      },
      async set(data: DocData) {
        ensureCollection(name).set(id, structuredClone(data));
      },
    };
  }

  function buildQuery(name: string, filters: Array<[string, unknown]>) {
    return {
      where(field: string, _op: string, value: unknown) {
        return buildQuery(name, [...filters, [field, value]]);
      },
      async get() {
        const map = ensureCollection(name);
        const docs = [...map.entries()]
          .filter(([, data]) =>
            filters.every(([field, value]) => data[field] === value),
          )
          .map(([id, data]) => makeSnap(id, data));
        return { docs, empty: docs.length === 0 };
      },
      doc(id: string) {
        return buildDocRef(name, id);
      },
      async add(data: DocData) {
        const id = `${name}-${seq++}`;
        ensureCollection(name).set(id, structuredClone(data));
        return { id };
      },
    };
  }

  return {
    collection(name: string) {
      return buildQuery(name, []);
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: { _col: string; id: string }) => Promise<unknown>;
        update: (ref: { _col: string; id: string }, patch: DocData) => void;
      }) => Promise<T>,
    ): Promise<T> {
      const staged: Array<() => void> = [];
      const tx = {
        async get(ref: { _col: string; id: string }) {
          return makeSnap(ref.id, ensureCollection(ref._col).get(ref.id));
        },
        update(ref: { _col: string; id: string }, patch: DocData) {
          staged.push(() => {
            const existing = ensureCollection(ref._col).get(ref.id);
            if (!existing) throw new Error("Missing doc");
            ensureCollection(ref._col).set(ref.id, {
              ...existing,
              ...structuredClone(patch),
            });
          });
        },
      };
      const result = await fn(tx);
      for (const apply of staged) apply();
      return result;
    },
  } as unknown as Firestore;
}

describe("parseCaseInput", () => {
  it("trims fields, drops blank rows, and generates goal IDs with criterionAddedAt", () => {
    let counter = 0;
    const now = "2026-12-21T10:00:00.000Z";
    const result = parseCaseInput(
      {
        title: "  Coffee Chain Margin Drop  ",
        scenario: "  Revenue rose 15% while profit fell 8%. What do you do?  ",
        goals: [
          {
            text: "  Separate volume from margin ",
            criterion: "  Distinguishes unit volume from margin erosion  ",
          },
          { text: "   ", criterion: "   " },
          {
            text: "  Name one key assumption  ",
            criterion: "  States assumption and how to test it  ",
          },
        ],
      },
      () => `g-${++counter}`,
      now,
    );

    expect(result).toEqual({
      ok: true,
      data: {
        title: "Coffee Chain Margin Drop",
        scenario: "Revenue rose 15% while profit fell 8%. What do you do?",
        goals: [
          {
            id: "g-1",
            text: "Separate volume from margin",
            criterion: "Distinguishes unit volume from margin erosion",
            criterionAddedAt: now,
          },
          {
            id: "g-2",
            text: "Name one key assumption",
            criterion: "States assumption and how to test it",
            criterionAddedAt: now,
          },
        ],
      },
    });
  });

  it("requires criteria on new cases and rejects invalid counts/empty fields", () => {
    expect(
      parseCaseInput({
        title: "  ",
        scenario: "S",
        goals: [{ text: "G1", criterion: "C1" }],
      }).ok,
    ).toBe(false);
    expect(
      parseCaseInput({
        title: "T",
        scenario: "",
        goals: [{ text: "G1", criterion: "C1" }],
      }).ok,
    ).toBe(false);
    expect(
      parseCaseInput({
        title: "T",
        scenario: "S",
        goals: [{ text: "  ", criterion: "  " }],
      }).ok,
    ).toBe(false);
    expect(
      parseCaseInput({
        title: "T",
        scenario: "S",
        goals: [{ text: "Goal without criterion", criterion: "   " }],
      }).ok,
    ).toBe(false);
    expect(
      parseCaseInput({
        title: "T",
        scenario: "S",
        goals: [{ text: "   ", criterion: "Criterion without goal" }],
      }).ok,
    ).toBe(false);

    const tooMany = Array.from({ length: MAX_GOALS_PER_CASE + 1 }, (_, i) => ({
      text: `Goal ${i + 1}`,
      criterion: `Criterion ${i + 1}`,
    }));
    expect(
      parseCaseInput({ title: "T", scenario: "S", goals: tooMany }).ok,
    ).toBe(false);
  });
});

describe("applyMissingCriteria (legacy case support)", () => {
  it("adds missing criteria once with timestamp without modifying goal text or existing criteria", () => {
    const existing = [
      {
        id: "g-1",
        text: "Original goal 1",
        criterion: "Already locked criterion",
        criterionAddedAt: "2026-12-20T09:00:00.000Z",
      },
      { id: "g-2", text: "Original goal 2" },
    ];

    const first = applyMissingCriteria(
      existing,
      {
        "g-1": "SHOULD NOT OVERWRITE",
        "g-2": "  Added criterion for goal 2  ",
      },
      "2026-12-21T12:00:00.000Z",
    );

    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data.addedCount).toBe(1);
    expect(first.data.goals[0]).toEqual(existing[0]);
    expect(first.data.goals[1]).toEqual({
      id: "g-2",
      text: "Original goal 2",
      criterion: "Added criterion for goal 2",
      criterionAddedAt: "2026-12-21T12:00:00.000Z",
    });

    const second = applyMissingCriteria(
      first.data.goals,
      { "g-2": "Attempt to overwrite" },
      "2026-12-21T13:00:00.000Z",
    );
    expect(second.ok).toBe(false);
  });
});

describe("private goals and criteria excluded from learner data", () => {
  const sampleCase: CaseDoc = {
    id: "case-1",
    coachId: "coach-asha",
    title: "Churn Spike",
    scenario: "Enterprise churn doubled after a pricing change.",
    goals: [
      {
        id: "g-1",
        text: "SECRET_GOAL_DISTINGUISH_COHORTS",
        criterion: "SECRET_CRITERION_COHORT_BREAKDOWN",
        criterionAddedAt: "2026-12-21T09:00:00.000Z",
      },
    ],
    createdAt: "2026-12-21T09:00:00.000Z",
  };

  const sampleAssignment: AssignmentDoc = {
    id: "assign-1",
    caseId: "case-1",
    learnerId: "learner-ravi",
    status: "assigned",
    goalMarks: { "g-1": "met" },
    createdAt: "2026-12-21T09:05:00.000Z",
  };

  it("strips goals and criteria from toLearnerCaseView and toLearnerAssignmentView", () => {
    const view = toLearnerCaseView(sampleCase);
    expect(Object.keys(view).sort()).toEqual(["id", "scenario", "title"]);
    const caseJson = JSON.stringify(view);
    expect(caseJson).not.toContain("SECRET_GOAL");
    expect(caseJson).not.toContain("SECRET_CRITERION");
    expect(caseJson).not.toContain("criterion");

    const assignmentView = toLearnerAssignmentView(
      sampleAssignment,
      sampleCase,
    );
    const serialized = JSON.stringify(assignmentView);
    expect(serialized).not.toContain("SECRET_GOAL");
    expect(serialized).not.toContain("SECRET_CRITERION");
    expect(serialized).not.toContain("goalMarks");
    expect(serialized).not.toContain("g-1");
  });
});

describe("buildAssignmentRecord", () => {
  it("initializes an assigned status and empty goalMarks", () => {
    expect(
      buildAssignmentRecord("case-1", "learner-ravi", "2026-12-21T00:00:00Z"),
    ).toEqual({
      caseId: "case-1",
      learnerId: "learner-ravi",
      status: "assigned",
      goalMarks: {},
      createdAt: "2026-12-21T00:00:00Z",
    });
  });
});

describe("Firestore case & assignment helpers (mocked)", () => {
  const baseUsers = {
    "coach-asha": { name: "Asha", role: "coach" },
    "coach-other": { name: "Other", role: "coach" },
    "learner-ravi": { name: "Ravi", role: "learner" },
    "learner-meera": { name: "Meera", role: "learner" },
  };

  it("creates a case with criteria, assigns it, and excludes private goals/criteria on learner read", async () => {
    const db = createMockFirestore({ users: baseUsers });
    let goalSeq = 0;

    const created = await createCaseForCoach(
      db,
      "coach-asha",
      {
        title: "Store Expansion",
        scenario: "Should we open 3 new stores this quarter?",
        goals: [
          {
            text: "PRIVATE_UNIT_ECONOMICS",
            criterion: "PRIVATE_CRIT_PAYBACK_PERIOD",
          },
          {
            text: "PRIVATE_CANNIBALIZATION",
            criterion: "PRIVATE_CRIT_RADIUS_CHECK",
          },
        ],
      },
      { makeId: () => `goal-${++goalSeq}`, now: "2026-12-21T10:00:00.000Z" },
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const assigned = await assignCaseForCoach(
      db,
      "coach-asha",
      created.data.id,
      "learner-ravi",
      "2026-12-21T10:05:00.000Z",
    );
    expect(assigned.ok).toBe(true);

    const learnerView = await listAssignmentsForLearner(db, "learner-ravi");
    expect(learnerView).toHaveLength(1);
    expect(JSON.stringify(learnerView)).not.toContain("PRIVATE_");

    const coachView = await listAssignmentsForCoach(db, "coach-asha");
    expect(coachView).toHaveLength(1);
    expect(coachView[0].learnerName).toBe("Ravi");
    expect(coachView[0].status).toBe("assigned");

    const meeraView = await listAssignmentsForLearner(db, "learner-meera");
    expect(meeraView).toEqual([]);
  });

  it("allows adding missing criteria once to a legacy already-assigned case and records timestamp", async () => {
    const db = createMockFirestore({
      users: baseUsers,
      cases: {
        "legacy-case": {
          coachId: "coach-asha",
          title: "Legacy Case",
          scenario: "Existing scenario",
          goals: [{ id: "old-g1", text: "Legacy goal text" }],
          createdAt: "2026-12-20T09:00:00.000Z",
        },
      },
      assignments: {
        "legacy-assign": {
          caseId: "legacy-case",
          learnerId: "learner-ravi",
          status: "assigned",
          goalMarks: {},
          createdAt: "2026-12-20T09:05:00.000Z",
        },
      },
    });

    const added = await addMissingCriteriaForCoach(
      db,
      "coach-asha",
      "legacy-case",
      { "old-g1": "Explains trade-off clearly" },
      "2026-12-21T11:00:00.000Z",
    );
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.data.goals[0]).toEqual({
      id: "old-g1",
      text: "Legacy goal text",
      criterion: "Explains trade-off clearly",
      criterionAddedAt: "2026-12-21T11:00:00.000Z",
    });

    // Cannot overwrite once added
    const overwrite = await addMissingCriteriaForCoach(
      db,
      "coach-asha",
      "legacy-case",
      { "old-g1": "Different criterion" },
      "2026-12-21T12:00:00.000Z",
    );
    expect(overwrite.ok).toBe(false);

    // Other coach cannot touch it
    const otherCoach = await addMissingCriteriaForCoach(
      db,
      "coach-other",
      "legacy-case",
      { "old-g1": "Hijack" },
    );
    expect(otherCoach.ok).toBe(false);
  });

  it("blocks invalid coach/learner roles and cross-coach assignments", async () => {
    const db = createMockFirestore({ users: baseUsers });

    const learnerCreate = await createCaseForCoach(db, "learner-ravi", {
      title: "Nope",
      scenario: "Learners cannot create cases.",
      goals: [{ text: "Goal", criterion: "Crit" }],
    });
    expect(learnerCreate.ok).toBe(false);

    const created = await createCaseForCoach(db, "coach-asha", {
      title: "Pricing Test",
      scenario: "Should we raise prices 10%?",
      goals: [{ text: "Check elasticity", criterion: "Mentions elasticity" }],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const crossCoach = await assignCaseForCoach(
      db,
      "coach-other",
      created.data.id,
      "learner-ravi",
    );
    expect(crossCoach.ok).toBe(false);

    const assignToCoach = await assignCaseForCoach(
      db,
      "coach-asha",
      created.data.id,
      "coach-other",
    );
    expect(assignToCoach.ok).toBe(false);
  });
});
