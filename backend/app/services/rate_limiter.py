"""Persistent fixed-window rate limiting shared by public/auth endpoints.

Counter keys are one-way hashes, so email addresses and client IPs are never
stored verbatim. PostgreSQL/SQLite upserts make increments atomic across workers.
"""
from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass
from itertools import count

from fastapi import HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.core import config
from app.models import RateLimitBucket

_cleanup_counter = count(1)


@dataclass(frozen=True)
class RateLimitRule:
    scope: str
    limit: int
    window_seconds: int
    identity: str = ""


def client_ip(request: Request | None) -> str:
    if request is None:
        return "unknown"
    if config.TRUST_PROXY_HEADERS:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            candidate = forwarded.split(",", 1)[0].strip()
            if candidate and len(candidate) <= 64:
                return candidate
    return request.client.host if request.client and request.client.host else "unknown"


def enforce_rate_limits(
    db: Session,
    request: Request | None,
    *,
    action: str,
    rules: tuple[RateLimitRule, ...],
) -> None:
    """Increment configured counters and raise HTTP 429 once any is exceeded."""
    if not rules:
        return
    ip = client_ip(request)
    now = int(time.time())
    denied_retry_after = 1
    denied = False
    dialect = db.get_bind().dialect.name

    for rule in rules:
        window_seconds = max(1, int(rule.window_seconds))
        window_start = (now // window_seconds) * window_seconds
        subject = rule.identity.strip().lower() if rule.identity else ip
        key_material = f"acadbud-rate-limit-v1:{action}:{rule.scope}:{subject}"
        bucket_key = hashlib.sha256(key_material.encode("utf-8")).hexdigest()
        values = {"bucket_key": bucket_key, "window_start": window_start, "attempt_count": 1}
        if dialect == "postgresql":
            statement = pg_insert(RateLimitBucket).values(**values)
        elif dialect == "sqlite":
            statement = sqlite_insert(RateLimitBucket).values(**values)
        else:
            # The application supports SQLite locally and PostgreSQL in production.
            raise RuntimeError(f"Database-backed rate limiting is unsupported for {dialect}.")
        statement = statement.on_conflict_do_update(
            index_elements=[RateLimitBucket.bucket_key, RateLimitBucket.window_start],
            set_={"attempt_count": RateLimitBucket.attempt_count + 1},
        )
        db.execute(statement)
        attempts = db.scalar(select(RateLimitBucket.attempt_count).where(
            RateLimitBucket.bucket_key == bucket_key,
            RateLimitBucket.window_start == window_start,
        )) or 0
        if attempts > rule.limit:
            denied = True
            denied_retry_after = max(1, window_start + window_seconds - now)

    # Commit counters independently of the protected operation so failed actions
    # cannot roll back their own abuse-control accounting.
    db.commit()
    if next(_cleanup_counter) % 100 == 0:
        db.execute(delete(RateLimitBucket).where(RateLimitBucket.window_start < now - 86400))
        db.commit()
    if denied:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Please wait before trying again.",
            headers={"Retry-After": str(denied_retry_after)},
        )
