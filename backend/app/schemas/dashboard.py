from pydantic import BaseModel

from app.schemas.deadline import DeadlineOut


class SubjectProgressOut(BaseModel):
    subject_id: int
    code: str
    name: str
    type: str
    topics_total: int
    topics_done: int
    percent: int


class DashboardOut(BaseModel):
    overall_percent: int | None
    progress_available: bool = True
    subjects: list[SubjectProgressOut]
    next_deadlines: list[DeadlineOut]
