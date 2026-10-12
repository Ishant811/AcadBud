from pydantic import BaseModel, Field

class AITaskRequest(BaseModel):
    task: str = Field(pattern=r"^(explain|summarize|make_quiz)$")
    content: str = Field(min_length=1, max_length=12000)
    level: str = Field(default="beginner", max_length=40)

class AITaskResponse(BaseModel):
    task: str
    result: str | dict
    cached: bool
    model: str
