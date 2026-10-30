from typing import Literal
from pydantic import BaseModel, Field


class RevisionReview(BaseModel):
    rating: Literal["again", "hard", "good", "easy"]
    # Keep user confirmation short and optional; this is a self-rating, not an
    # externally validated answer key or an academic grade.
    note: str | None = Field(default=None, max_length=400)
