# AcadBud Authentication, Beta Access & Public Launch Blueprint

**Status:** Living implementation blueprint — source checkpoints through Step 5 are implemented; Step 6 documents consolidated source verification and the remaining live deployment gates. Google OAuth is intentionally deferred post-launch.  
**Prepared:** 12 October 2026  
**Target architecture:** React/Vite frontend on Vercel, FastAPI API and worker on AWS EC2, Supabase PostgreSQL, Storage and Auth

---

## 1. Executive decision

Build **one AcadBud product** with one account model, one academic database and a centrally managed registration policy. Launch first as a controlled beta, then open registration later by changing the policy and completing launch checks—not by creating a separate beta application or migrating users to a different product.

Use **Supabase Auth** for identity and authentication features:

- Email + password registration/login
- Email confirmation using a code/OTP-style flow where supported by the chosen template and SDK flow
- Password recovery and reset
- ~~Google sign-in (deferred until after first launch)~~
- Session refresh and sign-out
- Provider-side abuse controls where available

Keep AcadBud responsible for application data and authorization:

- Existing internal user IDs and profile data
- College/cohort membership and onboarding
- Student syllabus progress, bookmarks, deadlines, plans and other owned records
- Invitations and access requests
- Student/faculty/CR/platform-admin permissions
- Feature-level and resource-level authorization

**Non-negotiable principle:** authentication establishes *who the user is*. AcadBud's backend decides *what that user may do*.

## Implementation checkpoints

- `STEP-01-BASELINE.md`: source archive inventory, merge baseline and test results.
- `STEP-02-IDENTITY-MAPPING.md`: additive `auth_identities` table, verified JWT adapter and safe legacy-account linking.
- `STEP-03-EMAIL-AUTH.md`: email/password, OTP, recovery, session refresh, reusable auth components, provider configuration and remaining verification constraints.

These documents record implemented source changes separately from external Supabase dashboard settings and deployment state. Step 4 adds verified-identity app provisioning and connects invitation redemption; Google Sign-In was explicitly deferred to reduce launch scope.

## 2. Current source assessment and caveats

The original source archive (`AcadBud-current-source-2026-10-12.zip`) contains custom email/password auth in:

- `backend/app/routers/auth.py`
- `backend/app/core/security.py`
- `backend/app/core/deps.py`
- `backend/app/models/user.py`
- `frontend/src/features/auth/AuthScreen.jsx`
- `frontend/src/lib/api/auth.js`
- `frontend/src/app/workspaceActions.js`

There is an existing onboarding/invitation foundation in:

- `backend/app/routers/onboarding.py`
- `backend/app/routers/admin_scopes.py`
- `backend/app/services/authorization.py`
- Related schemas and tests under `backend/app/schemas/` and `backend/tests/`

The earlier generated beta-policy archive (`AcadBud-beta-access-policy-implementation-2026-10-12.zip`) adds a registration-policy migration named `f61b2c8d9a40_beta_access_policy_and_requests.py`, plus beta access-request workflow changes. **Do not assume these changes are already merged into the original archive.** Compare and integrate them intentionally, resolving Alembic lineage and code conflicts before deploying.

Prior test observations:

- Generated beta archive: 151 backend tests passed in the reported run.
- Original archive: 143 backend tests passed and two test errors were observed in that environment.
- Four frontend tests were reported as passing.
- Frontend production build was not verified because dependency installation timed out.
- Password-hashing tests must run with the real project dependencies (including bcrypt), not a test stand-in.

These are historical observations, not a guarantee that a fresh checkout will produce the same results. Re-run tests from the final merged commit.

## 3. Goals and explicit non-goals

### Goals

1. Reliable identity management without maintaining a custom password/authentication system long-term.
2. Email ownership verification before normal app access.
3. Invite-only beta registration plus public access requests.
4. Future open registration controlled through a runtime setting.
5. Preserve internal user IDs and existing academic data.
6. Enforce registration and authorization rules at trusted server/provider boundaries.
7. Apply practical abuse protection to authentication and public request endpoints.
8. Produce a rehearsed migration and rollback/recovery plan before live rollout.

Google Sign-In is explicitly deferred until after the first email/password beta release; it is not a launch blocker.

### Non-goals for the first authentication release

