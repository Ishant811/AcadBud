import importlib.util
import io
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import College, PDFImportJob, User, PlatformAdmin, Program, Subject, Unit, Topic, Question, AuditEvent
import app.routers.pdf_imports as pdf_router
from app.routers.pdf_imports import upload_pdf, get_pdf_import, list_pdf_imports, review_pdf_import, list_pdf_imports_for_review
from app.schemas.pdf_review import PDFReviewIn

class PDFImportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        college = College(name="PDF College", slug="pdf-college")
        self.db.add(college)
        self.db.flush()
        self.user = User(email="pdf@example.test", password_hash="x", college_id=college.id)
        self.other = User(email="otherpdf@example.test", password_hash="x", college_id=college.id)
        self.admin = User(email="reviewadmin@example.com", password_hash="x", college_id=college.id)
        self.db.add_all([self.user, self.other, self.admin])
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add(program)
        self.db.flush()
        subject = Subject(program_id=program.id, code="PDF101", name="PDF Subject", type="theory")
        self.db.add(subject)
        self.db.flush()
        unit = Unit(subject_id=subject.id, number=1, title="Unit 1")
        self.db.add(unit)
        self.db.flush()
        self.topic = Topic(unit_id=unit.id, code="PDF101-T1", name="Intro")
        self.db.add(self.topic)
        self.db.commit()
        self.tmp = tempfile.TemporaryDirectory()
        self.old_dir = pdf_router.PDF_IMPORT_DIR
        pdf_router.PDF_IMPORT_DIR = Path(self.tmp.name).resolve()
        self.old_vercel = __import__('os').environ.pop("VERCEL", None)

    def tearDown(self):
        pdf_router.PDF_IMPORT_DIR = self.old_dir
        if self.old_vercel is not None:
            __import__('os').environ["VERCEL"] = self.old_vercel
        self.tmp.cleanup()
        self.db.close()
        self.engine.dispose()

    def upload(self, filename="paper.pdf", content=b"%PDF-1.4\nexample", content_type="application/pdf"):
        return UploadFile(filename=filename, file=io.BytesIO(content), headers={"content-type": content_type})

    def test_upload_creates_private_queued_job_and_uses_generated_filename(self):
        job = upload_pdf(self.upload("../../my-paper.pdf"), True, self.user, self.db)
        self.assertEqual(job.status, "queued")
        self.assertEqual(job.original_filename, "my-paper.pdf")
        self.assertTrue(Path(job.storage_path).is_file())
        self.assertNotIn("my-paper", Path(job.storage_path).name)
        self.assertEqual(list_pdf_imports(self.user, self.db)[0].id, job.id)

    def test_requires_explicit_ai_processing_consent(self):
        with self.assertRaises(HTTPException) as error:
            upload_pdf(self.upload(), False, self.user, self.db)
        self.assertEqual(error.exception.status_code, 400)

    def test_rejects_non_pdf_signature_and_wrong_extension(self):
        with self.assertRaises(HTTPException) as signature:
            upload_pdf(self.upload(content=b"not a pdf"), True, self.user, self.db)
        self.assertEqual(signature.exception.status_code, 415)
        with self.assertRaises(HTTPException) as extension:
            upload_pdf(self.upload("paper.txt"), True, self.user, self.db)
        self.assertEqual(extension.exception.status_code, 415)

    def test_enforces_size_limit(self):
        with patch.object(pdf_router, "MAX_PDF_BYTES", 1024):
            with self.assertRaises(HTTPException) as error:
                upload_pdf(self.upload(content=b"%PDF-1.4" + b"x" * 1025), True, self.user, self.db)
            self.assertEqual(error.exception.status_code, 413)

    def test_jobs_are_private_to_the_owner(self):
        job = upload_pdf(self.upload(), True, self.user, self.db)
        with self.assertRaises(HTTPException) as error:
            get_pdf_import(job.id, self.other, self.db)
        self.assertEqual(error.exception.status_code, 404)
        self.assertEqual(list_pdf_imports(self.other, self.db), [])

    def test_review_import_requires_reviewed_fields_and_creates_question_only_after_acceptance(self):
        job = PDFImportJob(user_id=self.user.id, college_id=self.user.college_id, original_filename="paper.pdf", storage_path="/tmp/paper.pdf", status="needs_review", result_summary={"questions": [{"question_text": "What is a matrix?", "question_no": "Q1", "marks": 2}]})
        self.db.add(job)
        self.db.commit()
        body = PDFReviewIn(decisions=[{"candidate_index": 0, "accepted": True, "topic_id": self.topic.id, "exam_year": 2025, "exam_type": "end-sem", "question_no": "Q1", "question_text": "What is a matrix?", "marks": 2, "category": "pyq"}])
        result = review_pdf_import(job.id, body, self.admin, self.db)
        self.assertEqual(result["status"], "imported")
        self.assertEqual(len(result["accepted_question_ids"]), 1)
        question = self.db.get(Question, result["accepted_question_ids"][0])
        self.assertEqual(question.topic_id, self.topic.id)
        self.assertEqual(question.category, "pyq")
        self.assertEqual(question.created_by_user_id, self.admin.id)
        self.assertEqual(self.db.get(PDFImportJob, job.id).result_summary["questions"][0]["review_status"], "accepted")
        self.assertTrue(self.db.scalar(__import__('sqlalchemy').select(AuditEvent.id).where(AuditEvent.action == "pdf_import.reviewed")))


    def test_pdf_review_reuses_question_duplicate_rules(self):
        existing = Question(
            topic_id=self.topic.id, exam_year=2025, exam_type="end-sem", question_no="Q1",
            question_text="Already in bank", marks=2, category="pyq", college=None,
        )
        self.db.add(existing)
        job = PDFImportJob(
            user_id=self.user.id, college_id=self.user.college_id, original_filename="paper.pdf",
            storage_path="/tmp/paper.pdf", status="needs_review",
            result_summary={"questions": [{"question_text": "duplicate candidate"}]},
        )
        self.db.add(job)
        self.db.commit()
        body = PDFReviewIn(decisions=[{
            "candidate_index": 0, "accepted": True, "topic_id": self.topic.id,
            "exam_year": 2025, "exam_type": "end-sem", "question_no": "Q1",
            "question_text": "Reviewed duplicate", "marks": 2, "category": "pyq",
        }])
        with self.assertRaises(HTTPException) as error:
            review_pdf_import(job.id, body, self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(self.db.get(PDFImportJob, job.id).status, "needs_review")
        self.assertEqual(self.db.query(Question).count(), 1)

    def test_review_rejects_out_of_range_candidate_without_changes(self):
        job = PDFImportJob(user_id=self.user.id, college_id=self.user.college_id, original_filename="paper.pdf", storage_path="/tmp/paper.pdf", status="needs_review", result_summary={"questions": [{"question_text": "draft"}]})
        self.db.add(job)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            review_pdf_import(job.id, PDFReviewIn(decisions=[{"candidate_index": 3, "accepted": False}]), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 422)
        self.assertEqual(self.db.get(PDFImportJob, job.id).status, "needs_review")

    def test_admin_review_listing_includes_uploader_without_storage_path(self):
        job = PDFImportJob(user_id=self.user.id, college_id=self.user.college_id, original_filename="private-paper.pdf", storage_path="/secret/path.pdf", status="needs_review", result_summary={"questions": []})
        self.db.add(job)
        self.db.commit()
        rows = list_pdf_imports_for_review("needs_review", 50, self.admin, self.db)
        found = next(row for row in rows if row["id"] == job.id)
        self.assertEqual(found["user_email"], self.user.email)
        self.assertNotIn("storage_path", found)

    def test_partial_review_keeps_job_open_until_every_candidate_is_reviewed(self):
        job = PDFImportJob(user_id=self.user.id, college_id=self.user.college_id, original_filename="paper.pdf", storage_path="/tmp/paper.pdf", status="needs_review", result_summary={"questions": [{"question_text": "one"}, {"question_text": "two"}]})
        self.db.add(job)
        self.db.commit()
        result = review_pdf_import(job.id, PDFReviewIn(decisions=[{"candidate_index": 0, "accepted": False}]), self.admin, self.db)
        self.assertEqual(result["status"], "needs_review")
        self.assertEqual(result["remaining_unreviewed"], 1)
        result = review_pdf_import(job.id, PDFReviewIn(decisions=[{"candidate_index": 1, "accepted": False}]), self.admin, self.db)
        self.assertEqual(result["status"], "reviewed")
        self.assertEqual(result["remaining_unreviewed"], 0)

if __name__ == "__main__":
    unittest.main()
