"""Loads database/seed/syllabus.csv: one row per topic.

For labs, use unit 1 called "Experiments" and one row per experiment.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Subject, Topic, Unit
from scripts.csv_utils import SEED_DIR, SeedReport, code_of, load_rows, need, to_int

REQUIRED = ["subject_code", "unit_no", "unit_title", "topic_code", "topic_name"]


def seed_syllabus(session: Session, seed_dir=SEED_DIR) -> SeedReport:
    report = SeedReport("syllabus")
    rows = load_rows(report, REQUIRED, seed_dir)
    if rows is None:
        return report

    for row_no, row in rows:
        try:
            subject_code = code_of(row["subject_code"], "subject_code")
            unit_no = to_int(row["unit_no"], "unit_no", 1, 50)
            unit_title = need(row["unit_title"], "unit_title")
            topic_code = code_of(row["topic_code"], "topic_code")
            topic_name = need(row["topic_name"], "topic_name")
        except ValueError as error:
            report.problem(row_no, str(error))
            continue

        subject = session.scalars(select(Subject).where(Subject.code == subject_code)).first()
        if subject is None:
            report.problem(row_no, f"unknown subject_code '{subject_code}' (add it to subjects.csv)")
            continue

        changed = False

        unit = session.scalars(
            select(Unit).where(Unit.subject_id == subject.id, Unit.number == unit_no)
        ).first()
        if unit is None:
            unit = Unit(subject_id=subject.id, number=unit_no, title=unit_title)
            session.add(unit)
            session.flush()
            changed = True
        elif unit.title != unit_title:
            unit.title = unit_title
            changed = True

        topic = session.scalars(select(Topic).where(Topic.code == topic_code)).first()
        if topic is None:
            session.add(Topic(unit_id=unit.id, code=topic_code, name=topic_name))
            session.flush()
            report.added += 1
            continue

        owner_unit = session.get(Unit, topic.unit_id)
        if owner_unit.subject_id != subject.id:
            report.problem(row_no, f"topic_code '{topic_code}' already belongs to another subject")
            continue
        if topic.name != topic_name or topic.unit_id != unit.id:
            topic.name, topic.unit_id = topic_name, unit.id
            changed = True

        if changed:
            report.updated += 1
        else:
            report.unchanged += 1

    session.commit()
    return report
