# AcadBud

AcadBud is a study workspace for college students and the staff who support them. It combines a React web app with a FastAPI service and a relational database.

## What is included

- Student onboarding, college/cohort selection, syllabus browsing and personal study progress.
- PYQ and practice-question browsing, bookmarks and question-bank administration.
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

Frontend styles are split by purpose and feature. `frontend/src/styles/app.css` is the import entry point; `base.css` and `tokens.css` define the shared foundation, while `feature-*.css` files hold feature layouts and `theme-*.css` files hold the current theme and page refinements. Keep new styles near the feature they serve and avoid rebuilding a global catch-all stylesheet.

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
# Frontend
cd frontend
npm run lint
npm run test
npm run build

# Backend, from the backend directory
cd ..\backend
python -m unittest discover -s tests -v
```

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
- [`docs/ai-data-entry.md`](docs/ai-data-entry.md) — AI and data-entry notes.
- [`backend/docs/question-authoring.md`](backend/docs/question-authoring.md) — question authoring and import behavior.
- [`docs/auth-rollout/BLUEPRINT.md`](docs/auth-rollout/BLUEPRINT.md) — authentication, beta access and public-launch architecture plan.
- [`docs/auth-rollout/STEP-03-EMAIL-AUTH.md`](docs/auth-rollout/STEP-03-EMAIL-AUTH.md) — email verification, password recovery, provider-session lifecycle and Supabase setup requirements.
- [`docs/auth-rollout/STEP-05-SECURITY.md`](docs/auth-rollout/STEP-05-SECURITY.md) — signup admission hook, Turnstile, rate limits and admin bootstrap.
- [`docs/auth-rollout/STEP-06-RELEASE-READINESS.md`](docs/auth-rollout/STEP-06-RELEASE-READINESS.md) — latest consolidated verification, external setup and release gate.
- [`backend/docs/google-sheets-import.md`](backend/docs/google-sheets-import.md) — sample-data import workflow.
- [`docs/frontend-brief.md`](docs/frontend-brief.md) — product and interface brief.
- [`docs/frontend-architecture.md`](docs/frontend-architecture.md) — frontend routes, modules and design tokens.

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
