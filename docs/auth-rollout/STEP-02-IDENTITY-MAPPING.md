# Step 2 — Provider identity mapping and Supabase JWT adapter

**Status:** Implemented and locally tested; provider rollout is not enabled by default.  
**Migration:** `a7c1d9e4b620_auth_identity_mapping.py`  
**Alembic revision:** `a7c1d9e4b620` (parent: `f61b2c8d9a40`)

## What changed

- Added `auth_identities`, an additive table mapping provider + provider subject to an existing AcadBud `users.id`.
- Added unique constraints for `(provider, provider_subject)` and `(provider, user_id)`. A provider subject cannot be attached to two AcadBud accounts, and an internal user cannot be attached to two accounts for the same provider.
- Kept all existing integer `users.id` values and academic foreign keys unchanged.
- Made `users.password_hash` nullable for future provider-managed accounts. Existing password hash values are preserved by the migration; custom login now fails closed for a row without a local password.
- Added a modular Supabase JWT verifier. Asymmetric JWTs use the configured JWKS endpoint and cached public keys; verification checks signature, issuer, audience, expiration, required claims, authenticated role, non-anonymous status, UUID subject and a non-empty email claim.
- Kept custom app-issued JWT handling available during rollout. `AUTH_MODE=legacy` remains the default; `hybrid` accepts both token types, and `supabase` accepts Supabase tokens only. Do not set `hybrid` or `supabase` in a shared/staging/production environment until the frontend verification/recovery flows and access policy are completed.
- Added an explicit legacy-account linking service. Verified Supabase email alone cannot claim an old AcadBud account: the previous AcadBud password is required once. Identities with no local password or ambiguous/colliding mappings need administrator reconciliation rather than automatic merging.
- Added `/auth/supabase/bootstrap` for controlled legacy-account linking. Step 4 extends this endpoint to provision newly verified identities using the active registration policy and invitation workflow. The endpoint requires a verified Supabase profile and is only available in `hybrid` or `supabase` mode.
- Decoupled Supabase Auth configuration from Storage configuration in development. A publishable key can configure Auth without requiring a service-role key; production storage requirements remain unchanged.

## Configuration added

The backend accepts these server-side settings:

- `AUTH_MODE=legacy|hybrid|supabase`
- `SUPABASE_PUBLISHABLE_KEY` (preferred) or legacy `SUPABASE_ANON_KEY`
- `SUPABASE_JWT_AUDIENCE=authenticated`
- Optional `SUPABASE_AUTH_ISSUER` and `SUPABASE_AUTH_JWKS_URL` overrides
- `SUPABASE_JWT_SECRET` only for projects still using legacy HS256 signing

Prefer asymmetric Supabase Auth signing keys with JWKS validation. If the project still uses HS256, its JWT secret is sensitive and must remain server-side; never put it in a Vite-exposed environment variable or commit it. The default deployment mode remains `legacy`, so the current frontend and existing login flow are not switched by this step.

## Safety / compatibility notes

- No existing identity links are inferred or backfilled automatically.
- A verified email that matches an existing user is not sufficient to claim the legacy account; the prior password is needed unless an authorized administrator reconciles the account.
- If an already linked Supabase subject presents a different email from the verified snapshot, the API fails closed and asks for account review. Email-change handling can be deliberately implemented with the later account lifecycle work.
- The provider user UUID is never copied into the academic foreign keys or used as a replacement for `users.id`.
- Migration downgrade is guarded: if any `users.password_hash` is `NULL`, the downgrade refuses before dropping the identity table.
- No project URL, key, database credential or actual user's identity was added to source files.

## Verification performed

- `python -m pytest -q --disable-warnings --maxfail=1`: **171 passed**.
- `python -m scripts.verify_schema`: SQLAlchemy model and migrated SQLite schema match.
- `python -m alembic check`: no new migration operations detected.
- Rehearsed fresh SQLite upgrade to head.
- Rehearsed downgrade to `f61b2c8d9a40` with no provider-only rows: passed.
- Rehearsed downgrade with a user whose password hash is `NULL`: blocked safely, and the schema remained at `a7c1d9e4b620`.
- The JWT verifier tests use generated test keys and do not call a real Supabase project.
- Frontend source was not changed in this step. Frontend tests are run separately; production frontend build/lint still require the locked dependencies to be installed.

## Operator action (not performed here)

After reviewing the downloadable Step 2 ZIP, apply the migration to a disposable/local database first. Do not apply it to production until a fresh backup is available and Step 3+ authentication flows have passed staging. Keep `AUTH_MODE=legacy` for now.
