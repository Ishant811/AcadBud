# Developer guide

This is the maintained technical reference for AcadBud. The [README](../README.md)
describes the product. Configuration templates and executable scripts remain
next to the code they configure; generated reports belong in ignored local output.

## Contents

- [Architecture](#architecture)
- [Local setup](#local-setup)
- [Configuration](#configuration)
- [Authentication and authorization](#authentication-and-authorization)
- [API conventions](#api-conventions)
- [Curriculum and content](#curriculum-and-content)
- [Study records and grading](#study-records-and-grading)
- [Verification and contributions](#verification-and-contributions)
- [Database changes](#database-changes)
- [Deployment and operations](#deployment-and-operations)
- [Account deletion and retention](#account-deletion-and-retention)
- [Release gates](#release-gates)

## Architecture

| Location | Responsibility |
| --- | --- |
| `frontend/` | React application, Vite configuration, router and package lockfile |
| `frontend/src/app/` | Navigation, route adapters, account-scoped coordination and actions |
| `frontend/src/features/` | Syllabus, practice, revision, quizzes, classroom, planning, updates, settings, authoring, administration and authentication |
| `frontend/src/components/` | Shared shell, controls, feedback, dialogs and math rendering |
| `frontend/src/lib/` | API clients, authentication adapters, query/error and presentation helpers |
| `frontend/src/styles/` | Semantic tokens and the maintained workspace styles |
| `frontend/scripts/` | Build guards, audits and server-free render/interaction fixtures |
| `backend/app/routers/` | FastAPI HTTP boundaries and dependency checks |
| `backend/app/services/` | Authorization, catalogue access, imports, grading, worker and lifecycle rules |
| `backend/app/models/`, `schemas/`, `core/` | Persistence, input/output contracts and environment/security policy |
| `backend/alembic/` | Reviewed schema migrations |
| `backend/scripts/` | Operator tools, import preview, maintenance and read-only audits |
| `backend/tests/` | Isolated behavior/security tests and reusable fixtures |
| `backend/data/` | Versioned curriculum input and import configuration |
| `database/seed/` | Sample CSVs, not a complete production catalogue |
| `deploy/` | Environment, Nginx, systemd, journal and log-rotation templates |
| `supabase/auth_hooks/` | Provider-side signup admission function |

The browser entry is `frontend/src/main.jsx`. `App.jsx` selects authentication,
setup, legal pages or the workspace. `WorkspaceShell` supplies navigation and
`WorkspacePageRoutes` lazy-loads feature-owned pages. The frontend has one
maintained entry and one build output, `frontend/dist`.

Server data belongs in TanStack Query. Include account and academic scope in query
keys, clear protected state on account changes, and reject stale asynchronous
results. Keep navigation/selection in URLs where appropriate and transient form
state local. Do not add a second overlapping server-data cache.

Backend handlers use shared services for authorization and domain rules. Schema
changes belong in Alembic, never application startup. Preserve immutable attempt
snapshots and published curriculum identities when changing catalogue code.

### Interface conventions

Use the shared controls and semantic properties in
`frontend/src/styles/tokens.css`. `app.css` imports the workspace foundation,
design and feature styles. Check light/dark/system modes, keyboard focus, compact
layouts and reduced motion. Keep dialogs centred and preserve useful form entries
and cached content on failures. A successful write followed by a failed refresh
must be reported as saved with refresh failure, rather than an unsaved operation.
MathContent escapes HTML and applies a restrictive MathJax policy; do not enable
arbitrary TeX links, styles or extension loading.

## Local setup

Use Node.js 24 and Python 3.14 for the checked release path. CI selects those
versions. Other runtime versions need their own compatibility run. Install from
the lockfile and constrained requirements in a clean environment; an existing
developer virtual environment is not a deployable artifact.

From a clean checkout, create the backend environment:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Generate a private `SECRET_KEY` and edit the local environment file. Do not
overwrite an existing `.env` or database. The SQLite example resolves to
`backend/acadbud.db`. Before changing an existing database, follow
[Database changes](#database-changes); the commands below assume a new empty
development database whose creation is intended:

```powershell
python -m alembic upgrade head
python -m scripts.verify_schema
```

When you choose to start development services:

```powershell
# Backend, with its environment activated
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Frontend, in a second terminal
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Keep the two terminals' working directories separate: backend commands run from
`backend/`, frontend commands from `frontend/`. On POSIX shells, activate with
`source .venv/bin/activate` and copy templates with `cp` instead of PowerShell's
`Copy-Item`. Do not overwrite existing configuration when following the examples.

Vite uses `http://localhost:5173`, proxies local `/api` to `VITE_API_URL` and keeps
browser development requests same-origin. Production uses the configured HTTPS
API origin directly. A custom local port can be selected with
`npm run dev -- --port 4173 --strictPort`. Development API documentation is at
`http://localhost:8000/docs`; production docs/OpenAPI are disabled.

## Configuration

Start from [backend/.env.example](../backend/.env.example),
[frontend/.env.example](../frontend/.env.example) and the production
[environment template](../deploy/api.env.example). These files are the complete
variable checklist. Keep actual values out of Git, terminal output and tickets.

| Backend settings | Purpose |
| --- | --- |
| `APP_ENV` | `development`, `test` or `production`; hosted staging uses production rules |
| `DATABASE_URL`, `DATABASE_POOL_MODE` | SQLite locally; PostgreSQL with explicit TLS in production; `default` pooling for long-lived services, `null` where deliberate |
| `SECRET_KEY` | At least 32 random characters for legacy/hybrid JWT signing |
| `CORS_ORIGINS` | Exact frontend origins; public HTTPS origins without paths/wildcards in production |
| `AUTH_MODE` | `legacy`, `hybrid` or `supabase` |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Provider project and browser-safe key; older anon-key naming remains supported |
| `SUPABASE_AUTH_ISSUER`, `SUPABASE_AUTH_JWKS_URL`, `SUPABASE_JWT_AUDIENCE` | Provider token verification; HTTPS endpoints required in production |
| `SUPABASE_JWT_SECRET` | Server-only compatibility for legacy HS256 projects; prefer asymmetric JWKS |
| `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Server-only storage/Admin API access; production requires persistent storage |
| `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAMES`, `TURNSTILE_REQUIRED` | Public-form anti-abuse; required configuration must be complete |
| `TRUST_PROXY_HEADERS` | Enable only behind a proxy that overwrites forwarded headers and cannot be bypassed |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_DAILY_REQUEST_LIMIT`, `AI_CACHE_TTL_HOURS`, `AI_MAX_INPUT_CHARS` | Optional AI provider, shared account budget, cache and input bounds |
| `PDF_IMPORT_DIR`, `MAX_PDF_BYTES`, `MAX_PDF_PAGES`, `PDF_OCR_ENABLED` | Private persistent PDF storage and extraction policy |
| `PDF_EXTRACTION_TIMEOUT_SECONDS`, `PDF_WORKER_BATCH_SIZE`, `PDF_WORKER_LEASE_SECONDS`, `PDF_WORKER_POLL_SECONDS` | Bounded extraction, queue polling and fenced processing leases |
| `PARSER_SANDBOX_MODE` | Local/test `process`; production requires Linux `bubblewrap` and has no unsafe fallback |

Every `VITE_*` setting is public. Frontend configuration includes `VITE_API_URL`,
`VITE_AUTH_MODE`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`VITE_AUTH_REDIRECT_URL`, `VITE_TURNSTILE_SITE_KEY`, `VITE_TURNSTILE_REQUIRED` and
`VITE_SUPPORT_EMAIL`. Never put database, service-role, SMTP, signing or Gemini
credentials in browser configuration. `AUTO_CREATE_SCHEMA` is ignored; use Alembic.
For isolated local development without bot protection, deliberately set backend
`TURNSTILE_REQUIRED=false`; do not carry that exception into a public environment.

## Authentication and authorization

### Accounts and roles

Legacy passwords use SHA-256 prehash plus bcrypt, with compatibility for previous
bcrypt hashes. Legacy authentication has no built-in email verification or email
password-reset delivery. Keep provider mode disabled until its complete flow has
been verified. `hybrid` accepts legacy and linked provider sessions; `supabase`
removes the legacy authentication fallback. Once an account is linked to
Supabase, its local password login and password-change endpoints are disabled
even in hybrid/legacy mode. This prevents the previous password from bypassing
provider recovery. Existing tracked legacy sessions continue until expiry or
revocation. Rolling configuration back to legacy does not re-enable local password
login for linked accounts; plan provider access before linking production users.

Provider subjects map to stable internal user IDs. A confirmed email alone cannot
claim an existing legacy account: linking requires its previous password or a
separately reviewed recovery process. Email verification requires the provider's
email-specific confirmation and a match to the signed session email. Provider
metadata and legacy `User.role` are never administrative authority.

| Capability | Authority |
| --- | --- |
| Personal study records, PDFs, sessions and backup | Authenticated owner |
| Restricted syllabus/questions and subject choices | Approved current membership, offering, version and enrollment scope |
| CR proposals and cohort publishing | Exact active cohort role and workflow rules |
| Faculty assessment management/results and approvals | Exact active cohort/subject assignment |
| Question-bank editing | Explicit contributor or platform-admin grant; contributor ownership/publication rules still apply |
| College administration | Explicit grant for that college; cannot widen scope through an input ID |
| Platform-wide content/access administration | Explicit platform-admin grant |

An onboarding selection does not grant membership. Anonymous catalogue access
requires published content explicitly marked public. Institution practice content
is college-scoped. Test altered IDs and direct API requests independently of UI
visibility. User-owned historical attempts deliberately preserve their snapshots
after catalogue changes; live study operations use current access scope.

### Provider setup

1. Configure the same Supabase project in backend and frontend, enable email
   confirmation, and set exact Site URL/redirect allowlists.
2. Configure custom SMTP, sender-domain authentication and verification/recovery
   templates. Supported callback forms include OTP and token-hash links:
   `?token_hash={{ .TokenHash }}&type=email` or `type=recovery` on an allowlisted
   app URL. PKCE `?code=` exchange is not implemented by the current REST adapter.
3. Under authorized provider administration, install
   [before_user_created.sql](../supabase/auth_hooks/before_user_created.sql) and
   enable `public.acadbud_before_user_created` as the **Before User Created** hook.
   It enforces registration policy/invitations before provider user creation.
4. Configure CAPTCHA and provider signup/login/recovery limits. Backend Turnstile
   additionally verifies required tokens, action and expected hostname. Blocklists
   use exact disposable domains, not entire TLDs.
5. Verify signup, wrong/expired codes, resend, confirmation links, generic recovery
   feedback, password update, refresh, logout and account isolation. Require MFA
   for privileged accounts through the chosen provider/operator policy.

#### Account email delivery

Production account emails use Supabase Auth with Brevo custom SMTP. The sending
domain is `notify.acadbud.in`, with sender name `AcadBud` and sender address
`noreply@notify.acadbud.in`. In Supabase's SMTP settings, use
`smtp-relay.brevo.com`, port `465` (TLS), the SMTP login displayed by Brevo and a
dedicated SMTP key. Enter credentials directly in the provider dashboard; never
put them in frontend configuration or commit them. Saving SMTP settings alone
does not activate Supabase login in AcadBud.

The versioned templates use a code entered in the existing verification/recovery
screen. They contain no token-bearing links, so email link scanners cannot consume
the code by following a link. Copy the entire HTML into the matching Supabase
Auth email-template editor, preserving the `{{ .Token }}` placeholder:

| Supabase template | Subject | HTML source |
| --- | --- | --- |
| Confirm sign up | Your AcadBud verification code | [confirm_signup.html](../supabase/email_templates/confirm_signup.html) |
| Reset password | Your AcadBud password reset code | [reset_password.html](../supabase/email_templates/reset_password.html) |

Set the Supabase Site URL to `https://acadbud.in` and allow the exact frontend
redirect `https://acadbud.in/`. Keep any separately required, reviewed redirects;
do not add broad production wildcards. Email confirmation must be enabled before
the provider login flow is activated. Test delivery and account linking with an
authorized test account before changing the live authentication modes. A legacy
AcadBud account does not automatically become a Supabase Auth account; linking
still requires its previous AcadBud password. Never claim an existing account
solely on proof of email ownership.

These SMTP settings cover Supabase account emails. AcadBud's class invitation
tokens are separate from Supabase's **Invite user** template. Application
notification emails are deferred; existing in-app notifications are unchanged.

Automatic application invitation delivery is separately opt-in with backend
`INVITATION_EMAIL_ENABLED=true` and `BREVO_API_KEY` (a Brevo **API key**, not an SMTP
key). Configure the verified sender with `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`
and the public HTTPS frontend origin in `EMAIL_SITE_URL`. Defaults use
`noreply@notify.acadbud.in`, `AcadBud` and `https://acadbud.in`. These settings are
backend-only. Never put the API key in Vite, Git or terminal output.

Direct invitation creation and approved beta requests send only after the
invitation commits. The API makes one five-second-timeout transport attempt and
uses a stable provider idempotency key for that issuance. `delivery_status` is
`disabled`, `accepted`, `unconfirmed` or `skipped`; `accepted` confirms provider
acceptance, not inbox arrival. The admin sees a delivery note and still receives
the one-time raw token for manual sharing. Provider errors do not undo the saved
invitation, expose provider details or trigger automatic retries. Tokens remain
hashed in the database and are never placed in email URLs, audit logs or delivery
records. No queue, migration or historical invitation backfill is introduced.

For an existing account, a platform admin can select **Upgrade existing account
sign-in** in the invitation form (API: `account_upgrade=true`). This is also
available under approval-required registration. Upgrade invitations require an
active, unlinked account with a local password. The recipient uses the invited
email in verified signup, then supplies their previous AcadBud password to link
the provider identity to the same internal user ID. Existing profile data, roles
and memberships stay unchanged. Upgrade tokens are hashed, expire normally and
cannot create new application profiles through either authentication path. Their
redemption is recorded after successful account linking. The existing signup
hook supports these invitations without a schema or hook-function change.

During a controlled transition, use backend `AUTH_MODE=hybrid`, frontend
`VITE_AUTH_MODE=supabase` and `VITE_LEGACY_SIGN_IN_ENABLED=true`. The sign-in form
tries provider authentication first. Only explicit invalid-credentials or
email-not-confirmed responses can attempt the existing password endpoint; that
endpoint rejects every already-linked account. Provider CAPTCHA errors, rate
limits and outages never select the bridge. Existing legacy sessions retain their
own tokens; only tokens with this project's provider issuer use provider refresh.
The frontend issuer check controls refresh routing, never server authorization.
The bridge defaults off. Disable it before the final Supabase-only backend cutover.

References: [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp),
[email templates](https://supabase.com/docs/guides/auth/auth-email-templates),
[redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), and
[Brevo SMTP](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP).

Registration modes are `invite_only`, `approval_required` and `open`. Restricted
modes need valid invitation-backed admission; a beta request is not a verified
identity or access grant. Open registration creates an unscoped student. Invitation
tokens are single-use, email-bound and hashed in the app database. Temporary
provider invitation metadata is cleared best-effort after bootstrap; review failed
cleanup through the provider Admin API without logging the token.

Bootstrap the first platform admin only after the designated owner's identity is
verified and linked, using the reviewed service environment:

```bash
python -m scripts.bootstrap_platform_admin owner@example.com --confirm
```

This refuses once an admin exists. Keep any setup registration window isolated
and unadvertised, then return to the intended restricted policy. The legacy
`make_admin` utility is a powerful local credentialed tool, not a public grant path.

### Sessions

AcadBud checks tracked sessions on protected requests. Revocation affects subsequent
requests; already-running requests may finish. Local password rotation requires
the current password, replaces the current session and revokes old ones. Provider
changes/recovery also attempt application and provider revocation; partial failures
must remain explicit. Application revocation does not promise immediate revocation
across every provider service. Preserve provider-session tombstones and authentication
cutoffs; refreshing an old token must not re-enroll a revoked session. Account
suspension blocks login, bootstrap and bearer access. Session lifetime is seven
days; device labels are approximate. The REST adapter uses `sessionStorage` and
refreshes before requests rather than through a background timer.

## API conventions

Router functions and Pydantic schemas are authoritative. Development OpenAPI
documents payloads; a versioned prose copy of every endpoint is intentionally not
maintained. A source-only inventory can be generated without importing the app or
connecting to a database:

```powershell
# From backend/; create the ignored destination if needed.
New-Item -ItemType Directory -Force .test-tmp/reports | Out-Null
python -m scripts.audit_route_inventory --output .test-tmp/reports/routes.json
```

Use bearer Authorization for protected routes. Missing/invalid credentials return
401, insufficient authority 403, hidden/missing owned resources 404, conflicting
state 409, invalid input 422, and exhausted budgets 429 with `Retry-After`.
Errors use `detail`; validation details preserve locations/messages but omit raw
input/context. IDs are integers, dates ISO-formatted, ordinary bodies JSON, and
uploads multipart. Create/delete operations generally return 201/204; queued PDF
uploads return 202. Optional-auth catalogue routes reject supplied invalid tokens
rather than silently treating them as anonymous.

| Domain | Main route families |
| --- | --- |
| Identity and preferences | `/auth`, `/me`, `/me/security`, `/me/preferences`, `/me/study-backup` |
| Catalogue and enrollment | `/catalog`, `/programs`, `/subjects`, `/topics`, `/syllabus-versions`, `/me/subject-options` |
| Questions and study | `/questions`, `/search`, `/images`, `/progress`, `/bookmarks`, `/study-plan`, `/practice-attempts` |
| Revision and assessments | `/revision`, `/flashcards`, `/quizzes`, `/classroom` |
| Updates and planning | `/announcements`, `/notifications`, `/deadlines` |
| Imports and administration | `/imports/pdf`, `/admin/imports`, `/admin/curriculum`, `/admin/syllabus-versions`, scoped admin routes |

Do not return correctness flags, expected answers or solutions in ordinary student
question responses. Reveal and grading rules are server-owned. API/cache errors
must not expose provider diagnostics, SQL parameters, bearer values or document
content. Private/authenticated responses use no-store. Production faults log
controlled event metadata and return generic errors.

### Request and processing bounds

Ordinary transport bodies cap at 1 MiB and Authorization at one header/16 KiB.
Actual bytes are checked before parsing, including chunked input. Upload paths
have larger bounded allowances: images 5 MiB, PDFs configured `MAX_PDF_BYTES`,
question CSV 10 MiB, curriculum CSV 5 MiB, curriculum ZIP 10 MiB, plus multipart
overhead. ZIP mapping forms allow their full bounded Unicode mapping field. Bulk
PDF review permits 32 MiB for the existing 200-decision workflow.

Persistent aggregate write budgets are 1,800/account/hour and 12,000/account/day;
backup reads 10/hour and 50/day; search 120/IP/minute. Specific auth, upload and AI
controls also apply. Account security/revocation remains usable after general
write-budget exhaustion. Fixed-window counters store hashed identities/counts;
they are not activity audit records or DDoS protection.

## Curriculum and content

### Academic identities and publication

Manage programs, subjects, units and stable topic codes through platform tools.
Published versions are immutable. Adding missing canonical material to a draft
must not overwrite published wording/positions or existing question/progress
links. A new edition is preferable to retroactively changing a published version.
Publication, anonymous visibility, college/cohort adoption and student enrollment
are separate explicit actions. Activities/practicals stay separate from theory
topics and theory-completion totals.

The flat curriculum CSV has one row per topic:
`college,branch,year,semester,subject_code,subject_name,subject_type,unit_number,unit_title,topic_code,topic_name`.
Types are `theory`/`lab`; year is 1–5 and semester 1–2. It permits at most 5,000
rows/5 MiB. Conflicts reject the transaction; existing canonical records are not
silently overwritten. Empty subjects/units are managed directly in the UI.

### Curriculum packages

1. Validate the original ZIP through the platform curriculum manager. Inspect
   checksums, stable identities, references, discrepancies and calculated credits.
   Preview may consume abuse counters but writes no curriculum records.
2. If reusing identities, review mappings such as
   `{"subjects":{"1/MAT101":12},"units":{"1/MAT101/1":34},"topics":{"MAT101-U01-T01":56}}`.
   Parents and target IDs must agree; unmapped topics get new identities and do
   not automatically inherit previous progress.
3. Apply a private draft with the expected archive and mapping digests. Import
   is atomic and exact reimports are idempotent; changed content/mapping requires
   a new edition code.
4. Download/review the retained source PDF and every discrepancy, record meaningful
   review notes and acknowledge source issues before publication.
5. Explicitly publish, configure visibility/adoption and review subject choices.

Packages cap at 10 MiB compressed, 25 MiB expanded, 100 files, 20,000 rows/table
and 50,000 total rows. Archive paths are never extracted; unsafe paths, symlinks,
duplicates, encryption, excessive expansion and checksum errors are rejected.
Uploaded Markdown is archived source data, not an instruction to execute. Raw
source documents, normalized tables, source codes, credits, activities and academic
metadata remain in the immutable package record. Actual totals come from the
reviewed source rather than a hardcoded credit expectation.

### Questions and imports

Direct authoring and CSV import share validation. Question types include descriptive,
single choice, multiple choice, numerical and matrix. Preserve LaTeX and line breaks;
matrices are rectangular JSON. Authoring feedback is advisory, not automatic
correction or verification. A question image uses the uploaded hash filename.

Question CSV requires `subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks`.
Optional fields include `paper_code`, `category`, `college`, `image`, `question_type`,
`options_json`, `matrix_data_json`, `answer_text`, `solution_text`,
`curriculum_version` and `semester`. Bulk upload in Question Studio defaults to
shared catalogue codes. Choose edition and semester mapping when using codes
displayed by a specific syllabus or when the CSV includes those fields. The
preview shows the resolved unit and topic, duplicates and errors. Confirm the
preview to save the ready rows together. The API also accepts legacy uploads.

Both mapping options save the same canonical topic ID when they resolve to the
same topic. Shared PYQs are available wherever that topic is accessible through
the syllabus, while private practice questions retain their college restriction.
Use the current syllabus to assign `subject_code` and `topic_code`. The import
derives the unit from the topic. Keep the original paper ID in `paper_code`
and the original exam year, question number and marks in their respective fields.
Optional `source_subject_code` and `source_session` columns give reviewers context
in the preview and remain in the source CSV. Leave questions without a confident
topic mapping out of the import batch.
Imports allow 500 rows/10 MiB and report invalid rows and duplicates;
structurally malformed CSV is rejected before writes. Contributor imports must
not bypass ownership/publication rules through alternate header spelling.

Only `category=pyq` contributes to official frequency. A distinct paper includes
year, exam type and optional paper code. College practice papers do not inflate
official frequency. Display paper counts/window and insufficient evidence honestly;
frequency is not an exam prediction. AI/photo transcription must be reviewed
against the original source, including symbols, marks, topic and paper metadata.

### Seed and spreadsheet tools

`database/seed/` has sample `program.csv`, `subjects.csv`, `syllabus.csv`, `pyqs.csv`,
`deadlines.csv` and `datesheet.csv`. After review, `python -m scripts.bootstrap`
loads samples into an already migrated database. Legacy seed CLIs accept trusted
operator-controlled files and may use partial-success semantics; do not expose
them as untrusted-upload parsers.

Spreadsheet exports can be previewed without a DB connection:

```bash
python -m scripts.preview_sheet_exports --input-dir /path/to/exports --output /tmp/sheet-preview.json
```

The default [mapping](../backend/data/imports/google-sheets-mapping.template.json)
defines filenames, aliases, required columns and business keys. A custom mapping
can be supplied with `--mapping`. Preserve raw exports, resolve missing/ambiguous
headers and duplicates, and review the preview before any import. The bundled
AKTU JSON importer defaults to a rolled-back dry run; `--apply` is a separate
authorized action and leaves a private draft rather than publishing or assigning it.

## Study records and grading

Bookmarks, study plans, progress, flashcards, practice attempts and quiz records
are owner-scoped. Current topic visibility gates live edits/reviews. Owners can
still remove personal cards after access changes. Planner generation balances
eligible incomplete topics across selected subjects; frequency uses official papers.
Avoid duplicate client writes and preserve confirmed state when refreshes fail.

Server grading requires supported choice data and explicitly verified keys.
Written, malformed and unverified answers remain review items, not invented
correct/incorrect scores. Active attempts never expose protected answers. Quiz
snapshots remain stable after catalogue edits; availability, deadlines, attempt
limits and response ownership are enforced server-side. Classroom managers need
the exact teaching assignment; student attempts require the selected cohort,
active membership and eligible subject enrollment.

Revision schedules combine observed outcomes and explicit self-ratings; a rating
does not verify an answer key. Accuracy excludes ungraded answers. Flashcard
review request IDs prevent repeated retries advancing a schedule twice.
Dashboard totals should be unavailable when scope/data is inconsistent, not zero.

Personal study backup is bounded progress/bookmarks/plans/preferences, not a full
account export. It includes the owner's notes intentionally and excludes credentials,
protected question keys and other accounts. Inbox preference filters hide categories
without deleting the underlying notification rows.

### AI and private PDFs

Gemini requests reserve the shared account/day budget before provider I/O. Failed
or abandoned reservations stay charged; cache hits do not call the provider again.
Study Companion shares only the selected context/instructions on user submission,
not hidden answer keys. Provider output is unverified and bounded.

Run the separate worker with `python -m scripts.process_pdf_imports` when intended;
`--once` processes one bounded batch. PDFs require consent, owner isolation and a
durable private root outside public/static storage. Extracted question candidates
remain drafts for platform review; they do not publish automatically. Existing
question images are public academic diagrams in the current storage model and
must not contain private documents or personal data.

OCR is opt-in. On the chosen Linux worker, install Tesseract/Poppler and
`backend/requirements-ocr.txt`, then verify representative cases before setting
`PDF_OCR_ENABLED=true`. Default OCR language is English. Rendering is one page at a
time with bounds; worker configuration changes require an approved restart.

## Verification and contributions

From `frontend/`:

```bash
npm ci
npm run verify:release
npm run test:render
npm run test:interactions
npm run audit:architecture
npm run audit:css
```

The release command runs lint, Node tests and the production build sequentially.
Render/DOM checks start no browser or HTTP server and do not establish visual
layout, external MathJax execution or hosted CSP behavior. The build guard rejects
unreachable application source, unused direct dependencies and import cycles.
Architecture/CSS audits put generated JSON in ignored
`backend/.test-tmp/reports/`; generate the architecture inventory before the CSS
audit. CSS findings are conservative candidates; inspect dynamic/global selectors
before deliberately using `--apply`.

From `backend/`, use an explicit isolated default database:

```powershell
$env:DATABASE_URL = 'sqlite://'
$env:APP_ENV = 'test'
$env:PYTHON_DOTENV_DISABLED = '1'
python -m unittest discover -s tests -v
python -m pip check
python -m scripts.audit_secret_exposure --history --fail-on-findings
python -m pip_audit -r requirements.txt
```

Install development audit tooling separately if needed; it is not an application
dependency. Keep the existing useful behavior/security tests, including migration,
ownership, grading, auth, parser, lifecycle and concurrency regressions. Shared
fixtures have no test methods so discovery does not inflate counts. TestClient
checks need an execution environment that permits local socketpairs; they do not
require a running development server.

Do not commit environments, credentials, live DBs, private uploads, installed
dependencies, report dumps, refactor diaries or generated builds. Review both
tracked diffs and required untracked files; never discard unrelated work or stage
everything indiscriminately. Update this guide when a contract/setup changes.
Verify changes with appropriate tests; a source/DOM pass is not production proof.
CI lives in [.github/workflows/verify.yml](../.github/workflows/verify.yml).

## Database changes

Application startup checks schema/head without mutating tables. Alembic is the
only schema migration mechanism. Keep consistent backups, source checksums and
row counts and rehearse on a disposable database of the same engine/version as
the target. Never reset a non-empty database to make a migration pass.

For an already versioned DB under approved maintenance:

```bash
python -m alembic current
python -m alembic upgrade head
python -m scripts.verify_schema
python -m alembic check
```

The current head is `e39f7b16c205`: it adds single-use deletion-operation identity
after `d16b8a92f043` (account suspension and PDF leases). These do not backfill or
guess historical processing state. Do not downgrade around active suspensions,
leases or used deletion operations; older code does not enforce those safeguards.

An unversioned original nine-table SQLite database needs explicit adoption:
stop writes, back up, run `python -m scripts.verify_schema --baseline`, and stop
on any mismatch. Only an exact reviewed baseline can be stamped with
`python -m alembic stamp 15c1c8b3244e` before later upgrades. Stamping does not
transform data or repair drift. Other existing schemas need a reviewed migration;
do not blindly stamp or run fresh-table migrations over them.

For SQLite-to-PostgreSQL copying, migrate a disposable empty target first. Set
`SQLITE_SOURCE_PATH` to a consistent source/backup and `TARGET_DATABASE_URL` to the
explicit target through a secure environment mechanism, then use:

```bash
python -m scripts.migrate_sqlite_to_postgres --dry-run
# Only after reviewing schema/empty-target checks and row counts:
python -m scripts.migrate_sqlite_to_postgres
python -m scripts.compare_database_counts
```

The copier refuses unknown/mismatched schemas and non-empty targets, preserves
IDs, reconciles counts and adjusts sequences. Known legacy academic mappings are
explicit review records, never guessed memberships. Keep the SQLite source
untouched until cutover is accepted; reverting after new production writes needs
reconciliation. The guided [disposable rehearsal](../deploy/rehearse_disposable_supabase.py)
uses hidden credential input and separate staging/copy confirmations, but still
requires operator review and engine-matched workflow/restore checks.

## Deployment and operations

The documented target is Vercel for `frontend/`, a persistent Linux EC2 API/worker,
and Supabase PostgreSQL/storage. This is a deployment plan, not a claim those
services are configured. Rebuild a clean runtime from the reviewed manifests;
constraints are core pins rather than a complete cross-platform hash lock.

### Host and transport

Install the reviewed release at `/opt/acadbud`, its dedicated Python environment
at `/opt/acadbud/venv`, a root-owned restricted environment at `/etc/acadbud/api.env`,
and private data at `/var/lib/acadbud/private_pdf_imports`. Use an unprivileged
`acadbud` service identity, private directory permissions, no core dumps and the
reviewed resource/filesystem controls in [deploy/systemd/](../deploy/systemd/).
Keep the runtime prefix free of secrets. Supply environments through a secure
operator/service mechanism; do not shell-source dotenv files or dump values.

For Vercel use project root `frontend`, build `npm run build`, output `dist` and
the verified HTTPS API origin. Configure exact CORS, SPA deep-link fallback and
private cache behavior. The current frontend CSP covers frames/objects/base URLs;
strict script/connect/style/font policy still needs provider-aware browser checks.

The [Nginx example](../deploy/nginx/acadbud.conf.example) belongs inside an `http`
context. Replace its reserved domain/certificate paths and install the
[proxy snippet](../deploy/nginx/acadbud-proxy.conf) at its documented path. Validate
with `nginx -t` before any authorized reload. Defaults are 1 MiB ordinary bodies,
12 MiB upload paths and 32 MiB bulk PDF review. Keep proxy and configured app
limits consistent. Body/header idle timeouts, per-IP rates, connection and Uvicorn
concurrency caps complement application limits, not a total deadline/DDoS service.
Check shared-campus NAT traffic and bound/monitor proxy temporary storage.

Expose HTTPS only; bind API port 8000 to loopback. Nginx overwrites forwarded
headers and Uvicorn trusts loopback. Enable app forwarded-IP trust only after
verifying overwrite and no direct/public bypass. A fronting CDN/load balancer
requires its own restricted trust design. Verify TLS/HSTS, exact domains, DB TLS,
least-privilege roles, network access, RLS and storage policy on target. Service-role
keys may bypass RLS, so backend scope checks remain mandatory.

### Supabase database access

Application records go through the AcadBud API and its PostgreSQL connection.
The browser's Supabase adapter calls Auth endpoints; it does not query the
REST/GraphQL Data API or subscribe to database changes. Keep **Enable Data API**
off in the project's
[Data API integration](https://supabase.com/dashboard/project/_/integrations/data_api/overview)
unless a separately reviewed feature requires it. Direct PostgreSQL access is
independent of this setting. Review Realtime publications separately.

Disabling that endpoint does not repair database grants. Review both existing
application tables/sequences and the migration role's default privileges in
`public`; browser roles must not inherit application-data access. Protect private
tables with RLS and deliberate grants, preserve required backend/provider access,
and verify effective privileges after every PostgreSQL migration. RLS alone does
not restrict `TRUNCATE`, and owners/BYPASSRLS roles normally bypass row policies.
Keep Auth/storage schemas and required Auth-hook execution grants separate from
application-table hardening. Before changing permissions, review the exact scope,
retain private recovery metadata and verify the live backend still has access.
See [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api).

### Parser isolation and worker recovery

Production image/PDF parsing requires supported Linux bubblewrap. The policy uses
fresh user/PID/mount/network namespaces, minimal `/dev`/`/proc`, temporary `/tmp`,
read-only system/Python runtime and only the parser script. PDF children get one
read-only file at `/input.pdf`, not its directory or backend secrets. Python runs
isolated and environment values are cleared. Production never falls back to the
local process mode, including normalized environment spellings.

On Ubuntu hosts that restrict unprivileged user namespaces, review the packaged
`bwrap-userns-restrict` policy from `apparmor-profiles`. Load only that policy
after checking it against the installed AppArmor version; keep the global
namespace restriction enabled. The policy permits bubblewrap's setup operations
and denies capabilities to its sandboxed children. Installing bubblewrap alone
does not establish that the required policy is loaded.

The API and worker units deliberately set `ProtectKernelTunables=false`.
Its masks over parts of `/proc` can prevent an unprivileged parser from mounting
its fresh `/proc`. Keep the fresh parser PID/proc namespace, unprivileged service
identity, AppArmor, `NoNewPrivileges` and the remaining unit protections. Check
both the isolation probe and real image/PDF decoding with the deployed Python
environment, service identity and complete unit policy before cutover.

Under the actual service identity/hardening, run:

```bash
PARSER_SANDBOX_MODE=bubblewrap python -m scripts.verify_parser_sandbox
```

The disposable probe checks source readability/read-only access, denial of a
private host canary and a distinct network namespace. Also test real decoder/OCR
packages, child-tree termination, memory/CPU/process and private/temp disk limits.
Keep the OS and native parsers patched. If namespaces are blocked, fix a narrowly
reviewed host policy or use an equally reviewed isolation mechanism; do not
disable isolation or globally weaken the host. Parent units must allow the
namespace creation bubblewrap needs.

New PDF jobs have atomic token/start-time claims and fenced unexpired completion.
Bounded polls fail expired jobs rather than replaying provider calls. Late results
are discarded; previous AI reservations remain charged. Lease defaults to 900
seconds and is at least extraction timeout plus 120 seconds. Keep API/worker
settings consistent. Historical processing without a lease is not guessed.

After stopping all workers and descendants, explicitly reconcile legacy/stale work:

```bash
python -m scripts.recover_pdf_jobs --include-unleased
python -m scripts.recover_pdf_jobs --include-unleased --apply --confirm-workers-stopped --plan-sha256 REVIEWED_DIGEST
```

This tool fails jobs, never requeues or publishes. Review failed work/budget before
any resubmission. Begin with one worker until PostgreSQL concurrency and hard-restart
behavior are rehearsed. Do not use a broad SQL status reset.

### Logs and monitoring

The [Uvicorn log configuration](../deploy/uvicorn-log.json) is applied before startup.
API and worker logging retain controlled event templates, method, route template,
status, duration, count and exception type. Arguments, arbitrary extras,
tracebacks, query/body values and unknown provider text are not formatted.
Uvicorn access logs are off. Keep SQL echo/debug/PII tracing off and verify libraries
cannot add an unsafe independent handler. Edge access logs omit IP, URI, headers,
agent and body; per-site standard Nginx error logs are disabled because their
format may contain raw request lines. Audit global/forwarded logs separately.

Services use the `acadbud` journal namespace. Install
[retention.conf](../deploy/journald/retention.conf) at
`/etc/systemd/journald@acadbud.conf.d/retention.conf`; its retention/size caps apply
only there. Review the [logrotate configuration](../deploy/logrotate/acadbud) for the
host's nginx user/group and schedule. Inspect logs with
`journalctl --namespace=acadbud -u acadbud-api` or the worker/monitor unit. Local
rotation does not set expiry for external log exports, snapshots or backups.

The monitor service/timer runs `python -m scripts.operations_status` every minute.
It reports aggregate queue age, expired/unleased jobs, private storage capacity
and deletion quarantines without printing users, original filenames, paths or
credentials. Exit 2 indicates an alert or unavailable check. Initial thresholds
are 300 seconds queue age and 1 GiB free storage; tune for real traffic.

Configure and exercise alerts for repeated HTTPS health failures, inactive/restarting
API/worker, monitor failures, sustained 5xx/429/latency, provider errors, low
private/proxy/parser temp space and overdue retention cases. A JSON-producing
timer does not establish paging: verify destination/IAM, delivery, recovery and
on-call ownership separately. Health checks DB connectivity, not every provider.

## Account deletion and retention

The product accepts deletion requests through support. The following are guarded
operator tools, not a public self-service deletion API or an automatic cloud purge.

1. Verify ownership without requesting passwords/tokens; create a restricted case
   with a random UUID and resolve the exact internal user ID. Keep identity/provider
   mappings in the protected case system, not Git or ordinary logs.
2. Check legal holds and review shared/free-text material, messages, notifications,
   snapshots and embedded identities. The tool handles known structured references;
   it cannot decide whether arbitrary prose identifies a person. Transfer required
   shared authorship through a separately reviewed action. Unknown user foreign
   keys and required shared authorship block removal.
3. Preview and suspend the account with the current digest:

```bash
python -m scripts.account_maintenance suspend --user-id USER_ID
python -m scripts.account_maintenance suspend --user-id USER_ID --case-id CASE_UUID --plan-sha256 REVIEWED_DIGEST --apply
```

Suspension revokes sessions and blocks sign-in/bootstrap/bearer access, while
protecting the last active platform admin. It does not cancel a provider call
already running. The durable case has a unique operation identity and account
binding; completed cases cannot be reused, including after numeric ID recycling.
Do not delete the ledger or invent a new case to bypass unresolved storage.
There is no automatic reactivation/unrevoking of old sessions.

4. As an authorized provider operator, revoke/delete the provider identity and
   refresh sessions before removing its app mapping; verify recovery/bootstrap
   cannot restore it. Review invitations, AI/provider retention and storage copies.
5. Under approved maintenance, take a consistent backup with a recorded expiry,
   stop/drain API writes and all PDF workers, and reconcile processing jobs.
   Obtain content/provider/legal clearance. The flags below attest that clearance;
   they do not contact or verify a provider.

```bash
python -m scripts.account_maintenance purge --user-id USER_ID
python -m scripts.account_maintenance purge --user-id USER_ID --case-id CASE_UUID --plan-sha256 REVIEWED_DIGEST --confirm-services-stopped --confirm-external-clearance --apply
```

Without `--apply`, commands only preview. Purge removes personal structured rows,
dependent private records and identity/session mappings, clears nullable attribution
and preserves unrelated people/shared academic data. Active processing and unsafe
storage paths block it. Public question-image deletion needs a separate privacy/
ownership decision. Completed ledger rows clear the internal user link.

PDFs stage into a private `.account-purge-CASE_UUID` directory with an operation-bound
`.operation.json` receipt before the data transaction commits. Known pre-commit
failure restores after rollback. A commit acknowledgment error preserves quarantine
because rollback cannot disprove a successful commit. Keep services stopped and
reconcile in a fresh invocation. Post-commit cleanup failure explicitly reports
pending cleanup; do not announce completion or repeat purge blindly.

```bash
python -m scripts.reconcile_deletion_storage --case-id CASE_UUID
python -m scripts.reconcile_deletion_storage --case-id CASE_UUID --plan-sha256 REVIEWED_DIGEST --confirm-services-stopped --apply
```

Reconciliation requires the durable operation and matching receipt. It restores
only an uncommitted operation's own sources to absent paths, or erases committed
storage with no live job reference. It refuses mismatched/legacy/missing evidence,
symlinks, foreign files and ambiguous state. If DB state is unavailable, preserve
quarantine until it can be checked. Interrupted partial cleanup needs a fresh
preview. Never recursively delete the private root or manually rewrite a receipt.

### Completion, backups and legal exceptions

Structured removal alone is not completed account deletion. Confirm application,
Auth/provider, source-file and content actions and enforceable residual-copy expiry
before notifying the requester. The published maximum is **90 days after completed
deletion**, not after the initial request. Retained copies must not restore access.

Use [deletion-case.example.json](../deploy/deletion-case.example.json) only as a
structure; its unverified fields deliberately fail validation. Keep actual case
records outside the repo. Record verified expiry/erasure for Auth, private files,
AI provider, logs, backups and the identifying support case, then run daily:

```bash
python -m scripts.check_retention_case /restricted/cases/CASE_UUID.json
```

This offline checker rejects incomplete evidence, invalid/future completion and
expiry beyond 90 days; it exits 2 for overdue unerased scopes. It does not erase
providers/backups or approve legal holds. Longer binding legal retention needs a
separate restricted exception for only necessary information, with an owner and
review/expiry. Remove the identifying support mapping when its retention ends.

For an authorized backup restore, reapply the protected deletion/suspension
suppression ledger and remove affected restored data/files **before** traffic.
Rehearse that process on a disposable PostgreSQL restore. A newly created backup
must not silently extend the privacy promise.

## Release gates

Local source/test results establish neither provider configuration nor production
readiness. Verify the target Linux host, PostgreSQL database and staging environment
before release. Changes to shared environments, data and provider configuration
need an approved maintenance or release plan.

Before public release:

- Run clean target-runtime CI, namespace/decoder/OCR checks and
  `systemd-analyze verify`, `systemd-analyze security`, `nginx -t` and
  `logrotate --debug` on the reviewed target; install/start only with authorization.
- Rehearse PostgreSQL schema/data migration, concurrency, backup restore, deletion
  suppression, reconciliation and rollback with the matching engine/version.
- Verify real Auth/SMTP/recovery/invitations/MFA, Turnstile, DB role/RLS, storage
  privacy, TLS/domains and AI budgets/timeouts. Never put unreviewed sample content
  into production or publish curricula to make a demo work.
- Exercise hosted deep links, refresh/lazy chunks, cache/CORS/CSP, math rendering,
  keyboard/mobile/light/dark/reduced-motion behavior, failure recovery and role
  isolation with separate accounts.
- Complete a real authorized deletion/retention and alert-delivery drill. Verify
  remote logs/backups expire and the on-call process works.
- Review the complete diff, include required additions and intended deletions,
  refresh any candidate artifact from the current tree, and obtain release approval.

Official references: [Supabase authentication](https://supabase.com/docs/guides/auth),
[MathJax Safe options](https://docs.mathjax.org/en/v3.2/options/safe.html),
[bubblewrap](https://github.com/containers/bubblewrap/blob/main/bwrap.xml),
[systemd execution policy](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html)
and [Nginx request controls](https://nginx.org/en/docs/http/ngx_http_core_module.html).
