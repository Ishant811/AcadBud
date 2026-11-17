import json
import unittest
from datetime import date

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AuditEvent, College, CollegeAdminGrant, Cohort, Notification, PlatformAdmin, Program, Progress, StudentStudyProfile, StudyPlanItem, Subject, Topic, Unit, User
from app.routers.notifications import list_my_notifications, mark_all_read, unread_count
from app.routers.onboarding import request_cohort_access
from app.routers.preferences import get_college_settings, get_preferences, public_college_support, save_college_settings, save_preferences, study_backup, update_profile
from app.schemas.preferences import CollegePreferencesIn, ProfileUpdate, UserPreferencesIn
from app.services.audit import presentation


class PreferencesTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.student = User(email="student@example.test", password_hash="never-export", full_name="Student")
        self.other = User(email="other@example.test", password_hash="private")
        self.admin = User(email="admin@example.test", password_hash="private")
        self.college = College(name="Institution A", slug="prefs-a")
        self.other_college = College(name="Institution B", slug="prefs-b")
        self.db.add_all([self.student, self.other, self.admin, self.college, self.other_college]); self.db.flush()
        self.db.add(CollegeAdminGrant(user_id=self.admin.id, college_id=self.college.id))
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add(self.cohort); self.db.flush()
        self.db.add(StudentStudyProfile(user_id=self.student.id, college_id=self.college.id, cohort_id=self.cohort.id, setup_complete=True))
        self.db.commit()

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def test_partial_preferences_merge_persist_and_are_account_scoped(self):
        self.assertEqual(get_preferences(self.student, self.db)["study_items_per_day"], 2)
        save_preferences(UserPreferencesIn(reading_size="large", study_items_per_day=4), self.student, self.db)
        save_preferences(UserPreferencesIn(motion="reduced"), self.student, self.db)
        self.db.expire_all()
        prefs = get_preferences(self.student, self.db)
        self.assertEqual((prefs["reading_size"], prefs["study_items_per_day"], prefs["motion"]), ("large", 4, "reduced"))
        self.assertEqual(get_preferences(self.other, self.db)["reading_size"], "standard")

    def test_unknown_fields_and_invalid_ranges_are_rejected(self):
        for payload in ({"role": "admin"}, {"user_id": self.other.id}, {"study_items_per_day": 0}, {"reading_size": "tiny"}, {"quiz_question_count": 999}, {"assessment_attempt_limit": 6}):
            with self.subTest(payload=payload), self.assertRaises(ValidationError):
                UserPreferencesIn(**payload)
        with self.assertRaises(ValidationError): ProfileUpdate(full_name="a")
        with self.assertRaises(ValidationError): ProfileUpdate(full_name="Name", email="different@example.test")

    def test_profile_name_changes_are_audited_without_changing_authorization(self):
        update_profile(ProfileUpdate(full_name="  Updated   Name  "), self.student, self.db)
        self.assertEqual(self.student.full_name, "Updated Name")
        self.assertEqual(self.student.role, "student")
        event = self.db.scalar(select(AuditEvent).where(AuditEvent.action == "user.profile_updated"))
        self.assertEqual(event.actor_user_id, self.student.id)
        self.assertEqual(event.event_data["_audit"]["changes"][0]["before"], "Student")
        self.db.add(PlatformAdmin(user_id=self.admin.id)); self.db.commit()
        admin_payload = update_profile(ProfileUpdate(full_name="Administrator"), self.admin, self.db)
        self.assertTrue(admin_payload["is_platform_admin"])

    def test_institution_settings_require_an_explicit_grant_and_are_audited(self):
        for user, college in ((self.student, self.college), (self.admin, self.other_college)):
            with self.assertRaises(HTTPException) as error: save_college_settings(college.id, CollegePreferencesIn(welcome_note="Denied"), user, self.db)
            self.assertEqual(error.exception.status_code, 404)
        saved = save_college_settings(self.college.id, CollegePreferencesIn(welcome_note="Contact your coordinator", support_email="help@example.org", support_url="https://example.org/support"), self.admin, self.db)
        self.assertEqual(saved["welcome_note"], "Contact your coordinator")
        self.assertEqual(public_college_support(self.college.id, self.db), saved)
        event = self.db.scalar(select(AuditEvent).where(AuditEvent.action == "college.settings_updated"))
        self.assertEqual(event.college_id, self.college.id)
        self.assertEqual(event.event_data["before"]["welcome_note"], "")
        self.assertEqual(event.event_data["after"]["welcome_note"], "Contact your coordinator")
        changes = presentation(event)["changes"]
        self.assertTrue(any(change["field"] == "welcome_note" and change["before"] == "" and change["after"] == "Contact your coordinator" for change in changes))
        self.db.add(PlatformAdmin(user_id=self.other.id)); self.db.commit()
        self.assertIsInstance(get_college_settings(self.college.id, self.other, self.db), dict)

    def test_institution_support_urls_are_safe_public_links(self):
        for url in ("javascript:alert(1)", "http://example.org", "https://user:password@example.org", "file:///tmp/example"):
            with self.subTest(url=url), self.assertRaises(ValidationError): CollegePreferencesIn(support_url=url)

    def test_institution_policy_blocks_new_class_requests_but_preserves_pending_retry(self):
        existing = request_cohort_access(self.student, self.db)
        save_college_settings(self.college.id, CollegePreferencesIn(access_requests_enabled=False), self.admin, self.db)
        self.assertEqual(request_cohort_access(self.student, self.db)["id"], existing["id"])
        self.db.add(StudentStudyProfile(user_id=self.other.id, college_id=self.college.id, cohort_id=self.cohort.id, setup_complete=True)); self.db.commit()
        with self.assertRaises(HTTPException) as error: request_cohort_access(self.other, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_inbox_preferences_filter_list_and_count_without_losing_access_messages(self):
        for entity in ("announcement", "deadline", "cohort_access_request"):
            self.db.add(Notification(user_id=self.student.id, title=entity, body="Notification details", entity_type=entity, delivery_status="sent", channel="in_app"))
        self.db.commit()
        save_preferences(UserPreferencesIn(show_announcement_alerts=False), self.student, self.db)
        visible = list_my_notifications(unread_only=False, limit=50, offset=0, user=self.student, db=self.db)
        self.assertEqual({item.entity_type for item in visible}, {"deadline", "cohort_access_request"})
        self.assertEqual(unread_count(self.student, self.db)["unread_count"], 2)
        mark_all_read(self.student, self.db)
        save_preferences(UserPreferencesIn(show_announcement_alerts=True), self.student, self.db)
        self.assertEqual(unread_count(self.student, self.db)["unread_count"], 1)

    def test_study_backup_is_bounded_to_owned_records_and_excludes_credentials(self):
        program = Program(college=self.college.name, branch="CSE", year=1, semester=1)
        self.db.add(program); self.db.flush()
        subject = Subject(program_id=program.id, code="PREF101", name="Preference testing", type="theory")
        self.db.add(subject); self.db.flush()
        unit = Unit(subject_id=subject.id, number=1, title="Unit one")
        self.db.add(unit); self.db.flush()
        topic = Topic(unit_id=unit.id, code="PREF101-U1", name="Study backup")
        self.db.add(topic); self.db.flush()
        self.db.add_all([Progress(user_id=self.student.id, topic_id=topic.id, done=True), Progress(user_id=self.other.id, topic_id=topic.id, done=False)])
        self.db.add_all([StudyPlanItem(user_id=self.student.id, title="My plan", scheduled_for=date(2026, 11, 15), notes="Personal note"), StudyPlanItem(user_id=self.other.id, title="Other person's plan", scheduled_for=date(2026, 11, 15))]); self.db.commit()
        payload = study_backup(self.student, self.db)
        text = json.dumps(payload, default=str)
        self.assertIn("My plan", text)
        self.assertNotIn("Other person's plan", text)
        self.assertNotIn("never-export", text)
        self.assertNotIn("password_hash", text)
        self.assertEqual(payload["truncated"], [])
        self.assertEqual(payload["collections"]["progress"], [{"topic_id": topic.id, "done": True}])
        self.assertIn("flashcards", payload["excludes"])


if __name__ == "__main__": unittest.main()
