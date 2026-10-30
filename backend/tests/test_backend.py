"""Tests for the parts of the backend that do not need the web server.

Run from the backend/ folder:

    python -m unittest tests.test_backend -v

They use a throwaway in-memory database, so your real acadbud.db is never touched.
"""
import os
import tempfile
import unittest
from datetime import date
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (loads every table)
from app.core import config
from app.core.database import Base, check_schema
from app.models import Deadline, PlatformAdmin, Progress, Question, QuestionBankContributor, Topic, User
from app.services.dashboard import build_dashboard
from app.services.deadlines import can_modify, list_deadlines
from app.services.frequency import calculate_pyq_frequency
from app.services.question_bank_access import can_manage_question_bank
from scripts.bootstrap import run_all

SAMPLE_SEED_DIR = Path(__file__).resolve().parent / "sample_seed"  # a fixed copy of the sample data


def make_engine():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    return engine


class SeededDatabase(unittest.TestCase):
    """Every test in a subclass starts from a fresh database loaded with the sample CSVs."""

    def setUp(self):
        self.engine = make_engine()
        self.session = Session(self.engine)
        self.reports = run_all(self.session, SAMPLE_SEED_DIR)

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def count(self, table):
        return self.session.execute(text(f"select count(*) from {table}")).scalar()

    def subject_id(self, code):
        return self.session.execute(
            text("select id from subjects where code = :c"), {"c": code}
        ).scalar()


class SeedTests(SeededDatabase):
    def test_sample_files_load_without_problems(self):
        problems = [p for r in self.reports for p in r.problems]
        self.assertEqual(problems, [])

    def test_row_counts(self):
        self.assertEqual(self.count("programs"), 1)
        self.assertEqual(self.count("subjects"), 3)
        self.assertEqual(self.count("units"), 5)
        self.assertEqual(self.count("topics"), 10)
        self.assertEqual(self.count("questions"), 15)
        self.assertEqual(self.count("deadlines"), 6)

    def test_running_twice_adds_nothing(self):
        before = {t: self.count(t) for t in ("subjects", "units", "topics", "questions", "deadlines")}
        again = run_all(self.session, SAMPLE_SEED_DIR)
        after = {t: self.count(t) for t in before}
        self.assertEqual(before, after)
        self.assertTrue(all(r.added == 0 and r.updated == 0 for r in again))

    def test_practice_rows_keep_their_college_and_pyq_rows_have_none(self):
        rows = self.session.execute(
            text("select category, college from questions order by id")
        ).all()
        self.assertEqual(sum(1 for c, _ in rows if c == "practice"), 3)
        self.assertTrue(all(college is None for c, college in rows if c == "pyq"))
        self.assertTrue(all(college for c, college in rows if c == "practice"))

    def test_changed_date_moves_the_deadline_instead_of_duplicating_it(self):
        with tempfile.TemporaryDirectory() as folder:
            for name in ("program", "subjects", "syllabus", "datesheet"):
                (Path(folder) / f"{name}.csv").write_text(
                    (SAMPLE_SEED_DIR / f"{name}.csv").read_text()
                )
            sheet = Path(folder) / "datesheet.csv"
            sheet.write_text(sheet.read_text().replace("2026-10-15", "2026-10-30"))
            run_all(self.session, Path(folder))
        self.assertEqual(self.count("deadlines"), 6)
        moved = self.session.execute(
            text("select due_date from deadlines where title = 'Physics mid-sem exam'")
        ).scalar()
        self.assertEqual(str(moved), "2026-10-30")


