# Smart Revision Engine and Classroom Assessments

**Added:** 29 October 2026  
**Migration:** `c48f7d2e913a` (revises `a9c4e1b7d260`)  
**Frontend route:** `/classroom`  
**Related route:** `/bookmarks` (Revision Queue)

This feature adds two connected study workflows without merging their records into ordinary Question Lab practice:

1. **Smart Revision Engine** schedules accessible questions for later review based on server-observed practice and completed Quiz Lab outcomes. Students can also self-rate a revisited question.
2. **Classroom Assessments** lets assigned faculty assemble assessments from the existing question bank, publish them to one cohort/subject scope, and review student submissions and topic aggregates. Students take an assignment through the existing Quiz Lab engine.

## Database changes

- `revision_schedules` stores one user/question schedule, due date, review interval, repetition count, ease factor, last outcome and review count.
- `classroom_assessments` stores faculty-authored cohort/subject assessments, the ordered question IDs, immutable server-side question snapshots, timing window, attempt limit and lifecycle state.
- `quiz_attempts.assessment_id` links a Quiz Lab attempt to its classroom assessment. A normal Quiz Lab attempt leaves this field empty.

Question snapshots can retain answer keys server-side to make attempts stable if source questions later change. Public/in-progress question payloads do not include answer keys, solution text or correctness flags.

## Smart Revision API

### `GET /revision?limit=40`

Returns the authenticated user's due and upcoming question schedules, summary counts, and up to eight topic recommendations derived from visible content and recent practice/quiz outcomes. `limit` is 1–100. Safe question payloads exclude answer keys and solution text.

Topic accuracy is presented as meaningful only with at least three verified gradable choice responses. Written, unverified and unanswered responses are surfaced for review rather than treated as incorrect mastery evidence.

### `POST /revision/{question_id}/review`

Body:

```json
{"rating":"again|hard|good|easy","note":"optional note"}
```

The server checks that the question is accessible to the signed-in user, updates their schedule and returns the next due date. A self-rating changes spacing; it **does not** verify an answer or solution.

Ordinary `POST /practice-attempts` and completed Quiz Lab submissions update revision schedules automatically. Classroom quiz answers do not create `PracticeAttempt` records and therefore remain distinct from ordinary Question Lab practice history.

## Classroom assessment API

All routes require authentication. Authorization is enforced on the backend for every request.

| Method and path | Purpose and scope |
|---|---|
| `GET /classroom/question-bank?cohort_id=…&subject_id=…` | Safe question picker, only in an active faculty assignment or platform-admin scope. Search/limit parameters are supported. |
| `GET /classroom/faculty/assessments` | Assessments in the caller's assigned cohort/subject scopes; platform admins can inspect the register. |
| `POST /classroom/assessments` | Create a draft or publish immediately using 1–100 accessible question IDs. |
| `PATCH /classroom/assessments/{id}` | Edit draft title, instructions, questions and timing/attempt settings. Published assessments cannot be edited. |
| `POST /classroom/assessments/{id}/publish` | Publish a draft after server-side validation. |
| `POST /classroom/assessments/{id}/close` | Stop new attempts on a published assessment. Existing attempts continue to obey their server-side timer/deadline. |
| `GET /classroom/assessments` | List published/closed assessments for the signed-in student's currently selected cohort and own attempts. No answer keys are returned. |
| `POST /classroom/assessments/{id}/start` | Start or resume an owned attempt if the user is an active student member of the assessment cohort and the assessment is available. |
| `GET /classroom/assessments/{id}/results` | Faculty-scoped submission report and topic aggregate. Accuracy counts only verified gradable choice responses. |

## Assessment rules

- Faculty authoring and results are restricted to active assigned cohort/subject scopes. Platform administration does not remove the need to choose a teaching scope for authoring.
- Students only receive published/closed assessments for their selected active student cohort; start also verifies that the selected cohort and active membership match the assessment scope. The backend returns not-found for cross-scope direct requests.
- Question selection is validated server-side against the chosen subject and catalogue access rules. The assessment stores immutable question snapshots so question-bank edits do not silently rewrite an existing assessment.
- The existing Quiz Lab engine owns active attempts, accepted answers, grading, elapsed time and timeout behavior. Server timestamps determine the applicable duration/deadline; a browser refresh does not restart the attempt.
- The system permits only one active Quiz Lab attempt per user at a time, and the backend enforces the assessment attempt limit and idempotent submission.
- Only explicitly verified single-/multiple-choice answer keys can contribute correct/incorrect scores. Written answers and unverified choice answers remain review items and are excluded from the accuracy denominator.
- Results and audit events are scoped to the appropriate faculty/admin role. Student-facing serializers do not expose the assessment snapshot or answer key.

## Frontend integration

- Students open **Assignments** from the workspace navigation, resume an in-progress attempt, start an eligible assignment, or open the latest Quiz Lab result.
- Faculty open **Classroom assessments**, choose an active assigned subject/cohort, search and select questions, configure optional duration and dates, set attempt count, create a draft or publish, then review submissions and topic aggregates.
- The Revision Queue includes the spaced schedule, due items, self-ratings and topic recommendations. It provides direct paths back to the relevant topic and Quiz Lab.
- Both new surfaces reuse the Fresh Study Nook components/tokens and include loading, empty, error, mobile and reduced-motion states.

## Applying and validating the change

Run from `backend/`:

```bash
python -m alembic upgrade head
python -m pytest -q
```

Run from `frontend/`:

```bash
npm test
npm run lint
npm run build
```

The local verification for this checkpoint passed **278 backend tests**, **225 frontend Node tests**, a fresh SQLite upgrade through `c48f7d2e913a`, `alembic check` with no model drift, and TypeScript-based syntax parsing of changed JSX/JavaScript. Vite and ESLint could not be run in the extracted build environment because their executables/dependencies were not installed and npm registry access was unavailable. A live PostgreSQL deployment and real browser interaction still require a separate release check.
