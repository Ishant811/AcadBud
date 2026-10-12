from pydantic import BaseModel, ConfigDict

from app.schemas.topic import TopicOut


class UnitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    number: int
    title: str
    topics: list[TopicOut]