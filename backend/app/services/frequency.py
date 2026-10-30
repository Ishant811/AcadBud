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


def calculate_pyq_frequency(
    db: Session, subject_id: int, years: int = 5, *,
    allowed_topic_ids: set[int] | None = None,
    public_topic_ids: set[int] | None = None,
    selected_topic_ids: set[int] | None = None,
) -> dict:
    # Every topic of the subject, in syllabus order
    topics = db.execute(
        select(Topic.id, Topic.code, Topic.name)
        .select_from(Topic)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(Unit.subject_id == subject_id)
        .order_by(Unit.number, Topic.id)
    ).all()
    if allowed_topic_ids is not None:
        topics = [row for row in topics if row.id in allowed_topic_ids]

    # Every official question of the subject
    questions = db.execute(
        select(
            Question.topic_id,
            Question.exam_year,
            Question.exam_type,
            Question.paper_code,
            Question.marks,
            Question.is_public,
            Question.frequency_verified,
        )
        .select_from(Question)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(
            Unit.subject_id == subject_id, Question.category == "pyq",
            Question.frequency_verified.is_(True), Question.paper_code.is_not(None), Question.paper_code != "",
        )
    ).all()
    if allowed_topic_ids is not None:
        public_ids = public_topic_ids or set()
        selected_ids = selected_topic_ids or set()
        questions = [q for q in questions if q.topic_id in selected_ids or (q.topic_id in public_ids and q.is_public)]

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
                "frequency_available": bool(mine),
                "papers_with_topic": len({(q.exam_year, q.exam_type, q.paper_code) for q in mine}) if mine else None,
                "question_count": len(mine) if mine else None,
                "years_with_topic": len({q.exam_year for q in mine}) if mine else None,
                "total_marks": marks if mine else None,
                "weightage": round(marks / total_marks * 100, 1) if total_marks and mine else None,
            }
        )

    # Most frequent first. Ties: more questions first, then syllabus order.
    rows.sort(key=lambda r: (not r["frequency_available"], -(r["papers_with_topic"] or 0), -(r["question_count"] or 0), r["topic_id"]))

    return {
        "window_start": window_start,
        "window_end": window_end,
        "frequency_available": bool(questions),
        "total_papers": len(papers) if papers else None,
        "papers": [{"exam_year": year, "exam_type": kind, "paper_code": code} for year, kind, code in papers],
        "topics": rows,
    }
