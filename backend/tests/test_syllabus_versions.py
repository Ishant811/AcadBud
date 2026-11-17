import importlib.util
import sys
import types
import unittest
from pydantic import ValidationError
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import ClassMembership, College, CollegeAdminGrant, Cohort, FacultyAssignment, PlatformAdmin, Program, SemesterOffering, StudentStudyProfile, StudentSubjectEnrollment, Program, Subject, Unit, Topic, User
from app.routers.syllabus_versions import (
    add_canonical_subject_structure, add_version_subject, add_version_unit, add_version_topic,
    create_syllabus_version, get_my_selected_syllabus, list_all_versions_for_admin,
    publish_syllabus_version, select_syllabus_for_cohort, sync_canonical_subject_structure, list_published_versions, update_syllabus_public_visibility,
    update_topic_override,
)
from app.schemas.syllabus_version import (
    SyllabusSelectionCreate, SyllabusVersionCreate, TopicOverrideUpdate, SyllabusVisibilityUpdate,
    VersionSubjectCreate, VersionTopicCreate, VersionUnitCreate,
)


class SyllabusVersionApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Test College", slug="test-college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add(self.cohort)
        self.db.flush()
        self.admin = User(email="admin@syllabus.test", password_hash="x")
        self.student = User(email="student@syllabus.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.admin, self.student])
        self.db.flush()
        self.db.add_all([
            PlatformAdmin(user_id=self.admin.id),
            ClassMembership(user_id=self.student.id, cohort_id=self.cohort.id, role="student"),
        ])
        self.offering = SemesterOffering(cohort_id=self.cohort.id, semester=1, academic_year="2026-2027", is_active=True)
        self.db.add(self.offering)
        self.db.add(StudentStudyProfile(user_id=self.student.id, college_id=self.college.id, cohort_id=self.cohort.id, semester=1, setup_complete=True))
        self.program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program)
        self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="PHY101", name="Physics", type="theory")
        self.db.add(self.subject)
        self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Wave Optics")
        self.db.add(self.unit)
        self.db.flush()
        self.topic = Topic(unit_id=self.unit.id, code="PHY101-U1-T1", name="Interference")
        self.db.add(self.topic)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def build_published_version(self):
        version = create_syllabus_version(SyllabusVersionCreate(code="AKTU-2026", title="AKTU CSE 2026-27", academic_year="2026-2027"), self.admin, self.db)
        version_subject = add_version_subject(version.id, VersionSubjectCreate(subject_id=self.subject.id, position=1, semester=1), self.admin, self.db)
        self.db.add(StudentSubjectEnrollment(user_id=self.student.id, semester_offering_id=self.offering.id, version_subject_id=version_subject["id"] if isinstance(version_subject, dict) else version_subject.id, is_active=True))
        self.db.commit()
        version_unit = add_version_unit(version_subject.id, VersionUnitCreate(unit_id=self.unit.id, position=1), self.admin, self.db)
        add_version_topic(version_unit.id, VersionTopicCreate(topic_id=self.topic.id, position=1), self.admin, self.db)
        published = publish_syllabus_version(version.id, self.admin, self.db)
        return published, version_subject, version_unit

    def test_choice_group_and_choice_option_must_be_supplied_together(self):
        with self.assertRaises(ValidationError):
            VersionSubjectCreate(subject_id=self.subject.id, position=1, semester=1, choice_group="physics_chemistry")
        with self.assertRaises(ValidationError):
            VersionSubjectCreate(subject_id=self.subject.id, position=1, semester=1, choice_option="physics")
        valid = VersionSubjectCreate(
            subject_id=self.subject.id, position=1, semester=1,
            choice_group="physics_chemistry", choice_option="physics",
        )
        self.assertEqual(valid.choice_option, "physics")

    def test_published_syllabus_is_not_public_until_explicitly_designated(self):
        version, _, _ = self.build_published_version()
        self.assertFalse(version.is_public)
        self.assertFalse(any(item.id == version.id for item in list_published_versions(self.db)))
        visible = update_syllabus_public_visibility(version.id, SyllabusVisibilityUpdate(is_public=True), self.admin, self.db)
        self.assertTrue(visible.is_public)
        self.assertTrue(any(item.id == version.id for item in list_published_versions(self.db)))
        restricted = update_syllabus_public_visibility(version.id, SyllabusVisibilityUpdate(is_public=False), self.admin, self.db)
        self.assertFalse(restricted.is_public)
        self.assertFalse(any(item.id == version.id for item in list_published_versions(self.db)))

    def test_cannot_publish_empty_version(self):
        version = create_syllabus_version(SyllabusVersionCreate(code="EMPTY-2026", title="Empty draft", academic_year="2026-2027"), self.admin, self.db)
        with self.assertRaises(HTTPException) as error:
            publish_syllabus_version(version.id, self.admin, self.db)
        self.assertEqual(error.exception.status_code, 422)

    def test_draft_subject_sync_adds_new_canonical_units_and_topics(self):
        draft = create_syllabus_version(SyllabusVersionCreate(code="SYNC-2026", title="Sync draft", academic_year="2026-2027"), self.admin, self.db)
        add_canonical_subject_structure(draft.id, VersionSubjectCreate(subject_id=self.subject.id, position=1), self.admin, self.db)
        new_unit = Unit(subject_id=self.subject.id, number=2, title="Diffraction")
        self.db.add(new_unit); self.db.flush()
        self.db.add(Topic(unit_id=new_unit.id, code="PHY101-U2-T1", name="Diffraction grating")); self.db.commit()
        result = sync_canonical_subject_structure(draft.id, self.subject.id, self.admin, self.db)
        self.assertEqual(result["units_added"], 1)
        self.assertEqual(result["topics_added"], 1)
        again = sync_canonical_subject_structure(draft.id, self.subject.id, self.admin, self.db)
        self.assertEqual(again["units_added"], 0)
        self.assertEqual(again["topics_added"], 0)

    def test_college_admin_can_select_published_version_only_in_granted_college(self):
        version, _, _ = self.build_published_version()
        college_admin = User(email="college-admin@syllabus.test", password_hash="x", college_id=self.college.id)
        other_college = College(name="Other College", slug="other-college")
        self.db.add_all([college_admin, other_college]); self.db.flush()
        other_cohort = Cohort(college_id=other_college.id, branch="ECE", admission_year=2026)
        self.db.add(other_cohort); self.db.flush()
        self.db.add(CollegeAdminGrant(user_id=college_admin.id, college_id=self.college.id, granted_by_user_id=self.admin.id))
        self.db.commit()
        selected = select_syllabus_for_cohort(self.cohort.id, SyllabusSelectionCreate(syllabus_version_id=version.id), college_admin, self.db)
        self.assertTrue(selected["is_active"])
        with self.assertRaises(HTTPException) as error:
            select_syllabus_for_cohort(other_cohort.id, SyllabusSelectionCreate(syllabus_version_id=version.id), college_admin, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_version_selection_and_read_apply_college_topic_override(self):
        version, _, version_unit = self.build_published_version()
        selection = select_syllabus_for_cohort(self.cohort.id, SyllabusSelectionCreate(syllabus_version_id=version.id), self.admin, self.db)
        self.assertTrue(selection["is_active"])
        response = get_my_selected_syllabus(None, self.student, self.db)
        self.assertEqual(response["syllabus_version"]["code"], "AKTU-2026")
        self.assertEqual(response["subjects"][0]["units"][0]["topics"][0]["name"], "Interference")
        version_topic = self.db.query(__import__('app.models', fromlist=['SyllabusVersionTopic']).SyllabusVersionTopic).filter_by(version_unit_id=version_unit.id).one()
        update_topic_override(selection["id"], version_topic.id, TopicOverrideUpdate(name_override="Interference and Diffraction"), self.admin, self.db)
        response = get_my_selected_syllabus(None, self.student, self.db)
        self.assertEqual(response["subjects"][0]["units"][0]["topics"][0]["name"], "Interference and Diffraction")

    def test_unassigned_user_cannot_read_another_cohorts_syllabus(self):
        version, _, _ = self.build_published_version()
        select_syllabus_for_cohort(self.cohort.id, SyllabusSelectionCreate(syllabus_version_id=version.id), self.admin, self.db)
        stranger = User(email="stranger@syllabus.test", password_hash="x", college_id=self.college.id)
        self.db.add(stranger)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            get_my_selected_syllabus(self.cohort.id, stranger, self.db)
        self.assertEqual(error.exception.status_code, 404)

    def test_explicit_active_membership_or_faculty_assignment_authorizes_syllabus_without_legacy_college_id(self):
        version, _, _ = self.build_published_version()
        select_syllabus_for_cohort(self.cohort.id, SyllabusSelectionCreate(syllabus_version_id=version.id), self.admin, self.db)

        student_without_legacy_college = User(
            email="student-no-college@syllabus.test", password_hash="x", college_id=None,
        )
        faculty_without_legacy_college = User(
            email="faculty-no-college@syllabus.test", password_hash="x", college_id=None,
        )
        self.db.add_all([student_without_legacy_college, faculty_without_legacy_college])
        self.db.flush()
        self.db.add(ClassMembership(
            user_id=student_without_legacy_college.id,
            cohort_id=self.cohort.id,
            role="student",
            is_active=True,
        ))
        self.db.add(FacultyAssignment(
            user_id=faculty_without_legacy_college.id,
            cohort_id=self.cohort.id,
            subject_id=self.subject.id,
            is_active=True,
        ))
        self.db.add(StudentStudyProfile(
            user_id=student_without_legacy_college.id,
            college_id=None, cohort_id=self.cohort.id, semester=1, setup_complete=True,
        ))
        version_subject = self.db.query(__import__("app.models", fromlist=["SyllabusVersionSubject"]).SyllabusVersionSubject).filter_by(
            syllabus_version_id=version.id, subject_id=self.subject.id,
        ).one()
        self.db.add(StudentSubjectEnrollment(
            user_id=student_without_legacy_college.id, semester_offering_id=self.offering.id,
            version_subject_id=version_subject.id, is_active=True,
        ))
        self.db.commit()

        student_tree = get_my_selected_syllabus(self.cohort.id, student_without_legacy_college, self.db)
        faculty_tree = get_my_selected_syllabus(self.cohort.id, faculty_without_legacy_college, self.db)
        self.assertEqual(student_tree["cohort_id"], self.cohort.id)
        self.assertEqual(faculty_tree["cohort_id"], self.cohort.id)
        self.assertEqual(student_tree["subjects"][0]["id"], self.subject.id)
        self.assertEqual(faculty_tree["subjects"][0]["id"], self.subject.id)

    def test_only_published_versions_can_be_selected(self):
        draft = create_syllabus_version(SyllabusVersionCreate(code="DRAFT-2026", title="Draft", academic_year="2026-2027"), self.admin, self.db)
        with self.assertRaises(HTTPException) as error:
            select_syllabus_for_cohort(self.cohort.id, SyllabusSelectionCreate(syllabus_version_id=draft.id), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 422)

    def test_admin_can_list_draft_versions_but_student_cannot(self):
        draft = create_syllabus_version(SyllabusVersionCreate(code="DRAFT-LIST", title="Draft listing", academic_year="2026-2027"), self.admin, self.db)
        listed = list_all_versions_for_admin(self.admin, self.db)
        self.assertIn(draft.id, [item.id for item in listed])
        with self.assertRaises(HTTPException) as error:
            list_all_versions_for_admin(self.student, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_admin_can_add_a_canonical_subject_tree_atomically(self):
        draft = create_syllabus_version(SyllabusVersionCreate(code="TREE-2026", title="Canonical tree", academic_year="2026-2027"), self.admin, self.db)
        result = add_canonical_subject_structure(draft.id, VersionSubjectCreate(subject_id=self.subject.id, position=1), self.admin, self.db)
        self.assertEqual(result["subject_id"], self.subject.id)
        self.assertEqual(result["units_added"], 1)
        self.assertEqual(result["topics_added"], 1)
        with self.assertRaises(HTTPException) as error:
            add_canonical_subject_structure(draft.id, VersionSubjectCreate(subject_id=self.subject.id, position=2), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(self.db.query(__import__('app.models', fromlist=['SyllabusVersionSubject']).SyllabusVersionSubject).filter_by(syllabus_version_id=draft.id).count(), 1)
        published = publish_syllabus_version(draft.id, self.admin, self.db)
        self.assertEqual(published.status, "published")


if __name__ == "__main__":
    unittest.main()