class SeedProblemTests(unittest.TestCase):
    """Bad rows are reported and skipped, and the good rows still load."""

    def run_with(self, files):
        engine = make_engine()
        with tempfile.TemporaryDirectory() as folder:
            for name, content in files.items():
                (Path(folder) / f"{name}.csv").write_text(content, encoding="utf-8", newline="")
            with Session(engine) as session:
                reports = {r.name: r for r in run_all(session, Path(folder))}
                counts = {
                    t: session.execute(text(f"select count(*) from {t}")).scalar()
                    for t in ("questions", "topics")
                }
        engine.dispose()
        return reports, counts

    BASE = {
        "program": "college,branch,year,semester\nC,CSE,1,1\n",
        "subjects": "subject_code,subject_name,type\nPHY101,Physics,theory\nMAT101,Maths,theory\n",
        "syllabus": (
            "subject_code,unit_no,unit_title,topic_code,topic_name\n"
            "PHY101,1,Optics,PHY101-U1-T1,Interference\n"
            "MAT101,1,Matrices,MAT101-U1-T1,Rank\n"
        ),
    }
    HEADER = "subject_code,exam_year,exam_type,question_no,question_text,marks,topic_code,category,college\n"

    def test_bad_rows_are_skipped_and_reported(self):
        pyqs = self.HEADER + "\n".join(
            [
                "PHY101,2024,end-sem,1a,Good question,5,PHY101-U1-T1,pyq,",
                "PHY101,2024,end-sem,2a,Typo in topic,5,PHY101-U1-T9,pyq,",
                "PHY101,2024,final,3a,Bad exam type,5,PHY101-U1-T1,pyq,",
                "PHY101,twenty,end-sem,4a,Bad year,5,PHY101-U1-T1,pyq,",
                "PHY101,2024,end-sem,5a,Topic of another subject,5,MAT101-U1-T1,pyq,",
                "PHY101,2024,quiz,6a,Practice without college,5,PHY101-U1-T1,practice,",
                "phy101,2025,end-sem,7a,Lower case codes still work,2,phy101-u1-t1,PYQ,",
            ]
        )
        reports, counts = self.run_with({**self.BASE, "pyqs": pyqs})
        self.assertEqual(counts["questions"], 2)
        self.assertEqual(len(reports["pyqs"].problems), 5)
        joined = " ".join(reports["pyqs"].problems)
        self.assertIn("unknown topic_code", joined)
        self.assertIn("exam_type must be one of", joined)
        self.assertIn("exam_year must be a whole number", joined)
        self.assertIn("is not a topic of PHY101", joined)
        self.assertIn("college", joined)

    def test_missing_column_is_reported_clearly(self):
        reports, counts = self.run_with(
            {**self.BASE, "pyqs": "subject_code,exam_year\nPHY101,2024\n"}
        )
        self.assertEqual(counts["questions"], 0)
        self.assertIn("missing column", reports["pyqs"].problems[0])

    def test_missing_files_are_skipped_not_fatal(self):
        reports, _ = self.run_with(self.BASE)
        self.assertTrue(reports["pyqs"].file_missing)
        self.assertTrue(reports["datesheet"].file_missing)

    def test_excel_style_bom_and_spaces_are_tolerated(self):
        files = dict(self.BASE)
        files["subjects"] = "\ufeffsubject_code , subject_name ,type\n PHY101 , Physics , Theory \n"
        reports, _ = self.run_with(files)
        self.assertEqual(reports["subjects"].problems, [])
        self.assertEqual(reports["subjects"].added, 1)


