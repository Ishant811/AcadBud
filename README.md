# AcadBud

AcadBud is a study workspace for college students and the staff who support them. It combines a React web app with a FastAPI service and a relational database.

## What is included

- Student onboarding, college/cohort selection, syllabus browsing and personal study progress.
- PYQ and practice-question browsing, focused one-question-at-a-time practice mode, bookmarks and question-bank administration.
- Personal study plans and deadlines, plus shared class announcements and approval-based access.
- Admin tools for institutions, cohorts, syllabus versions, invitations, users and access requests.
- Optional Gemini study assistance and a private PDF question-import review workflow.

The repository contains the application source, Alembic migrations, tests, sample seed data, deployment templates and technical guides. The CSV files in `database/seed/` are samples; replace them with reviewed academic data before presenting the catalogue as complete.

## Project layout

```text
backend/                 FastAPI app, models, schemas, services, migrations and tests
database/seed/           Sample CSV data
deploy/                  Deployment runbook, environment template and service units
docs/                     API contract, integration notes and technical guides
frontend/src/app/         Route configuration and workspace coordination
frontend/src/components/  Shared shell, controls and question authoring UI
frontend/src/features/    Feature pages grouped by domain
frontend/src/styles/      Tokens, shell, shared components and feature styles
```

The active interface uses the Fresh workspace family. `frontend/src/App.jsx` imports `frontend/src/styles/app.css` and `frontend/src/styles/tokens.css`. `app.css` imports four purpose-based stylesheets: `fresh-interface.css` (workspace layout and component foundations), `fresh-entry-experience.css` (authentication and onboarding), `fresh-finish-polish.css` (page-specific refinement), and `fresh-motion-system.css` (motion and interaction feedback). `tokens.css` is the shared colour-token source. Older style files remain in the repository for reference/legacy components but are not part of the active `app.css` import stack. Keep new styles in an existing stylesheet according to responsibility; don't create parallel theme overrides or a second global catch-all stylesheet.

## Local development

### Backend

Use Python 3.12 or newer. From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` for local development. The example uses a local SQLite database. Generate a private signing key for `SECRET_KEY`; do not commit or share `.env` files. Then run:

```powershell
alembic upgrade head
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000` and its OpenAPI page at `http://localhost:8000/docs`.

For local legacy-auth development, an existing account can be promoted with `python -m scripts.make_admin you@example.com` from `backend/`. For a Supabase-auth rollout, use the guarded one-time procedure in [`supabase/auth_hooks/README.md`](supabase/auth_hooks/README.md) and `python -m scripts.bootstrap_platform_admin owner@example.com --confirm` only after the owner's verified identity is linked.

### Frontend

In a second terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` in `frontend/.env` to the backend origin, normally `http://localhost:8000`. Vite serves the app at `http://localhost:5173`.

### Optional services

- **PDF imports:** Start the separate worker from `backend/` with `python -m scripts.process_pdf_imports`. Configure `PDF_IMPORT_DIR` to a durable private location. Uploaded PDFs must never be stored in a public bucket. OCR is optional and disabled by default; see `backend/docs/pdf-ocr.md`.
- **Gemini:** Set `GEMINI_API_KEY` only in the backend environment to enable AI study tasks. User-provided content sent to the AI endpoint is sent to Google’s Gemini API.
- **Question images:** Supabase Storage is optional for local development. If enabled, the `question-images` bucket is public in the current URL model and must contain only diagrams intended for public viewing.

## Sample seed data

`database/seed/` contains sample CSVs, not a complete production catalogue.

| File | Required columns |
| --- | --- |
| `program.csv` | college, branch, year, semester |
| `subjects.csv` | subject_code, subject_name, type |
| `syllabus.csv` | subject_code, unit_no, unit_title, topic_code, topic_name |
| `pyqs.csv` | subject_code, exam_year, exam_type, question_no, question_text, marks, topic_code |
| `datesheet.csv` | subject_code, exam_type, date |
| `deadlines.csv` | title, due_date |

Optional columns and accepted values are documented in the import scripts. Review and replace the sample data, then load it into a migrated local database with `python -m scripts.bootstrap` from `backend/`.

## Checks

Run these before preparing a release:

```powershell
# Frontend, from frontend/
npm run verify:release
# Equivalent explicit steps: npm run lint, npm test, npm run build

# Backend, from backend/
python -m unittest discover -s tests -v
```

