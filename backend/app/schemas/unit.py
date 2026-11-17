from pydantic import BaseModel, ConfigDict, Field

from app.schemas.topic import TopicOut


class UnitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    number: int
    title: str
    topics: list[TopicOut]
    catalogue: dict | None = None


class UnitCreate(BaseModel):
    number: int = Field(ge=1, le=500)
    title: str = Field(min_length=1, max_length=100)


class UnitUpdate(BaseModel):
    number: int | None = Field(default=None, ge=1, le=500)
    title: str | None = Field(default=None, min_length=1, max_length=100)
