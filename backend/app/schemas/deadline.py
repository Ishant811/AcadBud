from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.core.constants import DEADLINE_TYPES, pattern_of

TYPE_PATTERN = pattern_of(DEADLINE_TYPES)


class DeadlineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    title: str
    subject_id: int | None
    due_date: date
    source: str
    notes: str | None
    owner_id: int | None  # None = shared with everyone
    done: bool = False  # this user's own tick


class DeadlineCreate(BaseModel):
    type: str = Field(pattern=TYPE_PATTERN)
    title: str = Field(min_length=1, max_length=200)
    subject_id: int | None = None
    due_date: date
    notes: str | None = None
    shared: bool = False  # True = visible to everyone (admins only)


class DeadlineUpdate(BaseModel):
    type: str | None = Field(default=None, pattern=TYPE_PATTERN)
    title: str | None = Field(default=None, min_length=1, max_length=200)
    subject_id: int | None = None
    due_date: date | None = None
    notes: str | None = None


class DeadlineDone(BaseModel):
    done: bool
