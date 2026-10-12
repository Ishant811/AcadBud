from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, Field


class BookmarkCreate(BaseModel):
    question_id: int = Field(gt=0)


class BookmarkOut(BaseModel):
    id: int
    question_id: int
    created_at: datetime | None = None
    question_text: str
    exam_year: int
    exam_type: str
    category: str
    subject_name: str
    topic_name: str


class StudyPlanCreate(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    scheduled_for: date
    topic_id: int | None = Field(default=None, gt=0)
    status: str = Field(default="planned", pattern=r"^(planned|completed|skipped)$")
    priority: int = Field(default=2, ge=1, le=3)
    notes: str | None = Field(default=None, max_length=5000)


class StudyPlanUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=180)
    scheduled_for: date | None = None
    topic_id: int | None = Field(default=None, gt=0)
    status: str | None = Field(default=None, pattern=r"^(planned|completed|skipped)$")
    priority: int | None = Field(default=None, ge=1, le=3)
    notes: str | None = Field(default=None, max_length=5000)


class StudyPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    topic_id: int | None
    title: str
    scheduled_for: date
    status: str
    priority: int
    notes: str | None
    created_at: datetime | None = None
    completed_at: datetime | None = None


class StudyPlanGenerate(BaseModel):
    start_date: date
    end_date: date
    items_per_day: int = Field(default=2, ge=1, le=6)


class StudyPlanGenerateOut(BaseModel):
    created_count: int
    items: list[StudyPlanOut]
    note: str
