"""PYQ frequency: how often each topic appears in the official university papers.

Only questions with category "pyq" are counted. Practice papers from colleges
are ignored here on purpose.

A "paper" is one exam: exam year, exam type and optional paper/set code. The
code distinguishes multiple official sets in the same year/type; legacy records
without a code remain grouped together by year and exam type. "Last y years" is counted back from the newest year we have papers for, not from
today's date, so the numbers stay true however many papers the team has collected.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Question, Topic, Unit


def calculate_pyq_frequency(db: Session, subject_id: int, years: int = 5) -> dict:
    # Every topic of the subject, in syllabus order
    topics = db.execute(
        select(Topic.id, Topic.code, Topic.name)
        .select_from(Topic)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(Unit.subject_id == subject_id)
        .order_by(Unit.number, Topic.id)
    ).all()

    # Every official question of the subject
    questions = db.execute(
        select(
            Question.topic_id,
            Question.exam_year,
            Question.exam_type,
            Question.paper_code,
            Question.marks,
        )
        .select_from(Question)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(Unit.subject_id == subject_id, Question.category == "pyq")
    ).all()

    # Keep only the last `years` years
    window_start = window_end = None
    if questions:
        window_end = max(q.exam_year for q in questions)
        window_start = window_end - years + 1
        questions = [q for q in questions if q.exam_year >= window_start]

    papers = sorted({(q.exam_year, q.exam_type, q.paper_code) for q in questions}, key=lambda paper: (paper[0], paper[1], paper[2] or ""), reverse=True)
    total_marks = sum(q.marks for q in questions)

    questions_by_topic = {topic.id: [] for topic in topics}
    for q in questions:
        questions_by_topic[q.topic_id].append(q)

    rows = []
    for topic in topics:
        mine = questions_by_topic[topic.id]
        marks = sum(q.marks for q in mine)
        rows.append(
            {
                "topic_id": topic.id,
                "code": topic.code,
                "name": topic.name,
                "papers_with_topic": len({(q.exam_year, q.exam_type, q.paper_code) for q in mine}),
                "question_count": len(mine),
                "years_with_topic": len({q.exam_year for q in mine}),
                "total_marks": marks,
                "weightage": round(marks / total_marks * 100, 1) if total_marks else 0.0,
            }
        )

    # Most frequent first. Ties: more questions first, then syllabus order.
    rows.sort(key=lambda r: (-r["papers_with_topic"], -r["question_count"], r["topic_id"]))

    return {
        "window_start": window_start,
        "window_end": window_end,
        "total_papers": len(papers),
        "papers": [{"exam_year": year, "exam_type": kind, "paper_code": code} for year, kind, code in papers],
        "topics": rows,
    }
