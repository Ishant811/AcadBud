from sqlalchemy import Boolean, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CollegeTopicOverride(Base):
    __tablename__ = "college_topic_overrides"
    __table_args__ = (UniqueConstraint("selection_id", "version_topic_id", name="uq_college_topic_override"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    selection_id: Mapped[int] = mapped_column(ForeignKey("college_syllabus_selections.id", ondelete="CASCADE"))
    version_topic_id: Mapped[int] = mapped_column(ForeignKey("syllabus_version_topics.id", ondelete="CASCADE"))
    name_override: Mapped[str | None] = mapped_column(String(150), nullable=True)
    position_override: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_excluded: Mapped[bool] = mapped_column(Boolean, default=False)
