from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CollegeUnitOverride(Base):
    __tablename__ = "college_unit_overrides"
    __table_args__ = (UniqueConstraint("selection_id", "version_unit_id", name="uq_college_unit_override"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    selection_id: Mapped[int] = mapped_column(ForeignKey("college_syllabus_selections.id", ondelete="CASCADE"))
    version_unit_id: Mapped[int] = mapped_column(ForeignKey("syllabus_version_units.id", ondelete="CASCADE"))
    title_override: Mapped[str | None] = mapped_column(String(100), nullable=True)
    position_override: Mapped[int | None] = mapped_column(Integer, nullable=True)
