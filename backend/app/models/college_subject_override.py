from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CollegeSubjectOverride(Base):
    __tablename__ = "college_subject_overrides"
    __table_args__ = (UniqueConstraint("selection_id", "version_subject_id", name="uq_college_subject_override"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    selection_id: Mapped[int] = mapped_column(ForeignKey("college_syllabus_selections.id", ondelete="CASCADE"))
    version_subject_id: Mapped[int] = mapped_column(ForeignKey("syllabus_version_subjects.id", ondelete="CASCADE"))
    code_override: Mapped[str | None] = mapped_column(String(20), nullable=True)
    name_override: Mapped[str | None] = mapped_column(String(100), nullable=True)
    type_override: Mapped[str | None] = mapped_column(String(10), nullable=True)
