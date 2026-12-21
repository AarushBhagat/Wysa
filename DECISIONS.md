# Architecture & Design Decisions

## Phase 1: Coach Creates and Assigns

### 1. Store private thinking goals as `{ id, text }[]` instead of `string[]`
- **Why:** Later phases link AI probing questions (`entries.goalId`) and coach unaided marks (`assignments.goalMarks`) back to specific goals. Stable IDs avoid breaking references if a goal's wording is edited or reordered.
- **Changed / rejected:** Bare string arrays were rejected because array indices shift on edits and raw goal text is brittle as a foreign key.

### 2. Add a short `title` field to `cases`
- **Why:** Similar business cases are hard to tell apart in assignment lists and the Phase 5 progress view using only multi-sentence `scenario` text.
- **Changed / rejected:** Relying solely on truncated scenario text was rejected for readability.

### 3. Explicit allowlist projection for learner payloads (`toLearnerCaseView` / `toLearnerAssignmentView`)
- **Why:** Private goals and goal marks must never reach the learner's browser (including inside React Server Component serialized payloads). Building learner-facing objects via an explicit allowlist guarantees omitted fields cannot leak by accident.
- **Changed / rejected:** Passing full `CaseDoc` objects to learner UI components and merely hiding `goals` in JSX was rejected because RSC props are still serialized to the client.

### 4. Pass `db` into `lib/firestore-cases.ts` helpers
- **Why:** Importing `lib/firebase.ts` initializes `firebase-admin` at module load time, which fails without real credentials. Passing `db` into data helpers lets Vitest run against a lightweight in-memory mock Firestore with zero real keys or network calls.
- **Changed / rejected:** Calling the global `db` singleton directly inside `lib/firestore-cases.ts` was rejected to keep unit tests simple and isolated.

### 5. Skip installing `server-only` and pin `vitest@^4`
- **Why:** Keeps dependencies strictly minimal (only `vitest` was approved as a new dev dependency). Server-only access is enforced by keeping all `@/lib/firebase` imports inside Server Components and `"use server"` action modules. `vitest@^4` was chosen over v5 because v5 requires `@types/node` `^22 || >=24`, while the template uses `@types/node@20`.

### 6. Known limitation: Demo user switching replaces real authentication
- **Why:** The prototype lets reviewers switch between `coach-asha`, `learner-ravi`, and `learner-meera` from `/` without login. Server Actions validate user IDs, roles, and case ownership against Firestore, but there is no session cookie or cryptographic auth. Real auth would be required before production use.

## Phase 2: Learner Answers + Light UI Polish

### 7. Store "My answer" and "My reasoning" inside `entries.text`
- **Why:** Preserves the exact `assignments/{id}/entries (type, text, goalId?, createdAt)` schema without adding extra Firestore fields. `formatInitialAnswerText` and `parseInitialAnswerText` in `lib/entries.ts` keep display cleanly split into two sections.
- **Changed / rejected:** Adding separate `answer` / `reasoning` fields on the entry document was rejected to avoid changing the agreed data model.

### 8. Lock the first answer inside a Firestore transaction
- **Why:** The first answer is the coach's unaided baseline. Checking `status === "assigned"` and checking for an existing `initial_answer` entry inside `db.runTransaction(...)` before writing the entry and updating `status: "answered"` atomically prevents overwrites, edits, and duplicate submissions (even on double-submit or direct `POST`).

### 9. Controlled inputs on the learner answer form
- **Why:** React 19 resets uncontrolled forms after a Server Action resolves. Keeping `answer` and `reasoning` in component state guarantees typed text is preserved when validation fails or Firestore returns a write error.

### 10. Explicit allowlist projection for learner entries and detail payloads
- **Why:** `toLearnerEntryView` omits `goalId` (ready for Phase 3 AI questions) and `toLearnerAssignmentDetailView` omits `goals` and `goalMarks`, so private coaching intent never enters serialized RSC payloads sent to the learner's browser.

### 11. Light UI polish with Tailwind only and one accent colour
- **Why:** Shared `AppHeader` and `StatusBadge` components, neutral `zinc` cards (light/dark aware), and a single `indigo` accent for primary actions and focus-visible rings keep the app readable on desktop and mobile with zero new UI libraries and zero animations.

### 12. Turbopack Tailwind CSS loader in `next.config.ts`
- **Why:** Next.js `16.5.3` uses `@tailwindcss/turbopack` via `turbopack.rules` for `*.css` instead of `postcss.config.mjs`. Registering the already-installed loader fixed the `Unknown at rule: @theme` warning with no extra dependencies.

## Phase 3 Part A: Goal Criteria, AI Probing Questions, and Revision

### 13. Add optional `criterion` and `criterionAddedAt` fields on `Goal`
- **Why:** New cases require a "Demonstrated" criterion for every goal at creation time. Making the fields optional preserves existing Phase 1 cases without deleting or migrating data.
- **Legacy case rule:** `addMissingCriteriaForCoach` runs in a transaction and **only** fills goals currently missing a criterion, recording `criterionAddedAt` and never altering goal IDs, goal text, or previously set criteria. This works once for both unassigned cases and legacy already-assigned cases.

