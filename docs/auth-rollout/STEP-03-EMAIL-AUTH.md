# Step 3 — Email authentication, verification, recovery and sessions

**Status:** Source implementation added and unit-tested; provider dashboard and live-email integration remain unverified.  
**Default mode:** `VITE_AUTH_MODE=legacy`  
**Database changes:** None in this step.

## Scope delivered

- Added an isolated Supabase Auth REST adapter at `frontend/src/lib/auth/supabaseAuthClient.js`.
- Added provider configuration at `frontend/src/lib/auth/config.js` and a configured client at `frontend/src/lib/auth/supabaseAuthInstance.js`.
- Added email/password signup and sign-in; signup refuses an immediate session so explicit email confirmation cannot silently be skipped.
- Added email OTP verification and resend.
- Added password-recovery request, recovery OTP handling, token-hash callback handling and password update.
- Added a way to reopen the email-verification flow from the sign-in screen without attempting login first.
- Added access-token refresh with a 60-second buffer, rotated refresh-token persistence and a single in-flight refresh promise so concurrent API calls do not race refresh-token rotation.
- Added local session clearing and provider sign-out (local scope); the app clears local credentials even if the provider logout call fails.
- Updated the shared API client to request a current provider access token before protected API calls in Supabase frontend mode. Provider credentials are not attached to ordinary workspace API calls until the provider identity has been linked to an AcadBud internal user. The bootstrap call supplies its own explicit bearer token.
- Split UI responsibilities into reusable `AuthTextField`, `AuthPasswordField`, `AuthFeedback`, `EmailPasswordForm`, `EmailOtpForm`, `PasswordRecoveryForm` and `ExistingAccountLinkForm` components. The provider panel owns flow state; network and session logic stays in the client adapter.
- Kept custom authentication available as the default. No automatic auth-mode switch or production secret was added.

## Important rollout boundary

This is an intermediate implementation checkpoint, not yet a complete public registration flow. The current bootstrap endpoint links a verified Supabase identity to a pre-existing AcadBud account after proving control of the old account (when needed). **A newly created Supabase identity cannot yet create its AcadBud application profile or redeem an invitation through a trusted end-to-end registration endpoint.** That is planned for Step 5 with the registration policy and invitation workflow. Until then, keep both frontend and backend auth modes on legacy in any shared/production environment.

The frontend setting is separate from the backend setting:

- `VITE_AUTH_MODE=legacy|supabase` chooses which auth UI/client the browser uses.
- `AUTH_MODE=legacy|hybrid|supabase` chooses which bearer tokens the backend accepts.

For a controlled developer test of existing-account identity linking, the backend must be configured with `AUTH_MODE=hybrid` and the same Supabase project URL/key/issuer as the frontend. Do not enable this in production before completing Step 5 and the final security tests.

## Frontend environment

Add these to `frontend/.env.local` for local staging only; Vite variables are public to every browser user:

```dotenv
VITE_AUTH_MODE=legacy
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_BROWSER_SAFE_PUBLISHABLE_KEY
VITE_AUTH_REDIRECT_URL=http://localhost:5173/
```

When testing the new UI in an isolated local staging setup, change `VITE_AUTH_MODE=supabase`. Do not use a Supabase service-role/secret key in any `VITE_*` setting. Do not change the live app yet.

## Supabase dashboard setup required

These external settings have not been applied by the source-code work:

1. **Auth → Providers → Email:** enable email/password and require email confirmation. The client deliberately rejects a signup response that already contains a session, because that commonly indicates confirmation is disabled.
2. **Auth → URL Configuration:** configure the correct Site URL and allow-list the local development origin and exact intended Vercel origins. Avoid broad wildcard redirects in production.
3. **Auth → Email Templates:** configure the confirmation template to deliver the OTP (`{{ .Token }}`) in a readable way. To support a direct link callback without PKCE, use a custom token-hash link such as `{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=email` (ensure Site URL and slash formatting are correct). The app supports OTP entry and `token_hash` callbacks; it does not implement PKCE `?code=` callback exchange in this step.
4. **Auth → Email Templates → Reset Password:** provide a code or a token-hash link ending in `?token_hash={{ .TokenHash }}&type=recovery` and return to an allow-listed app URL.
5. **Custom SMTP:** configure and test an authenticated sender for beta traffic. Supabase's default email service is intended for limited testing and has restrictive sending limits.
6. Use test addresses and verify: signup sends a code; an unverified account cannot sign in; wrong/expired codes fail; a valid code confirms the user; recovery email is generic; recovery links/codes allow password update; and the new password works.

Official references:

- Supabase React/Auth overview: <https://supabase.com/docs/guides/auth/quickstarts/react>
- Sign up: <https://supabase.com/docs/reference/javascript/auth-signup>
- Verify OTP: <https://supabase.com/docs/reference/javascript/auth-verifyotp>
- Resend confirmation: <https://supabase.com/docs/reference/javascript/auth-resend>
- Password recovery: <https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail>
- Update password: <https://supabase.com/docs/reference/javascript/auth-updateuser>
- Sessions and refresh-token rotation: <https://supabase.com/docs/guides/auth/sessions>
- Email templates: <https://supabase.com/docs/guides/auth/auth-email-templates>
- Custom SMTP: <https://supabase.com/docs/guides/auth/auth-smtp>

## Current implementation constraints

- The frontend calls the supported Supabase Auth REST endpoints through one adapter because package-registry access was unavailable in this implementation environment; no new dependency was added and the lockfile remains unchanged. This avoids an inconsistent lockfile, but the adapter still requires live provider integration tests. Keep it isolated and replace it with `@supabase/supabase-js` if the team later prefers the official client SDK and can install/lock/test it reliably.
- This adapter currently uses `sessionStorage` for the provider session. Refresh occurs before an API call when the token is expired or within 60 seconds of expiry. It does not run a background refresh timer; the next app request refreshes an idle session.
- The Supabase Auth REST calls are mock-tested, not tested against a real Supabase project in this environment.
- Google OAuth/PKCE is deferred post-launch. Step 4 implements invite-backed new-user provisioning; registration-policy enforcement at the Supabase provider boundary, CAPTCHA, application-wide rate limits and optional disposable-email detection remain in Step 5.
- Local frontend build and lint are not verified because npm package installation timed out in the implementation environment.

## Verification in this step

- `cd frontend && npm test`: **16 passed** (4 existing route tests + 2 callback-route tests + 10 auth-client tests).
- `cd backend && python -m pytest -q`: **172 passed**.
- Frontend auth-client tests cover signup confirmation requirement, normalized email, password login, unverified account refusal, OTP validation/confirmation, token-hash callback validation, recovery request, password update, refresh-token rotation under concurrent requests, logout cleanup and invalid refresh-token cleanup.
- Live SMTP, custom template, real OTP delivery, browser build, lint and real Supabase integration remain pending operator/staging verification.

## Next steps

1. Step 4: new AcadBud profile provisioning, invitation redemption and existing-account linking.
2. Step 5: provider-side registration enforcement, CAPTCHA, per-endpoint rate limits, optional disposable-email checks and secure initial-admin bootstrap.
3. Step 6: clean-install frontend build/lint, backend tests with actual dependencies, migration and account-link rehearsal, browser end-to-end test, deployment runbook and final beta launch gate.
4. Post-launch enhancement: Google OAuth/PKCE and safe identity linking.
