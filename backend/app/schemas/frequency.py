from pydantic import BaseModel


class PaperOut(BaseModel):
    """One official paper, for example 2024 end-sem."""

    exam_year: int
    exam_type: str
    paper_code: str | None = None


class TopicFrequencyOut(BaseModel):
    topic_id: int
    code: str
    name: str
    frequency_available: bool
    papers_with_topic: int | None  # verified positive appearances only; no X-of-Y claim without complete-paper coverage
    question_count: int | None
    years_with_topic: int | None
    total_marks: int | None
    weightage: float | None


class PyqFrequencyOut(BaseModel):
    window_start: int | None  # first year counted (None when there are no papers)
    window_end: int | None  # newest year among verified mappings
    frequency_available: bool
    total_papers: int | None  # distinct verified paper identities with at least one mapped question; not a completeness denominator
    papers: list[PaperOut]
    topics: list[TopicFrequencyOut]  # most frequent first
