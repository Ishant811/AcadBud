-- AcadBud signup policy: install this in the Supabase SQL Editor, then select
-- public.acadbud_before_user_created as Auth > Hooks > Before User Created.
-- Uses the same app_settings and onboarding_invitations tables as FastAPI.
-- The raw invitation token is transient user metadata only; Step 5 backend
-- attempts to clear it once bootstrap has verified the provider identity.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create or replace function public.acadbud_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  incoming_email text;
  email_domain text;
  registration_mode text;
  invitation_token text;
  invitation_hash text;
  blocked_domains text;
  blocked_domain text;
begin
  incoming_email := lower(trim(coalesce(event #>> '{user,email}', '')));
  if incoming_email = '' or position('@' in incoming_email) < 2 then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 400, 'message', 'A valid email address is required.'
    ));
  end if;
  email_domain := split_part(incoming_email, '@', 2);

  select s.value into registration_mode
    from public.app_settings s where s.key = 'registration_mode';
  registration_mode := coalesce(registration_mode, 'invite_only');
  if registration_mode not in ('invite_only', 'approval_required', 'open') then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 503, 'message', 'AcadBud registration is temporarily unavailable.'
    ));
  end if;

  -- Optional disposable-email blocklist; do not use a TLD allow-list.
  for blocked_domain in
    select d.domain from public.blocked_email_domains d where d.is_active = true
  loop
      blocked_domain := lower(trim(blocked_domain));
      if blocked_domain <> '' and (email_domain = blocked_domain or right(email_domain, length(blocked_domain) + 1) = ('.' || blocked_domain)) then
        return jsonb_build_object('error', jsonb_build_object(
          'http_code', 403, 'message', 'Signups from this email domain are not allowed.'
        ));
      end if;
  end loop;

  invitation_token := nullif(trim(coalesce(event #>> '{user,user_metadata,acadbud_invitation_token}', '')), '');
  if invitation_token is null then
    if registration_mode <> 'open' then
      return jsonb_build_object('error', jsonb_build_object(
        'http_code', 403, 'message', 'AcadBud beta registration requires an invitation. Request access from AcadBud.'
      ));
    end if;
    return '{}'::jsonb;
  end if;

  if length(invitation_token) < 32 or length(invitation_token) > 256 then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'The AcadBud invitation is invalid or expired.'
    ));
  end if;
  invitation_hash := encode(extensions.digest(convert_to(invitation_token, 'UTF8'), 'sha256'), 'hex');
  perform 1 from public.onboarding_invitations i
    join public.cohorts c on c.id = i.cohort_id
    where i.token_hash = invitation_hash
      and lower(i.email) = incoming_email
      and i.used_at is null
      and i.revoked_at is null
      and i.expires_at > now()
      and (i.role <> 'faculty' or i.subject_id is not null);
  if not found then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'The AcadBud invitation is invalid, expired, revoked, or assigned to another email.'
    ));
  end if;

  return '{}'::jsonb;
end;
$$;

revoke all on function public.acadbud_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.acadbud_before_user_created(jsonb) to supabase_auth_admin;
