from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.question import QuestionOptionPublic, QuestionType, _parse_legacy_json_list


class BookmarkCreate(BaseModel):
    question_id: int = Field(gt=0)


class BookmarkOut(BaseModel):
    id: int
    question_id: int
    topic_id: int | None = None
    subject_id: int | None = None
    created_at: datetime | None = None
    question_text: str
    question_no: str | None = None
    paper_code: str | None = None
    marks: int | None = None
    question_type: QuestionType = "descriptive"
    options: list[QuestionOptionPublic] | None = None
    matrix_data: list[list[str]] | None = None
    image_url: str | None = None
    exam_year: int
    exam_type: str
    category: str
    subject_name: str
    topic_name: str
    last_attempt_outcome: str | None = None
    last_attempted_at: datetime | None = None
    attempt_count: int = 0

    @field_validator("options", "matrix_data", mode="before")
    @classmethod
    def parse_legacy_structured_fields(cls, value):
        return _parse_legacy_json_list(value)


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
    subject_ids: list[int] | None = Field(default=None, max_length=100)

    @field_validator("subject_ids")
    @classmethod
    def normalize_subject_ids(cls, value):
        if value is None:
            return None
        normalized = list(dict.fromkeys(value))
        if any(subject_id <= 0 for subject_id in normalized):
            raise ValueError("Subject IDs must be positive")
        return normalized


class StudyPlanGenerateOut(BaseModel):
    created_count: int
    items: list[StudyPlanOut]
    note: str


class PracticeAttemptCreate(BaseModel):
    question_id: int = Field(gt=0)
    selected_option_keys: list[str] | None = Field(default=None, max_length=12)
    submitted_answer: str | None = Field(default=None, max_length=8000)

    @field_validator("selected_option_keys")
    @classmethod
    def normalize_selected_keys(cls, value):
        if value is None:
            return None
        normalized = []
        seen = set()
        for item in value:
            key = str(item or "").strip()
            if not key or len(key) > 24:
                raise ValueError("Option keys must be between 1 and 24 characters")
            folded = key.casefold()
            if folded in seen:
                raise ValueError("An option cannot be submitted more than once")
            seen.add(folded)
            normalized.append(key)
        return normalized or None

    @field_validator("submitted_answer")
    @classmethod
    def normalize_submitted_answer(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None

    @model_validator(mode="after")
    def require_one_attempt_shape(self):
        has_keys = bool(self.selected_option_keys)
        has_answer = bool(self.submitted_answer)
        if has_keys == has_answer:
            raise ValueError("Provide either selected option keys or one written answer")
        return self


class PracticeAttemptOut(BaseModel):
    id: int
    question_id: int
    topic_id: int | None = None
    subject_id: int | None = None
    subject_name: str
    topic_name: str
    question_text: str
    question_no: str | None = None
    paper_code: str | None = None
    exam_year: int
    exam_type: str
    marks: int
    question_type: str
    category: str
    selected_option_keys: list[str] | None = None
    submitted_answer: str | None = None
    outcome: Literal["correct", "incorrect", "needs_review", "unverified"]
    answer_was_verified: bool
    created_at: datetime
    attempt_count: int = 1


class PracticeAttemptListOut(BaseModel):
    items: list[PracticeAttemptOut]
    total: int
    limit: int
    offset: int


class PracticeDailyActivityOut(BaseModel):
    day: str
    count: int


class PracticeSubjectSummaryOut(BaseModel):
    subject_id: int
    subject_name: str
    attempts: int
    correct: int
    incorrect: int
    needs_review: int
    unverified: int
    accuracy_percent: int | None = None


class PracticeAttemptSummaryOut(BaseModel):
    status: Literal["available", "empty"]
    total_attempts: int
    attempts_last_30_days: int
    unique_questions: int
    correct: int
    incorrect: int
    needs_review: int
    unverified: int
    active_days: int
    last_attempt_at: datetime | None = None
    daily_activity: list[PracticeDailyActivityOut]
    subjects: list[PracticeSubjectSummaryOut]
