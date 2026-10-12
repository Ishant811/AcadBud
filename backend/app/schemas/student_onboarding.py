from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StudentStudyProfileIn(BaseModel):
    university_id: int | None = Field(default=None, gt=0)
    college_id: int | None = Field(default=None, gt=0)
    cohort_id: int | None = Field(default=None, gt=0)
    semester: int | None = Field(default=None, ge=1, le=12)
    setup_complete: bool = False


class StudentStudyProfileOut(BaseModel):
    university_id: int | None
    university_name: str | None
    college_id: int | None
    college_name: str | None
    cohort_id: int | None
    branch: str | None
    admission_year: int | None
    semester: int | None
    access_request_status: str | None
    setup_complete: bool


class CohortAccessDecisionIn(BaseModel):
    decision: Literal["approved", "rejected"]
    note: str | None = Field(default=None, max_length=500)


class CohortAccessRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    cohort_id: int
    status: str
    created_at: datetime
    reviewed_at: datetime | None
    reviewed_by_user_id: int | None
    review_note: str | None