`npm run verify:release` is a sequential release gate: lint, frontend tests, then the production build. It stops at the first failing stage. A green source-test run alone is not a release pass. Before deploying a schema change, rehearse the Alembic upgrade on a disposable database of the same engine/version as the target, verify the resulting schema, and use the staging smoke checklist in the deployment runbook. Never point a local migration rehearsal at production data.

The checks validate local code only. They do not verify cloud credentials, production database state, storage policies, or a live deployment.

## Online deployment

The documented target is a Vercel-hosted frontend, a persistent EC2 FastAPI API and PDF worker, and PostgreSQL on Supabase. Put HTTPS/TLS in front of the API. Configure exact frontend origins in backend `CORS_ORIGINS`; set frontend `VITE_API_URL` to the HTTPS API URL. Keep `SECRET_KEY`, `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` on the backend only.

Before releasing:

1. Review the full runbook at [`deploy/EC2_DEPLOYMENT.md`](deploy/EC2_DEPLOYMENT.md) and the schema adoption guide at [`docs/database-migration.md`](docs/database-migration.md).
2. Configure production environment values and confirm the database backup and restore process.
3. Apply Alembic migrations to the intended database and verify the resulting schema. Do not stamp or upgrade an existing database without following the adoption guide.
4. Configure the private PDF worker directory and storage access policy. Keep uploaded student documents private.
5. Replace sample seed data with verified syllabus and question-bank data.
6. Run the deployed smoke-check list in the deployment runbook. This source tree does not imply that any cloud environment has been deployed or verified.

## Data and security notes

- Never commit `.env`, credentials, real student uploads, or database files.
- Use Alembic for all schema changes; automatic schema creation is not the production migration path.
- The SQLite-to-PostgreSQL migration utility is designed for a disposable empty target and includes a read-only dry run. Follow its guardrails in the runbook.
- PDF question candidates require human review and are not inserted into the shared bank automatically.
- Student-facing question responses must not expose answer keys or solutions.

## Technical references

- [`docs/api-contract.md`](docs/api-contract.md) — API endpoints and payloads.
- [`docs/audit-activity.md`](docs/audit-activity.md) — scoped audit history, filters, data redaction and migration notes.
- [`docs/ai-data-entry.md`](docs/ai-data-entry.md) — AI and data-entry notes.
- [`backend/docs/question-authoring.md`](backend/docs/question-authoring.md) — question authoring and import behavior.
- [`docs/auth-rollout/BLUEPRINT.md`](docs/auth-rollout/BLUEPRINT.md) — authentication, beta access and public-launch architecture plan.
- [`docs/auth-rollout/STEP-03-EMAIL-AUTH.md`](docs/auth-rollout/STEP-03-EMAIL-AUTH.md) — email verification, password recovery, provider-session lifecycle and Supabase setup requirements.
- [`docs/auth-rollout/STEP-05-SECURITY.md`](docs/auth-rollout/STEP-05-SECURITY.md) — signup admission hook, Turnstile, rate limits and admin bootstrap.
- [`docs/auth-rollout/STEP-06-RELEASE-READINESS.md`](docs/auth-rollout/STEP-06-RELEASE-READINESS.md) — latest consolidated verification, external setup and release gate.
- [`backend/docs/google-sheets-import.md`](backend/docs/google-sheets-import.md) — sample-data import workflow.
- [`docs/frontend-brief.md`](docs/frontend-brief.md) — product and interface brief.
- [`docs/frontend-architecture.md`](docs/frontend-architecture.md) — frontend routes, modules and design tokens (some parts describe the older design direction).
- [`docs/CURRICULUM_MANAGER.md`](docs/CURRICULUM_MANAGER.md) — curriculum management and safe publication workflows.
- [`deploy/POSTGRES_REHEARSAL.md`](deploy/POSTGRES_REHEARSAL.md) — rehearsing PostgreSQL adoption and migration safety.
- [`backend/docs/pdf-ocr.md`](backend/docs/pdf-ocr.md) — optional PDF OCR setup and limitations.
- [`docs/UPGRADE-v0.3.md`](docs/UPGRADE-v0.3.md) and [`docs/UPGRADE-v0.4.md`](docs/UPGRADE-v0.4.md) — older upgrade notes where needed.


## Current interface, themes and motion

