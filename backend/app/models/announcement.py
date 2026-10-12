from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Announcement(Base):
    __tablename__ = "announcements"
    __table_args__ = (
        CheckConstraint("audience_scope IN ('college', 'cohort')", name="ck_announcement_audience_scope"),
        CheckConstraint("status IN ('draft', 'published', 'withdrawn')", name="ck_announcement_status"),
        CheckConstraint(
            "(audience_scope = 'college' AND cohort_id IS NULL) OR "
            "(audience_scope = 'cohort' AND cohort_id IS NOT NULL)",
            name="ck_announcement_audience_target",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    college_id: Mapped[int] = mapped_column(ForeignKey("colleges.id"))
    cohort_id: Mapped[int | None] = mapped_column(ForeignKey("cohorts.id"), nullable=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    audience_scope: Mapped[str] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(String(180))
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="draft")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
