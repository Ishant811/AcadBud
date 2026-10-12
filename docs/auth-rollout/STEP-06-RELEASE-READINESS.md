# Step 6 — Release readiness and deployment gate

**Date:** 12 October 2026  
**Source status:** Step 1–5 source checkpoints are present in this archive.  
**Release verdict:** **Not yet cleared for public or student-facing production use.** Local source tests pass, but the production frontend build and real cloud integrations require a dependency-equipped environment and project-owner configuration.

This document is the authoritative final checklist for the initial email/password beta. It explicitly excludes Google Sign-In, which is deferred post-launch. Do not infer that AWS, Vercel, Supabase, SMTP, CAPTCHA or a live API has been configured just because the source archive contains the relevant code and instructions.

## 1. Consolidated checks run against this source

| Check | Result | Meaning |
|---|---|---|
| Backend `python -m pytest -q` | **187 passed** | Backend tests pass in this environment. |
| Frontend `npm test` | **20 passed** | Node-based frontend unit tests pass. |
| Fresh SQLite Alembic upgrade | **Passed** | All migrations apply from an empty SQLite database through `c4e6f8a1d203`. |
| `python -m scripts.verify_schema` | **Passed** | Table/column names, nullability, keys, FKs and uniqueness match SQLAlchemy models. |
| `python -m alembic check` | **Passed** | No ungenerated model/migration operations detected. |
| TypeScript parser syntax check | **79 JS/JSX files, 0 syntax diagnostics** | Syntax-only check; not a replacement for Vite, ESLint or browser testing. |
| ZIP inventory/integrity | **Verified for final archive** | See the final response for the downloadable artifact. |
| `npm ci` | **Blocked** | The package registry was unreachable/timed out. `vite` and `eslint` were not available in this runner. |
| Vite production build / ESLint | **Not verified** | Must be run after a successful clean dependency install. |
| Real `bcrypt` integration | **Not verified** | `bcrypt` is declared in `backend/requirements.txt` but absent from this environment; password-hash tests use an explicit test-only stub. |
| Live PostgreSQL/Supabase rehearsal | **Not run** | Needs a disposable, reachable database/project and credentials kept by the operator. |
| Supabase Auth hook, CAPTCHA, SMTP and real OTP delivery | **Not run** | Requires project dashboard configuration and real test accounts. |
| Staging API/browser end-to-end checks | **Not run** | No live environment or deployment credentials were supplied. |

## 2. Initial beta launch shape

- One AcadBud application; beta is a registration policy, not a separate codebase.
- Registration policy starts at `invite_only`.
- Public visitors can submit a beta access request; a request does not create an Auth user or grant access.
- An administrator approves a request and issues an invitation to the exact requested email address.
- The invited user completes Supabase email verification before AcadBud provisions their internal account.
- User-controlled metadata never grants `faculty`, `CR` or `platform_admin` authority.
- Google Sign-In/OAuth is not part of the launch gate.

## 3. Environment configuration checklist

Keep keys in the service that needs them. Never put a service-role key, database URL, JWT signing secret, CAPTCHA secret or Gemini API key into a `VITE_*` variable.

### FastAPI API and worker (EC2)

Set and review the following in the backend process environment, using the examples only as templates:

