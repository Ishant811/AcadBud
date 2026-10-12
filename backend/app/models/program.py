from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Program(Base):
    __tablename__ = "programs"

    id: Mapped[int] = mapped_column(primary_key=True)
    college: Mapped[str] = mapped_column(String(100))
    branch: Mapped[str] = mapped_column(String(50))
    year: Mapped[int]
    semester: Mapped[int]