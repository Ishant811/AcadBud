import importlib.util
import sys
import types
import unittest
from pathlib import Path

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import (
    PlatformAdmin,
    Progress,
    Program,
    Question,
    Subject,
    SyllabusVersion,
    SyllabusVersionSubject,
    SyllabusVersionTopic,
    SyllabusVersionUnit,
    Topic,
    Unit,
    User,
)
from app.routers.syllabus_versions import publish_syllabus_version
from scripts.import_aktu_cse_first_year_2026_27 import (
    DEFAULT_DATA,
    import_dataset,
    load_dataset,
)


class AktuFirstYearImportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.dataset = load_dataset(DEFAULT_DATA)

        # Existing incorrect legacy content is deliberately retained. It has
        # question and student-progress dependencies and must not be cascaded.
        old_program = Program(college="My College", branch="CSE", year=1, semester=1)
        user = User(email="legacy-student@example.test", password_hash="x")
        self.admin = User(email="catalogue-admin@example.test", password_hash="x")
        self.db.add_all([old_program, user, self.admin])
        self.db.flush()
        self.legacy_subject = Subject(
            program_id=old_program.id,
            code="AAS202",
            name="Legacy Chemistry Record",
            type="theory",
        )
        self.db.add(self.legacy_subject)
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.db.flush()
        self.legacy_unit = Unit(subject_id=self.legacy_subject.id, number=1, title="Legacy Unit")
        self.db.add(self.legacy_unit)
        self.db.flush()
        self.legacy_topic = Topic(unit_id=self.legacy_unit.id, code="AAS202-OLD-T1", name="Legacy Topic")
        self.db.add(self.legacy_topic)
        self.db.flush()
        self.legacy_question = Question(
            topic_id=self.legacy_topic.id,
            exam_year=2026,
            exam_type="class-test",
            question_no="1",
            question_text="Legacy question to preserve",
            marks=2,
        )
        self.db.add(self.legacy_question)
        self.db.flush()
        self.legacy_progress = Progress(user_id=user.id, topic_id=self.legacy_topic.id, done=True)
        self.db.add(self.legacy_progress)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_dry_run_leaves_no_import_rows(self):
        result = import_dataset(self.db, self.dataset)
        self.assertEqual(result["canonical_subjects"], 21)
        self.assertEqual(result["semester_1_options"], 19)
        self.assertEqual(result["semester_2_options"], 19)
        # The eight "either/or" pairs are alternatives, not additive credits.
        for semester in (1, 2):
            placements = [
                (subject, placement)
                for subject in self.dataset["subjects"]
                for placement in subject["placements"]
                if placement["semester"] == semester
            ]
            groups = {}
            standalone_credits = 0
            for subject, placement in placements:
                credits = placement.get("credits", subject.get("credits", 0))
                group = placement.get("choice_group")
                if group:
                    groups.setdefault(group, []).append(credits)
                else:
                    standalone_credits += credits
            self.assertEqual(len(groups), 8)
            self.assertTrue(all(len(values) == 2 and values[0] == values[1] for values in groups.values()))
            self.assertEqual(standalone_credits + sum(values[0] for values in groups.values()), 21)
        self.db.rollback()
        self.assertIsNone(self.db.scalars(select(SyllabusVersion).where(
            SyllabusVersion.code == self.dataset["version"]["code"]
        )).first())
        self.assertIsNotNone(self.db.get(Question, self.legacy_question.id))
        self.assertTrue(self.db.get(Progress, self.legacy_progress.id).done)

    def test_import_is_idempotent_and_preserves_old_questions_and_progress(self):
        result = import_dataset(self.db, self.dataset)
        self.db.commit()

        version = self.db.scalars(select(SyllabusVersion).where(
            SyllabusVersion.code == self.dataset["version"]["code"]
        )).one()
        self.assertEqual(version.status, "draft")
        self.assertFalse(version.is_public)
        self.assertEqual(self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id
        )).all().__len__(), 38)

        sem1 = self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.semester == 1,
        )).all()
        sem2 = self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.semester == 2,
        )).all()
        self.assertEqual(len(sem1), 19)
        self.assertEqual(len(sem2), 19)

        chemistry = self.db.scalars(select(Subject).where(Subject.code == "AAS102D")).one()
        chemistry_s1 = self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.subject_id == chemistry.id,
            SyllabusVersionSubject.semester == 1,
        )).one()
        chemistry_s2 = self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.subject_id == chemistry.id,
            SyllabusVersionSubject.semester == 2,
        )).one()
        self.assertEqual(chemistry_s1.code_override, "AAS102D")
        self.assertEqual(chemistry_s2.code_override, "AAS202D")
        self.assertEqual(chemistry_s1.credits, 3)
        self.assertEqual(chemistry_s2.credits, 3)
        self.assertEqual(chemistry_s1.choice_group, "physics_chemistry")
        self.assertEqual(chemistry_s2.choice_group, "physics_chemistry")
        self.assertEqual(chemistry_s1.choice_option, "chemistry")
        self.assertEqual(chemistry_s2.choice_option, "chemistry")

        # General Proficiency is selectable/publishable but clearly not presented
        # as a formally unitized academic subject in the source.
        agp = self.db.scalars(select(Subject).where(Subject.code == "AGP151")).one()
        agp_vs = self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.subject_id == agp.id,
            SyllabusVersionSubject.semester == 1,
        )).one()
        agp_vu = self.db.scalars(select(SyllabusVersionUnit).where(
            SyllabusVersionUnit.version_subject_id == agp_vs.id
        )).one()
        agp_topic = self.db.scalars(select(SyllabusVersionTopic).where(
            SyllabusVersionTopic.version_unit_id == agp_vu.id
        )).all()
        self.assertEqual(len(agp_topic), 5)
        self.assertIn("not unitized", self.db.get(Unit, agp_vu.unit_id).title.lower())

        # Retired legacy data must survive and must not be silently mapped into
        # the new corrected subject.
        self.assertIsNotNone(self.db.get(Subject, self.legacy_subject.id))
        self.assertIsNotNone(self.db.get(Unit, self.legacy_unit.id))
        self.assertIsNotNone(self.db.get(Topic, self.legacy_topic.id))
        self.assertEqual(self.db.get(Question, self.legacy_question.id).question_text, "Legacy question to preserve")
        self.assertTrue(self.db.get(Progress, self.legacy_progress.id).done)
        self.assertIsNone(self.db.scalars(select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.subject_id == self.legacy_subject.id,
        )).first())

        repeated = import_dataset(self.db, self.dataset)
        self.db.commit()
        counts = repeated["counts"]
        self.assertEqual(counts.get("subjects_created", 0), 0)
        self.assertEqual(counts.get("units_created", 0), 0)
        self.assertEqual(counts.get("topics_created", 0), 0)
        self.assertEqual(counts.get("placements_created", 0), 0)

        # Every subject (including non-unitized General Proficiency) must meet
        # the publisher's minimum content rules before this draft is publishable.
        published = publish_syllabus_version(version.id, self.admin, self.db)
        self.assertEqual(published.status, "published")
        self.assertFalse(published.is_public)


if __name__ == "__main__":
    unittest.main()
