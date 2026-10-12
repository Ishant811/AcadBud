from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class LegacyProgramMapping(Base):
    """Auditable crosswalk for old mixed program records that need review."""

    __tablename__ = "legacy_program_mappings"

    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"), primary_key=True)
    legacy_college_label: Mapped[str] = mapped_column(String(100))
    legacy_branch: Mapped[str] = mapped_column(String(50))
    legacy_year: Mapped[int] = mapped_column(Integer)
    legacy_semester: Mapped[int] = mapped_column(Integer)
    target_college_id: Mapped[int | None] = mapped_column(ForeignKey("colleges.id"), nullable=True)
    target_cohort_id: Mapped[int | None] = mapped_column(ForeignKey("cohorts.id"), nullable=True)
    target_semester_offering_id: Mapped[int | None] = mapped_column(ForeignKey("semester_offerings.id"), nullable=True)
    review_status: Mapped[str] = mapped_column(String(24), default="needs_review")
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
