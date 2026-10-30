from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

QuizMode = Literal["quick", "timed", "topic", "mixed", "saved"]


class QuizCreate(BaseModel):
    subject_id: int | None = Field(default=None, gt=0)
    topic_id: int | None = Field(default=None, gt=0)
    question_ids: list[int] | None = Field(default=None, min_length=1, max_length=100)
    question_count: int = Field(default=10, ge=1, le=100)
    duration_minutes: int | None = Field(default=None, ge=1, le=180)
    mode: QuizMode = "mixed"
    category: Literal["pyq", "practice"] | None = None
    search: str | None = Field(default=None, max_length=200)
    exam_year: int | None = Field(default=None, ge=1900, le=2200)
    title: str | None = Field(default=None, max_length=140)

    @field_validator("question_ids")
    @classmethod
    def unique_question_ids(cls, value):
        if value is None:
            return None
        if any(not isinstance(item, int) or item <= 0 for item in value):
            raise ValueError("Question IDs must be positive integers")
        if len(set(value)) != len(value):
            raise ValueError("Question IDs must be unique")
        return value

    @model_validator(mode="after")
    def validate_scope(self):
        if self.mode == "topic" and self.topic_id is None:
            raise ValueError("Choose a syllabus topic for a topic quiz")
        if self.mode == "saved" and not self.question_ids:
            raise ValueError("Choose saved question IDs for a saved-question quiz")
        if self.topic_id is not None and self.subject_id is not None:
            # The endpoint also confirms this relationship against the database.
            pass
        if self.question_ids and self.mode != "saved":
            # A curated question collection is treated as a saved/explicit set, not mixed search.
            self.mode = "saved"
        return self


class QuizAnswerUpdate(BaseModel):
    selected_option_keys: list[str] | None = Field(default=None, max_length=12)
    submitted_answer: str | None = Field(default=None, max_length=8000)
    marked_for_review: bool = False

    @field_validator("selected_option_keys")
    @classmethod
    def normalize_keys(cls, value):
        if value is None:
            return None
        keys = []
        seen = set()
        for raw in value:
            key = str(raw or "").strip()
            if not key or len(key) > 24:
                raise ValueError("Option keys must be between 1 and 24 characters")
            if key.casefold() in seen:
                raise ValueError("An option cannot be selected more than once")
            seen.add(key.casefold())
            keys.append(key)
        return keys or None

    @field_validator("submitted_answer")
    @classmethod
    def normalize_answer(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None