- The active render path is `App.jsx` → `FreshAppShell` → `WorkspacePageRoutes` and the matching Fresh feature pages. `useWorkspaceController` coordinates route state and actions; feature hooks and API adapters own data requests.
- The six selectable palettes are **Lavender Orbit** (default), **Peach Soda**, **Ocean Pop**, **Mint Arcade**, **Berry Blossom**, and **Graphite Neon**. Each has Light and Dark variants; the display mode also supports System. Palette and mode preferences are stored in the current browser, not synchronized between devices or accounts.
- Colour changes belong in semantic custom properties in `frontend/src/styles/tokens.css`. Components should consume semantic tokens rather than hard-coded theme-specific colours. A visual change must be checked in both display modes and across all six palettes.
- `fresh-motion-system.css` owns shared transition and animation rules. Motion is feedback, not a required signal: controls must remain understandable with `prefers-reduced-motion: reduce`. Avoid overlapping animations on a parent and its children; for data-driven subject changes, animate the content stage once and keep nested entrance choreography quiet.
- The active design direction is the Fresh Study Nook experience. Older design briefs and architecture notes may describe earlier concepts; use the active import path and current components as the source of truth for implementation.

## Previous checkpoint: persistent practice and learning signals (25 October 2026)

This checkpoint builds on the cleaned Mobile Responsive Fix archive and improves the student dashboard, focused question practice, cross-page quick navigation, accessibility and interaction states.

- **Student dashboard:** `Progress at a glance` is derived from current syllabus/topic completion values. If totals are stale, missing or inconsistent, the aggregate is shown as unavailable rather than turning missing values into zero. `Your Next Moves` links to an available topic, relevant Question Lab results, or commitments/planned sessions based on current data. The dashboard does not claim historical progress trends because the current data model does not provide a progress time series.
- **Persistent Question Lab practice:** submitted attempts are stored in the authenticated student's account through the `practice_attempts` table. The server grades only supported single-/multiple-choice questions with explicitly verified correct option keys. Descriptive, numerical, matrix and malformed/ambiguous question records are recorded for manual review and are never automatically graded. Attempt API responses do not expose answer keys or solution text.
- **Draft restoration and durable history:** unsubmitted selections/written drafts remain in `sessionStorage`, scoped to the user, subject, topic and collection. Submitted attempts are separate durable user-owned database records, and can be queried after refresh or on another signed-in session. Written responses may contain student-entered content and are stored in the user's attempt record; the server does not store a copy of the official answer/solution with each attempt.
- **Revision intelligence:** the Revision Queue exposes filters for never attempted, needs review, and last attempt correct, based on the student's visible saved questions and own attempt history. Latest outcome and attempt count are metadata only; protected answers remain behind the existing reveal endpoint.
- **Learning analytics:** the dashboard's practice summary is derived from server-side attempt records. Accuracy includes only server-verified graded choice attempts. Written/unverified/review-only attempts are counted separately and are not presented as correct/incorrect. Missing/inaccessible data is not silently treated as a score of zero.
- **Context-aware Study Companion:** syllabus topic and question entry points can prefill AI context from visible official syllabus wording or the selected question. They do not include protected answer/solution content in that context, and the student remains in control of submitting the prompt.
- **Question Bank quality checks:** the active editor/list surfaces non-destructive warnings for missing official identity metadata, malformed option keys, inconsistent verified keys, malformed matrices and similar structural issues. These are heuristics for review, not automatic edits or a replacement for content verification.
- **Quick navigation and accessibility:** the global workspace search merges role-filtered page shortcuts with authorized subject/topic/question results. Arrow keys navigate, Enter opens, Escape closes, and route changes move focus to the new page heading. Mobile layouts, explicit focus indicators, reduced-motion behavior, clear-filter actions and pending/success/error states remain required design constraints.

This checkpoint adds backend practice-attempt persistence and an Alembic migration, along with frontend features/tests. Run `cd backend && python -m alembic upgrade head` before starting the updated backend. Verification from this checkpoint: frontend and backend suites plus isolated migration smoke test passed; Vite and ESLint remain unverified when unavailable in the extracted environment. See the latest checkpoint report for exact results and limitations.

## Current checkpoint: Smart Revision Engine and Classroom Assessments (29 October 2026)

This checkpoint adds an adaptive spaced-revision workflow and faculty-to-cohort assessments backed by the existing question bank and Quiz Lab engine.

