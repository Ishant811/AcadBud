import io

from fastapi import HTTPException
from starlette.datastructures import UploadFile
from sqlalchemy import select

from app.models import ExamPaperEntry, Question, Topic, User
from app.routers import paper_bank as bank
from test_backend import SeededDatabase


class PaperBankTests(SeededDatabase):
    def setUp(self):
        super().setUp()
        self.editor = User(email="paper-editor@example.test", password_hash="x")
        self.session.add(self.editor)
        self.session.commit()
        self.paper = bank.create_paper(bank.PaperInput(
            issuer="University", title="Physics", subject_code="OLD101", session="2025–26",
            paper_code="PAPER-981", exam_year=2026, exam_type="end-sem",
        ), self.editor, self.session)
        self.header = "subject_code,topic_code,question_no,question_text,marks,position,section,choice_group,shared_stem,mapping_status\n"
        self.rows = "PHY101,PHY101-U1-T1,2(a),Find X,7,2,B,A,Given the equation,\n,,1,Unmapped,5,1,A,,,outside\n"

    def stage(self, rows, revision):
        file = UploadFile(filename="paper.csv", file=io.BytesIO((self.header + rows).encode()))
        return bank.stage(self.paper["id"], revision, None, file, self.editor, self.session)

    def publish(self, result, rows):
        return bank.publish(self.paper["id"], bank.Publication(
            revision=result["revision"], fingerprint=result["fingerprint"], rows=rows,
        ), self.editor, self.session)

    def published(self):
        return self.session.scalars(select(Question).where(Question.paper_code == "PAPER-981")).all()

    def test_stage_publish_retry_and_remap(self):
        result = self.stage(self.rows, 0)
        self.assertEqual([r["status"] for r in result["rows"]], ["ready", "outside"])
        self.assertEqual(self.published(), [])
        after = self.publish(result, [2, 3])
        self.assertEqual([r["status"] for r in after["rows"]], ["unchanged"] * 2)
        original, = self.published()
        original_id = original.id
        self.assertEqual(original.question_text, "Given the equation\n\nFind X")
        with self.assertRaises(HTTPException):
            self.publish(result, [2])
        other = self.session.scalar(select(Topic).where(Topic.code != "PHY101-U1-T1", Topic.unit_id == self.session.get(Topic, original.topic_id).unit_id))
        if other is None:
            other = Topic(unit_id=self.session.get(Topic, original.topic_id).unit_id, name="Another topic", code="PHY-NEW")
            self.session.add(other)
            self.session.commit()
        corrected = self.stage(self.rows.replace("PHY101-U1-T1", other.code), after["revision"])
        self.assertEqual(corrected["rows"][0]["status"], "changed")
        self.publish(corrected, [2])
        updated, = self.published()
        self.assertEqual((updated.id, updated.topic_id), (original_id, other.id))
        self.assertEqual(self.session.query(ExamPaperEntry).count(), 2)

    def test_working_copy_is_private_and_invalid_rows_cannot_publish(self):
        result = self.stage(self.rows.replace("PHY101-U1-T1", "BAD"), 0)
        self.assertEqual(result["rows"][0]["status"], "error")
        with self.assertRaises(HTTPException):
            self.publish(result, [2, 3])
        self.assertEqual(self.published(), [])
        other = User(email="another-editor@example.test", password_hash="x")
        self.session.add(other)
        self.session.commit()
        with self.assertRaises(HTTPException):
            bank.read_draft(self.paper["id"], other, self.session)

    def test_shared_question_in_two_papers_preserves_both_printed_references(self):
        self.publish(self.stage(self.rows, 0), [2])
        original, = self.published()
        paper = bank.create_paper(bank.PaperInput(
            issuer="University", title="Retest", subject_code="OLD101", session="2026",
            paper_code="RETEST", exam_year=2026, exam_type="end-sem",
        ), self.editor, self.session)
        self.header = self.header.strip() + ",existing_question_id\n"
        self.paper = paper
        result = self.stage(f"PHY101,PHY101-U1-T1,7(b),Find X,3,1,B,B,Given the equation,,{original.id}\n", 0)
        self.publish(result, [2])
        entries = self.session.scalars(select(ExamPaperEntry).where(ExamPaperEntry.question_id == original.id)
                                      .order_by(ExamPaperEntry.paper_id)).all()
        self.assertEqual([(r.printed_reference, r.marks) for r in entries], [("2(a)", 7), ("7(b)", 3)])
        self.assertEqual(original.question_no, "2(a)")

    def test_concurrent_manual_correction_requires_a_new_review(self):
        published = self.publish(self.stage(self.rows, 0), [2])
        review = self.stage(self.rows.replace("Find X", "Find Y"), published["revision"])
        original, = self.published()
        original.question_text = "A separate manual correction"
        self.session.commit()
        with self.assertRaises(HTTPException) as caught:
            self.publish(review, [2])
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(self.published()[0].question_text, "A separate manual correction")
