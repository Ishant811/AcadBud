"""Tests for questions with pictures, the admin question rules, and maths/multi-line text.

Run from the backend/ folder:

    python -m unittest tests.test_admin_content -v
"""
import tempfile
import io
from PIL import Image
import unittest
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.core.database import check_schema, upgrade_schema
from app.models import AuditEvent, Question, Topic, User
from app.services import images
from app.services import questions as service
from scripts.seed_programs import seed_programs
from scripts.seed_pyqs import seed_pyqs
from scripts.seed_subjects import seed_subjects
from scripts.seed_syllabus import seed_syllabus
from tests.test_backend import SeededDatabase, make_engine

def picture_fixture(format):
    output = io.BytesIO()
    with Image.new("RGB", (2, 2), "white") as image:
        image.save(output, format=format)
    return output.getvalue()

TEST_PNG = picture_fixture("PNG")
TEST_JPG = picture_fixture("JPEG")


class ImageTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.dir = Path(self.folder.name)

    def tearDown(self):
        self.folder.cleanup()

    def test_each_picture_type_is_recognised_from_its_content(self):
        self.assertEqual(images.detect_extension(TEST_PNG), "png")
        self.assertEqual(images.detect_extension(TEST_JPG), "jpg")
        self.assertEqual(images.detect_extension(b"GIF89a" + b"x" * 10), "gif")
        self.assertEqual(images.detect_extension(b"RIFF\x00\x00\x00\x00WEBPVP8 "), "webp")
        self.assertIsNone(images.detect_extension(b"<svg onload=alert(1)></svg>"))
        self.assertIsNone(images.detect_extension(b"just some text"))

    def test_saved_name_is_a_safe_hash_and_the_same_picture_is_stored_once(self):
        first = images.save_image(TEST_PNG, self.dir)
        second = images.save_image(TEST_PNG, self.dir)
        self.assertEqual(first, second)
        self.assertTrue(images.is_valid_image_name(first))
        self.assertEqual(len(list(self.dir.iterdir())), 1)
        self.assertTrue(images.image_exists(first, self.dir))

    def test_bad_files_are_refused(self):
        with self.assertRaises(images.ImageError):
            images.save_image(b"", self.dir)
        with self.assertRaises(images.ImageError):
            images.save_image(b"not a picture", self.dir)
        with self.assertRaises(images.ImageError):
            images.save_image(TEST_PNG + b"0" * images.MAX_IMAGE_BYTES, self.dir)

    def test_names_that_could_escape_the_folder_are_not_valid(self):
        for bad in ("../secret.png", "a.png", "x" * 32 + ".png", "abc/../../x.png", "..\\x.png"):
            self.assertFalse(images.is_valid_image_name(bad), bad)
            self.assertFalse(images.image_exists(bad, self.dir), bad)


