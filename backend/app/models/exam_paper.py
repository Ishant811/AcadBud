from sqlalchemy import ForeignKey, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ExamPaper(Base):
    __tablename__ = "exam_papers"

    id: Mapped[int] = mapped_column(primary_key=True)
    identity: Mapped[str] = mapped_column(String(64), unique=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    issuer: Mapped[str] = mapped_column(String(100))
    title: Mapped[str] = mapped_column(String(160))
    subject_code: Mapped[str] = mapped_column(String(40))
    session: Mapped[str] = mapped_column(String(24))
    paper_code: Mapped[str] = mapped_column(String(80))
    exam_year: Mapped[int]
    total_parts: Mapped[int | None]
    exam_type: Mapped[str] = mapped_column(String(20))
    source_url: Mapped[str] = mapped_column(String(1000))
    revision: Mapped[int] = mapped_column(default=0)
    # Working copy lives outside student question queries, including quizzes and search.
    draft: Mapped[list | None] = mapped_column(JSON, nullable=True)


class ExamPaperEntry(Base):
    __tablename__ = "exam_paper_entries"
    __table_args__ = (UniqueConstraint("paper_id", "reference"), UniqueConstraint("paper_id", "question_id"))

    id: Mapped[int] = mapped_column(primary_key=True)
    paper_id: Mapped[int] = mapped_column(ForeignKey("exam_papers.id"), index=True)
    reference: Mapped[str] = mapped_column(String(10))
    printed_reference: Mapped[str] = mapped_column(String(10))
    marks: Mapped[int]
    position: Mapped[int]
    section: Mapped[str] = mapped_column(String(100))
    choice_group: Mapped[str] = mapped_column(String(100))
    translation: Mapped[str | None]
    image_description: Mapped[str | None]
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id"), index=True)
