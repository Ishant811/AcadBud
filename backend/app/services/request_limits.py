"""Aggregate abuse counters; never record student activity or request bodies."""
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits

MUTATION_HOURLY_LIMIT = 1800
MUTATION_DAILY_LIMIT = 12000
BACKUP_HOURLY_LIMIT = 10
BACKUP_DAILY_LIMIT = 50


def enforce_authenticated_request_limit(db, request, user_id):
    if request is None or request.method not in {"POST", "PUT", "PATCH", "DELETE"}:
        return
    # Account recovery/revocation must remain usable even after quota exhaustion.
    # Password changes already have their own stricter account limit.
    if request.url.path == "/me/security" or request.url.path.startswith("/me/security/"):
        return
    enforce_rate_limits(db, request, action="authenticated_write", rules=(
        RateLimitRule(scope="account_hour", limit=MUTATION_HOURLY_LIMIT, window_seconds=3600, identity=str(user_id)),
        RateLimitRule(scope="account_day", limit=MUTATION_DAILY_LIMIT, window_seconds=86400, identity=str(user_id)),
    ))


def enforce_backup_limit(db, request, user_id):
    if request is None:
        return
    enforce_rate_limits(db, request, action="study_backup", rules=(
        RateLimitRule(scope="account_hour", limit=BACKUP_HOURLY_LIMIT, window_seconds=3600, identity=str(user_id)),
        RateLimitRule(scope="account_day", limit=BACKUP_DAILY_LIMIT, window_seconds=86400, identity=str(user_id)),
    ))
