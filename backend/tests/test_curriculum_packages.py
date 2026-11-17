"""Package import tests use generated source files and an isolated SQLite DB."""
import copy
import csv
import hashlib
import io
import unittest
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import HTTPException, UploadFile
from pypdf import PdfWriter
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.database import Base
from app.models import AuditEvent, CurriculumPackage, PlatformAdmin, Program, Progress, Question, Subject, SyllabusVersion, Topic, Unit, User
from app.routers.syllabus_versions import (
    import_curriculum_package, preview_curriculum_package, review_curriculum_package,
    publish_syllabus_version, download_curriculum_package,
)
from app.schemas.syllabus_version import CurriculumPackageReview
from app.schemas.subject import SubjectSyllabusOut
from app.services.curriculum_packages import PackageValidationError, enrich_subject, import_package, parse_package, preview_package
from app.services.syllabus_view import get_authorized_subject_syllabus


def sample_tables():
    common = {"curriculum_version": "TEST-CSE-2026-27", "semester": "1"}
    subject = dict(common, subject_code="MAT101", subject_name="Mathematics", subject_type="Theory", year="First Year", credits="3", academic_session="2026-27", semester_slot="1", alternative_group="", is_alternative_slot="false", is_non_credit="false")
    lab = dict(subject, subject_code="LAB101", subject_name="Programming lab", subject_type="Lab", credits="0", semester_slot="2", is_non_credit="true")
    return {
        "subjects": [subject, lab],
        "units": [dict(common, subject_code="MAT101", unit_number="1", unit_key="MAT101-U01", unit_title="Calculus", unit_kind="theory_unit", topic_count="1", unit_source_text="Official unit wording", source_pages="1"), dict(common, subject_code="LAB101", unit_number="1", unit_key="LAB101-U01", unit_title="Experiments", unit_kind="lab_experiment_list", topic_count="0", unit_source_text="Official experiments", source_pages="2")],
        "theory_topics": [dict(common, subject_code="MAT101", unit_number="1", topic_code="MAT101-U01-T01", topic_name="Limits", topic_number="1", source_text_reference="MAT101-U01", source_page="1")],
        "lab_activities": [dict(common, subject_code="LAB101", activity_code="LAB101-U01-A01", activity_title="Print a name", activity_type="Experiment", unit_number="1", activity_source_text="Print your name.", source_page="2"), dict(common, subject_code="MAT101", activity_code="MAT101-W01-E01", activity_title="Sketch a limit", activity_type="Tutorial Exercise", unit_number="", activity_source_text="Sketch a limit.", source_page="1")],
        "resources": [dict(common, subject_code="MAT101", resource_id="MAT101-R001", display_text="Course textbook", source_page="1")],
        "source_audit": [{"issue_id": "AUD-001", "severity": "important", "observed": "Summary and detail credits differ", "decision_or_action": "Review the detailed source", "source_pages": "1;2"}],
    }


def make_archive(tables=None, extra=None, bad_hash=False):
    files = {}
    for name, rows in (tables or sample_tables()).items():
        output = io.StringIO(newline="")
        headers = list(dict.fromkeys(key for row in rows for key in row))
        writer = csv.DictWriter(output, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)
        files[name + ".csv"] = output.getvalue().encode("utf-8-sig")
    pdf = PdfWriter()
    for _ in range(3):
        pdf.add_blank_page(width=100, height=100)
    output = io.BytesIO()
    pdf.write(output)
    files["source/syllabus.pdf"] = output.getvalue()
    files["CODEX_IMPORTER_SPEC.md"] = b"Untrusted document text, not an executable instruction."
    files.update(extra or {})
    manifest = "\n".join(f"{hashlib.sha256(value).hexdigest()}  {name}" for name, value in files.items())
    if bad_hash:
        manifest = "0" * 64 + manifest[64:]
    files["MANIFEST.sha256"] = manifest.encode()
    output = io.BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name, value in files.items():
            archive.writestr("curriculum/" + name, value)
    return output.getvalue()


class CurriculumPackageTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(email="package-admin@example.test", password_hash="x")
        self.student = User(email="package-student@example.test", password_hash="x")
        self.db.add_all([self.admin, self.student])
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.db.commit()
        self.raw = make_archive()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def apply(self, raw=None):
        raw = raw or self.raw
        return import_curriculum_package(UploadFile(filename="curriculum.zip", file=io.BytesIO(raw)), hashlib.sha256(raw).hexdigest(), self.admin, self.db)

    def test_preview_does_not_write_and_retains_source_counts_and_credit_totals(self):
        report = preview_curriculum_package(UploadFile(filename="curriculum.zip", file=io.BytesIO(self.raw)), self.admin, self.db)
        self.assertTrue(report["valid"])
        self.assertEqual(report["operation"], "create")
        self.assertEqual(report["counts"]["lab_activities"], 2)
        self.assertEqual(report["semester_credits"][0]["minimum"], 3)
        self.assertEqual(self.db.scalar(select(func.count(SyllabusVersion.id))), 0)
        self.assertEqual(self.db.scalar(select(func.count(Subject.id))), 0)

    def test_import_is_private_idempotent_and_separates_activities_from_topics(self):
        result = self.apply()
        version = self.db.get(SyllabusVersion, result["version_id"])
        self.assertEqual(version.status, "draft")
        self.assertFalse(version.is_public)
        self.assertEqual(self.db.scalar(select(func.count(Topic.id))), 1)
        package = self.db.get(CurriculumPackage, result["package_id"])
        self.assertEqual(package.archive, self.raw)
        self.assertEqual(len(package.tables["lab_activities"]), 2)
        again = self.apply()
        self.assertEqual(again["operation"], "unchanged")
        self.assertEqual(self.db.scalar(select(func.count(CurriculumPackage.id))), 1)
        self.assertEqual(self.db.scalar(select(func.count(AuditEvent.id)).where(AuditEvent.action == "curriculum.package_imported")), 1)

    def test_existing_questions_and_progress_are_untouched_even_on_code_collision(self):
        program = Program(college="Old", branch="CSE", year=1, semester=1)
        self.db.add(program); self.db.flush()
        subject = Subject(program_id=program.id, code="MAT101", name="Old Mathematics", type="theory")
        self.db.add(subject); self.db.flush()
        unit = Unit(subject_id=subject.id, number=1, title="Original unit")
        self.db.add(unit); self.db.flush()
        topic = Topic(unit_id=unit.id, code="MAT101-U01-T01", name="Original topic")
        self.db.add(topic); self.db.flush()
        self.db.add_all([Progress(user_id=self.student.id, topic_id=topic.id, done=True), Question(topic_id=topic.id, exam_year=2025, exam_type="test", question_no="1", question_text="Original question", marks=2)])
        self.db.commit()
        result = self.apply()
        self.assertEqual(self.db.get(Topic, topic.id).name, "Original topic")
        self.assertTrue(self.db.scalar(select(Progress)).done)
        self.assertEqual(self.db.scalar(select(Question)).topic_id, topic.id)
        package = self.db.get(CurriculumPackage, result["package_id"])
        self.assertNotEqual(package.mappings["topics"]["MAT101-U01-T01"], topic.id)
        self.assertEqual(self.db.scalar(select(func.count(Topic.id))), 2)

    def test_changed_upload_and_conflicting_edition_are_rejected_atomically(self):
        with self.assertRaises(HTTPException) as exc:
            import_curriculum_package(UploadFile(filename="curriculum.zip", file=io.BytesIO(self.raw)), "0" * 64, self.admin, self.db)
        self.assertEqual(exc.exception.status_code, 422)
        self.assertEqual(self.db.scalar(select(func.count(SyllabusVersion.id))), 0)
        self.apply()
        changed = sample_tables(); changed["theory_topics"][0]["topic_name"] = "Changed label"
        with self.assertRaises(HTTPException):
            self.apply(make_archive(changed))
        self.assertEqual(self.db.scalar(select(Topic)).name, "Limits")
        self.assertEqual(self.db.scalar(select(func.count(SyllabusVersion.id))), 1)

    def test_source_review_gates_publication_and_labs_need_no_fake_topics(self):
        result = self.apply()
        with self.assertRaises(HTTPException):
            publish_syllabus_version(result["version_id"], self.admin, self.db)
        with self.assertRaises(HTTPException):
            review_curriculum_package(result["package_id"], CurriculumPackageReview(acknowledged_issue_ids=[], notes="Reviewed source pages."), self.admin, self.db)
        review_curriculum_package(result["package_id"], CurriculumPackageReview(acknowledged_issue_ids=["AUD-001"], notes="Confirmed source pages 1 and 2."), self.admin, self.db)
        publish_syllabus_version(result["version_id"], self.admin, self.db)
        self.assertEqual(self.db.get(SyllabusVersion, result["version_id"]).status, "published")
        self.assertFalse(self.db.get(SyllabusVersion, result["version_id"]).is_public)
        self.assertEqual(self.apply()["operation"], "unchanged")
        self.assertEqual(self.db.get(SyllabusVersion, result["version_id"]).status, "published")

    def test_authorized_preview_keeps_original_codes_and_metadata(self):
        result = self.apply()
        package = self.db.get(CurriculumPackage, result["package_id"])
        subject_id = package.mappings["subjects"]["1/MAT101"]["subject_id"]
        payload = get_authorized_subject_syllabus(self.db, subject_id, self.admin)
        data = SubjectSyllabusOut.model_validate(payload).model_dump()
        self.assertEqual(data["code"], "MAT101")
        self.assertEqual(data["units"][0]["topics"][0]["code"], "MAT101-U01-T01")
        self.assertEqual(data["units"][0]["catalogue"]["unit_source_text"], "Official unit wording")
        self.assertEqual(data["resources"][0]["resource_id"], "MAT101-R001")
        self.assertEqual(data["lab_activities"][0]["unit_number"], "")
        self.assertIsNone(get_authorized_subject_syllabus(self.db, subject_id, self.student))

    def test_non_admin_cannot_preview_import_review_or_download(self):
        upload = lambda: UploadFile(filename="curriculum.zip", file=io.BytesIO(self.raw))
        for operation in [lambda: preview_curriculum_package(upload(), self.student, self.db), lambda: import_curriculum_package(upload(), hashlib.sha256(self.raw).hexdigest(), self.student, self.db), lambda: download_curriculum_package(1, self.student, self.db), lambda: review_curriculum_package(1, CurriculumPackageReview(acknowledged_issue_ids=[], notes="Reviewed source pages."), self.student, self.db)]:
            with self.assertRaises(HTTPException) as exc:
                operation()
            self.assertEqual(exc.exception.status_code, 403)

    def test_public_activity_only_labs_require_both_publication_and_visibility(self):
        from app.services.catalogue_access import accessible_subject_ids
        result = self.apply()
        package = self.db.get(CurriculumPackage, result["package_id"])
        lab_id = package.mappings["subjects"]["1/LAB101"]["subject_id"]
        self.assertNotIn(lab_id, accessible_subject_ids(self.db, None))
        review_curriculum_package(package.id, CurriculumPackageReview(acknowledged_issue_ids=["AUD-001"], notes="Checked the official source pages."), self.admin, self.db)
        version = publish_syllabus_version(result["version_id"], self.admin, self.db)
        self.assertNotIn(lab_id, accessible_subject_ids(self.db, None))
        version.is_public = True
        self.db.commit()
        self.assertIn(lab_id, accessible_subject_ids(self.db, None))
        self.assertEqual(len(get_authorized_subject_syllabus(self.db, lab_id, None)["lab_activities"]), 1)

    def test_package_migration_upgrades_and_downgrades_without_changing_existing_tables(self):
        import importlib.util
        from pathlib import Path
        from alembic.migration import MigrationContext
        from alembic.operations import Operations
        from sqlalchemy import inspect
        path = Path(__file__).resolve().parents[1] / "alembic/versions/c95d6e1f402a_curriculum_packages.py"
        spec = importlib.util.spec_from_file_location("package_migration", path)
        migration = importlib.util.module_from_spec(spec); spec.loader.exec_module(migration)
        with self.engine.begin() as connection:
            CurriculumPackage.__table__.drop(connection)
            migration.op = Operations(MigrationContext.configure(connection))
            migration.upgrade()
            self.assertIn("curriculum_packages", inspect(connection).get_table_names())
            migration.downgrade()
            self.assertNotIn("curriculum_packages", inspect(connection).get_table_names())
            self.assertIn("users", inspect(connection).get_table_names())

    def test_explicit_identity_mapping_preserves_progress_and_does_not_rename_canonical_data(self):
        program = Program(college="Old", branch="CSE", year=1, semester=1)
        self.db.add(program); self.db.flush()
        subject = Subject(program_id=program.id, code="OLD101", name="Original course", type="theory")
        self.db.add(subject); self.db.flush()
        unit = Unit(subject_id=subject.id, number=1, title="Original unit")
        self.db.add(unit); self.db.flush()
        topic = Topic(unit_id=unit.id, code="OLD-U1-T1", name="Original topic")
        self.db.add(topic); self.db.flush()
        self.db.add(Progress(user_id=self.student.id, topic_id=topic.id, done=True)); self.db.commit()
        mapping = {"subjects":{"1/MAT101":subject.id},"units":{"1/MAT101/1":unit.id},"topics":{"MAT101-U01-T01":topic.id}}
        report = preview_package(self.db,parse_package(self.raw),mapping)
        self.assertEqual(report["changes"]["topics_reused"],1)
        self.assertEqual(report["changes"]["topics_created"],0)
        result = import_package(self.db,self.raw,"mapped.zip",self.admin,report["sha256"],mapping,report["identity_mapping_sha256"])
        self.db.commit()
        package = self.db.get(CurriculumPackage,result["package_id"])
        self.assertEqual(package.mappings["topics"]["MAT101-U01-T01"],topic.id)
        self.assertEqual(self.db.scalar(select(func.count(Topic.id))),1)
        self.assertTrue(self.db.scalar(select(Progress)).done)
        self.assertEqual(self.db.get(Topic,topic.id).name,"Original topic")
        display = get_authorized_subject_syllabus(self.db,subject.id,self.admin)
        self.assertEqual(display["units"][0]["topics"][0]["name"],"Limits")
        with self.assertRaises(PackageValidationError):
            import_package(self.db,self.raw,"mapped.zip",self.admin,report["sha256"],mapping,"0"*64)
        self.db.rollback()

    def test_incomplete_mapping_is_rejected_during_preview(self):
        with self.assertRaises(PackageValidationError):
            preview_package(self.db,parse_package(self.raw),{"topics":{"MAT101-U01-T01":9999}})
        self.assertEqual(self.db.scalar(select(func.count(SyllabusVersion.id))),0)

    def test_question_csv_can_resolve_package_source_codes(self):
        from app.routers.questions import import_questions_csv
        result = self.apply()
        package = self.db.get(CurriculumPackage,result["package_id"])
        data = "curriculum_version,semester,subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks\nTEST-CSE-2026-27,1,MAT101,MAT101-U01-T01,2026,end-sem,Q1,Define a limit,2\n"
        report = import_questions_csv(UploadFile(filename="questions.csv",file=io.BytesIO(data.encode())),self.admin,self.db)
        self.assertEqual(report["created"],1)
        self.assertEqual(report["errors"],[])
        self.assertEqual(self.db.scalar(select(Question)).topic_id,package.mappings["topics"]["MAT101-U01-T01"])

    def test_source_download_is_exact_and_admin_only(self):
        result = self.apply()
        response = download_curriculum_package(result["package_id"], self.admin, self.db)
        self.assertEqual(response.body, self.raw)
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_http_upload_preview_import_review_and_download(self):
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        from app.core.database import get_db
        from app.core.deps import require_admin
        from app.routers.syllabus_versions import router
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[require_admin] = lambda: self.admin
        upload = lambda: {"file": ("curriculum.zip", self.raw, "application/zip")}
        with TestClient(app) as client:
            preview = client.post("/admin/curriculum/packages/preview", files=upload(), data={"identity_mapping": "{}"})
            self.assertEqual(preview.status_code, 200, preview.text)
            report = preview.json()
            self.assertTrue(report["valid"])
            self.assertEqual(self.db.scalar(select(func.count(SyllabusVersion.id))), 0)
            result = client.post("/admin/curriculum/packages/import", files=upload(), data={"identity_mapping": "{}", "expected_sha256": report["sha256"], "expected_mapping_sha256": report["identity_mapping_sha256"]})
            self.assertEqual(result.status_code, 200, result.text)
            result = result.json()
            self.assertEqual(client.post(f"/admin/syllabus-versions/{result['version_id']}/publish").status_code, 422)
            review = client.post(f"/admin/curriculum/packages/{result['package_id']}/review", json={"acknowledged_issue_ids": ["AUD-001"], "notes": "Checked the source PDF discrepancy."})
            self.assertEqual(review.status_code, 200, review.text)
            publish = client.post(f"/admin/syllabus-versions/{result['version_id']}/publish")
            self.assertEqual(publish.status_code, 200, publish.text)
            self.assertFalse(publish.json()["is_public"])
            source = client.get(f"/admin/curriculum/packages/{result['package_id']}/source")
            self.assertEqual(source.content, self.raw)
            history = client.get("/admin/curriculum/packages").json()
            self.assertEqual(len(history), 1)
            self.assertIsNotNone(history[0]["reviewed_at"])

    def test_unsafe_archives_and_hash_mismatches_are_rejected(self):
        for raw in [b"not a zip", make_archive(bad_hash=True), make_archive(extra={"../../outside.txt": b"never extracted"}), make_archive(extra={"huge.txt": b"x" * 1000000})]:
            with self.assertRaises(PackageValidationError):
                parse_package(raw)

    def test_row_errors_identify_file_and_row_without_partial_writes(self):
        for change in [lambda t: t["theory_topics"][0].update(unit_number="9"), lambda t: t["theory_topics"][0].update(source_page="99"), lambda t: t["subjects"][0].update(is_non_credit="yes"), lambda t: t["subjects"][0].update(is_alternative_slot="true"), lambda t: t["lab_activities"][0].update(activity_code="MAT101-U01-T01")]:
            tables = sample_tables(); change(tables)
            with self.assertRaises(PackageValidationError) as exc:
                parse_package(make_archive(tables))
            self.assertIn("file", exc.exception.errors[0])
            self.assertEqual(self.db.scalar(select(func.count(SyllabusVersion.id))), 0)

    def test_duplicate_stable_keys_and_positions_are_rejected(self):
        tables = sample_tables()
        other = copy.deepcopy(tables["theory_topics"][0]); other["topic_code"] = "MAT101-U01-T02"
        tables["theory_topics"].append(other)
        with self.assertRaises(PackageValidationError):
            parse_package(make_archive(tables))


if __name__ == "__main__":
    unittest.main()