- **Smart Revision Engine:** per-user/per-question schedules adjust review intervals from server-observed Question Lab and completed Quiz Lab outcomes. Due items, self-ratings (Again/Hard/Good/Easy), upcoming reviews and topic recommendations appear in Revision Queue. Topic accuracy requires at least three verified gradable responses; written, unverified and unanswered responses remain review signals rather than invented correctness.
- **Classroom Assessments:** assigned faculty can select accessible questions for an assigned cohort/subject, create drafts or publish, configure optional duration, availability/due times and attempt limits, close assessments, and inspect student submissions plus topic aggregates. Students see only assessments for their selected active cohort and take them through the existing Quiz Lab session/result pages.
- **Separate study histories:** classroom quiz answers feed the spaced-revision scheduler but do not create ordinary Question Lab `PracticeAttempt` records. An optional `assessment_id` on `quiz_attempts` separates class assessments from personal Quiz Lab attempts.
- **Security and reliability:** question snapshots are held server-side, answer keys remain out of active student payloads, grading is limited to verified choice keys, and attempt ownership, cohort membership, faculty assignments, attempt limits and deadlines are enforced on the backend.
- **Migration and tests:** apply Alembic migration `c48f7d2e913a` with `cd backend && python -m alembic upgrade head`. The local checkpoint passed 278 backend tests, 225 frontend Node tests, a clean fresh SQLite migration and `alembic check`. Vite/ESLint and real-browser / live-PostgreSQL checks remain release gates where their dependencies and services are available.

See [`docs/smart-revision-and-classroom-assessments.md`](docs/smart-revision-and-classroom-assessments.md) for the endpoint map, security rules and rollout checks.

## Feature map and important invariants

| Area | Current capability and invariant |
| --- | --- |
| Student overview | Progress summary, data-backed next actions, upcoming commitments, course navigation, announcements and verified paper-frequency signals. Missing or stale academic data must be shown as unavailable, not silently converted to zero. |
| Syllabus Studio | Subject and unit navigation, topic details, personal completion progress, topic-frequency visualization with 3-/5-year selection, and links to topic PYQs. Only verified frequency data is represented as verified. |
| Question Lab and Revision Queue | MathJax-aware focused practice; per-tab draft restoration; durable user-scoped practice history; verified-choice grading; saved-question filters; spaced per-question revision schedules; due items, self-ratings and evidence-based topic signals; protected answer reveal. Practice and classroom-quiz histories remain distinct, and student-facing responses must not expose answer keys or solutions before authorized review. |
| Quiz Lab and Classroom Assessments | Persistent standalone Quiz Lab sessions plus faculty-authored assessments scoped to assigned cohort/subject. Students take published class assessments through the same secure engine; faculty can review scoped submissions and topic aggregates. Timer/deadline checks, attempt limits, verified-key grading and student answer-key privacy remain server-enforced. |
| Question Bank and Paper Intake | Structured authoring with live preview; canonical subject/topic selection; extraction warnings, truncation and source-page metadata; human review before imported questions enter the shared bank. |
| Study Companion | Safe formatted notes, code and mathematical content plus interactive quiz attempts. A quiz answer key remains separate from copied question text and is revealed explicitly. |
| Commitments and Study Calendar | Personal reminders can be edited/deleted only through owner-scoped backend endpoints. Shared/official class deadlines are not given personal mutation controls. |
| Planner | Study sessions can be added, edited, completed/reopened where supported, and removed through existing API contracts. |
| Campus Wire | Announcement and notification views; notifications display their body and support offset pagination. Notification reads remain scoped to the authenticated user. |
| College Admin and Platform Admin | College-admin actions are limited to current grants and published selectable syllabus versions. Draft creation, global publishing and platform-wide controls remain platform-admin-only. Administrative changes that affect cohorts use confirmation and audit mechanisms. |
| Audit and access | Audited administration, role/scope enforcement, registration policy and invite-backed onboarding. Frontend visibility is not a substitute for server-side authorization. |

## Consolidated implementation history

This section replaces the many root-level checkpoint/report files that previously cluttered the project root. The feature source, tests and detailed operational guides remain in the repository; historical progress reports are not the authority for current behavior.