- Rewriting the full frontend or backend.
- Replacing all internal user IDs with Supabase UUIDs.
- Rebuilding the college/cohort authorization model.
- Restricting every student to a list of global email TLDs.
- Implementing phone authentication, SMS OTP, enterprise SSO or mandatory multi-factor authentication.
- Treating CAPTCHA or an email-domain deny-list as a replacement for rate limiting and authorization.

## 4. Target architecture

```text
React/Vite frontend (Vercel)
  ├─ Supabase Auth client
  │    ├─ email/password + verified email
  │    └─ password recovery
  │    (Google OAuth is deferred post-launch)
  ├─ current session / refresh lifecycle
  └─ FastAPI API client with Supabase access token
          |
          v
FastAPI API + worker (AWS EC2)
  ├─ verifies Supabase access-token signature and claims
  ├─ resolves Supabase Auth UUID -> existing AcadBud internal user ID
  ├─ enforces roles, college membership and resource ownership
  ├─ enforces app-level limits on public endpoints
  └─ uses a centralized registration policy for invitation/approval/open modes
          |
          v
Supabase PostgreSQL
  ├─ existing AcadBud application tables and internal integer IDs
  ├─ existing user academic data and memberships
  ├─ provider identity mapping
  ├─ registration policy, invitations and access requests
  └─ migration/audit records as appropriate

Supabase Storage: preserve existing access boundaries for private student files.
```

The browser may use the **publishable/anon key** for normal Supabase Auth operations. Never expose the Supabase `service_role` / secret key in the frontend, Vercel `VITE_*` variables, logs, public repo, or error messages. Server-only credentials belong in the server environment and must have the minimum needed permissions.

### Provider identity mapping

Keep the existing AcadBud internal user primary key unchanged. Prefer an additive mapping, initially either:

- a nullable, unique `supabase_auth_user_id UUID` field on the existing user table, **or**
- a small `user_auth_identities` table if multiple independent identity systems may need to be supported simultaneously.

The selected implementation uses an additive `auth_identities` table. It stores `provider`, `provider_subject`, `user_id`, the verified email snapshot and the time of linking. Unique constraints ensure a provider subject maps to one internal user, and an internal user maps to at most one subject for each provider. This keeps the mapping explicit and auditable without changing the existing `users.id` primary key. Step 3 adds an isolated frontend Supabase Auth REST adapter for email/password, verification, recovery and refresh-session operations. The adapter currently uses `sessionStorage`; provider-side integration and templates remain an operator/staging task.

Never use an email address as the permanent foreign key. Emails can change. Use the stable provider user UUID mapped to the existing AcadBud internal ID. The provider adapter defaults to legacy mode and supports a staged `legacy` → `hybrid` → `supabase` switch, but the mode must not be changed until the corresponding frontend/session lifecycle and email-verification controls are implemented and tested.

## 5. Registration policy: one product, three modes

Store one authoritative `registration_mode` setting in the database, accessed through a single backend service. Suggested values:

1. `invite_only` — initial beta. Visitors can request access, but they cannot self-register without authorization.
2. `approval_required` — optional future mode. Requests are reviewed; an approved applicant receives a registration entitlement/invitation.
3. `open` — future public launch. New student accounts may sign up subject to email verification, abuse protection and the normal authorization rules.

The UI should read a public, non-sensitive access configuration from the backend and show the relevant actions. The setting must not be controlled by a frontend-only flag, and the frontend's display must never be the enforcement layer.

### Critical enforcement requirements

- Enforce the policy on every active sign-up path, including direct provider API calls. If Google OAuth is added after launch, apply the same admission policy to it before enabling the provider.
- Consider Supabase's **Before User Created** Auth Hook for provider-level admission control, or an equivalent trusted server-controlled signup/invitation path. Validate that the chosen approach covers both email signup and OAuth in the actual configured Supabase project.
- Never trust a role or invitation authorization supplied only in editable client metadata.
- Invitation tokens must be high-entropy, stored as hashes, bound to the intended normalized email, expire, be single-use, and be consumed/reserved atomically to prevent race conditions.
- Avoid returning invitation tokens in logs, analytics, exception traces or general admin list responses. Display the raw token/link only when issued, then make it unavailable for retrieval.
- Define what happens if provider user creation succeeds but AcadBud profile linking fails; implement idempotent reconciliation/retry rather than leaving orphaned or duplicate application accounts.
- Do not delete an existing academic account because a user was rejected or because the registration mode changes.

