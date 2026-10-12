from typing import Literal
from pydantic import BaseModel, Field, model_validator
from app.core.constants import EXAM_TYPES, QUESTION_CATEGORIES, pattern_of


class PDFQuestionDecision(BaseModel):
    candidate_index: int = Field(ge=0)
    accepted: bool
    topic_id: int | None = Field(default=None, gt=0)
    exam_year: int | None = Field(default=None, ge=1990, le=2100)
    exam_type: str | None = Field(default=None, pattern=pattern_of(EXAM_TYPES))
    question_no: str | None = Field(default=None, min_length=1, max_length=10)
    question_text: str | None = Field(default=None, min_length=1, max_length=20000)
    marks: int | None = Field(default=None, ge=0, le=100)
    category: str = Field(default="pyq", pattern=pattern_of(QUESTION_CATEGORIES))
    college: str | None = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def accepted_requires_final_fields(self):
        if self.accepted:
            missing = [key for key in ("topic_id", "exam_year", "exam_type", "question_no", "question_text", "marks") if getattr(self, key) is None]
            if missing:
                raise ValueError("Accepted candidates require reviewed values for: " + ", ".join(missing))
            if self.category == "practice" and not (self.college or "").strip():
                raise ValueError("Practice questions require a college")
            if self.category == "pyq" and self.college:
                raise ValueError("Official PYQs cannot be assigned a college")
        return self


class PDFReviewIn(BaseModel):
    decisions: list[PDFQuestionDecision] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def unique_indices(self):
        indices = [item.candidate_index for item in self.decisions]
        if len(indices) != len(set(indices)):
            raise ValueError("Each candidate_index may appear only once")
        return self