### 14. Save initial answer and generate AI questions in two separate steps
- **Why:** Committing `initial_answer` (`status: "answered"`) first guarantees a Gemini outage, timeout, or invalid JSON response can never lose or unlock the learner's unaided baseline.
- **Retry & idempotency:** `generateAndSaveProbingQuestions` runs Gemini outside the Firestore transaction, validates the output strictly, and then appends 1–2 `ai_question` entries inside a transaction that verifies none already exist.

### 15. Immutable AI system instruction, prompt delimiters, and leak guard
- **Why:** Learner text is wrapped in `<learner_answer>...</learner_answer>` (with closing tags neutralized) and marked as untrusted data. `FIXED_PROBE_SYSTEM_INSTRUCTION` prohibits answering, grading, or revealing goals/criteria.
- **Changed / rejected:** Trusting Gemini's structured JSON alone was rejected; `validateProbingQuestionsResponse` also enforces 1–2 non-empty questions, valid `goalId` membership, and rejects outputs containing goal IDs or substantial verbatim goal/criterion text.

### 16. Append-only entry lifecycle (`initial_answer` → `ai_question` → `learner_revision`)
- **Why:** Each stage checks inside a Firestore transaction that no entry of that type already exists, and no update/delete entry helpers exist anywhere. This keeps the coaching audit trail intact for Part B review.

### 17. Inject the Gemini generator function into `generateAndSaveProbingQuestions`
- **Why:** Mirrors the injectable `db` pattern so Vitest can simulate API failures, malformed JSON, and valid responses with zero real API keys or network calls.

## Phase 3 Part B: Coach Review and Feedback

### 18. Store published review ratings & explanations on `assignments` and save only on Publish
- **Why:** Drafts are held in controlled React state until the coach clicks **Publish feedback**, so partial or accidental edits can never leak to learners or get lost on a failed publish.
- **Read-only lock:** `publishCoachReview` checks `status === "revised"` and zero existing `coach_feedback` entries inside a Firestore transaction before saving `review`, `reviewedAt`, `goalMarks`, `status: "reviewed"`, and appending a `coach_feedback` entry atomically.

### 19. Store full three-level ratings and derive binary `goalMarks` from initial rating only
- **Why:** Preserves `not_demonstrated` / `partially_demonstrated` / `demonstrated` for both initial and revised answers so the future progress view can show partial improvement, while deriving `goalMarks` strictly from the initial (unaided) rating where only `demonstrated` counts as `met` (`partially_demonstrated` and `not_demonstrated` count as `not_yet`).

### 20. Expose published feedback to learners with neutral `"Area 1"`, `"Area 2"` labels
- **Why:** `toLearnerFeedbackView` returns `null` until `status === "reviewed"`, then maps each goal by index to `{ label: "Area N", initialRating, revisedRating, explanation }`. The appended `coach_feedback` entry uses the same neutral labels so private goal text, criteria, and `goalId` never enter learner payloads or the entry log.
- **Changed / rejected:** Passing goal IDs or coach-only goal headings to the learner view and hiding them in CSS was rejected because RSC props are serialized to the client.

### 21. Coach workspace layout and compact review timeline
- **Why:** Placed **Your cases** above a collapsible **New case** panel (kept mounted so drafts persist), showed collapsed case cards with visible assign controls and status/review links, merged criteria editing inline under each goal with subtler neutral styling, and added an **Awaiting review** banner linking to `/coach/[id]/reviews/[assignmentId]`.

## Phase 5: Unaided Transfer Assessment & Progress Comparison

### 22. Link transfer cases and enforce one transfer per reviewed assignment atomically
- **Why:** Additive `kind?: "standard" | "transfer"`, `sourceAssignmentId?`, and `transferAssignmentId?` fields keep existing Firestore documents valid without deleting or migrating data. `createTransferCaseForCoach` runs in a transaction that verifies coach ownership, `status === "reviewed"`, zero missing criteria, a scenario distinct from the original (normalized whitespace/case), and no existing `transferAssignmentId`. Goals and criteria are copied verbatim with their original IDs so progress comparisons align goal-for-goal.

### 23. Server-enforced no-AI, no-revision independent challenge
- **Why:** Hiding UI controls isn't enough. `submitInitialAnswerAction` skips Gemini completely when `isTransfer` is true, and both `generateAndSaveProbingQuestions` and `submitLearnerRevision` reject transfer assignments on the server. Once submitted, `status: "answered"` goes straight to the coach's **Awaiting review** queue.

### 24. Single unaided transfer rating and neutral `"Area N"` progress projection
- **Why:** Transfer reviews store `transferReview` (`{ rating, explanation }`) separately from standard `{ initialRating, revisedRating, explanation }` reviews and derive binary `goalMarks` (`demonstrated` → `met`). `buildProgressComparison` highlights **Initial (unaided)** vs **Transfer (unaided)** alongside **Revised (AI-guided)**, keeps **Partially Demonstrated** visible, displays `"pending"` for missing stages (never `0`), labels the view `"One transfer case is a signal, not proof of improvement."`, and notes that `"unaided"` only guarantees no AI help inside ThinkLoop (outside tools cannot be checked, and prior feedback was already seen).