**Design spike required:** prove the signup-hook/invitation design before implementing the whole flow. A user-supplied invitation token or user metadata is untrusted; the trusted hook/server needs to validate against the database, handle one-time use safely and avoid relying on client claims.

## 6. Email verification and account lifecycle

### Signup flow

1. User selects email/password signup (Google Sign-In is deferred).
2. Registration policy checks whether the signup is currently allowed.
3. Email/password signup creates a provider identity in an unverified/pending state, with no normal AcadBud access until email ownership is verified.
4. Send a confirmation email using a custom SMTP provider or a configured email-sending integration appropriate for beta traffic.
5. User enters the OTP or follows the confirmation flow, according to the chosen Supabase Auth email template and SDK configuration.
6. Frontend establishes/refreshes the Supabase session only as supported by the configured confirmation flow.
7. Backend verifies the access token and resolves the Supabase UUID to the correct AcadBud internal user.
8. User completes college/cohort onboarding and receives only the authorized memberships/roles.

Use Supabase-supported confirmation/OTP flows instead of rolling an independent OTP database and email service unless a tested product requirement cannot be met by Supabase Auth.

### Password recovery

- Use the provider's recovery flow and configured redirect URLs.
- Validate reset links/codes on the provider side.
- Show generic responses where necessary to avoid exposing whether an email exists.
- Rate-limit recovery and resend endpoints.
- Test expired, reused and invalid recovery links/codes.

### Session handling

- Use the official Supabase client and documented session-refresh lifecycle.
- The API must validate signature, issuer, audience, expiry and other required claims. Cache signing keys safely if using the provider JWKS endpoint.
- Do not trust `user_metadata` for roles, college memberships or authorization.
- Make logout clear the local session and test revoked/expired sessions.
- Establish explicit frontend handling for loading, pending email verification, expired sessions, denied signup and recoverable provider/network errors.

## 7. Deferred after first launch: Google sign-in and account linking

Google OAuth is intentionally outside the current beta milestone to reduce integration scope. Do not configure or enable it during the current launch work. When the feature is scheduled post-launch, configure Google OAuth through Google Cloud / Google Auth Platform and Supabase Auth, using exact allowed redirect URLs for localhost, staging and production.

Requirements:

- Request only required scopes: basic identity/profile/email where appropriate.
- Validate the returned Supabase session/token through the normal API verification flow.
- Resolve the same Supabase Auth UUID to the existing AcadBud user.
- Avoid creating duplicate AcadBud profiles if an existing user signs in with Google using the same email.
- Only link identities using a trusted, verified flow. Do not link solely on an unverified email claim, and don't silently merge two existing internal user rows.
- Define conflict handling when the Google email maps to a legacy account, an account already mapped to another Supabase UUID, or an account in a different pending state.
- Test linking from a signed-in account as well as first-time Google signup.

## 8. Existing-account and data migration plan

The existing custom password hashes cannot be assumed to be directly importable into Supabase Auth. Plan an explicit migration rather than copying password hashes blindly.

### Required safeguards

1. Back up the original SQLite database and upload directory. Keep an untouched copy outside the deployment folder.
2. Record row counts and key integrity checks for users, memberships, syllabus progress, bookmarks, deadlines/planner rows, invitations and upload metadata.
3. Create an additive migration for the Supabase identity mapping; do not rename or replace internal IDs across all tables.
4. Generate a migration report in dry-run mode before making identity links.
5. Decide how legacy users establish a provider identity. Recommended default for an early project: require them to prove ownership of their email through the new provider flow, then map that verified identity to the existing internal user if there is exactly one safe match. If there are collisions or ambiguous records, halt and require manual reconciliation.
6. Never mark a legacy email verified simply because an old record contains that address.
7. Do not automatically merge duplicate users or migrate ownership when multiple records match.
8. Make mapping operations idempotent and transactional. Re-running the migration should not create duplicate users or reassign identities.
9. Verify all associations and file access after migration, not just total row counts.
10. Keep a rollback and recovery procedure. Database schema rollback does not automatically reverse external Auth users or sent email, so document compensating actions.

### Rollout options for early users

- **If there are no meaningful existing registered users:** deploy the new auth flow before inviting anyone; keep seed/test accounts clearly marked.
- **If testers already have accounts/data:** send a controlled account-claim / password setup flow and link verified identities to their existing internal rows.
- **If any production users exist:** no destructive schema or identity change until a tested rehearsal and explicit backup recovery check pass.

