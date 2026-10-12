from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class DeadlineStatus(Base):
    __tablename__ = "deadline_status"
    __table_args__ = (UniqueConstraint("deadline_id", "user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    deadline_id: Mapped[int] = mapped_column(ForeignKey("deadlines.id"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    done: Mapped[bool] = mapped_column(default=False)
