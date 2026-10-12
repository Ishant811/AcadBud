from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SyllabusVersionSubject(Base):
    """Subject inclusion and order for a particular syllabus version."""

    __tablename__ = "syllabus_version_subjects"
    __table_args__ = (
        UniqueConstraint("syllabus_version_id", "subject_id", name="uq_version_subject"),
        UniqueConstraint("syllabus_version_id", "position", name="uq_version_subject_position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    syllabus_version_id: Mapped[int] = mapped_column(ForeignKey("syllabus_versions.id", ondelete="CASCADE"))
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    position: Mapped[int] = mapped_column(Integer)
    code_override: Mapped[str | None] = mapped_column(String(20), nullable=True)
    name_override: Mapped[str | None] = mapped_column(String(100), nullable=True)
    type_override: Mapped[str | None] = mapped_column(String(10), nullable=True)