## 9. Anti-abuse and email-domain policy

Do **not** globally allow only `.com`, `.in`, `.us`, etc. Top-level-domain allow-lists do not prove mailbox ownership and do not stop bots using valid mainstream domains. They also block legitimate students using university and country-specific domains.

Use layered defenses:

### Email controls

- Syntax/normalization validation.
- Provider-side email ownership verification.
- Optional maintained disposable-email-domain list with logging and a documented appeal/override path.
- Optional institution-specific domain requirements only where a college explicitly requires them; make policy college-scoped, not universal.
- Handle internationalized email/domain edge cases through trusted libraries and provider validation.

### CAPTCHA

Cloudflare Turnstile is a reasonable candidate. The client submits its token to the backend, and the backend validates it with Cloudflare Siteverify using the secret held server-side. Client-only validation is not protective. Tokens must be treated as short-lived and single-use.

Apply CAPTCHA selectively to public signup or access-request workflows to limit friction for normal students. Keep an accessible fallback.

### Rate limits

Cover at least:

- Signup and login attempts
- OTP sends/resends and email confirmations
- Password recovery
- Public access requests
- Invitation validation/failed redemption
- Admin invitation creation and bulk actions

Provider rate limits do not automatically protect custom FastAPI endpoints. Use a rate-limit store shared across workers/instances (e.g. Redis or a suitable database-backed limiter); a process-local in-memory counter alone is insufficient for multiple workers. Return safe `429` responses and avoid account enumeration in messages.

### Monitoring

Log security-relevant events without secrets: repeated failures, invitation reuse, suspicious request bursts, policy changes, admin approvals/rejections and account linking conflicts. Never log passwords, OTP codes, raw invitation tokens or access tokens.

## 10. Secure first-admin bootstrap

Invite-only registration creates a chicken-and-egg problem if no platform administrator exists. Add a one-time bootstrap procedure:

- Create/verify the first Supabase Auth account through a controlled process.
- Run a server-side/admin CLI command to map that provider UUID to the pre-existing internal user or create a specific operator record as appropriate.
- Grant the platform-admin role only if there is no existing platform admin or after explicit authorized recovery.
- Require deliberate confirmation and write an audit event.
- Make the bootstrap safe to run repeatedly: after success it must refuse to re-grant or change admin access accidentally.
- Do not provide a public endpoint that allows self-promotion.
- Keep emergency recovery instructions offline and never commit bootstrap secrets.

## 11. Repository-level implementation work

The precise edit list should be confirmed against the final merged commit, but expect the following areas to change.

### Backend

- `backend/app/routers/auth.py`: replace custom credential/session endpoints or reduce them to application-specific onboarding coordination; do not duplicate provider password logic.
- `backend/app/core/security.py`: retire/limit custom password and JWT functions after consumers are migrated; keep only helpers still required elsewhere.
- `backend/app/core/deps.py`: validate Supabase JWTs and resolve the authenticated provider UUID to the internal `User` record.
- `backend/app/models/user.py`: add the provider UUID mapping or related identity relationship without changing the existing internal primary key.
- `backend/app/services/authorization.py`: preserve all current role, college, cohort and resource ownership checks; never use Supabase user metadata as authorization source.
- `backend/app/routers/onboarding.py`, `backend/app/routers/admin_scopes.py`, related schemas/services: integrate invitations, access requests and memberships with the new identity lifecycle.
- Add a centralized registration-policy service/config endpoint plus provider-level signup enforcement.
- Add CAPTCHA verification and shared rate-limiting dependencies for public endpoints.
- Add a safe bootstrap command and idempotent legacy identity-linking/reconciliation command.
- Add additive Alembic migration(s), indexes, uniqueness constraints and relevant audit fields.

### Frontend

- `frontend/src/features/auth/AuthScreen.jsx`: keep authentication UI split into reusable login, signup, email OTP/confirmation, recovery and invitation-provisioning components. Google OAuth is deferred post-launch.
- `frontend/src/lib/api/auth.js`: use the selected official Supabase client APIs where appropriate; keep application API calls separate from provider auth calls.
- `frontend/src/app/workspaceActions.js`: adjust auth/session state transitions and error handling.
- Shared API client/interceptors: attach the current access token and recover cleanly from expired sessions.
- Add the public beta landing/access-request screen and admin access-review UI only where the existing screens are missing.
- Read registration mode from the backend; don't ship a build-only mode flag as the source of truth.
- Keep the After Dark design system and existing academic page behavior intact; auth refactoring should not expand into a general visual rewrite.

