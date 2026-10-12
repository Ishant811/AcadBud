# Step 5 — Security and abuse prevention

Implemented in this checkpoint:

- Database-backed atomic fixed-window rate limits for public beta requests, legacy registration/login, and Supabase provisioning bootstrap.
- Per-IP and per-email/identity buckets; stored identifier keys are one-way SHA-256 hashes.
- Server-side Cloudflare Turnstile Siteverify validation for public beta requests and legacy registration. Production requires it by default unless explicitly overridden; keep it required for public beta use.
- Reusable Turnstile UI on the public beta access form, Supabase email/password signup/sign-in, and password-recovery flows.
- Supabase Before User Created SQL hook in `supabase/auth_hooks/before_user_created.sql` validates registration mode, email-bound unexpired invitations, and the optional exact-domain blocklist before the provider creates a user.
- Optional disposable-email domain blocklist lives in the `blocked_email_domains` table with authenticated admin APIs; no restrictive TLD allowlist is used.
- A one-time, command-line-only initial admin bootstrap script requires explicit `--confirm`, refuses when an admin already exists, and in Supabase/hybrid mode requires a mapped verified identity.
- Successful Supabase bootstrap best-effort removes the transient invitation token from provider user metadata after the database transition.
- Normal platform admin authority continues to depend only on explicit `platform_admins` grants; user-controlled role metadata is never trusted.

External setup is required before activation: run the SQL hook in Supabase, enable it in Authentication → Hooks, configure Supabase CAPTCHA, set the Turnstile site/secret keys and expected hostnames, add API/Vercel environment variables, and review Supabase Auth rate limits. See `supabase/auth_hooks/README.md`.

No Google OAuth work was added, per project decision.