- **Security and API contracts:** added/strengthened server-side ownership and cohort scope checks, verified answer reveal contracts, versioned syllabus reads, notification pagination, deadline scope rules, and tests for request/response shapes. Role checks must remain server-enforced.
- **Fresh Study Nook interface:** rebuilt the active workspace shell and principal Student, Faculty, College Admin and Platform Admin page families; refined responsive navigation, loading/empty/error states, focus treatment, and page-level visual hierarchy.
- **Registration and onboarding:** added multi-step student onboarding, provider identity mapping and email-auth rollout paths, invite/approval/open registration policy handling, and guarded platform-admin bootstrap procedures. External Supabase/SMTP/CAPTCHA configuration still requires explicit environment setup and release verification.
- **Question experience:** restored MathJax-aware display in Question Lab, Revision Queue and the Question Bank authoring preview. Saved questions include navigation metadata but do not expose protected answers through bookmark payloads.
- **Syllabus experience:** added topic-frequency visualization and year-window selection. Full-paper coverage is not inferred from topic-mapping counts. Subject selection now uses one coordinated stage transition after the selected syllabus is ready; child-card, filter and topic animations are handled separately to avoid animation collisions.
- **Study workflows:** added edit flows for planned sessions and personal deadlines; improved notification body display, older-notification loading and read-state consistency; formatted Study Companion output and interactive quiz handling.
- **Content operations and administration:** Paper Intake uses canonical syllabus topics and surfaces truncation/warnings/source-page information before human review. College Admin can inspect and assign published syllabus versions only for authorized cohorts, with confirmation and auditing.
- **Appearance:** consolidated the active palette into semantic tokens and added six palettes with light/dark variants. Visual hierarchy uses coordinated primary/secondary surfaces, restrained shadows, accents, and purposeful interaction feedback rather than separate designs for each feature.
- **Archive hygiene:** generated dependency folders, environment files, local databases/uploads, caches and build output are not part of a source checkpoint. Keep those exclusions in future ZIPs.

## Previous student experience and mobile checkpoint (22–25 October 2026)

- **Actionable student dashboard:** the “Your next moves” area recommends the first not-yet-completed topic when confirmed syllabus progress is available, links to that topic, offers a direct route to its questions, and points to the next deadline or planned session. When source data is unavailable, the UI says so rather than inventing progress or recommendations.
- **Question Lab practice mode:** switch between full-list browsing and one-question-at-a-time practice. Choice questions use radio/checkbox inputs according to their declared type; other questions accept a written attempt. Submitted attempts are persisted in the authenticated account and graded by the backend only when a supported choice question has explicitly verified answer keys. Descriptive/numerical/matrix answers are stored as review-only responses and never auto-graded. Unsubmitted drafts remain in the current browser tab.
- **Syllabus-to-practice navigation:** the Syllabus Studio topic workbench opens Question Lab with the selected subject/topic. The contextual “Back to syllabus” action restores the same topic and unit.
- **Responsive and interaction refinement:** Question Lab and Syllabus Studio reflow at tablet/phone breakpoints, filter controls stack on narrow screens, touch targets and keyboard focus states are improved, and the touched actions provide pending/success/error feedback. Existing six-theme tokens and reduced-motion behavior remain in place.
- **Regression coverage:** tests cover practice grading and option keys, dashboard next actions, Question Lab practice-mode contracts, verified-answer gating, syllabus navigation, responsive and reduced-motion styles, plus the mobile layout cascade described below.
- **Mobile layout regression (25 October 2026):** corrected a responsive CSS cascade where the later-loaded finish stylesheet reintroduced a two-column Syllabus Studio grid below 960px without resetting it below 760px. Because the subject rail is hidden on phones, the main syllabus content could be trapped in the narrow first column. The phone breakpoint now explicitly restores one column, makes the syllabus toolbar and subject selector full-width, and keeps the main content min-width safe. Question Lab cards, MathJax equations and matrices are constrained to the viewport, with local horizontal scrolling for wide mathematical content; very narrow phones stack question numbering and practice navigation.
- **Verification at that stage:** the initial student-experience checkpoint passed 184 frontend tests. The mobile fix then added source/test changes without backend updates. Vite and ESLint were unavailable in those extracted environments, and live browser rendering still required local confirmation.
- **Live rendering still needs local confirmation:** source tests do not prove responsive layouts, animations, or focus behavior feel correct in a browser. Run the production build/lint and inspect the main study workflows locally before release.

## Persistent practice implementation (25 October 2026)