### Configuration and docs

The implementation uses concrete variables in `backend/.env.example`, `deploy/api.env.example`, and `frontend/.env.example`. For the initial email/password beta, configure only the applicable values:

- Backend: `APP_ENV`, `DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS`, `AUTH_MODE`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_AUTH_ISSUER`, `SUPABASE_AUTH_JWKS_URL`, `SUPABASE_JWT_AUDIENCE`, `TURNSTILE_REQUIRED`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAMES`, and `TRUST_PROXY_HEADERS` where applicable.
- Frontend: `VITE_API_URL`, `VITE_AUTH_MODE`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY`, and `VITE_TURNSTILE_REQUIRED`.
- Supabase dashboard: email/OTP templates, custom SMTP, redirect allow-list, Before User Created hook, CAPTCHA and Auth rate limits.

Use the exact instructions and release gate in [`STEP-06-RELEASE-READINESS.md`](STEP-06-RELEASE-READINESS.md). Google OAuth credentials are not required for the initial beta because Google Sign-In is deferred. Never place SMTP passwords, database passwords, Supabase service-role keys, Turnstile secret keys or other server secrets in Vite-exposed variables.

## 12. Phased implementation plan and time estimate

The original estimate of **5.5–9 focused engineering days** included Google OAuth, which is now deferred. Steps 1–5 have source checkpoints. Step 6 is a source-verification and release-readiness pass; remaining launch work is chiefly clean dependency-equipped validation plus owner-operated SMTP, CAPTCHA, auth-hook, PostgreSQL and staging setup. The exact elapsed time depends on cloud access and any issues discovered during live testing.

### Phase 0 — Baseline and decision freeze (0.5–1 day)

- Compare original ZIP with the generated beta ZIP and intentionally merge required beta changes.
- Confirm dependency lockfiles and clean install procedure.
- Establish test/build baselines using real dependencies.
- Back up DB/uploads; record data integrity counts.
- Confirm Supabase Auth, email OTP/confirmation UX, signup mode semantics, invitation redemption and legacy-account handling. Google Sign-In is deferred.

**Exit criteria:** chosen auth flow and registration enforcement design documented; current application behavior reproducibly tested.

### Phase 1 — Identity mapping and API token verification (1–1.5 days)

- Add provider UUID mapping with uniqueness/index constraints.
- Implement JWT validation and internal user lookup.
- Preserve every existing authorization dependency and internal user ID.
- Add negative tests for invalid, expired, wrong-issuer and unmapped tokens.

**Exit criteria:** valid Supabase session accesses the existing protected API as the correct internal user; invalid sessions fail closed.

### Phase 2 — Email/password, verification and recovery (1–1.5 days)

- Configure Supabase email/password sign-up.
- Configure OTP/confirmation templates and trusted redirect URLs.
- Implement pending verification UX, resend cooldown and recovery/reset screens.
- Configure custom SMTP before broad beta onboarding.

**Exit criteria:** verify, expire, resend, recover and reset flows pass happy-path and abuse-path tests.

### Deferred post-launch — Google sign-in and identity collision handling (0.5–1 day)

This phase is not part of the initial beta gate. When prioritized later:

- Configure Google OAuth and staging/prod redirect allow-lists.
- Implement the Supabase OAuth flow.
- Handle existing internal profiles and identity conflicts without duplicate rows or unsafe merges.

**Exit criteria:** first-time Google users and safely linked existing users reach the correct internal account; ambiguous identity collisions are denied and logged for manual resolution.

### Phase 4 — Beta policy, invitations and requests (1–1.5 days)

- Intentionally merge the prior beta-policy archive's work after migration-history review.
- Implement invite-only, approval-required and open modes through one policy service.
- Integrate provider-level signup enforcement with trusted invitation validation.
- Implement public access request submission and admin approve/reject/revoke actions.
- Enforce token expiry, exact-email binding, single-use semantics and replay/race handling.

**Exit criteria:** no direct signup path bypasses invite-only mode; approved request yields a usable invitation; rejected/pending applicant gets no application access.

### Phase 5 — Anti-abuse and bootstrap (0.5–1 day)

- Add server-side Turnstile validation to public endpoints where appropriate.
- Configure provider limits and app-level rate limiting.
- Add optional disposable-domain filtering and college-scoped email rules if required.
- Add and test one-time first-admin bootstrap.

**Exit criteria:** public endpoints resist straightforward automation, admin bootstrap cannot be abused for self-promotion, and no credentials/tokens leak into logs.

### Phase 6 — Regression, migration rehearsal and staging (1–1.5 days)

- Run complete backend suite, frontend unit tests, lint and production build.
- Test all main user journeys and access roles.
- Rehearse schema/data and identity linking using a disposable target.
- Verify private upload access, storage policies, CORS, redirect URLs, HTTPS, secrets, worker/service restart and logs.
- Test rollback/recovery procedures.

**Exit criteria:** documented smoke-test results, clean migrations, data integrity verified, and no known critical/high security defect remaining.

## 13. Required test matrix

### Email/password authentication

- Valid signup, valid email confirmation, invalid/expired/reused OTP or confirmation link
- Resend cooldown and rate limit
- Valid/invalid login, generic failure messages, password reset
- Expired/revoked session, logout, refresh after browser reload
- Pending/unverified account cannot reach normal application data

### Deferred Google OAuth (post-launch; not an initial beta gate)

When Google Sign-In is later implemented, test:

- New and returning Google users
- Existing email/password user linking Google
- Collision where existing internal user maps to another Auth UUID
- Cancelled OAuth, bad redirect and expired callback
- Google account email is not treated as proof unless the provider's trusted verified status supports it

### Registration policy

- Invite-only blocks direct email signup without a valid invite; any future federated sign-up provider must enforce the same provider-side admission policy before it is enabled
- Valid invite, wrong-email invite, expired invite, revoked invite, already-used invite
- Concurrent/replayed invite redemption cannot create duplicates
- Access request doesn't create an authenticated user or grant data access
- Admin approval issues a valid invite; rejection grants nothing
- Open mode permits normal verified signup without bypassing normal role/onboarding policy
- Changing mode does not delete/reassign users, invitations or pending requests

### Authorization/data isolation

- Student cannot read or edit another student's deadlines/progress/bookmarks/files
- Student cannot self-assign admin/faculty/CR permissions
- College-scoped content is visible only to authorized members
- Provider metadata cannot alter roles or memberships
- Invalid/unmapped provider session fails closed

### Abuse/security

- CAPTCHA missing/invalid/expired/replayed token is rejected where CAPTCHA is required
- Rate limits cover auth and the separate application access-request endpoint
- Responses avoid email/account enumeration where practical
- No password, OTP, raw invite token, access token, SMTP password or server secret appears in logs
- CORS and redirect allow-lists reject untrusted origins/redirects

### Existing data and files

- Preserve internal user IDs and foreign-key relationships
- Verify syllabus progress, bookmarks, deadlines/plans, memberships, and upload metadata
- Test access to private files as owner and non-owner
- Confirm retrying identity mapping is idempotent
- Restore backup in a rehearsal, not just create the backup

## 14. Deployment sequence

1. Keep the current local working copy and original ZIP unchanged; use version control branch/commit for the auth refactor.
2. Back up SQLite database and uploads and validate the backup is readable/restorable.
3. Create a disposable Supabase staging target and test schema/migration/identity mapping there first.
4. Configure Auth email settings, custom SMTP, CAPTCHA and exact redirect allow-lists in staging. Do not enable/configure Google OAuth for the initial beta; it is deferred post-launch.
5. Configure EC2 server secrets, JWKS/token verification, CORS and rate-limit store; do not expose secrets to Vercel.
6. Deploy staging frontend/API and run the complete test matrix.
7. Rehearse identity linking for all existing users and resolve conflicts manually.
8. Deploy production schema changes additively; take a fresh backup immediately before cutover.
9. Deploy API and frontend with a controlled beta registration mode.
10. Bootstrap the first platform administrator securely, invite a small test group and monitor logs.
11. Verify a student can register/verify/login, access only their own resources, upload/download permitted files, and retain state after refresh and logout/login.
12. Expand beta cohort only after critical issues are resolved.
13. For public launch later, change `registration_mode` to `open`, verify email and abuse settings, run the release smoke tests, and monitor. No app recreation or user migration should be needed for that policy change.

## 15. Rollback and incident handling

- Use additive, backward-compatible migrations wherever possible.
- Keep the previous frontend/API release available for rollback, but don't roll old code against an incompatible schema without checking compatibility.
- Do not automatically drop identity columns/tables during rollback.
- Keep a mapping export from internal user IDs to provider UUIDs for reconciliation; protect it as sensitive operational data.
- If Auth user creation succeeds but AcadBud linking fails, retry an idempotent reconciliation job; do not silently create a second internal user.
- If suspicious signup activity spikes, set mode to invite-only, tighten limits/CAPTCHA and suspend abusive invitations without deleting legitimate user data.
- Have a manual recovery path for the first platform admin that cannot be invoked by a normal public account.

## 16. Definition of done

The first controlled beta is ready only when all of the following are true:

- [ ] Supabase Auth owns password verification and session issuance.
- [ ] Email ownership is verified before normal AcadBud access.
- [ ] Google Sign-In remains disabled for the initial beta; its OAuth/account-linking work is scheduled post-launch and is not a release gate.
- [ ] Password recovery works and is rate-limited.
- [ ] FastAPI independently verifies Supabase access tokens.
- [ ] Provider UUIDs map unambiguously to preserved internal user IDs.
- [ ] Invite-only policy cannot be bypassed through provider or API signup paths.
- [ ] Requests can be submitted, reviewed and converted to invitations.
- [ ] Invites are email-bound, expiring, one-time and safe against concurrent redemption.
- [ ] First-admin bootstrap is secure and tested.
- [ ] CAPTCHA and rate limits are enforced server-side where required.
- [ ] Frontend lint, tests and production build pass with real locked dependencies.
- [ ] Backend tests pass using real dependencies.
- [ ] Existing academic records, memberships and private files have been verified after migration.
- [ ] Staging and rollback/recovery rehearsals are documented.
- [ ] No critical/high security findings remain open.

## 17. Future public launch

The public launch should not require a new application, a separate database, a re-created user base or a new permission model. It should mean:

1. Change the centralized registration mode from `invite_only` to `open`.
2. Keep email verification, abuse checks, rate limits and existing role/onboarding policies enabled.
3. Review capacity, SMTP delivery and monitoring.
4. Run a short release smoke test.
5. Publicize the existing AcadBud URL.

If future requirements include college-specific closed betas, institution-only registration or faculty approval, add those as policy/configuration variations rather than separate auth implementations.

## 18. Official references

Consult current documentation while implementing, because provider dashboards, plan limits and SDK behavior can change:

- Supabase Auth overview: https://supabase.com/docs/guides/auth
- Google sign-in with Supabase: https://supabase.com/docs/guides/auth/social-login/auth-google
- Supabase Before User Created hook: https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- Supabase Auth hooks overview: https://supabase.com/docs/guides/auth/auth-hooks
- Supabase Auth rate limits: https://supabase.com/docs/guides/auth/rate-limits
- Supabase custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Cloudflare Turnstile server-side validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

---

**Implementation note:** This file is a detailed blueprint and acceptance plan. It does not by itself modify the AcadBud source or prove that any new auth flow is already working. Implement it in small reviewed commits, preserve the original ZIP/DB/uploads, and validate each phase before proceeding.


### Step 5 implementation checkpoint (2026-10-12)

Security changes are captured in `docs/auth-rollout/STEP-05-SECURITY.md`. Before enabling Supabase authentication in production, execute and enable `supabase/auth_hooks/before_user_created.sql`, configure Turnstile in both Supabase and Vercel/API, review Supabase Auth rate limits, and test the actual SMTP/CAPTCHA/hook setup. Do not enable `AUTH_MODE=supabase` before Step 6 validation.


## 19. Step 6 source verification status (2026-10-12)

See [`STEP-06-RELEASE-READINESS.md`](STEP-06-RELEASE-READINESS.md) for the authoritative current status. Consolidated local checks: backend pytest **187 passed**; frontend Node tests **20 passed**; clean SQLite migration through revision `c4e6f8a1d203`; `scripts.verify_schema` matches SQLAlchemy models; `alembic check` reports no ungenerated changes; global TypeScript parser reports no syntax diagnostics across 79 JS/JSX files. The npm registry was unreachable during `npm ci`; production build and ESLint remain unverified. `bcrypt` is not installed in this environment, and password-hashing tests fall back to a test stub, so those are not real bcrypt integration tests. No live Supabase/SMTP/Turnstile or PostgreSQL staging environment was connected. Google Sign-In is excluded from the initial beta scope.
