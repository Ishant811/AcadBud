# Supabase Auth hooks and anti-abuse setup

## Before User Created hook (required before enabling `AUTH_MODE=supabase`)

1. Back up the Supabase database.
2. Open Supabase Dashboard → SQL Editor and run `before_user_created.sql` from this directory using an administrator session.
3. In Authentication → Hooks, enable **Before User Created** and select the PostgreSQL function `public.acadbud_before_user_created`.
4. Keep the hook enabled in production. It fails closed for missing/invalid restricted-mode invitations and reads the same `app_settings.registration_mode` and `onboarding_invitations` rows as the API.
5. For open registration, it allows a signup without an invitation; all new users still receive only the default `student` role from AcadBud provisioning.
6. If using Supabase CLI/local dev, configure the hook using the CLI version's documented Auth Hooks config and test it against a disposable project before production.

The signup API places the invitation in temporary Supabase `user_metadata` so the hook can validate it before `auth.users` is inserted. After successful bootstrap, the backend clears `acadbud_invitation_token` using the server-only service-role key on a best-effort basis. The app database only stores the token hash; if the provider Admin API is unavailable, the invite has still been consumed in the AcadBud database but metadata cleanup may need operator review. Never put a service-role key in a `VITE_*` variable.

## CAPTCHA

- Create a Cloudflare Turnstile widget with only the production and staging hostnames.
- Set `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAMES`, and `TURNSTILE_REQUIRED=true` on the API host.
- Set `VITE_TURNSTILE_SITE_KEY` and `VITE_TURNSTILE_REQUIRED=true` on Vercel.
- Enable/configure CAPTCHA in Supabase Auth and use Turnstile's site/secret keys there as well; the frontend passes the challenge token to Supabase `signup` and to AcadBud's public request endpoint.
- Both AcadBud's `/public/beta-access-requests` and any legacy `/auth/register` requests verify tokens server-side with Siteverify. Supabase Auth is configured to receive the same token on signup, password login, and password recovery. CAPTCHA is fail-closed when required but not configured.
- Test invalid, missing, expired and replayed tokens. Tokens are short-lived and single-use.

## Optional disposable-email blocklist

The canonical source is the `blocked_email_domains` table. Add or disable **exact domains** and maintain the list as needed. Both API and the Before User Created hook consult the same table. Never block whole TLDs such as `.com`, `.in`, `.us`; this harms real users without meaningfully stopping bots.

Example:

```sql
insert into public.blocked_email_domains(domain, reason, is_active)
values ('mailinator.com', 'Disposable email provider', true), ('example-disposable.test', 'Test block entry', true)
on conflict (domain) do update set reason = excluded.reason, is_active = excluded.is_active;
```

The authenticated API is available at `/admin/blocked-email-domains` (GET/POST/PATCH/DELETE). Empty table means no blocking.

## Rate limiting and trusted proxies

AcadBud now applies database-backed fixed-window limits to public beta requests, legacy registration/login and Supabase identity bootstrap. The counters store only SHA-256 hashes of IP/email/user identifiers. If the API sits behind a reverse proxy, only set `TRUST_PROXY_HEADERS=true` when the proxy is trusted, prevents direct public access to the app port, and overwrites `X-Forwarded-For`; otherwise an attacker could spoof the header.

Supabase's built-in Auth rate limits remain in force for direct signup, password login, OTP resend and password recovery. Configure appropriate limits in Authentication → Rate Limits. The Before User Created hook is the provider-side signup gate; do not rely solely on the frontend's invitation field.

## First admin

After Supabase Auth identity bootstrap succeeds for the designated owner account, run the one-time operator script from `backend/`:

```bash
python -m scripts.bootstrap_platform_admin owner@example.com --confirm
```

It refuses to grant the initial administrator if any platform admin already exists. If this is a completely fresh project with no pre-existing AcadBud user, temporarily use an isolated/unadvertised setup window with registration mode `open`, create and verify only the owner account, run the bootstrap script, and immediately switch registration back to `invite_only`; do not announce the site during that window. Prefer linking a verified pre-existing owner account when migrating a project with users. Keep database credentials private. Further role changes must use the authenticated admin UI and audited endpoints.
