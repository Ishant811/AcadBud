from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SyllabusVersionTopic(Base):
    """Version-specific placement of a canonical topic within a unit entry."""

    __tablename__ = "syllabus_version_topics"
    __table_args__ = (
        UniqueConstraint("version_unit_id", "topic_id", name="uq_version_topic"),
        UniqueConstraint("version_unit_id", "position", name="uq_version_topic_position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    version_unit_id: Mapped[int] = mapped_column(ForeignKey("syllabus_version_units.id", ondelete="CASCADE"))
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id"))
    position: Mapped[int] = mapped_column(Integer)
    name_override: Mapped[str | None] = mapped_column(String(150), nullable=True)
