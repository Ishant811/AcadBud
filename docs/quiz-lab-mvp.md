# Quiz Lab MVP

## Scope

Quiz Lab is a dedicated, persistent assessment flow that uses questions already stored in AcadBud. It is separate from ordinary Question Lab practice attempts.

### Student experience

- Quick, timed, topic-focused, mixed-topic and saved-question quiz entry points.
- Optional subject, topic, question-collection, text/paper search and exam-year filters.
- A question-at-a-time taking view with question navigator, optional server deadline, mark-for-review, clear answer, previous/next and submission confirmation.
- Answers and review flags persist through the API; refreshing restores the active attempt.
- Results show correct/incorrect/unanswered/needs-review counts, elapsed time, question review and subject/topic-level breakdown. The history list shows saved attempts and a recent-vs-previous scored-attempt comparison when at least two scores exist.
- Dashboard, Syllabus Studio, Question Lab, Revision Queue and Study Companion entry points are connected to Quiz Lab.

## API

- `POST /quizzes` — create an attempt from the currently accessible question catalogue or explicit saved-question IDs.
- `GET /quizzes/active` — retrieve the signed-in user's active session metadata.
- `GET /quizzes/history` — paginated submitted/timed-out attempts.
- `GET /quizzes/{attempt_id}` — restore a user's active attempt; completed attempts return metadata only.
- `PATCH /quizzes/{attempt_id}/questions/{attempt_question_id}` — persist the selected options/written response/review flag.
- `POST /quizzes/{attempt_id}/submit` — idempotently lock and grade the attempt.
- `GET /quizzes/{attempt_id}/results` — return result review only after submission or timeout.

All attempt endpoints scope reads and writes to the authenticated owner. Only one in-progress quiz is allowed per user; the database partial unique index backs up the server-side check. A quiz's deadline is created and checked on the backend. A browser clock is only used to display a countdown; it does not decide whether answers are accepted.

## Grading and answer-key safety

- Question content is snapshotted when the quiz starts so later edits/deletion do not mutate an in-flight quiz or its review.
- In-progress responses include option labels/text but never include the `is_correct` flag, verified answer, or solution.
- Automatic grading is limited to supported single-choice/multiple-choice questions with an explicitly verified answer key and at least one correct option.
- Written answers and unverified choice keys are kept for review and are not automatically assigned a correct/incorrect score.
- Quiz attempts do not create `PracticeAttempt` records; the two histories remain independent.
- Timed-out sessions are finalized by the backend on the next request after their deadline; the frontend auto-submits when its display countdown reaches zero.

## Database migration and release checks

The feature adds migration `a9c4e1b7d260_add_quiz_lab_sessions.py`, creating `quiz_attempts` and `quiz_attempt_questions`, including an immutable question snapshot and a partial unique index limiting active sessions per user.

From `backend/`, deploy the migration with:

```sh
python -m alembic upgrade head
python -m alembic check
python -m pytest -q
```

From `frontend/`, verify the complete frontend release gate in an environment with dependencies installed:

```sh
npm run verify:release
```

## Verification status for this checkpoint

- Backend tests: **267 passed**.
- Alembic: one head; fresh upgrade and `alembic check` passed.
- Frontend Node tests: **220 passed**.
- TypeScript compiler parser successfully parsed all changed JSX/JavaScript files.
- `npm run lint` and `npm run build` were **not run successfully** because this extracted environment has no local ESLint/Vite executable and dependency registry access was unavailable. They remain required release checks.
- No live production DB or deployment was modified or tested as part of this source checkpoint.
