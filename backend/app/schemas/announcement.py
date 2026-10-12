from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AnnouncementCreate(BaseModel):
    college_id: int | None = None  # required for platform admins without a college
    cohort_id: int | None = None
    audience_scope: Literal["college", "cohort"] = "cohort"
    title: str = Field(min_length=1, max_length=180)
    body: str = Field(min_length=1, max_length=20000)

    @model_validator(mode="after")
    def target_matches_scope(self):
        if self.audience_scope == "college" and self.cohort_id is not None:
            raise ValueError("College-wide announcements cannot specify cohort_id")
        if self.audience_scope == "cohort" and self.cohort_id is None:
            raise ValueError("Cohort announcements require cohort_id")
        return self


class AnnouncementUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=180)
    body: str | None = Field(default=None, min_length=1, max_length=20000)


class AnnouncementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    college_id: int
    cohort_id: int | None
    author_id: int
    audience_scope: str
    title: str
    body: str
    status: str
    created_at: datetime
    published_at: datetime | None
