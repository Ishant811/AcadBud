# AcadBud deployment runbook (Vercel + EC2 + Supabase)

This is a controlled deployment recipe, not evidence that any cloud resource has been changed. Keep the original ZIP and SQLite database as read-only rollback artifacts. Never put database URLs, `SECRET_KEY`, Gemini keys, or the Supabase service-role key in Vite variables or source control.

## Target architecture

- **Vercel:** `frontend/` only, built with Vite. Set `VITE_API_URL` to the HTTPS API origin.
- **EC2:** FastAPI API process and a separate supervised PDF worker process. Put a TLS reverse proxy (for example, Nginx) in front of Uvicorn; expose only HTTPS publicly and keep port 8000 bound to loopback when using the supplied systemd units.
- **Supabase:** PostgreSQL database and a Storage bucket for question images. Use a dedicated database role with only the privileges required by the app/migrations. Keep the service-role key backend-only.
- **Private PDF files:** persistent, non-public EC2 storage at `/var/lib/acadbud/private_pdf_imports`; do not put uploads in the frontend or a public bucket.

## Before the first deployment

1. Create the Supabase project and a private backup/export location. Use a fresh, empty target database for the first migration rehearsal.
2. Configure the `question-images` bucket as **public only for shared academic question diagrams** because the current API emits public object URLs. Never store uploaded student PDFs or other private documents in this bucket; PDF imports stay in the private EC2 directory. If diagrams ever contain private/student data, switch to signed URLs before using a private bucket.
3. Create `/etc/acadbud/api.env` readable only by the `acadbud` service account/group. Use the supplied `backend/.env.example` as the variable checklist, not as a production secret file.
4. Required values: a genuinely random `SECRET_KEY` (the application rejects the supplied placeholder), `DATABASE_URL` for Supabase PostgreSQL, exact `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET`. Set `GEMINI_API_KEY` only if enabling AI. Set `APP_ENV=production`, `PDF_IMPORT_DIR=/var/lib/acadbud/private_pdf_imports`, and `DATABASE_POOL_MODE=default` for the long-lived EC2 service unless there is a deliberate reason to use `NullPool`. A non-secret placeholder file is provided at `deploy/api.env.example`.
5. Confirm EC2 security groups expose HTTPS only; SSH should be limited to trusted operator IPs. Do not expose PostgreSQL publicly. Prefer the Supabase pooler URL supplied for the chosen workload and preserve its required SSL parameters.

## Install and migrate

Run from an operator shell on the EC2 host. Commands below assume the project is installed at `/opt/acadbud` and Python environment at `/opt/acadbud/venv`.

```bash
sudo useradd --system --home /var/lib/acadbud --shell /usr/sbin/nologin acadbud
sudo install -d -o acadbud -g acadbud -m 0750 /var/lib/acadbud/private_pdf_imports
sudo install -d -o root -g acadbud -m 0750 /etc/acadbud
sudo install -o root -g acadbud -m 0640 /path/to/reviewed-api.env /etc/acadbud/api.env
sudo install -d -o acadbud -g acadbud /opt/acadbud
# Place the reviewed release in /opt/acadbud; do not copy a developer .env or .db file.
sudo install -d -o acadbud -g acadbud /opt/acadbud/backend/uploads
python3.12 -m venv /opt/acadbud/venv
/opt/acadbud/venv/bin/pip install -r /opt/acadbud/backend/requirements.txt
```

Load the same reviewed environment for migration commands (do not print it into logs or paste secrets into tickets):

```bash
set -a
. /etc/acadbud/api.env
set +a
cd /opt/acadbud/backend
alembic upgrade head
alembic current
alembic check
python -m scripts.verify_schema
```

**Existing target warning:** `alembic upgrade head` is for a fresh database or a database whose baseline status has been explicitly verified. For an existing schema, follow `../docs/database-migration.md`; do not blindly stamp or upgrade it.

## SQLite migration rehearsal and cutover

1. Take a byte-for-byte backup of the SQLite source while the app is stopped or after a consistent snapshot; retain its SHA-256.
2. Use a **disposable, empty PostgreSQL target** with the current Alembic schema. Do not rehearse on production.
3. Run the read-only preflight first:

```bash
export SQLITE_SOURCE_PATH=/path/to/verified/acadbud.db
export TARGET_DATABASE_URL='postgresql+psycopg://...'
python -m scripts.migrate_sqlite_to_postgres --dry-run
```

