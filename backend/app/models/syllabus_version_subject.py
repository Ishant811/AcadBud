from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SyllabusVersionSubject(Base):
    """Subject inclusion and order for a particular syllabus version."""

    __tablename__ = "syllabus_version_subjects"
    __table_args__ = (
        UniqueConstraint("syllabus_version_id", "semester", "subject_id", name="uq_version_subject_semester"),
        UniqueConstraint("syllabus_version_id", "semester", "position", name="uq_version_subject_semester_position"),
        CheckConstraint("semester BETWEEN 1 AND 12", name="ck_version_subject_semester"),
        CheckConstraint(
            "(choice_group IS NULL AND choice_option IS NULL) OR "
            "(choice_group IS NOT NULL AND choice_option IS NOT NULL)",
            name="ck_version_subject_choice_pair",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    syllabus_version_id: Mapped[int] = mapped_column(ForeignKey("syllabus_versions.id", ondelete="CASCADE"))
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    position: Mapped[int] = mapped_column(Integer)
    semester: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    credits: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    choice_group: Mapped[str | None] = mapped_column(String(60), nullable=True)
    choice_option: Mapped[str | None] = mapped_column(String(60), nullable=True)
    code_override: Mapped[str | None] = mapped_column(String(20), nullable=True)
    name_override: Mapped[str | None] = mapped_column(String(100), nullable=True)
    type_override: Mapped[str | None] = mapped_column(String(10), nullable=True)