- **Schema and migration:** `PracticeAttempt` is registered in `backend/app/models/practice_attempt.py`; migration `b27c9a1f4e60` creates `practice_attempts` with user/question/topic foreign keys, outcomes, selected option keys or submitted written response, a verified-grade flag, timestamp and query indexes. Apply with `cd backend && python -m alembic upgrade head` before starting the updated backend.
- **API:** `POST /practice-attempts` records one accessible question attempt and determines supported verified choice correctness on the server. `GET /practice-attempts` returns the authenticated user's accessible attempts with filters and pagination; `GET /practice-attempts/summary` returns user-scoped daily activity, subject counts and verified accuracy. These endpoints intentionally omit answer key and solution fields.
- **Revision Queue:** bookmark records include the latest attempt outcome/time and attempt count for that user. This metadata is not a substitute for a verified answer and does not reveal correctness keys.
- **Frontend:** Question Lab loads durable history for the active topic/category, records attempts before showing the protected reference answer, and displays stored outcomes/counts. Dashboard analytics use server summary data, and Study Companion entry points carry only the relevant visible topic/question context.
- **Quality checks:** Question Bank warnings are non-destructive structural heuristics. Faculty/admin review and server authorization rules remain authoritative.
- **Verification:** full backend suite: 258 passed; frontend suite: 206 passed; isolated SQLite Alembic upgrade reached `b27c9a1f4e60 (head)`. TypeScript/JSX source parsing, CSS parsing and ZIP-extraction reruns are part of the checkpoint handoff. Vite production build and ESLint were attempted but unavailable because the extracted environment lacks `vite` and `eslint`; live browser review remains a follow-up.

## Beta registration policy

AcadBud uses a database-backed registration policy so beta and public launch use the same application and user records. Apply the latest Alembic migration before starting the updated backend:

```bash
cd backend
python -m alembic upgrade head
```

The migration initializes `registration_mode` to `invite_only`. Platform administrators can change it from **Admin → Registration policy** or through `PUT /admin/access-policy`. Supported modes are `invite_only`, `approval_required`, and `open`. The public client reads `GET /public/access-policy`; the backend independently enforces the policy on `POST /auth/register`.

In `invite_only` and `approval_required` modes, visitors can submit a pre-account request at **Request beta access**. In `invite_only`, admins can also issue invitations directly. In `approval_required`, direct invitations are disabled and invitations can only be issued by approving a request. An administrator reviews it under **Admin → Beta requests**. Approval creates a single-use, seven-day student invitation and returns its raw token once; send it to the exact email address on the request (not an alternate address). The database stores only the token hash. Requests require a configured college cohort. Existing users, memberships, and academic records are not changed when the registration mode changes.

Access-request submissions are not email-verified identities and do not create an account or grant access. In the Supabase-auth flow, the invited email must be verified before AcadBud provisions the account; distribute invitations only through a private channel and send them to the exact requested email. Keep platform-admin credentials private. Open registration is intended for a deliberate public launch after the release checklist passes; it does not grant college membership or elevated roles automatically.

## Authentication rollout status

See [`docs/auth-rollout/BLUEPRINT.md`](docs/auth-rollout/BLUEPRINT.md) for the full plan and checkpoints. Steps 2–5 add provider identity mapping, email authentication, invite-backed account provisioning, registration-mode enforcement and anti-abuse controls. New accounts default to a plain student in `open` registration mode; restricted modes require a valid invitation before the backend creates an AcadBud profile. Existing legacy users must prove control of the former account before their provider identity is linked.

**Keep both `AUTH_MODE=legacy` and `VITE_AUTH_MODE=legacy` until the staging checklist is complete.** Step 6 results and external launch gates are documented in [`docs/auth-rollout/STEP-06-RELEASE-READINESS.md`](docs/auth-rollout/STEP-06-RELEASE-READINESS.md). Source tests passing does not imply that Supabase, SMTP, Turnstile, PostgreSQL, Vercel or EC2 has been configured or live-tested. Google Sign-In is deferred post-launch.

## Question quality review and Study Companion source context

- The Question Bank includes a non-destructive quality workspace for loaded catalogue records. It flags likely topic-mapping, paper-metadata, question-structure, verification and possible-duplicate problems, and filters records by issue category. Duplicate-PYQ hints require matching normalized prompts plus sufficient same-paper identity; duplicate option keys are classified as a structure issue, not duplicate questions. Counts cover the currently loaded search result (up to 100 per request), not the entire catalogue; search/refine the query to review more records. Warnings are heuristic and require an authorized human to inspect/edit/verify records. The checker does not expose answer or solution contents.
- Study Companion can be opened with context from Syllabus Studio, Question Lab, and Revision Queue. It displays the source provenance and the exact text attached to the request, supports returning to the source, and lets the user remove the attached context. For question context, option text is included without correctness flags; answer keys and solution text are intentionally excluded. Requests are still user-submitted and are sent to Gemini only when generated. Combined context and instructions remain subject to the API's 12,000-character limit.
- After generating a context-grounded response, the response keeps a source label and source return route, but does not duplicate the raw source text into that result metadata. AI explanations remain unverified study support; compare them with official resources.
