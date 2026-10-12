from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SyllabusVersionUnit(Base):
    """Version-specific placement of a canonical unit under a subject entry."""

    __tablename__ = "syllabus_version_units"
    __table_args__ = (
        UniqueConstraint("version_subject_id", "unit_id", name="uq_version_unit"),
        UniqueConstraint("version_subject_id", "position", name="uq_version_unit_position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    version_subject_id: Mapped[int] = mapped_column(ForeignKey("syllabus_version_subjects.id", ondelete="CASCADE"))
    unit_id: Mapped[int] = mapped_column(ForeignKey("units.id"))
    position: Mapped[int] = mapped_column(Integer)
    title_override: Mapped[str | None] = mapped_column(String(100), nullable=True)
