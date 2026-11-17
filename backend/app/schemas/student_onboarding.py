from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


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


class StudentSubjectEnrollmentUpdate(BaseModel):
    semester_offering_id: int = Field(gt=0)
    version_subject_ids: list[int] = Field(min_length=1, max_length=100)

    @field_validator("version_subject_ids")
    @classmethod
    def validate_unique_subject_ids(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("Duplicate subject selections are not allowed")
        return value
