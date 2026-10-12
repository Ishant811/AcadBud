from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Deadline(Base):
    __tablename__ = "deadlines"
    __table_args__ = (
        CheckConstraint(
            "publication_status IN ('draft', 'pending_approval', 'published', 'rejected', 'withdrawn', 'legacy')",
            name="ck_deadline_publication_status",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    subject_id: Mapped[int | None] = mapped_column(ForeignKey("subjects.id"), nullable=True)
    due_date: Mapped[date] = mapped_column(Date)
    source: Mapped[str] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    college_id: Mapped[int | None] = mapped_column(ForeignKey("colleges.id", name="fk_deadlines_college_id_colleges"), nullable=True)
    cohort_id: Mapped[int | None] = mapped_column(ForeignKey("cohorts.id", name="fk_deadlines_cohort_id_cohorts"), nullable=True)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", name="fk_deadlines_created_by_id_users"), nullable=True)
    publication_status: Mapped[str] = mapped_column(String(24), default="draft")
    approved_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", name="fk_deadlines_approved_by_id_users"), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