class QuestionAdminTests(SeededDatabase):
    def setUp(self):
        super().setUp()
        self.folder = tempfile.TemporaryDirectory()
        self.dir = Path(self.folder.name)
        self.topic_id = self.session.query(Topic).filter_by(code="PHY101-U1-T3").one().id

    def tearDown(self):
        self.folder.cleanup()
        super().tearDown()

    def data(self, **changes):
        base = dict(topic_id=self.topic_id, exam_year=2022, exam_type="end-sem",
                    question_no="1a", question_text="What is polarisation?", marks=2,
                    category="pyq", college=None, image=None)
        return {**base, **changes}

    def create(self, **changes):
        return service.create_question(self.session, self.data(**changes), self.dir)

    def error_of(self, call):
        with self.assertRaises(service.QuestionError) as caught:
            call()
        return caught.exception

    def test_create_a_normal_question(self):
        question = self.create()
        self.assertIsNotNone(question.id)
        self.assertEqual((question.category, question.college, question.image_url), ("pyq", None, None))

    def test_question_create_update_delete_are_audited_without_copying_question_body(self):
        actor = User(email="question-editor@example.test", password_hash="test-only")
        self.session.add(actor)
        self.session.commit()
        question = service.create_question(
            self.session, self.data(question_text="Private question body", answer_text="Private answer"),
            self.dir, created_by_user_id=actor.id,
        )
        created = self.session.query(AuditEvent).filter_by(action="question.created", resource_id=str(question.id)).one()
        self.assertEqual(created.actor_user_id, actor.id)
        self.assertEqual(created.resource_type, "question")
        self.assertNotIn("question_text", created.event_data)
        self.assertNotIn("answer_text", created.event_data)

        service.update_question(self.session, question, {"marks": 4}, self.dir, updated_by_user_id=actor.id)
        updated = self.session.query(AuditEvent).filter_by(action="question.updated", resource_id=str(question.id)).one()
        self.assertEqual(updated.actor_user_id, actor.id)
        self.assertEqual(updated.event_data["fields"], ["marks"])

        service.delete_question(self.session, question, self.dir, deleted_by_user_id=actor.id)
        deleted = self.session.query(AuditEvent).filter_by(action="question.deleted", resource_id=str(question.id)).one()
        self.assertEqual(deleted.actor_user_id, actor.id)
        self.assertEqual(deleted.event_data["question_no"], question.question_no)

    def test_official_questions_never_keep_a_college(self):
        self.assertIsNone(self.create(college="Some College").college)

    def test_practice_questions_need_a_college(self):
        self.assertEqual(self.error_of(lambda: self.create(category="practice")).status_code, 422)
        self.assertEqual(self.create(category="practice", college=" My College ").college, "My College")

    def test_same_question_twice_is_a_conflict(self):
        self.create()
        self.assertEqual(self.error_of(self.create).status_code, 409)
        # a different college makes it a different practice question
        self.create(category="practice", college="A")
        self.create(category="practice", college="B")

    def test_unknown_topic_is_not_found(self):
        self.assertEqual(self.error_of(lambda: self.create(topic_id=9999)).status_code, 404)

    def test_a_picture_must_be_uploaded_first(self):
        name = "0" * 32 + ".png"
        self.assertEqual(self.error_of(lambda: self.create(image=name)).status_code, 422)
        saved = images.save_image(TEST_PNG, self.dir)
        question = self.create(image=saved)
        self.assertEqual(question.image_url, f"/uploads/{saved}")

    def test_maths_and_line_breaks_are_stored_exactly(self):
        latex = ("Find the rank of $A=\\begin{bmatrix}1&2\\\\2&4\\end{bmatrix}$\n"
                 "and solve $x^2-5x+6=0$.\n\n(b) Show that $\\nabla\\cdot\\vec{F}\\neq 0$")
        question = self.create(question_text=latex)
        self.session.expire_all()
        self.assertEqual(self.session.get(Question, question.id).question_text, latex)

    def test_update_changes_only_what_is_sent(self):
        question = self.create()
        service.update_question(self.session, question, {"marks": 5, "question_text": None}, self.dir)
        self.assertEqual((question.marks, question.question_text), (5, "What is polarisation?"))

    def test_update_into_a_duplicate_is_refused(self):
        self.create(question_no="1a")
        other = self.create(question_no="1b")
        error = self.error_of(lambda: service.update_question(self.session, other, {"question_no": "1a"}, self.dir))
        self.assertEqual(error.status_code, 409)

    def test_update_to_practice_without_a_college_is_refused(self):
        question = self.create()
        error = self.error_of(lambda: service.update_question(self.session, question, {"category": "practice"}, self.dir))
        self.assertEqual(error.status_code, 422)

    def test_a_picture_file_goes_away_when_nothing_uses_it_any_more(self):
        saved = images.save_image(TEST_PNG, self.dir)
        first = self.create(image=saved, question_no="1a")
        second = self.create(image=saved, question_no="1b")
        service.update_question(self.session, first, {"image": None}, self.dir)
        self.assertTrue((self.dir / saved).exists())  # the second question still uses it
        service.delete_question(self.session, second, self.dir)
        self.assertFalse((self.dir / saved).exists())

    def test_listing_and_filters(self):
        self.create(question_no="9a", question_text="Unique words about rainbows")
        self.create(question_no="9b", category="practice", college="A", exam_year=2021)
        listed = lambda **kw: service.list_questions(self.session, **kw)
        self.assertEqual(len(listed()), 17)
        self.assertEqual(len(listed(category="practice")), 4)  # 3 from the sample + 1 added here
        self.assertEqual(len(listed(topic_id=self.topic_id)), 3)
        self.assertEqual(len(listed(exam_year=2021)), 1)
        self.assertEqual(len(listed(search="rainbows")), 1)
        self.assertEqual(len(listed(subject_id=self.subject_id("MAT101"))), 2)
        self.assertEqual(len(listed(limit=4)), 4)
        self.assertEqual(listed(limit=4, offset=16), listed()[16:17])


