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
    papers_with_topic: int  # in how many official papers the topic appeared
    question_count: int  # how many questions it had in the window
    years_with_topic: int  # in how many different years
    total_marks: int
    weightage: float  # this topic's share of all PYQ marks in the window, in percent


class PyqFrequencyOut(BaseModel):
    window_start: int | None  # first year counted (None when there are no papers)
    window_end: int | None  # newest year we have papers for
    total_papers: int  # official papers counted, e.g. the "4" in "3 of 4 papers"
    papers: list[PaperOut]
    topics: list[TopicFrequencyOut]  # most frequent first
