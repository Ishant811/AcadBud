# Step 01 — Baseline, audit and beta-policy merge

Date: 2026-10-12

## Scope completed

- Established `AcadBud-current-source-2026-10-12.zip` as the original source baseline.
- Compared it against `AcadBud-beta-access-policy-implementation-2026-10-12.zip`.
- Preserved the beta-policy implementation as the working baseline instead of independently recreating its files.
- Added the agreed authentication and access blueprint to the repository at `docs/auth-rollout/BLUEPRINT.md`.
- Added this step record so subsequent implementation steps can be reviewed and reproduced.
- Confirmed the beta migration revision `f61b2c8d9a40` follows the existing merge head `e52a9bc71340`.

## Current architecture findings

- Custom email/password authentication currently lives in `backend/app/routers/auth.py`.
- Password hashing and first-party JWTs live in `backend/app/core/security.py`.
- Protected API requests resolve users in `backend/app/core/deps.py`.
- Existing internal user IDs are integer IDs referenced throughout academic records and must be preserved.
- Frontend auth UI is in `frontend/src/features/auth/AuthScreen.jsx`; auth API wiring is in `frontend/src/lib/api/auth.js` and token/session orchestration is in `frontend/src/app/workspaceActions.js`.
- Existing `User.password_hash` is non-nullable; a migration must make it nullable if password management moves to Supabase Auth, while preserving legacy hashes for a controlled transition.
- The existing onboarding invitation token is hash-stored, email-bound and single-use; the beta request approval flow issues expiring invitations.
- The registration mode in beta policy is `invite_only`, `approval_required`, or `open`; backend enforcement exists for custom password registration, and must be extended to the Supabase Auth registration boundary.

## Step 01 verification

- Backend: `python -m pytest -q` — **151 passed**.
- Frontend unit tests: `npm test` — **4 passed**.
- Original source baseline tests: **143 passed, 2 failed** (direct-handler test supplied arguments in the wrong order; migration safety test assumed `backend/acadbud.db` existed). The beta-policy archive includes fixes for both test issues.
- Frontend production build and lint have not yet been verified in this environment; dependency installation previously timed out.
- No user `.env`, database or uploaded-file contents are included in this step archive.

## Guardrails for later steps

- No replacing internal AcadBud user IDs with provider IDs.
- No destructive or automatic migration of existing accounts.
- All production schema changes must be Alembic migrations and rehearsed against a disposable copy before deployment.
- Supabase provider settings, Google OAuth credentials, SMTP credentials, Turnstile secrets and deployment secrets must be set by the project owner; never add real secrets to this repository.
- Do not open public registration until the provider-side signup policy, backend authorization, abuse controls and regression checks all pass.