class FrequencyTests(SeededDatabase):
    def setUp(self):
        super().setUp()
        # The frequency algorithm now intentionally ignores unverified legacy
        # mappings. Give this algorithm-focused fixture explicit paper identity
        # and an explicit verification attestation.
        questions = self.session.query(Question).filter(Question.category == "pyq").all()
        for question in questions:
            if not question.paper_code:
                question.paper_code = f"verified-{question.exam_year}-{question.exam_type}"
            question.frequency_verified = True
        self.session.commit()

    def by_code(self, result):
        return {t["code"]: t for t in result["topics"]}

    def test_papers_and_window_for_physics(self):
        result = calculate_pyq_frequency(self.session, self.subject_id("PHY101"), years=5)
        self.assertEqual(result["total_papers"], 5)
        self.assertEqual((result["window_start"], result["window_end"]), (2021, 2025))
        self.assertEqual(result["papers"][0], {"exam_year": 2025, "exam_type": "mid-sem", "paper_code": "verified-2025-mid-sem"})

    def test_distinct_paper_codes_count_as_separate_official_papers(self):
        topic_id = self.session.query(Topic.id).filter(Topic.code == "PHY101-U1-T1").scalar()
        duplicate_set_question = Question(
            topic_id=topic_id,
            exam_year=2025,
            exam_type="mid-sem",
            question_no="SetB1",
            paper_code="Set B",
            question_text="Question from a separate official set",
            marks=2,
            category="pyq",
            frequency_verified=True,
        )
        self.session.add(duplicate_set_question)
        self.session.commit()
        result = calculate_pyq_frequency(self.session, self.subject_id("PHY101"), years=1)
        self.assertEqual(result["total_papers"], 3)
        self.assertEqual(sum(1 for paper in result["papers"] if paper["exam_year"] == 2025 and paper["exam_type"] == "mid-sem"), 2)

    def test_numbers_per_topic(self):
        topics = self.by_code(calculate_pyq_frequency(self.session, self.subject_id("PHY101")))
        interference = topics["PHY101-U1-T1"]
        self.assertEqual(interference["papers_with_topic"], 3)
        # 4 official questions. The practice question is not counted.
        self.assertEqual(interference["question_count"], 4)
        self.assertEqual(interference["years_with_topic"], 2)
        self.assertEqual(interference["total_marks"], 17)
        self.assertEqual(interference["weightage"], 51.5)
        self.assertEqual(topics["PHY101-U1-T3"]["papers_with_topic"], 1)

    def test_most_frequent_topic_comes_first(self):
        result = calculate_pyq_frequency(self.session, self.subject_id("PHY101"))
        order = [t["code"] for t in result["topics"]]
        self.assertEqual(
            order,
            ["PHY101-U1-T1", "PHY101-U1-T2", "PHY101-U2-T1", "PHY101-U1-T3", "PHY101-U2-T2"],
        )

    def test_shorter_window_only_counts_recent_years(self):
        result = calculate_pyq_frequency(self.session, self.subject_id("PHY101"), years=1)
        self.assertEqual((result["window_start"], result["window_end"]), (2025, 2025))
        self.assertEqual(result["total_papers"], 2)
        topics = self.by_code(result)
        self.assertIsNone(topics["PHY101-U1-T1"]["question_count"])
        self.assertEqual(topics["PHY101-U2-T1"]["weightage"], 55.6)

    def test_subject_without_papers_returns_zeros(self):
        result = calculate_pyq_frequency(self.session, self.subject_id("PHY102"))
        self.assertIsNone(result["total_papers"])
        self.assertFalse(result["frequency_available"])
        self.assertIsNone(result["window_start"])
        self.assertTrue(all(not t["frequency_available"] and t["papers_with_topic"] is None and t["weightage"] is None for t in result["topics"]))

    def test_only_practice_papers_do_not_count(self):
        self.session.execute(text("update questions set category = 'practice', college = 'X' where category = 'pyq'"))
        self.session.commit()
        result = calculate_pyq_frequency(self.session, self.subject_id("PHY101"))
        self.assertIsNone(result["total_papers"])
        self.assertFalse(result["frequency_available"])


