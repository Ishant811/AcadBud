from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


AssessmentStatus = Literal["draft", "published", "closed", "archived"]


class ClassroomAssessmentCreate(BaseModel):
    cohort_id: int = Field(gt=0)
    subject_id: int = Field(gt=0)
    title: str = Field(min_length=3, max_length=180)
    instructions: str | None = Field(default=None, max_length=5000)
    question_ids: list[int] = Field(min_length=1, max_length=100)
    duration_minutes: int | None = Field(default=None, ge=1, le=180)
    attempt_limit: int = Field(default=1, ge=1, le=5)
    available_from: datetime | None = None
    due_at: datetime | None = None
    publish_immediately: bool = False

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        return " ".join(value.split())

    @field_validator("instructions")
    @classmethod
    def normalize_instructions(cls, value: str | None) -> str | None:
        value = (value or "").strip()
        return value or None

    @field_validator("question_ids")
    @classmethod
    def unique_question_ids(cls, value: list[int]) -> list[int]:
        if any(not isinstance(item, int) or item <= 0 for item in value):
            raise ValueError("Question IDs must be positive integers")
        if len(set(value)) != len(value):
            raise ValueError("Question IDs must be unique")
        return value

    @model_validator(mode="after")
    def validate_dates(self):
        if self.available_from and self.due_at:
            available = self.available_from
            due = self.due_at
            available = available.replace(tzinfo=timezone.utc) if available.tzinfo is None else available.astimezone(timezone.utc)
            due = due.replace(tzinfo=timezone.utc) if due.tzinfo is None else due.astimezone(timezone.utc)
            if available >= due:
                raise ValueError("The due time must be after the availability time")
        return self


class ClassroomAssessmentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=180)
    instructions: str | None = Field(default=None, max_length=5000)
    question_ids: list[int] | None = Field(default=None, min_length=1, max_length=100)
    duration_minutes: int | None = Field(default=None, ge=1, le=180)
    attempt_limit: int | None = Field(default=None, ge=1, le=5)
    available_from: datetime | None = None
    due_at: datetime | None = None

    @field_validator("question_ids")
    @classmethod
    def unique_question_ids(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        if any(not isinstance(item, int) or item <= 0 for item in value) or len(set(value)) != len(value):
            raise ValueError("Question IDs must be unique positive integers")
        return value


class AssessmentAction(BaseModel):
    action: Literal["publish", "close", "reopen"]
