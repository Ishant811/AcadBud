"""Authorization and recipient-isolation tests for announcement workflows."""
import unittest

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import Announcement, AuditEvent, ClassMembership, College, Cohort, Notification, PlatformAdmin, User
from app.services.announcements import AnnouncementError, create_announcement, list_announcements


class AnnouncementAuthorizationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college_a = College(name="College A", slug="college-a")
        self.college_b = College(name="College B", slug="college-b")
        self.db.add_all([self.college_a, self.college_b])
        self.db.flush()
        self.cohort_a = Cohort(college_id=self.college_a.id, branch="CSE", admission_year=2026)
        self.cohort_b = Cohort(college_id=self.college_b.id, branch="CSE", admission_year=2026)
        self.db.add_all([self.cohort_a, self.cohort_b])
        self.db.flush()
        self.cr = User(email="cr@example.com", password_hash="x", college_id=self.college_a.id)
        self.student = User(email="student@example.com", password_hash="x", college_id=self.college_a.id)
        self.unassigned = User(email="unassigned@example.com", password_hash="x", college_id=self.college_a.id)
        self.other_college_user = User(email="other@example.com", password_hash="x", college_id=self.college_b.id)
        self.legacy_admin = User(email="legacy-admin@example.com", password_hash="x", role="admin")
        self.platform_admin = User(email="platform-admin@example.com", password_hash="x")
        self.db.add_all([self.cr, self.student, self.unassigned, self.other_college_user, self.legacy_admin, self.platform_admin])
        self.db.flush()
        self.db.add_all([
            ClassMembership(user_id=self.cr.id, cohort_id=self.cohort_a.id, role="cr"),
            ClassMembership(user_id=self.student.id, cohort_id=self.cohort_a.id, role="student"),
            ClassMembership(user_id=self.other_college_user.id, cohort_id=self.cohort_b.id, role="student"),
            PlatformAdmin(user_id=self.platform_admin.id),
        ])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_cr_can_publish_only_to_assigned_cohort_and_students_are_notified(self):
        announcement = create_announcement(self.db, self.cr, {
            "college_id": None,
            "cohort_id": self.cohort_a.id,
            "audience_scope": "cohort",
            "title": "Lab file reminder",
            "body": "Submit the lab file by Friday.",
        })
        self.assertEqual(announcement.status, "published")
        self.assertEqual([item.id for item in list_announcements(self.db, self.student)], [announcement.id])
        self.assertEqual(list_announcements(self.db, self.unassigned), [])
        self.assertEqual(list_announcements(self.db, self.other_college_user), [])
        notifications = list(self.db.scalars(select(Notification).where(Notification.entity_id == announcement.id)))
        self.assertEqual([item.user_id for item in notifications], [self.student.id])
        self.assertEqual(self.db.scalar(select(AuditEvent.id).where(AuditEvent.resource_id == str(announcement.id))), 1)

    def test_cr_cannot_publish_to_another_cohort_or_college_wide(self):
        with self.assertRaises(AnnouncementError) as other_cohort:
            create_announcement(self.db, self.cr, {
                "college_id": self.college_b.id,
                "cohort_id": self.cohort_b.id,
                "audience_scope": "cohort",
                "title": "Nope", "body": "Nope",
            })
        self.assertEqual(other_cohort.exception.status_code, 403)
        with self.assertRaises(AnnouncementError) as college_wide:
            create_announcement(self.db, self.cr, {
                "college_id": None, "cohort_id": None,
                "audience_scope": "college", "title": "Nope", "body": "Nope",
            })
        self.assertEqual(college_wide.exception.status_code, 403)

    def test_legacy_admin_role_does_not_grant_platform_access(self):
        with self.assertRaises(AnnouncementError) as denied:
            create_announcement(self.db, self.legacy_admin, {
                "college_id": self.college_a.id,
                "cohort_id": None,
                "audience_scope": "college",
                "title": "Global privilege denied", "body": "Role field is not authority.",
            })
        self.assertEqual(denied.exception.status_code, 403)

    def test_platform_admin_can_publish_college_wide_to_selected_college(self):
        announcement = create_announcement(self.db, self.platform_admin, {
            "college_id": self.college_a.id,
            "cohort_id": None,
            "audience_scope": "college",
            "title": "Maintenance notice", "body": "Scheduled maintenance.",
        })
        self.assertEqual(announcement.college_id, self.college_a.id)
        self.assertEqual([item.id for item in list_announcements(self.db, self.student)], [announcement.id])
        self.assertEqual(list_announcements(self.db, self.other_college_user), [])


if __name__ == "__main__":
    unittest.main()
