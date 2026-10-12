import unittest
from datetime import date

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import (
    AuditEvent, ClassMembership, College, Cohort, Deadline, DeadlineApproval,
    FacultyAssignment, Notification, PlatformAdmin, Program, Subject, User,
)
from app.services.deadlines import list_deadlines
from app.routers.deadlines import set_class_deadline_done
from app.schemas.deadline import DeadlineDone
from app.services.deadline_approvals import (
    DeadlineApprovalError, create_class_deadline, create_proposal, decide_proposal,
    list_pending_for_reviewer, list_published_for_user,
)


class DeadlineApprovalWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Test College", slug="test-college")
        self.other_college = College(name="Other College", slug="other-college")
        self.db.add_all([self.college, self.other_college])
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.other_cohort = Cohort(college_id=self.other_college.id, branch="CSE", admission_year=2026)
        self.db.add_all([self.cohort, self.other_cohort])
        self.db.flush()
        self.program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program)
        self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="TST101", name="Test Subject", type="Theory")
        self.db.add(self.subject)
        self.db.flush()
        self.cr = User(email="cr@test.example", password_hash="x", college_id=self.college.id)
        self.student = User(email="student@test.example", password_hash="x", college_id=self.college.id)
        self.faculty = User(email="faculty@test.example", password_hash="x", college_id=self.college.id)
        self.other_faculty = User(email="otherfaculty@test.example", password_hash="x", college_id=self.other_college.id)
        self.admin = User(email="admin@test.example", password_hash="x")
        self.db.add_all([self.cr, self.student, self.faculty, self.other_faculty, self.admin])
        self.db.flush()
        self.db.add_all([
            ClassMembership(user_id=self.cr.id, cohort_id=self.cohort.id, role="cr"),
            ClassMembership(user_id=self.student.id, cohort_id=self.cohort.id, role="student"),
            FacultyAssignment(user_id=self.faculty.id, cohort_id=self.cohort.id, subject_id=self.subject.id),
            FacultyAssignment(user_id=self.other_faculty.id, cohort_id=self.other_cohort.id, subject_id=self.subject.id),
            PlatformAdmin(user_id=self.admin.id),
        ])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def payload(self):
        return {"cohort_id": self.cohort.id, "type": "exam", "title": "Midterm", "subject_id": self.subject.id, "due_date": date(2026, 11, 10), "notes": "Bring ID"}

    def test_assigned_faculty_can_publish_class_deadline_directly(self):
        payload = {**self.payload(), "title": "Faculty-published assignment"}
        deadline = create_class_deadline(self.db, self.faculty, payload)
        self.assertEqual(deadline.publication_status, "published")
        self.assertEqual(deadline.source, "faculty_class")
        self.assertEqual(deadline.created_by_id, self.faculty.id)
        self.assertIsNone(deadline.approved_by_id)  # direct publication is not a CR approval decision
        self.assertEqual([d["id"] for d in list_published_for_user(self.db, self.student)], [deadline.id])
        notices = list(self.db.scalars(select(Notification).where(Notification.entity_id == deadline.id)))
        self.assertEqual({n.user_id for n in notices}, {self.cr.id, self.student.id})
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "deadline.published_directly")))

    def test_published_class_deadline_is_not_duplicated_in_legacy_deadline_list(self):
        deadline = create_class_deadline(self.db, self.faculty, self.payload())
        legacy_items = list_deadlines(self.db, self.student.id)
        self.assertNotIn(deadline.id, [item["id"] for item in legacy_items])
        self.assertEqual([item["id"] for item in list_published_for_user(self.db, self.student)], [deadline.id])

    def test_assigned_faculty_can_publish_general_cohort_deadline(self):
        payload = {**self.payload(), "title": "General class notice", "subject_id": None}
        deadline = create_class_deadline(self.db, self.faculty, payload)
        self.assertIsNone(deadline.subject_id)
        self.assertEqual(deadline.cohort_id, self.cohort.id)
        self.assertEqual(deadline.publication_status, "published")

    def test_assigned_faculty_can_interact_with_own_subject_deadline(self):
        deadline = create_class_deadline(self.db, self.faculty, self.payload())
        result = set_class_deadline_done(deadline.id, DeadlineDone(done=True), self.faculty, self.db)
        self.assertTrue(result["done"])

    def test_faculty_cannot_mark_general_cohort_deadline_done(self):
        deadline = create_class_deadline(self.db, self.faculty, {
            **self.payload(), "title": "General cohort notice", "subject_id": None,
        })
        from fastapi import HTTPException
        with self.assertRaises(HTTPException) as error:
            set_class_deadline_done(deadline.id, DeadlineDone(done=True), self.faculty, self.db)
        self.assertEqual(error.exception.status_code, 404)

    def test_faculty_sees_only_published_deadlines_for_assigned_subject(self):
        subject_deadline = create_class_deadline(self.db, self.faculty, self.payload())
        general_deadline = create_class_deadline(self.db, self.faculty, {
            **self.payload(), "title": "General cohort notice", "subject_id": None,
        })
        other_subject = Subject(program_id=self.program.id, code="TST102", name="Other Subject", type="Theory")
        self.db.add(other_subject)
        self.db.flush()
        other_deadline = Deadline(
            type="exam", title="Other subject exam", subject_id=other_subject.id,
            due_date=date(2026, 11, 12), source="faculty_class", owner_id=None,
            cohort_id=self.cohort.id, college_id=self.college.id,
            created_by_id=self.faculty.id, publication_status="published",
        )
        self.db.add(other_deadline)
        self.db.commit()
        visible = list_published_for_user(self.db, self.faculty)
        self.assertEqual([item["id"] for item in visible], [subject_deadline.id])
        self.assertNotIn(general_deadline.id, [item["id"] for item in visible])
        self.assertNotIn(other_deadline.id, [item["id"] for item in visible])

    def test_unassigned_faculty_cannot_publish_class_deadline(self):
        with self.assertRaises(DeadlineApprovalError) as error:
            create_class_deadline(self.db, self.other_faculty, self.payload())
        self.assertEqual(error.exception.status_code, 403)
        self.assertEqual(self.db.scalar(select(Deadline.id).where(Deadline.title == "Midterm")), None)

    def test_non_faculty_student_cannot_publish_class_deadline(self):
        with self.assertRaises(DeadlineApprovalError) as error:
            create_class_deadline(self.db, self.student, self.payload())
        self.assertEqual(error.exception.status_code, 403)

    def test_cr_proposal_is_pending_and_notified_to_assigned_faculty(self):
        deadline = create_proposal(self.db, self.cr, self.payload())
        self.assertEqual(deadline.publication_status, "pending_approval")
        self.assertEqual([d.id for d in list_pending_for_reviewer(self.db, self.faculty)], [deadline.id])
        self.assertEqual(list_pending_for_reviewer(self.db, self.other_faculty), [])
        notices = list(self.db.scalars(select(Notification).where(Notification.entity_id == deadline.id)))
        self.assertEqual([n.user_id for n in notices], [self.faculty.id])

    def test_cr_cannot_submit_subjectless_proposal_to_every_faculty_member(self):
        with self.assertRaises(DeadlineApprovalError) as error:
            create_proposal(self.db, self.cr, {**self.payload(), "subject_id": None})
        self.assertEqual(error.exception.status_code, 409)
        self.assertIn("Choose a subject", error.exception.detail)
        self.assertEqual(self.db.scalar(select(Deadline.id).where(Deadline.source == "cr_proposal")), None)

    def test_proposal_is_rejected_when_no_faculty_reviewer_is_assigned(self):
        unassigned_subject = Subject(program_id=self.program.id, code="TST102", name="Unassigned Subject", type="Theory")
        self.db.add(unassigned_subject)
        self.db.commit()
        payload = {**self.payload(), "subject_id": unassigned_subject.id}
        with self.assertRaises(DeadlineApprovalError) as error:
            create_proposal(self.db, self.cr, payload)
        self.assertEqual(error.exception.status_code, 409)
        self.assertIn("No active faculty reviewer", error.exception.detail)
        self.assertEqual(self.db.scalar(select(Deadline.id).where(Deadline.title == payload["title"])), None)

    def test_non_cr_cannot_submit_official_proposal(self):
        with self.assertRaises(DeadlineApprovalError) as error:
            create_proposal(self.db, self.student, self.payload())
        self.assertEqual(error.exception.status_code, 403)

    def test_only_assigned_faculty_can_approve_and_students_see_after_approval(self):
        deadline = create_proposal(self.db, self.cr, self.payload())
        with self.assertRaises(DeadlineApprovalError) as error:
            decide_proposal(self.db, self.other_faculty, deadline.id, "approved", None)
        self.assertEqual(error.exception.status_code, 403)
        approved = decide_proposal(self.db, self.faculty, deadline.id, "approved", "Verified")
        self.assertEqual(approved.publication_status, "published")
        published = list_published_for_user(self.db, self.student)
        self.assertEqual([d["id"] for d in published], [deadline.id])
        self.assertFalse(published[0]["done"])
        self.assertEqual(list_published_for_user(self.db, self.other_faculty), [])
        self.assertEqual(self.db.scalar(select(DeadlineApproval.decision).where(DeadlineApproval.deadline_id == deadline.id)), "approved")
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "deadline.approved")))

    def test_rejected_proposal_is_not_visible_to_class(self):
        deadline = create_proposal(self.db, self.cr, self.payload())
        rejected = decide_proposal(self.db, self.faculty, deadline.id, "rejected", "Wrong date")
        self.assertEqual(rejected.publication_status, "rejected")
        self.assertEqual(list_published_for_user(self.db, self.student), [])

    def test_proposal_cannot_be_decided_twice(self):
        deadline = create_proposal(self.db, self.cr, self.payload())
        decide_proposal(self.db, self.faculty, deadline.id, "approved", None)
        with self.assertRaises(DeadlineApprovalError) as error:
            decide_proposal(self.db, self.faculty, deadline.id, "rejected", None)
        self.assertEqual(error.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
