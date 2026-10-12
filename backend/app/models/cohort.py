from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Cohort(Base):
    """A stable intake group; semester progression lives in SemesterOffering."""

    __tablename__ = "cohorts"
    __table_args__ = (UniqueConstraint("college_id", "branch", "admission_year", name="uq_cohort_college_branch_intake"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    college_id: Mapped[int] = mapped_column(ForeignKey("colleges.id"))
    branch: Mapped[str] = mapped_column(String(50))
    admission_year: Mapped[int] = mapped_column(Integer)
    graduation_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
