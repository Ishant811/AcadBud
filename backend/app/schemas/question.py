import json
from typing import Any, Literal

from pydantic import (
    BaseModel, ConfigDict, Field, field_validator, model_validator
)

from app.core.constants import EXAM_TYPES, QUESTION_CATEGORIES, pattern_of
from app.services.images import IMAGE_NAME_PATTERN


QuestionType = Literal["descriptive", "single_choice", "multiple_choice", "numerical", "matrix"]


def _parse_legacy_json_list(value):
    """Normalize legacy JSON-encoded strings from database records."""
    if not isinstance(value, str):
        return value

    raw = value.strip()
    if raw.lower() == "null":
        return None

    try:
        return json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValueError("Expected a valid JSON array or null") from exc


class QuestionOption(BaseModel):
    key: str = Field(min_length=1, max_length=8)
    text: str = Field(min_length=1, max_length=5000)
    is_correct: bool = False


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    topic_id: int
    exam_year: int
    exam_type: str
    question_no: str
    paper_code: str | None = None
    question_text: str
    marks: int
    category: str
    college: str | None
    image: str | None
    image_url: str | None
    is_public: bool = False
    answer_verified: bool = False
    solution_verified: bool = False
    frequency_verified: bool = False
    question_type: QuestionType = "descriptive"
    options: list[QuestionOption] | None = None
    answer_text: str | None = None
    solution_text: str | None = None
    matrix_data: list[list[str]] | None = None
    content_blocks: list[dict[str, Any]] | None = None

    @field_validator('options', 'matrix_data', 'content_blocks', mode='before')
    @classmethod
    def parse_legacy_structured_fields(cls, value):
        return _parse_legacy_json_list(value)


class QuestionOptionPublic(BaseModel):
    key: str
    text: str


class QuestionPublicOut(BaseModel):
    """Student-facing question payload; never leaks answer keys or solutions."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    topic_id: int
    exam_year: int
    exam_type: str
    question_no: str
    paper_code: str | None = None
    question_text: str
    marks: int
    category: str
    college: str | None
    image: str | None
    image_url: str | None
    question_type: QuestionType = "descriptive"
    options: list[QuestionOptionPublic] | None = None
    matrix_data: list[list[str]] | None = None

    @field_validator('options', 'matrix_data', mode='before')
    @classmethod
    def parse_legacy_structured_fields(cls, value):
        return _parse_legacy_json_list(value)


def validate_structured_fields(question_type: str, options, matrix_data) -> None:
    if question_type not in {"descriptive", "single_choice", "multiple_choice", "numerical", "matrix"}:
        raise ValueError("Unsupported question type")
    if question_type in {"single_choice", "multiple_choice"}:
        if not options or len(options) < 2:
            raise ValueError("Choice questions need at least two options")
        keys = [str(option.get("key", "")).strip() for option in options]
        texts = [str(option.get("text", "")).strip() for option in options]
        if any(not key or not text for key, text in zip(keys, texts)):
            raise ValueError("Every option needs a key and text")
        if len(set(key.casefold() for key in keys)) != len(keys):
            raise ValueError("Option keys must be unique")
        correct_count = sum(bool(option.get("is_correct")) for option in options)
        if question_type == "single_choice" and correct_count != 1:
            raise ValueError("Single-choice questions need exactly one correct option")
        if question_type == "multiple_choice" and correct_count < 1:
            raise ValueError("Multiple-choice questions need at least one correct option")
    if question_type == "matrix":
        if not matrix_data or not matrix_data[0]:
            raise ValueError("Matrix questions need at least one row and one column")
        width = len(matrix_data[0])
        if any(len(row) != width for row in matrix_data):
            raise ValueError("Every matrix row must have the same number of cells")
        if any(not isinstance(cell, str) for row in matrix_data for cell in row):
            raise ValueError("Matrix cells must be text")


class QuestionCreate(BaseModel):
    topic_id: int
    exam_year: int = Field(ge=1990, le=2100)
    exam_type: str = Field(pattern=pattern_of(EXAM_TYPES))
    question_no: str = Field(min_length=1, max_length=10)
    paper_code: str | None = Field(default=None, max_length=80)
    question_text: str = Field(min_length=1, max_length=50000)
    marks: int = Field(ge=0, le=100)
    category: str = Field(default="pyq", pattern=pattern_of(QUESTION_CATEGORIES))
    college: str | None = Field(default=None, max_length=100)
    image: str | None = Field(default=None, pattern=IMAGE_NAME_PATTERN)
    is_public: bool = False
    question_type: QuestionType = "descriptive"
    options: list[QuestionOption] | None = None
    answer_text: str | None = Field(default=None, max_length=50000)
    solution_text: str | None = Field(default=None, max_length=50000)
    matrix_data: list[list[str]] | None = None
    content_blocks: list[dict[str, Any]] | None = None

    @model_validator(mode="after")
    def check_structured_content(self):
        try:
            validate_structured_fields(self.question_type, [o.model_dump() for o in self.options] if self.options else None, self.matrix_data)
        except ValueError as exc:
            raise ValueError(str(exc)) from exc
        return self


class QuestionUpdate(BaseModel):
    topic_id: int | None = None
    exam_year: int | None = Field(default=None, ge=1990, le=2100)
    exam_type: str | None = Field(default=None, pattern=pattern_of(EXAM_TYPES))
    question_no: str | None = Field(default=None, min_length=1, max_length=10)
    paper_code: str | None = Field(default=None, max_length=80)
    question_text: str | None = Field(default=None, min_length=1, max_length=50000)
    marks: int | None = Field(default=None, ge=0, le=100)
    category: str | None = Field(default=None, pattern=pattern_of(QUESTION_CATEGORIES))
    college: str | None = Field(default=None, max_length=100)
    image: str | None = Field(default=None, pattern=IMAGE_NAME_PATTERN)
    is_public: bool | None = None
    question_type: QuestionType | None = None
    options: list[QuestionOption] | None = None
    answer_text: str | None = Field(default=None, max_length=50000)
    solution_text: str | None = Field(default=None, max_length=50000)
    matrix_data: list[list[str]] | None = None
    content_blocks: list[dict[str, Any]] | None = None


class ImageOut(BaseModel):
    filename: str
    url: str


class QuestionVerificationUpdate(BaseModel):
    answer_verified: bool
    solution_verified: bool


class QuestionAnswerRevealOut(BaseModel):
    question_id: int
    answer_text: str | None = None
    solution_text: str | None = None
    correct_option_keys: list[str] = Field(default_factory=list)
    answer_verified: bool
    solution_verified: bool


class QuestionFrequencyVerificationUpdate(BaseModel):
    frequency_verified: bool
