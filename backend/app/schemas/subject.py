from pydantic import BaseModel, ConfigDict, Field

from app.core.constants import SUBJECT_TYPES, pattern_of
from app.schemas.unit import UnitOut


class SubjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    program_id: int
    code: str
    name: str
    type: str


class SubjectCreate(BaseModel):
    program_id: int
    code: str = Field(min_length=1, max_length=20)
    name: str = Field(min_length=1, max_length=100)
    type: str = Field(pattern=pattern_of(SUBJECT_TYPES))


class SubjectSyllabusOut(SubjectOut):
    units: list[UnitOut]


class SubjectUpdate(BaseModel):
    program_id: int | None = Field(default=None, gt=0)
    code: str | None = Field(default=None, min_length=1, max_length=20)
    name: str | None = Field(default=None, min_length=1, max_length=100)
    type: str | None = Field(default=None, pattern=pattern_of(SUBJECT_TYPES))
