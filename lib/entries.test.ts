import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it, vi } from "vitest";
import {
  formatInitialAnswerText,
  parseInitialAnswerInput,
  parseInitialAnswerText,
  toLearnerAssignmentDetailView,
  toLearnerEntryView,
} from "./entries";
import {
  generateAndSaveProbingQuestions,
  getLearnerAssignmentDetail,
  submitInitialAnswer,
  submitLearnerRevision,
} from "./firestore-entries";
import type { AssignmentDoc, CaseDoc, EntryDoc } from "./types";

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

  function seedPath(path: string, data: DocData) {
    store.set(path, structuredClone(data));
  }

  for (const [collection, docs] of Object.entries(initial)) {
    for (const [id, data] of Object.entries(docs)) {
      seedPath(`${collection}/${id}`, data);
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

describe("parseInitialAnswerInput and text formatting", () => {
  it("trims valid answer and reasoning and round-trips multiline text", () => {
    const parsed = parseInitialAnswerInput({
      answer: "  Pause new store openings  ",
      reasoning: "  Line 1: Cash is tight.\nLine 2: Check unit margins.  ",
    });

    expect(parsed).toEqual({
      ok: true,
      data: {
        answer: "Pause new store openings",
        reasoning: "Line 1: Cash is tight.\nLine 2: Check unit margins.",
      },
    });
    if (!parsed.ok) return;

    const stored = formatInitialAnswerText(parsed.data);
    expect(parseInitialAnswerText(stored)).toEqual(parsed.data);
  });

  it("rejects blank answer or blank reasoning", () => {
    expect(
      parseInitialAnswerInput({ answer: "   ", reasoning: "Some reason" }).ok,
    ).toBe(false);
    expect(
      parseInitialAnswerInput({ answer: "Some answer", reasoning: "\n  " }).ok,
    ).toBe(false);
  });
});

describe("learner detail and entry views exclude private data", () => {
  const caseDoc: CaseDoc = {
    id: "case-1",
    coachId: "coach-asha",
    title: "Margin Drop",
    scenario: "Revenue rose 15% while margin fell 8%.",
    goals: [
      {
        id: "goal-secret-1",
        text: "PRIVATE_SEPARATE_VOLUME_FROM_MARGIN",
        criterion: "PRIVATE_CRITERION_EXPLAINS_UNITS_VS_MARGIN",
      },
      {
        id: "goal-secret-2",
        text: "PRIVATE_CHECK_DISCOUNTING",
        criterion: "PRIVATE_CRITERION_NAMES_DATA_SOURCE",
      },
    ],
    createdAt: "2026-12-21T09:00:00.000Z",
  };

  const assignment: AssignmentDoc = {
    id: "assign-1",
    caseId: "case-1",
    learnerId: "learner-ravi",
    status: "answered",
    goalMarks: { "goal-secret-1": "met" },
    createdAt: "2026-12-21T09:05:00.000Z",
  };

  const entries: EntryDoc[] = [
    {
      id: "entry-1",
      type: "initial_answer",
      text: "Answer:\nCut discounts\n\nReasoning:\nMargins are shrinking",
      createdAt: "2026-12-21T09:10:00.000Z",
    },
    {
      id: "entry-2",
      type: "ai_question",
      text: "What data would confirm discounting caused the margin drop?",
      goalId: "goal-secret-2",
      createdAt: "2026-12-21T09:11:00.000Z",
    },
  ];

  it("strips goalId from toLearnerEntryView", () => {
    const view = toLearnerEntryView(entries[1]);
    expect(Object.keys(view).sort()).toEqual([
      "createdAt",
      "id",
      "text",
      "type",
    ]);
    expect(JSON.stringify(view)).not.toContain("goalId");
    expect(JSON.stringify(view)).not.toContain("goal-secret-2");
  });

  it("strips goals, criteria, goalMarks, and goalId from toLearnerAssignmentDetailView", () => {
    const view = toLearnerAssignmentDetailView(assignment, caseDoc, entries);
    const serialized = JSON.stringify(view);

    expect(serialized).not.toContain("PRIVATE_");
    expect(serialized).not.toContain("criterion");
    expect(serialized).not.toContain("goalMarks");
    expect(serialized).not.toContain("goalId");
    expect(serialized).not.toContain("goal-secret");
    expect(view.entries.map((e) => e.id)).toEqual(["entry-1", "entry-2"]);
  });
});

describe("Firestore entry submission, AI probing, retry, and revision (mocked)", () => {
  const seed = {
    users: {
      "coach-asha": { name: "Asha", role: "coach" },
      "learner-ravi": { name: "Ravi", role: "learner" },
      "learner-meera": { name: "Meera", role: "learner" },
    },
    cases: {
      "case-1": {
        coachId: "coach-asha",
        title: "Margin Drop",
        scenario: "Revenue rose while profit dropped.",
        goals: [
          {
            id: "goal-ue-1",
            text: "SECRET_UNIT_ECONOMICS_DRIVER",
            criterion: "SECRET_CRITERION_UNIT_COSTS_AND_PRICE",
          },
          {
            id: "goal-data-2",
            text: "SECRET_DATA_VALIDATION_NEEDED",
            criterion: "SECRET_CRITERION_CITES_DATA_TO_CHECK",
          },
        ],
        createdAt: "2026-12-21T09:00:00.000Z",
      },
    },
    assignments: {
      "assign-1": {
        caseId: "case-1",
        learnerId: "learner-ravi",
        status: "assigned",
        goalMarks: { "goal-ue-1": "not_yet" },
        createdAt: "2026-12-21T09:05:00.000Z",
      },
    },
  };

  it("saves the first answer, updates status to answered, and locks against edits", async () => {
    const mock = createMockFirestore(seed);

    const first = await submitInitialAnswer(
      mock.db,
      "learner-ravi",
      "assign-1",
      {
        answer: "Audit SKU margins",
        reasoning: "Discounted lines may be driving revenue growth.",
      },
      "2026-12-21T10:00:00.000Z",
    );

    expect(first.ok).toBe(true);
    expect(mock.dump("assignments/assign-1")?.status).toBe("answered");
    expect(mock.listEntries("assign-1")).toHaveLength(1);

    const second = await submitInitialAnswer(
      mock.db,
      "learner-ravi",
      "assign-1",
      {
        answer: "Overwrite attempt",
        reasoning: "Should be blocked",
      },
      "2026-12-21T10:05:00.000Z",
    );

    expect(second.ok).toBe(false);
    expect(mock.listEntries("assign-1")).toHaveLength(1);
    const saved = mock.listEntries("assign-1")[0].data();
    expect(String(saved?.text)).toContain("Audit SKU margins");
    expect(String(saved?.text)).not.toContain("Overwrite attempt");
  });

  it("preserves initial answer when Gemini fails or returns invalid JSON, then succeeds on retry without duplicating", async () => {
    const mock = createMockFirestore(seed);

    await submitInitialAnswer(
      mock.db,
      "learner-ravi",
      "assign-1",
      {
        answer: "Audit SKU margins",
        reasoning: "Discounts grew faster than sales.",
      },
      "2026-12-21T10:00:00.000Z",
    );

    // 1. Network / API error
    const failingGen = vi.fn(async () => {
      throw new Error("Gemini 503");
    });
    const failedCall = await generateAndSaveProbingQuestions(
      mock.db,
      failingGen,
      "learner-ravi",
      "assign-1",
      "2026-12-21T10:01:00.000Z",
    );
    expect(failedCall.ok).toBe(false);
    expect(mock.dump("assignments/assign-1")?.status).toBe("answered");
    expect(mock.listEntries("assign-1")).toHaveLength(1);

    // 2. Invalid JSON response
    const badJsonGen = vi.fn(async () => "Here are my thoughts: ...");
    const badJsonCall = await generateAndSaveProbingQuestions(
      mock.db,
      badJsonGen,
      "learner-ravi",
      "assign-1",
      "2026-12-21T10:02:00.000Z",
    );
    expect(badJsonCall.ok).toBe(false);
    expect(mock.dump("assignments/assign-1")?.status).toBe("answered");
    expect(mock.listEntries("assign-1")).toHaveLength(1);

    // 3. Valid retry succeeds and stores goalId server-side
    const goodGen = vi.fn(async () =>
      JSON.stringify({
        questions: [
          {
            goalId: "goal-ue-1",
            question:
              "You noted discounts grew faster—how would you test whether SKU cost also shifted?",
          },
          {
            goalId: "goal-data-2",
            question:
              "Which report would you pull first to verify your discount hypothesis?",
          },
        ],
      }),
    );
    const retryOk = await generateAndSaveProbingQuestions(
      mock.db,
      goodGen,
      "learner-ravi",
      "assign-1",
      "2026-12-21T10:03:00.000Z",
    );
    expect(retryOk.ok).toBe(true);
    expect(mock.dump("assignments/assign-1")?.status).toBe("probed");
    expect(mock.listEntries("assign-1")).toHaveLength(3);

    // Second generation attempt is blocked
    const duplicate = await generateAndSaveProbingQuestions(
      mock.db,
      goodGen,
      "learner-ravi",
      "assign-1",
      "2026-12-21T10:04:00.000Z",
    );
    expect(duplicate.ok).toBe(false);
    expect(mock.listEntries("assign-1")).toHaveLength(3);

    // Learner view strips goalId, goal text, and criteria
    const learnerDetail = await getLearnerAssignmentDetail(
      mock.db,
      "learner-ravi",
      "assign-1",
    );
    const serialized = JSON.stringify(learnerDetail);
    expect(serialized).not.toContain("goal-ue-1");
    expect(serialized).not.toContain("goal-data-2");
    expect(serialized).not.toContain("SECRET_");
    expect(learnerDetail?.entries).toHaveLength(3);
  });

  it("appends exactly one revision after probing without overwriting prior entries", async () => {
    const mock = createMockFirestore(seed);

    await submitInitialAnswer(
      mock.db,
      "learner-ravi",
      "assign-1",
      { answer: "Initial ans", reasoning: "Initial reasoning" },
      "2026-12-21T10:00:00.000Z",
    );

    // Cannot revise before probing
    const tooEarly = await submitLearnerRevision(
      mock.db,
      "learner-ravi",
      "assign-1",
      { answer: "Revised ans", reasoning: "Revised reasoning" },
    );
    expect(tooEarly.ok).toBe(false);

    const gen = vi.fn(async () =>
      JSON.stringify({
        questions: [
          {
            goalId: "goal-ue-1",
            question: "What changed at the unit level in your reasoning?",
          },
        ],
      }),
    );
    await generateAndSaveProbingQuestions(
      mock.db,
      gen,
      "learner-ravi",
      "assign-1",
      "2026-12-21T10:01:00.000Z",
    );

    const rev1 = await submitLearnerRevision(
      mock.db,
      "learner-ravi",
      "assign-1",
      { answer: "Revised ans", reasoning: "Checked COGS vs discounting" },
      "2026-12-21T10:05:00.000Z",
    );
    expect(rev1.ok).toBe(true);
    expect(mock.dump("assignments/assign-1")?.status).toBe("revised");
    expect(mock.listEntries("assign-1")).toHaveLength(3);

    // Second revision blocked
    const rev2 = await submitLearnerRevision(
      mock.db,
      "learner-ravi",
      "assign-1",
      { answer: "Overwrite", reasoning: "Should fail" },
    );
    expect(rev2.ok).toBe(false);

    const entryTypes = mock
      .listEntries("assign-1")
      .map((d) => String(d.data()?.type))
      .sort();
    expect(entryTypes).toEqual([
      "ai_question",
      "initial_answer",
      "learner_revision",
    ]);
  });

  it("blocks another learner from reading or answering someone else's assignment", async () => {
    const mock = createMockFirestore(seed);

    const otherView = await getLearnerAssignmentDetail(
      mock.db,
      "learner-meera",
      "assign-1",
    );
    expect(otherView).toBeNull();

    const otherSubmit = await submitInitialAnswer(
      mock.db,
      "learner-meera",
      "assign-1",
      { answer: "Nope", reasoning: "Not my assignment" },
    );
    expect(otherSubmit.ok).toBe(false);
    expect(mock.dump("assignments/assign-1")?.status).toBe("assigned");
  });

  it("returns a safe error without mutating state when a write fails", async () => {
    const mock = createMockFirestore(seed, { failOnWrite: true });

    const res = await submitInitialAnswer(
      mock.db,
      "learner-ravi",
      "assign-1",
      { answer: "Keep this draft", reasoning: "Write failure test" },
    );

    expect(res.ok).toBe(false);
    expect(mock.dump("assignments/assign-1")?.status).toBe("assigned");
    expect(mock.listEntries("assign-1")).toHaveLength(0);
  });
});