4. Review all reported row counts and any `legacy_program_mappings` requiring manual review. If the source contains unrecognized tables, missing legacy tables, schema drift or the target is non-empty, the script intentionally stops.
5. On the disposable target only, run without `--dry-run`. The script rechecks schema and emptiness, copies data transactionally, sets integer ID sequences and reconciles copied row counts.
6. Verify with `python -m scripts.verify_schema`, `alembic current`, `alembic check`, the API smoke tests below, and direct source/target row-count comparison. Test login, a student's class context, syllabus selection, question listing, deadline privacy, announcements, and PDF job privacy. Retain the report.
7. Only after a successful rehearsal and a fresh backup should an operator authorize the real import. Keep the original SQLite file read-only; do not delete it during cutover. Switch the API only after all checks pass.

## Install and start services

The PDF worker now runs continuously and polls the queue every 5 seconds by default (`PDF_WORKER_POLL_SECONDS`). It should be supervised as a long-running systemd service; use `python -m scripts.process_pdf_imports --once` only for a manual one-off queue pass.

### Bootstrap the first platform administrator

After the API is deployed and the database is migrated, register your own account through the frontend. Then run the following on EC2 using the same production environment file; replace the email with the exact account you registered:

```bash
set -a
. /etc/acadbud/api.env
set +a
cd /opt/acadbud/backend
/opt/acadbud/venv/bin/python -m scripts.make_admin your-email@example.com
```

Sign out and sign back in so the frontend refreshes the account's admin context. The first admin then creates the college and cohort, activates a semester, creates/publishes a syllabus version, assigns it to the cohort, and issues single-use invitations to students, CRs and faculty. Do not grant admin access to a public/test account.

Copy the supplied service units to `/etc/systemd/system/`, then adjust paths if the release directory differs:

```bash
sudo cp /opt/acadbud/deploy/systemd/acadbud-api.service /etc/systemd/system/
sudo cp /opt/acadbud/deploy/systemd/acadbud-worker.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now acadbud-api acadbud-worker
sudo systemctl status acadbud-api acadbud-worker
sudo journalctl -u acadbud-api -n 100 --no-pager
sudo journalctl -u acadbud-worker -n 100 --no-pager
```

Configure Nginx or an equivalent TLS reverse proxy to forward to `127.0.0.1:8000`, preserve `Host` and forwarded-protocol headers, and allow multipart uploads up to the app's configured maximum. Set a reasonable request timeout for AI calls. Never expose the worker as an HTTP service.

## Vercel frontend

- Set the Vercel project root to `frontend`.
- Build command: `npm run build`; output directory: `dist`.
- Environment variable: `VITE_API_URL=https://<your-api-domain>`.
- Add the exact Vercel site origin to EC2 `CORS_ORIGINS` and restart the API.
- `VITE_*` variables are public. Never put any secret in a `VITE_` variable.

## Smoke checks and rollback

```bash
curl --fail https://<your-api-domain>/health
curl --fail https://<your-api-domain>/openapi.json -o /tmp/acadbud-openapi.json
```

Then use a non-admin test account and a separate admin account to exercise role-scoped flows. Verify that a user in college/cohort A cannot read cohort B's announcements, deadlines, PDFs, bookmarks or plans. Check a real Gemini call only after the API key is configured and a low daily limit is in place.

If checks fail, remove the new release from traffic and restore the previous app release. Restore the database from the verified backup only under an explicit incident procedure; do not run `reset_db.py`, and do not attempt to reverse a production migration by deleting tables. Keep the original SQLite source untouched until cutover has been accepted.

## Current verification boundary

Current source verification for Step 6 is recorded in [`docs/auth-rollout/STEP-06-RELEASE-READINESS.md`](../docs/auth-rollout/STEP-06-RELEASE-READINESS.md). In this implementation environment, backend/frontend unit tests, fresh SQLite migrations, schema comparison, Alembic drift checks and frontend syntax parsing passed. `npm ci` stalled because the npm registry could not be reached; therefore Vite production build and ESLint were **not verified**. The real `bcrypt` package was also unavailable, so password hashing tests used the repository's test-only stub and are not a real bcrypt integration result. A real PostgreSQL/Supabase rehearsal, Supabase Auth hook/CAPTCHA/SMTP integration, live API smoke check and browser end-to-end checks still require a reachable disposable cloud project and project-owner configuration. Do not treat local source tests as deployment verification.