- `APP_ENV=production`
- `DATABASE_URL` points at the intended Supabase PostgreSQL database with SSL; use the correct URL-encoded password.
- `SECRET_KEY` is generated randomly and retained for legacy/hybrid mode during migration; never use the example value.
- `CORS_ORIGINS` contains the exact HTTPS Vercel origin(s), with no wildcard and no local origins.
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_AUTH_ISSUER`, `SUPABASE_AUTH_JWKS_URL`, and `SUPABASE_JWT_AUDIENCE=authenticated` are correct for the same Supabase project.
- `AUTH_MODE=legacy` until the actual provider hook, SMTP, CAPTCHA and staging checks pass. Switch to `supabase` only during a controlled deployment with `VITE_AUTH_MODE=supabase` deployed at the matching time.
- `TURNSTILE_REQUIRED=true`, `TURNSTILE_SECRET_KEY`, and a comma-separated `TURNSTILE_EXPECTED_HOSTNAMES` matching the actual production/staging hostnames.
- Set `TRUST_PROXY_HEADERS=true` only if the reverse proxy overwrites `X-Forwarded-For`, direct access to the application port is blocked, and the forwarding chain is understood. Otherwise leave it false.
- Configure the private PDF import directory on durable, access-controlled storage. Do not expose it as a public static directory.
- If Gemini is enabled, keep `GEMINI_API_KEY` backend-only and set usage limits.

Apply migrations as a deployment operation before starting the new API process. Follow `docs/database-migration.md`; do **not** apply the baseline create-table migration blindly to an existing SQLite database.

### Vercel frontend

- Project root: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- `VITE_API_URL` points to the HTTPS API origin.
- `VITE_AUTH_MODE=supabase` only when the backend is ready for Supabase bearer tokens.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` belong to the same Supabase project as the API.
- `VITE_TURNSTILE_SITE_KEY` is the public site key for the correct hostname; set `VITE_TURNSTILE_REQUIRED=true` for controlled production beta.
- Every `VITE_*` variable is public and is embedded into the browser bundle. Do not put secrets there.

### Supabase Auth dashboard

1. Back up the intended project and confirm its database target.
2. Apply reviewed Alembic migrations and verify schema/row integrity before enabling the new auth mode.
3. Run `supabase/auth_hooks/before_user_created.sql` in the SQL editor, inspect its permissions/function definition, then enable `public.acadbud_before_user_created` under **Authentication → Hooks → Before User Created**.
4. Verify the `app_settings.registration_mode` row exists and is set to `invite_only` before opening the application to testers.
5. Configure CAPTCHA in Supabase Auth using the same Turnstile keys used for the frontend/API integration, and review Supabase Auth rate limits.
6. Configure custom SMTP with a verified sender domain; the provider's default test email service is not appropriate for broad beta traffic.
7. Set the site URL and strict redirect allow-list for local development only when needed, staging and production. Do not use a wildcard redirect.
8. Configure signup and password-recovery templates to support the code/token-hash callback shape implemented in Step 3. Test real email arrival, expiry, resend, invalid code/link, recovery and password update.
9. Confirm direct Auth REST signup without a valid invitation is denied in restricted mode, not just the app's visible UI.

### Initial platform administrator

Avoid the circular dependency of needing an admin to issue the first invitation. Prefer linking an already-authorized existing owner account when migrating existing users. On a truly fresh project, use a planned, short bootstrap window: do not publicize the site; temporarily set registration mode to `open` in the database; create and email-verify only the designated owner through the normal Supabase flow; complete the AcadBud identity bootstrap; run `python -m scripts.bootstrap_platform_admin owner@example.com --confirm`; verify the admin grant; then immediately restore `invite_only` and confirm the provider hook is active. Record who executed the steps and when. Do not leave open registration enabled as a workaround.

## 4. Identity/data migration guardrails

- Preserve the original SQLite database and upload directory untouched until final acceptance.
- Create a new byte-for-byte backup and verify that it can be read/restored; record checksum and row counts.
- Use `docs/database-migration.md` and `deploy/POSTGRES_REHEARSAL.md` against a **disposable** target first.
- For an existing schema, verify the baseline and follow the documented Alembic stamping procedure only after an exact schema match. Do not blindly upgrade an existing DB.
- If migrating data to an empty Supabase PostgreSQL target, run the dry-run first, review its report, explicitly confirm copy, then reconcile row counts, IDs, foreign keys, user-to-provider mappings, file metadata and sequence values.
- Reconcile every existing user before inviting students. If two provider identities or duplicate email records could map to the same internal ID, stop and resolve manually; do not create a second profile silently.
- Keep any private uploaded PDFs private in storage. Verify object-level access using owner and non-owner test accounts.

## 5. Staging acceptance matrix

