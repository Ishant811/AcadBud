from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CollegeSyllabusSelection(Base):
    """The syllabus version selected for a cohort; at most one can be active."""

    __tablename__ = "college_syllabus_selections"
    __table_args__ = (
        Index(
            "uq_active_syllabus_selection_per_cohort",
            "cohort_id",
            unique=True,
            sqlite_where=text("is_active = 1"),
            postgresql_where=text("is_active = true"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    cohort_id: Mapped[int] = mapped_column(ForeignKey("cohorts.id", ondelete="CASCADE"))
    syllabus_version_id: Mapped[int] = mapped_column(ForeignKey("syllabus_versions.id"))
    effective_from: Mapped[date | None] = mapped_column(Date, nullable=True)
    effective_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    selected_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
