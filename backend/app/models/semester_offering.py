from sqlalchemy import Boolean, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SemesterOffering(Base):
    """A semester offered to a cohort during a particular academic year."""

    __tablename__ = "semester_offerings"
    __table_args__ = (UniqueConstraint("cohort_id", "semester", "academic_year", name="uq_cohort_semester_academic_year"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    cohort_id: Mapped[int] = mapped_column(ForeignKey("cohorts.id"))
    semester: Mapped[int] = mapped_column(Integer)
    academic_year: Mapped[str] = mapped_column(String(9))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
