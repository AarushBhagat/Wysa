# ThinkLoop

ThinkLoop is a multi-user coaching workspace where a **coach** improves how a **learner** thinks about business cases without the two ever talking directly. An AI thinking partner sits between them—probing gaps in the learner's reasoning against the coach's private goals and criteria without ever answering, grading, or revealing those goals.

## How It Works

1. **Coach creates & assigns a case** (`/coach/[id]`):
   - Writes a business scenario (visible to the learner) and 1–5 **private thinking goals** with **"Demonstrated" criteria** (hidden from the learner).
   - Assigns the case to a learner (`Ravi` or `Meera`).
2. **Learner submits an unaided first answer** (`/learner/[id]/assignments/[assignmentId]`):
   - Submits **My answer** and **My reasoning**.
   - Locked immediately in a Firestore transaction as the unaided baseline.
3. **AI asks up to 2 probing questions**:
   - Gemini receives the scenario, private goals/criteria, and learner text (wrapped as untrusted data) and returns structured JSON.
   - Each question targets one `goalId` and refers to something the learner wrote.
   - If Gemini fails or returns invalid JSON, the learner's answer stays saved and a **Retry follow-up questions** button is offered.
4. **Learner submits one revision**:
   - Reflects on the follow-up questions and submits one append-only revision.
5. **Coach reviews & publishes feedback** (`/coach/[id]/reviews/[assignmentId]`):
   - Inspects the scenario, initial answer, exact AI questions with targeted goals, and revision.
   - Rates each goal separately on Initial and Revised answers (`Not Demonstrated`, `Partially Demonstrated`, `Demonstrated`) with an explanation.
   - Feedback stays hidden until **Publish feedback**, then becomes read-only. Learners see `"Area 1"`, `"Area 2"`, … with ratings and explanations—never private goal text or criteria.
6. **Unaided transfer challenge & progress comparison** (`/coach/[id]/progress`, `/learner/[id]/progress`):
   - From a reviewed assignment, the coach can create one linked **transfer case** with a new scenario and the original goals/criteria copied and locked.
   - On the learner side, it appears as an **Independent challenge**: one submission, with AI probing and revisions disabled on the server.
   - The progress view compares **Initial (unaided)**, **Revised (AI-guided)**, and **Transfer (unaided)**, highlighting Initial vs Transfer and showing `"pending"` for missing stages.

## Architecture & Guardrails

- **Privacy boundary:** All Firestore and Gemini calls run on the server. Learner views use explicit allowlist projections (`toLearnerCaseView`, `toLearnerEntryView`, `toLearnerFeedbackView`, `buildProgressComparison`) so `goals`, `criterion`, `goalId`, and `goalMarks` never enter serialized React Server Component payloads.
- **Prompt-injection & output guard:** Learner text is delimited inside `<learner_answer>` tags with an immutable system instruction (`FIXED_PROBE_SYSTEM_INSTRUCTION`). Responses are parsed and validated (`validateProbingQuestionsResponse`) for schema, 1–2 questions, valid `goalId` membership, and no leaked goal/criterion/ID text.
- **Append-only entries:** `initial_answer`, `ai_question`, `learner_revision`, and `coach_feedback` entries are never overwritten or deleted.
- **Design log:** See [DECISIONS.md](./DECISIONS.md) for architectural choices and trade-offs.

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript, Turbopack)
- **Styling:** Tailwind CSS v4
- **Database:** Firebase Firestore (`firebase-admin`)
- **AI:** Google Gemini (`@google/genai`)
- **Testing:** Vitest (unit & mocked Firestore/Gemini integration tests)

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Create `.env.local` in the project root (ignored by git):
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   FIREBASE_PROJECT_ID=your_project_id
   FIREBASE_CLIENT_EMAIL=your_service_account_email
   FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and click **Load demo users** if the user list is empty.

4. **Run tests & checks (no real keys or network required):**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

## Known Limitations

- **Demo user switching replaces authentication:** Users switch between `coach-asha`, `learner-ravi`, and `learner-meera` from `/`. Server actions validate user IDs, roles, and case/assignment ownership against Firestore, but real session authentication is not implemented.
- **Transfer signal vs proof:** One transfer case is a signal, not proof of improvement. `"Unaided"` means no AI help inside ThinkLoop; outside tools cannot be checked, and the learner has already seen feedback on the first case.