class SeedWithPicturesTests(unittest.TestCase):
    HEADER = "subject_code,exam_year,exam_type,question_no,question_text,marks,topic_code,category,college,image\n"

    def run_with(self, pyqs_csv, pictures=None, rerun=False):
        engine = make_engine()
        folder = tempfile.TemporaryDirectory()
        base = Path(folder.name)
        sample = Path(__file__).resolve().parent / "sample_seed"
        for name in ("program", "subjects", "syllabus"):
            (base / f"{name}.csv").write_text((sample / f"{name}.csv").read_text(encoding="utf-8"), encoding="utf-8", newline="")
        (base / "pyqs.csv").write_text(pyqs_csv, encoding="utf-8", newline="")
        (base / "images").mkdir()
        for name, data in (pictures or {}).items():
            (base / "images" / name).write_bytes(data)
        uploads = base / "uploads"
        with Session(engine) as session:
            # The pictures go to a temporary folder, never to the real backend/uploads
            seed_programs(session, base)
            seed_subjects(session, base)
            seed_syllabus(session, base)
            report = seed_pyqs(session, base, uploads)
            if rerun:
                report = seed_pyqs(session, base, uploads)
            rows = session.execute(text("select question_text, image from questions order by id")).all()
        self.addCleanup(folder.cleanup)
        self.addCleanup(engine.dispose)
        return report, rows, uploads

    def test_a_picture_is_copied_in_and_linked_and_reruns_change_nothing(self):
        csv = self.HEADER + "PHY101,2024,end-sem,1a,See the circuit,5,PHY101-U1-T1,pyq,,circuit.png\n"
        report, rows, uploads = self.run_with(csv, {"circuit.png": TEST_PNG}, rerun=True)
        self.assertEqual(report.problems, [])
        self.assertEqual((report.added, report.updated, report.unchanged), (0, 0, 1))
        self.assertTrue(rows[0][1].endswith(".png"))
        self.assertEqual(len(list(uploads.iterdir())), 1)

    def test_missing_or_fake_pictures_are_reported(self):
        csv = self.HEADER + "\n".join([
            "PHY101,2024,end-sem,1a,Missing picture,5,PHY101-U1-T1,pyq,,nothing.png",
            "PHY101,2024,end-sem,2a,Not really a picture,5,PHY101-U1-T1,pyq,,fake.png",
        ]) + "\n"
        report, rows, _ = self.run_with(csv, {"fake.png": b"just text"})
        self.assertEqual(rows, [])
        self.assertEqual(len(report.problems), 2)
        self.assertIn("not found", report.problems[0])

    def test_multi_line_maths_survives_the_csv_round_trip(self):
        latex = "Find $A^{-1}$ for\n$$A=\\begin{bmatrix}2&1\\\\1&1\\end{bmatrix}$$\nand check $\\det A\\neq 0$."
        csv = self.HEADER + 'PHY101,2024,end-sem,1a,"' + latex.replace('"', '""') + '",5,PHY101-U1-T1,pyq,,\n'
        # Simulate a CSV saved by a Windows spreadsheet editor.
        csv = csv.replace("\n", "\r\n")
        report, rows, _ = self.run_with(csv)
        self.assertEqual(report.problems, [])
        self.assertEqual(rows[0][0], latex)


class UpgradeSchemaTests(unittest.TestCase):
    def test_new_optional_column_is_added_and_data_is_kept(self):
        engine = create_engine("sqlite://")
        with engine.begin() as connection:  # a questions table exactly as v0.3 had it (no image column)
            connection.execute(text(
                "create table questions (id integer primary key, topic_id integer, exam_year integer,"
                " exam_type varchar(20), question_no varchar(10), question_text text, marks integer,"
                " category varchar(10), college varchar(100))"
            ))
            connection.execute(text(
                "insert into questions values (1, 1, 2024, 'end-sem', '1a', 'kept', 5, 'pyq', null)"
            ))
        with self.assertRaises(RuntimeError):
            check_schema(engine)  # before the upgrade it reports the missing column
        upgrade_schema(engine)
        check_schema(engine)  # now it passes
        with engine.connect() as connection:
            self.assertEqual(connection.execute(text("select question_text, image from questions")).all(), [("kept", None)])

    def test_a_required_column_is_not_guessed(self):
        engine = create_engine("sqlite://")
        with engine.begin() as connection:  # no category: it is required, so a rebuild is needed
            connection.execute(text("create table questions (id integer primary key, topic_id integer, exam_year integer,"
                                    " exam_type varchar(20), question_no varchar(10), question_text text, marks integer)"))
        upgrade_schema(engine)
        with self.assertRaises(RuntimeError) as caught:
            check_schema(engine)
        self.assertIn("category", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
