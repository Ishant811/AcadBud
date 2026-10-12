"""Persistent fixed-window counters for public endpoints and auth throttling."""
from sqlalchemy import Index, Integer, PrimaryKeyConstraint, String, text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class RateLimitBucket(Base):
    __tablename__ = "rate_limit_buckets"
    __table_args__ = (
        PrimaryKeyConstraint("bucket_key", "window_start", name="pk_rate_limit_buckets"),
        Index("ix_rate_limit_buckets_window_start", "window_start"),
    )

    # Only a one-way key hash is stored; raw email/IP identifiers are not persisted.
    bucket_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_start: Mapped[int] = mapped_column(Integer, primary_key=True)
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