class DashboardAndDeadlineTests(SeededDatabase):
    def setUp(self):
        super().setUp()
        self.alice = User(email="a@example.com", password_hash="x")
        self.bob = User(email="b@example.com", password_hash="x", role="admin")
        self.session.add_all([self.alice, self.bob])
        self.session.commit()
        self.session.add(PlatformAdmin(user_id=self.bob.id))
        self.session.commit()
        self.today = date(2026, 10, 6)

    def test_question_bank_access_requires_explicit_grant(self):
        self.assertFalse(can_manage_question_bank(self.session, self.alice.id))
        grant = QuestionBankContributor(user_id=self.alice.id, granted_by_user_id=self.bob.id, is_active=True)
        self.session.add(grant)
        self.session.commit()
        self.assertTrue(can_manage_question_bank(self.session, self.alice.id))
        grant.is_active = False
        self.session.commit()
        self.assertFalse(can_manage_question_bank(self.session, self.alice.id))
        self.assertTrue(can_manage_question_bank(self.session, self.bob.id))

    def tick(self, user, codes):
        for code in codes:
            topic = self.session.query(Topic).filter_by(code=code).one()
            self.session.add(Progress(user_id=user.id, topic_id=topic.id, done=True))
        self.session.commit()

    def test_progress_is_per_user_and_per_subject(self):
        self.tick(self.alice, ["PHY101-U1-T1", "PHY101-U1-T2", "MAT101-U1-T1"])
        data = build_dashboard(self.session, self.alice.id, today=self.today)
        by_code = {s["code"]: s for s in data["subjects"]}
        self.assertEqual((by_code["PHY101"]["topics_done"], by_code["PHY101"]["topics_total"]), (2, 5))
        self.assertEqual(by_code["PHY101"]["percent"], 40)
        self.assertEqual(by_code["MAT101"]["percent"], 33)
        self.assertEqual(by_code["PHY102"]["percent"], 0)
        self.assertEqual(data["overall_percent"], 30)
        other = build_dashboard(self.session, self.bob.id, today=self.today)
        self.assertEqual(other["overall_percent"], 0)

    def test_next_deadlines_are_upcoming_soonest_first_and_max_five(self):
        data = build_dashboard(self.session, self.alice.id, today=self.today)
        titles = [d["title"] for d in data["next_deadlines"]]
        self.assertEqual(len(titles), 5)
        self.assertEqual(titles[0], "Physics mid-sem exam")
        self.assertNotIn("Physics end-sem exam", titles)  # the 6th one, cut by the limit

    def test_done_deadlines_leave_the_dashboard_only_for_that_user(self):
        first = list_deadlines(self.session, self.alice.id, today=self.today)[0]
        self.session.execute(
            text("insert into deadline_status (deadline_id, user_id, done) values (:d, :u, 1)"),
            {"d": first["id"], "u": self.alice.id},
        )
        self.session.commit()
        mine = build_dashboard(self.session, self.alice.id, today=self.today)["next_deadlines"]
        theirs = build_dashboard(self.session, self.bob.id, today=self.today)["next_deadlines"]
        self.assertNotIn(first["id"], [d["id"] for d in mine])
        self.assertIn(first["id"], [d["id"] for d in theirs])

    def test_personal_deadlines_are_private_and_shared_ones_are_visible(self):
        self.session.add(
            Deadline(type="personal", title="Alice only", due_date=date(2026, 11, 1),
                     source="user", owner_id=self.alice.id)
        )
        self.session.commit()
        alice_titles = [d["title"] for d in list_deadlines(self.session, self.alice.id)]
        bob_titles = [d["title"] for d in list_deadlines(self.session, self.bob.id)]
        self.assertIn("Alice only", alice_titles)
        self.assertNotIn("Alice only", bob_titles)
        self.assertIn("Physics mid-sem exam", bob_titles)

    def test_who_may_change_what(self):
        shared = self.session.query(Deadline).filter(Deadline.owner_id.is_(None)).first()
        mine = Deadline(type="personal", title="Mine", due_date=date(2026, 11, 1),
                        source="user", owner_id=self.alice.id)
        self.session.add(mine)
        self.session.commit()
        self.assertFalse(can_modify(shared, self.alice, self.session))   # student, shared
        self.assertTrue(can_modify(shared, self.bob, self.session))      # explicit platform admin, shared
        legacy_admin = User(email="legacy-admin@example.com", password_hash="x", role="admin")
        self.session.add(legacy_admin)
        self.session.commit()
        self.assertFalse(can_modify(shared, legacy_admin, self.session))  # legacy role alone is not authority
        self.assertTrue(can_modify(mine, self.alice, self.session))      # owner
        self.assertFalse(can_modify(mine, self.bob, self.session))       # someone else's personal one

    def test_filters(self):
        exams = list_deadlines(self.session, self.alice.id, type="exam")
        self.assertEqual(len(exams), 3)
        physics = list_deadlines(self.session, self.alice.id, subject_id=self.subject_id("PHY101"))
        self.assertEqual(len(physics), 3)
        none_left = list_deadlines(self.session, self.alice.id, upcoming_only=True, today=date(2030, 1, 1))
        self.assertEqual(none_left, [])


class SettingsTests(unittest.TestCase):
    def setUp(self):
        self.saved = os.environ.get("SECRET_KEY")

    def tearDown(self):
        if self.saved is None:
            os.environ.pop("SECRET_KEY", None)
        else:
            os.environ["SECRET_KEY"] = self.saved

    def test_weak_or_missing_secret_keys_are_refused(self):
        for bad in (None, "", "short", "dev-secret-change-me", "replace-with-a-long-random-string", "REPLACE_WITH_OUTPUT_OF_python_-c_import_secrets_print_secrets.token_hex_32"):
            if bad is None:
                os.environ.pop("SECRET_KEY", None)
            else:
                os.environ["SECRET_KEY"] = bad
            with self.assertRaises(RuntimeError, msg=f"accepted {bad!r}"):
                config.get_secret_key()

    def test_a_long_random_key_is_accepted(self):
        os.environ["SECRET_KEY"] = "a" * 40
        self.assertEqual(config.get_secret_key(), "a" * 40)


class SchemaCheckTests(unittest.TestCase):
    def test_an_old_database_is_detected(self):
        engine = create_engine("sqlite://")
        with engine.begin() as connection:  # a questions table from before category/college existed
            connection.execute(text(
                "create table questions (id integer primary key, topic_id integer, exam_year integer,"
                " exam_type varchar(20), question_no varchar(10), question_text text, marks integer)"
            ))
        with self.assertRaises(RuntimeError) as caught:
            check_schema(engine)
        self.assertIn("category", str(caught.exception))
        self.assertIn("Alembic", str(caught.exception))
        self.assertNotIn("reset_db", str(caught.exception))

    def test_a_current_database_passes(self):
        check_schema(make_engine())


if __name__ == "__main__":
    unittest.main()
