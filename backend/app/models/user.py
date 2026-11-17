from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    # Public display name collected during signup. This is never an authorization
    # source and remains nullable for existing/legacy accounts.
    full_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Legacy display field retained during migration. Authorization uses
    # ClassMembership, FacultyAssignment and PlatformAdmin records instead.
    role: Mapped[str] = mapped_column(String(10), default="student")
    # Nullable until legacy accounts are explicitly mapped to a college.
    college_id: Mapped[int | None] = mapped_column(ForeignKey("colleges.id", name="fk_users_college_id_colleges"), nullable=True)
    deactivated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
