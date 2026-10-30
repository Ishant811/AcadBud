from sqlalchemy import Boolean, ForeignKey, JSON, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.core.config import get_image_url


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id"))
    created_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    exam_year: Mapped[int]
    exam_type: Mapped[str] = mapped_column(String(20))
    question_no: Mapped[str] = mapped_column(String(10))
    paper_code: Mapped[str | None] = mapped_column(String(80), nullable=True)
    question_text: Mapped[str] = mapped_column(Text)
    marks: Mapped[int]
    # Structured authoring data for MCQs, matrix questions and rich content.
    question_type: Mapped[str] = mapped_column(String(24), default="descriptive", server_default="descriptive", nullable=False)
    options: Mapped[list | None] = mapped_column(JSON, nullable=True)
    answer_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    solution_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    matrix_data: Mapped[list | None] = mapped_column(JSON, nullable=True)
    content_blocks: Mapped[list | None] = mapped_column(JSON, nullable=True)
    # Explicit publication flag; public access also requires a public published syllabus containing the topic.
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    answer_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    solution_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    # Explicit positive-evidence attestation for frequency aggregation; never inferred from presence alone.
    frequency_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    # "pyq" = official university paper (counts for frequency), "practice" = college paper
    category: Mapped[str] = mapped_column(String(10), default="pyq")
    # Only used for practice questions: which college the paper came from
    college: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # File name of an attached picture (a diagram, a circuit...), saved in backend/uploads/
    image: Mapped[str | None] = mapped_column(String(64), nullable=True)

    @property
    def image_url(self) -> str | None:
        """Where the browser can load this image from."""
        return get_image_url(self.image)
