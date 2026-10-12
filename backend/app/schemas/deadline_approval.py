from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, Field


class DeadlineProposalCreate(BaseModel):
    cohort_id: int = Field(gt=0)
    type: str = Field(pattern=r"^(assignment|exam)$")
    title: str = Field(min_length=1, max_length=200)
    subject_id: int | None = None
    due_date: date
    notes: str | None = Field(default=None, max_length=5000)


class ClassDeadlineCreate(BaseModel):
    cohort_id: int = Field(gt=0)
    type: str = Field(pattern=r"^(assignment|exam)$")
    title: str = Field(min_length=1, max_length=200)
    subject_id: int | None = None
    due_date: date
    notes: str | None = Field(default=None, max_length=5000)


class DeadlineDecision(BaseModel):
    decision: str = Field(pattern=r"^(approved|rejected)$")
    note: str | None = Field(default=None, max_length=2000)


class DeadlineProposalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    type: str
    title: str
    subject_id: int | None
    due_date: date
    notes: str | None
    cohort_id: int | None
    college_id: int | None
    created_by_id: int | None
    publication_status: str
    approved_by_id: int | None
    approved_at: datetime | None


class ClassDeadlineOut(DeadlineProposalOut):
    done: bool = False
