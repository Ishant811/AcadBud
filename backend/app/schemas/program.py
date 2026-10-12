from pydantic import BaseModel, ConfigDict, Field


class ProgramOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    college: str
    branch: str
    year: int
    semester: int


class ProgramCreate(BaseModel):
    college: str = Field(min_length=1, max_length=100)
    branch: str = Field(min_length=1, max_length=50)
    year: int = Field(ge=1, le=5)
    semester: int = Field(ge=1, le=2)