All of these need to be verified against the actual staging services before onboarding students:

- [ ] Clean `npm ci` succeeds from the committed lockfile.
- [ ] `npm run lint`, `npm test`, and `npm run build` all succeed.
- [ ] Backend dependency installation succeeds, including real `bcrypt`; run the full test suite again.
- [ ] Fresh staging DB upgrades through the latest Alembic revision; schema verifier and `alembic check` pass.
- [ ] Live Supabase signup requires email verification, valid code/link works, and unverified accounts cannot obtain normal AcadBud access.
- [ ] Password recovery sends mail, rejects invalid/expired codes and allows secure password update.
- [ ] CAPTCHA is rejected when missing, invalid, expired, replayed or issued for the wrong hostname/action; CAPTCHA failure is fail-closed in production.
- [ ] Direct Supabase signup without the valid email-bound invitation is denied in `invite_only` and `approval_required` modes.
- [ ] Access request alone doesn't create a user; approval yields an invitation; rejected requests grant nothing.
- [ ] Valid invitation succeeds; wrong-email, expired, revoked and already-used invitations fail. Concurrent redemption produces at most one successful AcadBud account/membership.
- [ ] Existing legacy user linking requires password proof and preserves the internal `users.id` and their owned records.
- [ ] First platform admin is granted only through the documented operator flow; a normal user cannot assign themselves privileged roles.
- [ ] Cross-user and cross-cohort data access is denied; verify deadlines, plans, progress, bookmarks, announcements and files.
- [ ] API health/OpenAPI checks work over HTTPS; CORS rejects unlisted origins; server restart and worker restart are rehearsed.
- [ ] Logs do not contain passwords, OTPs, access/refresh tokens, raw invitation tokens, or secrets.
- [ ] A rollback and backup-restore/recovery rehearsal has a named owner and steps.

## 6. Release sequencing and rollback

1. Complete local clean dependency install and tests.
2. Configure a **staging** Supabase project, SMTP, provider hook, Turnstile and redirect allow-list.
3. Rehearse migration/identity linking against disposable data.
4. Deploy API/worker to staging with `AUTH_MODE=supabase`; deploy matching frontend with `VITE_AUTH_MODE=supabase` only after the backend and provider hook are ready.
5. Bootstrap the first admin securely; keep registration in `invite_only`.
6. Run all staging acceptance checks with at least one student, one rejected/pending request and one admin account.
7. Back up production data immediately before cutover; deploy the backend/frontend pair and perform live smoke tests.
8. Invite a small initial cohort and monitor error logs, email delivery, rate-limit responses and access-control events.
9. Expand invitations only after critical issues are resolved.
10. Later, public launch means switching the centralized registration policy to `open` after review—not creating a second app or migrating users to a different identity model.

If release checks fail, stop invitations and switch the registration mode to `invite_only`. Do not blindly switch to legacy auth after users have begun using Supabase identities. Roll back app code only with a schema-compatibility check; do not drop identity tables or reset the database during routine rollback.

## 7. Final decision

**Source checkpoint:** suitable for staging validation and owner configuration.  
**Public release:** not cleared until the build/lint + real-dependency tests and live Supabase/SMTP/Turnstile/PostgreSQL/end-to-end checks above pass.

Google Sign-In is deliberately deferred. Add it after the email/password beta is stable, with its own safe-linking and identity-collision test plan.


## Local lint follow-up (2026-10-12)

The first local `npm run lint` exposed eight frontend lint errors in the final source checkpoint. These were addressed in the follow-up archive: unused imports/parameters removed; auth callback screen selection is initialized from the callback URL rather than set synchronously inside an effect; panel mode changes use a keyed remount rather than an effect-based state reset; cohort results are cleared from the college selection event rather than synchronously in an effect; and the Turnstile callback ref is synchronized in an effect rather than during render.

The current environment still lacks a complete ESLint installation, so run `npm ci` followed by `npm run lint` locally to confirm the rule set against the installed lockfile. Frontend unit tests and backend tests were rerun after these edits.
