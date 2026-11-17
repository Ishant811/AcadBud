import csv
import io
from PIL import Image
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.deps import get_current_user
from app.models import ClassMembership, Cohort, College, CollegeAdminGrant, CurriculumPackage, FacultyAssignment, PDFImportJob, PlatformAdmin, Program, Question, QuestionBankContributor, RateLimitBucket, Subject, SyllabusVersion, Topic, Unit, User
from app.routers import images, pdf_imports, questions, subjects, syllabus_versions
from app.services import images as image_service
from app.services.upload_limits import enforce_upload_limit


class UploadSecurityTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.users = {}
        for role in ["student", "other", "cr", "faculty", "contributor", "college_admin", "platform_admin"]:
            self.users[role] = User(email=f"{role}@upload.example", password_hash="unused")
        self.db.add_all(self.users.values())
        self.db.flush()
        college = College(name="Upload test", slug="upload-test")
        self.db.add(college)
        self.db.flush()
        cohort = Cohort(college_id=college.id, branch="CSE", admission_year=2026)
        program = Program(college="Upload test", branch="CSE", year=1, semester=1)
        self.db.add_all([cohort, program])
        self.db.flush()
        subject = Subject(program_id=program.id, code="UP101", name="Upload subject", type="theory")
        self.db.add(subject)
        self.db.flush()
        unit = Unit(subject_id=subject.id, number=1, title="Import unit")
        self.db.add(unit)
        self.db.flush()
        self.db.add(Topic(unit_id=unit.id, code="UP101-T1", name="Import topic"))
        self.db.add_all([
            ClassMembership(user_id=self.users["student"].id, cohort_id=cohort.id, role="student", is_active=True),
            ClassMembership(user_id=self.users["cr"].id, cohort_id=cohort.id, role="cr", is_active=True),
            FacultyAssignment(user_id=self.users["faculty"].id, cohort_id=cohort.id, subject_id=subject.id, is_active=True),
        ])
        admin_id = self.users["platform_admin"].id
        self.db.add_all([
            PlatformAdmin(user_id=admin_id),
            QuestionBankContributor(user_id=self.users["contributor"].id, granted_by_user_id=admin_id),
            CollegeAdminGrant(user_id=self.users["college_admin"].id, college_id=college.id, granted_by_user_id=admin_id),
        ])
        self.db.commit()
        self.actor = None
        app = FastAPI()
        for router in [images.router, pdf_imports.router, pdf_imports.admin_router, syllabus_versions.router, questions.router, subjects.admin_router]:
            app.include_router(router)

        def identity():
            if self.actor is None:
                raise HTTPException(status_code=401, detail="Not authenticated")
            return self.users[self.actor]

        app.dependency_overrides[get_current_user] = identity
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = TestClient(app)
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name).resolve()
        self.storage = patch.object(pdf_imports, "PDF_IMPORT_DIR", self.directory)
        self.storage.start()
        self.environment = patch.dict("os.environ", {"VERCEL": ""})
        self.environment.start()

    def tearDown(self):
        self.client.close()
        self.storage.stop()
        self.environment.stop()
        self.db.close()
        self.engine.dispose()
        self.temp.cleanup()

    def image(self):
        return self.client.post("/images", files={"file": ("../../diagram.png", b"image fixture", "image/png")})

    def pdf(self, content=b"%PDF-1.4\nfixture", consent="true"):
        return self.client.post("/imports/pdf", files={"file": ("../../paper.pdf", content, "application/pdf")}, data={"consent_to_ai_processing": consent})

    def test_image_upload_requires_explicit_global_content_grant(self):
        with patch.object(images, "save_image", return_value="a" * 32 + ".png") as save:
            for role, expected in [(None, 401), ("student", 403), ("cr", 403), ("faculty", 403), ("college_admin", 403)]:
                self.actor = role
                self.assertEqual(self.image().status_code, expected)
            save.assert_not_called()
            self.assertEqual(self.db.scalar(select(func.count()).select_from(RateLimitBucket)), 0)
            for role in ["contributor", "platform_admin"]:
                self.actor = role
                self.assertEqual(self.image().status_code, 201)
            self.assertEqual(save.call_count, 2)

    def test_image_quota_denies_before_storage_and_is_scoped_to_account(self):
        self.actor = "contributor"
        with patch.object(images, "save_image", return_value="a" * 32 + ".png") as save:
            for _ in range(120):
                self.assertEqual(self.image().status_code, 201)
            denied = self.image()
            self.assertEqual(denied.status_code, 429)
            self.assertGreater(int(denied.headers["retry-after"]), 0)
            self.assertEqual(save.call_count, 120)
            self.actor = "platform_admin"
            self.assertEqual(self.image().status_code, 201)

    def test_pdf_quota_limits_rejected_inputs_without_files_or_jobs(self):
        self.actor = "student"
        for _ in range(10):
            self.assertEqual(self.pdf(content=b"invalid").status_code, 415)
        self.assertEqual(self.pdf().status_code, 429)
        self.assertEqual(list(self.directory.iterdir()), [])
        self.assertEqual(self.db.scalar(select(func.count()).select_from(PDFImportJob)), 0)
        self.actor = "other"
        self.assertEqual(self.pdf(consent="false").status_code, 400)

    def test_pdf_daily_budget_survives_hour_changes_and_session_recreation(self):
        user_id = self.users["student"].id
        for hour in range(3):
            with patch("app.services.rate_limiter.time.time", return_value=172800 + hour * 3600):
                for _ in range(10):
                    enforce_upload_limit(self.db, None, user_id, kind="pdf")
        with Session(self.engine) as another_session:
            with patch("app.services.rate_limiter.time.time", return_value=172800 + 3 * 3600):
                with self.assertRaises(HTTPException) as caught:
                    enforce_upload_limit(another_session, None, user_id, kind="pdf")
                self.assertEqual(caught.exception.status_code, 429)

    def test_pdf_reads_are_owner_only_and_never_include_storage_path(self):
        self.assertEqual(self.pdf().status_code, 401)
        self.actor = "student"
        uploaded = self.pdf()
        self.assertEqual(uploaded.status_code, 202)
        job_id = uploaded.json()["id"]
        job = self.db.get(PDFImportJob, job_id)
        self.assertEqual(Path(job.storage_path).parent, self.directory)
        self.assertNotEqual(Path(job.storage_path).name, "paper.pdf")
        own = self.client.get(f"/imports/pdf/{job_id}")
        self.assertEqual(own.status_code, 200)
        self.assertNotIn("storage_path", own.json())
        for role in ["other", "cr", "faculty", "college_admin", "contributor", "platform_admin"]:
            self.actor = role
            self.assertEqual(self.client.get(f"/imports/pdf/{job_id}").status_code, 404)
            self.assertEqual(self.client.get("/imports/pdf").json(), [])

    def test_admin_review_and_curriculum_download_cannot_be_called_by_other_roles(self):
        for role, expected in [(None, 401), ("student", 403), ("cr", 403), ("faculty", 403), ("college_admin", 403), ("contributor", 403), ("platform_admin", 404)]:
            self.actor = role
            self.assertEqual(self.client.get("/admin/curriculum/packages/999/source").status_code, expected)
            review = self.client.post("/imports/pdf/999/review", json={"decisions": [{"candidate_index": 0, "accepted": False}]})
            self.assertEqual(review.status_code, expected)
        for role, expected in [(None, 401), ("student", 403), ("cr", 403), ("faculty", 403), ("college_admin", 403), ("contributor", 403), ("platform_admin", 200)]:
            self.actor = role
            self.assertEqual(self.client.get("/admin/imports/pdf").status_code, expected)

    def test_provider_errors_are_redacted_in_responses_and_cleanup_logs(self):
        provider = Mock()
        provider.upload.side_effect = RuntimeError("sensitive provider diagnostic")
        provider.remove.side_effect = RuntimeError("sensitive provider diagnostic")
        with patch.object(image_service, "SUPABASE_STORAGE_CONFIGURED", True), patch.object(image_service, "_storage_client", return_value=provider):
            self.actor = "contributor"
            output = io.BytesIO()
            with Image.new("RGB", (2, 2), "white") as image:
                image.save(output, format="PNG")
            response = self.client.post("/images", files={"file": ("diagram.png", output.getvalue(), "image/png")})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("sensitive provider diagnostic", response.text)
            with self.assertLogs("app.services.images", level="WARNING") as logs:
                image_service.delete_image_if_unused(self.db, "a" * 32 + ".png")
            self.assertNotIn("sensitive provider diagnostic", str(logs.output))

    def question_csv_text(self, **extra):
        row = {"subject_code": "UP101", "topic_code": "UP101-T1", "exam_year": "2026", "exam_type": "end-sem", "question_no": "Q1", "question_text": "A valid question", "marks": "5", **extra}
        output = io.StringIO(newline="")
        writer = csv.DictWriter(output, fieldnames=list(row))
        writer.writeheader()
        writer.writerow(row)
        return output.getvalue()

    def post_question_csv(self, text):
        return self.client.post("/questions/import-csv", files={"file": ("questions.csv", text.encode(), "text/csv")})

    def test_csv_header_whitespace_cannot_bypass_publication_guard(self):
        self.actor = "contributor"
        response = self.post_question_csv(self.question_csv_text(**{" is_public ": "true"}))
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.db.scalar(select(func.count()).select_from(Question)), 0)
        self.actor = "platform_admin"
        response = self.post_question_csv(self.question_csv_text(**{" is_public ": "true"}))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["created"], 1)
        self.assertTrue(self.db.scalar(select(Question)).is_public)

    def test_question_csv_structural_errors_are_rejected_before_any_row_write(self):
        self.actor = "contributor"
        valid = self.question_csv_text()
        header = valid.splitlines()[0]
        examples = [
            valid + '"unterminated', valid + "wrong,width\n",
            self.question_csv_text(**{" question_text ": "ambiguous"}),
            valid + "\n".join([valid.splitlines()[1]] * 500),
            header + "\n",
        ]
        for text in examples:
            response = self.post_question_csv(text)
            self.assertIn(response.status_code, {413, 422})
            self.assertEqual(self.db.scalar(select(func.count()).select_from(Question)), 0)

    def test_question_csv_preserves_partial_success_without_echoing_schema_input(self):
        self.actor = "contributor"
        row = self.question_csv_text(question_type="sensitive-invalid-type", answer_text="private answer fixture")
        header, invalid = row.splitlines()
        valid = next(csv.reader([invalid]))
        valid[4] = "Q2"
        valid[-2] = "descriptive"
        output = io.StringIO(newline="")
        csv.writer(output).writerow(valid)
        response = self.post_question_csv(header + "\n" + invalid + "\n" + output.getvalue())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["created"], 1)
        self.assertEqual(response.json()["errors"][0]["row"], 2)
        self.assertNotIn("private answer fixture", response.text)
        self.assertNotIn("sensitive-invalid-type", response.text)

    def test_import_routes_retain_actual_role_guards(self):
        for role in [None, "student", "cr", "faculty", "college_admin", "contributor", "platform_admin"]:
            self.actor = role
            for path in ["/admin/curriculum/import-csv", "/admin/curriculum/packages/preview", "/admin/curriculum/packages/import", "/questions/import-csv"]:
                allowed = role == "platform_admin" or (role == "contributor" and path == "/questions/import-csv")
                filename = "source.zip" if "packages" in path else "source.csv"
                response = self.client.post(path, files={"file": (filename, b"invalid")}, data={"expected_sha256": "0" * 64})
                if not allowed:
                    self.assertEqual(response.status_code, 401 if role is None else 403)
                else:
                    self.assertIn(response.status_code, {200, 422})
        self.assertEqual(self.db.scalar(select(func.count()).select_from(Question)), 0)
        self.assertEqual(self.db.scalar(select(func.count()).select_from(CurriculumPackage)), 0)

    def test_import_quotas_are_separate_and_prevent_parsing_and_catalogue_writes(self):
        self.actor = "platform_admin"
        cases = [("/questions/import-csv", 30, "source.csv"), ("/admin/curriculum/import-csv", 30, "source.csv"), ("/admin/curriculum/packages/preview", 60, "source.zip"), ("/admin/curriculum/packages/import", 20, "source.zip")]
        for path, limit, filename in cases:
            for _ in range(limit):
                response = self.client.post(path, files={"file": (filename, b"invalid")}, data={"expected_sha256": "0" * 64})
                self.assertNotEqual(response.status_code, 429)
            with patch("app.services.curriculum_packages.parse_package") as parse:
                response = self.client.post(path, files={"file": (filename, b"invalid")}, data={"expected_sha256": "0" * 64})
                self.assertEqual(response.status_code, 429)
                self.assertGreater(int(response.headers["retry-after"]), 0)
                parse.assert_not_called()
        for model in [Question, CurriculumPackage, SyllabusVersion]:
            self.assertEqual(self.db.scalar(select(func.count()).select_from(model)), 0)
