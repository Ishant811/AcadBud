"""Behavioral checks for evidence capture, rather than source-shape assertions."""
import json
import unittest
from datetime import date

from sqlalchemy import create_engine, insert, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AuditEvent, College, PlatformAdmin, Program, Subject, User, AppSetting, Cohort, ClassMembership
from app.routers.admin_scopes import deactivate_membership, create_membership
from app.schemas.admin_scopes import MembershipCreate
from app.routers.audit_logs import _list_events, _parse_bounds
from app.services.audit import _safe_event_data


class AuditEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.actor = User(email="admin@example.test", full_name="Content Administrator", password_hash="private")
        self.college = College(name="Original institution", slug="audit-evidence")
        self.program = Program(college="Institute", branch="CSE", year=1, semester=1)
        self.db.add_all([self.actor, self.college, self.program])
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.actor.id))
        self.subject = Subject(program_id=self.program.id, code="CSE101", name="Original subject", type="theory")
        self.db.add(self.subject)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def record(self, action="curriculum.subject_updated", data=None):
        entry = AuditEvent(actor_user_id=self.actor.id, college_id=self.college.id,
                           action=action, resource_type="subject", resource_id=str(self.subject.id), event_data=data)
        self.db.add(entry)
        return entry

    def query(self, **kwargs):
        values = dict(forced_college_id=None, q=None, action=None, resource_type=None, actor_user_id=None,
                      college_id=None, from_date=None, to_date=None, limit=25, offset=0)
        values.update(kwargs)
        return _list_events(self.db, **values)

    def test_captures_actual_values_even_when_writer_flushes_before_event(self):
        self.subject.name = "Renamed subject"
        self.db.flush()
        entry = self.record()
        self.db.commit()
        change = entry.event_data["_audit"]["changes"][0]
        self.assertEqual(change, {"field": "name", "before": "Original subject", "after": "Renamed subject", "values_recorded": True})
        self.assertEqual(self.query(q="Renamed subject")["total"], 1)

    def test_expired_attribute_reads_persisted_before_value(self):
        self.db.expire(self.subject, ["name"])
        self.subject.name = "Replacement"
        self.record()
        self.db.commit()
        self.assertEqual(self.query()["items"][0]["changes"][0]["before"], "Original subject")

    def test_rollback_discards_event_and_does_not_contaminate_next_transaction(self):
        self.subject.name = "Rolled back"
        self.record()
        self.db.flush()
        self.db.rollback()
        self.assertEqual(self.query()["total"], 0)
        self.subject.name = "Committed"
        self.record()
        self.db.commit()
        changes = self.query()["items"][0]["changes"]
        self.assertEqual(changes[0]["before"], "Original subject")
        self.assertNotIn("Rolled back", json.dumps(changes))

    def test_savepoint_rollback_does_not_report_abandoned_values(self):
        with self.db.begin_nested() as savepoint:
            self.subject.name = "Abandoned"
            self.record()
            self.db.flush()
            savepoint.rollback()
        self.subject.name = "Retained"
        self.record()
        self.db.commit()
        result = self.query()
        self.assertEqual(result["total"], 1)
        self.assertNotIn("Abandoned", json.dumps(result["items"], default=str))

    def test_saved_names_survive_actor_and_college_rename_and_target_deletion(self):
        entry = self.record("curriculum.subject_deleted")
        self.db.delete(self.subject)
        self.db.commit()
        self.actor.email = "new@example.test"
        self.actor.full_name = "New name"
        self.college.name = "New institution"
        self.db.commit()
        item = self.query()["items"][0]
        self.assertEqual(item["target_label"], "Original subject (CSE101)")
        self.assertEqual(item["actor_label"], "Content Administrator")
        self.assertEqual(item["actor_email"], "admin@example.test")
        self.assertEqual(item["college_name"], "Original institution")
        self.assertEqual(item["resource_context"]["code"], "CSE101")
        self.assertEqual(self.query(q="Content Administrator")["total"], 1)
        self.assertEqual(entry.event_data["_audit"]["version"], 1)

    def test_redacts_at_write_and_read_including_change_value_envelopes(self):
        entry = self.record(data={"api_key": "never-store", "nested": {"password": "never-store"}, "answer_text": "hidden answer"})
        self.db.commit()
        self.assertNotIn("never-store", json.dumps(entry.event_data))
        self.assertNotIn("hidden answer", json.dumps(entry.event_data))
        cleaned = _safe_event_data({"changes": [{"field": "password", "before": "secret1", "after": "secret2"}]})
        self.assertNotIn("secret1", json.dumps(cleaned))
        self.assertNotIn("secret2", json.dumps(cleaned))

    def test_setting_value_capture_is_allowlisted_to_registration_mode(self):
        self.db.add_all([AppSetting(key="registration_mode", value="open"), AppSetting(key="private_provider", value="private")])
        self.db.commit()
        setting = self.db.get(AppSetting, "registration_mode")
        setting.value = "invite_only"
        self.db.add(AuditEvent(actor_user_id=self.actor.id, action="registration_policy.updated", resource_type="app_setting", resource_id="registration_mode"))
        self.db.commit()
        item = self.query()["items"][0]
        self.assertEqual(item["changes"][0]["before"], "open")
        self.assertEqual(item["changes"][0]["after"], "invite_only")

    def test_choices_are_scoped_and_categories_do_not_widen_scope(self):
        self.record()
        self.db.add(AuditEvent(action="platform_admin.granted", resource_type="user", resource_id="999"))
        self.db.commit()
        result = self.query(forced_college_id=self.college.id, category="curriculum")
        self.assertEqual(result["total"], 1)
        self.assertEqual(len(result["filter_options"]["actions"]), 1)
        self.assertEqual(self.query(forced_college_id=self.college.id, category="access")["total"], 0)

    def test_literal_search_does_not_interpret_wildcards(self):
        self.record()
        self.db.commit()
        self.assertEqual(self.query(q="%")["total"], 0)
        self.assertEqual(self.query(q="Original_subject")["total"], 0)

    def test_real_historical_record_is_not_presented_as_having_snapshots(self):
        self.db.execute(insert(AuditEvent.__table__).values(actor_user_id=self.actor.id, action="old.unknown_action", resource_type="retired_resource", resource_id="42", event_data={"count": 3}))
        self.db.commit()
        item = self.query()["items"][0]
        self.assertEqual(item["record_version"], 0)
        self.assertEqual(item["changes"], [])
        self.assertEqual(item["event_data"], {"count": 3})
        self.assertIsNotNone(item["created_at"].tzinfo)
        self.assertEqual(_parse_bounds(None, date.max), (None, None))

    def test_repeated_flushes_keep_first_before_and_last_after(self):
        self.subject.name = "Intermediate"
        self.db.flush()
        self.subject.name = "Final"
        self.record()
        self.db.commit()
        change = self.query()["items"][0]["changes"][0]
        self.assertEqual(change["before"], "Original subject")
        self.assertEqual(change["after"], "Final")

    def test_membership_uses_row_id_and_deactivation_uses_cohort_scope(self):
        other = College(name="Another college", slug="another-audit-college")
        target = User(email="member@example.test", password_hash="private")
        cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add_all([other, target, cohort])
        self.db.commit()
        membership = create_membership(MembershipCreate(user_id=target.id, cohort_id=cohort.id, role="student"), self.actor, self.db)
        event = self.db.scalar(select(AuditEvent).where(AuditEvent.action == "membership.created"))
        self.assertEqual(event.resource_id, str(membership.id))
        self.assertEqual(event.event_data["user_id"], target.id)
        # Simulate a stale legacy account-college assignment.
        target.college_id = other.id
        self.db.commit()
        deactivate_membership(membership.id, self.actor, self.db)
        event = self.db.scalar(select(AuditEvent).where(AuditEvent.action == "membership.deactivated"))
        self.assertEqual(event.college_id, cohort.college_id)
        self.assertEqual(event.event_data["_audit"]["changes"][0], {"field": "is_active", "before": True, "after": False, "values_recorded": True})

    def test_unknown_category_and_malformed_large_legacy_metadata_are_safe(self):
        from fastapi import HTTPException
        with self.assertRaises(HTTPException) as error:
            self.query(category="not-real")
        self.assertEqual(error.exception.status_code, 422)
        cleaned = _safe_event_data({"_audit": ["actor"], "huge": ["x" * 1200] * 100})
        self.assertIn("omitted", cleaned["note"])


if __name__ == "__main__":
    unittest.main()
