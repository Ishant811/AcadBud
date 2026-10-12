# Step 4 — Beta access and account provisioning

**Status:** Implemented in the Step 4 source checkpoint; live Supabase integration remains unverified.  
**Scope:** connect verified Supabase identities to AcadBud profiles using the existing beta-policy, access-request and invitation workflows.

## What changed

- Added `backend/app/services/supabase_provisioning.py` as a focused service for converting a verified Supabase identity into an AcadBud user.
- Extended `POST /auth/supabase/bootstrap` to accept an optional invitation token.
- Existing AcadBud accounts still use the explicit legacy-password proof path; verified email alone cannot claim an old account.
- New account provisioning checks the authoritative database registration mode. `invite_only` and `approval_required` require a valid invitation; `open` can create a plain student account without college/class membership.
- Invitation validation binds the normalized email, verifies the token hash, expiration, revoked/used state and target cohort. A conditional database update consumes the invitation atomically with profile, identity, assignment and audit-event creation.
- Student/CR invitations create class membership. Faculty invitations create only the explicit faculty subject assignment.
- Identity provisioning is idempotent for an already linked provider identity. It preserves AcadBud's internal integer `users.id`; no academic table IDs were rewritten and no migration was required for this step.
- Frontend bootstrap now forwards the invitation token. A reusable `InvitationTokenForm` lets an email-verified visitor correct/paste the invitation and retry provisioning without registering a second provider account.

## Relevant implementation files

- `backend/app/services/supabase_provisioning.py`
- `backend/app/routers/auth.py`
- `backend/app/schemas/auth.py`
- `frontend/src/lib/api/auth.js`
- `frontend/src/app/useWorkspaceController.js`
- `frontend/src/features/auth/SupabaseEmailAuthPanel.jsx`
- `frontend/src/features/auth/components/InvitationTokenForm.jsx`
- `backend/tests/test_supabase_provisioning.py`
- `frontend/src/lib/api/auth.test.js`

## Security behavior

- The provider profile must be verified by the backend against the presented access token before the bootstrap handler reaches this service.
- User-controlled provider metadata does not grant app roles. Role/membership comes from a server-side invitation or defaults to `student` in `open` mode.
- Missing, expired, used, revoked, or wrong-email invitations do not create AcadBud users or provider mappings.
- Existing user records with matching email require the legacy-account linking path and password proof. Ambiguous duplicate case-insensitive matches fail closed.
- The app bootstrap endpoint is available only when backend `AUTH_MODE` is `hybrid` or `supabase`.

## Current limitation / do not launch yet

The Supabase Auth provider can create an Auth user before AcadBud bootstrap validates the invitation. Until Step 5 adds and verifies provider-side signup admission controls plus API abuse protection, an uninvited visitor might create an *orphaned Supabase Auth identity*, but must not receive an AcadBud user mapping or protected app access. Keep `AUTH_MODE=legacy` and `VITE_AUTH_MODE=legacy` until the final rollout checks are complete.

## Verification for Step 4

- Backend integration tests cover invite-only denial, open registration without class membership, invited student membership, faculty assignment, wrong-email invitation denial, expired and reused invitation rejection, email-claim/profile consistency and idempotent bootstrap. Frontend API tests verify both invitation forwarding and omission of absent optional fields.
- Frontend API tests verify the invitation token is forwarded without changing the access-token header.
- Full regression, build/lint and live provider email flow remain part of final validation.
