"""An immutable source package backing a versioned curriculum import."""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, JSON, LargeBinary, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CurriculumPackage(Base):
    __tablename__ = "curriculum_packages"

    id: Mapped[int] = mapped_column(primary_key=True)
    syllabus_version_id: Mapped[int] = mapped_column(ForeignKey("syllabus_versions.id", ondelete="CASCADE"), unique=True)
    imported_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    filename: Mapped[str] = mapped_column(String(180))
    sha256: Mapped[str] = mapped_column(String(64), index=True)
    archive: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    tables: Mapped[dict] = mapped_column(JSON, deferred=True)
    mappings: Mapped[dict] = mapped_column(JSON, deferred=True)
    report: Mapped[dict] = mapped_column(JSON)
    reviewed_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
