"""Cloudflare Turnstile Siteverify integration for public forms."""
import httpx
from fastapi import HTTPException, Request
from app.core import config

SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


def verify_turnstile(token: str | None, request: Request | None, *, expected_action: str) -> None:
    token = (token or "").strip()
    if not config.TURNSTILE_REQUIRED and not token:
        return
    if config.TURNSTILE_REQUIRED and not config.TURNSTILE_EXPECTED_HOSTNAMES:
        raise HTTPException(status_code=503, detail="Bot protection expected hostnames are not configured yet.")
    if not config.TURNSTILE_SECRET_KEY:
        # Fail closed when protection is required; don't silently bypass a bad deploy.
        raise HTTPException(status_code=503, detail="Bot protection is not configured yet. Please try again later.")
    if not token or len(token) > 2048:
        raise HTTPException(status_code=403, detail="Complete the bot-check before continuing.")
    payload = {"secret": config.TURNSTILE_SECRET_KEY, "response": token}
    if request and request.client and request.client.host:
        payload["remoteip"] = request.client.host
    try:
        response = httpx.post(SITEVERIFY_URL, data=payload, timeout=5.0)
        response.raise_for_status()
        result = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Bot protection could not be verified. Please retry.") from exc
    if not isinstance(result, dict) or not result.get("success"):
        raise HTTPException(status_code=403, detail="Bot check failed or expired. Please complete it again.")
    if result.get("action") != expected_action:
        raise HTTPException(status_code=403, detail="Bot-check action mismatch. Refresh and try again.")
    hostname = str(result.get("hostname", "")).lower().rstrip(".")
    if config.TURNSTILE_EXPECTED_HOSTNAMES and hostname not in config.TURNSTILE_EXPECTED_HOSTNAMES:
        raise HTTPException(status_code=403, detail="Bot-check origin could not be verified.")
