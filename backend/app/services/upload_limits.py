"""Persistent per-account upload budgets, shared across API workers.

These checks precede application reads/writes. The reverse proxy must also cap
request bodies: FastAPI parses multipart uploads before calling the handler.
"""
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits


def enforce_upload_limit(db, request, user_id: int, *, kind: str) -> None:
    budgets = {
        "image": (120, 600), "pdf": (10, 30),
        "question_csv": (30, 150), "question_csv_preview": (60, 300), "curriculum_csv": (30, 150),
        "curriculum_preview": (60, 300), "curriculum_apply": (20, 100),
    }
    hourly, daily = budgets[kind]
    enforce_rate_limits(db, request, action=f"upload_{kind}", rules=(
        RateLimitRule(scope="account-hour", limit=hourly, window_seconds=3600, identity=str(user_id)),
        RateLimitRule(scope="account-day", limit=daily, window_seconds=86400, identity=str(user_id)),
    ))
