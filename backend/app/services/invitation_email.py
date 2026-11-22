"""Bounded, post-commit invitation delivery without storing raw bearer tokens.

One transport attempt per issuance. A timeout never retries automatically because
the provider may already have accepted the message. Manual token sharing remains
available independently of email delivery. No provider bodies or exceptions log.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import hmac
from html import escape
from typing import Literal
from uuid import NAMESPACE_URL, uuid5

import httpx

from app.core import config
from app.models import OnboardingInvitation
from app.services.auth_identity import UPGRADE_INVITATION_PREFIX


@dataclass(frozen=True)
class InvitationDelivery:
    status: Literal["disabled", "accepted", "unconfirmed", "skipped"]
    note: str


def deliver_invitation_email(invitation: OnboardingInvitation, token: str) -> InvitationDelivery:
    """Call only after the invitation transaction commits; never raise mail errors."""
    if not config.INVITATION_EMAIL_ENABLED:
        return InvitationDelivery("disabled", "Email delivery is disabled. Copy the token to share the invitation manually.")
    try:
        expires = invitation.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if (invitation.used_at is not None or invitation.revoked_at is not None
                or expires <= datetime.now(timezone.utc)
                or not hmac.compare_digest(hashlib.sha256(token.encode()).hexdigest(), invitation.token_hash)):
            return InvitationDelivery("skipped", "This invitation is no longer eligible for email delivery.")
        upgrade = token.startswith(UPGRADE_INVITATION_PREFIX)
        subject = "Upgrade your AcadBud sign-in" if upgrade else "Your AcadBud invitation"
        instructions = (
            "Use the invitation signup option with your existing AcadBud email. "
            "After email verification, confirm your previous AcadBud password to link your existing account. "
            "Your profile, roles and class access stay unchanged."
            if upgrade else
            "Open AcadBud, choose the invitation signup option and create an account using the invited email address. "
            "Enter the invitation token below and verify your email to continue."
        )
        expiry = expires.astimezone(timezone.utc).strftime("%d %B %Y at %H:%M UTC")
        text = (f"{subject}\n\n{instructions}\n\nInvited email: {invitation.email}\n"
                f"Invitation token:\n{token}\n\nExpires: {expiry}\n"
                f"Open AcadBud: {config.EMAIL_SITE_URL}\n\n"
                "Keep this token private. If you were not expecting this invitation, you can ignore this email.")
        html = ("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head>"
                "<body style=\"margin:0;padding:24px;background:#f1f3f7;color:#202737;font-family:Arial,Helvetica,sans-serif\">"
                "<main style=\"max-width:560px;margin:auto;padding:28px;background:#fff;border:1px solid #d5dbe7;border-radius:12px\">"
                "<p style=\"color:#3d52c7;font-size:24px;font-weight:bold\">AcadBud</p>"
                f"<h1 style=\"font-size:24px\">{escape(subject)}</h1>"
                f"<p style=\"line-height:1.6\">{escape(instructions)}</p>"
                f"<p>Invited email: {escape(invitation.email)}</p>"
                "<p>Invitation token:</p>"
                f"<p style=\"padding:16px;background:#eef1ff;overflow-wrap:anywhere;word-break:break-all\"><code>{escape(token)}</code></p>"
                f"<p>Expires: {escape(expiry)}</p>"
                f"<p><a href=\"{escape(config.EMAIL_SITE_URL, quote=True)}\" style=\"color:#3045ae\">Open AcadBud</a></p>"
                "<p style=\"font-size:14px;line-height:1.6;color:#596477\">Keep this token private. "
                "If you were not expecting this invitation, you can ignore this email.</p></main></body></html>")
        key = str(uuid5(NAMESPACE_URL, f"acadbud-invitation:{invitation.id}:{invitation.token_hash}"))
        response = httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={"api-key": config.BREVO_API_KEY, "Accept": "application/json"},
            json={"sender": {"name": config.EMAIL_FROM_NAME, "email": config.EMAIL_FROM_ADDRESS},
                  "to": [{"email": invitation.email}], "subject": subject,
                  "textContent": text, "htmlContent": html, "headers": {"idempotencyKey": key}},
            timeout=5.0, follow_redirects=False,
        )
        if response.status_code == 201:
            message_id = response.json().get("messageId")
            if isinstance(message_id, str) and message_id.strip():
                return InvitationDelivery("accepted", "Invitation email accepted for delivery. Keep the token as a backup.")
    except Exception:
        # Exception strings and response bodies may contain credentials or the bearer.
        pass
    return InvitationDelivery("unconfirmed", "Invitation saved, but email delivery could not be confirmed. Copy the token to share it manually.")
