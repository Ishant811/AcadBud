import unittest
import importlib.util
import sys
import types

try:
    import bcrypt  # noqa: F401
except ModuleNotFoundError:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AuditEvent, College, CollegeAdminGrant, PlatformAdmin, User
from app.routers.audit_logs import list_college_audit_events, list_platform_audit_events


class AuditLogApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.platform_admin = User(email="platform@example.test", password_hash="not-returned")
        self.college_admin = User(email="college@example.test", password_hash="not-returned")
        self.actor = User(email="actor@example.test", password_hash="not-returned")
        self.db.add_all([self.platform_admin, self.college_admin, self.actor])
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.platform_admin.id))
        self.college_a = College(name="College A", slug="audit-college-a")
        self.college_b = College(name="College B", slug="audit-college-b")
        self.db.add_all([self.college_a, self.college_b])
        self.db.flush()
        self.db.add(CollegeAdminGrant(user_id=self.college_admin.id, college_id=self.college_a.id))
        self.db.add_all([
            AuditEvent(actor_user_id=self.actor.id, college_id=self.college_a.id,
                       action="syllabus.version_published", resource_type="syllabus_version",
                       resource_id="31", event_data={"code": "2026-CSE", "access_token": "never-return-this", "nested": {"password_hash": "never-return-this-either", "units_added": 4}}),
            AuditEvent(actor_user_id=self.platform_admin.id, college_id=self.college_b.id,
                       action="college_admin.granted", resource_type="user", resource_id="2",
                       event_data={"email": self.college_admin.email}),
            AuditEvent(actor_user_id=None, college_id=None, action="auth.session_cleanup", resource_type="session", resource_id=None, event_data=None),
        ])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def platform_query(self, user=None, **overrides):
        values = {
            "q": None, "action": None, "resource_type": None,
            "actor_user_id": None, "college_id": None,
            "from_date": None, "to_date": None, "limit": 25, "offset": 0,
            "user": user or self.platform_admin, "db": self.db,
        }
        values.update(overrides)
        return list_platform_audit_events(**values)

    def college_query(self, college_id, user=None, **overrides):
        values = {
            "college_id": college_id, "q": None, "action": None, "resource_type": None,
            "actor_user_id": None, "from_date": None, "to_date": None,
            "limit": 25, "offset": 0, "user": user or self.college_admin, "db": self.db,
        }
        values.update(overrides)
        return list_college_audit_events(**values)

    def test_platform_admin_can_search_paginate_and_get_safe_actor_context(self):
        result = self.platform_query(action="syllabus", limit=10, offset=0)
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["items"][0]["actor_email"], self.actor.email)
        self.assertEqual(result["items"][0]["college_name"], "College A")
        self.assertEqual(result["items"][0]["action"], "syllabus.version_published")
        page = self.platform_query(limit=1, offset=1)
        self.assertEqual(page["limit"], 1)
        self.assertEqual(page["offset"], 1)
        self.assertEqual(len(page["items"]), 1)
        self.assertEqual(page["total"], 3)

    def test_non_platform_user_cannot_read_platform_wide_audit(self):
        with self.assertRaises(HTTPException) as error:
            self.platform_query(user=self.college_admin)
        self.assertEqual(error.exception.status_code, 403)

    def test_college_admin_is_server_scoped_to_explicit_grant(self):
        result = self.college_query(self.college_a.id, q="syllabus")
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["items"][0]["college_id"], self.college_a.id)
        # Even a broad query cannot surface events from College B or unscoped events.
        broad = self.college_query(self.college_a.id)
        self.assertEqual(broad["total"], 1)
        self.assertTrue(all(item["college_id"] == self.college_a.id for item in broad["items"]))

    def test_college_admin_cannot_read_another_colleges_events(self):
        with self.assertRaises(HTTPException) as error:
            self.college_query(self.college_b.id)
        self.assertEqual(error.exception.status_code, 404)

    def test_credential_like_event_details_are_redacted(self):
        result = self.platform_query(action="syllabus")
        details = result["items"][0]["event_data"]
        self.assertEqual(details["access_token"], "[REDACTED]")
        self.assertEqual(details["nested"]["password_hash"], "[REDACTED]")
        self.assertEqual(details["nested"]["units_added"], 4)

    def test_unknown_college_filter_is_not_silently_returned_as_empty(self):
        with self.assertRaises(HTTPException) as error:
            self.platform_query(college_id=987654)
        self.assertEqual(error.exception.status_code, 404)

    def test_invalid_date_range_is_rejected(self):
        from datetime import date
        with self.assertRaises(HTTPException) as error:
            self.platform_query(from_date=date(2026, 10, 21), to_date=date(2026, 10, 20))
        self.assertEqual(error.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
