from datetime import date
from pydantic import BaseModel, ConfigDict, Field, model_validator, field_validator


class SyllabusVersionCreate(BaseModel):
    code: str = Field(min_length=2, max_length=60, pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
    title: str = Field(min_length=2, max_length=180)
    academic_year: str = Field(pattern=r"^\d{4}-\d{4}$", min_length=9, max_length=9)
    source: str | None = Field(default=None, max_length=255)
    is_public: bool = False


class SyllabusVersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    title: str
    academic_year: str
    source: str | None
    status: str
    is_public: bool = False


class SyllabusVisibilityUpdate(BaseModel):
    is_public: bool


class VersionSubjectCreate(BaseModel):
    subject_id: int = Field(gt=0)
    position: int = Field(ge=1, le=500)
    semester: int = Field(default=1, ge=1, le=12)
    credits: int = Field(default=0, ge=0, le=30)
    choice_group: str | None = Field(default=None, max_length=60, pattern=r"^[a-z0-9_]+$")
    choice_option: str | None = Field(default=None, max_length=60, pattern=r"^[a-z0-9_]+$")
    code_override: str | None = Field(default=None, max_length=20)
    name_override: str | None = Field(default=None, max_length=100)
    type_override: str | None = Field(default=None, pattern=r"^(theory|lab)$")

    @model_validator(mode="after")
    def validate_choice_identity(self):
        if bool(self.choice_group) != bool(self.choice_option):
            raise ValueError("choice_group and choice_option must be provided together")
        return self


class VersionUnitCreate(BaseModel):
    unit_id: int = Field(gt=0)
    position: int = Field(ge=1, le=500)
    title_override: str | None = Field(default=None, max_length=100)


class VersionTopicCreate(BaseModel):
    topic_id: int = Field(gt=0)
    position: int = Field(ge=1, le=1000)
    name_override: str | None = Field(default=None, max_length=150)


class SyllabusSelectionCreate(BaseModel):
    syllabus_version_id: int = Field(gt=0)
    effective_from: date | None = None


class SubjectOverrideUpdate(BaseModel):
    code_override: str | None = Field(default=None, max_length=20)
    name_override: str | None = Field(default=None, max_length=100)
    type_override: str | None = Field(default=None, pattern=r"^(theory|lab)$")


class UnitOverrideUpdate(BaseModel):
    title_override: str | None = Field(default=None, max_length=100)
    position_override: int | None = Field(default=None, ge=1, le=500)


class TopicOverrideUpdate(BaseModel):
    name_override: str | None = Field(default=None, max_length=150)
    position_override: int | None = Field(default=None, ge=1, le=1000)
    is_excluded: bool | None = None


class CurriculumPackageReview(BaseModel):
    acknowledged_issue_ids: list[str] = Field(max_length=100)
    notes: str = Field(min_length=10, max_length=2000)

    @field_validator("notes")
    @classmethod
    def meaningful_notes(cls, value):
        value = value.strip()
        if len(value) < 10:
            raise ValueError("Add at least 10 characters explaining the source review")
        return value
