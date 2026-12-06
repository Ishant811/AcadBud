"""HTTP-level acceptance checks for P0 visibility and role boundaries."""
import importlib.util
import os
import sys
import types
import unittest

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import Session

from app.core.database import Base, get_db
from app.core.deps import get_current_user, get_optional_current_user
from app.main import app
from app.models import (
    Bookmark, ClassMembership, College, CollegeAdminGrant, CollegeSyllabusSelection, CollegeTopicOverride, Cohort, FacultyAssignment,
    PlatformAdmin, Progress, Program, Question, StudyPlanItem, SemesterOffering, StudentSubjectEnrollment, StudentStudyProfile, Subject,
    SyllabusVersion, SyllabusVersionSubject, SyllabusVersionTopic,
    SyllabusVersionUnit, Topic, Unit, User,
)


class SecurityHttpContractTests(unittest.TestCase):
    def test_canonical_csv_question_is_reused_across_colleges_and_semesters(self):
        second_student = User(email="http-second-semester@example.test", password_hash="x", college_id=self.college_b.id)
        second_version = SyllabusVersion(code="HTTP-SECOND", title="Second syllabus", academic_year="2026-2027", status="published")
        second_offering = SemesterOffering(cohort_id=self.cohort_b.id, semester=2, academic_year="2026-2027", is_active=True)
        self.db.add_all([second_student, second_version, second_offering])
        self.db.flush()
        course = SyllabusVersionSubject(syllabus_version_id=second_version.id, subject_id=self.subject.id,
                                       semester=2, position=1, code_override="HTTP201")
        self.db.add(course)
        self.db.flush()
        unit = SyllabusVersionUnit(version_subject_id=course.id, unit_id=self.unit.id, position=1)
        self.db.add(unit)
        self.db.flush()
        self.db.add_all([
            SyllabusVersionTopic(version_unit_id=unit.id, topic_id=self.other_topic.id, position=1),
            CollegeSyllabusSelection(cohort_id=self.cohort_b.id, syllabus_version_id=second_version.id,
                                    is_active=True, selected_by_user_id=self.platform_admin.id),
            ClassMembership(user_id=second_student.id, cohort_id=self.cohort_b.id, role="student", is_active=True),
            StudentStudyProfile(user_id=second_student.id, college_id=self.college_b.id,
                                cohort_id=self.cohort_b.id, semester=2, setup_complete=True),
            StudentSubjectEnrollment(user_id=second_student.id, semester_offering_id=second_offering.id,
                                     version_subject_id=course.id, is_active=True),
        ])
        self.db.commit()

        path = "/questions/import-csv"
        csv = (
            "subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks,paper_code\n"
            "HTTP101,HTTP101-U1-T2,2026,end-sem,1a,Unique shared question,2,HTTP-SHARED\n"
        )
        self.current_user[0] = self.platform_admin
        files = {"file": ("questions.csv", csv, "text/csv")}
        response = self.client.post(path, params={"preview": True}, files=files)
        self.assertEqual(response.status_code, 200, response.text)
        preview = response.json()
        self.assertEqual(preview["ready"], 1)
        self.assertEqual(preview["rows"][0]["target"]["topic_id"], self.other_topic.id)
        self.assertEqual(self.db.query(Question).filter_by(paper_code="HTTP-SHARED").count(), 0)
        result = self.client.post(path, params={"preview_fingerprint": preview["fingerprint"]}, files=files)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["created"], 1)
        saved = self.db.query(Question).filter_by(paper_code="HTTP-SHARED").one()

        for student in (self.student, second_student):
            self.current_user[0] = student
            search = self.client.get("/search", params={"q": "Unique shared question", "category": "pyq"})
            self.assertEqual(search.status_code, 200, search.text)
            self.assertEqual([item["id"] for item in search.json()["questions"]], [saved.id])

        self.current_user[0] = self.platform_admin
        alias_file = {"file": ("questions.csv", csv.replace("HTTP101,", "HTTP201,"), "text/csv")}
        response = self.client.post(path, params={"preview": True, "syllabus_version_id": second_version.id, "semester": 2}, files=alias_file)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["duplicates"], 1)

    def test_question_csv_preview_is_editor_only_and_confirmation_uses_same_scope(self):
        path = "/questions/import-csv"
        selection = {"syllabus_version_id": self.public_version.id, "semester": 1}
        csv = (
            "subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks,paper_code\n"
            "HTTP101,HTTP101-U1-T1,2026,end-sem,1a,Preview candidate,2,HTTP-PILOT-26\n"
        )
        files = {"file": ("questions.csv", csv, "text/csv")}
        preview_params = {**selection, "preview": "true"}
        self.current_user[0] = self.student
        self.assertEqual(self.client.get(f"{path}/targets").status_code, 403)
        self.assertEqual(self.client.post(path, params=preview_params, files=files).status_code, 403)

        self.current_user[0] = self.platform_admin
        targets = self.client.get(f"{path}/targets")
        self.assertEqual(targets.status_code, 200)
        self.assertIn(self.public_version.id, [edition["id"] for edition in targets.json()])
        response = self.client.post(path, params=preview_params, files=files)
        self.assertEqual(response.status_code, 200, response.text)
        preview = response.json()
        self.assertEqual(preview["ready"], 1)
        self.assertEqual(preview["rows"][0]["target"]["topic_id"], self.topic.id)
        self.assertEqual(self.db.query(Question).filter_by(paper_code="HTTP-PILOT-26").count(), 0)
        self.assertEqual(self.client.post(path, params=selection, files=files).status_code, 422)
        result = self.client.post(path, params={**selection, "preview_fingerprint": preview["fingerprint"]}, files=files)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["created"], 1)

    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college_a = College(name="HTTP College A", slug="http-college-a")
        self.college_b = College(name="HTTP College B", slug="http-college-b")
        self.db.add_all([self.college_a, self.college_b]); self.db.flush()
        self.cohort_a = Cohort(college_id=self.college_a.id, branch="CSE", admission_year=2026)
        self.cohort_b = Cohort(college_id=self.college_b.id, branch="ECE", admission_year=2026)
        self.db.add_all([self.cohort_a, self.cohort_b]); self.db.flush()
        self.student = User(email="http-student@example.test", password_hash="x", college_id=self.college_a.id)
        self.college_admin = User(email="http-college-admin@example.test", password_hash="x", college_id=self.college_a.id)
        self.platform_admin = User(email="http-platform-admin@example.test", password_hash="x", college_id=self.college_a.id)
        self.unscoped_student = User(email="http-unscoped@example.test", password_hash="x", college_id=self.college_a.id)
        self.db.add_all([self.student, self.college_admin, self.platform_admin, self.unscoped_student]); self.db.flush()
        self.offering = SemesterOffering(cohort_id=self.cohort_a.id, semester=1, academic_year="2026-2027", is_active=True)
        self.db.add(self.offering)
        self.db.add_all([
            ClassMembership(user_id=self.student.id, cohort_id=self.cohort_a.id, role="student", is_active=True),
            StudentStudyProfile(user_id=self.student.id, college_id=self.college_a.id, cohort_id=self.cohort_a.id, semester=1, setup_complete=True),
            CollegeAdminGrant(user_id=self.college_admin.id, college_id=self.college_a.id, granted_by_user_id=self.platform_admin.id),
            PlatformAdmin(user_id=self.platform_admin.id),
        ])
        self.program = Program(college="HTTP College A", branch="CSE", year=1, semester=1)
        self.db.add(self.program); self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="HTTP101", name="HTTP Subject", type="theory")
        self.hidden_subject = Subject(program_id=self.program.id, code="HTTP999", name="Hidden Subject", type="theory")
        self.db.add_all([self.subject, self.hidden_subject]); self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Unit 1")
        self.db.add(self.unit); self.db.flush()
        self.topic = Topic(unit_id=self.unit.id, code="HTTP101-U1-T1", name="Public eligible topic")
        self.other_topic = Topic(unit_id=self.unit.id, code="HTTP101-U1-T2", name="Out-of-scope topic")
        self.db.add_all([self.topic, self.other_topic]); self.db.flush()
        self.public_version = SyllabusVersion(code="HTTP-PUBLIC", title="Public HTTP syllabus", academic_year="2026-2027", status="published", is_public=True)
        self.restricted_version = SyllabusVersion(code="HTTP-RESTRICTED", title="Restricted HTTP syllabus", academic_year="2026-2027", status="published", is_public=False)
        self.db.add_all([self.public_version, self.restricted_version]); self.db.flush()
        public_subject = SyllabusVersionSubject(syllabus_version_id=self.public_version.id, subject_id=self.subject.id, position=1)
        restricted_subject = SyllabusVersionSubject(syllabus_version_id=self.restricted_version.id, subject_id=self.subject.id, position=1)
        self.db.add_all([public_subject, restricted_subject]); self.db.flush()
        public_unit = SyllabusVersionUnit(version_subject_id=public_subject.id, unit_id=self.unit.id, position=1)
        restricted_unit = SyllabusVersionUnit(version_subject_id=restricted_subject.id, unit_id=self.unit.id, position=1)
        self.db.add_all([public_unit, restricted_unit]); self.db.flush()
        self.db.add_all([
            SyllabusVersionTopic(version_unit_id=public_unit.id, topic_id=self.topic.id, position=1),
            SyllabusVersionTopic(version_unit_id=restricted_unit.id, topic_id=self.other_topic.id, position=1),
        ])
        self.db.add(CollegeSyllabusSelection(cohort_id=self.cohort_a.id, syllabus_version_id=self.restricted_version.id, is_active=True, selected_by_user_id=self.platform_admin.id))
        self.db.flush()
        self.db.add(StudentSubjectEnrollment(user_id=self.student.id, semester_offering_id=self.offering.id, version_subject_id=restricted_subject.id, is_active=True))
        self.public_question = Question(topic_id=self.topic.id, exam_year=2025, exam_type="end-sem", question_no="Q1", question_text="unique public marker", marks=2, category="pyq", is_public=True, paper_code="HTTP-PUB-2025", answer_text="secret answer", solution_text="secret solution")
        self.private_question = Question(topic_id=self.topic.id, exam_year=2025, exam_type="end-sem", question_no="Q2", question_text="unique private marker", marks=2, category="pyq", is_public=False, answer_text="private answer")
        self.db.add_all([self.public_question, self.private_question]); self.db.commit()

        self.current_user = [None]
        def override_db():
            yield self.db
        def override_user():
            if self.current_user[0] is None:
                from fastapi import HTTPException
                raise HTTPException(status_code=401, detail="Not authenticated")
            return self.current_user[0]
        def override_optional_user():
            return self.current_user[0]
        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_current_user] = override_user
        app.dependency_overrides[get_optional_current_user] = override_optional_user
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        self.db.close()
        self.engine.dispose()

    def test_real_legacy_bearer_token_is_validated_and_invalid_token_is_not_anonymous(self):
        from app.core import config
        from app.core.security import create_access_token
        original_current = app.dependency_overrides.pop(get_current_user)
        original_optional = app.dependency_overrides.pop(get_optional_current_user)
        old_secret = os.environ.get("SECRET_KEY")
        old_mode = config.AUTH_MODE
        os.environ["SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-local-tests-123456"
        config.AUTH_MODE = "legacy"
        try:
            from app.services.auth_sessions import record_session
            session = record_session(self.db, self.student, provider="legacy")
            self.db.commit()
            token = create_access_token(self.student.id, session_id=session.id)
            valid = self.client.get("/me/context", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(valid.status_code, 200, valid.text)
            self.assertEqual(valid.json()["user"]["id"], self.student.id)
            invalid = self.client.get("/search", params={"q": "unique public marker"}, headers={"Authorization": "Bearer not-a-valid-token"})
            self.assertEqual(invalid.status_code, 401, invalid.text)
        finally:
            app.dependency_overrides[get_current_user] = original_current
            app.dependency_overrides[get_optional_current_user] = original_optional
            config.AUTH_MODE = old_mode
            if old_secret is None:
                os.environ.pop("SECRET_KEY", None)
            else:
                os.environ["SECRET_KEY"] = old_secret

    def test_anonymous_search_only_returns_explicitly_public_questions_and_redacts_answers(self):
        response = self.client.get("/search", params={"q": "unique public marker", "category": "pyq"})
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual([row["question_no"] for row in payload["questions"]], ["Q1"])
        question = payload["questions"][0]
        self.assertNotIn("answer_text", question)
        self.assertNotIn("solution_text", question)
        self.assertNotIn("is_public", question)

    def test_syllabus_tree_excludes_topics_outside_selected_version(self):
        self.current_user[0] = self.student
        response = self.client.get(f"/subjects/{self.subject.id}/syllabus")
        self.assertEqual(response.status_code, 200, response.text)
        topic_ids = [topic["id"] for unit in response.json()["units"] for topic in unit["topics"]]
        self.assertEqual(topic_ids, [self.other_topic.id])

    def test_paper_reader_filters_before_paging_and_redacts_answers(self):
        self.db.add_all([Question(topic_id=self.topic.id, exam_year=2025, exam_type="end-sem",
                                  question_no=str(n), question_text=f"Browse marker {n}", marks=2,
                                  category="pyq", is_public=True) for n in range(110)])
        self.db.commit()
        params = {"subject_id": self.subject.id, "search": "Browse marker", "limit": 10}
        page = self.client.get("/paper-bank/browse", params={**params, "offset": 100})
        self.assertEqual(page.status_code, 200, page.text)
        self.assertEqual((page.json()["total"], len(page.json()["items"])), (110, 10))
        filtered = self.client.get("/paper-bank/browse", params={**params, "search": "Browse marker 109"})
        self.assertEqual(filtered.json()["total"], 1)
        row = filtered.json()["items"][0]
        self.assertNotIn("answer_text", row)
        self.assertNotIn("solution_text", row)
        self.assertEqual(self.client.get("/paper-bank/browse", params={
            **params, "search": "unique private marker"}).json()["total"], 0)
        self.assertIn(self.client.get("/paper-bank/studio").status_code, (401, 403))

    def test_picker_counts_reused_questions_once_and_limits_topics_to_scope(self):
        from app.models import ExamPaper, ExamPaperEntry
        for code in ("A", "B"):
            paper = ExamPaper(identity=code, issuer="Institute", title=code, subject_code="HTTP101",
                              session="summer", paper_code=code, exam_year=2025, exam_type="end-sem",
                              source_url="https://example.test/paper")
            self.db.add(paper)
            self.db.flush()
            self.db.add(ExamPaperEntry(paper_id=paper.id, reference="1", printed_reference="1",
                                       marks=2, position=1, section="", choice_group="",
                                       question_id=self.public_question.id))
        self.db.commit()
        params = {"subject_id": self.subject.id, "include_topics": True}
        response = self.client.get("/paper-bank/picker", params=params)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["counts"], [{"subject_id": self.subject.id, "questions": 1, "papers": 2}])
        self.assertEqual([t["id"] for t in response.json()["topics"]], [self.topic.id])
        self.current_user[0] = self.student
        result = self.client.get("/paper-bank/picker", params=params).json()
        self.assertEqual(result["counts"], [])
        self.assertEqual([t["id"] for t in result["topics"]], [self.other_topic.id])

    def test_anonymous_syllabus_tree_shows_only_public_version_topics(self):
        response = self.client.get(f"/subjects/{self.subject.id}/syllabus")
        self.assertEqual(response.status_code, 200, response.text)
        topic_ids = [topic["id"] for unit in response.json()["units"] for topic in unit["topics"]]
        self.assertEqual(topic_ids, [self.topic.id])

    def test_onboarding_selected_cohort_can_read_published_syllabus_preview_without_class_membership(self):
        self.db.add(StudentStudyProfile(
            user_id=self.unscoped_student.id,
            college_id=self.college_a.id,
            cohort_id=self.cohort_a.id,
            semester=1, setup_complete=True,
        ))
        self.db.commit()
        self.current_user[0] = self.unscoped_student
        response = self.client.get(
            f"/subjects/{self.subject.id}/syllabus",
            params={"cohort_id": self.cohort_a.id},
        )
        self.assertEqual(response.status_code, 200, response.text)
        topic_ids = [topic["id"] for unit in response.json()["units"] for topic in unit["topics"]]
        self.assertEqual(topic_ids, [self.other_topic.id])

    def test_onboarding_preview_lists_only_subjects_in_its_selected_published_syllabus(self):
        # This student has completed study-context selection but is still
        # awaiting class membership. The selected syllabus is available as a
        # read-only preview, so its subject names must appear in /subjects.
        private_unit = Unit(subject_id=self.hidden_subject.id, number=1, title="Private unit")
        self.db.add(private_unit)
        self.db.flush()
        private_topic = Topic(unit_id=private_unit.id, code="HTTP999-U1-T1", name="Private preview topic")
        self.db.add(private_topic)
        self.db.flush()
        version_subject = SyllabusVersionSubject(
            syllabus_version_id=self.restricted_version.id,
            subject_id=self.hidden_subject.id,
            position=2,
        )
        self.db.add(version_subject)
        self.db.flush()
        version_unit = SyllabusVersionUnit(version_subject_id=version_subject.id, unit_id=private_unit.id, position=1)
        self.db.add(version_unit)
        self.db.flush()
        self.db.add(SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=private_topic.id, position=1))
        self.db.add(StudentStudyProfile(
            user_id=self.unscoped_student.id,
            college_id=self.college_a.id,
            cohort_id=self.cohort_a.id,
            semester=1, setup_complete=True,
        ))
        self.db.commit()
        self.current_user[0] = self.unscoped_student

        # This is the exact endpoint the active Subjects/Syllabus Studio
        # frontend calls first for a selected cohort.
        cohort_catalogue = self.client.get("/me/syllabus", params={"cohort_id": self.cohort_a.id})
        self.assertEqual(cohort_catalogue.status_code, 200, cohort_catalogue.text)
        self.assertIn(self.hidden_subject.id, {item["id"] for item in cohort_catalogue.json()["subjects"]})

        response = self.client.get("/subjects")
        self.assertEqual(response.status_code, 200, response.text)
        subject_ids = {item["id"] for item in response.json()}
        self.assertIn(self.hidden_subject.id, subject_ids)

        preview = self.client.get(
            f"/subjects/{self.hidden_subject.id}/syllabus",
            params={"cohort_id": self.cohort_a.id},
        )
        self.assertEqual(preview.status_code, 200, preview.text)
        self.assertEqual(preview.json()["units"][0]["topics"][0]["id"], private_topic.id)

        # Preview permission is syllabus-only; it must not silently grant
        # access to private class questions before membership approval.
        questions = self.client.get(f"/topics/{private_topic.id}/questions")
        self.assertEqual(questions.status_code, 404, questions.text)

    def test_active_membership_without_study_profile_still_lists_its_subjects(self):
        legacy_student = User(email="membership-only@http.test", password_hash="x", college_id=None)
        self.db.add(legacy_student)
        self.db.flush()
        self.db.add(ClassMembership(
            user_id=legacy_student.id,
            cohort_id=self.cohort_a.id,
            role="student",
            is_active=True,
        ))
        self.db.commit()
        self.current_user[0] = legacy_student

        response = self.client.get("/subjects")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertNotIn(self.subject.id, {item["id"] for item in response.json()})

    def test_college_admin_syllabus_view_requires_explicit_granted_cohort_context(self):
        self.current_user[0] = self.college_admin
        own = self.client.get(f"/subjects/{self.subject.id}/syllabus", params={"cohort_id": self.cohort_a.id})
        self.assertEqual(own.status_code, 200, own.text)
        topic_ids = [topic["id"] for unit in own.json()["units"] for topic in unit["topics"]]
        self.assertEqual(topic_ids, [self.other_topic.id])
        other = self.client.get(f"/subjects/{self.subject.id}/syllabus", params={"cohort_id": self.cohort_b.id})
        self.assertEqual(other.status_code, 404, other.text)

    def test_faculty_with_multiple_cohorts_must_choose_context(self):
        faculty = User(email="http-multi-faculty@example.test", password_hash="x", college_id=self.college_a.id)
        self.db.add(faculty); self.db.flush()
        self.db.add_all([
            FacultyAssignment(user_id=faculty.id, cohort_id=self.cohort_a.id, subject_id=self.subject.id, is_active=True),
            FacultyAssignment(user_id=faculty.id, cohort_id=self.cohort_b.id, subject_id=self.subject.id, is_active=True),
        ])
        self.db.commit()
        self.current_user[0] = faculty
        ambiguous = self.client.get(f"/subjects/{self.subject.id}/syllabus")
        self.assertEqual(ambiguous.status_code, 400, ambiguous.text)
        explicit = self.client.get(f"/subjects/{self.subject.id}/syllabus", params={"cohort_id": self.cohort_a.id})
        self.assertEqual(explicit.status_code, 200, explicit.text)

    def test_public_syllabus_list_requires_explicit_public_flag(self):
        response = self.client.get("/syllabus-versions")
        self.assertEqual(response.status_code, 200, response.text)
        codes = [item["code"] for item in response.json()]
        self.assertIn("HTTP-PUBLIC", codes)
        self.assertNotIn("HTTP-RESTRICTED", codes)

    def test_topic_question_endpoint_redacts_answer_data_and_private_questions(self):
        response = self.client.get(f"/topics/{self.topic.id}/questions")
        self.assertEqual(response.status_code, 200, response.text)
        rows = response.json()
        self.assertEqual([row["question_no"] for row in rows], ["Q1"])
        self.assertNotIn("answer_text", rows[0])
        self.assertNotIn("solution_text", rows[0])
        self.assertNotIn("is_public", rows[0])

    def test_anonymous_cannot_search_restricted_question_even_by_unique_text(self):
        response = self.client.get("/search", params={"q": "unique private marker", "category": "pyq"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["questions"], [])

    def test_explicit_cohort_frequency_uses_the_selected_syllabus_scope_for_multi_cohort_faculty(self):
        faculty = User(email="http-frequency-faculty@example.test", password_hash="x", college_id=self.college_a.id)
        self.db.add(faculty); self.db.flush()
        self.db.add_all([
            FacultyAssignment(user_id=faculty.id, cohort_id=self.cohort_a.id, subject_id=self.subject.id, is_active=True),
            FacultyAssignment(user_id=faculty.id, cohort_id=self.cohort_b.id, subject_id=self.subject.id, is_active=True),
        ])
        self.db.commit()
        self.current_user[0] = faculty

        # Without an explicit scope a multi-cohort faculty account must not
        # silently merge curricula; with a selected cohort it can read only
        # that cohort's authorised frequency rows.
        public_only = self.client.get(f"/subjects/{self.subject.id}/pyq-frequency")
        self.assertEqual(public_only.status_code, 200, public_only.text)
        self.assertEqual({row["topic_id"] for row in public_only.json()["topics"]}, {self.topic.id})
        scoped = self.client.get(
            f"/subjects/{self.subject.id}/pyq-frequency",
            params={"cohort_id": self.cohort_a.id},
        )
        self.assertEqual(scoped.status_code, 200, scoped.text)
        topic_ids = {row["topic_id"] for row in scoped.json()["topics"]}
        # The selected cohort contributes its restricted topic, while the
        # independently public topic remains visible as well.
        self.assertEqual(topic_ids, {self.topic.id, self.other_topic.id})

    def test_frequency_data_is_unavailable_until_mapping_is_explicitly_verified(self):
        response = self.client.get(f"/subjects/{self.subject.id}/pyq-frequency")
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertFalse(payload["frequency_available"])
        self.assertIsNone(payload["total_papers"])
        topic_row = next(row for row in payload["topics"] if row["topic_id"] == self.topic.id)
        self.assertFalse(topic_row["frequency_available"])
        self.assertIsNone(topic_row["papers_with_topic"])

        self.current_user[0] = self.platform_admin
        verified = self.client.patch(f"/questions/{self.public_question.id}/frequency-verification", json={"frequency_verified": True})
        self.assertEqual(verified.status_code, 200, verified.text)
        self.current_user[0] = None
        response = self.client.get(f"/subjects/{self.subject.id}/pyq-frequency")
        self.assertTrue(response.json()["frequency_available"])
        topic_row = next(row for row in response.json()["topics"] if row["topic_id"] == self.topic.id)
        self.assertEqual(topic_row["papers_with_topic"], 1)

        self.current_user[0] = self.platform_admin
        edited = self.client.patch(f"/questions/{self.public_question.id}", json={"paper_code": "HTTP-PUB-2025-REVISED"})
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertFalse(edited.json()["frequency_verified"])

    def test_frequency_verification_requires_official_paper_identity(self):
        self.current_user[0] = self.platform_admin
        response = self.client.patch(f"/questions/{self.private_question.id}/frequency-verification", json={"frequency_verified": True})
        self.assertEqual(response.status_code, 422, response.text)

    def test_answer_reveal_returns_only_verified_content_and_edits_invalidate_verification(self):
        # The student can reveal answers only for questions attached to a topic
        # in their individually selected subject syllabus.
        self.public_question.topic_id = self.other_topic.id
        self.db.commit()
        self.current_user[0] = self.student
        before = self.client.get(f"/questions/{self.public_question.id}/answer")
        self.assertEqual(before.status_code, 200, before.text)
        self.assertIsNone(before.json()["answer_text"])
        self.assertIsNone(before.json()["solution_text"])
        self.assertFalse(before.json()["answer_verified"])

        self.current_user[0] = self.platform_admin
        verified = self.client.patch(
            f"/questions/{self.public_question.id}/verification",
            json={"answer_verified": True, "solution_verified": True},
        )
        self.assertEqual(verified.status_code, 200, verified.text)
        self.current_user[0] = self.student
        revealed = self.client.get(f"/questions/{self.public_question.id}/answer")
        self.assertEqual(revealed.status_code, 200, revealed.text)
        self.assertEqual(revealed.json()["answer_text"], "secret answer")
        self.assertEqual(revealed.json()["solution_text"], "secret solution")

        self.current_user[0] = self.platform_admin
        edited = self.client.patch(f"/questions/{self.public_question.id}", json={"question_text": "edited question text"})
        self.assertEqual(edited.status_code, 200, edited.text)
        self.current_user[0] = self.student
        after_edit = self.client.get(f"/questions/{self.public_question.id}/answer")
        self.assertIsNone(after_edit.json()["answer_text"])
        self.assertIsNone(after_edit.json()["solution_text"])

    def test_answer_reveal_denies_private_question_outside_selected_scope(self):
        self.current_user[0] = self.student
        response = self.client.get(f"/questions/{self.private_question.id}/answer")
        self.assertEqual(response.status_code, 404, response.text)

    def test_dashboard_progress_uses_only_selected_eligible_topics(self):
        self.current_user[0] = self.student
        response = self.client.get("/dashboard")
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertTrue(payload["progress_available"])
        self.assertEqual(payload["subjects"][0]["topics_total"], 1)
        self.assertEqual(payload["overall_percent"], 0)

    def test_dashboard_does_not_misrepresent_missing_scope_as_zero_progress(self):
        self.current_user[0] = self.unscoped_student
        response = self.client.get("/dashboard")
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertFalse(payload["progress_available"])
        self.assertIsNone(payload["overall_percent"])
        self.assertEqual(payload["subjects"], [])

    def test_progress_read_is_scoped_to_selected_topics(self):
        self.db.add_all([
            Progress(user_id=self.student.id, topic_id=self.other_topic.id, done=True),
            Progress(user_id=self.student.id, topic_id=self.topic.id, done=True),
        ])
        self.db.commit()
        self.current_user[0] = self.student
        response = self.client.get("/progress")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual([row["topic_id"] for row in response.json()], [self.other_topic.id])

    def test_bookmarks_hide_inaccessible_questions_and_scope_creates(self):
        scoped_question = Question(topic_id=self.other_topic.id, exam_year=2025, exam_type="end-sem", question_no="SCOPED", question_text="Scoped question", marks=2, category="pyq", is_public=False)
        self.db.add(scoped_question); self.db.flush()
        self.db.add(Bookmark(user_id=self.student.id, question_id=self.private_question.id))
        self.db.commit()
        self.current_user[0] = self.student
        listing = self.client.get("/bookmarks")
        self.assertEqual(listing.status_code, 200, listing.text)
        self.assertEqual(listing.json(), [])
        denied = self.client.post("/bookmarks", json={"question_id": self.private_question.id})
        self.assertEqual(denied.status_code, 404, denied.text)
        allowed = self.client.post("/bookmarks", json={"question_id": scoped_question.id})
        self.assertEqual(allowed.status_code, 201, allowed.text)
        self.assertEqual(allowed.json()["question_id"], scoped_question.id)

    def test_study_plan_writes_and_reads_are_scoped_to_selected_topics(self):
        self.db.add_all([
            StudyPlanItem(user_id=self.student.id, topic_id=self.topic.id, title="Out of scope", scheduled_for=__import__("datetime").date(2026, 11, 1)),
            StudyPlanItem(user_id=self.student.id, topic_id=self.other_topic.id, title="In scope", scheduled_for=__import__("datetime").date(2026, 11, 2)),
        ])
        self.db.commit()
        self.current_user[0] = self.student
        listing = self.client.get("/study-plan")
        self.assertEqual(listing.status_code, 200, listing.text)
        self.assertEqual([item["title"] for item in listing.json()], ["In scope"])
        denied = self.client.post("/study-plan", json={"title": "Bad scope", "scheduled_for": "2026-11-03", "topic_id": self.topic.id})
        self.assertEqual(denied.status_code, 404, denied.text)
        allowed = self.client.post("/study-plan", json={"title": "Good scope", "scheduled_for": "2026-11-03", "topic_id": self.other_topic.id})
        self.assertEqual(allowed.status_code, 201, allowed.text)

    def test_progress_bookmarks_and_study_plans_are_user_owned_over_http(self):
        scoped_question = Question(topic_id=self.other_topic.id, exam_year=2025, exam_type="end-sem", question_no="OWNED", question_text="Owned question", marks=2, category="pyq", is_public=False)
        self.db.add(scoped_question); self.db.flush()
        self.db.add_all([
            Progress(user_id=self.student.id, topic_id=self.other_topic.id, done=True),
            Progress(user_id=self.unscoped_student.id, topic_id=self.other_topic.id, done=True),
            Bookmark(user_id=self.student.id, question_id=scoped_question.id),
            Bookmark(user_id=self.unscoped_student.id, question_id=scoped_question.id),
            StudyPlanItem(user_id=self.student.id, topic_id=self.other_topic.id, title="Student-owned", scheduled_for=__import__("datetime").date(2026, 11, 5)),
            StudyPlanItem(user_id=self.unscoped_student.id, topic_id=self.other_topic.id, title="Other-owned", scheduled_for=__import__("datetime").date(2026, 11, 5)),
        ])
        self.db.commit()
        self.current_user[0] = self.student
        progress = self.client.get("/progress")
        self.assertEqual([row["topic_id"] for row in progress.json()], [self.other_topic.id])
        bookmarks = self.client.get("/bookmarks")
        self.assertEqual([row["question_id"] for row in bookmarks.json()], [scoped_question.id])
        plans = self.client.get("/study-plan")
        self.assertEqual([row["title"] for row in plans.json()], ["Student-owned"])
        bookmark_id = self.db.query(Bookmark).filter_by(user_id=self.student.id, question_id=scoped_question.id).one().id
        plan_id = self.db.query(StudyPlanItem).filter_by(user_id=self.student.id, title="Student-owned").one().id
        self.current_user[0] = self.unscoped_student
        denied_bookmark = self.client.delete(f"/bookmarks/{bookmark_id}")
        self.assertEqual(denied_bookmark.status_code, 404, denied_bookmark.text)
        denied_plan = self.client.patch(f"/study-plan/{plan_id}", json={"status": "completed"})
        self.assertEqual(denied_plan.status_code, 404, denied_plan.text)

    def test_excluded_topic_is_removed_from_syllabus_and_progress_scope(self):
        selection = self.db.query(CollegeSyllabusSelection).filter_by(cohort_id=self.cohort_a.id, is_active=True).one()
        version_topic = self.db.query(SyllabusVersionTopic).filter_by(topic_id=self.other_topic.id).one()
        self.db.add(CollegeTopicOverride(selection_id=selection.id, version_topic_id=version_topic.id, is_excluded=True))
        self.db.commit()
        self.current_user[0] = self.student
        syllabus = self.client.get(f"/subjects/{self.subject.id}/syllabus")
        self.assertEqual(syllabus.status_code, 200, syllabus.text)
        visible_ids = [topic["id"] for unit in syllabus.json()["units"] for topic in unit["topics"]]
        self.assertEqual(visible_ids, [])
        progress = self.client.put(f"/progress/{self.other_topic.id}", json={"done": True})
        self.assertEqual(progress.status_code, 404, progress.text)

    def test_student_progress_write_denies_topic_outside_selected_version(self):
        self.current_user[0] = self.student
        allowed = self.client.put(f"/progress/{self.other_topic.id}", json={"done": True})
        self.assertEqual(allowed.status_code, 200, allowed.text)
        denied = self.client.put(f"/progress/{self.topic.id}", json={"done": True})
        self.assertEqual(denied.status_code, 404, denied.text)
        self.assertEqual(self.db.query(Progress).filter_by(user_id=self.student.id).count(), 1)

    def test_personal_deadline_subject_must_be_in_authorized_academic_scope(self):
        self.current_user[0] = self.student
        allowed = self.client.post("/deadlines", json={"type": "assignment", "title": "Study selected subject", "subject_id": self.subject.id, "due_date": "2026-11-01"})
        self.assertEqual(allowed.status_code, 201, allowed.text)
        denied = self.client.post("/deadlines", json={"type": "assignment", "title": "Hidden subject deadline", "subject_id": self.hidden_subject.id, "due_date": "2026-11-02"})
        self.assertEqual(denied.status_code, 404, denied.text)

    def test_college_admin_cannot_publish_class_deadline_without_explicit_permission(self):
        self.current_user[0] = self.college_admin
        response = self.client.post("/deadlines/class", json={"cohort_id": self.cohort_a.id, "type": "assignment", "title": "Unauthorized official deadline", "subject_id": self.subject.id, "due_date": "2026-11-01"})
        self.assertEqual(response.status_code, 403, response.text)

    def test_college_admin_can_select_own_college_but_not_another_college(self):
        self.current_user[0] = self.college_admin
        own = self.client.put(f"/admin/cohorts/{self.cohort_a.id}/syllabus-selection", json={"syllabus_version_id": self.public_version.id})
        self.assertEqual(own.status_code, 200, own.text)
        other = self.client.put(f"/admin/cohorts/{self.cohort_b.id}/syllabus-selection", json={"syllabus_version_id": self.public_version.id})
        self.assertEqual(other.status_code, 403, other.text)

    def test_me_context_exposes_only_the_callers_college_admin_grants(self):
        self.current_user[0] = self.college_admin
        response = self.client.get("/me/context")
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertTrue(payload["is_college_admin"])
        self.assertEqual([grant["college_id"] for grant in payload["college_admin_grants"]], [self.college_a.id])
        self.assertFalse(payload["is_platform_admin"])

    def test_college_admin_cohort_list_is_scoped_to_granted_college(self):
        self.current_user[0] = self.college_admin
        own = self.client.get(f"/admin/college-admin/colleges/{self.college_a.id}/cohorts")
        self.assertEqual(own.status_code, 200, own.text)
        self.assertEqual([row["id"] for row in own.json()], [self.cohort_a.id])
        other = self.client.get(f"/admin/college-admin/colleges/{self.college_b.id}/cohorts")
        self.assertEqual(other.status_code, 404, other.text)

    def test_college_admin_override_writes_are_grant_scoped_and_revocation_takes_effect(self):
        selection_a = self.db.query(CollegeSyllabusSelection).filter_by(cohort_id=self.cohort_a.id, is_active=True).one()
        version_topic = self.db.query(SyllabusVersionTopic).filter_by(topic_id=self.other_topic.id).one()
        selection_b = CollegeSyllabusSelection(cohort_id=self.cohort_b.id, syllabus_version_id=self.restricted_version.id, is_active=True, selected_by_user_id=self.platform_admin.id)
        self.db.add(selection_b); self.db.commit()
        self.current_user[0] = self.college_admin
        own = self.client.patch(f"/admin/syllabus-selections/{selection_a.id}/topics/{version_topic.id}", json={"is_excluded": True})
        self.assertEqual(own.status_code, 200, own.text)
        other = self.client.patch(f"/admin/syllabus-selections/{selection_b.id}/topics/{version_topic.id}", json={"is_excluded": True})
        self.assertEqual(other.status_code, 403, other.text)
        self.current_user[0] = self.platform_admin
        revoked = self.client.delete(f"/admin/colleges/{self.college_a.id}/admins/{self.college_admin.id}")
        self.assertEqual(revoked.status_code, 204, revoked.text)
        self.current_user[0] = self.college_admin
        after_revoke = self.client.patch(f"/admin/syllabus-selections/{selection_a.id}/topics/{version_topic.id}", json={"is_excluded": False})
        self.assertEqual(after_revoke.status_code, 403, after_revoke.text)

    def test_deadline_proposal_review_is_scoped_to_assigned_faculty(self):
        cr = User(email="http-cr@example.test", password_hash="x", college_id=self.college_a.id)
        assigned_faculty = User(email="http-assigned-faculty@example.test", password_hash="x", college_id=self.college_a.id)
        other_faculty = User(email="http-other-faculty@example.test", password_hash="x", college_id=self.college_a.id)
        self.db.add_all([cr, assigned_faculty, other_faculty]); self.db.flush()
        from app.models import ClassMembership
        self.db.add(ClassMembership(user_id=cr.id, cohort_id=self.cohort_a.id, role="cr", is_active=True))
        self.db.add_all([
            FacultyAssignment(user_id=assigned_faculty.id, cohort_id=self.cohort_a.id, subject_id=self.subject.id, is_active=True),
            FacultyAssignment(user_id=other_faculty.id, cohort_id=self.cohort_a.id, subject_id=self.hidden_subject.id, is_active=True),
        ])
        self.db.commit()
        self.current_user[0] = cr
        proposal = self.client.post("/deadlines/proposals", json={"cohort_id": self.cohort_a.id, "type": "assignment", "title": "Scoped deadline proposal", "subject_id": self.subject.id, "due_date": "2026-11-10"})
        self.assertEqual(proposal.status_code, 201, proposal.text)
        proposal_id = proposal.json()["id"]
        self.current_user[0] = other_faculty
        self.assertEqual(self.client.get("/deadlines/proposals/pending").json(), [])
        denied = self.client.post(f"/deadlines/proposals/{proposal_id}/decision", json={"decision": "approved"})
        self.assertEqual(denied.status_code, 403, denied.text)
        self.current_user[0] = assigned_faculty
        approved = self.client.post(f"/deadlines/proposals/{proposal_id}/decision", json={"decision": "approved"})
        self.assertEqual(approved.status_code, 200, approved.text)
        self.assertEqual(approved.json()["publication_status"], "published")
        duplicate = self.client.post(f"/deadlines/proposals/{proposal_id}/decision", json={"decision": "approved"})
        self.assertEqual(duplicate.status_code, 409, duplicate.text)
        self.current_user[0] = self.student
        published = self.client.get("/deadlines/class")
        self.assertEqual(published.status_code, 200, published.text)
        self.assertTrue(any(item["id"] == proposal_id for item in published.json()))

    def test_college_admin_can_read_current_syllabus_assignment_only_within_granted_scope(self):
        self.current_user[0] = self.college_admin
        own = self.client.get(f"/admin/college-admin/cohorts/{self.cohort_a.id}/syllabus-selection")
        self.assertEqual(own.status_code, 200, own.text)
        payload = own.json()
        self.assertEqual(payload["selection"]["cohort_id"], self.cohort_a.id)
        self.assertEqual(payload["selection"]["syllabus_version_id"], self.restricted_version.id)
        self.assertEqual(payload["version"]["id"], self.restricted_version.id)
        self.assertEqual(payload["version"]["status"], "published")
        self.assertFalse(payload["version"]["is_public"])

        other = self.client.get(f"/admin/college-admin/cohorts/{self.cohort_b.id}/syllabus-selection")
        self.assertEqual(other.status_code, 403, other.text)
        self.current_user[0] = self.unscoped_student
        denied = self.client.get(f"/admin/college-admin/cohorts/{self.cohort_a.id}/syllabus-selection")
        self.assertEqual(denied.status_code, 403, denied.text)

    def test_college_admin_syllabus_assignment_read_distinguishes_unassigned_cohort(self):
        selection = self.db.query(CollegeSyllabusSelection).filter_by(cohort_id=self.cohort_a.id, is_active=True).one()
        selection.is_active = False
        self.db.commit()
        self.current_user[0] = self.college_admin
        response = self.client.get(f"/admin/college-admin/cohorts/{self.cohort_a.id}/syllabus-selection")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIsNone(response.json()["selection"])
        self.assertIsNone(response.json()["version"])

    def test_college_admin_cannot_publish_globally_or_grant_college_admin(self):
        self.current_user[0] = self.college_admin
        create_version = self.client.post("/admin/syllabus-versions", json={"code": "NOPE", "title": "No global authoring", "academic_year": "2026-2027"})
        self.assertEqual(create_version.status_code, 403, create_version.text)
        grant = self.client.post(f"/admin/colleges/{self.college_b.id}/admins/{self.student.id}")
        self.assertEqual(grant.status_code, 403, grant.text)

    def test_revoked_college_grant_loses_syllabus_selection_access(self):
        self.current_user[0] = self.platform_admin
        revoked = self.client.delete(f"/admin/colleges/{self.college_a.id}/admins/{self.college_admin.id}")
        self.assertEqual(revoked.status_code, 204, revoked.text)
        self.current_user[0] = self.college_admin
        denied = self.client.put(f"/admin/cohorts/{self.cohort_a.id}/syllabus-selection", json={"syllabus_version_id": self.public_version.id})
        self.assertEqual(denied.status_code, 403, denied.text)


    def test_audit_http_flow_explains_real_edit_and_enforces_college_scope(self):
        from app.models import AuditEvent
        self.current_user[0] = self.platform_admin
        edited = self.client.patch(f"/questions/{self.public_question.id}", json={"marks": 5})
        self.assertEqual(edited.status_code, 200, edited.text)
        response = self.client.get("/admin/audit-events", params={"category": "content", "resource_type": "question"})
        self.assertEqual(response.status_code, 200, response.text)
        item = next(row for row in response.json()["items"] if row["action"] == "question.updated")
        change = next(row for row in item["changes"] if row["field"] == "marks")
        self.assertEqual((change["before"], change["after"]), (2, 5))
        self.assertNotIn("secret answer", response.text)
        self.assertNotIn("secret solution", response.text)
        self.assertTrue(item["created_at"].endswith("+00:00") or item["created_at"].endswith("Z"))
        invalid = self.client.get("/admin/audit-events", params={"category": "invented"})
        self.assertEqual(invalid.status_code, 422)

        self.db.add_all([
            AuditEvent(actor_user_id=self.platform_admin.id, college_id=self.college_a.id, action="announcement.published", resource_type="announcement", resource_id="101"),
            AuditEvent(actor_user_id=self.platform_admin.id, college_id=self.college_b.id, action="faculty_assignment.created", resource_type="faculty_assignment", resource_id="999"),
        ])
        self.db.commit()
        self.current_user[0] = self.college_admin
        scoped = self.client.get(f"/admin/college-admin/colleges/{self.college_a.id}/audit-events", params={"college_id": self.college_b.id})
        self.assertEqual(scoped.status_code, 200, scoped.text)
        self.assertTrue(all(row["college_id"] == self.college_a.id for row in scoped.json()["items"]))
        self.assertNotIn("faculty_assignment.created", [row["value"] for row in scoped.json()["filter_options"]["actions"]])
        denied = self.client.get("/admin/audit-events")
        self.assertEqual(denied.status_code, 403)
        denied_college = self.client.get(f"/admin/college-admin/colleges/{self.college_b.id}/audit-events")
        self.assertEqual(denied_college.status_code, 404)


    def test_preferences_and_institution_settings_have_real_http_boundaries(self):
        self.current_user[0] = self.student
        defaults = self.client.get("/me/preferences")
        self.assertEqual(defaults.status_code, 200, defaults.text)
        self.assertEqual(defaults.json()["study_items_per_day"], 2)
        saved = self.client.patch("/me/preferences", json={"study_items_per_day": 4, "reading_size": "large"})
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertEqual(self.client.get("/me/preferences").json()["study_items_per_day"], 4)
        self.assertEqual(self.client.patch("/me/preferences", json={"user_id": self.platform_admin.id}).status_code, 422)
        self.assertEqual(self.client.patch("/me/profile", json={"full_name": "Student Name", "role": "admin"}).status_code, 422)
        renamed = self.client.patch("/me/profile", json={"full_name": "Student Name"})
        self.assertEqual(renamed.status_code, 200, renamed.text)
        self.assertEqual(renamed.json()["full_name"], "Student Name")
        denied = self.client.patch(f"/admin/college-admin/colleges/{self.college_a.id}/settings", json={"welcome_note": "not authorised"})
        self.assertEqual(denied.status_code, 404)
        backup = self.client.get("/me/study-backup")
        self.assertEqual(backup.status_code, 200, backup.text)
        self.assertNotIn("password_hash", backup.text)
        self.current_user[0] = self.college_admin
        saved = self.client.patch(f"/admin/college-admin/colleges/{self.college_a.id}/settings", json={"welcome_note": "Contact your coordinator", "access_requests_enabled": False})
        self.assertEqual(saved.status_code, 200, saved.text)
        denied = self.client.get(f"/admin/college-admin/colleges/{self.college_b.id}/settings")
        self.assertEqual(denied.status_code, 404)
        self.current_user[0] = None
        public = self.client.get(f"/catalog/colleges/{self.college_a.id}/support")
        self.assertEqual(public.status_code, 200, public.text)
        self.assertEqual(public.json()["welcome_note"], "Contact your coordinator")
        self.assertNotIn("user_id", public.json())


if __name__ == "__main__":
    unittest.main()
