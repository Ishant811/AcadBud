import csv
import io
import unittest
import importlib.util
import sys
import types

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile

from app.core.database import Base
from app.models import (
    AuditEvent, PlatformAdmin, Program, Question, Subject, SyllabusVersion,
    SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit, Topic,
    Unit, User,
)
from app.routers.subjects import create_subject, create_unit, import_curriculum_csv, update_subject
from app.routers.units import create_topic, delete_unit, update_unit
from app.routers.topics import delete_topic, update_topic
from app.schemas.subject import SubjectCreate, SubjectUpdate
from app.schemas.topic import TopicCreate, TopicUpdate
from app.schemas.unit import UnitCreate, UnitUpdate


class CurriculumManagerTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(email="curriculum-admin@example.test", password_hash="x")
        self.db.add(self.admin)
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.program = Program(college="Demo College", branch="CSE", year=1, semester=1)
        self.db.add(self.program)
        self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="MATH101", name="Mathematics", type="theory")
        self.db.add(self.subject)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_admin_can_create_and_edit_subject_units_and_topics(self):
        subject = create_subject(SubjectCreate(program_id=self.program.id, code="PHY101", name="Physics", type="theory"), self.admin, self.db)
        self.assertEqual(subject.code, "PHY101")
        subject = update_subject(subject.id, SubjectUpdate(name="Engineering Physics"), self.admin, self.db)
        self.assertEqual(subject.name, "Engineering Physics")
        unit = create_unit(subject.id, UnitCreate(number=1, title="Waves"), self.admin, self.db)
        unit = update_unit(unit.id, UnitUpdate(title="Wave Optics"), self.admin, self.db)
        self.assertEqual(unit.title, "Wave Optics")
        topic = create_topic(unit.id, TopicCreate(code="PHY101-U1-T1", name="Interference"), self.admin, self.db)
        topic = update_topic(topic.id, TopicUpdate(name="Interference of light"), self.admin, self.db)
        self.assertEqual(topic.name, "Interference of light")
        actions = {row.action for row in self.db.query(AuditEvent).all()}
        self.assertTrue({"curriculum.subject_created", "curriculum.subject_updated", "curriculum.unit_created", "curriculum.unit_updated", "curriculum.topic_created", "curriculum.topic_updated"}.issubset(actions))

    def test_published_syllabus_content_cannot_be_changed_by_catalogue_editor(self):
        unit = Unit(subject_id=self.subject.id, number=1, title="Unit One")
        self.db.add(unit); self.db.flush()
        topic = Topic(unit_id=unit.id, code="MATH101-T1", name="Matrices")
        version = SyllabusVersion(code="PUB-2026", title="Published", academic_year="2026-2027", status="published")
        self.db.add_all([topic, version]); self.db.flush()
        version_subject = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=self.subject.id, position=1)
        self.db.add(version_subject); self.db.flush()
        version_unit = SyllabusVersionUnit(version_subject_id=version_subject.id, unit_id=unit.id, position=1)
        self.db.add(version_unit); self.db.flush()
        self.db.add(SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=topic.id, position=1)); self.db.commit()
        for operation in (
            lambda: update_subject(self.subject.id, SubjectUpdate(name="Changed"), self.admin, self.db),
            lambda: update_unit(unit.id, UnitUpdate(title="Changed"), self.admin, self.db),
            lambda: update_topic(topic.id, TopicUpdate(name="Changed"), self.admin, self.db),
        ):
            with self.assertRaises(HTTPException) as error:
                operation()
            self.assertEqual(error.exception.status_code, 409)

    def test_units_and_topics_with_dependencies_cannot_be_deleted(self):
        unit = Unit(subject_id=self.subject.id, number=1, title="Unit One")
        self.db.add(unit); self.db.flush()
        topic = Topic(unit_id=unit.id, code="MATH101-T1", name="Matrices")
        self.db.add(topic); self.db.commit()
        with self.assertRaises(HTTPException) as error:
            delete_unit(unit.id, self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)
        question = Question(topic_id=topic.id, exam_year=2025, exam_type="end-sem", question_no="1", question_text="Question", marks=5)
        self.db.add(question); self.db.commit()
        with self.assertRaises(HTTPException) as error:
            delete_topic(topic.id, self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)

    def test_csv_import_adds_curriculum_atomically_and_is_idempotent(self):
        fields = ["college", "branch", "year", "semester", "subject_code", "subject_name", "subject_type", "unit_number", "unit_title", "topic_code", "topic_name"]
        rows = [
            ["New College", "CSE", "1", "1", "CHEM101", "Chemistry", "theory", "1", "Atomic Structure", "CHEM101-U1-T1", "Bohr model"],
            ["New College", "CSE", "1", "1", "CHEM101", "Chemistry", "theory", "1", "Atomic Structure", "CHEM101-U1-T2", "Quantum numbers"],
        ]
        content = io.StringIO(); writer = csv.writer(content); writer.writerow(fields); writer.writerows(rows)
        response = import_curriculum_csv(UploadFile(filename="curriculum.csv", file=io.BytesIO(content.getvalue().encode())), self.admin, self.db)
        self.assertEqual(response["subjects_created"], 1)
        self.assertEqual(response["units_created"], 1)
        self.assertEqual(response["topics_created"], 2)
        self.assertEqual(self.db.query(Topic).filter(Topic.code.like("CHEM101-%")).count(), 2)
        repeated = import_curriculum_csv(UploadFile(filename="curriculum.csv", file=io.BytesIO(content.getvalue().encode())), self.admin, self.db)
        self.assertEqual(repeated["subjects_created"], 0)
        self.assertEqual(repeated["units_created"], 0)
        self.assertEqual(repeated["topics_created"], 0)
        # A later inconsistent row rejects the entire batch.
        bad = io.StringIO(); bad_writer = csv.writer(bad); bad_writer.writerow(fields)
        bad_writer.writerow(["New College", "CSE", "1", "1", "CHEM101", "Wrong name", "theory", "2", "Unit 2", "CHEM101-U2-T1", "New topic"])
        before = self.db.query(Subject).count()
        with self.assertRaises(HTTPException) as error:
            import_curriculum_csv(UploadFile(filename="bad.csv", file=io.BytesIO(bad.getvalue().encode())), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 422)
        self.assertEqual(self.db.query(Subject).count(), before)


if __name__ == "__main__":
    unittest.main()
