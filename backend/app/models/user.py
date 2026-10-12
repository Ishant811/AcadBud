from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Legacy display field retained during migration. Authorization uses
    # ClassMembership, FacultyAssignment and PlatformAdmin records instead.
    role: Mapped[str] = mapped_column(String(10), default="student")
    # Nullable until legacy accounts are explicitly mapped to a college.
    college_id: Mapped[int | None] = mapped_column(ForeignKey("colleges.id", name="fk_users_college_id_colleges"), nullable=True)
